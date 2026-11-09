import { NextRequest } from "next/server";
import { fail, handleApiError, ok } from "src/lib/api";
import { readResumeProfile, requireTeamAccess, TeamInputError } from "src/lib/team";

export const dynamic = "force-dynamic";

/**
 * POST /api/team/candidates/parse-resume (multipart: resume)
 * Reads a CV to pre-fill a candidate row (bulk import). Nothing is saved: adding the candidate sends the file again.
 */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const file = (await req.formData()).get("resume");
    if (!(file instanceof File)) return fail("Resume file is required", 400, "FILE_REQUIRED");
    return ok("Resume read", { profile: await readResumeProfile(file) });
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to read resume");
  }
}
