import { cacheGetOrSet, getRedisClient } from "src/lib/cache";
import { prisma } from "src/lib/prisma";

/**
 * Auto-detects the reels posted on @autoapplycv through the Instagram API (Instagram Login).
 *
 * Setup: set INSTAGRAM_ACCESS_TOKEN to a long-lived token of the @autoapplycv professional account.
 * Long-lived tokens expire after 60 days, so the newest token is kept in Redis and refreshed weekly;
 * the env token is only the starting point.
 */

const GRAPH = "https://graph.instagram.com";
const TOKEN_KEY = "cp:ig:token";
const REFRESHED_AT_KEY = "cp:ig:token-refreshed-at";
const TOKEN_TTL_SECONDS = 60 * 24 * 60 * 60;
const REFRESH_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
const REELS_CACHE_SECONDS = 60 * 60;
const MAX_REELS = 12;
const TOP_LIKED = 3;

export type InstagramReel = { id: string; permalink: string; timestamp?: string; likes: number; topLiked: boolean };

type MediaItem = {
  id: string;
  media_type?: string;
  media_product_type?: string;
  permalink?: string;
  timestamp?: string;
  like_count?: number;
};

async function currentToken(): Promise<string | null> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const stored = await redis.get<string>(TOKEN_KEY);
      if (stored) return stored;
    } catch {
      // Fall back to the env token.
    }
  }
  return process.env.INSTAGRAM_ACCESS_TOKEN?.trim() || null;
}

/** Refreshes the long-lived token about once a week so it never reaches its 60-day expiry. */
async function refreshTokenIfDue(token: string): Promise<string> {
  const redis = getRedisClient();
  if (!redis) return token;
  try {
    const last = Number(await redis.get<number | string>(REFRESHED_AT_KEY)) || 0;
    if (Date.now() - last < REFRESH_EVERY_MS) return token;

    const res = await fetch(
      `${GRAPH}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`,
      { cache: "no-store" },
    );
    // Mark the attempt either way so a failing refresh is not retried on every request.
    await redis.set(REFRESHED_AT_KEY, Date.now(), { ex: TOKEN_TTL_SECONDS });
    if (!res.ok) return token;
    const body = (await res.json()) as { access_token?: string };
    if (!body.access_token) return token;
    await redis.set(TOKEN_KEY, body.access_token, { ex: TOKEN_TTL_SECONDS });
    return body.access_token;
  } catch {
    return token;
  }
}

async function fetchReelsFromInstagram(): Promise<InstagramReel[]> {
  const stored = await currentToken();
  if (!stored) return [];
  const token = await refreshTokenIfDue(stored);

  const fields = "id,media_type,media_product_type,permalink,timestamp,like_count";
  const res = await fetch(
    `${GRAPH}/me/media?fields=${fields}&limit=50&access_token=${encodeURIComponent(token)}`,
    { cache: "no-store" },
  );
  if (!res.ok) {
    console.warn("[instagram] media fetch failed", res.status);
    return [];
  }
  const body = (await res.json()) as { data?: MediaItem[] };
  const reels = (body.data ?? [])
    .filter((m) => m.permalink && (m.media_product_type === "REELS" || m.permalink.includes("/reel/")))
    .map((m) => ({ id: m.id, permalink: m.permalink as string, timestamp: m.timestamp, likes: m.like_count ?? 0 }));

  // The 3 most liked reels go first (only when they have likes), then the rest newest first (API order).
  const top = [...reels]
    .filter((r) => r.likes > 0)
    .sort((a, b) => b.likes - a.likes)
    .slice(0, TOP_LIKED);
  const topIds = new Set(top.map((r) => r.id));
  return [
    ...top.map((r) => ({ ...r, topLiked: true })),
    ...reels.filter((r) => !topIds.has(r.id)).map((r) => ({ ...r, topLiked: false })),
  ].slice(0, MAX_REELS);
}

/** Top 3 most liked reels first, then the rest newest first; cached for an hour so Instagram is called at most ~24 times a day. */
export async function getInstagramReels(): Promise<InstagramReel[]> {
  try {
    return await cacheGetOrSet("instagram:reels:v2", REELS_CACHE_SECONDS, fetchReelsFromInstagram);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------- reels pasted by the admin
// Admin > Settings > Instagram reels: links pasted by hand (no token needed). Latest AuditLog entry wins.
export const MANUAL_REELS_ACTION = "site.instagram_reels";
export const MANUAL_REELS_CACHE_KEY = "site:instagram-reels";
export const REEL_LINK_RE = /^https:\/\/(www\.)?instagram\.com\/(?:[\w.]+\/)?(reels?|p)\/[A-Za-z0-9_-]+\/?(\?.*)?$/i;

export async function getManualReelLinks(): Promise<string[]> {
  try {
    return await cacheGetOrSet(MANUAL_REELS_CACHE_KEY, 300, async () => {
      const row = await prisma.auditLog.findFirst({ where: { action: MANUAL_REELS_ACTION }, orderBy: { createdAt: "desc" }, select: { metadataJson: true } });
      const links = (row?.metadataJson as { links?: unknown } | null)?.links;
      return Array.isArray(links) ? links.filter((l): l is string => typeof l === "string" && REEL_LINK_RE.test(l)) : [];
    });
  } catch {
    return [];
  }
}
