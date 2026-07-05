import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { UserRole, TaskCategory } from "@/generated/prisma";
import { z } from "zod";

const outcomeSchema = z.object({
  name: z.string().min(1),
  category: z.nativeEnum(TaskCategory),
  price: z.number().min(1),
  slaDays: z.number().int().min(1),
  description: z.string().min(1),
  requiredFields: z.record(z.string(), z.string()).default({}),
});

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user || session.user.role !== UserRole.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const outcomes = await prisma.outcome.findMany({
    orderBy: { name: "asc" },
  });

  return NextResponse.json(outcomes);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user || session.user.role !== UserRole.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = outcomeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues }, { status: 400 });
  }

  const outcome = await prisma.outcome.create({
    data: parsed.data,
  });

  return NextResponse.json(outcome, { status: 201 });
}
