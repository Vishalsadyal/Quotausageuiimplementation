import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { prisma } from "src/lib/prisma";
import { getRazorpayClient } from "src/lib/billing";
import { getRazorpayKeyId } from "src/lib/payment-mode";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { TEAM_PLANS, teamPurchaseBlocker } from "src/lib/team-plans";
import { AUTO_RENEW_PLANS, autoRenewingOwners, recordAutoRenewEnded, teamRazorpayPlanId } from "src/lib/team-autorenew";

export const dynamic = "force-dynamic";

const schema = z.object({ plan: z.enum(AUTO_RENEW_PLANS), agencyName: z.string().trim().max(80).optional() });

/**
 * POST /api/billing/team-subscription { plan: team50 | team150 } : monthly auto-renew for an agency team plan.
 * Creates the Razorpay subscription; the first payment is confirmed by /verify (webhook as backup), and each
 * later monthly charge extends the team by 30 days (webhook subscription.charged).
 */
export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "billing.team_subscription"), limit: 8, windowMs: 60_000 });
    if (rl) return rl;
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    const { plan, agencyName } = schema.parse(await req.json());
    const blocker = await teamPurchaseBlocker(userId);
    if (blocker) return fail(blocker, 400, "NOT_ALLOWED");
    const running = (await autoRenewingOwners([userId])).get(userId);
    if (running) return fail("Auto-renew is already on for your team. Turn it off first to change the plan.", 409, "ALREADY_AUTO_RENEW");

    const planId = await teamRazorpayPlanId(plan);
    const razorpay = await getRazorpayClient();
    const subscription = await razorpay.subscriptions.create({
      plan_id: planId,
      total_count: 120,
      customer_notify: 1,
      notes: { userId, mode: "team_sub", teamPlan: plan, ...(agencyName ? { agencyName } : {}) },
    });
    return ok("Checkout created", {
      subscriptionId: subscription.id,
      plan,
      label: `${TEAM_PLANS[plan].label} - renews monthly, cancel anytime`,
      keyId: await getRazorpayKeyId(),
    });
  } catch (error) {
    return handleApiError(error, "Failed to start the team subscription");
  }
}

/** GET /api/billing/team-subscription : is auto-renew on for my team (and which plan). */
export async function GET() {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const s = (await autoRenewingOwners([authResult.auth.user.id])).get(authResult.auth.user.id);
    return ok("Auto-renew", { autoRenew: Boolean(s), teamPlan: s?.teamPlan || null });
  } catch (error) {
    return handleApiError(error, "Failed to read auto-renew");
  }
}

/** DELETE /api/billing/team-subscription : turn auto-renew off. The paid days stay; it just won't charge again. */
export async function DELETE() {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    const s = (await autoRenewingOwners([userId])).get(userId);
    if (!s) return fail("Auto-renew is not on", 404, "NOT_FOUND");
    const razorpay = await getRazorpayClient();
    // Cancel at the end of the paid month (no refund, no cut-off).
    await razorpay.subscriptions.cancel(s.subscriptionId, true).catch(async (e: unknown) => {
      // Already cancelled / completed on Razorpay's side: just record it.
      const sub = await razorpay.subscriptions.fetch(s.subscriptionId).catch(() => null);
      if (!sub || !["cancelled", "completed", "expired"].includes(String(sub.status))) throw e;
    });
    await recordAutoRenewEnded(userId, s.subscriptionId, "turned_off_by_owner");
    const team = await prisma.team.findUnique({ where: { ownerId: userId }, select: { planExpiresAt: true } });
    return ok("Auto-renew turned off", { planExpiresAt: team?.planExpiresAt?.toISOString() ?? null });
  } catch (error) {
    return handleApiError(error, "Failed to turn off auto-renew");
  }
}
