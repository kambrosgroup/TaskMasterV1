import { Worker } from "bullmq";
import { redisConnection, QUEUE_NAMES } from "@/lib/queue";
import { routeTask, runAiAssistForTask } from "@/services/task-router";
import { processQaDecision } from "@/services/qa-validation";
import { checkOverdueTasks, checkAtRiskTasks } from "@/services/sla-monitor";
import { runBillingCycle } from "@/services/billing";
import { createEscalation } from "@/services/escalation";
import { createNotification, notifyUserByEmail, notifyRole } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { releasePayment } from "@/lib/stripe";
import { PaymentStatus, NotificationType, UserRole, EscalationType } from "@/generated/prisma";

console.log("🚀 Starting Task Master workers...");

// Task Routing Worker
const taskRoutingWorker = new Worker(
  QUEUE_NAMES.TASK_ROUTING,
  async (job) => {
    console.log(`[Task Routing] Processing job ${job.name}:`, job.data);
    if (job.name === "route-task") {
      return await routeTask(job.data.taskId);
    }
    if (job.name === "run-ai-assist") {
      return await runAiAssistForTask(job.data.taskId, job.data.humanWork);
    }
  },
  { connection: redisConnection }
);

// QA Review Worker
const qaReviewWorker = new Worker(
  QUEUE_NAMES.QA_REVIEW,
  async (job) => {
    console.log(`[QA Review] Processing job ${job.name}:`, job.data);
    if (job.name === "process-qa-decision") {
      return await processQaDecision(job.data.taskId, job.data.decision, job.data.reviewerId, job.data.notes);
    }
  },
  { connection: redisConnection }
);

// SLA Monitor Worker
const slaMonitorWorker = new Worker(
  QUEUE_NAMES.SLA_MONITOR,
  async (job) => {
    console.log(`[SLA Monitor] Processing job ${job.name}:`, job.data);
    if (job.name === "check-overdue") {
      return await checkOverdueTasks();
    }
    if (job.name === "check-at-risk") {
      return await checkAtRiskTasks();
    }
  },
  { connection: redisConnection }
);

// Billing Cycle Worker
const billingCycleWorker = new Worker(
  QUEUE_NAMES.BILLING_CYCLE,
  async (job) => {
    console.log(`[Billing Cycle] Processing job ${job.name}:`, job.data);
    if (job.name === "run-billing-cycle") {
      return await runBillingCycle();
    }
  },
  { connection: redisConnection }
);

// Escalation Worker
const escalationWorker = new Worker(
  QUEUE_NAMES.ESCALATION,
  async (job) => {
    console.log(`[Escalation] Processing job ${job.name}:`, job.data);
    if (job.name === "retry-exceeded") {
      return await createEscalation({
        taskId: job.data.taskId,
        type: EscalationType.RETRY_EXCEEDED,
        context: { retryCount: job.data.retryCount },
      });
    }
    if (job.name === "sla-breach") {
      return await createEscalation({
        taskId: job.data.taskId,
        type: EscalationType.SLA_BREACH,
        severity: "HIGH",
      });
    }
  },
  { connection: redisConnection }
);

// Notification Worker
const notificationWorker = new Worker(
  QUEUE_NAMES.NOTIFICATIONS,
  async (job) => {
    console.log(`[Notification] Processing job ${job.name}:`, job.data);

    if (job.name === "notify-operator") {
      await createNotification({
        userId: job.data.userId,
        type: NotificationType.TASK_ASSIGNED,
        title: "New Task Assigned",
        message: `You have been assigned task ${job.data.variables?.taskName || job.data.taskId}`,
        metadata: { taskId: job.data.taskId },
      });
      return await notifyUserByEmail({
        userId: job.data.userId,
        eventTrigger: job.data.eventTrigger,
        variables: job.data.variables,
      });
    }

    if (job.name === "notify-client") {
      await createNotification({
        userId: job.data.userId,
        type: NotificationType[job.data.eventTrigger === "billing_invoice" ? "BILLING_INVOICE" : "TASK_COMPLETED"],
        title: job.data.eventTrigger === "billing_invoice" ? "Monthly Invoice" : "Task Update",
        message: `Notification for ${job.data.eventTrigger}`,
        metadata: { taskId: job.data.taskId },
      });
      return await notifyUserByEmail({
        userId: job.data.userId,
        eventTrigger: job.data.eventTrigger,
        variables: job.data.variables,
      });
    }

    if (job.name === "notify-admin") {
      return await notifyRole({
        role: UserRole.ADMIN,
        type: NotificationType.SYSTEM_ALERT,
        title: "Admin Alert",
        message: `Admin notification: ${job.data.eventTrigger}`,
        eventTrigger: job.data.eventTrigger,
        variables: job.data.variables,
      });
    }

    if (job.name === "release-payment") {
      const payment = await prisma.payment.findUnique({
        where: { id: job.data.paymentId },
        include: { subscription: { include: { user: true } }, task: { include: { outcome: true } } },
      });

      if (!payment || !payment.stripePaymentIntentId) {
        console.warn(`Payment ${job.data.paymentId} not found or has no Stripe payment intent`);
        return null;
      }

      try {
        const result = await releasePayment(payment.stripePaymentIntentId, Number(payment.amount));
        await prisma.payment.update({
          where: { id: payment.id },
          data: { status: PaymentStatus.RELEASED, releasedAt: new Date() },
        });

        // Notify client
        await createNotification({
          userId: payment.subscription.userId,
          type: NotificationType.PAYMENT_RELEASED,
          title: "Payment Released",
          message: `Payment of $${payment.amount} released for task ${payment.task?.outcome?.name}`,
          metadata: { paymentId: payment.id, taskId: payment.taskId },
        });

        await notifyUserByEmail({
          userId: payment.subscription.userId,
          eventTrigger: "payment_released",
          variables: {
            amount: `$${payment.amount}`,
            taskName: payment.task?.outcome?.name || "Unknown",
            appUrl: process.env.NEXT_PUBLIC_APP_URL,
          },
        });

        return result;
      } catch (error) {
        console.error(`Failed to release payment ${payment.id}:`, error);
        await prisma.payment.update({
          where: { id: payment.id },
          data: { status: PaymentStatus.FAILED },
        });
        throw error;
      }
    }
  },
  { connection: redisConnection }
);

// Error handlers
[taskRoutingWorker, qaReviewWorker, slaMonitorWorker, billingCycleWorker, escalationWorker, notificationWorker].forEach(
  (worker) => {
    worker.on("failed", (job, err) => {
      console.error(`❌ Worker ${worker.name} job failed:`, job?.id, err);
    });
    worker.on("completed", (job) => {
      console.log(`✅ Worker ${worker.name} job completed:`, job?.id);
    });
  }
);

console.log("✅ All workers started successfully");

// Keep process alive
process.on("SIGTERM", async () => {
  console.log("Shutting down workers...");
  await Promise.all([
    taskRoutingWorker.close(),
    qaReviewWorker.close(),
    slaMonitorWorker.close(),
    billingCycleWorker.close(),
    escalationWorker.close(),
    notificationWorker.close(),
  ]);
  process.exit(0);
});
