import crypto from "crypto";
import { NextRequest } from "next/server";
import { fail, handleApiError, ok } from "src/lib/api";
import { prisma } from "src/lib/prisma";
import { verifyRazorpayWebhook } from "src/lib/billing";
import { recordSubscriptionCharge } from "src/lib/subscriptions";
import { isPaidPlan } from "src/lib/plans";
import { activateAgencyPayment } from "src/lib/agency";
import { activateTeamPurchase, isTeamPlanKey, TEAM_PLANS, teamPlanPaise } from "src/lib/team-plans";
import { autoRenewingOwners, recordAutoRenewEnded, recordAutoRenewStarted } from "src/lib/team-autorenew";

function toPlan(value: string | undefined) {
  return isPaidPlan(value) ? value : "free";
}

export async function POST(req: NextRequest) {
  try {
    const bodyRaw = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";
    if (!verifyRazorpayWebhook(bodyRaw, signature)) {
      return fail("Invalid webhook signature", 401, "INVALID_SIGNATURE");
    }

    const payload = JSON.parse(bodyRaw) as Record<string, any>;
    const eventType = String(payload.event || "unknown");
    const eventIdHeader = req.headers.get("x-razorpay-event-id");
    const eventId = eventIdHeader || crypto.createHash("sha256").update(bodyRaw).digest("hex");

    const existing = await prisma.paymentEvent.findUnique({ where: { eventId } });
    if (existing) return ok("Event already processed", { eventId });

    await prisma.paymentEvent.create({
      data: {
        provider: "razorpay",
        eventId,
        eventType,
        payload,
      },
    });

    // Admin > Agency payment link paid: activate the plan for the candidate named in the link notes.
    const linkEntity = payload.payload?.payment_link?.entity;
    if (eventType === "payment_link.paid" && linkEntity?.notes?.source === "agency") {
      const linkPayment = payload.payload?.payment?.entity;
      const linkPlan = toPlan(linkEntity.notes.plan as string | undefined);
      const linkUserId = linkEntity.notes.userId as string | undefined;
      if (linkUserId && linkPlan !== "free" && linkPayment?.id) {
        await activateAgencyPayment({
          userId: linkUserId,
          plan: linkPlan,
          paymentId: String(linkPayment.id),
          amountPaise: Number(linkPayment.amount) || Number(linkEntity.amount_paid) || 0,
          linkId: String(linkEntity.id),
          days: linkEntity.notes?.days,
        });
      }
    }

    // Team plan bought on the website: the checkout page normally activates it (/api/billing/team-order/verify);
    // this is the backup when the browser closed first. Needs the "order.paid" event on the Razorpay webhook.
    const orderEntity = payload.payload?.order?.entity;
    const orderPayment = payload.payload?.payment?.entity;
    if (eventType === "order.paid" && orderEntity?.notes?.mode === "team" && isTeamPlanKey(orderEntity.notes.teamPlan) && orderEntity.notes.userId && orderPayment?.id) {
      const teamPlan = orderEntity.notes.teamPlan;
      const teamCycle = orderEntity.notes.cycle === "yearly" ? "yearly" : "monthly";
      if (Number(orderPayment.amount) === teamPlanPaise(teamPlan, teamCycle)) {
        await activateTeamPurchase({
          userId: String(orderEntity.notes.userId),
          plan: teamPlan,
          paymentId: String(orderPayment.id),
          orderId: String(orderEntity.id),
          amountPaise: Number(orderPayment.amount),
          agencyName: orderEntity.notes.agencyName ? String(orderEntity.notes.agencyName) : undefined,
          source: "webhook",
          cycle: teamCycle,
        });
      }
    }

    const subscriptionEntity = payload.payload?.subscription?.entity;
    // Agency team auto-renew (Team 50 / 150 monthly): each charge adds 30 days; cancel / halt / complete ends it.
    if (subscriptionEntity?.notes?.mode === "team_sub") {
      const subId = String(subscriptionEntity.id || "");
      const owner = String(subscriptionEntity.notes.userId || "");
      const teamPlan = subscriptionEntity.notes.teamPlan;
      const pay = payload.payload?.payment?.entity;
      if (eventType === "subscription.charged" && owner && pay?.id && isTeamPlanKey(teamPlan) && Number(pay.amount) === teamPlanPaise(teamPlan, "monthly")) {
        await activateTeamPurchase({
          userId: owner,
          plan: teamPlan,
          paymentId: String(pay.id),
          orderId: subId,
          amountPaise: Number(pay.amount),
          agencyName: subscriptionEntity.notes.agencyName ? String(subscriptionEntity.notes.agencyName) : undefined,
          source: "webhook",
        });
        if ((await autoRenewingOwners([owner])).get(owner)?.subscriptionId !== subId) await recordAutoRenewStarted(owner, subId, teamPlan);
      } else if (owner && ["subscription.cancelled", "subscription.halted", "subscription.completed"].includes(eventType)) {
        if ((await autoRenewingOwners([owner])).get(owner)?.subscriptionId === subId) await recordAutoRenewEnded(owner, subId, eventType.replace("subscription.", ""));
      }
      await prisma.paymentEvent.update({ where: { eventId }, data: { processedAt: new Date() } });
      return ok("Webhook processed", { eventId, eventType });
    }
    const providerSubscriptionId = subscriptionEntity?.id as string | undefined;
    const userId = subscriptionEntity?.notes?.userId as string | undefined;
    const plan = toPlan(subscriptionEntity?.notes?.plan as string | undefined);

    const paymentEntity = payload.payload?.payment?.entity;
    if (providerSubscriptionId && userId) {
      const periodStart = subscriptionEntity?.current_start ? new Date(subscriptionEntity.current_start * 1000) : null;
      const periodEnd = subscriptionEntity?.current_end ? new Date(subscriptionEntity.current_end * 1000) : null;

      if (eventType === "subscription.charged" && paymentEntity?.id && plan !== "free") {
        // A successful charge (first payment or renewal): the only event that grants or extends access.
        await recordSubscriptionCharge({
          userId,
          plan,
          subscriptionId: providerSubscriptionId,
          providerPlanId: subscriptionEntity?.plan_id,
          paymentId: String(paymentEntity.id),
          amountPaise: Number(paymentEntity.amount) || 0,
          periodStart,
          periodEnd,
        });
      } else {
        // Everything else only keeps the status in step. The user's plan is never changed here: a cancelled
        // or failed subscription simply stops renewing, and the plan ends when the paid period does.
        const statusMap: Record<string, "active" | "past_due" | "cancelled" | "expired"> = {
          "subscription.activated": "active",
          "subscription.cancelled": "cancelled",
          "subscription.halted": "past_due",
          "subscription.completed": "expired",
        };
        const mappedStatus = statusMap[eventType];
        const existingSub = await prisma.subscription.findUnique({ where: { userId } });
        if (mappedStatus && existingSub?.providerSubscriptionId === providerSubscriptionId) {
          await prisma.subscription.update({
            where: { userId },
            data: { status: mappedStatus, cancelAtPeriodEnd: mappedStatus === "cancelled" ? true : existingSub.cancelAtPeriodEnd },
          });
        }
      }
    }

    await prisma.paymentEvent.update({
      where: { eventId },
      data: { processedAt: new Date() },
    });

    return ok("Webhook processed", { eventId, eventType });
  } catch (error) {
    return handleApiError(error, "Webhook processing failed");
  }
}
