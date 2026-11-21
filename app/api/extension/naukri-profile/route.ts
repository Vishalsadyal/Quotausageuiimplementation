import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, handleApiError, ok } from "src/lib/api";
import { requireAuth } from "src/lib/guards";
import { writeAuditLog } from "src/lib/audit";
import { getNaukriDraft } from "src/lib/naukri-profile";

export const dynamic = "force-dynamic";

/**
 * GET  /api/extension/naukri-profile : the signed-in account's Naukri profile draft, for the extension's
 *      "Optimize profile" on naukri.com/mnjuser/profile (src/naukri/content_naukri_profile.js).
 * POST /api/extension/naukri-profile { fields } : the extension filled these fields and the person saved them on Naukri.
 */
export async function GET() {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const draft = await getNaukriDraft(authResult.auth.user.id);
    if (!draft) return fail("No optimized profile yet. Write it on the dashboard first (Team > Candidate > Naukri profile).", 404, "NO_DRAFT");
    return ok("Naukri profile", { profile: draft.profile, savedAt: draft.savedAt });
  } catch (error) {
    return handleApiError(error, "Failed to load the Naukri profile");
  }
}

const doneSchema = z.object({ fields: z.array(z.enum(["headline", "summary", "keySkills", "desiredRole", "preferredLocations", "noticePeriod"])).max(10) });

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const { fields } = doneSchema.parse(await req.json());
    if (!fields.length) return fail("Nothing was filled", 400, "NOTHING");
    await writeAuditLog({
      actorUserId: authResult.auth.user.id,
      action: "naukri.profile_optimized",
      targetType: "user",
      targetId: authResult.auth.user.id,
      metadataJson: { fields },
    });
    return ok("Recorded", {});
  } catch (error) {
    return handleApiError(error, "Failed to record");
  }
}
