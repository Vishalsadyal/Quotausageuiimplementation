import { ok, handleApiError } from "src/lib/api";
import { cacheGetOrSet } from "src/lib/cache";
import { withCacheControl } from "src/lib/http-cache";
import { prisma } from "src/lib/prisma";

export const dynamic = "force-dynamic";

export type PublicReview = { id: string; name: string; rating: number; text: string; tags: string[]; date: string };

/**
 * GET /api/public/reviews: 4-5 star reviews whose writers ticked "You can show my review (with my first name)
 * on the AutoApply CV website" in the Rate us popup. Only the first name is shown, as that checkbox promises.
 */
export async function GET() {
  try {
    const reviews = await cacheGetOrSet<PublicReview[]>("public:reviews", 60 * 60, async () => {
      const rows = await prisma.feedback.findMany({
        where: { allowPublic: true, rating: { gte: 4 }, comment: { not: "" } },
        orderBy: { createdAt: "desc" },
        take: 60,
        select: { id: true, rating: true, comment: true, tags: true, createdAt: true, user: { select: { name: true } } },
      });
      return rows
        .map((row) => ({
          id: row.id,
          name: (row.user?.name || "").trim().split(/\s+/)[0] || "AutoApply CV user",
          rating: row.rating,
          text: row.comment.trim().replace(/\s+/g, " "),
          tags: row.tags.slice(0, 2),
          date: row.createdAt.toISOString(),
        }))
        .filter((review) => review.text.length >= 12)
        .slice(0, 30);
    });
    const res = ok("Reviews", { reviews });
    return withCacheControl(res, { maxAge: 600, sMaxAge: 3600, staleWhileRevalidate: 86400 });
  } catch (error) {
    return handleApiError(error, "Failed to load reviews");
  }
}
