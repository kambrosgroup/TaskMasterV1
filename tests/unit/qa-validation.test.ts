import { validateTaskCompletion } from "@/services/qa-validation";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    task: {
      findUnique: jest.fn(),
    },
  },
}));

describe("QA Validation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should pass validation when all required fields are present", async () => {
    const mockTask = {
      id: "task-1",
      status: "IN_PROGRESS",
      slaDeadline: new Date(Date.now() + 86400000),
      result: { targetKeyword: "seo", wordCount: 1000, tone: "professional" },
      outcome: {
        requiredFields: { targetKeyword: "string", wordCount: "number", tone: "string" },
      },
    };

    (prisma.task.findUnique as jest.Mock).mockResolvedValue(mockTask);

    const result = await validateTaskCompletion("task-1");

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("should fail validation when required fields are missing", async () => {
    const mockTask = {
      id: "task-1",
      status: "IN_PROGRESS",
      slaDeadline: new Date(Date.now() + 86400000),
      result: { targetKeyword: "seo" },
      outcome: {
        requiredFields: { targetKeyword: "string", wordCount: "number", tone: "string" },
      },
    };

    (prisma.task.findUnique as jest.Mock).mockResolvedValue(mockTask);

    const result = await validateTaskCompletion("task-1");

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Missing required field: wordCount");
    expect(result.errors).toContain("Missing required field: tone");
  });

  it("should fail validation when string field is empty", async () => {
    const mockTask = {
      id: "task-1",
      status: "IN_PROGRESS",
      slaDeadline: new Date(Date.now() + 86400000),
      result: { targetKeyword: "", wordCount: 1000, tone: "professional" },
      outcome: {
        requiredFields: { targetKeyword: "string", wordCount: "number", tone: "string" },
      },
    };

    (prisma.task.findUnique as jest.Mock).mockResolvedValue(mockTask);

    const result = await validateTaskCompletion("task-1");

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Field targetKeyword must be a non-empty string");
  });
});
