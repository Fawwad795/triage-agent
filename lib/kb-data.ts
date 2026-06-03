// Knowledge base for auto-resolution. Kept inline so it bundles on serverless
// with no filesystem reads; in production this would be a CMS / vector DB.
export type KbDoc = { id: string; title: string; content: string };

export const KB: KbDoc[] = [
  {
    id: "KB-001",
    title: "Reset your password",
    content:
      "If you forgot your password, go to the login page and click 'Forgot password'. Enter your account email and we'll send a reset link valid for 30 minutes. The link only works once. If it expired, request a new one. Reset emails can take up to 5 minutes and sometimes land in spam. You do not need to contact support for a standard password reset.",
  },
  {
    id: "KB-002",
    title: "Recover access when two-factor authentication (2FA) is lost",
    content:
      "If you lost your 2FA device, use one of the backup codes saved when you enabled 2FA, on the 'Use a backup code' link of the 2FA screen. If you have no backup codes, identity verification by the Identity & Access team is required for security — this cannot be self-served. Disabling 2FA entirely is a sensitive action and always handled by a human.",
  },
  {
    id: "KB-003",
    title: "Download invoices and receipts",
    content:
      "Admins can download invoices from Settings > Billing > Invoices. Each invoice has a 'Download PDF' button. Receipts for individual charges are under the same page. Only workspace admins can see billing. If you are not an admin, ask your workspace owner to grant the Billing Admin role.",
  },
  {
    id: "KB-004",
    title: "Export your data to CSV",
    content:
      "To export data, open the relevant table view and choose Export > CSV from the '...' menu. Exports over 50,000 rows are generated asynchronously and emailed to you as a download link. Exports include only columns visible in your current view, so unhide columns first if you need them.",
  },
  {
    id: "KB-005",
    title: "Known issue: CSV export missing the last column",
    content:
      "There is a known bug where CSV exports omit the final column when the view has exactly one hidden column. A fix is rolling out. Workaround: add any extra visible column at the end before exporting, then delete it from the file. Engineering is tracking this under issue EXP-412.",
  },
  {
    id: "KB-006",
    title: "API rate limits",
    content:
      "The REST API allows 60 requests per minute on the Free plan and 600 on Pro, per API key. Exceeding the limit returns HTTP 429 with a Retry-After header. Implement exponential backoff. Rate limits cannot be raised on Free; upgrade to Pro or contact sales for Enterprise limits.",
  },
  {
    id: "KB-007",
    title: "Set up single sign-on (SSO)",
    content:
      "SSO (SAML 2.0) is available on Enterprise plans. A workspace admin configures it under Settings > Security > SSO by pasting the IdP metadata URL. After enabling 'Require SSO', password login is disabled for members. Test with one admin account before enforcing org-wide to avoid lockouts.",
  },
  {
    id: "KB-008",
    title: "Supported browsers and minimum versions",
    content:
      "The web app supports the latest two versions of Chrome, Edge, Firefox, and Safari. Internet Explorer is not supported. If pages render blank, first try a hard refresh (Ctrl/Cmd+Shift+R) and disabling extensions, which resolves most rendering issues.",
  },
];
