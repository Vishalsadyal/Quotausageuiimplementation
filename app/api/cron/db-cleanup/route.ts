import { NextRequest } from "next/server";
import { fail, handleApiError, ok } from "src/lib/api";
import { runDbCleanup } from "src/lib/db-cleanup";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * GET /api/cron/db-cleanup : daily (vercel.json crons). Deletes old, not-needed rows (see src/lib/db-cleanup.ts)
 * so the database stays under the free 512 MB. Vercel sends "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(req: NextRequest) {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return fail("Unauthorized", 401, "UNAUTHORIZED");
    const result = await runDbCleanup();
    console.log("[db-cleanup]", JSON.stringify(result));
    return ok("Cleanup done", result);
  } catch (error) {
    return handleApiError(error, "Cleanup failed");
  }
}
