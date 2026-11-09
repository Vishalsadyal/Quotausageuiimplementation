import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, handleApiError, ok } from "src/lib/api";
import { requireAuth } from "src/lib/guards";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { TeamInputError } from "src/lib/team";
import { acceptInvite, inviteInfo } from "src/lib/team-members";

export const dynamic = "force-dynamic";

/** GET /api/team/join?t= : what the invite is (team, inviter, email, role) for the join page. No login needed. */
export async function GET(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.join.info"), limit: 30, windowMs: 60_000 });
    if (rl) return rl;
    const info = await inviteInfo(String(req.nextUrl.searchParams.get("t") || ""));
    if (!info.ok) return fail(info.reason, 410, "INVITE_INVALID");
    return ok("Invite", info);
  } catch (error) {
    return handleApiError(error, "Failed to read the invite");
  }
}

/** POST /api/team/join { token } : the signed-in account (same email as the invite) joins the team. */
export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.join"), limit: 10, windowMs: 60_000 });
    if (rl) return rl;
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const { token } = z.object({ token: z.string().min(10).max(200) }).parse(await req.json());
    await acceptInvite(token, { id: authResult.auth.user.id, email: authResult.auth.user.email });
    return ok("Joined", { redirect: "/team" });
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to accept the invite");
  }
}
