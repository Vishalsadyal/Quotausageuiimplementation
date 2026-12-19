import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { checkoutSchema } from "src/lib/schemas";
import { requireAuth } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { getRazorpayClient } from "src/lib/billing";
import { prisma } from "src/lib/prisma";
import { getRazorpayKeyId } from "src/lib/payment-mode";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { hasYearly, PLAN_DAYS, PLAN_LABEL, planAmountPaise, planYearlyPaise, YEAR_DAYS } from "src/lib/plans";
import { DiscountValidationError, evaluateDiscountForOrder, planDiscountContext } from "src/lib/discounts";
import { quoteUpgrade } from "src/lib/upsell";

/**
 * POST /api/billing/order  { plan, discountCode? }  (header x-idempotency-key)
 * Creates a one-time Razorpay order for a plan. A coupon is validated here, on the server, and the
 * plan, buyer and discount are written into the order's notes: /verify trusts only those.
 */
export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({
      key: rateLimitKey(req, "billing.order"),
      limit: 8,
      windowMs: 60_000,
    });
    if (rl) return rl;

    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    if (authResult.auth.user.role === "admin") {
      return fail("Admins cannot purchase plans", 400, "INVALID_ACTOR");
    }

    const body = checkoutSchema.parse(await req.json());
    const idempotencyKey = (req.headers.get("x-idempotency-key") || "").trim();
    if (idempotencyKey) {
      const eventId = `order_intent:${authResult.auth.user.id}:${idempotencyKey}`;
      const existing = await prisma.paymentEvent.findUnique({ where: { eventId } });
      if (existing) {
        const payload = existing.payload as Prisma.JsonObject | null;
        const data = payload?.orderData as Prisma.JsonObject | undefined;
        if (data) {
          return ok("Order already created", data as unknown as Record<string, unknown>);
        }
      }
    }

    const yearly = body.cycle === "yearly";
    if (yearly && !hasYearly(body.plan)) return fail(`${PLAN_LABEL[body.plan]} is a ${PLAN_DAYS[body.plan]}-day plan with no yearly price.`, 400, "NO_YEARLY");
    const days = yearly ? YEAR_DAYS : PLAN_DAYS[body.plan];
    if (yearly && body.discountCode) return fail("Coupons work on monthly plans. The yearly price already has 2 months free.", 400, "COUPON_MONTHLY_ONLY");
    const listPaise = yearly ? planYearlyPaise(body.plan) : planAmountPaise(body.plan);
    const baseRupees = Math.round(listPaise / 100);
    const applied = body.discountCode
      ? await evaluateDiscountForOrder({
          codeInput: body.discountCode,
          userId: authResult.auth.user.id,
          context: planDiscountContext(body.plan),
          baseRupees,
        })
      : null;
    // Monthly: one-time offers and credit for unused days of a lower plan (src/lib/upsell.ts).
    const quote = yearly ? null : await quoteUpgrade(authResult.auth.user.id, body.plan, { couponFinalRupees: applied ? applied.finalRupees : null });
    const coupon = quote ? (quote.couponUsed ? applied : null) : applied;
    const amount = quote ? quote.finalRupees * 100 : listPaise;
    const razorpay = await getRazorpayClient();

    const order = await razorpay.orders.create({
      amount,
      currency: "INR",
      receipt: `cp_${body.plan}${yearly ? "_y" : ""}_${Date.now()}`,
      notes: {
        userId: authResult.auth.user.id,
        userEmail: authResult.auth.user.email,
        plan: body.plan,
        mode: "one_time",
        cycle: body.cycle,
        days: String(days),
        baseRupees: String(baseRupees),
        ...(coupon
          ? {
              discountCode: coupon.code,
              discountCodeId: coupon.discountCodeId,
              discountRupees: String(coupon.discountRupees),
            }
          : {}),
        ...(quote?.offer ? { offerKey: quote.offer.key, offerRupees: String(quote.offer.rupees) } : {}),
        ...(quote?.credit
          ? { upgradeCreditRupees: String(quote.credit.rupees), creditFromPlan: quote.credit.fromPlan, creditDays: String(quote.credit.daysLeft) }
          : {}),
      },
    });

    const orderData = {
      provider: "razorpay",
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      plan: body.plan,
      cycle: body.cycle,
      days,
      baseRupees,
      finalRupees: Math.round(Number(order.amount) / 100),
      discountCode: coupon?.code || null,
      offer: quote?.offer || null,
      credit: quote?.credit || null,
      keyId: await getRazorpayKeyId(),
    };

    if (idempotencyKey) {
      const eventId = `order_intent:${authResult.auth.user.id}:${idempotencyKey}`;
      await prisma.paymentEvent.upsert({
        where: { eventId },
        create: {
          provider: "razorpay",
          eventId,
          eventType: "order.created",
          payload: { orderData } as Prisma.InputJsonValue,
          processedAt: new Date(),
        },
        update: {
          payload: { orderData } as Prisma.InputJsonValue,
          processedAt: new Date(),
        },
      });
    }

    return ok("Order created", orderData);
  } catch (error) {
    if (error instanceof DiscountValidationError) return fail(error.message, error.status, error.errorCode);
    return handleApiError(error, "Failed to create order");
  }
}
