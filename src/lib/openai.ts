import OpenAI from "openai";
import { env } from "./env";

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
  organization: env.OPENAI_ORG_ID,
  timeout: 30000,
  maxRetries: 3,
});

export type TaskCategoryForAI = "demand_gen" | "creative" | "fin_ops" | "legal" | "rev_ops" | "other";

export async function generateAiDraft(category: TaskCategoryForAI, context: Record<string, unknown>) {
  const systemPrompt = `You are an expert task assistant for a task orchestration platform. Generate a high-quality draft for the following task category: ${category}. Be concise, actionable, and professional.`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: JSON.stringify(context) },
    ],
    temperature: 0.7,
    max_tokens: 2000,
  });

  return {
    content: response.choices[0]?.message?.content || "",
    usage: response.usage ? JSON.parse(JSON.stringify(response.usage)) : undefined,
  };
}

export async function generateAiAssist(category: TaskCategoryForAI, humanWork: string, context: Record<string, unknown>) {
  const systemPrompt = `You are a quality assurance assistant for ${category} tasks. Review the human-provided work, identify issues, suggest improvements, and validate compliance. Return a structured JSON response with: summary, issues[], suggestions[], and isValid (boolean).`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Context: ${JSON.stringify(context)}\n\nHuman work:\n${humanWork}` },
    ],
    temperature: 0.3,
    max_tokens: 2000,
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content || "{}";
  return {
    content: JSON.parse(content),
    usage: response.usage ? JSON.parse(JSON.stringify(response.usage)) : undefined,
  };
}

export async function generateAiResearch(category: TaskCategoryForAI, context: Record<string, unknown>) {
  const systemPrompt = `You are a research assistant for ${category} tasks. Conduct thorough research based on the provided context and return a structured research brief with: key findings, sources, recommendations, and execution steps.`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: JSON.stringify(context) },
    ],
    temperature: 0.5,
    max_tokens: 2500,
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content || "{}";
  return {
    content: JSON.parse(content),
    usage: response.usage ? JSON.parse(JSON.stringify(response.usage)) : undefined,
  };
}

export async function analyzeEscalation(taskContext: Record<string, unknown>) {
  const systemPrompt = `You are an escalation analyst. Analyze the task context and determine severity, root cause, and recommended action. Return JSON with: severity (LOW|MEDIUM|HIGH|CRITICAL), rootCause, recommendedAction.`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: JSON.stringify(taskContext) },
    ],
    temperature: 0.3,
    max_tokens: 500,
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content || "{}";
  return {
    content: JSON.parse(content),
    usage: response.usage ? JSON.parse(JSON.stringify(response.usage)) : undefined,
  };
}

export default openai;
