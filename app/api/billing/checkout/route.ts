import { NextRequest } from "next/server";
import { checkoutSchema } from "src/lib/schemas";
import { requireAuth } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { getOrCreatePlanRazorpayId, getRazorpayClient } from "src/lib/billing";
import { prisma } from "src/lib/prisma";
import { getRazorpayKeyId } from "src/lib/payment-mode";
import { hasAutopay, PLAN_RAZORPAY_ENV, planAmountPaise, planYearlyPaise } from "src/lib/plans";

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    if (authResult.auth.user.role === "admin") {
      return fail("Admins cannot purchase plans", 400, "INVALID_ACTOR");
    }

    const body = checkoutSchema.parse(await req.json());
    const user = await prisma.user.findUnique({ where: { id: authResult.auth.user.id } });
    if (!user) return fail("User not found", 404, "USER_NOT_FOUND");
    const existingSub = await prisma.subscription.findUnique({ where: { userId: user.id } });
    if (existingSub && existingSub.status === "active" && !existingSub.cancelAtPeriodEnd && existingSub.providerSubscriptionId && !existingSub.providerSubscriptionId.startsWith("one_time_")) {
      return fail("You already have an active subscription. Cancel it first to change plan.", 409, "ALREADY_SUBSCRIBED");
    }
    const devMockEnabled =
      process.env.NODE_ENV !== "production" &&
      (process.env.BILLING_DEV_MOCK_CHECKOUT || "false").toLowerCase() === "true";

    let planId: string;
    if (devMockEnabled) {
      const configured = process.env[PLAN_RAZORPAY_ENV[body.plan]];
      if (!configured) {
        const now = Date.now();
        const mockSubscriptionId = `mock_sub_${now}`;
        await prisma.subscription.upsert({
          where: { userId: user.id },
          create: {
            userId: user.id,
            provider: "razorpay",
            providerSubscriptionId: mockSubscriptionId,
            providerPlanId: `mock_plan_${body.plan}`,
            status: "trialing",
            plan: body.plan,
          },
          update: {
            providerSubscriptionId: mockSubscriptionId,
            providerPlanId: `mock_plan_${body.plan}`,
            status: "trialing",
            plan: body.plan,
          },
        });
        return ok("Checkout created (mock)", {
          provider: "razorpay",
          subscriptionId: mockSubscriptionId,
          plan: body.plan,
          keyId: await getRazorpayKeyId(),
          mock: true,
        });
      }
    }

    const yearly = body.cycle === "yearly";
    if (!hasAutopay(body.plan)) return fail("Starter is a one-time payment for 7 days, without autopay.", 400, "NO_AUTOPAY");
    planId = await getOrCreatePlanRazorpayId(body.plan, body.cycle);

    const razorpay = await getRazorpayClient();

    const subscription = await razorpay.subscriptions.create({
      plan_id: planId,
      // Up to 10 years either way (Razorpay needs a count).
      total_count: yearly ? 10 : 120,
      customer_notify: 1,
      notes: {
        userId: user.id,
        plan: body.plan,
        cycle: body.cycle,
      },
    });

    await prisma.subscription.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        provider: "razorpay",
        providerSubscriptionId: subscription.id,
        providerPlanId: planId,
        status: "trialing",
        plan: body.plan,
      },
      update: {
        providerSubscriptionId: subscription.id,
        providerPlanId: planId,
        status: "trialing",
        plan: body.plan,
      },
    });

    return ok("Checkout created", {
      provider: "razorpay",
      subscriptionId: subscription.id,
      plan: body.plan,
      cycle: body.cycle,
      amount: yearly ? planYearlyPaise(body.plan) : planAmountPaise(body.plan), // paise, for Admin > Checkouts
      keyId: await getRazorpayKeyId(),
    });
  } catch (error) {
    return handleApiError(error, "Failed to create checkout");
  }
}
