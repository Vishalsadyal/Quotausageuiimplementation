import { ok, handleApiError } from "src/lib/api";
import { activeAnnouncement, getAnnouncementConfig } from "src/lib/site-announcement";
import { withCacheControl } from "src/lib/http-cache";

export const dynamic = "force-dynamic";

/** GET /api/public/announcement: the site promo bar to show now, or null. */
export async function GET() {
  try {
    const current = activeAnnouncement(await getAnnouncementConfig());
    const res = ok("Announcement", {
      announcement: current
        ? { text: current.text, code: current.code, ctaLabel: current.ctaLabel, ctaHref: current.ctaHref, endsAt: current.endsAt }
        : null,
    });
    return withCacheControl(res, { maxAge: 60, sMaxAge: 120, staleWhileRevalidate: 300 });
  } catch (error) {
    return handleApiError(error, "Failed to load announcement");
  }
}
