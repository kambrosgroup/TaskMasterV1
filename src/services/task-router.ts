import { prisma } from "@/lib/prisma";
import openai from "@/lib/openai";
import { addJob } from "@/lib/queue";
import { TaskCategory, TaskStatus } from "@/generated/prisma";
import type { Prisma } from "@/generated/prisma";
import { selectPrompt, renderPromptTemplate, recordPromptFeedback, type TaskType } from "./ai-prompts";
import { APP_URL } from "@/lib/env";

export type TaskCategoryForAI = "demand_gen" | "creative" | "fin_ops" | "legal" | "rev_ops" | "other";

export function mapCategoryToAiCategory(category: TaskCategory): TaskCategoryForAI {
  const mapping: Record<TaskCategory, TaskCategoryForAI> = {
    [TaskCategory.DEMAND_GEN]: "demand_gen",
    [TaskCategory.CREATIVE]: "creative",
    [TaskCategory.FIN_OPS]: "fin_ops",
    [TaskCategory.LEGAL]: "legal",
    [TaskCategory.REV_OPS]: "rev_ops",
    [TaskCategory.OTHER]: "other",
  };
  return mapping[category];
}

async function callAiWithPrompt(
  taskType: TaskType,
  category: string,
  outcomeId: string | undefined,
  variables: Record<string, unknown>
) {
  const prompt = await selectPrompt({ category, taskType, outcomeId });

  const userContent = renderPromptTemplate(prompt.userPromptTemplate, variables);

  const response = await openai.chat.completions.create({
    model: prompt.model,
    messages: [
      { role: "system", content: prompt.systemPrompt },
      { role: "user", content: userContent },
    ],
    temperature: prompt.temperature,
    max_tokens: prompt.maxTokens,
    response_format: prompt.responseFormat ? { type: "json_object" } : undefined,
  });

  const content = response.choices[0]?.message?.content || "";
  const usage = response.usage ? JSON.parse(JSON.stringify(response.usage)) : undefined;

  // Record lightweight feedback signal (used) so the prompt engine can evolve.
  await recordPromptFeedback({
    promptId: prompt.id,
    rating: undefined,
    wasHelpful: undefined,
    metadata: { taskType, category, outcomeId, usage },
  }).catch((err) => console.error("Failed to record prompt feedback:", err));

  return { content, usage, promptId: prompt.id };
}

export async function routeTask(taskId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { outcome: true, subscription: { include: { user: true } } },
  });

  if (!task || !task.outcome) {
    throw new Error("Task or outcome not found");
  }

  const taskWithOutcome = task as typeof task & { outcome: NonNullable<typeof task.outcome> };
  const category = taskWithOutcome.outcome.category;
  const aiCategory = mapCategoryToAiCategory(category);
  const context = {
    taskId: task.id,
    outcomeName: task.outcome.name,
    category: task.outcome.category,
    description: task.outcome.description,
    requiredFields: task.outcome.requiredFields,
    clientProfile: task.subscription.user.profile,
  };

  switch (category) {
    case TaskCategory.DEMAND_GEN:
    case TaskCategory.CREATIVE:
      return await handleDemandGenCreativePath(taskWithOutcome, aiCategory, context);

    case TaskCategory.FIN_OPS:
    case TaskCategory.LEGAL:
      return await handleFinOpsLegalPath(taskWithOutcome, aiCategory, context);

    case TaskCategory.REV_OPS:
    case TaskCategory.OTHER:
      return await handleRevOpsOtherPath(taskWithOutcome, aiCategory, context);

    default:
      throw new Error(`Unsupported task category: ${category}`);
  }
}

async function handleDemandGenCreativePath(
  task: Awaited<ReturnType<typeof prisma.task.findUnique>> & { outcome: NonNullable<Awaited<ReturnType<typeof prisma.outcome.findUnique>>> },
  aiCategory: TaskCategoryForAI,
  context: Record<string, unknown>
) {
  // AI step first
  await prisma.task.update({
    where: { id: task.id },
    data: { status: TaskStatus.AI_PROCESSING },
  });

  const aiResult = await callAiWithPrompt("draft", aiCategory, task.outcomeId ?? undefined, context);

  await prisma.task.update({
    where: { id: task.id },
    data: {
      aiSuggestions: {
        draft: aiResult.content,
        usage: aiResult.usage,
        promptId: aiResult.promptId,
        generatedAt: new Date().toISOString(),
      },
      status: TaskStatus.AWAITING_REVIEW,
    },
  });

  // Notify operator
  await addJob("notifications", "notify-operator", {
    userId: task.operatorId,
    eventTrigger: "task_assigned",
    variables: {
      taskName: task.outcome.name,
      taskId: task.id,
      slaDeadline: task.slaDeadline.toISOString(),
      appUrl: APP_URL,
    },
  });

  return { path: "ai_then_human", status: TaskStatus.AWAITING_REVIEW };
}

async function handleFinOpsLegalPath(
  task: Awaited<ReturnType<typeof prisma.task.findUnique>> & { outcome: NonNullable<Awaited<ReturnType<typeof prisma.outcome.findUnique>>> },
  aiCategory: TaskCategoryForAI,
  context: Record<string, unknown>
) {
  // Human first
  await prisma.task.update({
    where: { id: task.id },
    data: { status: TaskStatus.IN_PROGRESS },
  });

  // Notify operator
  await addJob("notifications", "notify-operator", {
    userId: task.operatorId,
    eventTrigger: "task_assigned",
    variables: {
      taskName: task.outcome.name,
      taskId: task.id,
      slaDeadline: task.slaDeadline.toISOString(),
      appUrl: APP_URL,
    },
  });

  return { path: "human_first_ai_assist", status: TaskStatus.IN_PROGRESS };
}

async function handleRevOpsOtherPath(
  task: Awaited<ReturnType<typeof prisma.task.findUnique>> & { outcome: NonNullable<Awaited<ReturnType<typeof prisma.outcome.findUnique>>> },
  aiCategory: TaskCategoryForAI,
  context: Record<string, unknown>
) {
  // AI research first
  await prisma.task.update({
    where: { id: task.id },
    data: { status: TaskStatus.AI_PROCESSING },
  });

  const aiResult = await callAiWithPrompt("research", aiCategory, task.outcomeId ?? undefined, context);

  await prisma.task.update({
    where: { id: task.id },
    data: {
      aiSuggestions: {
        research: aiResult.content,
        usage: aiResult.usage,
        promptId: aiResult.promptId,
        generatedAt: new Date().toISOString(),
      },
      status: TaskStatus.IN_PROGRESS,
    },
  });

  // Notify operator
  await addJob("notifications", "notify-operator", {
    userId: task.operatorId,
    eventTrigger: "task_assigned",
    variables: {
      taskName: task.outcome.name,
      taskId: task.id,
      slaDeadline: task.slaDeadline.toISOString(),
      appUrl: APP_URL,
    },
  });

  return { path: "ai_research_human_execute", status: TaskStatus.IN_PROGRESS };
}

export async function runAiAssistForTask(taskId: string, humanWork: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { outcome: true },
  });

  if (!task || !task.outcome) {
    throw new Error("Task or outcome not found");
  }

  const aiCategory = mapCategoryToAiCategory(task.outcome.category);
  const context = {
    taskId: task.id,
    outcomeName: task.outcome.name,
    category: task.outcome.category,
    requiredFields: task.outcome.requiredFields,
  };

  const aiResult = await callAiWithPrompt("assist", aiCategory, task.outcomeId ?? undefined, {
    ...context,
    humanWork,
  });

  await prisma.task.update({
    where: { id: task.id },
    data: {
      aiSuggestions: {
        ...((task.aiSuggestions ?? {}) as Record<string, unknown>),
        assist: aiResult.content,
        usage: aiResult.usage,
        promptId: aiResult.promptId,
        generatedAt: new Date().toISOString(),
      } as Prisma.InputJsonValue,
    },
  });

  return aiResult.content;
}
