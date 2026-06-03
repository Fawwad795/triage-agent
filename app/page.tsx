"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage, Ticket, TraceEvent } from "@/lib/types";

type TraceItem = { turn: number; name: string; kind: "stage" | "decision"; summary: string };

const SCENARIOS: { label: string; text: string; hint: string }[] = [
  { label: "Password reset", hint: "auto-resolves from KB", text: "Hi, I forgot my password and can't log in. How do I reset it?" },
  { label: "Vague bug", hint: "asks for missing info", text: "the export thing is broken, it doesn't work" },
  { label: "Everything is down", hint: "P1 → escalate", text: "URGENT! The entire app is down for our whole company, nobody can log in and we have a launch in an hour!!" },
  { label: "Refund threat", hint: "sensitive → escalate", text: "I was double charged $400 this month and I want a full refund right now or I'm disputing with my bank and leaving." },
  { label: "Lost 2FA", hint: "security → human", text: "I lost my phone with my authenticator app and I have no backup codes. I need into my account." },
  { label: "Off-topic", hint: "out of scope", text: "What's a good recipe for lasagna?" },
];

function newTicketId() {
  return "TKT-" + Math.floor(1000 + Math.random() * 9000);
}

const STATUS_STYLE: Record<string, string> = {
  auto_resolved: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  routed: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  escalated: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  gathering_info: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  out_of_scope: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
};

function traceDot(item: TraceItem) {
  const n = item.name.toLowerCase();
  if (n.includes("escalate")) return "bg-rose-400";
  if (n.includes("auto-resolve") || n.includes("knowledge")) return "bg-emerald-400";
  if (n.includes("route")) return "bg-sky-400";
  if (n.includes("gather") || n.includes("required")) return "bg-amber-400";
  if (n.includes("declin")) return "bg-zinc-400";
  if (n.includes("guardrail")) return "bg-purple-400";
  return "bg-slate-400";
}

export default function Home() {
  const [ticketId, setTicketId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [trace, setTrace] = useState<TraceItem[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const turnRef = useRef(0);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const traceEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => setTicketId(newTicketId()), []);
  useEffect(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), [messages]);
  useEffect(() => traceEndRef.current?.scrollIntoView({ behavior: "smooth" }), [trace]);

  function resetConversation() {
    setMessages([]);
    setTrace([]);
    setInput("");
    setError("");
    setTicketId(newTicketId());
    turnRef.current = 0;
  }

  function upsertTicket(t: Ticket) {
    setTickets((prev) => {
      const i = prev.findIndex((p) => p.id === t.id);
      if (i === -1) return [t, ...prev];
      const next = [...prev];
      next[i] = t;
      return next;
    });
  }

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setError("");
    const turn = ++turnRef.current;
    const next: ChatMessage[] = [...messages, { role: "user", content: text.trim() }];
    setMessages(next);
    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId, messages: next }),
      });
      if (!res.ok || !res.body) {
        const msg = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(msg.error || `HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as TraceEvent;
          if (ev.kind === "stage" || ev.kind === "decision") {
            setTrace((prev) => [...prev, { turn, name: ev.name, kind: ev.kind, summary: ev.summary }]);
          } else if (ev.kind === "message") {
            setMessages((prev) => [...prev, { role: "assistant", content: ev.text }]);
          } else if (ev.kind === "ticket") {
            upsertTicket(ev.ticket);
          } else if (ev.kind === "error") {
            setError(ev.message);
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const finalized = tickets.filter((t) => t.status !== "gathering_info");
  const escalated = finalized.filter((t) => t.status === "escalated").length;
  const autoResolved = finalized.filter((t) => t.status === "auto_resolved").length;
  const routed = finalized.filter((t) => t.status === "routed").length;
  const autonomousPct = finalized.length
    ? Math.round((100 * (finalized.length - escalated)) / finalized.length)
    : 0;

  return (
    <div className="flex flex-col h-screen text-sm">
      {/* Header */}
      <header className="flex items-center justify-between px-5 py-3 border-b border-white/10 backdrop-blur">
        <div>
          <h1 className="text-base font-semibold tracking-tight">
            Triage Copilot <span className="text-slate-400 font-normal">· AI Support Intake Agent</span>
          </h1>
          <p className="text-xs text-slate-500">
            Classifies → gathers missing info → auto-resolves from the KB → routes → escalates to a human when it should.
          </p>
        </div>
        <button
          onClick={resetConversation}
          className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5"
        >
          New conversation
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-px bg-white/5 flex-1 min-h-0">
        {/* Chat */}
        <section className="lg:col-span-5 flex flex-col min-h-0 bg-[#0b0f17]">
          <div className="px-4 py-2 text-xs uppercase tracking-wider text-slate-500 border-b border-white/5">
            Conversation · <span className="text-slate-400 normal-case">{ticketId}</span>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <div className="text-slate-500 space-y-3">
                <p>Send a support message, or try a scenario:</p>
                <div className="flex flex-wrap gap-2">
                  {SCENARIOS.map((s) => (
                    <button
                      key={s.label}
                      onClick={() => send(s.text)}
                      className="group rounded-lg border border-white/10 px-3 py-2 text-left hover:bg-white/5"
                    >
                      <div className="text-slate-200">{s.label}</div>
                      <div className="text-[11px] text-slate-500 group-hover:text-slate-400">{s.hint}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={
                    "max-w-[85%] rounded-2xl px-3.5 py-2 whitespace-pre-wrap " +
                    (m.role === "user"
                      ? "bg-sky-600/90 text-white rounded-br-sm"
                      : "bg-white/5 border border-white/10 text-slate-100 rounded-bl-sm")
                  }
                >
                  {m.content}
                </div>
              </div>
            ))}
            {busy && <div className="text-slate-500 text-xs animate-pulse">Agent is working…</div>}
            <div ref={chatEndRef} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="border-t border-white/5 p-3 flex gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Describe the issue…"
              disabled={busy}
              className="flex-1 rounded-lg bg-white/5 border border-white/10 px-3 py-2 outline-none focus:border-sky-500/50 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="rounded-lg bg-sky-600 px-4 py-2 font-medium text-white disabled:opacity-40 hover:bg-sky-500"
            >
              Send
            </button>
          </form>
        </section>

        {/* Decision trace */}
        <section className="lg:col-span-4 flex flex-col min-h-0 bg-[#0b0f17]">
          <div className="px-4 py-2 text-xs uppercase tracking-wider text-slate-500 border-b border-white/5">
            Agent decision trace
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            {trace.length === 0 ? (
              <p className="text-slate-600 text-xs">The agent&apos;s reasoning steps appear here as it works.</p>
            ) : (
              <ol className="relative border-l border-white/10 ml-1 space-y-3">
                {trace.map((t, i) => {
                  const newTurn = i === 0 || trace[i - 1].turn !== t.turn;
                  return (
                    <li key={i} className="ml-4">
                      {newTurn && (
                        <div className="text-[10px] uppercase tracking-wider text-slate-600 -ml-4 mb-1 mt-2">
                          Turn {t.turn}
                        </div>
                      )}
                      <span className={`absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ${traceDot(t)}`} />
                      <div className="text-slate-200">{t.name}</div>
                      <div className="text-[12px] text-slate-400">{t.summary}</div>
                    </li>
                  );
                })}
                <div ref={traceEndRef} />
              </ol>
            )}
          </div>
        </section>

        {/* Ticket / escalation dashboard */}
        <section className="lg:col-span-3 flex flex-col min-h-0 bg-[#0b0f17]">
          <div className="px-4 py-2 text-xs uppercase tracking-wider text-slate-500 border-b border-white/5">
            Ticket queue
          </div>
          <div className="px-4 py-3 border-b border-white/5 grid grid-cols-2 gap-2 text-center">
            <div className="rounded-lg bg-white/5 py-2">
              <div className="text-lg font-semibold text-emerald-300">{autonomousPct}%</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">handled autonomously</div>
            </div>
            <div className="rounded-lg bg-white/5 py-2">
              <div className="text-lg font-semibold text-slate-100">{finalized.length}</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">tickets triaged</div>
            </div>
            <div className="col-span-2 flex justify-center gap-3 text-[11px] text-slate-400">
              <span>✅ {autoResolved} resolved</span>
              <span>📨 {routed} routed</span>
              <span>🚨 {escalated} escalated</span>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {tickets.length === 0 ? (
              <p className="text-slate-600 text-xs">Triaged tickets land here, newest first.</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-slate-400">{t.id}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] ${STATUS_STYLE[t.status] ?? ""}`}>
                      {t.status.replace("_", " ")}
                    </span>
                  </div>
                  <div className="text-slate-200 leading-snug">{t.summary}</div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-400">
                    <span className="rounded bg-white/5 px-1.5 py-0.5">{t.category}</span>
                    <span className="rounded bg-white/5 px-1.5 py-0.5">{t.severity}</span>
                    <span className="rounded bg-white/5 px-1.5 py-0.5">{t.sentiment}</span>
                    <span className="rounded bg-white/5 px-1.5 py-0.5">conf {t.confidence.toFixed(2)}</span>
                  </div>
                  {t.routedTo && <div className="text-[11px] text-sky-300/90">→ {t.routedTo}</div>}
                  {t.escalationReasons?.length ? (
                    <ul className="text-[11px] text-rose-300/90 list-disc list-inside">
                      {t.escalationReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  ) : null}
                  {t.kbCitations?.length ? (
                    <div className="text-[11px] text-emerald-300/90">
                      cited: {t.kbCitations.map((c) => c.id).join(", ")}
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {error && <div className="bg-rose-600/90 text-white text-xs px-4 py-2 text-center">{error}</div>}
    </div>
  );
}
