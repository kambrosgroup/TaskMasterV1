import { prisma } from "@/lib/prisma";
import { assignPodToTask, incrementPodLoad } from "./pod-assignment";
import { addJob } from "@/lib/queue";
import { calculateSlaDeadline } from "@/lib/utils";
import { getCurrentPriceForOutcome } from "./pricing";
import { APP_URL } from "@/lib/env";
import { TaskStatus, SubscriptionStatus, PaymentStatus } from "@/generated/prisma";

export async function createSubscriptionAndTask({
  userId,
  outcomeId,
  stripeSubscriptionId,
}: {
  userId: string;
  outcomeId: string;
  stripeSubscriptionId?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const outcome = await tx.outcome.findUnique({
      where: { id: outcomeId },
    });

    if (!outcome) {
      throw new Error("Outcome not found");
    }

    // Create subscription
    const subscription = await tx.subscription.create({
      data: {
        userId,
        outcomeId,
        status: SubscriptionStatus.ACTIVE,
        stripeSubscriptionId,
      },
    });

    // Compute dynamic price for this subscription/task
    const dynamicPrice = await getCurrentPriceForOutcome(outcomeId, tx);

    // Create initial payment record (held)
    await tx.payment.create({
      data: {
        subscriptionId: subscription.id,
        amount: dynamicPrice,
        status: PaymentStatus.HELD,
      },
    });

    // Assign pod
    const pod = await assignPodToTask(outcomeId);

    // Create task
    const task = await tx.task.create({
      data: {
        subscriptionId: subscription.id,
        outcomeId,
        assignedPodId: pod.id,
        operatorId: pod.operatorId,
        slaDeadline: calculateSlaDeadline(outcome.slaDays),
        status: TaskStatus.PENDING,
      },
    });

    // Add to queue
    await tx.queue.create({
      data: {
        taskId: task.id,
      },
    });

    // Increment pod load
    await tx.pod.update({
      where: { id: pod.id },
      data: { currentLoad: { increment: 1 } },
    });

    return { subscription, task, pod };
  });
}

export async function activateSubscription(subscriptionId: string) {
  const subscription = await prisma.subscription.update({
    where: { id: subscriptionId },
    data: { status: SubscriptionStatus.ACTIVE },
    include: { user: true, outcome: true, tasks: true },
  });

  // Route the first task
  const firstTask = subscription.tasks[0];
  if (firstTask) {
    await addJob("taskRouting", "route-task", { taskId: firstTask.id });
  }

  // Notify client
  await addJob("notifications", "notify-client", {
    userId: subscription.userId,
    eventTrigger: "subscription_created",
      variables: {
        outcomeName: subscription.outcome.name,
        price: `$${subscription.outcome.price}`,
        slaDays: subscription.outcome.slaDays,
        appUrl: APP_URL,
      },
  });

  return subscription;
}
