import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { handleApiError, ok } from "src/lib/api";
import { writeAuditLog } from "src/lib/audit";
import { removeTeamCandidates, requireTeamAccess, syncTeamCandidatePro } from "src/lib/team";

export const dynamic = "force-dynamic";

const schema = z.object({
  candidateIds: z.array(z.string().min(1)).min(1).max(500),
  action: z.enum(["pause", "resume", "consent", "remove"]),
});

/**
 * POST /api/team/candidates/bulk { candidateIds, action } (owner, manager)
 *   pause / resume : stop or restart applying
 *   consent        : record consent on all of them
 *   remove         : remove from the team (accounts are kept, see removeTeamCandidate)
 * Only this team's candidates are touched, whatever ids are sent.
 */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamAccess({ roles: ["owner", "manager"] });
    if ("error" in result) return result.error;
    const input = schema.parse(await req.json());
    const where = { id: { in: input.candidateIds }, teamId: result.team.id };
    let count = 0;

    if (input.action === "pause" || input.action === "resume") {
      const r = await prisma.teamCandidate.updateMany({ where, data: { status: input.action === "pause" ? "paused" : "active" } });
      count = r.count;
      if (input.action === "resume") {
        const rows = await prisma.teamCandidate.findMany({ where, select: { userId: true } });
        await Promise.all(rows.map((c) => syncTeamCandidatePro(c.userId, result.team).catch(() => null)));
      }
    } else if (input.action === "consent") {
      const r = await prisma.teamCandidate.updateMany({ where: { ...where, consentAt: null }, data: { consentAt: new Date() } });
      count = r.count;
    } else {
      count = await removeTeamCandidates(result.team, input.candidateIds);
    }

    await writeAuditLog({
      actorUserId: result.auth.user.id,
      action: `team.candidates_bulk_${input.action}`,
      targetType: "team",
      targetId: result.team.id,
      metadataJson: { teamId: result.team.id, count },
    }).catch(() => null);
    return ok("Done", { count });
  } catch (error) {
    return handleApiError(error, "Failed to update candidates");
  }
}
