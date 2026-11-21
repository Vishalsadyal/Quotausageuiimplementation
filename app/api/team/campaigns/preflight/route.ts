import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, ok } from "src/lib/api";
import { requireTeamAccess } from "src/lib/team";
import { CAMPAIGN_PLATFORMS, CHECK_LABEL, campaignPreflight } from "src/lib/campaigns";

export const dynamic = "force-dynamic";

const schema = z.object({ items: z.array(z.object({ candidateId: z.string().min(1), platforms: z.array(z.enum(CAMPAIGN_PLATFORMS)).min(1) })).min(1).max(500) });

/** POST /api/team/campaigns/preflight : the mandatory checklist for each candidate x platform (from real records). */
export async function POST(req: NextRequest) {
  try {
    const result = await requireTeamAccess({ roles: ["owner", "manager"] });
    if ("error" in result) return result.error;
    const { items } = schema.parse(await req.json());
    const checks = await campaignPreflight(result.team, items);
    return ok("Preflight", { checks, labels: CHECK_LABEL });
  } catch (error) {
    return handleApiError(error, "Failed to check the candidates");
  }
}
