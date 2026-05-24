import Redis from "ioredis";

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

function createRedisClient() {
  if (!process.env.REDIS_URL) {
    console.warn("⚠️  REDIS_URL not set — distributed locking disabled");
    return null;
  }
  const client = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: true,
  });
  client.on("error", (err) => console.error("Redis error:", err));
  return client;
}

export const redis = globalForRedis.redis ?? createRedisClient();

if (process.env.NODE_ENV !== "production") {
  globalForRedis.redis = redis ?? undefined;
}

export async function acquireLock(key: string, ttlMs: number = 5000): Promise<boolean> {
  if (!redis) return true;
  const result = await redis.set(`lock:${key}`, "1", "PX", ttlMs, "NX");
  return result === "OK";
}

export async function releaseLock(key: string): Promise<void> {
  if (!redis) return;
  await redis.del(`lock:${key}`);
}

export async function withLock<T>(
  lockKey: string,
  fn: () => Promise<T>,
  options: { ttlMs?: number; maxRetries?: number; retryDelayMs?: number } = {}
): Promise<T> {
  const { ttlMs = 5000, maxRetries = 10, retryDelayMs = 50 } = options;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const acquired = await acquireLock(lockKey, ttlMs);
    if (acquired) {
      try {
        return await fn();
      } finally {
        await releaseLock(lockKey);
      }
    }
    if (attempt < maxRetries) {
      const delay = retryDelayMs * Math.pow(1.5, attempt) + Math.random() * 20;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw new Error(`Failed to acquire lock for key: ${lockKey}`);
}