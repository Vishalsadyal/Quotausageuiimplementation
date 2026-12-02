import { NextRequest } from "next/server";
import { requireAuth } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { parseResumeFile } from "src/lib/resume-parser";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { scoreResume } from "src/lib/ats-score";

const MAX_MB = 5;

/**
 * POST /api/user/resume/ats-score  (form: resume file, optional jobDescription)
 * Scores a resume for ATS. Nothing is saved: the file is read in memory, scored and dropped. The user's
 * saved resume and profile are not touched. Rules only (src/lib/ats-score.ts), no AI call.
 */
export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const rl = await enforceRateLimit({
      key: rateLimitKey(req, "resume.ats-score"),
      limit: 15,
      windowMs: 600_000,
    });
    if (rl) return rl;

    const form = await req.formData();
    const file = form.get("resume");
    const jobDescription = String(form.get("jobDescription") || "").slice(0, 8000);
    if (!(file instanceof File)) return fail("Resume file is required", 400, "FILE_REQUIRED");
    if (file.size > MAX_MB * 1024 * 1024) return fail(`Resume must be ${MAX_MB} MB or smaller`, 400, "FILE_TOO_LARGE");

    let parsed;
    try {
      parsed = await parseResumeFile(file.name, Buffer.from(await file.arrayBuffer()));
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Could not read this file", 400, "UNREADABLE_FILE");
    }
    if (parsed.text.trim().length < 50) {
      // A scanned/image PDF: no text at all is itself the biggest ATS problem.
      return fail("ATS software can't read any text in this file (it looks like a scanned image). Upload a text-based PDF or DOCX.", 400, "EMPTY_RESUME");
    }

    return ok("ATS score", { fileName: file.name, ...scoreResume(parsed.text, jobDescription) });
  } catch (error) {
    return handleApiError(error, "Failed to check the resume");
  }
}
