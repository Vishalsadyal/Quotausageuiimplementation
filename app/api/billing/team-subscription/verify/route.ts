import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { getRazorpayClient, verifyRazorpaySubscriptionPaymentSignature } from "src/lib/billing";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { activateTeamPurchase, isTeamPlanKey, teamPlanPaise } from "src/lib/team-plans";
import { autoRenewingOwners, canAutoRenew, recordAutoRenewStarted } from "src/lib/team-autorenew";

const schema = z.object({
  razorpay_payment_id: z.string().min(1),
  razorpay_subscription_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});
const PAID = new Set(["captured", "authorized"]);

/**
 * POST /api/billing/team-subscription/verify : first payment of a team auto-renew subscription. Plan, buyer and
 * amount are read from Razorpay (never the request); then the team opens or renews (+30 days). Each payment counts once.
 */
export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "billing.team_subscription_verify"), limit: 15, windowMs: 60_000 });
    if (rl) return rl;
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    const body = schema.parse(await req.json());
    const valid = await verifyRazorpaySubscriptionPaymentSignature({ paymentId: body.razorpay_payment_id, subscriptionId: body.razorpay_subscription_id, signature: body.razorpay_signature });
    if (!valid) return fail("Invalid Razorpay signature", 401, "INVALID_SIGNATURE");

    const razorpay = await getRazorpayClient();
    const [sub, payment] = await Promise.all([razorpay.subscriptions.fetch(body.razorpay_subscription_id), razorpay.payments.fetch(body.razorpay_payment_id)]);
    const notes = (sub.notes || {}) as Record<string, string>;
    if (notes.userId !== userId) return fail("This subscription belongs to another account", 403, "FORBIDDEN");
    if (notes.mode !== "team_sub" || !isTeamPlanKey(notes.teamPlan) || !canAutoRenew(notes.teamPlan)) return fail("This is not a team subscription", 400, "INVALID_SUBSCRIPTION");
    if (!PAID.has(String(payment.status))) return fail("Payment was not completed. Nothing was changed.", 402, "PAYMENT_NOT_CAPTURED");
    if (Number(payment.amount) !== teamPlanPaise(notes.teamPlan, "monthly")) return fail("Payment amount does not match the plan", 400, "AMOUNT_MISMATCH");

    const result = await activateTeamPurchase({
      userId,
      plan: notes.teamPlan,
      paymentId: body.razorpay_payment_id,
      orderId: body.razorpay_subscription_id,
      amountPaise: Number(payment.amount),
      agencyName: notes.agencyName,
      source: "checkout",
    });
    const running = (await autoRenewingOwners([userId])).get(userId);
    if (running?.subscriptionId !== body.razorpay_subscription_id) await recordAutoRenewStarted(userId, body.razorpay_subscription_id, notes.teamPlan);
    return ok(result ? "Team plan active, renews monthly" : "Payment already processed", {
      plan: notes.teamPlan,
      created: result?.created ?? false,
      planExpiresAt: result?.team.planExpiresAt?.toISOString() ?? null,
    });
  } catch (error) {
    return handleApiError(error, "Failed to verify the team subscription");
  }
}
