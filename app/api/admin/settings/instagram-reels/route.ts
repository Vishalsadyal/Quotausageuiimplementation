import { z } from "zod";
import { requireAdmin } from "src/lib/guards";
import { fail, handleApiError, ok } from "src/lib/api";
import { writeAuditLog } from "src/lib/audit";
import { cacheDel } from "src/lib/cache";
import { getManualReelLinks, MANUAL_REELS_ACTION, MANUAL_REELS_CACHE_KEY, REEL_LINK_RE } from "src/lib/instagram";

/** GET /api/admin/settings/instagram-reels: the reel links pasted for the home page slider. */
export async function GET() {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    return ok("Instagram reels", { links: await getManualReelLinks(), tokenSet: Boolean(process.env.INSTAGRAM_ACCESS_TOKEN) });
  } catch (error) {
    return handleApiError(error, "Failed to load Instagram reels");
  }
}

const schema = z.object({ links: z.array(z.string().trim()).max(30) });

/** PUT /api/admin/settings/instagram-reels { links }: saves the list (order = order on the slider). */
export async function PUT(req: Request) {
  try {
    const authResult = await requireAdmin();
    if ("error" in authResult) return authResult.error;
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail("Send up to 30 links", 400, "VALIDATION_ERROR");
    const cleaned: string[] = [];
    for (const raw of parsed.data.links.filter(Boolean)) {
      // Keep the link without tracking parts (?igsh=..., ?utm_source=...).
      const link = raw.split("?")[0].replace(/\/?$/, "/");
      if (!REEL_LINK_RE.test(link)) return fail(`Not an Instagram reel or post link: ${raw.slice(0, 80)}`, 400, "BAD_LINK");
      if (!cleaned.includes(link)) cleaned.push(link);
    }
    await writeAuditLog({
      actorUserId: authResult.auth.user.id,
      action: MANUAL_REELS_ACTION,
      targetType: "site_config",
      targetId: "instagram_reels",
      metadataJson: { links: cleaned },
    });
    await cacheDel(MANUAL_REELS_CACHE_KEY);
    return ok("Instagram reels saved", { links: cleaned });
  } catch (error) {
    return handleApiError(error, "Failed to save Instagram reels");
  }
}
