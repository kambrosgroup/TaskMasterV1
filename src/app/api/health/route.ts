import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { redisConnection } from "@/lib/queue";
import { env, getPublicEnvSummary } from "@/lib/env";
import { applySecurityHeaders } from "@/lib/security";
import { Redis } from "ioredis";

/**
 * Public health check endpoint.
 *
 * Returns 200 only when critical dependencies (database, Redis) are reachable.
 * Used by Vercel monitoring, load balancers, and SOC 2 availability checks.
 */

export const dynamic = "force-dynamic";

interface HealthCheck {
  status: "healthy" | "degraded" | "unhealthy";
  timestamp: string;
  version: string;
  environment: string;
  checks: {
    database: { status: "ok" | "error"; latencyMs: number; message?: string };
    redis: { status: "ok" | "error"; latencyMs: number; message?: string };
  };
  config: Record<string, string | boolean | number>;
}

async function checkDatabase(): Promise<HealthCheck["checks"]["database"]> {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { status: "ok", latencyMs: Date.now() - start };
  } catch (error) {
    return {
      status: "error",
      latencyMs: Date.now() - start,
      message: error instanceof Error ? error.message : "Database check failed",
    };
  }
}

async function checkRedis(): Promise<HealthCheck["checks"]["redis"]> {
  const start = Date.now();
  let redis: Redis | null = null;
  try {
    redis = new Redis(redisConnection.url, { lazyConnect: true });
    await redis.ping();
    return { status: "ok", latencyMs: Date.now() - start };
  } catch (error) {
    return {
      status: "error",
      latencyMs: Date.now() - start,
      message: error instanceof Error ? error.message : "Redis check failed",
    };
  } finally {
    await redis?.quit();
  }
}

export async function GET() {
  const [database, redis] = await Promise.all([checkDatabase(), checkRedis()]);

  const isHealthy = database.status === "ok" && redis.status === "ok";
  const isDegraded = (database.status === "ok" || redis.status === "ok") && !isHealthy;

  const status: HealthCheck["status"] = isHealthy ? "healthy" : isDegraded ? "degraded" : "unhealthy";
  const statusCode = isHealthy ? 200 : isDegraded ? 503 : 503;

  const payload: HealthCheck = {
    status,
    timestamp: new Date().toISOString(),
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
    environment: env.NODE_ENV,
    checks: { database, redis },
    config: getPublicEnvSummary(),
  };

  const response = NextResponse.json(payload, { status: statusCode });
  return applySecurityHeaders(response);
}
