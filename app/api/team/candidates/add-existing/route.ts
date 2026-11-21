import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { emailSchema } from "src/lib/schemas";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { requireTeamAccess, TeamInputError } from "src/lib/team";
import { addExistingDirect } from "src/lib/team-join-request";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const detail = z.string().trim().max(500).optional();
const schema = z.object({
  emails: z.array(emailSchema).min(1).max(300),
  confirmed: z.literal(true),
  // The sheet row for each email (lower-case email -> details), saved where the account has nothing yet.
  details: z
    .record(
      z.string(),
      z.object({ targetRoles: detail, experienceYears: detail, city: detail, preferredCities: detail, noticePeriod: detail, currentCtc: detail, expectedCtc: detail, workMode: detail }),
    )
    .optional(),
});

/**
 * POST /api/team/candidates/add-existing { emails, confirmed: true } : adds people who already have an account
 * straight to the team (no accept step, no email). The agency confirms they asked for it (recorded in the audit log).
 * Returns a result per email.
 */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.add_existing", result.team.id), limit: 600, windowMs: 60 * 60_000 });
    if (rl) return rl;
    const input = schema.parse(await req.json());
    const actor = await prisma.user.findUnique({ where: { id: result.auth.user.id }, select: { name: true } });
    const results: Array<{ email: string; ok: boolean; candidateId?: string; message?: string }> = [];
    for (const email of Array.from(new Set(input.emails))) {
      try {
        const r = await addExistingDirect(result.team, { id: result.auth.user.id, name: actor?.name || "" }, { email, assignTo: result.role === "recruiter" ? result.memberId : null, confirmed: true, details: input.details?.[email.toLowerCase()] });
        results.push({ email, ok: true, candidateId: r.candidateId });
      } catch (e) {
        results.push({ email, ok: false, message: e instanceof TeamInputError ? e.message : "Could not add" });
      }
    }
    return ok("Done", { results, added: results.filter((r) => r.ok).length });
  } catch (error) {
    if (error instanceof z.ZodError) return fail("Confirm that these people asked your agency to manage their account", 400, "CONFIRM_REQUIRED");
    return handleApiError(error, "Failed to add the accounts");
  }
}
