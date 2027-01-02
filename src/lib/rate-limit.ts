import { Redis } from "@upstash/redis";

interface Bucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

const globalForRedis = globalThis as unknown as {
  __tahaddiRedis?: Redis;
  __tahaddiRedisConfig?: string;
};

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  source: "upstash" | "memory";
}

function getUpstashCredentials(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

export function isRedisConfigured(): boolean {
  return getUpstashCredentials() !== null;
}

export function getUpstashClient(): Redis | null {
  const creds = getUpstashCredentials();
  if (!creds) return null;

  const cacheKey = `${creds.url}::${creds.token}`;
  if (globalForRedis.__tahaddiRedis && globalForRedis.__tahaddiRedisConfig === cacheKey) {
    return globalForRedis.__tahaddiRedis;
  }

  const client = new Redis({
    url: creds.url,
    token: creds.token,
  });
  globalForRedis.__tahaddiRedis = client;
  globalForRedis.__tahaddiRedisConfig = cacheKey;
  return client;
}

export async function checkRedisHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  mode: "upstash" | "memory_fallback";
  latencyMs: number | null;
  error?: string;
}> {
  const client = getUpstashClient();
  if (!client) {
    return {
      configured: false,
      connected: false,
      mode: "memory_fallback",
      latencyMs: null,
    };
  }

  const startedAt = Date.now();
  try {
    await client.ping();
    return {
      configured: true,
      connected: true,
      mode: "upstash",
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      mode: "upstash",
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : "redis_connection_failed",
    };
  }
}

function pruneBuckets(now: number) {
  if (memoryBuckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of memoryBuckets) {
    if (bucket.resetAt <= now) {
      memoryBuckets.delete(key);
    }
  }
  if (memoryBuckets.size >= MAX_BUCKETS) {
    const firstKey = memoryBuckets.keys().next().value;
    if (firstKey) memoryBuckets.delete(firstKey);
  }
}

async function checkUpstash(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult | null> {
  const client = getUpstashClient();
  if (!client) return null;

  try {
    const pipeline = client.pipeline();
    pipeline.incr(key);
    pipeline.expire(key, windowSeconds, "NX");
    pipeline.ttl(key);

    const results = await pipeline.exec<[number, 0 | 1, number]>();
    const count = Number(results[0] ?? 1);
    const rawTtl = Number(results[2] ?? windowSeconds);
    const ttl = rawTtl > 0 ? rawTtl : windowSeconds;

    if (rawTtl === -1) {
      await client.expire(key, windowSeconds).catch(() => {});
    }

    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetAt: Date.now() + ttl * 1000,
      source: "upstash",
    };
  } catch {
    return null;
  }
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const upstashResult = await checkUpstash(`rl:${key}`, limit, windowSeconds);
  if (upstashResult) return upstashResult;

  const now = Date.now();
  pruneBuckets(now);

  const windowMs = windowSeconds * 1000;
  const existing = memoryBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    memoryBuckets.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      resetAt,
      source: "memory",
    };
  }

  existing.count += 1;
  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
    source: "memory",
  };
}

export function rateLimitHeaders(result: RateLimitResult, limit: number): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };
}
