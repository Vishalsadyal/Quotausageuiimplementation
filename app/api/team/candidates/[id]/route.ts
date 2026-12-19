import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { writeAuditLog } from "src/lib/audit";
import { isFreeTeam } from "src/lib/team-core";
import { candidateScope, candidateStatsWhere, removeTeamCandidate, requireTeamAccess, saveCandidateExperience, saveCandidateRoles, syncTeamCandidatePro, type TeamRole } from "src/lib/team";

export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

async function findCandidate(access: { team: { id: string }; role: TeamRole; memberId: string | null }, id: string) {
  return prisma.teamCandidate.findFirst({
    where: { id, ...candidateScope(access) },
    include: { user: { select: { id: true, name: true, email: true, phone: true, resumeFileName: true } } },
  });
}

const PAGE_SIZE = 20;
const APP_STATUSES = ["submitted", "skipped", "failed"] as const;

/**
 * GET /api/team/candidates/:id?status=submitted|skipped|failed|all&page=1
 * Profile, counts, and one page (20) of applications with the given result (default: applied only).
 */
export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const { id } = await params;
    const statusParam = String(req.nextUrl.searchParams.get("status") || "submitted");
    const status = (APP_STATUSES as readonly string[]).includes(statusParam) ? (statusParam as (typeof APP_STATUSES)[number]) : null;
    const page = Math.max(1, Math.min(1000, Number(req.nextUrl.searchParams.get("page")) || 1));
    // Everything in one round: the applications are matched through the team link, so they don't wait for the
    // candidate row (each trip to the database counts when it is far away). Not this team's candidate = no rows.
    const owned = { user: { teamCandidate: { is: { id, ...candidateScope(result) } } } };
    const where = { ...owned, ...(status ? { status } : {}) };

    const [c, stats, applications, byStatus] = await Promise.all([
      findCandidate(result, id),
      candidateStatsWhere(owned),
      prisma.application.findMany({
        where,
        orderBy: { submittedAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { id: true, title: true, company: true, status: true, submittedAt: true, metadataJson: true },
      }),
      prisma.application.groupBy({ by: ["status"], where: owned, _count: { _all: true } }),
    ]);
    if (!c) return fail("Candidate not found", 404, "NOT_FOUND");
    const counts = { submitted: 0, skipped: 0, failed: 0, all: 0 };
    for (const row of byStatus) {
      counts[row.status as keyof typeof counts] = row._count._all;
      counts.all += row._count._all;
    }
    const matching = status ? counts[status] : counts.all;
    return ok("Candidate", {
      candidate: {
        id: c.id,
        name: c.user.name,
        email: c.user.email,
        phone: c.user.phone,
        targetRoles: c.targetRoles,
        city: c.city,
        experienceYears: c.experienceYears,
        status: c.status,
        consent: Boolean(c.consentAt),
        consentAt: c.consentAt,
        note: c.note,
        hasResume: Boolean(c.user.resumeFileName),
        resumeFileName: c.user.resumeFileName,
        dailyApplyCap: c.dailyApplyCap,
        // Free agency plan: the candidate's own 3 applications a day.
        teamDailyApplyCap: isFreeTeam(result.team) ? 3 : result.team.dailyApplyCap,
        freePlan: isFreeTeam(result.team),
        assignedMemberId: c.assignedMemberId,
        createdAt: c.createdAt,
        applied: stats,
      },
      appCounts: counts,
      appPage: { page, pageSize: PAGE_SIZE, totalPages: Math.max(1, Math.ceil(matching / PAGE_SIZE)), status: status ?? "all" },
      applications: applications.map((a) => {
        const meta = (a.metadataJson && typeof a.metadataJson === "object" ? a.metadataJson : {}) as Record<string, unknown>;
        return {
          id: a.id,
          title: a.title,
          company: a.company,
          status: a.status,
          submittedAt: a.submittedAt,
          provider: typeof meta.provider === "string" ? meta.provider : null,
          jobUrl: typeof meta.jobUrl === "string" ? meta.jobUrl : null,
        };
      }),
    });
  } catch (error) {
    return handleApiError(error, "Failed to load candidate");
  }
}

const patchSchema = z.object({
  targetRoles: z.string().trim().max(500).optional(),
  city: z.string().trim().max(120).optional(),
  experienceYears: z.string().trim().max(20).optional(),
  note: z.string().trim().max(1000).optional(),
  status: z.enum(["active", "paused"]).optional(),
  consent: z.boolean().optional(),
  dailyApplyCap: z.number().int().min(1).max(50).nullable().optional(),
  // Staff member who works on this candidate (owner / manager only); null = unassigned.
  assignedMemberId: z.string().nullable().optional(),
});

/** PATCH /api/team/candidates/:id : edit details, pause / resume, record consent, daily cap. */
export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const { id } = await params;
    const c = await findCandidate(result, id);
    if (!c) return fail("Candidate not found", 404, "NOT_FOUND");
    const input = patchSchema.parse(await req.json());

    if (input.assignedMemberId !== undefined) {
      if (result.role === "recruiter") return fail("Only the agency owner or a manager can assign candidates", 403, "FORBIDDEN");
      if (input.assignedMemberId) {
        const member = await prisma.teamMember.findFirst({ where: { id: input.assignedMemberId, teamId: result.team.id, status: "active" }, select: { id: true } });
        if (!member) return fail("That staff member is not in your team", 400, "BAD_MEMBER");
      }
    }
    const { consent, ...fields } = input;
    const updated = await prisma.teamCandidate.update({
      where: { id: c.id },
      data: {
        ...fields,
        ...(consent === undefined ? {} : { consentAt: consent ? (c.consentAt ?? new Date()) : null }),
      },
    });
    if (input.city !== undefined) await prisma.user.update({ where: { id: c.userId }, data: { currentCity: input.city || null } });
    // Resumed: Starter again until the team plan ends.
    if (input.status === "active") await syncTeamCandidatePro(c.userId, result.team).catch(() => null);
    // Keep the extension's search terms in step with what the agency typed.
    // Saved every time (also when unchanged): an older candidate may have the field but not the answer yet.
    if (input.targetRoles) await saveCandidateRoles(c.userId, input.targetRoles);
    if (input.experienceYears) await saveCandidateExperience(c.userId, input.experienceYears);

    await writeAuditLog({
      actorUserId: result.auth.user.id,
      action: "team.candidate_updated",
      targetType: "user",
      targetId: c.userId,
      metadataJson: { teamId: result.team.id, fields: Object.keys(input) },
    }).catch(() => null);
    return ok("Candidate updated", { candidate: { id: updated.id, status: updated.status, consent: Boolean(updated.consentAt) } });
  } catch (error) {
    return handleApiError(error, "Failed to update candidate");
  }
}

/**
 * DELETE /api/team/candidates/:id : remove the candidate from the team (owner / manager).
 * Only the team link goes: the person's AutoApply CV account, CV, profile and applications stay, and they keep
 * logging in as before. Starter that the team gave them ends now (plan-access falls back to their own plan).
 */
export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  try {
    const result = await requireTeamAccess({ roles: ["owner", "manager"] });
    if ("error" in result) return result.error;
    const { id } = await params;
    const c = await findCandidate(result, id);
    if (!c) return fail("Candidate not found", 404, "NOT_FOUND");

    const proEnded = await removeTeamCandidate(result.team, c);

    await writeAuditLog({
      actorUserId: result.auth.user.id,
      action: "team.candidate_removed",
      targetType: "user",
      targetId: c.userId,
      metadataJson: { teamId: result.team.id, proEnded },
    }).catch(() => null);
    return ok("Removed from your team. Their account was not deleted.", { removed: true });
  } catch (error) {
    return handleApiError(error, "Failed to remove candidate");
  }
}
