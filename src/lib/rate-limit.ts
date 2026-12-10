import { eq, lt } from "drizzle-orm";
import { getDb } from "./db";
import { rateLimits } from "./db/schema";

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
};

/**
 * Durable SQLite-backed fixed-window rate limiter.
 */
export function consumeRateLimit(input: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): RateLimitResult {
  const now = input.nowMs ?? Date.now();
  const db = getDb();

  return db.transaction((tx) => {
    // Opportunistically clean expired windows older than 2 windows
    tx.delete(rateLimits)
      .where(lt(rateLimits.resetAt, now - input.windowMs))
      .run();

    const existing = tx
      .select()
      .from(rateLimits)
      .where(eq(rateLimits.key, input.key))
      .get();

    if (!existing || existing.resetAt <= now) {
      const resetAt = now + input.windowMs;
      tx.insert(rateLimits)
        .values({ key: input.key, count: 1, resetAt })
        .onConflictDoUpdate({
          target: rateLimits.key,
          set: { count: 1, resetAt },
        })
        .run();
      return {
        allowed: true,
        remaining: Math.max(0, input.limit - 1),
        retryAfterSec: Math.ceil(input.windowMs / 1000),
      };
    }

    if (existing.count >= input.limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    const nextCount = existing.count + 1;
    tx.update(rateLimits)
      .set({ count: nextCount })
      .where(eq(rateLimits.key, input.key))
      .run();

    return {
      allowed: true,
      remaining: Math.max(0, input.limit - nextCount),
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  });
}
