import { Queue, Worker, Job } from "bullmq";

const redisConnection = { url: process.env.REDIS_URL || "redis://localhost:6379" };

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

// Public camelCase aliases for the queue names used throughout the app.
const QUEUE_NAME_MAP = {
  taskCreation: "TASK_CREATION",
  taskRouting: "TASK_ROUTING",
  qaReview: "QA_REVIEW",
  slaMonitor: "SLA_MONITOR",
  billingCycle: "BILLING_CYCLE",
  notifications: "NOTIFICATIONS",
  podAssignment: "POD_ASSIGNMENT",
  escalation: "ESCALATION",
} as const;

export type QueueName = keyof typeof QUEUE_NAME_MAP;

// Lazy queue initialization to avoid Redis connections during build/static generation.
const queueInstances: Partial<Record<keyof typeof QUEUE_NAMES, Queue>> = {};

function getQueue(name: QueueName): Queue {
  const internalName = QUEUE_NAME_MAP[name];
  if (!queueInstances[internalName]) {
    queueInstances[internalName] = new Queue(QUEUE_NAMES[internalName], { connection: redisConnection });
  }
  return queueInstances[internalName];
}

export const queues = new Proxy({} as Record<QueueName, Queue>, {
  get(_, name: string) {
    return getQueue(name as QueueName);
  },
});

export async function addJob<T>(
  queueName: QueueName,
  jobName: string,
  data: T,
  opts?: Parameters<Queue["add"]>[2]
) {
  const queue = getQueue(queueName);
  return queue.add(jobName, data, opts);
}

export { redisConnection, Queue, Worker, Job };
