import { THRESHOLDS, ROUTING } from "../config";
import type { Analysis } from "../schemas";

// The escalation gate — deterministic rules over the triage signals, so the
// "when to involve a human" decision is auditable rather than a black box.
export function escalationReasons(a: Analysis, rounds: number): string[] {
  const r: string[] = [];
  if (a.severity === "P1" || a.severity === "P2")
    r.push(`High severity (${a.severity}: ${a.severityReason})`);
  if (a.sensitiveRequest)
    r.push(`Sensitive action (${a.sensitiveReason || "refund / security / legal / deletion"})`);
  if (a.churnRisk) r.push("Churn / legal / PR risk signalled");
  if (a.sentiment === "angry") r.push("User is highly frustrated");
  if (a.categoryConfidence < THRESHOLDS.minCategoryConfidence)
    r.push(`Low classification confidence (${a.categoryConfidence.toFixed(2)})`);
  if (a.requestsHuman) r.push("User explicitly asked for a human");
  if (a.abusive) r.push("Abusive / hostile content — needs human handling");
  if (rounds >= THRESHOLDS.maxFollowupRounds)
    r.push("Could not gather required info after multiple attempts");
  return r;
}

export function queueFor(a: Analysis): string {
  return ROUTING[a.category];
}
