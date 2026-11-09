import { NextRequest } from "next/server";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { writeAuditLog } from "src/lib/audit";
import { candidateScope, requireTeamAccess } from "src/lib/team";
import { createTeamLoginToken } from "src/lib/team-login-link";

export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

/**
 * POST /api/team/candidates/:id/login-link : a one-time link (2 minutes) that logs the browser in as this
 * candidate. The team dashboard opens it in a private window through the extension. Password not changed.
 */
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const { id } = await params;
    const c = await prisma.teamCandidate.findFirst({ where: { id, ...candidateScope(result) }, select: { userId: true } });
    if (!c) return fail("Candidate not found", 404, "NOT_FOUND");

    const { token, expiresAt } = createTeamLoginToken({ candidateUserId: c.userId, teamId: result.team.id, ownerId: result.team.ownerId });
    await writeAuditLog({
      actorUserId: result.auth.user.id,
      action: "team.candidate_login_link_created",
      targetType: "user",
      targetId: c.userId,
      metadataJson: { teamId: result.team.id },
    }).catch(() => null);
    return ok("Login link", { url: `${req.nextUrl.origin}/api/team/login-link?t=${encodeURIComponent(token)}`, expiresAt });
  } catch (error) {
    return handleApiError(error, "Failed to create the login link");
  }
}
