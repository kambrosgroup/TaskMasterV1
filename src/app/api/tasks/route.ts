import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { UserRole, TaskStatus } from "@/generated/prisma";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const assignedToMe = searchParams.get("assignedToMe") === "true";

  let where: Record<string, unknown> = {};

  if (session.user.role === UserRole.CLIENT) {
    where = { subscription: { userId: session.user.id } };
  } else if (session.user.role === UserRole.OPERATOR) {
    where = assignedToMe ? { operatorId: session.user.id } : {};
  } else if (session.user.role === UserRole.QA_REVIEWER) {
    where = { status: TaskStatus.QA_REVIEW };
  }

  if (status) {
    where = { ...where, status: status as TaskStatus };
  }

  const tasks = await prisma.task.findMany({
    where,
    include: {
      outcome: true,
      operator: { select: { id: true, name: true, email: true } },
      qaReviewer: { select: { id: true, name: true, email: true } },
      subscription: { select: { userId: true, user: { select: { name: true, email: true } } } },
      assignedPod: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(tasks);
}
