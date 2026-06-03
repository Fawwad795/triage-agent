import { runTriage } from "@/lib/agents/orchestrator";
import type { ChatMessage, TraceEvent } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

// Streams the agent's decision trace as newline-delimited JSON (NDJSON) so the
// UI can render each step live as it happens.
export async function POST(req: Request) {
  let body: { ticketId?: string; messages?: ChatMessage[] };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { ticketId, messages } = body;
  if (!ticketId || !Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: "ticketId and a non-empty messages array are required" }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: TraceEvent) =>
        controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        await runTriage(ticketId, messages, emit);
      } catch (err) {
        emit({ kind: "error", message: err instanceof Error ? err.message : "Unexpected error" });
        emit({ kind: "done" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
