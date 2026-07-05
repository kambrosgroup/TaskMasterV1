import { NextResponse } from "next/server";
import { auth, requireRole } from "@/lib/auth";
import { createPrompt, improvePrompt, selectPrompt } from "@/services/ai-prompts";
import { z } from "zod";

const createPromptSchema = z.object({
  category: z.string(),
  taskType: z.enum(["draft", "assist", "research", "escalation"]),
  systemPrompt: z.string().min(1),
  userPromptTemplate: z.string().min(1),
  outcomeId: z.string().optional(),
  model: z.string().optional(),
  temperature: z.number().optional(),
  maxTokens: z.number().int().positive().optional(),
  responseFormat: z.string().optional(),
});

export async function GET(req: Request) {
  const session = await auth();
  requireRole(session, ["ADMIN", "OUTCOME_DESIGNER"]);

  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") || "default";
  const taskType = searchParams.get("taskType");
  const outcomeId = searchParams.get("outcomeId") || undefined;

  if (!taskType) {
    return NextResponse.json({ error: "taskType is required" }, { status: 400 });
  }

  const prompt = await selectPrompt({
    category,
    taskType: taskType as "draft" | "assist" | "research" | "escalation",
    outcomeId,
  });

  return NextResponse.json({ prompt });
}

export async function POST(req: Request) {
  const session = await auth();
  requireRole(session, ["ADMIN", "OUTCOME_DESIGNER"]);

  const body = await req.json();
  const parsed = createPromptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues }, { status: 400 });
  }

  const prompt = await createPrompt({
    ...parsed.data,
    createdBy: session?.user?.id,
  });

  return NextResponse.json({ prompt });
}

export async function PUT(req: Request) {
  const session = await auth();
  requireRole(session, ["ADMIN", "OUTCOME_DESIGNER"]);

  const body = await req.json();
  const schema = z.object({ promptId: z.string() });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues }, { status: 400 });
  }

  const improved = await improvePrompt(parsed.data.promptId, session?.user?.id);
  return NextResponse.json({ prompt: improved });
}
