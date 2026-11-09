import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { emailSchema } from "src/lib/schemas";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { requireTeamAccess, TeamInputError } from "src/lib/team";
import { createJoinRequest } from "src/lib/team-join-request";
import { whatsAppUrl } from "src/lib/agency";

export const dynamic = "force-dynamic";

const schema = z.object({ email: emailSchema, name: z.string().trim().max(80).default(""), phone: z.string().trim().max(20).default("") });

/**
 * POST /api/team/candidates/request { email, name?, phone? } : asks someone who already has an AutoApply CV
 * account to join the team (email with a link; also returned for WhatsApp / copy). No password needed: they accept
 * from their own account. 40 per hour per team.
 */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const rl = await enforceRateLimit({ key: rateLimitKey(req, "team.join_request", result.team.id), limit: 40, windowMs: 60 * 60_000 });
    if (rl) return rl;
    const input = schema.parse(await req.json());
    const actor = await prisma.user.findUnique({ where: { id: result.auth.user.id }, select: { name: true } });
    const r = await createJoinRequest(
      result.team,
      { id: result.auth.user.id, name: actor?.name || "" },
      { email: input.email, name: input.name, assignTo: result.role === "recruiter" ? result.memberId : null },
    );
    return ok(r.emailed ? "Request sent" : "Request ready", {
      url: r.url,
      emailed: r.emailed,
      expiresAt: r.expiresAt.toISOString(),
      message: r.message,
      whatsappUrl: input.phone ? whatsAppUrl(input.phone, r.message) : null,
    });
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to send the request");
  }
}
