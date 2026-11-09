import { NextRequest } from "next/server";
import { fail, handleApiError, ok } from "src/lib/api";
import { sendTeamRenewalReminders } from "src/lib/team-renewal";

export const dynamic = "force-dynamic";

/**
 * GET /api/cron/team-renewal-reminders : daily (vercel.json crons, 09:00 IST). Emails agency owners whose team
 * plan ends in 5 days or 1 day. Vercel sends "Authorization: Bearer <CRON_SECRET>"; set CRON_SECRET in Vercel.
 */
export async function GET(req: NextRequest) {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return fail("Unauthorized", 401, "UNAUTHORIZED");
    const result = await sendTeamRenewalReminders();
    return ok("Reminders sent", result);
  } catch (error) {
    return handleApiError(error, "Failed to send renewal reminders");
  }
}
