import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { addJob } from "@/lib/queue";
import { UserRole } from "@/generated/prisma";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user || session.user.role !== UserRole.ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const { job } = body;

  try {
    switch (job) {
      case "sla-monitor":
        await addJob("slaMonitor", "check-overdue", {});
        await addJob("slaMonitor", "check-at-risk", {});
        return NextResponse.json({ message: "SLA monitor jobs queued" });

      case "billing-cycle":
        await addJob("billingCycle", "run-billing-cycle", {});
        return NextResponse.json({ message: "Billing cycle job queued" });

      default:
        return NextResponse.json({ error: "Unknown job" }, { status: 400 });
    }
  } catch (error) {
    console.error("Failed to trigger scheduler job:", error);
    return NextResponse.json({ error: "Failed to queue job" }, { status: 500 });
  }
}
