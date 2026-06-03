import type { ChatMessage } from "./types";

export function transcript(messages: ChatMessage[]): string {
  return messages
    .map((m) => `${m.role === "user" ? "User" : "Agent"}: ${m.content}`)
    .join("\n");
}

export function latestUser(messages: ChatMessage[]): string {
  return [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
}

// Number of times the agent has already replied — i.e. how many follow-up
// rounds we've spent trying to gather information.
export function followupRounds(messages: ChatMessage[]): number {
  return messages.filter((m) => m.role === "assistant").length;
}
