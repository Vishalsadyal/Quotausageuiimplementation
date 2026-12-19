import { requireAdmin } from "src/lib/guards";
import { handleApiError, ok } from "src/lib/api";
import { usageReport } from "src/lib/usage-limits";

export const dynamic = "force-dynamic";

/** GET /api/admin/usage-limits: Neon + Vercel free-plan usage for the admin header bars (?fresh=1 skips the 10 min cache). */
export async function GET(req: Request) {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const fresh = new URL(req.url).searchParams.get("fresh") === "1";
    return ok("Usage limits", await usageReport(fresh));
  } catch (error) {
    return handleApiError(error, "Failed to load usage limits");
  }
}
