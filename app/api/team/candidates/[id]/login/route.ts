import { NextRequest } from "next/server";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { writeAuditLog } from "src/lib/audit";
import { loginDetailsMessage, setTemporaryPassword, siteUrl, whatsAppUrl } from "src/lib/agency";
import { candidateScope, isLinkedAccount, requireTeamAccess } from "src/lib/team";

export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

/**
 * POST /api/team/candidates/:id/login : new temporary password for the candidate's account and a WhatsApp
 * message with the login details. The password is only in this response (only its hash is stored).
 */
export async function POST(_req: NextRequest, { params }: RouteParams) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const { id } = await params;
    const c = await prisma.teamCandidate.findFirst({
      where: { id, ...candidateScope(result) },
      include: { user: { select: { id: true, name: true, email: true, phone: true, plan: true, planExpiresAt: true } } },
    });
    if (!c) return fail("Candidate not found", 404, "NOT_FOUND");
    // Accounts linked with their own password keep it: the agency never resets it. Nor the owner's own
    // account (added as a candidate for testing on a dev server).
    if (c.userId === result.team.ownerId || (await isLinkedAccount(c.userId))) {
      return fail("This candidate linked their existing account and keeps their own password. Ask them to log in with it.", 409, "LINKED_ACCOUNT");
    }

    const password = await setTemporaryPassword(c.userId);
    const message = loginDetailsMessage({ name: c.user.name, email: c.user.email, password, plan: c.user.plan, planExpiresAt: c.user.planExpiresAt });
    await writeAuditLog({
      actorUserId: result.auth.user.id,
      action: "team.candidate_login_reset",
      targetType: "user",
      targetId: c.userId,
      metadataJson: { teamId: result.team.id },
    }).catch(() => null);
    return ok("Login details ready", {
      email: c.user.email,
      password,
      loginUrl: `${siteUrl()}/login`,
      message,
      whatsappUrl: c.user.phone ? whatsAppUrl(c.user.phone, message) : null,
    });
  } catch (error) {
    return handleApiError(error, "Failed to create login details");
  }
}
