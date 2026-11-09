import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { getRazorpayClient } from "src/lib/billing";
import { getRazorpayKeyId } from "src/lib/payment-mode";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { TEAM_PERIOD_DAYS, TEAM_PLANS, TEAM_PLAN_KEYS, teamPlanPaise, teamPurchaseBlocker } from "src/lib/team-plans";

const schema = z.object({ plan: z.enum(TEAM_PLAN_KEYS), agencyName: z.string().trim().max(80).optional(), cycle: z.enum(["monthly", "yearly"]).default("monthly") });

/**
 * POST /api/billing/team-order { plan: team50 | team150 | team300 }
 * One-time Razorpay order for 30 days of a team plan. The buyer and plan go into the order notes; the verify
 * route (and the webhook) trust only those.
 */
export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "billing.team_order"), limit: 8, windowMs: 60_000 });
    if (rl) return rl;
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const { plan, agencyName, cycle } = schema.parse(await req.json());
    const blocker = await teamPurchaseBlocker(authResult.auth.user.id);
    if (blocker) return fail(blocker, 400, "NOT_ALLOWED");

    const info = TEAM_PLANS[plan];
    const razorpay = await getRazorpayClient();
    const order = await razorpay.orders.create({
      amount: teamPlanPaise(plan, cycle),
      currency: "INR",
      receipt: `cp_${plan}_${Date.now()}`,
      notes: { userId: authResult.auth.user.id, userEmail: authResult.auth.user.email, mode: "team", teamPlan: plan, cycle, ...(agencyName ? { agencyName } : {}) },
    });
    return ok("Order created", {
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      plan,
      label: cycle === "yearly" ? `${info.label} - 1 year (2 months free)` : `${info.label} - ${TEAM_PERIOD_DAYS} days`,
      keyId: await getRazorpayKeyId(),
    });
  } catch (error) {
    return handleApiError(error, "Failed to start the team plan checkout");
  }
}
