import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { writeAuditLog } from "src/lib/audit";
import { requireTeamAccess } from "src/lib/team";

export const dynamic = "force-dynamic";

const schema = z.object({
  candidateIds: z.array(z.string().min(1)).min(1).max(500),
  // null = unassign
  memberId: z.string().min(1).nullable(),
});

/** POST /api/team/candidates/assign { candidateIds, memberId } : bulk assign / reassign / unassign (owner, manager). */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamAccess({ roles: ["owner", "manager"] });
    if ("error" in result) return result.error;
    const input = schema.parse(await req.json());
    if (input.memberId) {
      const member = await prisma.teamMember.findFirst({ where: { id: input.memberId, teamId: result.team.id, status: "active" }, select: { id: true } });
      if (!member) return fail("That staff member is not in your team", 400, "BAD_MEMBER");
    }
    // Only this team's candidates are touched, whatever ids are sent.
    const updated = await prisma.teamCandidate.updateMany({
      where: { id: { in: input.candidateIds }, teamId: result.team.id },
      data: { assignedMemberId: input.memberId },
    });
    await writeAuditLog({
      actorUserId: result.auth.user.id,
      action: "team.candidates_assigned",
      targetType: "team",
      targetId: result.team.id,
      metadataJson: { teamId: result.team.id, memberId: input.memberId, count: updated.count },
    }).catch(() => null);
    return ok(input.memberId ? "Assigned" : "Unassigned", { count: updated.count });
  } catch (error) {
    return handleApiError(error, "Failed to assign candidates");
  }
}
