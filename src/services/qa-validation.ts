import { prisma } from "@/lib/prisma";
import { TaskStatus, PaymentStatus } from "@/generated/prisma";
import { addJob } from "@/lib/queue";
import { APP_URL } from "@/lib/env";
import { logAudit } from "@/lib/audit";
import { recordPromptFeedback } from "./ai-prompts";

export interface QaValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export async function validateTaskCompletion(taskId: string): Promise<QaValidationResult> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { outcome: true, subscription: { include: { user: true } } },
  });

  if (!task || !task.outcome) {
    return { valid: false, errors: ["Task or outcome not found"], warnings: [] };
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  // Check required fields
  const requiredFields = (task.outcome.requiredFields as Record<string, string>) || {};
  const result = (task.result as Record<string, unknown>) || {};

  for (const [field, type] of Object.entries(requiredFields)) {
    if (!(field in result)) {
      errors.push(`Missing required field: ${field}`);
      continue;
    }

    const value = result[field];

    if (type === "string" && (typeof value !== "string" || value.trim() === "")) {
      errors.push(`Field ${field} must be a non-empty string`);
    }

    if (type === "number" && (typeof value !== "number" || isNaN(value))) {
      errors.push(`Field ${field} must be a valid number`);
    }

    if (type === "string[]" && (!Array.isArray(value) || value.length === 0)) {
      errors.push(`Field ${field} must be a non-empty array`);
    }
  }

  // Check if task is in a completable state
  if (task.status === TaskStatus.COMPLETED) {
    errors.push("Task is already completed");
  }

  // SLA warning
  if (new Date() > task.slaDeadline) {
    warnings.push("Task was completed after SLA deadline");
  }

  return { valid: errors.length === 0, errors, warnings };
}

export async function processQaDecision(
  taskId: string,
  decision: "approved" | "rejected",
  reviewerId: string,
  notes?: string
) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { outcome: true, subscription: { include: { user: true } }, payments: true },
  });

  if (!task || !task.outcome) {
    throw new Error("Task or outcome not found");
  }

  // Log QA execution
  await prisma.qaExecutionLog.create({
    data: {
      taskId: task.id,
      reviewerId,
      decision,
      notes,
      metadata: { statusAtDecision: task.status },
    },
  });

  await logAudit({
    userId: reviewerId,
    action: "QA_REVIEW_SUBMITTED",
    entityType: "TASK",
    entityId: task.id,
    metadata: { decision, notes, statusAtDecision: task.status } as Record<string, unknown>,
  });

  if (decision === "approved") {
    // Mark task completed
    const updatedTask = await prisma.task.update({
      where: { id: task.id },
      data: {
        status: TaskStatus.COMPLETED,
        completedAt: new Date(),
      },
    });

    // Release payment
    const payment = task.payments.find((p) => p.status === PaymentStatus.HELD);
    if (payment) {
      await addJob("notifications", "release-payment", {
        paymentId: payment.id,
        taskId: task.id,
      });

      await logAudit({
        userId: reviewerId,
        action: "PAYMENT_RELEASED",
        entityType: "PAYMENT",
        entityId: payment.id,
        metadata: { taskId: task.id, amount: payment.amount } as Record<string, unknown>,
      });
    }

    // Record prompt feedback: if AI was used and task approved, the prompt was helpful.
    const promptId = (task.aiSuggestions as Record<string, unknown> | null)?.promptId as string | undefined;
    if (promptId) {
      await recordPromptFeedback({
        promptId,
        taskId: task.id,
        wasHelpful: true,
        rating: 4,
        metadata: { source: "qa_approval", reviewerId },
      }).catch((err) => console.error("Failed to record prompt feedback:", err));
    }

    // Notify client
    await addJob("notifications", "notify-client", {
      userId: task.subscription.userId,
      eventTrigger: "task_completed",
      variables: {
        taskName: task.outcome.name,
        taskId: task.id,
        completedAt: updatedTask.completedAt?.toISOString() || new Date().toISOString(),
        appUrl: APP_URL,
      },
    });

    return { status: TaskStatus.COMPLETED, paymentReleased: !!payment };
  } else {
    // Rejected - increment retry count and re-queue
    const subscription = await prisma.subscription.update({
      where: { id: task.subscriptionId },
      data: { retryCount: { increment: 1 } },
    });

    await prisma.task.update({
      where: { id: task.id },
      data: { status: TaskStatus.IN_PROGRESS },
    });

    // Notify operator for rework
    await addJob("notifications", "notify-operator", {
      userId: task.operatorId,
      eventTrigger: "task_rework",
      variables: {
        taskName: task.outcome.name,
        taskId: task.id,
        qaNotes: notes || "No notes provided",
        retryCount: subscription.retryCount,
        appUrl: APP_URL,
      },
    });

    // Record prompt feedback: if AI was used and task rejected, the prompt was not helpful.
    const promptId = (task.aiSuggestions as Record<string, unknown> | null)?.promptId as string | undefined;
    if (promptId) {
      await recordPromptFeedback({
        promptId,
        taskId: task.id,
        wasHelpful: false,
        rating: 2,
        suggestions: notes || "QA rejected task output",
        metadata: { source: "qa_rejection", reviewerId },
      }).catch((err) => console.error("Failed to record prompt feedback:", err));
    }

    // Check retry threshold for escalation
    if (subscription.retryCount >= 3) {
      await addJob("escalation", "retry-exceeded", {
        taskId: task.id,
        retryCount: subscription.retryCount,
      });
    }

    return { status: TaskStatus.IN_PROGRESS, retryCount: subscription.retryCount };
  }
}
