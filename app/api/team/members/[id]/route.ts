import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { writeAuditLog } from "src/lib/audit";
import { requireTeamOwner, TeamInputError } from "src/lib/team";
import { emailSchema } from "src/lib/schemas";
import { emailMemberLogin, inviteMember, MEMBER_ROLES, removeMember, resetMemberPassword, type MemberRole } from "src/lib/team-members";

export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("role"), role: z.enum(MEMBER_ROLES) }),
  z.object({ action: z.literal("update"), name: z.string().trim().max(80), email: emailSchema.optional(), role: z.enum(MEMBER_ROLES).optional() }),
  z.object({ action: z.literal("remove") }),
  z.object({ action: z.literal("resend"), sendEmail: z.boolean().default(false) }),
  z.object({ action: z.literal("reset_password"), sendEmail: z.boolean().default(false) }),
]);

/**
 * POST /api/team/members/:id { action } : owner only.
 *   role            manager <-> recruiter
 *   update          name and role; email too while the invite is not accepted yet (a joined person's email is their login)
 *   remove          removes the person (their candidates go back to unassigned; nothing is deleted)
 *   resend          a new invite link (the old one stops working)
 *   reset_password  new temporary password, only for logins the owner created
 */
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const result = await requireTeamOwner();
    if ("error" in result) return result.error;
    const { id } = await params;
    const member = await prisma.teamMember.findFirst({ where: { id, teamId: result.team.id, status: { in: ["invited", "active"] } } });
    if (!member) return fail("Staff member not found", 404, "NOT_FOUND");
    const input = schema.parse(await req.json());

    if (input.action === "role") {
      await prisma.teamMember.update({ where: { id: member.id }, data: { role: input.role } });
      await writeAuditLog({ actorUserId: result.auth.user.id, action: "team.member_role_changed", targetType: "team_member", targetId: member.id, metadataJson: { teamId: result.team.id, role: input.role } }).catch(() => null);
      return ok("Role changed", { role: input.role });
    }
    if (input.action === "update") {
      const emailChange = input.email && input.email !== member.email ? input.email : null;
      if (emailChange) {
        if (member.status !== "invited") return fail("This person has joined: their email is their login and only they can change it.", 409, "EMAIL_LOCKED");
        const taken = await prisma.teamMember.findFirst({ where: { teamId: result.team.id, email: emailChange, id: { not: member.id }, status: { in: ["invited", "active"] } }, select: { id: true } });
        if (taken) return fail("Someone in your team already uses this email.", 409, "EMAIL_TAKEN");
      }
      const updated = await prisma.teamMember.update({
        where: { id: member.id },
        data: {
          name: input.name,
          ...(input.role ? { role: input.role } : {}),
          // New email: the old invite link stops working; a new one is sent with "resend".
          ...(emailChange ? { email: emailChange, inviteTokenHash: null } : {}),
        },
      });
      await writeAuditLog({
        actorUserId: result.auth.user.id,
        action: "team.member_updated",
        targetType: "team_member",
        targetId: member.id,
        metadataJson: { teamId: result.team.id, fields: ["name", ...(input.role ? ["role"] : []), ...(emailChange ? ["email"] : [])] },
      }).catch(() => null);
      return ok("Saved", { member: { id: updated.id, name: updated.name, email: updated.email, role: updated.role }, emailChanged: Boolean(emailChange) });
    }
    if (input.action === "remove") {
      await removeMember(result.team, result.auth.user.id, member.id);
      return ok("Removed", {});
    }
    if (input.action === "resend") {
      if (member.status !== "invited") return fail("This person has already joined", 409, "ALREADY_JOINED");
      const owner = await prisma.user.findUnique({ where: { id: result.team.ownerId }, select: { name: true } });
      const r = await inviteMember(result.team, { id: result.auth.user.id, name: owner?.name || "Your agency" }, { email: member.email, name: member.name, role: member.role as MemberRole, sendEmail: input.sendEmail });
      return ok(r.emailed ? "Invite sent again" : "New invite link ready", { inviteUrl: r.inviteUrl, emailed: r.emailed, message: r.message, mailSubject: r.mailSubject });
    }
    const r = await resetMemberPassword(result.team, result.auth.user.id, member.id);
    const emailed = input.sendEmail ? await emailMemberLogin(r.email, { subject: r.mailSubject, text: r.message }) : false;
    return ok("New login details", { ...r, emailed });
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to update the staff member");
  }
}
