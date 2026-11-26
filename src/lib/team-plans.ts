import { Prisma } from "@prisma/client";
import { prisma } from "src/lib/prisma";
import { writeAuditLog } from "src/lib/audit";
import { syncTeamCandidatePro } from "src/lib/team-core";

/**
 * Self-serve team plans for agencies (Pricing > Agencies > Buy). A paid Razorpay order (notes.mode = "team")
 * opens the team dashboard for the buyer's account, or renews / resizes their team: 30 days per payment.
 * Same sizes and prices as Admin > Users > Agency team plan and the pricing page.
 */

export const TEAM_PLAN_KEYS = ["team50", "team150", "team300"] as const;
export type TeamPlanKey = (typeof TEAM_PLAN_KEYS)[number];
export const TEAM_PLANS: Record<TeamPlanKey, { label: string; candidates: number; rupees: number }> = {
  team50: { label: "Team 50", candidates: 50, rupees: 5000 },
  team150: { label: "Team 150", candidates: 150, rupees: 13500 },
  team300: { label: "Team 300", candidates: 300, rupees: 24000 },
};
export const TEAM_PERIOD_DAYS = 30;
/** Yearly team plan: one payment for 365 days at 10 months' price (2 months free). */
export const TEAM_YEAR_DAYS = 365;
export function teamPlanPaise(plan: TeamPlanKey, cycle: "monthly" | "yearly" = "monthly") {
  return TEAM_PLANS[plan].rupees * 100 * (cycle === "yearly" ? 10 : 1);
}
const DAY_MS = 24 * 60 * 60 * 1000;

export function isTeamPlanKey(value: unknown): value is TeamPlanKey {
  return (TEAM_PLAN_KEYS as readonly string[]).includes(String(value));
}

/** Why this account can't buy a team plan (null = it can). */
export async function teamPurchaseBlocker(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, teamCandidate: { select: { id: true } } } });
  if (!user) return "Account not found";
  if (user.role !== "user") return "Admins cannot buy team plans";
  if (user.teamCandidate) return "This account is a candidate in an agency team. Use a different account for your own agency.";
  return null;
}

/**
 * After a verified, captured payment. Creates the team, or renews it (+30 days from its current end, or from now
 * if it has ended) and sets its size to the bought plan (never below the candidates it already has).
 * Safe to call twice for one payment (PaymentEvent.eventId = payment id).
 */
export async function activateTeamPurchase(input: {
  userId: string;
  plan: TeamPlanKey;
  paymentId: string;
  orderId: string;
  amountPaise: number;
  /** Name for a new team (agency signup); the owner's name otherwise. */
  agencyName?: string;
  source: "checkout" | "webhook";
  /** yearly = 365 days (paid 10 months' price). */
  cycle?: "monthly" | "yearly";
}) {
  const plan = TEAM_PLANS[input.plan];
  const periodDays = input.cycle === "yearly" ? TEAM_YEAR_DAYS : TEAM_PERIOD_DAYS;
  const now = new Date();
  const finalRupees = Math.round(input.amountPaise / 100);

  const result = await prisma.$transaction(async (tx) => {
    const seen = await tx.paymentEvent.findUnique({ where: { eventId: input.paymentId } });
    if (seen) return null;
    await tx.paymentEvent.create({
      data: {
        provider: "razorpay",
        eventId: input.paymentId,
        eventType: "order.paid",
        payload: {
          orderId: input.orderId,
          paymentId: input.paymentId,
          plan: input.plan,
          mode: "team",
          cycle: input.cycle || "monthly",
          baseRupees: Math.round(teamPlanPaise(input.plan, input.cycle) / 100),
          discountRupees: 0,
          finalRupees,
          source: `team_${input.source}`,
        } as Prisma.InputJsonValue,
        processedAt: now,
      },
    });

    const owner = await tx.user.findUnique({ where: { id: input.userId }, select: { name: true } });
    const existing = await tx.team.findUnique({ where: { ownerId: input.userId }, include: { _count: { select: { candidates: true } } } });
    if (existing) {
      const from = existing.planExpiresAt && existing.planExpiresAt > now ? existing.planExpiresAt.getTime() : now.getTime();
      const team = await tx.team.update({
        where: { id: existing.id },
        data: {
          status: "active",
          candidateLimit: Math.max(plan.candidates, existing._count.candidates),
          planExpiresAt: new Date(from + periodDays * DAY_MS),
          // A free team starts at 3 applies per candidate a day; a paid plan gets the normal default (10)
          // unless the agency already set more.
          ...(existing.dailyApplyCap < 10 ? { dailyApplyCap: 10 } : {}),
        },
      });
      return { team, created: false };
    }
    const team = await tx.team.create({
      data: {
        name: (input.agencyName || "").trim() || owner?.name || "My agency",
        ownerId: input.userId,
        candidateLimit: plan.candidates,
        planExpiresAt: new Date(now.getTime() + periodDays * DAY_MS),
        note: `Bought online: ${plan.label}`,
      },
    });
    return { team, created: true };
  });

  if (!result) return null;
  // Renewal: candidates' Team Pro runs until the new end date.
  if (!result.created) {
    const members = await prisma.teamCandidate.findMany({ where: { teamId: result.team.id, status: "active" }, select: { userId: true } });
    for (const m of members) await syncTeamCandidatePro(m.userId, result.team).catch(() => null);
  }
  // Revenue lists who paid from this entry (app/api/admin/revenue).
  await writeAuditLog({
    actorUserId: input.userId,
    action: "billing.plan_purchased",
    targetType: "payment",
    targetId: input.paymentId,
    metadataJson: { plan: input.plan, team: result.team.id, created: result.created, finalRupees, expiresAt: result.team.planExpiresAt?.toISOString() || null },
  }).catch(() => null);
  return result;
}
