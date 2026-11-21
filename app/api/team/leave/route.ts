import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, handleApiError, ok } from "src/lib/api";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { TeamInputError } from "src/lib/team";
import { leaveByToken } from "src/lib/team-join-request";
import { cacheDel } from "src/lib/cache";
import { readLeaveToken } from "src/lib/team-join-request";

export const dynamic = "force-dynamic";

/** POST /api/team/leave { token } : the "Not you? Leave" link from the "added you to their team" email. No login needed. */
export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.leave"), limit: 20, windowMs: 60_000 });
    if (rl) return rl;
    const { token } = z.object({ token: z.string().min(10).max(600) }).parse(await req.json());
    const r = await leaveByToken(token);
    const p = readLeaveToken(token);
    if (p) await Promise.all([`user:managed-team:${p.u}`, `user:team-coverage:${p.u}`, `user:quota:${p.u}`].map((k) => cacheDel(k).catch(() => null)));
    return ok(r.left ? "You left the agency" : "You were not in that agency any more", r);
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to leave");
  }
}
