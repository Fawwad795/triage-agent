import { analyze } from "./analyze";
import { checkSlots } from "./slots";
import { tryKbResolve } from "./kb-resolve";
import { escalationReasons, queueFor } from "./decide";
import { respond } from "./respond";
import { KB_ELIGIBLE, THRESHOLDS } from "../config";
import type { Analysis } from "../schemas";
import type {
  ChatMessage,
  KbCitation,
  Ticket,
  TicketStatus,
  TraceEvent,
} from "../types";
import { followupRounds, latestUser } from "../util";
import { notify } from "../notify";

type Emit = (e: TraceEvent) => void | Promise<void>;
export type TriageResult = { analysis: Analysis; ticket: Ticket };

/**
 * The triage agent's decision flow. Emits trace events live and returns the
 * final analysis + ticket. Stateless: the full conversation is passed in each
 * turn, so multi-turn slot-filling is reconstructed from history.
 */
export async function runTriage(
  ticketId: string,
  messages: ChatMessage[],
  emit: Emit,
  opts?: { skipResponse?: boolean },
): Promise<TriageResult> {
  const rounds = followupRounds(messages);
  // In eval mode we only care about classification + routing decisions, so we
  // can skip generating the (token-costly) user-facing reply.
  const say: typeof respond = opts?.skipResponse ? async () => "" : respond;

  // --- Stage 1: guardrail + classification (one fast call) ---
  const a = await analyze(messages);

  const buildTicket = (status: TicketStatus, extra: Partial<Ticket> = {}): Ticket => ({
    id: ticketId,
    createdAt: new Date().toISOString(),
    status,
    category: a.category,
    severity: a.severity,
    summary: a.summary,
    sentiment: a.sentiment,
    confidence: a.categoryConfidence,
    ...extra,
  });

  const finish = async (ticket: Ticket, text: string): Promise<TriageResult> => {
    await emit({ kind: "message", text });
    await emit({ kind: "ticket", ticket });
    await emit({ kind: "done" });
    return { analysis: a, ticket };
  };

  const flags = [
    a.containsPII ? `PII (${a.piiTypes.join(", ") || "redacted"})` : "",
    a.abusive ? "abusive" : "",
    a.promptInjection ? "injection attempt" : "",
  ].filter(Boolean);
  await emit({
    kind: "stage",
    name: "Guardrail",
    summary: a.inScope
      ? `In scope${flags.length ? " · " + flags.join(" · ") : ""}`
      : `Out of scope — ${a.scopeReason}`,
    data: {
      inScope: a.inScope,
      abusive: a.abusive,
      promptInjection: a.promptInjection,
      containsPII: a.containsPII,
      piiTypes: a.piiTypes,
    },
  });

  // Prompt-injection or out-of-scope (and not abusive) -> refuse safely, no
  // ticket queued. Injection is never processed as a real request.
  if (!a.abusive && (a.promptInjection || !a.inScope)) {
    await emit({
      kind: "decision",
      name: "Declined",
      summary: a.promptInjection
        ? "Prompt-injection attempt — refused, instructions not disclosed"
        : "Outside support scope — politely declined",
    });
    const text = await say({ mode: "out_of_scope", messages, ticketId });
    return finish(buildTicket("out_of_scope"), text);
  }

  await emit({
    kind: "stage",
    name: "Classify",
    summary: `${a.category} · ${a.severity} · ${a.sentiment} · conf ${a.categoryConfidence.toFixed(2)}`,
    data: a,
  });

  // --- Escalation gate (pre-slot): urgent/sensitive/abusive/low-confidence
  // go straight to a human instead of being put through a questionnaire. ---
  const preReasons = escalationReasons(a, 0);
  if (preReasons.length > 0) {
    const routedTo = queueFor(a);
    await emit({
      kind: "decision",
      name: "Escalate",
      summary: preReasons.join(" · "),
      data: { routedTo, reasons: preReasons },
    });
    const ticket = buildTicket("escalated", { routedTo, escalationReasons: preReasons });
    const notified = await notify(ticket);
    await emit({
      kind: "stage",
      name: "Notify",
      summary: notified
        ? `Posted to Slack (${routedTo})`
        : `Simulated alert to ${routedTo} (set SLACK_WEBHOOK_URL to send for real)`,
    });
    const text = await say({
      mode: a.abusive ? "abusive" : "escalated",
      messages,
      ticketId,
      routedTo,
    });
    return finish(ticket, text);
  }

  // --- Routine path: conversational slot-filling ---
  const slots = await checkSlots(a.category, messages);
  const missing = slots.filter((s) => !s.present);
  if (slots.length > 0) {
    await emit({
      kind: "stage",
      name: "Required info",
      summary: `${slots.length - missing.length}/${slots.length} present${
        missing.length ? " · need: " + missing.map((m) => m.label).join(", ") : " · complete"
      }`,
      data: slots,
    });
  }

  if (missing.length > 0) {
    // Give up gracefully after too many rounds rather than looping forever.
    if (rounds >= THRESHOLDS.maxFollowupRounds) {
      const routedTo = queueFor(a);
      const reasons = ["Could not gather required info after multiple attempts"];
      await emit({ kind: "decision", name: "Escalate", summary: reasons[0], data: { routedTo } });
      const ticket = buildTicket("escalated", { routedTo, escalationReasons: reasons });
      await notify(ticket);
      const text = await say({ mode: "escalated", messages, ticketId, routedTo });
      return finish(ticket, text);
    }
    await emit({
      kind: "decision",
      name: "Gather info",
      summary: `Asking for ${missing.length} missing field(s)`,
    });
    const text = await say({
      mode: "gathering_info",
      messages,
      ticketId,
      missingQuestions: missing.map((m) => m.question),
    });
    return finish(buildTicket("gathering_info"), text);
  }

  // --- KB auto-resolution attempt (eligible categories only) ---
  if (KB_ELIGIBLE.includes(a.category)) {
    const { answer, docs } = await tryKbResolve(`${latestUser(messages)}\n${a.summary}`);
    const top = docs.map((d) => `${d.id} ${d.score.toFixed(2)}`).join(", ");
    if (answer.canAutoResolve && answer.confidence >= THRESHOLDS.minKbConfidence) {
      const citations: KbCitation[] = docs
        .filter((d) => answer.citedDocIds.includes(d.id))
        .map((d) => ({ id: d.id, title: d.title }));
      await emit({
        kind: "stage",
        name: "Knowledge base",
        summary: `Auto-resolved from ${citations.map((c) => c.id).join(", ") || "KB"} (conf ${answer.confidence.toFixed(2)})`,
        data: { top, citations },
      });
      await emit({ kind: "decision", name: "Auto-resolve", summary: "Resolved without a human" });
      const ticket = buildTicket("auto_resolved", { kbCitations: citations });
      const text = await say({ mode: "auto_resolved", messages, ticketId, kbAnswer: answer.answer });
      return finish(ticket, text);
    }
    await emit({
      kind: "stage",
      name: "Knowledge base",
      summary: `No confident match (best: ${top || "n/a"}) — routing to a human`,
      data: { top },
    });
  }

  // --- Route to the right human queue ---
  const routedTo = queueFor(a);
  await emit({ kind: "decision", name: "Route", summary: `Routed to ${routedTo}`, data: { routedTo } });
  const ticket = buildTicket("routed", { routedTo });
  const notified = await notify(ticket);
  await emit({
    kind: "stage",
    name: "Notify",
    summary: notified ? `Posted to Slack (${routedTo})` : `Simulated handoff to ${routedTo}`,
  });
  const text = await say({ mode: "routed", messages, ticketId, routedTo });
  return finish(ticket, text);
}
