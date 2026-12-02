import { NextRequest } from "next/server";
import { requireAuth } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { hasGroqKey } from "src/lib/groq";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { aiFixBodySchema, aiFixResume, type AiFixResult } from "src/lib/resume-ai-fix";

/**
 * POST /api/user/resume/ai-fix  { kinds, headline, summary, skills, experience }
 * "Fix all with AI" on the resume page. The work is in src/lib/resume-ai-fix.ts. Nothing is saved here.
 */
export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const rl = await enforceRateLimit({ key: rateLimitKey(req, "resume.ai-fix"), limit: 12, windowMs: 600_000 });
    if (rl) return rl;

    const parsed = aiFixBodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail("Invalid request", 400, "INVALID");
    if (!hasGroqKey()) return fail("AI is not available right now", 503, "AI_UNAVAILABLE");

    const result = await aiFixResume(parsed.data);
    if (!result.ok) {
      const err = result as Extract<AiFixResult, { ok: false }>;
      return fail(err.message, err.status, err.code);
    }
    return ok("AI fix", result.data);
  } catch (error) {
    return handleApiError(error, "Failed to fix with AI");
  }
}
