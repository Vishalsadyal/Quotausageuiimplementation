import { ok, handleApiError } from "src/lib/api";
import { withCacheControl } from "src/lib/http-cache";
import { getInstagramReels, getManualReelLinks } from "src/lib/instagram";

export const dynamic = "force-dynamic";

/** GET /api/public/instagram-reels: reels auto-detected from @autoapplycv (empty when not set up). */
export async function GET() {
  try {
    // Auto-detected (Instagram API, most liked first) + the links pasted in Admin > Settings > Instagram reels.
    const [reels, pasted] = await Promise.all([getInstagramReels(), getManualReelLinks()]);
    const res = ok("Instagram reels", {
      reels: [
        ...reels.map((r) => ({ url: r.permalink, likes: r.likes, topLiked: r.topLiked })),
        ...pasted.map((url) => ({ url, likes: 0, topLiked: false })),
      ],
    });
    // 5 min at the CDN, so links pasted by the admin show up quickly.
    return withCacheControl(res, { maxAge: 300, sMaxAge: 300, staleWhileRevalidate: 86400 });
  } catch (error) {
    return handleApiError(error, "Failed to load Instagram reels");
  }
}
