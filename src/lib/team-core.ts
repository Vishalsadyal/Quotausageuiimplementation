import type { Team } from "@prisma/client";
import { prisma } from "src/lib/prisma";
import { getPlanQuota } from "src/lib/quota";

/**
 * Light team helpers used on hot routes (/api/auth/me, login, /api/user/quota, extension import). Kept apart from
 * src/lib/team.ts, which also loads the CV parser and AI helpers.
 *
 *   ownsTeam        the account owns a team dashboard (the app opens /team for it)
 *   teamIsActive    active and not past planExpiresAt
 *   istDayStart     start of today in India
 *   teamCoverage    the team plan pays for this candidate's applies (no Hires) up to their daily limit
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export async function ownsTeam(userId: string) {
  // Owner or agency staff (Team > Members); both lookups at once.
  const [team, member] = await Promise.all([
    prisma.team.findUnique({ where: { ownerId: userId }, select: { id: true } }).catch(() => null),
    prisma.teamMember.findUnique({ where: { userId }, select: { status: true } }).catch(() => null),
  ]);
  return Boolean(team) || member?.status === "active";
}

/**
 * Free agency plan (self-serve, no payment): a team with no end date. Up to 3 candidates, who keep their own
 * free 3 applications a day (no Team Pro, no team-paid applies). Paid team plans always have an end date.
 */
export const FREE_TEAM_CANDIDATES = 3;
export function isFreeTeam(team: Pick<Team, "planExpiresAt">) {
  return !team.planExpiresAt;
}

export function teamIsActive(team: Pick<Team, "status" | "planExpiresAt">, now = new Date()) {
  return team.status === "active" && (!team.planExpiresAt || team.planExpiresAt > now);
}

/** Start of today in India (the agency's working day), as a UTC Date. */
export function istDayStart(now = new Date()) {
  const ist = now.getTime() + IST_OFFSET_MS;
  return new Date(ist - (ist % DAY_MS) - IST_OFFSET_MS);
}

/**
 * Applies paid by the agency's team plan: the candidate is in an active team, is active there and has given
 * consent. Then the extension's applies are not charged as Hires (extension import route) and the quota the
 * extension reads (/api/user/quota) allows up to the candidate's daily limit. Outreach messages still cost Hires.
 */
export async function teamCoverage(userId: string, now = new Date()) {
  // One round: the link (without the team's logo image) and today's count together.
  const [candidate, appliedToday] = await Promise.all([
    prisma.teamCandidate.findUnique({
      where: { userId },
      select: { status: true, consentAt: true, dailyApplyCap: true, team: { select: { name: true, status: true, planExpiresAt: true, dailyApplyCap: true } } },
    }),
    prisma.application.count({ where: { userId, status: "submitted", submittedAt: { gte: istDayStart(now) } } }),
  ]);
  if (!candidate || candidate.status !== "active" || !candidate.consentAt || !teamIsActive(candidate.team, now) || isFreeTeam(candidate.team)) {
    return { covered: false as const };
  }
  const dailyCap = candidate.dailyApplyCap ?? candidate.team.dailyApplyCap;
  return { covered: true as const, teamName: candidate.team.name, dailyCap, appliedToday, remainingToday: Math.max(0, dailyCap - appliedToday) };
}

const PLAN_RANK: Record<string, number> = { free: 0, pro: 1, connect: 2, coach: 3 };

/**
 * Candidates of a team get Starter until the team plan ends, so their dashboard and the extension work like a paying
 * user's (no free-plan limits or upgrade prompts). Uses the normal timed plan: planExpiresAt = team end date,
 * planAfterExpiry = their earlier paid plan, so it falls back by itself (src/lib/plan-access.ts expirePlanIfDue).
 * Never lowers a better plan (Pro / Max) or a permanent Starter, never shortens a longer Starter.
 * Returns what happened, for the audit log.
 */
export async function syncTeamCandidatePro(userId: string, team: Pick<Team, "status" | "planExpiresAt">, now = new Date()) {
  if (!teamIsActive(team, now)) return "team_inactive" as const;
  // Free agency plan: candidates stay on their own plan.
  if (isFreeTeam(team)) return "free_team" as const;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true, planExpiresAt: true, planAfterExpiry: true } });
  if (!user) return "no_user" as const;
  if (PLAN_RANK[user.plan] > PLAN_RANK.pro) return "better_plan" as const;
  if (user.plan === "pro" && !user.planExpiresAt) return "permanent_pro" as const;
  const until = team.planExpiresAt as Date;
  if (user.plan === "pro" && user.planExpiresAt && user.planExpiresAt >= until) return "already" as const;
  await prisma.user.update({
    where: { id: userId },
    data: {
      plan: "pro",
      quotaTotal: getPlanQuota("pro"),
      planExpiresAt: until,
      // Timed Starter already: keep where it falls back to. Free: back to free.
      planAfterExpiry: user.plan === "pro" ? user.planAfterExpiry : null,
      ...(user.plan === "pro" ? {} : { planAfterExpiryUntil: null }),
    },
  });
  return "granted" as const;
}

/**
 * The team that manages this account as a candidate (active team only), for the candidate dashboard's branding
 * ("white label": the team's name instead of AutoApply CV) and its "Team Pro" plan label. null = not managed.
 */
export async function managingTeam(userId: string, now = new Date()) {
  const c = await prisma.teamCandidate
    .findUnique({
      where: { userId },
      select: {
        team: {
          select: {
            id: true,
            name: true,
            status: true,
            planExpiresAt: true,
            whiteLabel: true,
            brandName: true,
            brandColor: true,
            updatedAt: true,
            // Only whether a logo exists; the image is served by /api/team/logo/:id.
            brandLogo: true,
          },
        },
      },
    })
    .catch(() => null);
  if (!c || !teamIsActive(c.team, now)) return null;
  const t = c.team;
  return {
    name: t.brandName || t.name,
    whiteLabel: t.whiteLabel,
    color: t.brandColor || "",
    logoUrl: t.brandLogo ? `/api/team/logo/${t.id}?v=${t.updatedAt.getTime()}` : null,
  };
}

/**
 * Agency staff (manager / recruiter) of a white-label team: their own dashboard carries the team's brand too.
 * null when not staff, not active, or the team has white label off. No plan change (staff keep their own plan).
 */
export async function staffTeamBrand(userId: string, now = new Date()) {
  const m = await prisma.teamMember
    .findUnique({
      where: { userId },
      select: {
        status: true,
        team: { select: { id: true, name: true, status: true, planExpiresAt: true, whiteLabel: true, brandName: true, brandColor: true, updatedAt: true, brandLogo: true } },
      },
    })
    .catch(() => null);
  if (!m || m.status !== "active" || !m.team.whiteLabel || !teamIsActive(m.team, now)) return null;
  const t = m.team;
  return {
    name: t.brandName || t.name,
    whiteLabel: true,
    color: t.brandColor || "",
    logoUrl: t.brandLogo ? `/api/team/logo/${t.id}?v=${t.updatedAt.getTime()}` : null,
  };
}
