import { KB, type KbDoc } from "./kb-data";

export type RetrievedDoc = KbDoc & { score: number };

// Lexical (BM25-style) keyword retrieval — provider-neutral, no embeddings API
// required, and plenty accurate for a small curated KB. Title terms are
// weighted higher than body terms. The LLM (kb-resolve) still decides whether
// the retrieved docs actually answer the request, so rough recall is fine.

const STOP = new Set([
  "the", "a", "an", "to", "of", "and", "or", "is", "are", "i", "my", "me", "you",
  "it", "in", "on", "for", "how", "do", "can", "with", "this", "that", "be", "at",
  "your", "we", "us", "have", "has", "if", "but", "not", "no", "so", "as", "by",
]);

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(
    (t) => t.length > 1 && !STOP.has(t),
  );
}

type Indexed = { doc: KbDoc; title: Set<string>; body: Map<string, number> };
let index: Indexed[] | null = null;
let idf: Map<string, number> | null = null;

function build() {
  index = KB.map((doc) => {
    const title = new Set(tokenize(doc.title));
    const body = new Map<string, number>();
    for (const t of tokenize(doc.content)) body.set(t, (body.get(t) ?? 0) + 1);
    return { doc, title, body };
  });
  const df = new Map<string, number>();
  for (const e of index) {
    const terms = new Set([...e.title, ...e.body.keys()]);
    for (const t of terms) df.set(t, (df.get(t) ?? 0) + 1);
  }
  const N = index.length;
  idf = new Map();
  for (const [t, d] of df) idf.set(t, Math.log(1 + N / d));
}

export function searchKb(query: string, k = 3): RetrievedDoc[] {
  if (!index || !idf) build();
  const qTerms = [...new Set(tokenize(query))];
  const idfSum = qTerms.reduce((s, t) => s + (idf!.get(t) ?? 0), 0) || 1;

  return index!
    .map(({ doc, title, body }) => {
      let raw = 0;
      for (const t of qTerms) {
        const w = idf!.get(t) ?? 0;
        if (w === 0) continue;
        const inTitle = title.has(t) ? 1 : 0;
        const inBody = body.has(t) ? 1 : 0;
        // presence-based with title boost; saturates per term
        raw += w * Math.min(1, inTitle + 0.6 * inBody);
      }
      return { id: doc.id, title: doc.title, content: doc.content, score: raw / idfSum };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
