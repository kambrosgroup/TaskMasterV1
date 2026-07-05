import { NextResponse } from "next/server";
import { auth, requireRole } from "@/lib/auth";
import { issueCredit } from "@/services/credits";
import { z } from "zod";

const issueCreditSchema = z.object({
  userId: z.string(),
  amount: z.number().positive(),
  type: z.enum(["REFUND", "BONUS", "COMPENSATION", "ADJUSTMENT"]),
  reason: z.string().min(1),
  paymentId: z.string().optional(),
  expiresAt: z.string().datetime().optional(),
});

export async function POST(req: Request) {
  const session = await auth();
  requireRole(session, ["ADMIN"]);

  const body = await req.json();
  const parsed = issueCreditSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues }, { status: 400 });
  }

  const credit = await issueCredit({
    ...parsed.data,
    expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : undefined,
    issuedBy: session?.user?.id,
  });

  return NextResponse.json({ credit });
}
