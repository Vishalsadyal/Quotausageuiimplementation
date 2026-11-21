import { NextRequest } from "next/server";
import { errorText, LEASE_MS, retryAfter } from "src/lib/campaign-worker";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { requireTeamAccess, TeamInputError } from "src/lib/team";
import { campaignAction, campaignActivity, campaignPreflight, refreshCampaign, type CampaignPlatform } from "src/lib/campaigns";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ id: string }> };

async function view(teamId: string, id: string) {
  const c = await prisma.campaign.findFirst({ where: { id, teamId }, include: { tasks: { orderBy: { createdAt: "asc" } } } });
  if (!c) return null;
  const campaign = await refreshCampaign(c);
  const candidates = await prisma.teamCandidate.findMany({
    where: { id: { in: [...new Set(campaign.tasks.map((t) => t.candidateId))] } },
    select: { id: true, user: { select: { name: true, email: true } } },
  });
  const nameOf = new Map(candidates.map((x) => [x.id, x.user.name || x.user.email]));
  const userName = new Map(campaign.tasks.map((t) => [t.userId, nameOf.get(t.candidateId) || "Candidate"]));
  const activity = await campaignActivity(campaign);
  return {
    campaign: {
      id: campaign.id,
      name: campaign.name,
      status: campaign.status,
      runMode: campaign.runMode,
      maxConcurrent: campaign.maxConcurrent,
      createdAt: campaign.createdAt,
      startedAt: campaign.startedAt,
      pausedAt: campaign.pausedAt,
      completedAt: campaign.completedAt,
    },
    tasks: campaign.tasks.map((t) => ({
      id: t.id,
      candidateId: t.candidateId,
      name: nameOf.get(t.candidateId) || "Candidate",
      platform: t.platform,
      target: t.target,
      submitted: t.submitted,
      skipped: t.skipped,
      failed: t.failed,
      status: t.status,
      startedAt: t.startedAt,
      completedAt: t.completedAt,
      lastError: errorText(t.lastError),
      // Automatic mode: a worker has it now (fresh heartbeat), or it waits to be retried until retryAt.
      worker: Boolean(t.workerId && t.lastHeartbeatAt && Date.now() - t.lastHeartbeatAt.getTime() < LEASE_MS),
      heartbeatAt: t.lastHeartbeatAt,
      retryAt: retryAfter(t.lastError) > Date.now() ? new Date(retryAfter(t.lastError)).toISOString() : null,
    })),
    activity: activity.map((a) => ({ ...a, name: userName.get(a.userId) || "Candidate" })),
  };
}

/** GET /api/team/campaigns/:id : campaign, tasks with confirmed counts, live activity (polled by the dashboard). */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const result = await requireTeamAccess({ roles: ["owner", "manager"] });
    if ("error" in result) return result.error;
    const data = await view(result.team.id, (await params).id);
    if (!data) return fail("Campaign not found", 404, "NOT_FOUND");
    // Draft / ready: also the checklist, so the page shows what still blocks the launch.
    let preflight = null;
    if (data.campaign.status === "draft" || data.campaign.status === "ready") {
      const items = new Map<string, CampaignPlatform[]>();
      for (const t of data.tasks) items.set(t.candidateId, [...(items.get(t.candidateId) || []), t.platform as CampaignPlatform]);
      preflight = await campaignPreflight(result.team, [...items.entries()].map(([candidateId, platforms]) => ({ candidateId, platforms })), data.campaign.id);
    }
    return ok("Campaign", { ...data, preflight });
  } catch (error) {
    return handleApiError(error, "Failed to load the campaign");
  }
}

const actionSchema = z.object({
  action: z.enum(["launch", "pause", "resume", "stop", "cancel", "restart", "start_task", "stop_task", "restart_task"]),
  taskId: z.string().optional(),
  confirm: z.boolean().optional(),
});

/** POST /api/team/campaigns/:id { action, taskId?, confirm } : launch (needs confirm), pause, resume, stop, per-task controls. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const result = await requireTeamAccess({ roles: ["owner", "manager"] });
    if ("error" in result) return result.error;
    const { id } = await params;
    const input = actionSchema.parse(await req.json());
    if (input.action === "launch" && !input.confirm) return fail("Confirm the launch first", 400, "CONFIRM_REQUIRED");
    await campaignAction(result.team, result.auth.user.id, id, input.action, input.taskId);
    const data = await view(result.team.id, id);
    return ok("Done", data);
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to update the campaign");
  }
}
