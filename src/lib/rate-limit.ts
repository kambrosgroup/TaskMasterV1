import { Redis } from "ioredis";
import { env } from "./env";

/**
 * Distributed sliding-window rate limiter backed by Redis.
 *
 * Used to protect API routes from abuse and satisfy SOC 2 Type II
 * availability/integrity controls. The limiter is lazy: it only connects
 * to Redis when a rate-limit check is actually performed.
 */

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

class RateLimiter {
  private redis: Redis | null = null;

  private getRedis(): Redis {
    if (!this.redis) {
      this.redis = new Redis(env.REDIS_URL, {
        lazyConnect: true,
        maxRetriesPerRequest: 3,
        enableOfflineQueue: false,
      });
    }
    return this.redis;
  }

  async check(
    key: string,
    windowSeconds: number = 60,
    maxRequests: number = env.RATE_LIMIT_REQUESTS_PER_MINUTE
  ): Promise<RateLimitResult> {
    if (!env.ENABLE_RATE_LIMIT) {
      return { success: true, limit: maxRequests, remaining: maxRequests, reset: Date.now() + windowSeconds * 1000 };
    }

    const redis = this.getRedis();
    const now = Date.now();
    const windowStart = now - windowSeconds * 1000;
    const reset = now + windowSeconds * 1000;

    const multi = redis.multi();
    multi.zremrangebyscore(key, 0, windowStart);
    multi.zadd(key, now, `${now}-${Math.random().toString(36).slice(2)}`);
    multi.zcard(key);
    multi.pexpire(key, windowSeconds * 1000);

    const results = await multi.exec();
    if (!results) {
      // Redis unavailable: fail open to avoid blocking legitimate traffic.
      return { success: true, limit: maxRequests, remaining: maxRequests, reset };
    }

    // results is an array of [error, value] tuples; zcard is the 3rd command (index 2).
    const count = (results[2]?.[1] as number) ?? 0;
    const remaining = Math.max(0, maxRequests - count);
    const success = count <= maxRequests;

    return { success, limit: maxRequests, remaining, reset };
  }

  async reset(key: string): Promise<void> {
    const redis = this.getRedis();
    await redis.del(key);
  }
}

export const rateLimiter = new RateLimiter();

// Convenience helpers for common rate-limit keys.
export function ipKey(ip: string, route: string): string {
  return `ratelimit:ip:${ip}:${route}`;
}

export function userKey(userId: string, route: string): string {
  return `ratelimit:user:${userId}:${route}`;
}
