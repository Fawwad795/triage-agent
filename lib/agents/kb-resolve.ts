import { generateObject } from "ai";
import { REASONING_MODEL } from "../models";
import { kbAnswerSchema, type KbAnswer } from "../schemas";
import { searchKb, type RetrievedDoc } from "../kb";

// Attempt to resolve the request purely from retrieved KB articles. The model
// is instructed to abstain (canAutoResolve=false) rather than guess — this is
// the guardrail against hallucinated "solutions".
export async function tryKbResolve(
  query: string,
): Promise<{ answer: KbAnswer; docs: RetrievedDoc[] }> {
  const docs = searchKb(query, 3);

  const { object } = await generateObject({
    model: REASONING_MODEL,
    schema: kbAnswerSchema,
    maxRetries: 3,
    system: `You are a support resolution agent. Answer ONLY using the provided knowledge base articles.
- If the articles fully and confidently resolve the user's request, set canAutoResolve=true and write a clear answer that cites the article id inline, e.g. "(KB-001)".
- If they do not clearly resolve it, or the safe action requires a human (security, identity, refunds), set canAutoResolve=false, confidence low, and leave answer empty.
- Never invent steps that are not in the articles.`,
    prompt: `User request: ${query}\n\nKnowledge base articles:\n${docs
      .map((d) => `[${d.id}] ${d.title}\n${d.content}`)
      .join("\n\n")}`,
  });

  return { answer: object, docs };
}
