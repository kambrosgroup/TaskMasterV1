import { prisma } from "@/lib/prisma";
import { TaskStatus, EscalationType, EscalationSeverity, QueueSlaStatus } from "@/generated/prisma";
import { addJob } from "@/lib/queue";

export async function checkOverdueTasks() {
  const now = new Date();

  const overdueTasks = await prisma.task.findMany({
    where: {
      slaDeadline: { lt: now },
      status: { notIn: [TaskStatus.COMPLETED, TaskStatus.CANCELLED, TaskStatus.OVERDUE] },
    },
    include: {
      outcome: true,
      operator: true,
      subscription: { include: { user: true } },
    },
  });

  const results = [];
  for (const task of overdueTasks) {
    const updatedTask = await prisma.task.update({
      where: { id: task.id },
      data: { status: TaskStatus.OVERDUE },
    });

    // Update queue SLA status
    await prisma.queue.updateMany({
      where: { taskId: task.id },
      data: { slaStatus: QueueSlaStatus.OVERDUE },
    });

    // Create escalation
    const escalation = await prisma.escalation.create({
      data: {
        taskId: task.id,
        type: EscalationType.SLA_BREACH,
        severity: EscalationSeverity.HIGH,
        context: {
          slaDeadline: task.slaDeadline,
          overdueBy: now.getTime() - task.slaDeadline.getTime(),
          operatorId: task.operatorId,
        },
      },
    });

    // Notify admin
    await addJob("notifications", "notify-admin", {
      eventTrigger: "sla_breached",
      variables: {
        taskName: task.outcome?.name ?? "Unnamed Task",
        taskId: task.id,
        slaDeadline: task.slaDeadline.toISOString(),
        operatorName: task.operator?.name || "Unassigned",
        appUrl: process.env.NEXT_PUBLIC_APP_URL,
      },
    });

    // Notify operator
    if (task.operatorId) {
      await addJob("notifications", "notify-operator", {
        userId: task.operatorId,
        eventTrigger: "sla_breached",
        variables: {
          taskName: task.outcome?.name ?? "Unnamed Task",
          taskId: task.id,
          slaDeadline: task.slaDeadline.toISOString(),
          appUrl: process.env.NEXT_PUBLIC_APP_URL,
        },
      });
    }

    results.push({ task: updatedTask, escalation });
  }

  return results;
}

export async function checkAtRiskTasks() {
  const now = new Date();
  const warningThreshold = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours before SLA

  const atRiskTasks = await prisma.task.findMany({
    where: {
      slaDeadline: { lte: warningThreshold, gt: now },
      status: { notIn: [TaskStatus.COMPLETED, TaskStatus.CANCELLED, TaskStatus.OVERDUE] },
    },
    include: { outcome: true, operator: true },
  });

  for (const task of atRiskTasks) {
    await prisma.queue.updateMany({
      where: { taskId: task.id, slaStatus: QueueSlaStatus.ON_TRACK },
      data: { slaStatus: QueueSlaStatus.AT_RISK },
    });
  }

  return atRiskTasks;
}
