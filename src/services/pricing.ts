import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import type { Prisma } from "@/generated/prisma";

/**
 * Dynamic Pricing Engine
 *
 * Computes task prices based on:
 * - Base price from outcome
 * - Demand multiplier (queue depth / active subscriptions)
 * - Complexity multiplier (required fields, category)
 * - Urgency multiplier (SLA deadline proximity)
 *
 * This satisfies the blueprint requirement for competitive, market-aware
 * pricing while keeping bounds configurable per outcome.
 */

export interface PricingContext {
  outcomeId: string;
  requiredFields?: Record<string, unknown>;
  slaDays?: number;
  daysUntilDeadline?: number;
  queueDepth?: number;
  activeSubscriptions?: number;
}

export interface ComputedPrice {
  basePrice: number;
  finalPrice: number;
  minPrice: number;
  maxPrice: number;
  demandMultiplier: number;
  complexityMultiplier: number;
  urgencyMultiplier: number;
  appliedRules: string[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function computeComplexityMultiplier(requiredFields?: Record<string, unknown>, category?: string): number {
  let multiplier = 1.0;
  if (requiredFields) {
    const fieldCount = Object.keys(requiredFields).length;
    if (fieldCount > 10) multiplier += 0.25;
    else if (fieldCount > 5) multiplier += 0.15;
    else if (fieldCount > 2) multiplier += 0.05;
  }
  if (category === "LEGAL" || category === "FIN_OPS") multiplier += 0.2;
  if (category === "CREATIVE") multiplier += 0.1;
  return multiplier;
}

function computeUrgencyMultiplier(daysUntilDeadline?: number): number {
  if (daysUntilDeadline === undefined) return 1.0;
  if (daysUntilDeadline <= 1) return 1.5;
  if (daysUntilDeadline <= 3) return 1.2;
  if (daysUntilDeadline <= 7) return 1.05;
  return 1.0;
}

function computeDemandMultiplier(queueDepth = 0, activeSubscriptions = 0): number {
  if (activeSubscriptions === 0) return 1.0;
  const ratio = queueDepth / activeSubscriptions;
  if (ratio > 0.5) return 1.3;
  if (ratio > 0.25) return 1.15;
  if (ratio > 0.1) return 1.05;
  return 1.0;
}

export async function getPriceConfig(outcomeId: string) {
  return prisma.priceConfig.findUnique({
    where: { outcomeId },
  });
}

export async function createOrUpdatePriceConfig(
  outcomeId: string,
  data: {
    basePrice: number;
    minPrice: number;
    maxPrice: number;
    isDynamic?: boolean;
    demandMultiplier?: number;
    complexityMultiplier?: number;
    urgencyMultiplier?: number;
    rules?: Record<string, unknown>;
    updatedBy?: string;
  }
) {
  const existing = await prisma.priceConfig.findUnique({ where: { outcomeId } });

  const priceConfig = await prisma.priceConfig.upsert({
    where: { outcomeId },
    create: {
      outcomeId,
      basePrice: data.basePrice,
      minPrice: data.minPrice,
      maxPrice: data.maxPrice,
      isDynamic: data.isDynamic ?? false,
      demandMultiplier: data.demandMultiplier ?? 1.0,
      complexityMultiplier: data.complexityMultiplier ?? 1.0,
      urgencyMultiplier: data.urgencyMultiplier ?? 1.0,
      rules: (data.rules ?? {}) as Prisma.InputJsonValue,
      updatedBy: data.updatedBy,
    },
    update: {
      basePrice: data.basePrice,
      minPrice: data.minPrice,
      maxPrice: data.maxPrice,
      isDynamic: data.isDynamic ?? existing?.isDynamic ?? false,
      demandMultiplier: data.demandMultiplier ?? existing?.demandMultiplier ?? 1.0,
      complexityMultiplier: data.complexityMultiplier ?? existing?.complexityMultiplier ?? 1.0,
      urgencyMultiplier: data.urgencyMultiplier ?? existing?.urgencyMultiplier ?? 1.0,
      rules: (data.rules ?? existing?.rules ?? {}) as Prisma.InputJsonValue,
      updatedBy: data.updatedBy,
    },
  });

  await logAudit({
    userId: data.updatedBy,
    action: "PRICING_UPDATED",
    entityType: "PRICE_CONFIG",
    entityId: priceConfig.id,
    metadata: { outcomeId, ...data } as Record<string, unknown>,
  });

  return priceConfig;
}

export async function computeDynamicPrice(
  context: PricingContext,
  txClient?: Prisma.TransactionClient
): Promise<ComputedPrice> {
  const db = txClient ?? prisma;
  const outcome = await db.outcome.findUnique({
    where: { id: context.outcomeId },
    include: { priceConfig: true },
  });

  if (!outcome) {
    throw new Error(`Outcome not found: ${context.outcomeId}`);
  }

  const basePrice = Number(outcome.price);
  const config = outcome.priceConfig;

  const minPrice = config ? Number(config.minPrice) : basePrice * 0.8;
  const maxPrice = config ? Number(config.maxPrice) : basePrice * 1.5;

  const appliedRules: string[] = [];

  let demandMultiplier = 1.0;
  let complexityMultiplier = 1.0;
  let urgencyMultiplier = 1.0;

  if (config?.isDynamic) {
    demandMultiplier = clamp(
      computeDemandMultiplier(context.queueDepth, context.activeSubscriptions),
      1.0,
      Number(config.demandMultiplier) || 1.5
    );
    complexityMultiplier = clamp(
      computeComplexityMultiplier(context.requiredFields, outcome.category),
      1.0,
      Number(config.complexityMultiplier) || 1.5
    );
    urgencyMultiplier = clamp(
      computeUrgencyMultiplier(context.daysUntilDeadline),
      1.0,
      Number(config.urgencyMultiplier) || 1.5
    );

    if (demandMultiplier > 1.0) appliedRules.push("demand_surge");
    if (complexityMultiplier > 1.0) appliedRules.push("complexity_premium");
    if (urgencyMultiplier > 1.0) appliedRules.push("urgency_premium");

    // Apply custom rules from config if present
    if (config.rules && typeof config.rules === "object") {
      const rules = config.rules as Record<string, unknown>;
      if (rules.weekendPremium && context.daysUntilDeadline !== undefined && context.daysUntilDeadline <= 2) {
        demandMultiplier *= 1.1;
        appliedRules.push("weekend_premium");
      }
    }
  }

  const finalPrice = clamp(
    basePrice * demandMultiplier * complexityMultiplier * urgencyMultiplier,
    minPrice,
    maxPrice
  );

  return {
    basePrice,
    finalPrice,
    minPrice,
    maxPrice,
    demandMultiplier,
    complexityMultiplier,
    urgencyMultiplier,
    appliedRules,
  };
}

export async function getCurrentPriceForOutcome(
  outcomeId: string,
  txClient?: Prisma.TransactionClient
): Promise<number> {
  const db = txClient ?? prisma;
  const outcome = await db.outcome.findUnique({ where: { id: outcomeId } });
  if (!outcome) throw new Error(`Outcome not found: ${outcomeId}`);

  const activeSubscriptions = await db.subscription.count({
    where: { outcomeId, status: "ACTIVE" },
  });

  const queueDepth = await db.queue.count({
    where: { task: { outcomeId } },
  });

  const computed = await computeDynamicPrice(
    {
      outcomeId,
      queueDepth,
      activeSubscriptions,
    },
    txClient
  );

  return computed.finalPrice;
}
