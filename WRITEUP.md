# Triage Copilot — Write-up

**Live demo:** _add Vercel URL_ · **Code:** _add repo URL_

## Why this problem?

Every product team I've seen runs the same manual loop: a shared support inbox
where a person reads each ticket, figures out what it is, hunts down the missing
details, answers the easy ones, and forwards the rest to whoever owns it. It's
high-volume, repetitive, and — crucially — it mixes trivial requests ("how do I
reset my password?") with genuinely urgent ones ("the whole app is down") in one
undifferentiated queue. The cost isn't just wasted minutes; it's that the urgent
and sensitive cases get buried behind the routine ones. That's a workflow worth
automating, and it's a perfect fit for an agent because the *triage* is judgment
and routing, not deep expertise — so it can be automated while the hard cases are
handed to humans. I picked it over flashier options because the brief explicitly
rewards branching logic and knowing when to escalate, and triage is the example
that's hardest to fake: you can *watch* it make decisions.

## Who is the user?

The **support / triage lead and Tier-1 agents** who currently sort tickets by
hand. They want the routine volume handled and the important things surfaced
instantly with full context. The **customer** is the secondary user: they get an
instant, cited answer or a fast, well-briefed hand-off instead of a queue.

## Architecture — what's autonomous, what escalates

The agent is a supervisor-style pipeline of small, schema-validated steps:

1. **Guardrail + classify** (one fast model call) — scope, abuse, prompt-injection
   and PII checks, plus category, severity (P1–P4), sentiment, and a *confidence
   score*.
2. **Escalation gate** — **deterministic rules over those signals**, so the
   decision is auditable, not a black box.
3. **Slot-filling** — for routine tickets it asks *only* for the required fields
   still missing for that category.
4. **KB auto-resolution (RAG)** — retrieves articles and answers with citations,
   and **abstains rather than guessing** when unsure.
5. **Route / respond** — dispatches clear-cut tickets to the right team with a
   context packet, or escalates with the reasons attached.

**Autonomous (~80%):** classification, severity/sentiment, targeted follow-up
questions, cited KB auto-resolution, routing, context packaging, and safely
refusing out-of-scope or injection attempts.

**Escalated (~20%):** P1/P2 (outage, security, data loss), sensitive actions
(refund, deletion, security, legal), churn/anger, low classification confidence
(`< 0.55`), repeated failure to gather info, abusive content, or an explicit
request for a human.

Every step is streamed to a live **decision-trace** panel next to the chat and a
**ticket dashboard**, so a reviewer can see exactly why each ticket was resolved,
routed, or escalated. An offline **eval set** scores classification accuracy and
escalation precision/recall — it quantifies whether it escalates the *right* things.

**Stack:** Next.js 16 + TypeScript on Vercel, AI SDK v6 + OpenAI (model routing:
a fast model for classification, a stronger one for grounded answers), Zod for
structured outputs, an embeddings vector KB, NDJSON trace streaming, optional
Slack escalation alerts.

## What I learned

- **Make the escalation logic deterministic.** Letting the model both classify
  *and* decide whether to escalate was unpredictable; moving the gate to explicit
  rules over the model's structured signals made behavior auditable and testable.
- **Calibrated confidence is a feature.** A `confidence` field plus a threshold
  turned "I'm not sure" into a first-class escalation path instead of a confident
  wrong answer.
- **Abstention beats hallucination.** Instructing the KB step to refuse when the
  articles don't fully cover a request prevented plausible-but-wrong "solutions."
- **Don't interrogate urgent users.** The biggest design fix was escalating
  urgent/sensitive cases *before* slot-filling — nobody whose app is down should
  be asked a four-field questionnaire first.
