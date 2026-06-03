"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage, Ticket, TraceEvent } from "@/lib/types";
import {
  AlertTriangle,
  BookOpen,
  Bug,
  CheckCircle2,
  CreditCard,
  HelpCircle,
  Inbox,
  KeyRound,
  ListChecks,
  type LucideIcon,
  MessageSquareOff,
  Moon,
  PlugZap,
  RotateCcw,
  SendHorizontal,
  Share2,
  ShieldCheck,
  ShieldX,
  Sparkles,
  Sun,
  Tags,
} from "lucide-react";

type TraceItem = { turn: number; name: string; kind: "stage" | "decision"; summary: string };
type Meta = { provider: string; fast: string; reasoning: string };

const SCENARIOS: { label: string; hint: string; icon: LucideIcon; text: string }[] = [
  { label: "Password reset", hint: "Auto-resolves from the KB", icon: KeyRound, text: "Hi, I forgot my password and can't log in. How do I reset it?" },
  { label: "Vague bug report", hint: "Asks for the missing details", icon: Bug, text: "the export thing is broken, it doesn't work" },
  { label: "Full outage", hint: "P1 — escalates immediately", icon: PlugZap, text: "URGENT! The entire app is down for our whole company, nobody can log in and we have a launch in an hour!!" },
  { label: "Refund threat", hint: "Sensitive — escalates", icon: CreditCard, text: "I was double charged $400 this month and I want a full refund right now or I'm disputing with my bank and leaving." },
  { label: "Lost 2FA", hint: "Security — routed to a human", icon: ShieldX, text: "I lost my phone with my authenticator app and I have no backup codes. I need into my account." },
  { label: "Off-topic", hint: "Declined, out of scope", icon: MessageSquareOff, text: "What's a good recipe for lasagna?" },
];

const STATUS: Record<string, { label: string; pill: string; dot: string }> = {
  auto_resolved: { label: "Auto-resolved", pill: "text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30 dark:border-emerald-500/25", dot: "bg-emerald-500 dark:bg-emerald-400" },
  routed: { label: "Routed", pill: "text-sky-700 dark:text-sky-300 bg-sky-500/10 border-sky-500/30 dark:border-sky-500/25", dot: "bg-sky-500 dark:bg-sky-400" },
  escalated: { label: "Escalated", pill: "text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30 dark:border-rose-500/25", dot: "bg-rose-500 dark:bg-rose-400" },
  gathering_info: { label: "Gathering info", pill: "text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30 dark:border-amber-500/25", dot: "bg-amber-500 dark:bg-amber-400" },
  out_of_scope: { label: "Declined", pill: "text-zinc-600 dark:text-zinc-300 bg-zinc-500/10 border-zinc-500/30 dark:border-zinc-500/25", dot: "bg-zinc-500 dark:bg-zinc-400" },
};

function traceVisual(name: string): { Icon: LucideIcon; tone: string } {
  const n = name.toLowerCase();
  if (n.includes("escalate")) return { Icon: AlertTriangle, tone: "text-rose-600 dark:text-rose-300 bg-rose-500/10 ring-rose-500/20 dark:ring-rose-500/25" };
  if (n.includes("auto-resolve")) return { Icon: CheckCircle2, tone: "text-emerald-600 dark:text-emerald-300 bg-emerald-500/10 ring-emerald-500/20 dark:ring-emerald-500/25" };
  if (n.includes("knowledge")) return { Icon: BookOpen, tone: "text-emerald-600 dark:text-emerald-300 bg-emerald-500/10 ring-emerald-500/20 dark:ring-emerald-500/25" };
  if (n.includes("route")) return { Icon: Share2, tone: "text-sky-600 dark:text-sky-300 bg-sky-500/10 ring-sky-500/20 dark:ring-sky-500/25" };
  if (n.includes("required") || n.includes("gather")) return { Icon: ListChecks, tone: "text-amber-600 dark:text-amber-300 bg-amber-500/10 ring-amber-500/20 dark:ring-amber-500/25" };
  if (n.includes("declin")) return { Icon: ShieldX, tone: "text-zinc-600 dark:text-zinc-300 bg-zinc-500/10 ring-zinc-500/20 dark:ring-zinc-500/25" };
  if (n.includes("guardrail")) return { Icon: ShieldCheck, tone: "text-violet-600 dark:text-violet-300 bg-violet-500/10 ring-violet-500/20 dark:ring-violet-500/25" };
  if (n.includes("classify")) return { Icon: Tags, tone: "text-indigo-600 dark:text-indigo-300 bg-indigo-500/10 ring-indigo-500/20 dark:ring-indigo-500/25" };
  return { Icon: HelpCircle, tone: "text-slate-500 dark:text-slate-300 bg-slate-500/10 dark:bg-white/5 ring-slate-400/20 dark:ring-white/10" };
}

const PROVIDER_LABEL: Record<string, string> = { anthropic: "Claude", openai: "OpenAI", google: "Gemini" };

function newTicketId() {
  return "TKT-" + Math.floor(1000 + Math.random() * 9000);
}

export default function Home() {
  const [ticketId, setTicketId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [trace, setTrace] = useState<TraceItem[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [meta, setMeta] = useState<Meta | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const turnRef = useRef(0);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const traceEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => setTicketId(newTicketId()), []);
  useEffect(() => setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light"), []);
  useEffect(() => {
    fetch("/api/meta").then((r) => r.json()).then(setMeta).catch(() => {});
  }, []);
  useEffect(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), [messages]);
  useEffect(() => traceEndRef.current?.scrollIntoView({ behavior: "smooth" }), [trace]);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("theme", next);
    } catch {}
  }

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

  const providerName = meta ? PROVIDER_LABEL[meta.provider] ?? meta.provider : "";
  const btn =
    "border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.02] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white";

  return (
    <div className="flex flex-col h-screen text-sm text-slate-700 dark:text-slate-200">
      {/* Top bar */}
      <header className="flex items-center justify-between gap-4 px-5 h-16 border-b border-slate-200 dark:border-white/[0.07] bg-white/70 dark:bg-white/[0.015] backdrop-blur-xl">
        <div className="flex items-center gap-3 min-w-0">
          <span className="grid place-items-center h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-500/20 to-sky-500/15 dark:from-indigo-500/30 dark:to-sky-500/20 ring-1 ring-black/5 dark:ring-white/10">
            <Sparkles className="h-[18px] w-[18px] text-indigo-600 dark:text-indigo-200" />
          </span>
          <div className="min-w-0">
            <h1 className="font-semibold tracking-tight leading-none text-slate-900 dark:text-slate-50">
              Triage Copilot
              <span className="ml-2 text-slate-500 font-normal hidden sm:inline">AI Support Intake Agent</span>
            </h1>
            <p className="text-[11px] text-slate-500 truncate mt-1">
              Classify · gather missing info · auto-resolve from knowledge-base (KB) · route · escalate to a human when it matters
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {meta && (
            <span
              title={`fast: ${meta.fast} · reasoning: ${meta.reasoning}`}
              className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400/60" />
              {providerName}
            </span>
          )}
          <button
            onClick={toggleTheme}
            title="Toggle light / dark theme"
            aria-label="Toggle light or dark theme"
            className={`grid place-items-center h-8 w-8 rounded-lg border transition ${btn}`}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            onClick={resetConversation}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition ${btn}`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New conversation</span>
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-white/[0.07]">
        {/* Chat */}
        <section className="lg:col-span-5 flex flex-col min-h-0">
          <PanelHeader>
            Conversation · <span className="text-slate-400 dark:text-slate-400 normal-case font-mono">{ticketId}</span>
          </PanelHeader>
          <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
            {messages.length === 0 ? (
              <EmptyChat onPick={send} />
            ) : (
              messages.map((m, i) => <Bubble key={i} role={m.role} text={m.content} />)
            )}
            {busy && <Working />}
            <div ref={chatEndRef} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="border-t border-slate-200 dark:border-white/[0.07] p-3 flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Describe a support issue…"
              disabled={busy}
              className="flex-1 rounded-xl bg-white dark:bg-white/[0.04] border border-slate-300 dark:border-white/10 px-3.5 py-2.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition focus:border-indigo-500 dark:focus:border-indigo-400/50 focus:bg-white dark:focus:bg-white/[0.06] disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2.5 font-medium text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-400 disabled:opacity-40 disabled:shadow-none"
            >
              <SendHorizontal className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>

        {/* Decision trace */}
        <section className="lg:col-span-4 flex flex-col min-h-0">
          <PanelHeader>Agent decision trace</PanelHeader>
          <div className="flex-1 overflow-y-auto px-5 py-5">
            {trace.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="No activity yet"
                body="Each reasoning step the agent takes appears here in real time — guardrail, classification, info-gathering, routing, and escalation."
              />
            ) : (
              <ol className="space-y-1">
                {trace.map((t, i) => {
                  const newTurn = i === 0 || trace[i - 1].turn !== t.turn;
                  const last = i === trace.length - 1;
                  return (
                    <li key={i} className="animate-rise">
                      {newTurn && (
                        <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400 dark:text-slate-600 mb-2 mt-3 first:mt-0">
                          Turn {t.turn}
                        </div>
                      )}
                      <TraceNode item={t} last={last && !newTurn} />
                    </li>
                  );
                })}
                <div ref={traceEndRef} />
              </ol>
            )}
          </div>
        </section>

        {/* Ticket queue */}
        <section className="lg:col-span-3 flex flex-col min-h-0">
          <PanelHeader>Ticket queue</PanelHeader>
          <div className="px-4 py-4 border-b border-slate-200 dark:border-white/[0.07] space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.025] p-3.5 shadow-sm dark:shadow-none">
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-semibold tracking-tight text-emerald-600 dark:text-emerald-300">{autonomousPct}%</span>
                <span className="text-[10px] uppercase tracking-[0.12em] text-slate-500">handled autonomously</span>
              </div>
              <div className="mt-2.5 h-1.5 rounded-full bg-slate-200 dark:bg-white/[0.06] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500 dark:from-emerald-400 dark:to-sky-400 transition-all duration-500"
                  style={{ width: `${autonomousPct}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              <Stat value={finalized.length} label="triaged" dot="bg-slate-400" />
              <Stat value={autoResolved} label="resolved" dot="bg-emerald-500 dark:bg-emerald-400" />
              <Stat value={routed} label="routed" dot="bg-sky-500 dark:bg-sky-400" />
              <Stat value={escalated} label="escalated" dot="bg-rose-500 dark:bg-rose-400" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
            {tickets.length === 0 ? (
              <EmptyState icon={Inbox} title="Queue is empty" body="Triaged tickets appear here, newest first, with their status and routing." />
            ) : (
              tickets.map((t) => <TicketCard key={t.id} t={t} />)
            )}
          </div>
        </section>
      </div>

      {error && (
        <div className="flex items-center justify-center gap-2 bg-rose-600 text-white text-xs px-4 py-2">
          <AlertTriangle className="h-3.5 w-3.5" />
          {error}
        </div>
      )}
    </div>
  );
}

function PanelHeader({ children }: { children: React.ReactNode }) {
  return (
    <div className="shrink-0 px-4 h-10 flex items-center text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500 border-b border-slate-200 dark:border-white/[0.07] bg-black/[0.015] dark:bg-white/[0.012]">
      {children}
    </div>
  );
}

function EmptyChat({ onPick }: { onPick: (t: string) => void }) {
  return (
    <div className="space-y-4">
      <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
        Send a support message, or try one of these to see the agent classify, gather information, resolve, route, or escalate:
      </p>
      <div className="grid sm:grid-cols-2 gap-2.5">
        {SCENARIOS.map((s) => (
          <button
            key={s.label}
            onClick={() => onPick(s.text)}
            className="group flex items-start gap-3 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] p-3 text-left shadow-sm dark:shadow-none transition hover:border-slate-300 dark:hover:border-white/20 hover:bg-slate-50 dark:hover:bg-white/[0.05]"
          >
            <span className="mt-0.5 grid place-items-center h-8 w-8 shrink-0 rounded-lg bg-slate-100 dark:bg-white/[0.05] ring-1 ring-slate-200 dark:ring-white/10 text-slate-600 dark:text-slate-300 transition group-hover:text-slate-900 dark:group-hover:text-white">
              <s.icon className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-slate-800 dark:text-slate-100 font-medium leading-tight">{s.label}</span>
              <span className="block text-[12px] text-slate-500 mt-0.5">{s.hint}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Bubble({ role, text }: { role: "user" | "assistant"; text: string }) {
  const isUser = role === "user";
  return (
    <div className={`flex items-end gap-2.5 animate-rise ${isUser ? "flex-row-reverse" : ""}`}>
      <span
        className={`grid place-items-center h-7 w-7 shrink-0 rounded-full text-[10px] font-semibold ring-1 ${
          isUser
            ? "bg-indigo-100 text-indigo-700 ring-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-200 dark:ring-indigo-400/30"
            : "bg-slate-100 text-slate-600 ring-slate-200 dark:bg-white/[0.06] dark:text-slate-300 dark:ring-white/10"
        }`}
      >
        {isUser ? "You" : "AI"}
      </span>
      <div
        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap ${
          isUser
            ? "bg-indigo-500 text-white rounded-br-md"
            : "bg-white text-slate-800 border border-slate-200 shadow-sm rounded-bl-md dark:bg-white/[0.04] dark:border-white/10 dark:text-slate-100 dark:shadow-none"
        }`}
      >
        {text}
      </div>
    </div>
  );
}

function Working() {
  return (
    <div className="flex items-end gap-2.5">
      <span className="grid place-items-center h-7 w-7 rounded-full bg-slate-100 text-slate-600 ring-1 ring-slate-200 text-[10px] font-semibold dark:bg-white/[0.06] dark:text-slate-300 dark:ring-white/10">
        AI
      </span>
      <div className="typing flex items-center gap-1 rounded-2xl rounded-bl-md bg-white border border-slate-200 shadow-sm px-3.5 py-3 dark:bg-white/[0.04] dark:border-white/10 dark:shadow-none">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      </div>
    </div>
  );
}

function TraceNode({ item, last }: { item: TraceItem; last: boolean }) {
  const { Icon, tone } = traceVisual(item.name);
  return (
    <div className="relative flex gap-3 pb-3">
      {!last && <span className="absolute left-[15px] top-8 bottom-0 w-px bg-slate-200 dark:bg-white/[0.08]" />}
      <span className={`relative z-10 grid place-items-center h-8 w-8 shrink-0 rounded-lg ring-1 ${tone}`}>
        <Icon className="h-[15px] w-[15px]" />
      </span>
      <div className="min-w-0 pt-0.5">
        <div className="flex items-center gap-2">
          <span className="text-slate-800 dark:text-slate-100 font-medium">{item.name}</span>
          {item.kind === "decision" && (
            <span className="rounded border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/[0.04] px-1.5 py-px text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              decision
            </span>
          )}
        </div>
        <p className="text-[12.5px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">{item.summary}</p>
      </div>
    </div>
  );
}

function Stat({ value, label, dot }: { value: number; label: string; dot: string }) {
  return (
    <div className="rounded-lg bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06] py-2 shadow-sm dark:shadow-none">
      <div className="flex items-center justify-center gap-1.5">
        <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
        <span className="text-base font-semibold text-slate-800 dark:text-slate-100 leading-none">{value}</span>
      </div>
      <div className="text-[9px] uppercase tracking-wider text-slate-500 mt-1">{label}</div>
    </div>
  );
}

function TicketCard({ t }: { t: Ticket }) {
  const s = STATUS[t.status] ?? STATUS.routed;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.025] p-3 space-y-2 shadow-sm dark:shadow-none animate-rise">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">{t.id}</span>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${s.pill}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
          {s.label}
        </span>
      </div>
      <p className="text-slate-800 dark:text-slate-100 leading-snug">{t.summary}</p>
      <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
        <Chip>{t.category}</Chip>
        <Chip>{t.severity}</Chip>
        <Chip>{t.sentiment}</Chip>
        <Chip>conf {t.confidence.toFixed(2)}</Chip>
      </div>
      {t.routedTo && (
        <div className="flex items-center gap-1.5 text-[11px] text-sky-600 dark:text-sky-300/90">
          <Share2 className="h-3 w-3" />
          {t.routedTo}
        </div>
      )}
      {t.escalationReasons?.length ? (
        <ul className="space-y-1 border-l-2 border-rose-500/40 dark:border-rose-500/30 pl-2.5">
          {t.escalationReasons.map((r, i) => (
            <li key={i} className="text-[11px] text-rose-600 dark:text-rose-300/90 leading-snug">{r}</li>
          ))}
        </ul>
      ) : null}
      {t.kbCitations?.length ? (
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-emerald-700 dark:text-emerald-300/90">
          <BookOpen className="h-3 w-3" />
          {t.kbCitations.map((c) => (
            <span key={c.id} className="rounded bg-emerald-500/10 px-1.5 py-0.5">{c.id}</span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-md bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.06] px-1.5 py-0.5">
      {children}
    </span>
  );
}

function EmptyState({ icon: Icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center text-center px-4 pt-8">
      <span className="grid place-items-center h-11 w-11 rounded-xl bg-slate-100 dark:bg-white/[0.03] ring-1 ring-slate-200 dark:ring-white/10 text-slate-400 dark:text-slate-500">
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-3 text-slate-700 dark:text-slate-300 font-medium">{title}</p>
      <p className="mt-1 text-[12px] text-slate-500 leading-relaxed max-w-[34ch]">{body}</p>
    </div>
  );
}
