import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import type { Prisma } from "@/generated/prisma";

/**
 * Platform Credit & Refund System
 *
 * Refunds are issued as platform credit rather than cash reversals.
 * Credits are tracked as a ledger: each row records the amount issued,
 * remaining balance, and status. This supports partial usage, expiry,
 * and full auditability for SOC 2 Type II controls.
 */

export interface CreditIssueInput {
  userId: string;
  amount: number;
  type: "REFUND" | "BONUS" | "COMPENSATION" | "ADJUSTMENT";
  reason: string;
  paymentId?: string;
  expiresAt?: Date;
  issuedBy?: string;
}

export interface CreditApplyInput {
  userId: string;
  amount: number;
  reason: string;
  referenceId?: string;
  appliedBy?: string;
}

export async function getCreditBalance(userId: string): Promise<number> {
  const result = await prisma.credit.aggregate({
    where: {
      userId,
      status: "ACTIVE",
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    _sum: { balance: true },
  });

  return Number(result._sum.balance ?? 0);
}

export async function getCreditLedger(userId: string) {
  return prisma.credit.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { payment: { select: { id: true, amount: true, status: true } } },
  });
}

export async function issueCredit(input: CreditIssueInput) {
  const credit = await prisma.credit.create({
    data: {
      userId: input.userId,
      paymentId: input.paymentId,
      amount: input.amount,
      balance: input.amount,
      type: input.type,
      status: "ACTIVE",
      reason: input.reason,
      expiresAt: input.expiresAt,
    },
  });

  await logAudit({
    userId: input.issuedBy,
    action: "CREDIT_ISSUED",
    entityType: "CREDIT",
    entityId: credit.id,
    metadata: {
      userId: input.userId,
      amount: input.amount,
      type: input.type,
      reason: input.reason,
      paymentId: input.paymentId,
    } as Record<string, unknown>,
  });

  return credit;
}

export async function refundPaymentAsCredit(
  paymentId: string,
  reason: string,
  issuedBy?: string
) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { subscription: { include: { user: true } } },
  });

  if (!payment) {
    throw new Error(`Payment not found: ${paymentId}`);
  }

  if (payment.status !== "RELEASED" && payment.status !== "HELD") {
    throw new Error(`Payment ${paymentId} cannot be refunded (status: ${payment.status})`);
  }

  const userId = payment.subscription.userId;
  const amount = Number(payment.amount);

  return prisma.$transaction(async (tx) => {
    const updatedPayment = await tx.payment.update({
      where: { id: paymentId },
      data: { status: "REFUNDED" },
    });

    const credit = await tx.credit.create({
      data: {
        userId,
        paymentId,
        amount,
        balance: amount,
        type: "REFUND",
        status: "ACTIVE",
        reason,
      },
    });

    await logAudit({
      userId: issuedBy,
      action: "PAYMENT_REFUNDED",
      entityType: "PAYMENT",
      entityId: paymentId,
      metadata: { creditId: credit.id, amount, reason, userId } as Record<string, unknown>,
    });

    return { payment: updatedPayment, credit };
  });
}

export async function applyCredit(input: CreditApplyInput) {
  const balance = await getCreditBalance(input.userId);
  if (balance < input.amount) {
    throw new Error(
      `Insufficient credit balance: ${balance} available, ${input.amount} requested`
    );
  }

  const activeCredits = await prisma.credit.findMany({
    where: {
      userId: input.userId,
      status: "ACTIVE",
      balance: { gt: 0 },
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    orderBy: { createdAt: "asc" }, // FIFO
  });

  let remaining = input.amount;
  const appliedCredits: { creditId: string; amount: number }[] = [];

  await prisma.$transaction(async (tx) => {
    for (const credit of activeCredits) {
      if (remaining <= 0) break;

      const applyAmount = Math.min(remaining, Number(credit.balance));
      const newBalance = Number(credit.balance) - applyAmount;

      await tx.credit.update({
        where: { id: credit.id },
        data: {
          balance: newBalance,
          status: newBalance <= 0 ? "USED" : "ACTIVE",
        },
      });

      appliedCredits.push({ creditId: credit.id, amount: applyAmount });
      remaining -= applyAmount;
    }

    await logAudit({
      userId: input.appliedBy,
      action: "CREDIT_APPLIED",
      entityType: "CREDIT",
      entityId: input.userId,
      metadata: {
        amount: input.amount,
        reason: input.reason,
        referenceId: input.referenceId,
        appliedCredits,
      } as Record<string, unknown>,
    });
  });

  return { appliedAmount: input.amount, appliedCredits };
}

export async function expireCredits(): Promise<number> {
  const result = await prisma.credit.updateMany({
    where: {
      status: "ACTIVE",
      expiresAt: { lt: new Date() },
    },
    data: { status: "EXPIRED" },
  });

  if (result.count > 0) {
    await logAudit({
      action: "SYSTEM_ALERT",
      entityType: "CREDIT",
      entityId: "batch-expire",
      metadata: { expiredCount: result.count } as Record<string, unknown>,
    });
  }

  return result.count;
}
