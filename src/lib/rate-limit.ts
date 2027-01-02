interface Bucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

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

export async function checkRedisHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  mode: "upstash" | "memory_fallback";
  latencyMs: number | null;
  error?: string;
}> {
  const creds = getUpstashCredentials();
  if (!creds) {
    return {
      configured: false,
      connected: false,
      mode: "memory_fallback",
      latencyMs: null,
    };
  }

  const startedAt = Date.now();
  try {
    const res = await fetch(`${creds.url}/ping`, {
      headers: { Authorization: `Bearer ${creds.token}` },
      cache: "no-store",
    });
    if (!res.ok) {
      return {
        configured: true,
        connected: false,
        mode: "memory_fallback",
        latencyMs: Date.now() - startedAt,
        error: `http_${res.status}`,
      };
    }
    return {
      configured: true,
      connected: true,
      mode: "upstash",
      latencyMs: Date.now() - startedAt,
    };
  } catch {
    return {
      configured: true,
      connected: false,
      mode: "memory_fallback",
      latencyMs: Date.now() - startedAt,
      error: "request_failed",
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
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;

  try {
    const res = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, String(windowSeconds), "NX"],
        ["TTL", key],
      ]),
      cache: "no-store",
    });

    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ result?: number }>;
    const count = Number(data[0]?.result ?? 1);
    const ttl = Math.max(1, Number(data[2]?.result ?? windowSeconds));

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
