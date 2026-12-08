import { requireAuth } from "src/lib/guards";
import { handleApiError, ok } from "src/lib/api";
import { aboutMe } from "src/lib/hr-message-data";
import { getResumeLink } from "src/lib/resume-link";
import { resumeUrl } from "src/lib/resume-version";

/**
 * GET /api/user/outreach-details
 * What {my_details} and {resume_link} become in the LinkedIn WhatsApp / email messages (src/lib/hr-message.ts):
 * the user's current details lines from their saved answers, and their resume link ("" when it is off or not made).
 * The extension reads it before sending and keeps it for a few hours.
 */
export async function GET() {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    const userId = authResult.auth.user.id;
    const [about, link] = await Promise.all([aboutMe(userId), getResumeLink(userId)]);
    return ok("Outreach details", {
      details: about.details,
      resumeLink: link?.enabled ? resumeUrl(link.url, null) : "",
    });
  } catch (error) {
    return handleApiError(error, "Failed to load your details");
  }
}
