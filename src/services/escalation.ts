import { prisma } from "@/lib/prisma";
import { EscalationType, EscalationSeverity } from "@/generated/prisma";
import type { Prisma } from "@/generated/prisma";
import { analyzeEscalation } from "@/lib/openai";
import { addJob } from "@/lib/queue";

export async function createEscalation({
  taskId,
  type,
  severity,
  context,
}: {
  taskId: string;
  type: EscalationType;
  severity?: EscalationSeverity;
  context?: Record<string, unknown>;
}) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { outcome: true, operator: true, subscription: { include: { user: true } } },
  });

  if (!task) {
    throw new Error("Task not found");
  }

  // Use AI to analyze severity if not provided
  let finalSeverity = severity;
  if (!finalSeverity) {
    try {
      const aiAnalysis = await analyzeEscalation({
        taskId: task.id,
        type,
        outcome: task.outcome?.name,
        operator: task.operator?.name,
        slaDeadline: task.slaDeadline,
        retryCount: task.subscription.retryCount,
        ...context,
      });
      finalSeverity = (aiAnalysis.content.severity as EscalationSeverity) || EscalationSeverity.MEDIUM;
    } catch {
      finalSeverity = EscalationSeverity.MEDIUM;
    }
  }

  const escalation = await prisma.escalation.create({
    data: {
      taskId,
      type,
      severity: finalSeverity,
      context: (context || {}) as Prisma.InputJsonValue,
    },
  });

  // Notify admin
  await addJob("notifications", "notify-admin", {
    eventTrigger: "escalation_created",
    variables: {
      escalationType: type,
      severity: finalSeverity,
      taskName: task.outcome?.name || "Unknown",
      taskId: task.id,
      appUrl: process.env.NEXT_PUBLIC_APP_URL,
    },
  });

  return escalation;
}

export async function resolveEscalation(escalationId: string, resolvedBy: string) {
  return prisma.escalation.update({
    where: { id: escalationId },
    data: {
      resolvedAt: new Date(),
      resolvedBy,
    },
  });
}
