import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { getRazorpayClient, verifyRazorpayOrderPaymentSignature } from "src/lib/billing";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { activateTeamPurchase, isTeamPlanKey, teamPlanPaise } from "src/lib/team-plans";

const schema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});
const PAID = new Set(["captured", "authorized"]);

/**
 * POST /api/billing/team-order/verify : after Razorpay checkout. Checks the signature, reads plan and buyer from
 * the Razorpay order (never the request), requires a completed payment of the right amount, then opens or renews
 * the team dashboard. Each payment counts once.
 */
export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "billing.team_order_verify"), limit: 15, windowMs: 60_000 });
    if (rl) return rl;
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    const body = schema.parse(await req.json());

    const valid = await verifyRazorpayOrderPaymentSignature({ orderId: body.razorpay_order_id, paymentId: body.razorpay_payment_id, signature: body.razorpay_signature });
    if (!valid) return fail("Invalid Razorpay signature", 401, "INVALID_SIGNATURE");

    const razorpay = await getRazorpayClient();
    const [order, payment] = await Promise.all([razorpay.orders.fetch(body.razorpay_order_id), razorpay.payments.fetch(body.razorpay_payment_id)]);
    const notes = (order.notes || {}) as Record<string, string>;
    if (notes.userId !== userId) return fail("This order belongs to another account", 403, "ORDER_USER_MISMATCH");
    if (notes.mode !== "team" || !isTeamPlanKey(notes.teamPlan)) return fail("This order is not a team plan purchase", 400, "INVALID_ORDER");
    if (payment.order_id !== order.id) return fail("Payment does not match the order", 400, "PAYMENT_ORDER_MISMATCH");
    if (!PAID.has(String(payment.status))) return fail("Payment was not completed. Nothing was changed.", 402, "PAYMENT_NOT_CAPTURED");
    const cycle = notes.cycle === "yearly" ? "yearly" : "monthly";
    if (Number(payment.amount) !== Number(order.amount) || Number(order.amount) !== teamPlanPaise(notes.teamPlan, cycle)) {
      return fail("Payment amount does not match the plan", 400, "AMOUNT_MISMATCH");
    }

    const result = await activateTeamPurchase({
      userId,
      plan: notes.teamPlan,
      paymentId: body.razorpay_payment_id,
      orderId: body.razorpay_order_id,
      amountPaise: Number(payment.amount),
      agencyName: notes.agencyName,
      source: "checkout",
      cycle,
    });
    return ok(result ? "Team plan active" : "Payment already processed", {
      plan: notes.teamPlan,
      created: result?.created ?? false,
      planExpiresAt: result?.team.planExpiresAt?.toISOString() ?? null,
      redirect: "/team",
    });
  } catch (error) {
    return handleApiError(error, "Failed to verify the team plan payment");
  }
}
