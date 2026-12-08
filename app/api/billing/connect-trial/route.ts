import { NextRequest } from "next/server";
import { requireAuth } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { startConnectTrial } from "src/lib/upsell";

/** POST /api/billing/connect-trial: the one-time free Pro Connect days for an active Pro user (src/lib/upsell.ts). */
export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "billing.connect_trial"), limit: 5, windowMs: 60_000 });
    if (rl) return rl;
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    if (authResult.auth.user.role === "admin") return fail("Admins cannot start a trial", 400, "INVALID_ACTOR");
    const result = await startConnectTrial(authResult.auth.user.id);
    if (!result.ok) return fail(result.error, 400, "TRIAL_NOT_AVAILABLE");
    return ok("Pro Connect trial started", { until: result.until, days: result.days });
  } catch (error) {
    return handleApiError(error, "Failed to start the trial");
  }
}
