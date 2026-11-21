import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "src/lib/prisma";
import { fail, handleApiError, ok } from "src/lib/api";
import { requireTeamAccess, TeamInputError } from "src/lib/team";
import { CAMPAIGN_PLATFORMS, createCampaign, MAX_TARGET, refreshCampaign } from "src/lib/campaigns";

export const dynamic = "force-dynamic";

/** GET /api/team/campaigns : the team's campaigns with totals (owner / manager). */
export async function GET() {
  try {
    const result = await requireTeamAccess({ roles: ["owner", "manager"] });
    if ("error" in result) return result.error;
    const campaigns = await prisma.campaign.findMany({ where: { teamId: result.team.id }, include: { tasks: true }, orderBy: { createdAt: "desc" }, take: 100 });
    // Live ones are recounted so the list shows current numbers.
    await Promise.all(campaigns.filter((c) => c.status === "running" || c.status === "paused").map((c) => refreshCampaign(c)));
    return ok("Campaigns", {
      campaigns: campaigns.map((c) => ({
        id: c.id,
        name: c.name,
        status: c.status,
        createdAt: c.createdAt,
        startedAt: c.startedAt,
        completedAt: c.completedAt,
        tasks: c.tasks.length,
        candidates: new Set(c.tasks.map((t) => t.candidateId)).size,
        platforms: [...new Set(c.tasks.map((t) => t.platform))],
        target: c.tasks.reduce((n, t) => n + t.target, 0),
        submitted: c.tasks.reduce((n, t) => n + Math.min(t.submitted, t.target), 0),
        skipped: c.tasks.reduce((n, t) => n + t.skipped, 0),
        failed: c.tasks.reduce((n, t) => n + t.failed, 0),
      })),
    });
  } catch (error) {
    return handleApiError(error, "Failed to load campaigns");
  }
}

const createSchema = z.object({
  name: z.string().trim().max(80).default(""),
  maxConcurrent: z.number().int().min(1).max(20).default(3),
  runMode: z.enum(["manual", "auto"]).default("manual"),
  tasks: z
    .array(z.object({ candidateId: z.string().min(1), platform: z.enum(CAMPAIGN_PLATFORMS), target: z.number().int().min(1).max(MAX_TARGET) }))
    .min(1)
    .max(1000),
});

/** POST /api/team/campaigns : create (draft, or ready when every check passes). Launch is a separate, explicit step. */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamAccess({ roles: ["owner", "manager"] });
    if ("error" in result) return result.error;
    const input = createSchema.parse(await req.json());
    const r = await createCampaign(result.team, result.auth.user.id, input);
    return ok("Campaign created", r, 201);
  } catch (error) {
    if (error instanceof TeamInputError) return fail(error.message, error.status, error.code);
    return handleApiError(error, "Failed to create the campaign");
  }
}
