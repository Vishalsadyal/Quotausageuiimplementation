import type { Prisma, User, UserPlan } from "@prisma/client";
import { prisma } from "src/lib/prisma";
import { getPlanQuota } from "src/lib/quota";
import { fail } from "src/lib/api";
import { hasInterviewAi, hasUpworkCopilot } from "src/lib/plans";

/**
 * Timed plans. One-time purchases (from Oct 2026) and referral rewards last PLAN_PERIOD_DAYS.
 * planExpiresAt = null means the plan does not expire (users who paid before expiry existed keep
 * their plan). planAfterExpiry is where a timed plan falls back to: e.g. a permanent Pro user who
 * buys 30 days of Pro Connect returns to Pro, not Free.
 *
 *   expirePlanIfDue          lazily ends a timed plan (and applies a waiting referral reward)
 *   activatePurchasedPlan    after a verified payment
 *   grantRewardPlan          referral reward (applied now, or when a higher plan ends)
 */

export const PLAN_PERIOD_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Higher number = more features. A reward never replaces a higher active plan. */
export const PLAN_RANK: Record<UserPlan, number> = { free: 0, pro: 1, connect: 2, coach: 3 };

type Db = Prisma.TransactionClient | typeof prisma;

function planData(plan: UserPlan) {
  return { plan, quotaTotal: getPlanQuota(plan) };
}

/**
 * Ends the user's timed plan if its time is up: switches to a waiting referral reward, else back to
 * planAfterExpiry (or free). Returns the current user row. Cheap when nothing is due.
 */
export async function expirePlanIfDue<T extends Pick<User, "id" | "plan" | "planExpiresAt" | "planAfterExpiry"> & { planAfterExpiryUntil?: Date | null }>(
  user: T,
  now = new Date()
): Promise<T> {
  if (!user.planExpiresAt || user.planExpiresAt > now) return user;

  const waiting = await prisma.referralReward.findFirst({
    where: { userId: user.id, status: "pending" },
    orderBy: { createdAt: "asc" },
  });
  // planAfterExpiryUntil is only on rows read with it: read it here so a paused timed plan is never made permanent.
  const until =
    user.planAfterExpiryUntil !== undefined
      ? user.planAfterExpiryUntil
      : (await prisma.user.findUnique({ where: { id: user.id }, select: { planAfterExpiryUntil: true } }))?.planAfterExpiryUntil ?? null;
  // A paused timed plan whose time has also run out is gone too.
  const pausedEnded = Boolean(user.planAfterExpiry && until && until <= now);
  const fallback: UserPlan = pausedEnded ? "free" : user.planAfterExpiry || "free";
  const fallbackUntil = fallback === "free" ? null : until;

  if (waiting && PLAN_RANK[waiting.plan] > PLAN_RANK[fallback]) {
    const expiresAt = new Date(now.getTime() + waiting.days * DAY_MS);
    await prisma.$transaction([
      prisma.referralReward.update({ where: { id: waiting.id }, data: { status: "applied", appliedAt: now, expiresAt } }),
      prisma.user.update({
        where: { id: user.id },
        data: {
          ...planData(waiting.plan),
          planExpiresAt: expiresAt,
          planAfterExpiry: fallback === "free" ? null : fallback,
          // A paused timed plan waits out the reward too.
          planAfterExpiryUntil: fallbackUntil ? new Date(fallbackUntil.getTime() + waiting.days * DAY_MS) : null,
        },
      }),
    ]);
  } else if (fallbackUntil) {
    // A paused timed plan (e.g. Pro paused while 30 days of Pro Connect ran) comes back with its days.
    await prisma.user.update({
      where: { id: user.id },
      data: { ...planData(fallback), planExpiresAt: fallbackUntil, planAfterExpiry: null, planAfterExpiryUntil: null },
    });
    await prisma.subscription.updateMany({
      where: { userId: user.id, status: "active", providerPlanId: { startsWith: "one_time_" } },
      data: { plan: fallback, providerPlanId: `one_time_${fallback}`, currentPeriodEnd: fallbackUntil },
    });
  } else {
    await prisma.user.update({ where: { id: user.id }, data: { ...planData(fallback), planExpiresAt: null, planAfterExpiry: null, planAfterExpiryUntil: null } });
    await prisma.subscription.updateMany({ where: { userId: user.id, status: "active", providerPlanId: { startsWith: "one_time_" } }, data: { status: "expired" } });
  }
  const fresh = await prisma.user.findUnique({ where: { id: user.id } });
  return (fresh as unknown as T) || user;
}

type PlanTimes = Pick<User, "plan" | "planExpiresAt" | "planAfterExpiry"> & { planAfterExpiryUntil?: Date | null };
export const PLAN_TIMES_SELECT = { plan: true, planExpiresAt: true, planAfterExpiry: true, planAfterExpiryUntil: true } as const;

/**
 * New timed period for `plan`: extends the current one when it is the same plan, else starts now.
 * Switching away from another paid plan keeps it for afterwards: a permanent one as it is, a timed one
 * paused (it comes back with the days it had left), unless `consumeCurrent` (its unused days were
 * already credited against this purchase: src/lib/upsell.ts).
 */
export function nextPeriod(current: PlanTimes, plan: UserPlan, days: number, now: Date, consumeCurrent = false) {
  const end = (start: number) => new Date(start + days * DAY_MS);
  const sameTimedPlan = current.plan === plan && current.planExpiresAt && current.planExpiresAt > now;
  const keep = (after: UserPlan | null, until: Date | null) =>
    after && after !== plan && after !== "free" ? { planAfterExpiry: after, planAfterExpiryUntil: until } : { planAfterExpiry: null, planAfterExpiryUntil: null };
  if (sameTimedPlan) {
    // A paused timed plan underneath waits out the extra days too.
    const pausedUntil = current.planAfterExpiryUntil ? new Date(current.planAfterExpiryUntil.getTime() + days * DAY_MS) : null;
    return { planExpiresAt: end(current.planExpiresAt!.getTime()), ...keep(current.planAfterExpiry, pausedUntil) };
  }
  const below = keep(current.planAfterExpiry, current.planAfterExpiryUntil ?? null);
  const switching = current.plan !== plan && current.plan !== "free";
  // Coming from a permanent paid plan: return to it afterwards.
  if (switching && !current.planExpiresAt) return { planExpiresAt: end(now.getTime()), ...keep(current.plan, null) };
  const timeLeft = switching && current.planExpiresAt && current.planExpiresAt > now && !consumeCurrent;
  // A permanent plan underneath is worth more than the paused one: keep that.
  if (timeLeft && !(below.planAfterExpiry && !below.planAfterExpiryUntil)) {
    return { planExpiresAt: end(now.getTime()), ...keep(current.plan, new Date(current.planExpiresAt!.getTime() + days * DAY_MS)) };
  }
  return { planExpiresAt: end(now.getTime()), ...below };
}

/** After a verified payment: the plan for `days` (default PLAN_PERIOD_DAYS; 365 for yearly), extending an active period of the same plan. */
export async function activatePurchasedPlan(
  db: Db,
  userId: string,
  plan: UserPlan,
  now = new Date(),
  days = PLAN_PERIOD_DAYS,
  consumeCurrent = false
) {
  const current = await db.user.findUnique({ where: { id: userId }, select: PLAN_TIMES_SELECT });
  if (!current) throw new Error("User not found");
  if (current.plan === plan && !current.planExpiresAt) {
    // Already has this plan permanently (bought before expiry existed): nothing to time-limit.
    return { plan, planExpiresAt: null as Date | null };
  }
  const period = nextPeriod(current, plan, days, now, consumeCurrent);
  await db.user.update({ where: { id: userId }, data: { ...planData(plan), ...period } });
  return { plan, planExpiresAt: period.planExpiresAt };
}

/** Days a subscriber keeps the plan after the paid period ends, so a slightly late renewal never cuts them off. */
export const SUBSCRIPTION_GRACE_DAYS = 3;

/** After a successful subscription charge: the plan until the end of the paid period plus a short grace. */
export async function activateSubscriptionPlan(db: Db, userId: string, plan: UserPlan, paidUntil: Date, now = new Date()) {
  const current = await db.user.findUnique({ where: { id: userId }, select: PLAN_TIMES_SELECT });
  if (!current) throw new Error("User not found");
  if (current.plan === plan && !current.planExpiresAt) return { plan, planExpiresAt: null as Date | null };
  const period = nextPeriod(current, plan, 0, now);
  const planExpiresAt = new Date(Math.max(paidUntil.getTime(), now.getTime()) + SUBSCRIPTION_GRACE_DAYS * DAY_MS);
  await db.user.update({
    where: { id: userId },
    data: { ...planData(plan), planAfterExpiry: period.planAfterExpiry, planAfterExpiryUntil: period.planAfterExpiryUntil, planExpiresAt },
  });
  return { plan, planExpiresAt };
}

/**
 * Referral reward: `plan` for `days`. Applied now if it is an upgrade or extends the same timed
 * plan; kept "pending" while the user has a higher timed plan (applied when that ends); marked
 * "not_needed" when they already have this plan or better permanently.
 */
export async function grantRewardPlan(rewardId: string, now = new Date()) {
  const reward = await prisma.referralReward.findUnique({ where: { id: rewardId } });
  if (!reward || reward.status !== "pending") return reward;
  const user = await prisma.user.findUnique({ where: { id: reward.userId }, select: PLAN_TIMES_SELECT });
  if (!user) return reward;

  const currentRank = PLAN_RANK[user.plan];
  const rewardRank = PLAN_RANK[reward.plan];
  if (currentRank >= rewardRank && !user.planExpiresAt) {
    return prisma.referralReward.update({ where: { id: reward.id }, data: { status: "not_needed", note: `already on ${user.plan}` } });
  }
  if (currentRank > rewardRank) return reward; // higher timed plan: applied by expirePlanIfDue later

  const period = nextPeriod(user, reward.plan, reward.days, now);
  const [, applied] = await prisma.$transaction([
    prisma.user.update({ where: { id: reward.userId }, data: { ...planData(reward.plan), ...period } }),
    prisma.referralReward.update({ where: { id: reward.id }, data: { status: "applied", appliedAt: now, expiresAt: period.planExpiresAt } }),
  ]);
  return applied;
}

/**
 * Give `plan` for `days` (e.g. a feature-suggestion reward). Same rules as a referral reward, but
 * applied right away or not at all: "not_needed" when the user already has this plan or better
 * permanently, or a higher timed plan.
 */
export async function grantPlanDays(userId: string, plan: UserPlan, days: number, now = new Date()) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: PLAN_TIMES_SELECT });
  if (!user) throw new Error("User not found");
  const currentRank = PLAN_RANK[user.plan];
  const rank = PLAN_RANK[plan];
  if (currentRank > rank || (currentRank === rank && !user.planExpiresAt)) {
    return { status: "not_needed" as const, planExpiresAt: user.planExpiresAt };
  }
  // A lower paid plan that is still running (e.g. 30 days of Pro bought, 10 left): upgrade now and
  // add the reward on top of its end date, so the user never loses days they paid for.
  const paidTimeLeft = currentRank > 0 && currentRank < rank && user.planExpiresAt && user.planExpiresAt > now;
  const period = paidTimeLeft
    ? { planExpiresAt: new Date(user.planExpiresAt!.getTime() + days * DAY_MS), planAfterExpiry: user.planAfterExpiry, planAfterExpiryUntil: user.planAfterExpiryUntil }
    : nextPeriod(user, plan, days, now);
  await prisma.user.update({ where: { id: userId }, data: { ...planData(plan), ...period } });
  return { status: "applied" as const, planExpiresAt: period.planExpiresAt };
}

/** Daily sweep so plans end even for users who don't open the app. */
export async function expireDuePlans(now = new Date()) {
  const due = await prisma.user.findMany({
    where: { planExpiresAt: { lte: now } },
    select: { id: true, plan: true, planExpiresAt: true, planAfterExpiry: true, planAfterExpiryUntil: true },
    take: 500,
  });
  for (const user of due) await expirePlanIfDue(user, now);
  return due.length;
}

/**
 * Interview Call AI is a Pro Connect feature (admins always, for support and testing). Returns the 403
 * response to send when the user's current plan doesn't include it, else null.
 */
/**
 * The Upwork Proposal Copilot is a Pro Connect feature (admins always). Returns the 403 response to send when
 * the user's current plan doesn't include it, else null.
 */
export async function upworkCopilotBlocked(authUser: { id: string; role: string }) {
  if (authUser.role === "admin") return null;
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { id: true, plan: true, planExpiresAt: true, planAfterExpiry: true },
  });
  const current = user ? await expirePlanIfDue(user) : null;
  if (hasUpworkCopilot(current?.plan)) return null;
  return fail("Upwork Proposal Copilot is part of Pro Connect. Upgrade on the Billing page to use it.", 403, "PLAN_REQUIRED");
}

export async function interviewAiBlocked(authUser: { id: string; role: string }) {
  if (authUser.role === "admin") return null;
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { id: true, plan: true, planExpiresAt: true, planAfterExpiry: true },
  });
  const current = user ? await expirePlanIfDue(user) : null;
  if (hasInterviewAi(current?.plan)) return null;
  return fail("Interview Call AI is part of Pro Connect. Upgrade to use it.", 403, "PLAN_REQUIRED");
}
