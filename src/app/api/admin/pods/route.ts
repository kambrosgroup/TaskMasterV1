import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { UserRole } from "@/generated/prisma";
import { z } from "zod";

const podSchema = z.object({
  name: z.string().min(1),
  operatorId: z.string().optional(),
  maxLoad: z.number().int().min(1).default(10),
  specializationIds: z.array(z.string()).default([]),
});

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user || session.user.role !== UserRole.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const pods = await prisma.pod.findMany({
    include: {
      operator: { select: { id: true, name: true, email: true } },
      specializations: true,
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json(pods);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user || session.user.role !== UserRole.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = podSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors }, { status: 400 });
  }

  const { name, operatorId, maxLoad, specializationIds } = parsed.data;

  const pod = await prisma.pod.create({
    data: {
      name,
      operatorId,
      maxLoad,
      specializations: {
        connect: specializationIds.map((id) => ({ id })),
      },
    },
    include: {
      operator: { select: { id: true, name: true, email: true } },
      specializations: true,
    },
  });

  return NextResponse.json(pod, { status: 201 });
}
