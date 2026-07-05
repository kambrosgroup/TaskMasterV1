import { PrismaClient, UserRole, TaskCategory, SubscriptionStatus } from "@/generated/prisma";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import bcrypt from "bcryptjs";

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("🌱 Seeding database...");

  const passwordHash = await bcrypt.hash("password123", 12);

  const admin = await prisma.user.upsert({
    where: { email: "admin@taskmaster.com" },
    update: {},
    create: {
      email: "admin@taskmaster.com",
      name: "System Admin",
      role: UserRole.ADMIN,
      passwordHash,
      profile: { phone: "+1-555-0100" },
    },
  });

  const operator1 = await prisma.user.upsert({
    where: { email: "operator1@taskmaster.com" },
    update: {},
    create: {
      email: "operator1@taskmaster.com",
      name: "John Operator",
      role: UserRole.OPERATOR,
      passwordHash,
      profile: { phone: "+1-555-0101", skills: ["demand_gen", "creative"] },
    },
  });

  const operator2 = await prisma.user.upsert({
    where: { email: "operator2@taskmaster.com" },
    update: {},
    create: {
      email: "operator2@taskmaster.com",
      name: "Sarah Operator",
      role: UserRole.OPERATOR,
      passwordHash,
      profile: { phone: "+1-555-0102", skills: ["fin_ops", "legal"] },
    },
  });

  const operator3 = await prisma.user.upsert({
    where: { email: "operator3@taskmaster.com" },
    update: {},
    create: {
      email: "operator3@taskmaster.com",
      name: "Mike Operator",
      role: UserRole.OPERATOR,
      passwordHash,
      profile: { phone: "+1-555-0103", skills: ["rev_ops", "other"] },
    },
  });

  const qaReviewer = await prisma.user.upsert({
    where: { email: "qa@taskmaster.com" },
    update: {},
    create: {
      email: "qa@taskmaster.com",
      name: "QA Reviewer",
      role: UserRole.QA_REVIEWER,
      passwordHash,
      profile: { phone: "+1-555-0104" },
    },
  });

  const client = await prisma.user.upsert({
    where: { email: "client@taskmaster.com" },
    update: {},
    create: {
      email: "client@taskmaster.com",
      name: "Acme Corp Client",
      role: UserRole.CLIENT,
      passwordHash,
      profile: { company: "Acme Corp", phone: "+1-555-0200" },
    },
  });

  const outcomeDesigner = await prisma.user.upsert({
    where: { email: "designer@taskmaster.com" },
    update: {},
    create: {
      email: "designer@taskmaster.com",
      name: "Outcome Designer",
      role: UserRole.OUTCOME_DESIGNER,
      passwordHash,
    },
  });

  console.log("  ✓ Users created");

  const outcomes = [
    {
      name: "SEO Content Generation",
      category: TaskCategory.DEMAND_GEN,
      price: 500,
      slaDays: 3,
      description: "AI-generated SEO-optimized content articles with human review and editing.",
      requiredFields: { targetKeyword: "string", wordCount: "number", tone: "string" },
    },
    {
      name: "Creative Ad Copy",
      category: TaskCategory.CREATIVE,
      price: 350,
      slaDays: 2,
      description: "AI-drafted advertising copy with creative operator review and refinement.",
      requiredFields: { platform: "string", product: "string", audience: "string" },
    },
    {
      name: "Financial Report Analysis",
      category: TaskCategory.FIN_OPS,
      price: 800,
      slaDays: 5,
      description: "Human-first financial report analysis with AI assist for validation.",
      requiredFields: { reportType: "string", fiscalPeriod: "string" },
    },
    {
      name: "Legal Document Review",
      category: TaskCategory.LEGAL,
      price: 1200,
      slaDays: 7,
      description: "Human-first legal document review with AI assist for compliance checking.",
      requiredFields: { documentType: "string", jurisdiction: "string" },
    },
    {
      name: "Revenue Operations Audit",
      category: TaskCategory.REV_OPS,
      price: 1000,
      slaDays: 5,
      description: "AI research-driven revenue operations audit with human execution.",
      requiredFields: { auditScope: "string", timeframe: "string" },
    },
    {
      name: "Market Research Report",
      category: TaskCategory.OTHER,
      price: 600,
      slaDays: 4,
      description: "AI research with human execution for comprehensive market analysis.",
      requiredFields: { market: "string", competitors: "string[]" },
    },
  ];

  const createdOutcomes = [];
  for (const outcome of outcomes) {
    const created = await prisma.outcome.upsert({
      where: { name: outcome.name },
      update: {},
      create: outcome,
    });
    createdOutcomes.push(created);
  }
  console.log("  ✓ Outcomes created");

  const pod1 = await prisma.pod.upsert({
    where: { name: "Demand Gen Pod" },
    update: {},
    create: {
      name: "Demand Gen Pod",
      operatorId: operator1.id,
      maxLoad: 10,
      currentLoad: 0,
    },
  });

  const pod2 = await prisma.pod.upsert({
    where: { name: "Fin Ops Pod" },
    update: {},
    create: {
      name: "Fin Ops Pod",
      operatorId: operator2.id,
      maxLoad: 8,
      currentLoad: 0,
    },
  });

  const pod3 = await prisma.pod.upsert({
    where: { name: "Rev Ops Pod" },
    update: {},
    create: {
      name: "Rev Ops Pod",
      operatorId: operator3.id,
      maxLoad: 12,
      currentLoad: 0,
    },
  });

  await prisma.pod.update({
    where: { id: pod1.id },
    data: { specializations: { connect: [{ name: "SEO Content Generation" }, { name: "Creative Ad Copy" }] } },
  });
  await prisma.pod.update({
    where: { id: pod2.id },
    data: { specializations: { connect: [{ name: "Financial Report Analysis" }, { name: "Legal Document Review" }] } },
  });
  await prisma.pod.update({
    where: { id: pod3.id },
    data: { specializations: { connect: [{ name: "Revenue Operations Audit" }, { name: "Market Research Report" }] } },
  });

  await prisma.user.update({ where: { id: operator1.id }, data: { podAssignmentId: pod1.id } });
  await prisma.user.update({ where: { id: operator2.id }, data: { podAssignmentId: pod2.id } });
  await prisma.user.update({ where: { id: operator3.id }, data: { podAssignmentId: pod3.id } });

  console.log("  ✓ Pods created with specializations");

  await prisma.operator.upsert({
    where: { userId: operator1.id },
    update: {},
    create: {
      userId: operator1.id,
      certifications: { demand_gen: true, creative: true },
      shiftSchedule: { start: "09:00", end: "17:00", timezone: "America/New_York" },
      performanceMetrics: { tasksCompleted: 0, avgRating: 0, onTimeRate: 100 },
    },
  });

  await prisma.operator.upsert({
    where: { userId: operator2.id },
    update: {},
    create: {
      userId: operator2.id,
      certifications: { fin_ops: true, legal: true },
      shiftSchedule: { start: "09:00", end: "17:00", timezone: "America/New_York" },
      performanceMetrics: { tasksCompleted: 0, avgRating: 0, onTimeRate: 100 },
    },
  });

  await prisma.operator.upsert({
    where: { userId: operator3.id },
    update: {},
    create: {
      userId: operator3.id,
      certifications: { rev_ops: true, other: true },
      shiftSchedule: { start: "09:00", end: "17:00", timezone: "America/New_York" },
      performanceMetrics: { tasksCompleted: 0, avgRating: 0, onTimeRate: 100 },
    },
  });

  console.log("  ✓ Operator profiles created");

  const templates = [
    {
      eventTrigger: "task_assigned",
      subject: "New Task Assigned: {{taskName}}",
      body: "You have been assigned a new task. Please review and begin work.\n\nTask: {{taskName}}\nSLA Deadline: {{slaDeadline}}\n\nView in dashboard: {{appUrl}}/operator/tasks/{{taskId}}",
      recipientRole: UserRole.OPERATOR,
    },
    {
      eventTrigger: "task_completed",
      subject: "Task Completed: {{taskName}}",
      body: "Your task has been completed successfully.\n\nTask: {{taskName}}\nCompleted: {{completedAt}}\n\nView details: {{appUrl}}/portal/tasks/{{taskId}}",
      recipientRole: UserRole.CLIENT,
    },
    {
      eventTrigger: "task_rework",
      subject: "Rework Required: {{taskName}}",
      body: "QA review has requested rework on your task.\n\nTask: {{taskName}}\nNotes: {{qaNotes}}\nRetry count: {{retryCount}}\n\nView in dashboard: {{appUrl}}/operator/tasks/{{taskId}}",
      recipientRole: UserRole.OPERATOR,
    },
    {
      eventTrigger: "qa_required",
      subject: "QA Review Required: {{taskName}}",
      body: "A task is ready for QA review.\n\nTask: {{taskName}}\nOperator: {{operatorName}}\n\nReview now: {{appUrl}}/qa/tasks/{{taskId}}",
      recipientRole: UserRole.QA_REVIEWER,
    },
    {
      eventTrigger: "sla_breached",
      subject: "SLA BREACH: {{taskName}}",
      body: "A task has breached its SLA deadline.\n\nTask: {{taskName}}\nDeadline: {{slaDeadline}}\nOperator: {{operatorName}}\n\nEscalation required.",
      recipientRole: UserRole.ADMIN,
    },
    {
      eventTrigger: "payment_released",
      subject: "Payment Released: {{amount}}",
      body: "Payment has been released for your completed task.\n\nAmount: {{amount}}\nTask: {{taskName}}\n\nView payment history: {{appUrl}}/portal/payments",
      recipientRole: UserRole.CLIENT,
    },
    {
      eventTrigger: "subscription_created",
      subject: "Subscription Activated: {{outcomeName}}",
      body: "Your subscription has been activated.\n\nOutcome: {{outcomeName}}\nPrice: {{price}}\nSLA: {{slaDays}} days\n\nView subscription: {{appUrl}}/portal/subscriptions",
      recipientRole: UserRole.CLIENT,
    },
    {
      eventTrigger: "billing_invoice",
      subject: "Monthly Invoice - Task Master",
      body: "Your monthly billing summary is ready.\n\nTotal: {{totalAmount}}\nPeriod: {{billingPeriod}}\n\nView invoice: {{appUrl}}/portal/billing",
      recipientRole: UserRole.CLIENT,
    },
    {
      eventTrigger: "escalation_created",
      subject: "Escalation: {{escalationType}} - {{severity}}",
      body: "An escalation has been created.\n\nType: {{escalationType}}\nSeverity: {{severity}}\nTask: {{taskName}}\n\nReview: {{appUrl}}/admin/escalations",
      recipientRole: UserRole.ADMIN,
    },
  ];

  for (const template of templates) {
    await prisma.notificationTemplate.upsert({
      where: { eventTrigger: template.eventTrigger },
      update: {},
      create: template,
    });
  }
  console.log("  ✓ Notification templates created");

  const subscription = await prisma.subscription.create({
    data: {
      userId: client.id,
      outcomeId: createdOutcomes[0].id,
      status: SubscriptionStatus.ACTIVE,
    },
  });

  const slaDeadline = new Date();
  slaDeadline.setDate(slaDeadline.getDate() + createdOutcomes[0].slaDays);

  await prisma.task.create({
    data: {
      subscriptionId: subscription.id,
      outcomeId: createdOutcomes[0].id,
      assignedPodId: pod1.id,
      operatorId: operator1.id,
      slaDeadline,
      status: "ASSIGNED",
    },
  });

  console.log("  ✓ Sample subscription and task created");

  console.log("\n✅ Seed complete!");
  console.log("\nTest accounts (password: password123):");
  console.log("  Admin:      admin@taskmaster.com");
  console.log("  Operator:   operator1@taskmaster.com");
  console.log("  QA:         qa@taskmaster.com");
  console.log("  Client:     client@taskmaster.com");
  console.log("  Designer:   designer@taskmaster.com");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
