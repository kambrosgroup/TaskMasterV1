import { prisma } from "./prisma";
import type { Prisma } from "@/generated/prisma";
import { env } from "./env";

/**
 * Comprehensive audit logging for SOC 2 Type II compliance.
 *
 * Every state-changing operation should be recorded with:
 * - Who performed the action (userId)
 * - What action was performed (action)
 * - Which entity was affected (entityType, entityId)
 * - Relevant metadata (before/after values, IP, user agent)
 *
 * Audit logs are retained according to AUDIT_LOG_RETENTION_DAYS.
 */

export type AuditAction =
  | "USER_LOGIN"
  | "USER_LOGOUT"
  | "USER_CREATED"
  | "USER_UPDATED"
  | "USER_ROLE_CHANGED"
  | "OUTCOME_CREATED"
  | "OUTCOME_UPDATED"
  | "OUTCOME_DELETED"
  | "SUBSCRIPTION_CREATED"
  | "SUBSCRIPTION_UPDATED"
  | "SUBSCRIPTION_CANCELLED"
  | "TASK_CREATED"
  | "TASK_ASSIGNED"
  | "TASK_ROUTED"
  | "TASK_UPDATED"
  | "TASK_COMPLETED"
  | "TASK_FAILED"
  | "QA_REVIEW_SUBMITTED"
  | "PAYMENT_CREATED"
  | "PAYMENT_RELEASED"
  | "PAYMENT_REFUNDED"
  | "CREDIT_ISSUED"
  | "CREDIT_APPLIED"
  | "ESCALATION_CREATED"
  | "ESCALATION_RESOLVED"
  | "NOTIFICATION_SENT"
  | "PRICING_UPDATED"
  | "AI_PROMPT_IMPROVED"
  | "SYSTEM_ALERT"
  | "CONFIG_CHANGED";

export type AuditEntityType =
  | "USER"
  | "OUTCOME"
  | "SUBSCRIPTION"
  | "TASK"
  | "POD"
  | "PAYMENT"
  | "CREDIT"
  | "ESCALATION"
  | "NOTIFICATION"
  | "PRICE_CONFIG"
  | "AI_PROMPT"
  | "SYSTEM";

export interface AuditLogInput {
  userId?: string;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

// Fields that should never be stored in audit log metadata.
const SENSITIVE_KEYS = [
  "password",
  "passwordHash",
  "token",
  "secret",
  "apiKey",
  "creditCard",
  "cvv",
  "ssn",
];

function redactSensitiveValues(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj;

  if (typeof obj === "string") {
    // Redact long strings that look like secrets/tokens.
    if (/^(sk_|pk_|whsec_|re_|eyJ|Basic\s)/.test(obj)) {
      return "[REDACTED]";
    }
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(redactSensitiveValues);
  }

  if (typeof obj === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      const lowerKey = key.toLowerCase();
      if (SENSITIVE_KEYS.some((sensitive) => lowerKey.includes(sensitive))) {
        result[key] = "[REDACTED]";
      } else {
        result[key] = redactSensitiveValues(value);
      }
    }
    return result;
  }

  return obj;
}

export async function logAudit({
  userId,
  action,
  entityType,
  entityId,
  metadata,
  ipAddress,
  userAgent,
}: AuditLogInput) {
  const safeMetadata = redactSensitiveValues(metadata ?? {}) as Prisma.InputJsonValue;

  return prisma.auditLog.create({
    data: {
      userId,
      action,
      entityType,
      entityId,
      metadata: safeMetadata,
      // Prisma schema doesn't have ipAddress/userAgent columns, so store them in metadata.
      ...(ipAddress || userAgent
        ? {
            metadata: {
              ...((safeMetadata as Record<string, unknown>) || {}),
              _auditContext: { ipAddress, userAgent },
            } as Prisma.InputJsonValue,
          }
        : {}),
    },
  });
}

export async function logAuditBatch(inputs: AuditLogInput[]) {
  if (inputs.length === 0) return [];

  const data = inputs.map((input) => {
    const safeMetadata = redactSensitiveValues(input.metadata ?? {}) as Prisma.InputJsonValue;
    return {
      userId: input.userId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: safeMetadata,
    };
  });

  return prisma.auditLog.createMany({ data });
}

export async function getAuditLogs({
  entityType,
  entityId,
  userId,
  action,
  limit = 50,
  offset = 0,
}: {
  entityType?: AuditEntityType;
  entityId?: string;
  userId?: string;
  action?: AuditAction;
  limit?: number;
  offset?: number;
}) {
  return prisma.auditLog.findMany({
    where: {
      ...(entityType && { entityType }),
      ...(entityId && { entityId }),
      ...(userId && { userId }),
      ...(action && { action }),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    skip: offset,
    include: { user: { select: { id: true, email: true, name: true, role: true } } },
  });
}

export async function purgeOldAuditLogs(): Promise<number> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - env.AUDIT_LOG_RETENTION_DAYS);

  const result = await prisma.auditLog.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });

  return result.count;
}

/**
 * Higher-order helper to automatically audit a state-changing function.
 *
 * Example:
 *   const auditedUpdate = withAudit("TASK", "TASK_UPDATED")(updateTask);
 */
export function withAudit<TArgs extends unknown[], TResult>(
  entityType: AuditEntityType,
  action: AuditAction,
  fn: (...args: TArgs) => Promise<TResult>,
  getEntityId: (result: TResult, ...args: TArgs) => string,
  getUserId?: (...args: TArgs) => string | undefined
) {
  return async (...args: TArgs): Promise<TResult> => {
    const result = await fn(...args);
    try {
      await logAudit({
        userId: getUserId?.(...args),
        action,
        entityType,
        entityId: getEntityId(result, ...args),
        metadata: { args: args as unknown[] },
      });
    } catch (error) {
      // Audit logging should never break the primary operation.
      console.error("Failed to write audit log:", error);
    }
    return result;
  };
}
