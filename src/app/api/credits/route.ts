import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getCreditBalance, getCreditLedger } from "@/services/credits";

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const includeLedger = searchParams.get("ledger") === "true";

  const [balance, ledger] = await Promise.all([
    getCreditBalance(session.user.id),
    includeLedger ? getCreditLedger(session.user.id) : Promise.resolve(null),
  ]);

  return NextResponse.json({ balance, ledger });
}
