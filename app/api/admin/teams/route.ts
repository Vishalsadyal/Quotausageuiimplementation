import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { requireAdmin } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { emailSchema } from "src/lib/schemas";
import { writeAuditLog } from "src/lib/audit";
import { teamIsActive } from "src/lib/team";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

/** GET /api/admin/teams : every team with its owner and candidate count. */
export async function GET() {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const teams = await prisma.team.findMany({
      include: {
        owner: { select: { id: true, name: true, email: true, phone: true } },
        _count: { select: { candidates: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return ok("Teams", {
      teams: teams.map((t) => ({
        id: t.id,
        name: t.name,
        owner: t.owner,
        candidateLimit: t.candidateLimit,
        candidates: t._count.candidates,
        dailyApplyCap: t.dailyApplyCap,
        status: t.status,
        active: teamIsActive(t),
        planExpiresAt: t.planExpiresAt,
        note: t.note,
        createdAt: t.createdAt,
      })),
    });
  } catch (error) {
    return handleApiError(error, "Failed to load teams");
  }
}

const createSchema = z.object({
  ownerEmail: emailSchema,
  name: z.string().trim().min(1).max(80),
  candidateLimit: z.number().int().min(1).max(5000).default(50),
  days: z.number().int().min(1).max(400).default(30),
  note: z.string().trim().max(1000).default(""),
});

/** POST /api/admin/teams : opens the team dashboard for an existing user account (the agency owner). */
export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const input = createSchema.parse(await req.json());

    const owner = await prisma.user.findUnique({
      where: { email: input.ownerEmail },
      select: { id: true, role: true, ownedTeam: { select: { id: true } }, teamCandidate: { select: { id: true } } },
    });
    if (!owner) return fail("No account with this email. Ask the agency owner to sign up first.", 404, "OWNER_NOT_FOUND");
    if (owner.role !== "user") return fail("An admin account cannot own a team", 400, "ADMIN_ACCOUNT");
    if (owner.ownedTeam) return fail("This account already has a team", 409, "ALREADY_OWNER");
    if (owner.teamCandidate) return fail("This account is a candidate in another team", 409, "IS_CANDIDATE");

    const team = await prisma.team.create({
      data: {
        name: input.name,
        ownerId: owner.id,
        candidateLimit: input.candidateLimit,
        planExpiresAt: new Date(Date.now() + input.days * DAY_MS),
        note: input.note,
      },
    });
    await writeAuditLog({
      actorUserId: authResult.auth.user.id,
      action: "admin.team_created",
      targetType: "team",
      targetId: team.id,
      metadataJson: { ownerEmail: input.ownerEmail, candidateLimit: input.candidateLimit, days: input.days },
    }).catch(() => null);
    return ok("Team created", { team: { id: team.id } }, 201);
  } catch (error) {
    return handleApiError(error, "Failed to create team");
  }
}
