import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { writeAuditLog } from "src/lib/audit";
import { candidateScope, requireTeamAccess, type TeamRole } from "src/lib/team";
import { JOB_SITES, listJobLogins, removeJobLogin, revealJobLogin, saveJobLogin } from "src/lib/team-logins";

export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

async function candidateUserId(access: { team: { id: string }; role: TeamRole; memberId: string | null }, id: string) {
  const c = await prisma.teamCandidate.findFirst({ where: { id, ...candidateScope(access) }, select: { userId: true } });
  return c?.userId ?? null;
}

/** GET /api/team/candidates/:id/logins : Naukri / LinkedIn / Indeed usernames and whether a password is saved. */
export async function GET(_req: NextRequest, { params }: RouteParams) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const userId = await candidateUserId(result, (await params).id);
    if (!userId) return fail("Candidate not found", 404, "NOT_FOUND");
    return ok("Job site logins", { logins: await listJobLogins(userId) });
  } catch (error) {
    return handleApiError(error, "Failed to load job site logins");
  }
}

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save"),
    site: z.enum(JOB_SITES),
    username: z.string().trim().min(3, "Enter the email or username for this site").max(200),
    // Empty = keep the saved password.
    password: z.string().max(200).optional(),
  }),
  z.object({ action: z.literal("remove"), site: z.enum(JOB_SITES) }),
  z.object({ action: z.literal("reveal"), site: z.enum(JOB_SITES) }),
]);

/** POST /api/team/candidates/:id/logins : save, remove or reveal (show the password) one site's login. */
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const userId = await candidateUserId(result, (await params).id);
    if (!userId) return fail("Candidate not found", 404, "NOT_FOUND");
    const input = bodySchema.parse(await req.json());

    if (input.action === "save") {
      try {
        await saveJobLogin(userId, input.site, input.username, input.password || undefined);
      } catch (error) {
        return fail(error instanceof Error ? error.message : "Could not save", 400, "PASSWORD_REQUIRED");
      }
    } else if (input.action === "remove") {
      await removeJobLogin(userId, input.site);
    }
    const revealed = input.action === "reveal" ? await revealJobLogin(userId, input.site) : null;
    if (input.action === "reveal" && !revealed) return fail("No login saved for this site", 404, "NOT_SAVED");

    // Never log the password itself.
    await writeAuditLog({
      actorUserId: result.auth.user.id,
      action: `team.job_login_${input.action}`,
      targetType: "user",
      targetId: userId,
      metadataJson: { teamId: result.team.id, site: input.site },
    }).catch(() => null);

    if (revealed) return ok("Password", { site: input.site, username: revealed.username, password: revealed.password });
    return ok(input.action === "save" ? "Login saved" : "Login removed", { logins: await listJobLogins(userId) });
  } catch (error) {
    return handleApiError(error, "Failed to update job site login");
  }
}
