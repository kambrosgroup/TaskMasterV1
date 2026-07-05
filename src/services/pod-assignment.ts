import { prisma } from "@/lib/prisma";
import { TaskCategory } from "@/generated/prisma";

export async function assignPodToTask(outcomeId: string) {
  const outcome = await prisma.outcome.findUnique({
    where: { id: outcomeId },
    include: { pods: { include: { operator: true } } },
  });

  if (!outcome) {
    throw new Error("Outcome not found");
  }

  // First, try to find a pod that specializes in this outcome and has capacity
  const specializedPods = outcome.pods.filter((pod) => pod.currentLoad < pod.maxLoad);

  if (specializedPods.length > 0) {
    // Pick the pod with the lowest current load
    const selectedPod = specializedPods.sort((a, b) => a.currentLoad - b.currentLoad)[0];
    return selectedPod;
  }

  // Fallback: find any pod with capacity that has matching category specialization
  const allPods = await prisma.pod.findMany({
    where: { currentLoad: { lt: prisma.pod.fields.maxLoad } },
    include: { operator: true, specializations: true },
  });

  const matchingPods = allPods.filter((pod) =>
    pod.specializations.some((spec) => spec.category === outcome.category)
  );

  if (matchingPods.length > 0) {
    return matchingPods.sort((a, b) => a.currentLoad - b.currentLoad)[0];
  }

  // Last resort: any pod with capacity
  if (allPods.length > 0) {
    return allPods.sort((a, b) => a.currentLoad - b.currentLoad)[0];
  }

  throw new Error("No available pods with capacity");
}

export async function incrementPodLoad(podId: string) {
  return prisma.pod.update({
    where: { id: podId },
    data: { currentLoad: { increment: 1 } },
  });
}

export async function decrementPodLoad(podId: string) {
  return prisma.pod.update({
    where: { id: podId },
    data: { currentLoad: { decrement: 1 } },
  });
}
