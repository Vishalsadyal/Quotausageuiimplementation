import { prisma } from "src/lib/prisma";
import { handleApiError, ok } from "src/lib/api";
import { requireAuth } from "src/lib/guards";

export const dynamic = "force-dynamic";

/** GET /api/team/me : whether the signed-in account owns a team (login redirect, dashboard link). */
export async function GET() {
  try {
    const result = await requireAuth();
    if ("error" in result) return result.error;
    const team = await prisma.team.findUnique({ where: { ownerId: result.auth.user.id }, select: { id: true, name: true } });
    if (team) return ok("Team membership", { hasTeam: true, teamName: team.name, role: "owner" });
    const member = await prisma.teamMember.findUnique({ where: { userId: result.auth.user.id }, select: { status: true, role: true, team: { select: { name: true } } } });
    const active = member?.status === "active";
    return ok("Team membership", { hasTeam: active, teamName: active ? member!.team.name : null, role: active ? member!.role : null });
  } catch (error) {
    return handleApiError(error, "Failed to check team");
  }
}
