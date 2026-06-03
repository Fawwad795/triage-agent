import type { Category, Severity } from "./config";

export type TicketStatus =
  | "auto_resolved"
  | "routed"
  | "escalated"
  | "gathering_info"
  | "out_of_scope";

export type KbCitation = { id: string; title: string };

// The structured outcome the agent produces for a turn. The client keeps a
// running list of these to render the ticket / escalation dashboard, so the
// server can stay stateless (Vercel-friendly).
export type Ticket = {
  id: string;
  createdAt: string;
  status: TicketStatus;
  category: Category;
  severity: Severity;
  summary: string;
  sentiment: string;
  confidence: number;
  routedTo?: string;
  escalationReasons?: string[];
  kbCitations?: KbCitation[];
};

// One step in the agent's reasoning, streamed live to the trace panel.
export type TraceEvent =
  | { kind: "stage"; name: string; summary: string; data?: unknown }
  | { kind: "decision"; name: string; summary: string; data?: unknown }
  | { kind: "message"; text: string }
  | { kind: "ticket"; ticket: Ticket }
  | { kind: "error"; message: string }
  | { kind: "done" };

export type ChatMessage = { role: "user" | "assistant"; content: string };
