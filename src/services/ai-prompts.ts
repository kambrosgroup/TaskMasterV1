import { prisma } from "@/lib/prisma";
import openai from "@/lib/openai";
import { logAudit } from "@/lib/audit";
import type { Prisma } from "@/generated/prisma";

/**
 * Self-Improving AI Prompt Engine
 *
 * For every task category and outcome, the system maintains an evolving
 * library of prompts. After each AI-assisted task, feedback (operator rating,
 * QA outcome, client rating) is collected and used to generate an improved
 * prompt version. The new prompt becomes active if it beats the previous
 * version's success rate.
 */

export type TaskType = "draft" | "assist" | "research" | "escalation";

export interface PromptInput {
  category: string;
  taskType: TaskType;
  systemPrompt: string;
  userPromptTemplate: string;
  outcomeId?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: string;
  createdBy?: string;
}

export interface PromptFeedbackInput {
  promptId: string;
  taskId?: string;
  rating?: number; // 1-5
  wasHelpful?: boolean;
  suggestions?: string;
  metadata?: Record<string, unknown>;
}

export interface PromptSelectionContext {
  category: string;
  taskType: TaskType;
  outcomeId?: string;
}

const DEFAULT_PROMPTS: Record<TaskType, { system: string; template: string; model: string; temp: number; tokens: number }> = {
  draft: {
    system: `You are an expert task assistant for a task orchestration platform. Generate a high-quality draft for the requested outcome. Be concise, actionable, and professional. Tailor output to the category and required fields.`,
    template: `Outcome: {{outcomeName}}\nCategory: {{category}}\nRequired fields: {{requiredFields}}\nClient context: {{context}}\n\nGenerate a draft that addresses all required fields.`,
    model: "gpt-4o",
    temp: 0.7,
    tokens: 2000,
  },
  assist: {
    system: `You are a quality assurance assistant. Review the human-provided work, identify issues, suggest improvements, and validate compliance. Return structured JSON with summary, issues[], suggestions[], and isValid (boolean).`,
    template: `Category: {{category}}\nContext: {{context}}\n\nHuman work:\n{{humanWork}}`,
    model: "gpt-4o",
    temp: 0.3,
    tokens: 2000,
  },
  research: {
    system: `You are a research assistant. Conduct thorough research based on the provided context and return a structured research brief with key findings, sources, recommendations, and execution steps.`,
    template: `Category: {{category}}\nResearch question: {{question}}\nContext: {{context}}`,
    model: "gpt-4o",
    temp: 0.5,
    tokens: 2500,
  },
  escalation: {
    system: `You are an escalation analyst. Analyze the task context and determine severity, root cause, and recommended action. Return JSON with severity (LOW|MEDIUM|HIGH|CRITICAL), rootCause, recommendedAction.`,
    template: `Task context: {{context}}`,
    model: "gpt-4o-mini",
    temp: 0.3,
    tokens: 500,
  },
};

export async function ensureDefaultPrompts() {
  // Sequential find-or-create to avoid partial unique index issues.
  for (const [taskType, prompt] of Object.entries(DEFAULT_PROMPTS)) {
    const existing = await prisma.aiPrompt.findFirst({
      where: { category: "default", taskType, outcomeId: null, isActive: true },
    });
    if (!existing) {
      await prisma.aiPrompt.create({
        data: {
          category: "default",
          taskType,
          systemPrompt: prompt.system,
          userPromptTemplate: prompt.template,
          model: prompt.model,
          temperature: prompt.temp,
          maxTokens: prompt.tokens,
          isActive: true,
        },
      });
    }
  }
}

export async function createPrompt(input: PromptInput) {
  const prompt = await prisma.aiPrompt.create({
    data: {
      outcomeId: input.outcomeId,
      category: input.category,
      taskType: input.taskType,
      systemPrompt: input.systemPrompt,
      userPromptTemplate: input.userPromptTemplate,
      model: input.model ?? "gpt-4o",
      temperature: input.temperature ?? 0.5,
      maxTokens: input.maxTokens ?? 2000,
      responseFormat: input.responseFormat,
      isActive: true,
    },
  });

  await logAudit({
    userId: input.createdBy,
    action: "AI_PROMPT_IMPROVED",
    entityType: "AI_PROMPT",
    entityId: prompt.id,
    metadata: { category: input.category, taskType: input.taskType, version: prompt.version } as Record<string, unknown>,
  });

  return prompt;
}

export async function selectPrompt(context: PromptSelectionContext) {
  // 1. Try outcome-specific active prompt
  if (context.outcomeId) {
    const outcomePrompt = await prisma.aiPrompt.findFirst({
      where: {
        outcomeId: context.outcomeId,
        taskType: context.taskType,
        isActive: true,
      },
      orderBy: { successRate: "desc" },
    });
    if (outcomePrompt) return outcomePrompt;
  }

  // 2. Try category-specific active prompt
  const categoryPrompt = await prisma.aiPrompt.findFirst({
    where: {
      category: context.category,
      taskType: context.taskType,
      outcomeId: null,
      isActive: true,
    },
    orderBy: { successRate: "desc" },
  });
  if (categoryPrompt) return categoryPrompt;

  // 3. Fall back to default prompt for task type
  const defaultPrompt = await prisma.aiPrompt.findFirst({
    where: {
      category: "default",
      taskType: context.taskType,
      outcomeId: null,
      isActive: true,
    },
  });
  if (defaultPrompt) return defaultPrompt;

  // 4. Last resort: create default prompt on the fly
  await ensureDefaultPrompts();
  return prisma.aiPrompt.findFirstOrThrow({
    where: {
      category: "default",
      taskType: context.taskType,
      outcomeId: null,
      isActive: true,
    },
  });
}

export function renderPromptTemplate(
  template: string,
  variables: Record<string, string | number | unknown>
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const value = variables[key];
    if (value === undefined || value === null) return "";
    if (typeof value === "string" || typeof value === "number") return String(value);
    return JSON.stringify(value);
  });
}

export async function recordPromptFeedback(input: PromptFeedbackInput) {
  const feedback = await prisma.promptFeedback.create({
    data: {
      promptId: input.promptId,
      taskId: input.taskId,
      rating: input.rating,
      wasHelpful: input.wasHelpful,
      suggestions: input.suggestions,
      metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
    },
  });

  // Update prompt aggregate metrics
  const aggregates = await prisma.promptFeedback.aggregate({
    where: { promptId: input.promptId },
    _avg: { rating: true },
    _count: { id: true },
  });

  const helpfulCount = await prisma.promptFeedback.count({
    where: { promptId: input.promptId, wasHelpful: true },
  });

  const totalCount = aggregates._count.id || 0;
  const successRate = totalCount > 0 ? helpfulCount / totalCount : undefined;
  const avgRating = aggregates._avg.rating ?? undefined;

  await prisma.aiPrompt.update({
    where: { id: input.promptId },
    data: {
      usageCount: { increment: 1 },
      successRate,
      avgRating,
    },
  });

  return feedback;
}

export async function improvePrompt(promptId: string, improvedBy?: string) {
  const prompt = await prisma.aiPrompt.findUnique({
    where: { id: promptId },
    include: {
      feedback: {
        orderBy: { createdAt: "desc" },
        take: 20,
      },
      parent: true,
    },
  });

  if (!prompt) throw new Error(`Prompt not found: ${promptId}`);

  const feedbackSummary = prompt.feedback
    .map((f) => {
      const parts: string[] = [];
      if (f.rating) parts.push(`rating:${f.rating}`);
      if (f.wasHelpful !== null) parts.push(`helpful:${f.wasHelpful}`);
      if (f.suggestions) parts.push(`suggestion:"${f.suggestions}"`);
      return `- ${parts.join(" ")}`;
    })
    .join("\n");

  const improvementPrompt = `You are an expert prompt engineer. Improve the following system prompt based on user feedback.

Current system prompt:
"""
${prompt.systemPrompt}
"""

Recent feedback:
${feedbackSummary || "No explicit feedback yet."}

Return ONLY the improved system prompt text, nothing else.`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [{ role: "user", content: improvementPrompt }],
    temperature: 0.4,
    max_tokens: 2500,
  });

  const improvedSystemPrompt = response.choices[0]?.message?.content?.trim() ?? prompt.systemPrompt;

  const newPrompt = await prisma.aiPrompt.create({
    data: {
      outcomeId: prompt.outcomeId,
      category: prompt.category,
      taskType: prompt.taskType,
      version: prompt.version + 1,
      systemPrompt: improvedSystemPrompt,
      userPromptTemplate: prompt.userPromptTemplate,
      model: prompt.model,
      temperature: prompt.temperature,
      maxTokens: prompt.maxTokens,
      responseFormat: prompt.responseFormat,
      parentId: prompt.id,
      isActive: true,
    },
  });

  // Deactivate the old prompt so the new one is used going forward.
  await prisma.aiPrompt.update({
    where: { id: prompt.id },
    data: { isActive: false },
  });

  await logAudit({
    userId: improvedBy,
    action: "AI_PROMPT_IMPROVED",
    entityType: "AI_PROMPT",
    entityId: newPrompt.id,
    metadata: {
      parentId: prompt.id,
      category: prompt.category,
      taskType: prompt.taskType,
      version: newPrompt.version,
    } as Record<string, unknown>,
  });

  return newPrompt;
}

export async function maybeImprovePrompt(promptId: string, threshold = 0.7) {
  const prompt = await prisma.aiPrompt.findUnique({
    where: { id: promptId },
    include: { feedback: true },
  });

  if (!prompt) return null;

  const totalFeedback = prompt.feedback.length;
  if (totalFeedback < 5) return null; // Need minimum signal

  const helpfulCount = prompt.feedback.filter((f) => f.wasHelpful).length;
  const successRate = helpfulCount / totalFeedback;

  if (successRate >= threshold) return null;

  return improvePrompt(promptId);
}
