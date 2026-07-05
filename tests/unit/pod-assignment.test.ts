import { assignPodToTask, incrementPodLoad, decrementPodLoad } from "@/services/pod-assignment";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    outcome: {
      findUnique: jest.fn(),
    },
    pod: {
      findMany: jest.fn(),
      update: jest.fn(),
      fields: { maxLoad: "maxLoad" },
    },
  },
}));

describe("Pod Assignment", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should assign a pod that specializes in the outcome and has capacity", async () => {
    const mockOutcome = {
      id: "outcome-1",
      name: "SEO Content",
      category: "DEMAND_GEN",
      pods: [
        { id: "pod-1", name: "Demand Gen Pod", currentLoad: 2, maxLoad: 10, operator: { id: "op-1" } },
        { id: "pod-2", name: "Full Pod", currentLoad: 10, maxLoad: 10, operator: { id: "op-2" } },
      ],
    };

    (prisma.outcome.findUnique as jest.Mock).mockResolvedValue(mockOutcome);

    const pod = await assignPodToTask("outcome-1");

    expect(pod.id).toBe("pod-1");
  });

  it("should throw error if no pods available", async () => {
    const mockOutcome = {
      id: "outcome-1",
      name: "SEO Content",
      category: "DEMAND_GEN",
      pods: [],
    };

    (prisma.outcome.findUnique as jest.Mock).mockResolvedValue(mockOutcome);
    (prisma.pod.findMany as jest.Mock).mockResolvedValue([]);

    await expect(assignPodToTask("outcome-1")).rejects.toThrow("No available pods with capacity");
  });

  it("should increment pod load", async () => {
    (prisma.pod.update as jest.Mock).mockResolvedValue({ id: "pod-1", currentLoad: 3 });

    const result = await incrementPodLoad("pod-1");

    expect(prisma.pod.update).toHaveBeenCalledWith({
      where: { id: "pod-1" },
      data: { currentLoad: { increment: 1 } },
    });
    expect(result.currentLoad).toBe(3);
  });
});
