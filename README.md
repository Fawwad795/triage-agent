# Triage Copilot — AI Support Intake Agent

An **agentic** support-desk triage bot for an IT/SaaS product. It reads an incoming
request, **classifies** it, **gathers any missing information** conversationally,
**auto-resolves** common issues from a knowledge base with citations, **routes**
clear-cut tickets to the right team, and **escalates to a human** the moment a
request is urgent, sensitive, ambiguous, or hostile — packaging full context on
the way out.

Built for the Rayn "Workflow Automation" case study: handle ~80% of the triage
workflow autonomously, escalate the rest with judgment.

> Live demo: https://triage-agent-opal.vercel.app

---

## The problem & the user

Support teams hand-sort every inbound ticket. Most are routine (password resets,
"how do I…", billing questions) and could be resolved or routed without a human —
but they sit in the same queue as the genuinely urgent ones (a P1 outage, a
security report, an angry customer threatening to churn), so urgent issues get
buried and response times slip.

- **Primary user:** the support / triage lead and Tier-1 agents who currently
  triage by hand.
- **Secondary user:** the customer, who gets an instant correct answer or a fast,
  well-informed hand-off instead of waiting in a queue.

The agent automates the **triage** workflow (classify → gather → resolve/route →
escalate), not the human expertise — that's exactly what it escalates.

## Architecture

A supervisor-style pipeline of specialized steps. Each step is a small,
schema-validated unit; the escalation decision is **deterministic rules over the
triage signals**, so "when to involve a human" is auditable rather than a black box.

```mermaid
flowchart TD
  U[Incoming message] --> G{Guardrail<br/>scope · abuse · injection · PII}
  G -- out of scope / injection --> D[Refuse safely · no ticket]
  G -- ok --> C[Classify<br/>category · severity · sentiment · confidence]
  C --> E{Escalation gate}
  E -- P1/P2 · sensitive · churn · low-confidence<br/>· abusive · asks-for-human --> H[[Escalate to human queue<br/>+ context packet]]
  E -- routine --> S{Required info complete?}
  S -- missing --> Q[Ask ONLY for missing fields] --> U
  S -- complete --> K{KB-eligible category?}
  K -- yes --> R{Confident KB answer?}
  R -- yes --> A[Auto-resolve with citations]
  R -- no --> RT[Route to right team<br/>+ context packet]
  K -- no --> RT
```

### What it decides autonomously vs. escalates

| Autonomous (~80%) | Escalated to a human (~20%) |
| --- | --- |
| Classification, severity, sentiment, confidence | P1 / P2 (outage, security, data loss) |
| Asking only for missing required fields | Sensitive actions (refund, deletion, security, legal) |
| KB auto-resolution of common issues (cited) | Churn / legal / PR risk, or an angry customer |
| Routing clear-cut tickets to the right team | Low classification confidence (`< 0.55`) |
| Building the context packet for handoff | Repeated failure to gather required info |
| Refusing out-of-scope / prompt-injection safely | User explicitly asks for a human; abusive content |

### Graceful failure

- **Out of scope / prompt injection** → refused safely; instructions never disclosed; no ticket created.
- **Messy / vague input** → the agent asks targeted follow-ups; after `maxFollowupRounds` it escalates with partial info instead of looping.
- **No confident KB answer** → it abstains (never invents a fix) and routes to a human.
- **Schema-validated** every step (Zod), so malformed model output is caught, not propagated.

## Tech stack

- **Next.js 16 (App Router) + TypeScript**, deployed on **Vercel**.
- **AI SDK v6 (`ai`)** with a **provider-agnostic** layer — switch between **OpenAI, Anthropic Claude, and Google Gemini** with one env var (`LLM_PROVIDER`); `generateObject` gives schema-validated structured outputs on any of them.
- **Model routing** — a fast model for classification/slots, a stronger model for KB-grounded answers (both overridable via env).
- **Zod** for every structured step and the typed escalation signals.
- **Lexical (BM25-style) KB retrieval** — no embeddings dependency, provider-neutral; swappable for a vector DB.
- **NDJSON streaming** of the agent's decision trace to the UI (chat · live trace · ticket dashboard).
- **lucide-react** icons; Tailwind CSS v4. Optional **Slack webhook** for real escalation/routing alerts.

## Run it locally

```bash
npm install
cp .env.example .env.local   # set LLM_PROVIDER and your API key
npm run dev                  # http://localhost:3000
```

Use the one-click scenario buttons (password reset, vague bug, outage, refund
threat, lost 2FA, off-topic) or type your own message, and watch the decision
trace and ticket queue update live.

## Evaluate it

A labeled golden set of messy tickets lives in `data/eval/golden.json`. The
harness reports classification accuracy and escalation precision/recall/F1 —
i.e. it quantifies *"does it escalate the right things?"*.

```bash
npm run eval
```

_Latest run (Anthropic Claude, 18 cases):_

```
Classification accuracy : 9/9 = 100%
Escalation precision    : 78%   recall 100%   F1 88%   accuracy 89%
Escalation confusion    : TP=7 FP=2 FN=0 TN=9
```

Note the deliberate bias: **recall is 100%** — the agent never fails to escalate a
genuinely urgent/sensitive ticket. The 2 false positives are it over-escalating
two bugs, which is the safe failure direction for triage (better a human glances
at a routine ticket than an urgent one slips through).

## Deploy (Vercel)

```bash
npm i -g vercel
vercel                          # link & deploy a preview
vercel env add LLM_PROVIDER production
vercel env add ANTHROPIC_API_KEY production   # or OPENAI_API_KEY / GOOGLE_GENERATIVE_AI_API_KEY
vercel --prod
```

## Project structure

```
app/
  page.tsx              # chat · live decision trace · ticket dashboard
  api/chat/route.ts     # runs the orchestrator, streams NDJSON trace events
lib/
  config.ts             # categories, required slots, routing map, thresholds
  schemas.ts            # Zod schemas for each stage
  models.ts             # provider-agnostic model routing (OpenAI/Claude/Gemini)
  kb.ts / kb-data.ts    # lexical (BM25-style) KB search + articles
  agents/
    analyze.ts          # guardrail + classification (one fast call)
    slots.ts            # required-info extraction
    kb-resolve.ts       # KB-grounded auto-resolution (abstains if unsure)
    decide.ts           # deterministic escalation gate + routing
    respond.ts          # the user-facing reply
    orchestrator.ts     # the decision flow, emits the trace
scripts/eval.ts         # offline evaluation against the golden set
data/eval/golden.json   # labeled test cases
```

## Limitations & production notes

- The ticket queue is per-session (client-side state) so the server stays
  stateless and Vercel-friendly. Production would persist to Postgres + a real
  ticketing system (Zendesk/Jira).
- KB uses lexical retrieval over a small inline corpus for the demo; swap
  `kb-data.ts` for your real docs and upgrade to a vector store for scale.
- Tracing is surfaced in-app; in production you'd also export to an LLM
  observability tool (LangSmith / Arize Phoenix / Langfuse).
