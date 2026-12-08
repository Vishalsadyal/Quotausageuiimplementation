import { NextRequest } from "next/server";
import { requireAuth } from "src/lib/guards";
import { handleApiError, ok } from "src/lib/api";
import { evaluateDiscountForOrder, planDiscountContext } from "src/lib/discounts";
import { PAID_PLANS, planAmountPaise } from "src/lib/plans";
import { connectTrialStatus, quoteUpgrades } from "src/lib/upsell";

/**
 * GET /api/billing/upgrade-quote?coupon=CODE
 * The monthly price of each plan for this user right now: one-time offer or coupon, then credit for the
 * unused days of their current plan. Display only: /api/billing/order works the price out again.
 */
export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    const code = (req.nextUrl.searchParams.get("coupon") || "").trim().slice(0, 32);

    // Coupon prices first (only when a coupon is given), then every plan's price from one read of the user's rows.
    const couponFinal: Partial<Record<string, number>> = {};
    if (code) {
      await Promise.all(
        PAID_PLANS.map(async (plan) => {
          try {
            const applied = await evaluateDiscountForOrder({
              codeInput: code,
              userId,
              context: planDiscountContext(plan),
              baseRupees: Math.round(planAmountPaise(plan) / 100),
            });
            if (applied) couponFinal[plan] = applied.finalRupees;
          } catch {
            // coupon not valid for this plan
          }
        })
      );
    }
    const [quotes, trial] = await Promise.all([
      quoteUpgrades(userId, PAID_PLANS, (plan) => couponFinal[plan] ?? null),
      // The trial is extra: prices still show if it can't be read.
      connectTrialStatus(userId).catch(() => null),
    ]);
    return ok("Upgrade prices", {
      quotes: Object.fromEntries(quotes.map((q) => [q.plan, q])),
      trial,
    });
  } catch (error) {
    return handleApiError(error, "Failed to get upgrade prices");
  }
}
