import { generateObject } from "ai";
import { FAST_MODEL } from "../models";
import { slotsSchema } from "../schemas";
import { REQUIRED_SLOTS, type Category } from "../config";
import type { ChatMessage } from "../types";
import { transcript } from "../util";

export type SlotStatus = {
  key: string;
  label: string;
  question: string;
  present: boolean;
  value: string;
};

// Extract which required fields the conversation already satisfies, so the
// orchestrator can ask only for what's missing.
export async function checkSlots(
  category: Category,
  messages: ChatMessage[],
): Promise<SlotStatus[]> {
  const defs = REQUIRED_SLOTS[category];
  if (defs.length === 0) return [];

  const { object } = await generateObject({
    model: FAST_MODEL,
    schema: slotsSchema,
    maxRetries: 3,
    system:
      "You extract which required pieces of information the user has already supplied for a support ticket. Only mark a field present if the user clearly provided it.",
    prompt: `Category: ${category}\nRequired fields:\n${defs
      .map((d) => `- ${d.key}: ${d.label}`)
      .join("\n")}\n\nConversation:\n${transcript(
      messages,
    )}\n\nFor each required field key above, report present (boolean) and the extracted value.`,
  });

  // Merge model output onto our canonical defs (defensive against missing keys).
  return defs.map((d) => {
    const found = object.slots.find((s) => s.key === d.key);
    return {
      key: d.key,
      label: d.label,
      question: d.question,
      present: Boolean(found?.present),
      value: found?.value ?? "",
    };
  });
}
