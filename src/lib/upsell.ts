// Upsell ladder: Starter (₹99) -> Pro (₹499) -> Max (₹999). Server only.
//
//   upgradeCredit      unused days of a one-time monthly plan, taken off a higher plan ("pay only the difference")
//   upgradeOffer       one-time offers: ₹100 off Connect when Starter is ending, ₹500 off the first Max month
//   quoteUpgrade       the price a user pays for a plan right now (offer or coupon, then credit)
//   startConnectTrial  3 free days of Pro for an active Starter user, once
//   upsellFor          what the dashboard shows: personal numbers + the user's price
//
// The order route (app/api/billing/order) charges quoteUpgrade's price and writes the parts into the
// Razorpay order notes; /verify reads them back from there only.
import type { UserPlan } from "@prisma/client";
import { prisma } from "src/lib/prisma";
import { PLAN_DAYS, planAmountPaise, type PaidPlan } from "src/lib/plans";
import { expirePlanIfDue, nextPeriod, PLAN_RANK, PLAN_TIMES_SELECT } from "src/lib/plan-access";
import { getPlanQuota } from "src/lib/quota";

const DAY_MS = 24 * 60 * 60 * 1000;
const num = (v: string | undefined, d: number) => (Number.isFinite(Number(v)) && v !== undefined && v !== "" ? Number(v) : d);

export const CONNECT_RENEWAL_OFF_RUPEES = num(process.env.UPSELL_CONNECT_OFF_RUPEES, 100);
export const COACH_FIRST_OFF_RUPEES = num(process.env.UPSELL_COACH_OFF_RUPEES, 500);
export const CONNECT_TRIAL_DAYS = num(process.env.UPSELL_CONNECT_TRIAL_DAYS, 3);
export const CONNECT_TRIAL_MIN_APPLIES = num(process.env.UPSELL_CONNECT_TRIAL_MIN_APPLIES, 25);
/** From this many applications in COACH_NUDGE_DAYS the Coach card asks "are the interview calls coming?". */
export const COACH_NUDGE_MIN_APPLIES = num(process.env.UPSELL_COACH_MIN_APPLIES, 100);
export const COACH_NUDGE_DAYS = 21;
/** The Connect offer is shown this many days before Starter ends, and this many days after it ended. */
const RENEWAL_WINDOW_DAYS = 2; // of Starter's 7
const LAPSED_WINDOW_DAYS = 7;

export type OfferKey = "connect_renewal" | "coach_first";
export type UpgradeCredit = { fromPlan: UserPlan; daysLeft: number; rupees: number };
export type UpgradeOffer = { key: OfferKey; rupees: number; label: string; endsAt: string | null };
export type UpgradeQuote = {
  plan: PaidPlan;
  listRupees: number;
  credit: UpgradeCredit | null;
  offer: UpgradeOffer | null;
  /** true when the coupon gave the better price (then the offer is not used). */
  couponUsed: boolean;
  finalRupees: number;
};

const listRupees = (plan: PaidPlan) => Math.round(planAmountPaise(plan) / 100);

/**
 * Everything the price and the offers need about one user, read once with all queries in parallel (each
 * database round trip is ~0.3 s from here, so reading the same rows again per helper made the banner slow).
 */
type UpsellCtx = {
  user: { plan: UserPlan; planExpiresAt: Date | null; connectTrialAt: Date | null } | null;
  sub: { plan: UserPlan; status: string; providerPlanId: string | null; currentPeriodEnd: Date | null } | null;
  /** Plan purchases, newest first (metadata as written by /api/billing/order/verify). */
  purchases: Record<string, unknown>[];
};

async function loadCtx(userId: string): Promise<UpsellCtx> {
  const [user, sub, rows] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { plan: true, planExpiresAt: true, connectTrialAt: true } }),
    prisma.subscription.findUnique({ where: { userId }, select: { plan: true, status: true, providerPlanId: true, currentPeriodEnd: true } }),
    prisma.auditLog.findMany({
      where: { actorUserId: userId, action: "billing.plan_purchased" },
      orderBy: { createdAt: "desc" },
      select: { metadataJson: true },
      take: 50,
    }),
  ]);
  return { user, sub, purchases: rows.map((r) => (r.metadataJson || {}) as Record<string, unknown>) };
}

/**
 * Unused days of the user's current one-time monthly plan, as rupees off a higher plan. Only for a plan
 * bought once (not yearly, not a reward, not autopay) with at most the days of one purchase left: those days are
 * then used up by the upgrade. Anything else is paused instead and comes back afterwards (plan-access).
 */
function creditFrom(ctx: UpsellCtx, target: PaidPlan, now: Date): UpgradeCredit | null {
  const { user, sub } = ctx;
  if (!user || user.plan === "free" || PLAN_RANK[user.plan] >= PLAN_RANK[target]) return null;
  if (!user.planExpiresAt || user.planExpiresAt <= now) return null;
  if (!sub || sub.status !== "active" || sub.providerPlanId !== `one_time_${user.plan}` || !sub.currentPeriodEnd) return null;
  const meta = ctx.purchases[0];
  if (!meta || meta.plan !== user.plan || meta.cycle === "yearly") return null;
  // What the plan was worth to them: the price paid plus any credit already used on it.
  const paid = Math.max(0, Math.floor(Number(meta.finalRupees) || 0) + Math.floor(Number(meta.upgradeCreditRupees) || 0));
  if (!paid) return null;
  const paidEnd = Math.min(user.planExpiresAt.getTime(), sub.currentPeriodEnd.getTime());
  const daysLeft = Math.floor((paidEnd - now.getTime()) / DAY_MS);
  // Days that price bought: 7 for Starter; purchases from before 2026-12-18 carry no number and were 30.
  const boughtDays = Math.floor(Number(meta.days)) || 30;
  if (daysLeft < 1 || daysLeft > boughtDays) return null;
  const rupees = Math.min(paid, Math.floor((paid * daysLeft) / boughtDays));
  return rupees >= 1 ? { fromPlan: user.plan, daysLeft, rupees } : null;
}

/** The one-time offer this user can use on `target` right now, if any. An offer is used once (offerKey in the purchase). */
function offerFrom(ctx: UpsellCtx, target: PaidPlan, now: Date): UpgradeOffer | null {
  const { user, sub } = ctx;
  if (!user) return null;
  const used = (key: OfferKey) => ctx.purchases.some((m) => m.offerKey === key);

  if (target === "connect" && CONNECT_RENEWAL_OFF_RUPEES > 0 && !used("connect_renewal")) {
    let endsAt: Date | null = null;
    if (user.plan === "pro" && user.planExpiresAt && user.planExpiresAt > now && user.planExpiresAt.getTime() - now.getTime() <= RENEWAL_WINDOW_DAYS * DAY_MS) {
      endsAt = user.planExpiresAt;
    } else if (user.plan === "free") {
      // Starter ended in the last few days.
      const ended = sub?.plan === "pro" && sub.status === "expired" && sub.currentPeriodEnd ? sub.currentPeriodEnd : null;
      if (ended && ended <= now && now.getTime() - ended.getTime() <= LAPSED_WINDOW_DAYS * DAY_MS) {
        endsAt = new Date(ended.getTime() + LAPSED_WINDOW_DAYS * DAY_MS);
      }
    }
    if (endsAt) {
      return { key: "connect_renewal", rupees: CONNECT_RENEWAL_OFF_RUPEES, label: `₹${CONNECT_RENEWAL_OFF_RUPEES} off: Starter renewal offer`, endsAt: endsAt.toISOString() };
    }
  }

  if (target === "coach" && COACH_FIRST_OFF_RUPEES > 0 && user.plan === "connect" && !used("coach_first") && !ctx.purchases.some((m) => m.plan === "coach")) {
    return { key: "coach_first", rupees: COACH_FIRST_OFF_RUPEES, label: `₹${COACH_FIRST_OFF_RUPEES} off your first Max month`, endsAt: null };
  }
  return null;
}

export async function upgradeCredit(userId: string, target: PaidPlan, now = new Date()) {
  return creditFrom(await loadCtx(userId), target, now);
}
export async function upgradeOffer(userId: string, target: PaidPlan, now = new Date()) {
  return offerFrom(await loadCtx(userId), target, now);
}

function quoteFrom(ctx: UpsellCtx, target: PaidPlan, now: Date, couponFinalRupees: number | null): UpgradeQuote {
  const list = listRupees(target);
  const credit = creditFrom(ctx, target, now);
  const offer = offerFrom(ctx, target, now);
  const offerPrice = offer ? Math.max(1, list - offer.rupees) : list;
  const useOffer = Boolean(offer) && (couponFinalRupees === null || offerPrice < couponFinalRupees);
  const beforeCredit = useOffer ? offerPrice : couponFinalRupees ?? list;
  return {
    plan: target,
    listRupees: list,
    credit,
    offer: useOffer ? offer : null,
    couponUsed: couponFinalRupees !== null && !useOffer,
    finalRupees: Math.max(1, beforeCredit - (credit?.rupees || 0)),
  };
}

/**
 * What this user pays for one month of `target` now. The offer and a coupon don't stack (the better one is
 * used); the credit for unused days comes off after that. Never below ₹1 (Razorpay's minimum).
 */
export async function quoteUpgrade(
  userId: string,
  target: PaidPlan,
  opts: { couponFinalRupees?: number | null; now?: Date; ctx?: UpsellCtx } = {}
): Promise<UpgradeQuote> {
  return quoteFrom(opts.ctx || (await loadCtx(userId)), target, opts.now || new Date(), opts.couponFinalRupees ?? null);
}

/** Prices for several plans with one read of the user's rows. */
export async function quoteUpgrades(userId: string, plans: readonly PaidPlan[], couponFor: (plan: PaidPlan) => number | null = () => null, now = new Date()) {
  const ctx = await loadCtx(userId);
  return plans.map((plan) => quoteFrom(ctx, plan, now, couponFor(plan)));
}

type TrialStatus = { eligible: boolean; applies: number; needed: number; days: number; used: boolean };
function trialFrom(ctx: UpsellCtx, applies: number): TrialStatus {
  const user = ctx.user;
  const used = Boolean(user?.connectTrialAt);
  if (!user || user.plan !== "pro" || used || CONNECT_TRIAL_DAYS <= 0) {
    return { eligible: false, applies, needed: CONNECT_TRIAL_MIN_APPLIES, days: CONNECT_TRIAL_DAYS, used };
  }
  return { eligible: applies >= CONNECT_TRIAL_MIN_APPLIES, applies, needed: CONNECT_TRIAL_MIN_APPLIES, days: CONNECT_TRIAL_DAYS, used: false };
}

/** Starter users who have used auto-apply this much can try Pro free, once. */
export async function connectTrialStatus(userId: string): Promise<TrialStatus> {
  const [ctx, applies] = await Promise.all([loadCtx(userId), prisma.application.count({ where: { userId, status: "submitted" } })]);
  return trialFrom(ctx, applies);
}

/** Gives the free Pro days. Starter is paused meanwhile and comes back with all its days. */
export async function startConnectTrial(userId: string, now = new Date()) {
  const status = await connectTrialStatus(userId);
  if (!status.eligible) {
    return {
      ok: false as const,
      error: status.used
        ? "You've already used your free Pro trial."
        : `The free trial opens after ${status.needed} applications (you have ${status.applies}).`,
    };
  }
  const current = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, ...PLAN_TIMES_SELECT } });
  if (!current) return { ok: false as const, error: "User not found" };
  const fresh = await expirePlanIfDue(current, now);
  if (fresh.plan !== "pro") return { ok: false as const, error: "The free trial is for Starter users." };
  const period = nextPeriod(fresh, "connect", CONNECT_TRIAL_DAYS, now);
  // connectTrialAt: null in the where makes a double click give the trial once.
  const updated = await prisma.user.updateMany({
    where: { id: userId, connectTrialAt: null, plan: "pro" },
    data: { plan: "connect", quotaTotal: getPlanQuota("connect"), ...period, connectTrialAt: now },
  });
  if (!updated.count) return { ok: false as const, error: "You've already used your free Pro trial." };
  await prisma.auditLog
    .create({
      data: {
        actorUserId: userId,
        action: "billing.connect_trial",
        targetType: "user",
        targetId: userId,
        metadataJson: { days: CONNECT_TRIAL_DAYS, until: period.planExpiresAt.toISOString() },
      },
    })
    .catch(() => null);
  return { ok: true as const, until: period.planExpiresAt.toISOString(), days: CONNECT_TRIAL_DAYS };
}

export type UpsellCard =
  | {
      kind: "connect";
      appliesThisWeek: number;
      companiesThisWeek: number;
      /** HR contacts in the pool at companies this user applied to this week. */
      recruitersAtYourCompanies: number;
      freshContactsThisWeek: number;
      /** Recruiter contacts seen in the last 90 days (the pool Pro opens). */
      poolTotal: number;
      /** What they pay for Starter now (list), for "only ₹X/day more than Starter". */
      proRupees: number;
      proDays: number;
      quote: UpgradeQuote;
      trial: TrialStatus;
    }
  | { kind: "coach"; appliesRecent: number; days: number; quote: UpgradeQuote }
  | null;

/**
 * The upgrade card for the dashboard, with the user's own numbers. Two database round trips: everything that
 * doesn't depend on another answer runs at once, then the one query that needs this week's companies.
 */
export async function upsellFor(userId: string, now = new Date()): Promise<UpsellCard> {
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
  const since90 = new Date(now.getTime() - 90 * DAY_MS);
  const [ctx, apps, appliesTotal, appliesRecent, freshContactsThisWeek, poolTotal] = await Promise.all([
    loadCtx(userId),
    prisma.application.findMany({ where: { userId, status: "submitted", submittedAt: { gte: weekAgo } }, select: { company: true }, take: 2000 }),
    prisma.application.count({ where: { userId, status: "submitted" } }),
    prisma.application.count({ where: { userId, status: "submitted", submittedAt: { gte: new Date(now.getTime() - COACH_NUDGE_DAYS * DAY_MS) } } }),
    prisma.hrContact.count({ where: { lastSeenAt: { gte: weekAgo } } }),
    prisma.hrContact.count({ where: { lastSeenAt: { gte: since90 } } }),
  ]);
  const plan = ctx.user?.plan;

  if (plan === "pro") {
    const companies = [...new Set(apps.map((a) => String(a.company || "").trim()).filter((c) => c.length > 1))].slice(0, 300);
    const recruitersAtYourCompanies = companies.length
      ? await prisma.hrContact.count({
          where: { OR: companies.map((c) => ({ company: { equals: c, mode: "insensitive" as const } })), lastSeenAt: { gte: since90 } },
        })
      : 0;
    return {
      kind: "connect",
      appliesThisWeek: apps.length,
      companiesThisWeek: companies.length,
      recruitersAtYourCompanies,
      freshContactsThisWeek,
      poolTotal,
      proRupees: listRupees("pro"),
      proDays: PLAN_DAYS.pro,
      quote: quoteFrom(ctx, "connect", now, null),
      trial: trialFrom(ctx, appliesTotal),
    };
  }

  if (plan === "connect") {
    // Every Pro user sees Max (the card's wording depends on how many applications they have).
    return { kind: "coach", appliesRecent, days: COACH_NUDGE_DAYS, quote: quoteFrom(ctx, "coach", now, null) };
  }
  return null;
}
