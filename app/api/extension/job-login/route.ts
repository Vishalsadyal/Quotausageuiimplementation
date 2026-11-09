import { NextRequest } from "next/server";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { requireAuth } from "src/lib/guards";
import { writeAuditLog } from "src/lib/audit";
import { JOB_SITES, revealJobLogin, type JobSite } from "src/lib/team-logins";

export const dynamic = "force-dynamic";

/**
 * GET /api/extension/job-login?site=naukri|linkedin|indeed
 * The extension's auto login (src/autologin): the SIGNED-IN account's own saved login for that site (saved by
 * their agency on the team dashboard). Read only; other sites cannot read it (no CORS), the extension can.
 */
export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const site = String(req.nextUrl.searchParams.get("site") || "").toLowerCase() as JobSite;
    if (!JOB_SITES.includes(site)) return fail("Unknown site", 400, "BAD_SITE");

    const userId = authResult.auth.user.id;
    const login = await revealJobLogin(userId, site);
    if (!login) return fail("No saved login for this site", 404, "NOT_SAVED");
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });

    await writeAuditLog({
      actorUserId: userId,
      action: "extension.job_login_used",
      targetType: "user",
      targetId: userId,
      metadataJson: { site },
    }).catch(() => null);
    return ok("Saved login", { site, username: login.username, password: login.password, name: user?.name || "" });
  } catch (error) {
    return handleApiError(error, "Failed to load the saved login");
  }
}
