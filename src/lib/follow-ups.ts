import type { UserPlan } from "@prisma/client";
import { prisma } from "src/lib/prisma";
import { siteUrl, whatsAppUrl } from "src/lib/agency";
import { autoRenewingOwners } from "src/lib/team-autorenew";
import { ONBOARDING_TOTAL_STEPS, onboardingStepLabel } from "src/lib/onboarding";
import { COACH_FIRST_OFF_RUPEES, CONNECT_TRIAL_DAYS, CONNECT_TRIAL_MIN_APPLIES } from "src/lib/upsell";

// Admin > Follow-ups: who to message on WhatsApp today, and why. The admin sends each message by
// hand (wa.me link) and it is recorded in WhatsAppFollowUp, so nobody gets the same message twice.
// Each person's key says what the message is about; a new plan end date is a new key, so renewal
// reminders come back every cycle while the others are sent once.

export const FOLLOW_UP_REASONS = ["plan_ending", "team_plan_ending", "plan_expired", "never_applied", "onboarding_stuck", "upgrade", "connect_upsell", "coach_upsell"] as const;
export type FollowUpReason = (typeof FOLLOW_UP_REASONS)[number];

export const FOLLOW_UP_LABELS: Record<FollowUpReason, { title: string; hint: string }> = {
  plan_ending: { title: "Plan ending", hint: "Paid plan ends in the next 3 days" },
  team_plan_ending: { title: "Agency renewal", hint: "Agency team plan ends in the next 5 days" },
  plan_expired: { title: "Plan expired", hint: "Plan ended in the last 7 days, back on free" },
  never_applied: { title: "Never applied", hint: "Finished onboarding 1-30 days ago, no applications yet" },
  onboarding_stuck: { title: "Onboarding left", hint: "Signed up or stopped in onboarding 2 h - 14 days ago" },
  upgrade: { title: "Ready to upgrade", hint: "Free users with 3+ applications" },
  connect_upsell: { title: "Pro upsell", hint: "Starter users with 10+ applications" },
  coach_upsell: { title: "Max upsell", hint: "Pro users with 10+ applications" },
};

export type FollowUpItem = {
  userId: string;
  name: string;
  email: string;
  phone: string | null;
  plan: UserPlan;
  reason: FollowUpReason;
  key: string;
  detail: string;
  message: string;
  whatsappUrl: string | null;
  sent: { id: string; at: string } | null;
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const PLAN_NAME: Record<UserPlan, string> = { free: "Free", pro: "Starter", connect: "Pro", coach: "Max" };

const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there";
const istDate = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
const istKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // YYYY-MM-DD

const userSelect = { id: true, name: true, email: true, phone: true, plan: true } as const;

/** A WhatsApp message from lines: "" is an empty line, *text* is bold in WhatsApp. */
const wa = (...lines: string[]) => lines.join("\n");
const SIGN_OFF = "Team AutoApply CV";
type BaseUser = { id: string; name: string; email: string; phone: string | null; plan: UserPlan };
type Candidate = { user: BaseUser; key: string; detail: string; message: string };

async function candidates(reason: FollowUpReason, now: number): Promise<Candidate[]> {
  const site = siteUrl();
  const notAdmin = { role: "user" as const };

  if (reason === "plan_ending") {
    const users = await prisma.user.findMany({
      where: { ...notAdmin, plan: { not: "free" }, planExpiresAt: { gt: new Date(now), lte: new Date(now + 3 * DAY_MS) }, teamCandidate: { is: null } },
      select: { ...userSelect, planExpiresAt: true },
      orderBy: { planExpiresAt: "asc" },
    });
    return users.map((u) => {
      const ends = istDate(u.planExpiresAt!);
      return {
        user: u,
        key: `plan_ending:${istKey(u.planExpiresAt!)}`,
        detail: `${PLAN_NAME[u.plan]} ends ${ends}`,
        message: wa(
          `Hi ${firstName(u.name)} 👋`,
          "",
          `A quick reminder: your *AutoApply CV ${PLAN_NAME[u.plan]}* plan ends on *${ends}*.`,
          "",
          "After that your account goes back to the Free plan:",
          "• Only *3 applications a day* instead of unlimited",
          "• Your daily job applications on LinkedIn, Naukri and Indeed slow down",
          "",
          "Renew before it ends and nothing stops. Your profile, CV and saved answers stay exactly as they are.",
          "",
          `👉 Renew here: ${site}/dashboard/billing`,
          "",
          "Any question about your plan? Just reply to this message.",
          "",
          `${SIGN_OFF}`,
        ),
      };
    });
  }

  if (reason === "team_plan_ending") {
    const teams = await prisma.team.findMany({
      where: { status: "active", planExpiresAt: { gt: new Date(now), lte: new Date(now + 5 * DAY_MS) } },
      select: { id: true, name: true, brandName: true, contactPhone: true, candidateLimit: true, planExpiresAt: true, owner: { select: userSelect }, _count: { select: { candidates: true } } },
      orderBy: { planExpiresAt: "asc" },
    });
    // Agencies on monthly auto-renew are charged by themselves.
    const autoRenew = await autoRenewingOwners(teams.map((t) => t.owner.id));
    return teams.filter((t) => !autoRenew.has(t.owner.id)).map((t) => {
      const ends = istDate(t.planExpiresAt!);
      const team = t.brandName || t.name;
      return {
        // WhatsApp goes to the agency's contact number when set, else the owner's phone.
        user: { ...t.owner, phone: t.contactPhone || t.owner.phone },
        key: `team_ending:${t.id}:${istKey(t.planExpiresAt!)}`,
        detail: `${team} · ${t._count.candidates}/${t.candidateLimit} candidates · ends ${ends}`,
        message: wa(
          `Hi ${firstName(t.owner.name)} 👋`,
          "",
          `A quick reminder: the team plan for *${team}* ends on *${ends}*.`,
          "",
          "After that:",
          `• Your *${t._count.candidates} candidates* go back to 3 free applications a day`,
          "• Their Team Pro stops and daily applications slow down",
          "",
          "Renew before it ends and nothing stops. The new 30 days start from your current end date, so you lose nothing by renewing early.",
          "",
          "💡 Paying yearly gives you *2 months free*.",
          "",
          `👉 Renew here: ${site}/team/settings#plan`,
          "",
          "Want to change the plan size? Just reply here.",
          "",
          `${SIGN_OFF}`,
        ),
      };
    });
  }

  if (reason === "plan_expired") {
    // Timed plans end in src/lib/plan-access.ts, which marks the one-time subscription expired.
    const subs = await prisma.subscription.findMany({
      where: {
        status: "expired",
        providerPlanId: { startsWith: "one_time_" },
        updatedAt: { gte: new Date(now - 7 * DAY_MS) },
        user: { ...notAdmin, plan: "free" },
      },
      select: { plan: true, updatedAt: true, user: { select: userSelect } },
      orderBy: { updatedAt: "desc" },
    });
    return subs.map((s) => {
      const ended = istDate(s.updatedAt);
      return {
        user: s.user,
        key: `plan_expired:${istKey(s.updatedAt)}`,
        detail: `${PLAN_NAME[s.plan]} ended ${ended}`,
        message: wa(
          `Hi ${firstName(s.user.name)} 👋`,
          "",
          `Your *AutoApply CV ${PLAN_NAME[s.plan]}* plan ended on *${ended}*, so your account is now on the Free plan (*3 applications a day*).`,
          "",
          "You can get back to full speed any time:",
          "",
          "*Starter, ₹99 for 7 days*",
          "• *Unlimited* auto-apply on LinkedIn, Naukri and Indeed",
          "",
          "*Pro, ₹499 for 30 days*: everything in Starter, plus",
          "• *Full list of HR contacts* matching your roles",
          "• *Interview Call AI* for live help in interview calls",
          "",
          `👉 Renew here: ${site}/dashboard/billing`,
          "",
          "Your profile and saved answers are all still there, so you can start again in a minute.",
          "",
          `${SIGN_OFF}`,
        ),
      };
    });
  }

  if (reason === "never_applied") {
    const users = await prisma.user.findMany({
      where: {
        ...notAdmin,
        onboardingCompleted: true,
        createdAt: { gte: new Date(now - 30 * DAY_MS), lte: new Date(now - DAY_MS) },
        applications: { none: {} },
      },
      select: { ...userSelect, createdAt: true },
      orderBy: { createdAt: "desc" },
    });
    return users.map((u) => ({
      user: u,
      key: "never_applied",
      detail: `Joined ${istDate(u.createdAt)}, 0 applications`,
      message: wa(
        `Hi ${firstName(u.name)} 👋`,
        "",
        "Your *AutoApply CV* profile is ready ✅ but no job applications have gone out yet.",
        "",
        "Getting started takes about 2 minutes:",
        "1️⃣ Add our free Chrome extension",
        "2️⃣ Open LinkedIn, Naukri or Indeed and search for your role",
        "3️⃣ Press *Start* and we fill and send the applications for you",
        "",
        "Your first *3 applications every day are free*.",
        "",
        `👉 Start here: ${site}/dashboard/jobs/linkedin`,
        "",
        "Stuck at any step? Reply here and we'll help you set it up.",
        "",
        `${SIGN_OFF}`,
      ),
    }));
  }

  if (reason === "onboarding_stuck") {
    const users = await prisma.user.findMany({
      where: {
        ...notAdmin,
        onboardingCompleted: false,
        OR: [
          { onboardingStep: { not: null }, onboardingStepAt: { gte: new Date(now - 14 * DAY_MS), lte: new Date(now - 2 * HOUR_MS) } },
          { onboardingStep: null, createdAt: { gte: new Date(now - 14 * DAY_MS), lte: new Date(now - 2 * HOUR_MS) } },
        ],
      },
      select: { ...userSelect, onboardingStep: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    });
    return users.map((u) => {
      const step = u.onboardingStep;
      return {
        user: u,
        key: "onboarding_stuck",
        detail: step ? `Left at step ${step}/${ONBOARDING_TOTAL_STEPS}: ${onboardingStepLabel(step)}` : `Signed up ${istDate(u.createdAt)}, not started`,
        message: step
          ? wa(
              `Hi ${firstName(u.name)} 👋`,
              "",
              `You're on *step ${step} of ${ONBOARDING_TOTAL_STEPS}* of your AutoApply CV setup. Only a couple of minutes are left.`,
              "",
              "Once it's done:",
              "• We apply to matching jobs on LinkedIn, Naukri and Indeed for you",
              "• Screening questions are answered from your CV",
              "• You track every application in one dashboard",
              "",
              `👉 Continue where you left off: ${site}/dashboard/onboarding`,
              "",
              "Something not working? Reply here and we'll sort it out.",
              "",
              `${SIGN_OFF}`,
            )
          : wa(
              `Hi ${firstName(u.name)} 👋`,
              "",
              "Thanks for signing up to *AutoApply CV*!",
              "",
              "Set up your profile in about *5 minutes*:",
              "1️⃣ Upload your CV",
              "2️⃣ Pick the roles and cities you want",
              "3️⃣ We start applying to matching jobs for you",
              "",
              "Your first *3 applications every day are free*.",
              "",
              `👉 Set up now: ${site}/dashboard/onboarding`,
              "",
              "Need help? Just reply to this message.",
              "",
              `${SIGN_OFF}`,
            ),
      };
    });
  }

  if (reason === "connect_upsell") {
    // Starter users applying a lot: the next step is messaging the recruiters (one rung up the ladder: Starter -> Pro).
    const counts = await prisma.application.groupBy({
      by: ["userId"],
      where: { status: "submitted", user: { ...notAdmin, plan: "pro" } },
      _count: { _all: true },
      having: { userId: { _count: { gte: 10 } } },
      orderBy: { _count: { userId: "desc" } },
      take: 300,
    });
    const users = await prisma.user.findMany({ where: { id: { in: counts.map((c) => c.userId) } }, select: { ...userSelect, connectTrialAt: true } });
    const byId = new Map(users.map((u) => [u.id, u]));
    return counts.flatMap((c) => {
      const u = byId.get(c.userId);
      if (!u) return [];
      const n = c._count._all;
      const trial = !u.connectTrialAt && n >= CONNECT_TRIAL_MIN_APPLIES && CONNECT_TRIAL_DAYS > 0;
      return [
        {
          user: u,
          key: "connect_upsell",
          detail: `${n} applications on Starter${trial ? " · free trial open" : ""}`,
          message: wa(
            `Hi ${firstName(u.name)} 👋`,
            "",
            `You've applied to *${n} jobs* with AutoApply CV Starter 🎉`,
            "",
            "Recruiters get hundreds of applications. A direct WhatsApp or email to the person hiring gets seen much sooner. That's *Pro*:",
            "• *HR contacts* (WhatsApp + email) for your roles, new ones every day",
            "• *One-click messages* to all of them",
            "• *Interview Call AI* for live interview help",
            "",
            "Already paid for Starter? You *only pay the difference*: your unused Starter days come off the price.",
            ...(trial ? ["", `🎁 Or try it *free for ${CONNECT_TRIAL_DAYS} days* first (your Starter days are kept).`] : []),
            "",
            `👉 ${site}/dashboard/billing?plan=connect`,
            "",
            `${SIGN_OFF}`,
          ),
        },
      ];
    });
  }

  if (reason === "coach_upsell") {
    // Pro users already getting volume: offer 1-on-1 help to turn it into interviews.
    const counts = await prisma.application.groupBy({
      by: ["userId"],
      where: { status: "submitted", user: { ...notAdmin, plan: "connect" } },
      _count: { _all: true },
      having: { userId: { _count: { gte: 10 } } },
      orderBy: { _count: { userId: "desc" } },
      take: 300,
    });
    const users = await prisma.user.findMany({ where: { id: { in: counts.map((c) => c.userId) } }, select: userSelect });
    const byId = new Map(users.map((u) => [u.id, u]));
    return counts.flatMap((c) => {
      const u = byId.get(c.userId);
      if (!u) return [];
      const n = c._count._all;
      return [
        {
          user: u,
          key: "coach_upsell",
          detail: `${n} applications on ${PLAN_NAME[u.plan]}`,
          message: wa(
            `Hi ${firstName(u.name)} 👋`,
            "",
            `Great work: you've applied to *${n} jobs* with AutoApply CV ${PLAN_NAME[u.plan]} 🎉`,
            "",
            "The next step is turning those applications into *interview calls*. That's what *Max* is for (₹999):",
            "• 1-on-1 review of your *CV and LinkedIn profile*",
            "• *Mock interview* prep session",
            "• A dedicated *job-hunt mentor*",
            "• Plus everything in Pro (HR contacts, Interview Call AI)",
            ...(COACH_FIRST_OFF_RUPEES > 0 ? ["", `🎁 *₹${COACH_FIRST_OFF_RUPEES} off* your first Max month, and your unused Pro days come off too.`] : []),
            "",
            `👉 Upgrade here: ${site}/dashboard/billing?plan=coach`,
            "",
            "Want to talk to a coach first? Reply here and we'll set up a call.",
            "",
            `${SIGN_OFF}`,
          ),
        },
      ];
    });
  }

  // upgrade: free users who are already using auto-apply, most applications first.
  const counts = await prisma.application.groupBy({
    by: ["userId"],
    where: { status: "submitted", user: { ...notAdmin, plan: "free" } },
    _count: { _all: true },
    having: { userId: { _count: { gte: 3 } } },
    orderBy: { _count: { userId: "desc" } },
    take: 300,
  });
  const users = await prisma.user.findMany({ where: { id: { in: counts.map((c) => c.userId) } }, select: userSelect });
  const byId = new Map(users.map((u) => [u.id, u]));
  return counts.flatMap((c) => {
    const u = byId.get(c.userId);
    if (!u) return [];
    const n = c._count._all;
    return [
      {
        user: u,
        key: "upgrade",
        detail: `${n} applications on Free`,
        message: wa(
          `Hi ${firstName(u.name)} 👋`,
          "",
          `You've already applied to *${n} jobs* with AutoApply CV 🎉`,
          "",
          "On the Free plan you get 3 applications a day. More applications means more interview calls, so here are two ways to go unlimited:",
          "",
          "*Starter, ₹99 for 7 days*",
          "• *Unlimited* auto-apply on LinkedIn, Naukri and Indeed",
          "",
          "*Pro, ₹499 for 30 days*: everything in Starter, plus",
          "• *Full list of HR contacts* matching your roles",
          "• *Interview Call AI* for live help in interview calls",
          "",
          `👉 Choose here: ${site}/dashboard/billing`,
          "",
          "Questions? Just reply to this message.",
          "",
          `${SIGN_OFF}`,
        ),
      },
    ];
  });
}

/** Today's follow-ups for one reason, with whether each was already sent; plus pending counts for every reason. */
export async function listFollowUps(reason: FollowUpReason, now = Date.now()) {
  const all = await Promise.all(FOLLOW_UP_REASONS.map((r) => candidates(r, now)));
  const userIds = Array.from(new Set(all.flat().map((c) => c.user.id)));
  const sentRows = userIds.length
    ? await prisma.whatsAppFollowUp.findMany({ where: { userId: { in: userIds } }, select: { id: true, userId: true, key: true, createdAt: true } })
    : [];
  const sentByKey = new Map(sentRows.map((s) => [`${s.userId}|${s.key}`, s]));

  const counts = {} as Record<FollowUpReason, { pending: number; sent: number }>;
  FOLLOW_UP_REASONS.forEach((r, i) => {
    const sent = all[i].filter((c) => sentByKey.has(`${c.user.id}|${c.key}`)).length;
    counts[r] = { pending: all[i].length - sent, sent };
  });

  const items: FollowUpItem[] = all[FOLLOW_UP_REASONS.indexOf(reason)].map((c) => {
    const sent = sentByKey.get(`${c.user.id}|${c.key}`);
    return {
      userId: c.user.id,
      name: c.user.name,
      email: c.user.email,
      phone: c.user.phone,
      plan: c.user.plan,
      reason,
      key: c.key,
      detail: c.detail,
      message: c.message,
      whatsappUrl: c.user.phone ? whatsAppUrl(c.user.phone, c.message) : null,
      sent: sent ? { id: sent.id, at: sent.createdAt.toISOString() } : null,
    };
  });

  return { items, counts };
}
