import { NextResponse } from "next/server";
import { auth, requireRole } from "@/lib/auth";
import { refundPaymentAsCredit } from "@/services/credits";
import { z } from "zod";

const refundSchema = z.object({
  paymentId: z.string(),
  reason: z.string().min(1),
});

export async function POST(req: Request) {
  const session = await auth();
  requireRole(session, ["ADMIN"]);

  const body = await req.json();
  const parsed = refundSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues }, { status: 400 });
  }

  const { paymentId, reason } = parsed.data;
  const result = await refundPaymentAsCredit(paymentId, reason, session?.user?.id);

  return NextResponse.json({ result });
}
