# Task Master - Architecture Overview

## Unified System Architecture

Task Master is built as a **single unified Next.js full-stack application** with only two external API dependencies:

- **Stripe** — Payment processing (unavoidable; requires PCI-compliant processor)
- **OpenAI** — AI/LLM capabilities

Everything else (frontend, backend, database, auth, automation, notifications, job queue) runs inside the application.

## Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Auth | Auth.js (NextAuth) with credentials provider |
| Payments | Stripe SDK |
| AI | OpenAI SDK |
| Job Queue | BullMQ + Redis |
| Email | Resend SDK |
| UI | Tailwind CSS |
| Testing | Jest + Playwright |
| Deployment | Docker |

## Data Flow

### 1. New Subscription Flow
```
Client subscribes to outcome
  → POST /api/subscriptions
  → createSubscriptionAndTask() service
  → Pod assignment (specialization + load balancing)
  → Task created + added to Queue
  → Pod load incremented
  → Task routing job queued (BullMQ)
  → Notification sent to operator
```

### 2. Task Routing (3 paths)
- **demand_gen / creative**: AI draft → operator review
- **fin_ops / legal**: Human work → AI assist → QA trigger
- **rev_ops / other**: AI research → human execution → QA

### 3. QA Completion
```
Operator submits task
  → PATCH /api/tasks/:id
  → validateTaskCompletion()
  → Task status → QA_REVIEW
  → QA reviewer notified
  → QA approves/rejects
  → If approved: task completed + payment released + client notified
  → If rejected: retry_count++ + rework + possible escalation
```

### 4. SLA Monitor (scheduled)
```
Admin triggers or cron runs
  → checkOverdueTasks()
  → Mark tasks overdue
  → Create escalations
  → Notify admin + operator
```

### 5. Billing Cycle (scheduled monthly)
```
Admin triggers or cron runs
  → runBillingCycle()
  → Create pending payments
  → Create Stripe invoice items
  → Notify clients
```

## Directory Structure

```
src/
  app/           # Next.js App Router pages + API routes
  lib/           # Shared utilities (prisma, auth, stripe, openai, queue, email, notifications)
  services/      # Business logic (task-router, qa-validation, sla-monitor, billing, etc.)
  workers/       # BullMQ worker processors
  types/         # TypeScript declarations
prisma/          # Prisma schema + seed script
docs/            # Documentation
docker-compose.yml
Dockerfile
```

## External Integrations

### Stripe
- Webhook endpoint: `/api/webhooks/stripe`
- Handles subscription lifecycle events
- Payment release on QA approval

### OpenAI
- `generateAiDraft()` — demand_gen/creative path
- `generateAiAssist()` — fin_ops/legal path
- `generateAiResearch()` — rev_ops/other path
- `analyzeEscalation()` — escalation severity analysis

## Security

- Role-based access control via middleware
- Password hashing with bcrypt
- Stripe webhook signature verification
- Input validation with Zod
- Audit logging on state transitions
