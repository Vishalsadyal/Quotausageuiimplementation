import { ok, handleApiError } from "src/lib/api";
import { getStoredAllowedDashboardOrigins } from "src/lib/extension-config";
import { cacheGetOrSet } from "src/lib/cache";
import { withCacheControl } from "src/lib/http-cache";

export async function GET() {
  try {
    const allowedDashboardOrigins = await cacheGetOrSet("extension:allowed-origins", 300, async () => {
      return getStoredAllowedDashboardOrigins();
    });
    return withCacheControl(ok("Extension config fetched", { allowedDashboardOrigins }), {
      maxAge: 300,
      sMaxAge: 1800,
      staleWhileRevalidate: 3600,
    });
  } catch (error) {
    return handleApiError(error, "Failed to fetch extension config");
  }
}
