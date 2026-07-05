import { Queue, Worker, Job } from "bullmq";
import IORedis from "ioredis";

const redisConnection = new IORedis(process.env.REDIS_URL || "redis://localhost:6379", {
  maxRetriesPerRequest: null,
});

export const QUEUE_NAMES = {
  TASK_CREATION: "task-creation",
  TASK_ROUTING: "task-routing",
  QA_REVIEW: "qa-review",
  SLA_MONITOR: "sla-monitor",
  BILLING_CYCLE: "billing-cycle",
  NOTIFICATIONS: "notifications",
  POD_ASSIGNMENT: "pod-assignment",
  ESCALATION: "escalation",
} as const;

export const queues = {
  taskCreation: new Queue(QUEUE_NAMES.TASK_CREATION, { connection: redisConnection }),
  taskRouting: new Queue(QUEUE_NAMES.TASK_ROUTING, { connection: redisConnection }),
  qaReview: new Queue(QUEUE_NAMES.QA_REVIEW, { connection: redisConnection }),
  slaMonitor: new Queue(QUEUE_NAMES.SLA_MONITOR, { connection: redisConnection }),
  billingCycle: new Queue(QUEUE_NAMES.BILLING_CYCLE, { connection: redisConnection }),
  notifications: new Queue(QUEUE_NAMES.NOTIFICATIONS, { connection: redisConnection }),
  podAssignment: new Queue(QUEUE_NAMES.POD_ASSIGNMENT, { connection: redisConnection }),
  escalation: new Queue(QUEUE_NAMES.ESCALATION, { connection: redisConnection }),
};

export type QueueName = keyof typeof queues;

export async function addJob<T>(
  queueName: QueueName,
  jobName: string,
  data: T,
  opts?: Parameters<Queue["add"]>[2]
) {
  const queue = queues[queueName];
  return queue.add(jobName, data, opts);
}

export { redisConnection, Queue, Worker, Job };
