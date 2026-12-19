import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { requireAdmin } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { writeAuditLog } from "src/lib/audit";
import { syncTeamCandidatePro } from "src/lib/team-core";
import { teamSeats } from "src/lib/team";

export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };
const DAY_MS = 24 * 60 * 60 * 1000;

const patchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  candidateLimit: z.number().int().min(1).max(5000).optional(),
  dailyApplyCap: z.number().int().min(1).max(50).optional(),
  status: z.enum(["active", "paused"]).optional(),
  note: z.string().trim().max(1000).optional(),
  // Adds days to the current end date (or to today when it has already ended), like a renewal.
  extendDays: z.number().int().min(1).max(400).optional(),
});

/** PATCH /api/admin/teams/:id : plan size, renewal, pause / resume. */
/**
 * GET /api/admin/teams/:id : everything about one agency team for Admin > Teams > team: owner, plan, candidates
 * with their applications (today / 7 days / total, skipped, failed), saved job site logins (count only, never the
 * passwords), payments and the team's recent activity.
 */
export async function GET(_req: NextRequest, { params }: RouteParams) {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const { id } = await params;
    const team = await prisma.team.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, name: true, email: true, phone: true, plan: true, createdAt: true } },
        members: { where: { status: { in: ["invited", "active"] } }, orderBy: { createdAt: "asc" } },
        candidates: {
          include: {
            user: { select: { id: true, name: true, email: true, phone: true, plan: true, planExpiresAt: true, resumeFileName: true, createdAt: true } },
            assignedMember: { select: { id: true, name: true, email: true } },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!team) return fail("Team not found", 404, "NOT_FOUND");

    const userIds = team.candidates.map((c) => c.userId);
    const now = new Date();
    const IST = 5.5 * 60 * 60 * 1000;
    const todayStart = new Date(Math.floor((now.getTime() + IST) / DAY_MS) * DAY_MS - IST);
    const weekStart = new Date(todayStart.getTime() - 6 * DAY_MS);
    const [byStatus, today, week, last, logins, activity, payments] = await Promise.all([
      userIds.length ? prisma.application.groupBy({ by: ["userId", "status"], where: { userId: { in: userIds } }, _count: { _all: true } }) : [],
      userIds.length ? prisma.application.groupBy({ by: ["userId"], where: { userId: { in: userIds }, status: "submitted", submittedAt: { gte: todayStart } }, _count: { _all: true } }) : [],
      userIds.length ? prisma.application.groupBy({ by: ["userId"], where: { userId: { in: userIds }, status: "submitted", submittedAt: { gte: weekStart } }, _count: { _all: true } }) : [],
      userIds.length ? prisma.application.groupBy({ by: ["userId"], where: { userId: { in: userIds }, status: "submitted" }, _max: { submittedAt: true } }) : [],
      userIds.length ? prisma.userSecret.groupBy({ by: ["userId"], where: { userId: { in: userIds }, provider: { startsWith: "job_login:" } }, _count: { _all: true } }) : [],
      prisma.auditLog.findMany({
        where: { OR: [{ action: { startsWith: "team." } }, { action: { startsWith: "admin.team" } }], metadataJson: { path: ["teamId"], equals: id } },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: { action: true, createdAt: true, targetId: true },
      }),
      prisma.auditLog.findMany({
        where: { action: "billing.plan_purchased", metadataJson: { path: ["team"], equals: id } },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { createdAt: true, targetId: true, metadataJson: true },
      }),
    ]);

    const counts = new Map<string, { submitted: number; skipped: number; failed: number }>();
    for (const r of byStatus) {
      const c = counts.get(r.userId) || { submitted: 0, skipped: 0, failed: 0 };
      c[r.status as keyof typeof c] = r._count._all;
      counts.set(r.userId, c);
    }
    const num = (rows: Array<{ userId: string; _count: { _all: number } }>) => new Map(rows.map((r) => [r.userId, r._count._all]));
    const todayMap = num(today);
    const weekMap = num(week);
    const loginMap = num(logins);
    const lastMap = new Map<string, Date | null>((last as Array<{ userId: string; _max: { submittedAt: Date | null } }>).map((r) => [r.userId, r._max.submittedAt] as const));

    const candidates = team.candidates.map((c) => {
      const s = counts.get(c.userId) || { submitted: 0, skipped: 0, failed: 0 };
      return {
        id: c.id,
        userId: c.userId,
        name: c.user.name,
        email: c.user.email,
        phone: c.user.phone,
        plan: c.user.plan,
        planExpiresAt: c.user.planExpiresAt,
        status: c.status,
        consent: Boolean(c.consentAt),
        hasResume: Boolean(c.user.resumeFileName),
        targetRoles: c.targetRoles,
        city: c.city,
        dailyCap: c.dailyApplyCap ?? team.dailyApplyCap,
        assignedTo: c.assignedMember ? { id: c.assignedMember.id, name: c.assignedMember.name || c.assignedMember.email } : null,
        savedLogins: loginMap.get(c.userId) ?? 0,
        applied: { today: todayMap.get(c.userId) ?? 0, week: weekMap.get(c.userId) ?? 0, total: s.submitted, skipped: s.skipped, failed: s.failed, lastAppliedAt: lastMap.get(c.userId) ?? null },
        addedAt: c.createdAt,
      };
    });
    const sum = (f: (c: (typeof candidates)[number]) => number) => candidates.reduce((n, c) => n + f(c), 0);

    return ok("Team", {
      team: {
        id: team.id,
        name: team.name,
        brandName: team.brandName,
        status: team.status,
        free: !team.planExpiresAt,
        planExpiresAt: team.planExpiresAt,
        candidateLimit: team.candidateLimit,
        dailyApplyCap: team.dailyApplyCap,
        whiteLabel: team.whiteLabel,
        contactEmail: team.contactEmail,
        contactPhone: team.contactPhone,
        website: team.website,
        note: team.note,
        createdAt: team.createdAt,
        owner: team.owner,
      },
      totals: {
        candidates: candidates.length,
        active: candidates.filter((c) => c.status === "active").length,
        appliedToday: sum((c) => c.applied.today),
        appliedWeek: sum((c) => c.applied.week),
        appliedTotal: sum((c) => c.applied.total),
        skipped: sum((c) => c.applied.skipped),
        failed: sum((c) => c.applied.failed),
        withLogins: candidates.filter((c) => c.savedLogins > 0).length,
      },
      candidates,
      // Staff: seats include the owner. Numbers are applications on each person's assigned candidates.
      seats: { total: teamSeats(team), used: 1 + team.members.length },
      staff: team.members.map((m) => {
        const mine = candidates.filter((c) => c.assignedTo?.id === m.id);
        return {
          id: m.id,
          name: m.name,
          email: m.email,
          role: m.role,
          status: m.status,
          since: m.createdAt,
          assigned: mine.length,
          applied: { today: mine.reduce((n, c) => n + c.applied.today, 0), week: mine.reduce((n, c) => n + c.applied.week, 0), total: mine.reduce((n, c) => n + c.applied.total, 0) },
        };
      }),
      unassigned: candidates.filter((c) => !c.assignedTo).length,
      activity,
      payments: payments.map((p) => ({ at: p.createdAt, paymentId: p.targetId, ...(p.metadataJson as Record<string, unknown>) })),
    });
  } catch (error) {
    return handleApiError(error, "Failed to load team");
  }
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const { id } = await params;
    const team = await prisma.team.findUnique({ where: { id } });
    if (!team) return fail("Team not found", 404, "NOT_FOUND");
    const { extendDays, ...fields } = patchSchema.parse(await req.json());

    let planExpiresAt: Date | undefined;
    if (extendDays) {
      const now = Date.now();
      const from = team.planExpiresAt && team.planExpiresAt.getTime() > now ? team.planExpiresAt.getTime() : now;
      planExpiresAt = new Date(from + extendDays * DAY_MS);
    }
    const updated = await prisma.team.update({ where: { id }, data: { ...fields, ...(planExpiresAt ? { planExpiresAt } : {}) } });
    // Renewed or resumed: candidates' Starter runs until the new end date.
    if (extendDays || fields.status === "active") {
      const members = await prisma.teamCandidate.findMany({ where: { teamId: id, status: "active" }, select: { userId: true } });
      for (const m of members) await syncTeamCandidatePro(m.userId, updated).catch(() => null);
    }
    await writeAuditLog({
      actorUserId: authResult.auth.user.id,
      action: "admin.team_updated",
      targetType: "team",
      targetId: id,
      metadataJson: { ...fields, extendDays: extendDays ?? null },
    }).catch(() => null);
    return ok("Team updated", { team: { id: updated.id, planExpiresAt: updated.planExpiresAt, status: updated.status } });
  } catch (error) {
    return handleApiError(error, "Failed to update team");
  }
}
