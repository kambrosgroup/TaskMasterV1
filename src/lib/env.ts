import { z } from "zod";

/**
 * Centralized, type-safe environment variable validation.
 *
 * This module validates all environment variables at startup so that
 * misconfiguration is caught early rather than at runtime. It is designed
 * to be safe to import in both Node and Edge runtimes (it only reads
 * `process.env` and performs synchronous validation).
 *
 * For SOC 2 Type II compliance, all secrets must be injected via environment
 * variables and never committed to source control.
 */

const nodeEnv = z
  .enum(["development", "test", "production"])
  .default("development")
  .parse(process.env.NODE_ENV);

const isTest = nodeEnv === "test";
const isProduction = nodeEnv === "production";

// Base schema with required production secrets.
const baseEnvSchema = z.object({
  // Application
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),

  // Database
  DATABASE_URL: z.string().startsWith("postgresql://"),

  // Redis (BullMQ, rate limiting, sessions)
  REDIS_URL: z.string().url().default("redis://localhost:6379"),

  // Authentication (Auth.js v5)
  // Auth.js v5 accepts both NEXTAUTH_* and AUTH_* prefixes.
  NEXTAUTH_SECRET: z.string().min(32).optional(),
  AUTH_SECRET: z.string().min(32).optional(),
  NEXTAUTH_URL: z.string().url().optional(),
  AUTH_URL: z.string().url().optional(),

  // AI
  OPENAI_API_KEY: z.string().startsWith("sk-"),
  OPENAI_ORG_ID: z.string().optional(),

  // Payments
  STRIPE_SECRET_KEY: z.string().startsWith("sk_"),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith("whsec_").optional(),
  STRIPE_PUBLISHABLE_KEY: z.string().startsWith("pk_").optional(),

  // Email
  RESEND_API_KEY: z.string().startsWith("re_"),
  // Resend supports both "email@example.com" and "Name <email@example.com>" formats.
  EMAIL_FROM: z
    .string()
    .refine(
      (value) =>
        /^[^<>\s]+@[^<>\s]+$/.test(value) || /^[^<>]+<[^<>\s]+@[^<>\s]+>$/.test(value),
      { message: "Must be a valid email or 'Name <email>' format" }
    )
    .default("Task Master <noreply@taskmaster.app>"),

  // Security
  ENABLE_RATE_LIMIT: z.coerce.boolean().default(true),
  RATE_LIMIT_REQUESTS_PER_MINUTE: z.coerce.number().int().positive().default(60),
  AUDIT_LOG_RETENTION_DAYS: z.coerce.number().int().positive().default(365),
  SESSION_MAX_AGE_SECONDS: z.coerce.number().int().positive().default(86400),

  // Observability
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

// In test/development some values can be relaxed, but we still validate types.
const envSchema = baseEnvSchema.refine(
  (data) => {
    if (isProduction && !data.STRIPE_WEBHOOK_SECRET) {
      return false;
    }
    return true;
  },
  {
    message: "STRIPE_WEBHOOK_SECRET is required in production",
    path: ["STRIPE_WEBHOOK_SECRET"],
  }
);

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const formatted = parsed.error.issues
    .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid environment variables:\n${formatted}`);
}

// Resolve Auth.js secret and URL aliases.
const authSecret = parsed.data.NEXTAUTH_SECRET || parsed.data.AUTH_SECRET;
const authUrl = parsed.data.NEXTAUTH_URL || parsed.data.AUTH_URL || "http://localhost:3000";

if (!authSecret) {
  throw new Error("Invalid environment variables:\n  - NEXTAUTH_SECRET or AUTH_SECRET is required");
}

export const env = {
  ...parsed.data,
  NEXTAUTH_SECRET: authSecret,
  NEXTAUTH_URL: authUrl,
};

// Convenience flags
export const IS_PRODUCTION = isProduction;
export const IS_TEST = isTest;
export const IS_DEVELOPMENT = nodeEnv === "development";

// Derived values
export const APP_URL = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
export const API_URL = `${APP_URL}/api`;

// Helper to mask secrets for logging
export function maskSecret(value: string | undefined, visibleChars = 4): string {
  if (!value) return "<empty>";
  if (value.length <= visibleChars * 2) return "***";
  return `${value.slice(0, visibleChars)}...${value.slice(-visibleChars)}`;
}

// Safe public env summary for health checks (no secrets)
export function getPublicEnvSummary(): Record<string, string | boolean | number> {
  return {
    NODE_ENV: env.NODE_ENV,
    APP_URL,
    LOG_LEVEL: env.LOG_LEVEL,
    ENABLE_RATE_LIMIT: env.ENABLE_RATE_LIMIT,
    RATE_LIMIT_REQUESTS_PER_MINUTE: env.RATE_LIMIT_REQUESTS_PER_MINUTE,
    AUDIT_LOG_RETENTION_DAYS: env.AUDIT_LOG_RETENTION_DAYS,
    SESSION_MAX_AGE_SECONDS: env.SESSION_MAX_AGE_SECONDS,
  };
}
