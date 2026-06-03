import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { LanguageModel } from "ai";

// Provider-agnostic model routing. Pick the provider with LLM_PROVIDER
// (openai | anthropic | google). Within a provider, a fast/cheap model handles
// classification & slot-filling and a stronger model handles KB-grounded
// answers. Both overridable via TRIAGE_FAST_MODEL / TRIAGE_MODEL.
const PROVIDER = (process.env.LLM_PROVIDER ?? "google").toLowerCase();

// Resolve a key from the first non-empty candidate. The TRIAGE_*_KEY fallbacks
// exist because some shells pre-set an empty ANTHROPIC_API_KEY that Node's
// --env-file / Next.js will not override, shadowing the real value.
function firstKey(...names: string[]): string | undefined {
  for (const n of names) {
    const v = process.env[n]?.trim();
    if (v) return v;
  }
  return undefined;
}

const openaiKey = firstKey("OPENAI_API_KEY", "TRIAGE_OPENAI_KEY");
const anthropicKey = firstKey("ANTHROPIC_API_KEY", "TRIAGE_ANTHROPIC_KEY");
const googleKey = firstKey("GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_API_KEY", "TRIAGE_GOOGLE_KEY");

const openai = createOpenAI({ apiKey: openaiKey });
// Pin the public endpoint so a stray ANTHROPIC_BASE_URL can't redirect us.
const anthropic = createAnthropic({ apiKey: anthropicKey, baseURL: "https://api.anthropic.com/v1" });
const google = createGoogleGenerativeAI({ apiKey: googleKey });

const DEFAULTS: Record<string, { fast: string; reasoning: string }> = {
  openai: { fast: "gpt-4.1-mini", reasoning: "gpt-4.1" },
  anthropic: { fast: "claude-haiku-4-5-20251001", reasoning: "claude-sonnet-4-6" },
  google: { fast: "gemini-2.5-flash", reasoning: "gemini-2.5-flash" },
};

const defaults = DEFAULTS[PROVIDER] ?? DEFAULTS.google;
export const FAST_MODEL_ID = process.env.TRIAGE_FAST_MODEL ?? defaults.fast;
export const REASONING_MODEL_ID = process.env.TRIAGE_MODEL ?? defaults.reasoning;

function model(id: string): LanguageModel {
  switch (PROVIDER) {
    case "openai":
      return openai(id);
    case "anthropic":
      return anthropic(id);
    case "google":
    default:
      return google(id);
  }
}

export const ACTIVE_PROVIDER = PROVIDER;
export const ACTIVE_KEY =
  PROVIDER === "openai" ? openaiKey : PROVIDER === "anthropic" ? anthropicKey : googleKey;
export const FAST_MODEL = model(FAST_MODEL_ID);
export const REASONING_MODEL = model(REASONING_MODEL_ID);
