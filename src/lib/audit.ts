import { prisma } from "./prisma";
import type { Prisma } from "@/generated/prisma";

export async function logAudit({
  userId,
  action,
  entityType,
  entityId,
  metadata,
}: {
  userId?: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
}) {
  return prisma.auditLog.create({
    data: {
      userId,
      action,
      entityType,
      entityId,
      metadata: metadata ?? {},
    },
  });
}
