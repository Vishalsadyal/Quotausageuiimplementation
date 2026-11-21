import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, handleApiError, ok } from "src/lib/api";
import { requireTeamAccess } from "src/lib/team";
import { claimTask, heartbeat, releaseTask } from "src/lib/campaign-worker";

export const dynamic = "force-dynamic";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("claim"), workerId: z.string().min(8).max(80) }),
  z.object({ action: z.literal("heartbeat"), workerId: z.string().min(8).max(80), taskId: z.string().min(1).max(40) }),
  z.object({
    action: z.literal("release"),
    workerId: z.string().min(8).max(80),
    taskId: z.string().min(1).max(40),
    reason: z.enum(["done", "otp", "ran_out", "no_hires", "stuck", "window_closed", "error", "stopped"]),
    message: z.string().max(300).default(""),
  }),
]);

/**
 * POST /api/extension/campaign-worker { action: claim | heartbeat | release, ... }
 * Campaign automatic mode: the extension in the agency's normal window (its dashboard login) takes tasks, keeps
 * them alive and gives them back. See src/lib/campaign-worker.ts.
 */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamAccess();
    if ("error" in result) return result.error;
    const input = schema.parse(await req.json());
    const access = { team: result.team, role: result.role, memberId: result.memberId, userId: result.auth.user.id };
    if (input.action === "claim") return ok("Claim", await claimTask(access, input.workerId, req.nextUrl.origin));
    if (input.action === "heartbeat") return ok("Heartbeat", await heartbeat(access, input.taskId, input.workerId));
    return ok("Released", await releaseTask(access, input.taskId, input.workerId, input.reason, input.message));
  } catch (error) {
    if (error instanceof z.ZodError) return fail("Bad request", 400, "BAD_REQUEST");
    return handleApiError(error, "Campaign worker request failed");
  }
}
