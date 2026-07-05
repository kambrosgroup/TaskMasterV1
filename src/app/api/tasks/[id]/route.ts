import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { addJob } from "@/lib/queue";
import { validateTaskCompletion } from "@/services/qa-validation";
import { TaskStatus, UserRole } from "@/generated/prisma";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const task = await prisma.task.findUnique({
    where: { id },
    include: {
      outcome: true,
      operator: { select: { id: true, name: true, email: true } },
      qaReviewer: { select: { id: true, name: true, email: true } },
      subscription: { include: { user: { select: { id: true, name: true, email: true } } } },
      assignedPod: true,
      payments: true,
      escalations: true,
      qaLogs: { include: { reviewer: { select: { name: true } } } },
    },
  });

  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  // Authorization check
  if (
    session.user.role === UserRole.CLIENT &&
    task.subscription.userId !== session.user.id
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (
    session.user.role === UserRole.OPERATOR &&
    task.operatorId !== session.user.id
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json(task);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await req.json();
  const { status, result, notes } = body;

  const task = await prisma.task.findUnique({
    where: { id },
    include: { outcome: true, operator: true },
  });

  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  // Operator submits work for QA review
  if (status === TaskStatus.QA_REVIEW && session.user.role === UserRole.OPERATOR) {
    if (task.operatorId !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const validation = await validateTaskCompletion(id);
    if (!validation.valid) {
      return NextResponse.json({ error: "Validation failed", details: validation.errors }, { status: 400 });
    }

    const updatedTask = await prisma.task.update({
      where: { id },
      data: {
        status: TaskStatus.QA_REVIEW,
        result: result || task.result,
      },
    });

    // Notify QA reviewers
    await addJob("notifications", "notify-admin", {
      eventTrigger: "qa_required",
      variables: {
        taskName: task.outcome?.name ?? "Unnamed Task",
        taskId: task.id,
        operatorName: session.user.name || "Operator",
        appUrl: process.env.NEXT_PUBLIC_APP_URL,
      },
    });

    return NextResponse.json(updatedTask);
  }

  // QA reviewer decision
  if ((status === "approved" || status === "rejected") && session.user.role === UserRole.QA_REVIEWER) {
    const decision = status as "approved" | "rejected";
    const result = await addJob("qaReview", "process-qa-decision", {
      taskId: id,
      decision,
      reviewerId: session.user.id,
      notes,
    });

    return NextResponse.json({ message: "QA decision queued", jobId: result.id });
  }

  return NextResponse.json({ error: "Invalid operation" }, { status: 400 });
}
