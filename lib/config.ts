// Domain configuration for the IT/SaaS support triage agent.
// Everything domain-specific lives here so the architecture stays generic:
// swap this file (categories, slots, routing, KB) to retarget another domain.

export const CATEGORIES = [
  "billing",
  "bug",
  "outage",
  "account_access",
  "feature_request",
  "how_to",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const SEVERITIES = ["P1", "P2", "P3", "P4"] as const;
export type Severity = (typeof SEVERITIES)[number];

export type SlotDef = { key: string; label: string; question: string };

// Required information per category. The agent only asks for slots that are
// still missing from the conversation (targeted, conversational slot-filling).
export const REQUIRED_SLOTS: Record<Category, SlotDef[]> = {
  billing: [
    { key: "account_email", label: "account email", question: "What email is the account registered under?" },
    { key: "invoice_or_charge_id", label: "invoice / charge ID", question: "Which invoice number or charge ID is this about?" },
    { key: "amount", label: "amount in question", question: "What amount is in question?" },
  ],
  bug: [
    { key: "product_area", label: "product area / feature", question: "Which part of the product is affected?" },
    { key: "steps_to_reproduce", label: "steps to reproduce", question: "What steps reproduce the problem?" },
    { key: "expected_vs_actual", label: "expected vs. actual behavior", question: "What did you expect to happen, and what happened instead?" },
    { key: "environment", label: "environment (browser/OS/app version)", question: "What browser, OS, or app version are you on?" },
  ],
  outage: [
    { key: "affected_service", label: "affected service / region", question: "Which service or region is down for you?" },
    { key: "impact_scope", label: "who/what is impacted", question: "Is this affecting just you, your whole team, or all users?" },
  ],
  account_access: [
    { key: "account_email", label: "account email", question: "What email is on the account you can't access?" },
    { key: "error_message", label: "exact error message", question: "What exact message or screen do you see when you try?" },
  ],
  feature_request: [
    { key: "desired_outcome", label: "desired outcome", question: "What would you like to be able to do?" },
  ],
  how_to: [
    { key: "goal", label: "what you're trying to do", question: "What are you trying to accomplish?" },
  ],
  other: [],
};

// Which categories the agent should *attempt to auto-resolve* from the KB
// before routing to a human. (Outages/billing always involve a human.)
export const KB_ELIGIBLE: Category[] = ["how_to", "account_access", "bug", "feature_request"];

// Human queue each category routes to when not auto-resolved/escalated.
export const ROUTING: Record<Category, string> = {
  billing: "Billing Team",
  bug: "Tier-2 Engineering",
  outage: "Site Reliability / On-call",
  account_access: "Identity & Access",
  feature_request: "Product Backlog",
  how_to: "Support Tier-1",
  other: "Support Triage Lead",
};

// Decision thresholds (the engineered escalation logic, not just "ask the LLM").
export const THRESHOLDS = {
  // Below this classification confidence, we don't trust the routing -> escalate.
  minCategoryConfidence: 0.55,
  // KB answer must clear this to auto-resolve without a human.
  minKbConfidence: 0.7,
  // Max targeted follow-up rounds before we give up and escalate with partial info.
  maxFollowupRounds: 3,
};
