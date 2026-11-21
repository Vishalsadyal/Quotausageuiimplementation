import { Redis } from "@upstash/redis";

const globalForRedis = globalThis as unknown as {
  cpRedisClient?: Redis | null;
  cpCacheStats?: { hits: number; misses: number; writes: number; errors: number };
};

if (!globalForRedis.cpCacheStats) {
  globalForRedis.cpCacheStats = { hits: 0, misses: 0, writes: 0, errors: 0 };
}

export function getRedisClient(): Redis | null {
  if (globalForRedis.cpRedisClient !== undefined) {
    return globalForRedis.cpRedisClient;
  }
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    globalForRedis.cpRedisClient = null;
    return null;
  }
  try {
    globalForRedis.cpRedisClient = new Redis({ url, token });
  } catch {
    globalForRedis.cpRedisClient = null;
  }
  return globalForRedis.cpRedisClient;
}

const CACHE_PREFIX = "cp:cache:";

export function getCacheStats() {
  const stats = globalForRedis.cpCacheStats || { hits: 0, misses: 0, writes: 0, errors: 0 };
  const total = stats.hits + stats.misses;
  const hitRatio = total > 0 ? Number((stats.hits / total).toFixed(4)) : 0;
  return { ...stats, totalRequests: total, hitRatio };
}

export async function cacheHealth() {
  const redis = getRedisClient();
  if (!redis) {
    return { provider: "none", healthy: false, message: "Upstash Redis env missing", stats: getCacheStats() };
  }
  try {
    const pingRes = await redis.ping();
    return {
      provider: "upstash",
      healthy: pingRes === "PONG" || Boolean(pingRes),
      stats: getCacheStats(),
    };
  } catch (err) {
    return {
      provider: "upstash",
      healthy: false,
      message: err instanceof Error ? err.message : "Redis ping failed",
      stats: getCacheStats(),
    };
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const redis = getRedisClient();
  if (!redis) return null;
  try {
    const raw = await redis.get<T | string>(`${CACHE_PREFIX}${key}`);
    if (raw === null || raw === undefined) {
      if (globalForRedis.cpCacheStats) globalForRedis.cpCacheStats.misses += 1;
      return null;
    }
    if (globalForRedis.cpCacheStats) globalForRedis.cpCacheStats.hits += 1;
    if (typeof raw === "string") {
      try {
        return JSON.parse(raw) as T;
      } catch {
        return raw as unknown as T;
      }
    }
    return raw as T;
  } catch {
    if (globalForRedis.cpCacheStats) globalForRedis.cpCacheStats.errors += 1;
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const redis = getRedisClient();
  if (!redis) return;
  try {
    const payload = typeof value === "string" ? value : JSON.stringify(value);
    await redis.set(`${CACHE_PREFIX}${key}`, payload, { ex: ttlSeconds });
    if (globalForRedis.cpCacheStats) globalForRedis.cpCacheStats.writes += 1;
  } catch {
    if (globalForRedis.cpCacheStats) globalForRedis.cpCacheStats.errors += 1;
    // cache write failures are non-critical
  }
}

export async function cacheDel(key: string): Promise<void> {
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.del(`${CACHE_PREFIX}${key}`);
  } catch {
    // ignore
  }
}

export async function cacheGetOrSet<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>,
): Promise<T> {
  const cached = await cacheGet<T>(key);
  if (cached !== null) return cached;
  const value = await fetcher();
  if (value !== null && value !== undefined) {
    await cacheSet(key, value, ttlSeconds);
  }
  return value;
}
