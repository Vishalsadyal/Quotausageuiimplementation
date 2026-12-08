import { requireAuth } from "src/lib/guards";
import { handleApiError, ok } from "src/lib/api";
import { upsellFor } from "src/lib/upsell";

/** GET /api/user/upsell: the dashboard's upgrade card (Pro -> Pro Connect, Pro Connect -> Coach), with the user's own numbers. */
export async function GET() {
  try {
    const authResult = await requireAuth();
    if ("error" in authResult) return authResult.error;
    if (authResult.auth.user.role === "admin") return ok("No card", { card: null });
    return ok("Upgrade card", { card: await upsellFor(authResult.auth.user.id) });
  } catch (error) {
    return handleApiError(error, "Failed to load the upgrade card");
  }
}
