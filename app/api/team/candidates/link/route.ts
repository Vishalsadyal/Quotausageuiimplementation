import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, handleApiError, ok } from "src/lib/api";
import { emailSchema } from "src/lib/schemas";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { linkTeamCandidate, requireTeamAccess, TeamInputError } from "src/lib/team";

export const dynamic = "force-dynamic";

const linkSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter the candidate's AutoApply CV password").max(200),
  city: z.string().trim().max(120).default(""),
  targetRoles: z.string().trim().max(500).default(""),
  experienceYears: z.string().trim().max(20).default(""),
  note: z.string().trim().max(1000).default(""),
  consent: z.boolean().default(false),
});

/**
 * POST /api/team/candidates/link : adds a candidate who already has an AutoApply CV account, after checking
 * that account's password. The password is never changed. 10 tries per 15 minutes per team.
 */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.link", result.team.id), limit: 10, windowMs: 15 * 60_000 });
    if (rl) return rl;
    const input = linkSchema.parse(await req.json());
    if (!input.email) return fail("Email is required", 400, "EMAIL_REQUIRED");
    const { candidate } = await linkTeamCandidate(result.team, result.auth.user.id, { ...input, email: input.email, consent: Boolean(input.consent) }, result.role === "recruiter" ? result.memberId : null);
    return ok("Account linked", { candidate: { id: candidate.id } }, 201);
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to link the account");
  }
}
