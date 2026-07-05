import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { UserRole, TaskStatus } from "@/generated/prisma";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user || session.user.role !== UserRole.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [
    totalTasks,
    completedTasks,
    overdueTasks,
    activeSubscriptions,
    totalUsers,
    totalRevenue,
    openEscalations,
  ] = await Promise.all([
    prisma.task.count(),
    prisma.task.count({ where: { status: TaskStatus.COMPLETED } }),
    prisma.task.count({ where: { status: TaskStatus.OVERDUE } }),
    prisma.subscription.count({ where: { status: "ACTIVE" } }),
    prisma.user.count(),
    prisma.payment.aggregate({
      where: { status: "RELEASED" },
      _sum: { amount: true },
    }),
    prisma.escalation.count({ where: { resolvedAt: null } }),
  ]);

  return NextResponse.json({
    totalTasks,
    completedTasks,
    overdueTasks,
    activeSubscriptions,
    totalUsers,
    totalRevenue: totalRevenue._sum.amount || 0,
    openEscalations,
    completionRate: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
  });
}
