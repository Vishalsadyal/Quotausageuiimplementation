import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, handleApiError, ok } from "src/lib/api";
import { requireAuth } from "src/lib/guards";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { TeamInputError } from "src/lib/team";
import { acceptJoinRequest, joinRequestInfo } from "src/lib/team-join-request";
import { cacheDel } from "src/lib/cache";

export const dynamic = "force-dynamic";

/** GET /api/team/candidate-join?t= : which agency is asking, for the accept page. No login needed. */
export async function GET(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.candidate_join.info"), limit: 30, windowMs: 60_000 });
    if (rl) return rl;
    const info = await joinRequestInfo(String(req.nextUrl.searchParams.get("t") || ""));
    if ("reason" in info) return fail(info.reason, 410, "REQUEST_INVALID");
    return ok("Request", info);
  } catch (error) {
    return handleApiError(error, "Failed to read the request");
  }
}

/** POST /api/team/candidate-join { token } : the signed-in account (same email) allows the agency. */
export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.candidate_join"), limit: 10, windowMs: 60_000 });
    if (rl) return rl;
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const { token } = z.object({ token: z.string().min(10).max(600) }).parse(await req.json());
    const r = await acceptJoinRequest(token, { id: authResult.auth.user.id, email: authResult.auth.user.email });
    // The dashboard and extension pick up the team (Team Pro, white label) right away.
    await Promise.all([`user:managed-team:${authResult.auth.user.id}`, `user:team-coverage:${authResult.auth.user.id}`, `user:quota:${authResult.auth.user.id}`].map((k) => cacheDel(k).catch(() => null)));
    return ok("Joined", { teamName: r.teamName, redirect: "/dashboard" });
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to accept the request");
  }
}
