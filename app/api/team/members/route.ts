import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { emailSchema } from "src/lib/schemas";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { requireTeamAccess, requireTeamOwner, TeamInputError, teamSeats } from "src/lib/team";
import { createMemberLogin, inviteMember, MEMBER_ROLES } from "src/lib/team-members";

export const dynamic = "force-dynamic";

/**
 * GET /api/team/members : the team's staff (owner and managers), with seats and each person's assigned candidates.
 * Recruiters can't list staff.
 */
export async function GET() {
  try {
    const result = await requireTeamAccess({ roles: ["owner", "manager"] });
    if ("error" in result) return result.error;
    // One round of queries in parallel (each trip to the database is slow from far away, so no second round).
    const [members, owner, assigned, created, seen] = await Promise.all([
      prisma.teamMember.findMany({ where: { teamId: result.team.id, status: { in: ["invited", "active"] } }, orderBy: { createdAt: "asc" } }),
      prisma.user.findUnique({ where: { id: result.team.ownerId }, select: { name: true, email: true, avatar: true } }),
      prisma.teamCandidate.groupBy({ by: ["assignedMemberId"], where: { teamId: result.team.id }, _count: { _all: true } }),
      prisma.auditLog.findMany({
        where: { action: "team.member_created_login", metadataJson: { path: ["teamId"], equals: result.team.id } },
        select: { targetId: true },
      }),
      // Last activity of each staff login: their sessions are refreshed every ~15 minutes while they use the site
      // (admin "view as user" sessions don't count).
      prisma.session.groupBy({
        by: ["userId"],
        where: { impersonatorId: null, user: { teamMembership: { is: { teamId: result.team.id } } } },
        _max: { lastUsedAt: true },
      }),
    ]);
    const lastSeen = new Map(seen.map((x) => [x.userId, x._max.lastUsedAt]));
    const seats = { total: teamSeats(result.team), used: 1 + members.length };
    const assignedCount = new Map(assigned.map((a) => [a.assignedMemberId ?? "", a._count._all]));
    const createdLogins = new Set(created.map((a) => a.targetId));
    return ok("Members", {
      seats,
      owner: owner ? { name: owner.name, email: owner.email } : null,
      unassigned: assignedCount.get("") ?? 0,
      members: members.map((m) => ({
        id: m.id,
        name: m.name,
        email: m.email,
        role: m.role,
        status: m.status,
        joinedAt: m.status === "active" ? m.updatedAt : null,
        invitedAt: m.createdAt,
        inviteExpiresAt: m.inviteExpiresAt,
        lastActiveAt: m.userId ? lastSeen.get(m.userId) ?? null : null,
        assigned: assignedCount.get(m.id) ?? 0,
        // "Send new login details" only for logins the owner created (invited people keep their own password).
        createdLogin: createdLogins.has(m.id),
      })),
    });
  } catch (error) {
    return handleApiError(error, "Failed to load staff");
  }
}

const addSchema = z.object({
  mode: z.enum(["invite", "create"]),
  email: emailSchema,
  name: z.string().trim().max(80).default(""),
  role: z.enum(MEMBER_ROLES).default("recruiter"),
  phone: z.string().trim().max(20).default(""),
  sendEmail: z.boolean().default(false),
});

/**
 * POST /api/team/members { mode: invite | create, email, name, role, phone?, sendEmail }
 * invite: a 7-day join link (copy it, or we email it). create: a new account with a temporary password (shown once;
 * copy it, email it or send it on WhatsApp). Owner only; seats are checked on the server.
 */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamOwner();
    if ("error" in result) return result.error;
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.members.add", result.team.id), limit: 20, windowMs: 60 * 60_000 });
    if (rl) return rl;
    const input = addSchema.parse(await req.json());
    if (!input.email) return fail("Enter an email", 400, "EMAIL_REQUIRED");
    const owner = await prisma.user.findUnique({ where: { id: result.team.ownerId }, select: { id: true, name: true } });
    const actor = { id: result.auth.user.id, name: owner?.name || "Your agency" };

    if (input.mode === "invite") {
      const r = await inviteMember(result.team, actor, { email: input.email, name: input.name, role: input.role, sendEmail: input.sendEmail });
      return ok(r.emailed ? "Invite sent" : "Invite ready", { mode: "invite", memberId: r.member.id, inviteUrl: r.inviteUrl, emailed: r.emailed, message: r.message, mailSubject: r.mailSubject }, 201);
    }
    if (!input.name) return fail("Enter the person's name", 400, "NAME_REQUIRED");
    const r = await createMemberLogin(result.team, actor, { email: input.email, name: input.name, role: input.role, phone: input.phone, sendEmail: input.sendEmail });
    return ok("Login created", { mode: "create", memberId: r.member.id, email: r.email, password: r.password, loginUrl: r.loginUrl, emailed: r.emailed, message: r.message, mailSubject: r.mailSubject, whatsappUrl: r.whatsappUrl }, 201);
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to add the staff member");
  }
}
