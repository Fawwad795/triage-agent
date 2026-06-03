import { ACTIVE_PROVIDER, FAST_MODEL_ID, REASONING_MODEL_ID } from "@/lib/models";

export const runtime = "nodejs";

// Lightweight metadata for the UI header (which provider/models are live).
export async function GET() {
  return Response.json({
    provider: ACTIVE_PROVIDER,
    fast: FAST_MODEL_ID,
    reasoning: REASONING_MODEL_ID,
  });
}
