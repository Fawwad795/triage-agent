import type { Ticket } from "./types";

// Optional real-world escalation notification. If SLACK_WEBHOOK_URL is set, we
// post the routed/escalated ticket to Slack; otherwise this is a no-op the
// trace records as "simulated".
export async function notify(ticket: Ticket): Promise<boolean> {
  const url = process.env.SLACK_WEBHOOK_URL;
  if (!url) return false;
  const lines = [
    `:rotating_light: *${ticket.status.replace("_", " ").toUpperCase()}* ${ticket.id} — ${ticket.summary}`,
    `• ${ticket.category} / ${ticket.severity} / ${ticket.sentiment} (conf ${ticket.confidence.toFixed(2)})`,
    ticket.routedTo ? `• Queue: ${ticket.routedTo}` : "",
    ticket.escalationReasons?.length ? `• Why escalated: ${ticket.escalationReasons.join("; ")}` : "",
  ].filter(Boolean);
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: lines.join("\n") }),
    });
    return true;
  } catch {
    return false;
  }
}
