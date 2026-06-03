import { generateText } from "ai";
import { FAST_MODEL } from "../models";
import type { ChatMessage } from "../types";
import { transcript } from "../util";

export type RespondMode =
  | "gathering_info"
  | "auto_resolved"
  | "routed"
  | "escalated"
  | "out_of_scope"
  | "abusive";

export type RespondCtx = {
  mode: RespondMode;
  messages: ChatMessage[];
  ticketId: string;
  missingQuestions?: string[];
  kbAnswer?: string;
  routedTo?: string;
};

const SYSTEM = `You are a warm, concise customer-support assistant for a B2B SaaS product.
Write ONLY the next message to the user as plain text (no markdown headings, 1-4 short sentences).
Hard rules: never promise refunds, credits, SLAs, or timelines you weren't given; never perform or promise security/account changes yourself; don't invent ticket details.`;

function instruction(ctx: RespondCtx): string {
  switch (ctx.mode) {
    case "gathering_info":
      return `Acknowledge briefly, then ask ONLY for these missing details in one natural message: ${ctx.missingQuestions?.join(" ")}`;
    case "auto_resolved":
      return `Share this verified solution in your own warm words, preserving the (KB-xxx) citations: "${ctx.kbAnswer}". End by asking if that resolved it. Reference ${ctx.ticketId}.`;
    case "routed":
      return `Tell the user their request is logged as ${ctx.ticketId} and routed to the ${ctx.routedTo} queue, who will follow up. Set a calm expectation; do not promise a specific time.`;
    case "escalated":
      return `Acknowledge the seriousness, say you've prioritized it and are bringing in a human specialist (${ctx.routedTo}) right away under reference ${ctx.ticketId}. Be reassuring without over-promising.`;
    case "out_of_scope":
      return `Politely explain this desk only handles product support for the SaaS app, so you can't help with this request, and suggest a more appropriate channel if obvious.`;
    case "abusive":
      return `Stay calm and professional, set a brief boundary that you're here to help but need respectful communication, and let them know a human (${ctx.routedTo}) will take over (${ctx.ticketId}).`;
  }
}

export async function respond(ctx: RespondCtx): Promise<string> {
  const { text } = await generateText({
    model: FAST_MODEL,
    maxRetries: 3,
    system: SYSTEM,
    prompt: `${transcript(ctx.messages)}\n\n[Instruction for your reply]\n${instruction(ctx)}`,
  });
  return text.trim();
}
