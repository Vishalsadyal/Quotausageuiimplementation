import { z } from "zod";
import { NextRequest } from "next/server";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { candidateScope, candidateStats, istDayStart, requireTeamAccess, requireTeamOwner, teamIsActive, teamSeats } from "src/lib/team";
import { isFreeTeam } from "src/lib/team-core";
import { naukriOptimizedAt } from "src/lib/naukri-profile";
import { cvInDriveUserIds } from "src/lib/google-drive";

// Free agency plan: candidates keep their own free allowance of 3 applications a day (no Team Pro).
const FREE_DAILY_APPLIES = 3;

export const dynamic = "force-dynamic";

/** GET /api/team : the owner's team, its candidates with application counts, and team totals. */
export async function GET() {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const { team } = result;
    const freeTeam = isFreeTeam(team);

    const candidates = await prisma.teamCandidate.findMany({
      where: candidateScope(result),
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, resumeFileName: true, onboardingCompleted: true, plan: true } },
        assignedMember: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    const DAY = 24 * 60 * 60 * 1000;
    const today = istDayStart();
    const from = new Date(today.getTime() - 6 * DAY);
    const userIds = candidates.map((c) => c.userId);
    // One round for the rest (each trip to the database counts when it is far away).
    const [stats, recent, staffCount, staff, naukriDone, inDrive] = await Promise.all([
      candidateStats(userIds),
      userIds.length
        ? prisma.application.findMany({ where: { userId: { in: userIds }, status: "submitted", submittedAt: { gte: from } }, select: { submittedAt: true } })
        : Promise.resolve([] as { submittedAt: Date }[]),
      prisma.teamMember.count({ where: { teamId: team.id, status: { in: ["invited", "active"] } } }),
      result.role === "recruiter"
        ? Promise.resolve([] as { id: string; name: string; email: string; role: string }[])
        : prisma.teamMember.findMany({ where: { teamId: team.id, status: "active" }, select: { id: true, name: true, email: true, role: true }, orderBy: { createdAt: "asc" } }),
      // When the extension last filled each candidate's Naukri profile.
      naukriOptimizedAt(userIds),
      // CV file kept in the company Google Drive (src/lib/google-drive.ts).
      cvInDriveUserIds(userIds),
    ]);

    const rows = candidates.map((c) => {
      const s = stats.get(c.userId)!;
      return {
        id: c.id,
        name: c.user.name,
        email: c.user.email,
        phone: c.user.phone,
        targetRoles: c.targetRoles,
        city: c.city,
        experienceYears: c.experienceYears,
        status: c.status,
        consent: Boolean(c.consentAt),
        hasResume: Boolean(c.user.resumeFileName),
        onboarded: c.user.onboardingCompleted,
        naukriOptimizedAt: naukriDone.get(c.userId)?.toISOString() ?? null,
        cvInDrive: inDrive.has(c.userId),
        // Free team: 3 a day each, unless the candidate pays for their own plan.
        dailyCap: freeTeam && c.user.plan === "free" ? FREE_DAILY_APPLIES : c.dailyApplyCap ?? team.dailyApplyCap,
        assignedTo: c.assignedMember ? { id: c.assignedMember.id, name: c.assignedMember.name || c.assignedMember.email } : null,
        applied: { today: s.today, week: s.week, total: s.total, lastAppliedAt: s.lastAppliedAt },
        createdAt: c.createdAt,
      };
    });
    const active = rows.filter((r) => r.status === "active");

    // Applications per day for the last 7 India days (oldest first), for the Overview chart.
    const daily = Array.from({ length: 7 }, (_, i) => ({ date: new Date(from.getTime() + i * DAY).toISOString(), count: 0 }));
    for (const a of recent) {
      const i = Math.floor((a.submittedAt.getTime() - from.getTime()) / DAY);
      if (i >= 0 && i < 7) daily[i].count += 1;
    }
    return ok("Team", {
      team: {
        id: team.id,
        name: team.name,
        candidateLimit: team.candidateLimit,
        dailyApplyCap: team.dailyApplyCap,
        status: team.status,
        active: teamIsActive(team),
        planExpiresAt: team.planExpiresAt,
        contactEmail: team.contactEmail,
        contactPhone: team.contactPhone,
        website: team.website,
        whiteLabel: team.whiteLabel,
        brandName: team.brandName,
        brandColor: team.brandColor,
        // Cache-busting address of the uploaded logo (null = none).
        logoUrl: team.brandLogo ? `/api/team/logo/${team.id}?v=${team.updatedAt.getTime()}` : null,
      },
      totals: {
        candidates: rows.length,
        active: active.length,
        appliedToday: rows.reduce((n, r) => n + r.applied.today, 0),
        appliedWeek: rows.reduce((n, r) => n + r.applied.week, 0),
        appliedTotal: rows.reduce((n, r) => n + r.applied.total, 0),
        targetToday: active.reduce((n, r) => n + r.dailyCap, 0),
        needsSetup: rows.filter((r) => !r.hasResume || !r.onboarded || !r.consent).length,
      },
      daily,
      // Who is looking (the dashboard hides owner-only parts from staff) and the staff list for assigning.
      viewer: { role: result.role, memberId: result.memberId, name: result.auth.user.email },
      seats: { total: teamSeats(team), used: 1 + staffCount },
      members: staff.map((m) => ({
              id: m.id,
              name: m.name || m.email,
              role: m.role,
            })),
      candidates: rows,
    });
  } catch (error) {
    return handleApiError(error, "Failed to load team");
  }
}

const settingsSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  dailyApplyCap: z.number().int().min(1).max(50).optional(),
  contactEmail: z.union([z.literal(""), z.string().trim().email("Enter a valid contact email").max(120)]).optional(),
  contactPhone: z.string().trim().max(20).optional(),
  website: z.union([z.literal(""), z.string().trim().max(200).regex(/^https?:\/\/[^\s]+\.[^\s]+$/i, "Website must start with https://")]).optional(),
  whiteLabel: z.boolean().optional(),
  brandName: z.string().trim().max(60).optional(),
  brandColor: z.union([z.literal(""), z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour like #0E6B57")]).optional(),
  removeLogo: z.literal(true).optional(),
});

/** PATCH /api/team : team profile (Team > Settings), default daily limit and white label branding. */
export async function PATCH(req: NextRequest) {
  try {
    const result = await requireTeamOwner();
    if ("error" in result) return result.error;
    const { removeLogo, ...input } = settingsSchema.parse(await req.json());
    if (!Object.keys(input).length && !removeLogo) return fail("Nothing to update", 400, "EMPTY");
    const team = await prisma.team.update({ where: { id: result.team.id }, data: { ...input, ...(removeLogo ? { brandLogo: null } : {}) } });
    return ok("Team updated", { team: { name: team.name, dailyApplyCap: team.dailyApplyCap } });
  } catch (error) {
    return handleApiError(error, "Failed to update team");
  }
}
