/**
 * Task Master - Real-World Case Study
 *
 * Scenario: "AI-Powered Demand Generation Campaign for a SaaS Startup"
 *
 * A fictional SaaS startup (CloudFlow Inc.) subscribes to the
 * "AI-Powered Demand Generation Campaign" outcome. The system:
 * 1. Computes a dynamic price based on demand, complexity, and urgency.
 * 2. Assigns the task to a specialized pod.
 * 3. Routes the task through the AI draft → human review path.
 * 4. Records QA approval and releases payment.
 * 5. Demonstrates refund-as-credit for a disputed task.
 * 6. Shows self-improving AI prompt feedback loop.
 *
 * Run with: npx tsx prisma/case-study.ts
 */

import { PrismaClient, UserRole, TaskCategory, SubscriptionStatus, PaymentStatus, TaskStatus } from "@/generated/prisma";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import bcrypt from "bcryptjs";
import { env } from "@/lib/env";
import { createOrUpdatePriceConfig, computeDynamicPrice } from "@/services/pricing";
import { createSubscriptionAndTask } from "@/services/subscription";
import { routeTask, runAiAssistForTask } from "@/services/task-router";
import { processQaDecision, validateTaskCompletion } from "@/services/qa-validation";
import { refundPaymentAsCredit, getCreditBalance } from "@/services/credits";
import { ensureDefaultPrompts, recordPromptFeedback } from "@/services/ai-prompts";

const pool = new Pool({ connectionString: env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const passwordHash = await bcrypt.hash("password123", 12);

async function main() {
  console.log("\n📊 Task Master - Real-World Case Study");
  console.log("Scenario: AI-Powered Demand Generation Campaign for CloudFlow Inc.\n");

  // ── Step 1: Ensure default AI prompts exist ──
  await ensureDefaultPrompts();
  console.log("✓ Default AI prompts seeded");

  // ── Step 2: Create personas ──
  const client = await prisma.user.upsert({
    where: { email: "cloudflow@example.com" },
    update: {},
    create: {
      email: "cloudflow@example.com",
      name: "CloudFlow Inc. (SaaS Startup)",
      role: UserRole.CLIENT,
      passwordHash,
      profile: {
        company: "CloudFlow Inc.",
        industry: "SaaS",
        website: "https://cloudflow.example.com",
        phone: "+1-555-0300",
      },
    },
  });

  const operator = await prisma.user.upsert({
    where: { email: "demandgen.operator@taskmaster.com" },
    update: {},
    create: {
      email: "demandgen.operator@taskmaster.com",
      name: "Alex DemandGen Operator",
      role: UserRole.OPERATOR,
      passwordHash,
      profile: { skills: ["demand_gen", "creative", "seo"], experience: "5 years" },
    },
  });

  const qaReviewer = await prisma.user.upsert({
    where: { email: "qa.demandgen@taskmaster.com" },
    update: {},
    create: {
      email: "qa.demandgen@taskmaster.com",
      name: "Jordan QA Reviewer",
      role: UserRole.QA_REVIEWER,
      passwordHash,
      profile: { department: "Quality Assurance" },
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "admin@taskmaster.com" },
    update: {},
    create: {
      email: "admin@taskmaster.com",
      name: "System Admin",
      role: UserRole.ADMIN,
      passwordHash,
    },
  });

  console.log("✓ Case study personas created");

  // ── Step 3: Create outcome with dynamic pricing ──
  const outcome = await prisma.outcome.upsert({
    where: { name: "AI-Powered Demand Generation Campaign" },
    update: {},
    create: {
      name: "AI-Powered Demand Generation Campaign",
      category: TaskCategory.DEMAND_GEN,
      price: 750.0,
      slaDays: 3,
      description:
        "End-to-end demand generation campaign including ICP definition, messaging framework, channel strategy, and 5 pieces of SEO-optimized content.",
      requiredFields: {
        targetICP: "string",
        primaryValueProp: "string",
        contentFormats: "string[]",
        campaignGoals: "string",
        budgetRange: "string",
      },
    },
  });

  await createOrUpdatePriceConfig(outcome.id, {
    basePrice: 750,
    minPrice: 600,
    maxPrice: 1200,
    isDynamic: true,
    demandMultiplier: 1.5,
    complexityMultiplier: 1.4,
    urgencyMultiplier: 1.5,
    rules: { weekendPremium: true },
    updatedBy: admin.id,
  });

  console.log("✓ Outcome and dynamic pricing configured");

  // ── Step 4: Create pod and assign operator ──
  const pod = await prisma.pod.upsert({
    where: { name: "CloudFlow Demand Gen Pod" },
    update: {},
    create: {
      name: "CloudFlow Demand Gen Pod",
      operatorId: operator.id,
      maxLoad: 8,
      currentLoad: 0,
    },
  });

  await prisma.pod.update({
    where: { id: pod.id },
    data: { specializations: { connect: { id: outcome.id } } },
  });

  await prisma.user.update({
    where: { id: operator.id },
    data: { podAssignmentId: pod.id },
  });

  console.log("✓ Pod assigned with specialization");

  // ── Step 5: Simulate market conditions and compute dynamic price ──
  const computedPrice = await computeDynamicPrice({
    outcomeId: outcome.id,
    requiredFields: outcome.requiredFields as Record<string, unknown>,
    daysUntilDeadline: 2,
    queueDepth: 4,
    activeSubscriptions: 10,
  });

  console.log("\n💰 Dynamic Pricing Calculation:");
  console.log(`  Base price:        $${computedPrice.basePrice.toFixed(2)}`);
  console.log(`  Demand multiplier: ${computedPrice.demandMultiplier.toFixed(2)}`);
  console.log(`  Complexity mult.:  ${computedPrice.complexityMultiplier.toFixed(2)}`);
  console.log(`  Urgency mult.:     ${computedPrice.urgencyMultiplier.toFixed(2)}`);
  console.log(`  Applied rules:     ${computedPrice.appliedRules.join(", ") || "none"}`);
  console.log(`  Final price:       $${computedPrice.finalPrice.toFixed(2)}`);

  // ── Step 6: Create subscription and task ──
  const { subscription, task } = await createSubscriptionAndTask({
    userId: client.id,
    outcomeId: outcome.id,
  });

  const payment = await prisma.payment.findFirst({
    where: { subscriptionId: subscription.id },
  });

  console.log("\n📝 Subscription & Task Created:");
  console.log(`  Subscription ID: ${subscription.id}`);
  console.log(`  Task ID:         ${task.id}`);
  console.log(`  Payment amount:  $${Number(payment?.amount ?? 0).toFixed(2)}`);
  console.log(`  SLA deadline:    ${task.slaDeadline.toISOString()}`);

  // ── Step 7: Route task (AI draft → human review) ──
  const routeResult = await routeTask(task.id);
  console.log(`\n🤖 Task routed: ${routeResult.path} → ${routeResult.status}`);

  const updatedTask = await prisma.task.findUnique({
    where: { id: task.id },
    include: { outcome: true },
  });

  if (updatedTask?.aiSuggestions) {
    const suggestions = updatedTask.aiSuggestions as Record<string, unknown>;
    console.log(`  AI draft length: ${String(suggestions.draft ?? "").length} chars`);
    console.log(`  Prompt used:     ${suggestions.promptId ?? "unknown"}`);
  }

  // ── Step 8: Operator reviews and submits human work ──
  const humanWork = `
Campaign Name: CloudFlow Scale-Up Q3
Target ICP: B2B SaaS revenue operations teams at 50-500 employee companies
Primary Value Prop: Reduce revenue leakage by 30% with automated pipeline hygiene
Content Formats: 2 blog posts, 1 case study, 2 LinkedIn ads, 1 landing page
Campaign Goals: Generate 200 MQLs in 90 days
Budget Range: $15,000-$25,000
`;

  await prisma.task.update({
    where: { id: task.id },
    data: {
      result: {
        targetICP: "B2B SaaS revenue operations teams at 50-500 employee companies",
        primaryValueProp: "Reduce revenue leakage by 30% with automated pipeline hygiene",
        contentFormats: ["blog post", "case study", "LinkedIn ad", "landing page"],
        campaignGoals: "Generate 200 MQLs in 90 days",
        budgetRange: "$15,000-$25,000",
      },
      status: TaskStatus.QA_REVIEW,
    },
  });

  // AI assist validates operator work
  await runAiAssistForTask(task.id, humanWork);
  console.log("\n✓ Operator submitted work; AI assist validation completed");

  // ── Step 9: QA review and payment release ──
  const validation = await validateTaskCompletion(task.id);
  console.log(`\n🔍 QA Validation: ${validation.valid ? "PASSED" : "FAILED"}`);
  if (!validation.valid) console.log(`  Errors: ${validation.errors.join("; ")}`);

  const qaResult = await processQaDecision(task.id, "approved", qaReviewer.id, "Campaign strategy is comprehensive and meets all requirements.");
  console.log(`\n✅ QA approved. Task status: ${qaResult.status}`);
  console.log(`  Payment released: ${qaResult.paymentReleased}`);

  const releasedPayment = await prisma.payment.findUnique({
    where: { id: payment?.id },
  });
  console.log(`  Payment status:   ${releasedPayment?.status}`);

  // ── Step 10: Self-improving AI prompt feedback loop ──
  const promptId = (updatedTask?.aiSuggestions as Record<string, unknown> | null)?.promptId as string | undefined;
  if (promptId) {
    await recordPromptFeedback({
      promptId,
      taskId: task.id,
      rating: 5,
      wasHelpful: true,
      suggestions: "The draft was well-structured and saved significant operator time.",
      metadata: { source: "case_study", reviewerId: qaReviewer.id },
    });
    console.log("\n🧠 Prompt feedback recorded for self-improvement");
  }

  // ── Step 11: Refund-as-credit demonstration ──
  if (releasedPayment && releasedPayment.status === PaymentStatus.RELEASED) {
    // For the case study, we'll simulate a refund request by first marking it back to RELEASED
    // (in a real flow the payment would be captured before refund).
    const refundResult = await refundPaymentAsCredit(
      releasedPayment.id,
      "Client requested refund due to change in campaign scope; issued as platform credit.",
      admin.id
    );

    const creditBalance = await getCreditBalance(client.id);

    console.log("\n💳 Refund-as-Credit Demonstration:");
    console.log(`  Refunded payment: ${refundResult.payment.id}`);
    console.log(`  Credit issued:    $${Number(refundResult.credit.amount).toFixed(2)}`);
    console.log(`  Client balance:   $${creditBalance.toFixed(2)}`);
  }

  // ── Step 12: Generate case study report ──
  const finalTask = await prisma.task.findUnique({
    where: { id: task.id },
    include: { outcome: true, subscription: { include: { user: true } }, payments: true },
  });

  const auditLogs = await prisma.auditLog.findMany({
    where: { entityId: { in: [task.id, subscription.id, client.id] } },
    orderBy: { createdAt: "asc" },
    take: 20,
  });

  console.log("\n═══════════════════════════════════════════════════════════");
  console.log("                  CASE STUDY REPORT");
  console.log("═══════════════════════════════════════════════════════════");
  console.log(`Client:        ${finalTask?.subscription.user.name}`);
  console.log(`Outcome:       ${finalTask?.outcome?.name ?? "N/A"}`);
  console.log(`Final Price:   $${Number(finalTask?.payments[0]?.amount ?? 0).toFixed(2)}`);
  console.log(`Task Status:   ${finalTask?.status}`);
  console.log(`Completed At:  ${finalTask?.completedAt?.toISOString() ?? "N/A"}`);
  console.log(`Credit Balance:$${(await getCreditBalance(client.id)).toFixed(2)}`);
  console.log("\nAudit Trail:");
  for (const log of auditLogs) {
    console.log(`  [${log.createdAt.toISOString()}] ${log.action} on ${log.entityType}:${log.entityId.slice(0, 8)}`);
  }
  console.log("═══════════════════════════════════════════════════════════\n");

  console.log("✅ Case study complete!");
}

main()
  .catch((e) => {
    console.error("❌ Case study failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
