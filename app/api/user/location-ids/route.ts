import { NextRequest } from "next/server";
import { requireAuth } from "src/lib/guards";
import { ok, handleApiError } from "src/lib/api";
import { enforceRateLimit, rateLimitKey } from "src/lib/rate-limit";
import { lookupLinkedInGeoIds } from "src/lib/linkedin-geo";

export const dynamic = "force-dynamic";

/**
 * GET /api/user/location-ids?names=United kingdom|Mohali
 * LinkedIn location IDs for the user's preferred places, used by the settings sync to the extension
 * (src/lib/sync-profile.ts). Nothing is saved. Unknown places are simply missing from `ids`.
 */
export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;

    const limited = await enforceRateLimit({
      key: rateLimitKey(req, "user.location_ids", authResult.auth.user.id),
      limit: 30,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const names = String(req.nextUrl.searchParams.get("names") || "")
      .split("|")
      .map((n) => n.trim())
      .filter(Boolean);
    const ids = names.length ? await lookupLinkedInGeoIds(names) : {};
    return ok("Location IDs", { ids });
  } catch (error) {
    return handleApiError(error, "Failed to look up locations");
  }
}
