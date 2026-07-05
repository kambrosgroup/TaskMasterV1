import { NextResponse } from "next/server";
import { auth, requireRole } from "@/lib/auth";
import { createOrUpdatePriceConfig, getPriceConfig, computeDynamicPrice } from "@/services/pricing";
import { z } from "zod";

const priceConfigSchema = z.object({
  outcomeId: z.string(),
  basePrice: z.number().positive(),
  minPrice: z.number().positive(),
  maxPrice: z.number().positive(),
  isDynamic: z.boolean().optional(),
  demandMultiplier: z.number().positive().optional(),
  complexityMultiplier: z.number().positive().optional(),
  urgencyMultiplier: z.number().positive().optional(),
  rules: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(req: Request) {
  const session = await auth();
  requireRole(session, ["ADMIN", "OUTCOME_DESIGNER"]);

  const { searchParams } = new URL(req.url);
  const outcomeId = searchParams.get("outcomeId");
  if (!outcomeId) {
    return NextResponse.json({ error: "outcomeId is required" }, { status: 400 });
  }

  const config = await getPriceConfig(outcomeId);
  return NextResponse.json({ config });
}

export async function POST(req: Request) {
  const session = await auth();
  requireRole(session, ["ADMIN", "OUTCOME_DESIGNER"]);

  const body = await req.json();
  const parsed = priceConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues }, { status: 400 });
  }

  const { outcomeId, ...data } = parsed.data;
  const config = await createOrUpdatePriceConfig(outcomeId, {
    ...data,
    updatedBy: session?.user?.id,
  });

  return NextResponse.json({ config });
}

export async function PUT(req: Request) {
  const session = await auth();
  requireRole(session, ["ADMIN", "OUTCOME_DESIGNER"]);

  const { searchParams } = new URL(req.url);
  const outcomeId = searchParams.get("outcomeId");
  if (!outcomeId) {
    return NextResponse.json({ error: "outcomeId is required" }, { status: 400 });
  }

  const body = await req.json();
  const contextSchema = z.object({
    requiredFields: z.record(z.string(), z.unknown()).optional(),
    daysUntilDeadline: z.number().optional(),
    queueDepth: z.number().optional(),
    activeSubscriptions: z.number().optional(),
  });

  const parsed = contextSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues }, { status: 400 });
  }

  const price = await computeDynamicPrice({ outcomeId, ...parsed.data });
  return NextResponse.json({ price });
}
