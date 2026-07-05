# Task Master - Setup Guide

## Prerequisites

- Node.js 20+
- Docker + Docker Compose
- npm

## Local Development Setup

### 1. Start Infrastructure

```bash
docker-compose up -d
```

This starts PostgreSQL on port 5432 and Redis on port 6379.

### 2. Configure Environment

```bash
cp .env.example .env
```

Fill in your actual values for:
- `AUTH_SECRET` — generate with `openssl rand -base64 32`
- `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`
- `OPENAI_API_KEY`
- `RESEND_API_KEY`

For local development without real external services, you can leave Stripe/OpenAI/Resend keys as placeholders — the app will mock or skip those operations.

### 3. Install Dependencies

```bash
npm install
```

### 4. Generate Prisma Client & Run Migrations

```bash
npm run db:generate
npm run db:migrate
```

### 5. Seed Database

```bash
npm run db:seed
```

This creates demo accounts:
- `admin@taskmaster.com` / `password123`
- `operator1@taskmaster.com` / `password123`
- `qa@taskmaster.com` / `password123`
- `client@taskmaster.com` / `password123`
- `designer@taskmaster.com` / `password123`

### 6. Start Workers (in a separate terminal)

```bash
npm run worker
```

### 7. Start Next.js Dev Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Production Deployment

### Docker Build

```bash
docker build -t taskmaster .
```

### Environment Variables

Set all required environment variables in your production environment.

### Database Migrations

Run migrations on your production database:

```bash
npx prisma migrate deploy
```

### Worker Process

Run the worker process alongside the web server:

```bash
npm run worker
```

Or deploy as a separate container/service.

## Stripe Webhook Setup

1. In Stripe Dashboard, create a webhook endpoint pointing to `https://your-domain.com/api/webhooks/stripe`
2. Subscribe to events:
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_succeeded`
   - `invoice.payment_failed`
3. Copy the webhook signing secret to `STRIPE_WEBHOOK_SECRET`

## Scheduled Jobs

For production, set up cron or a scheduler to call:

- SLA Monitor: `POST /api/scheduler/trigger` with body `{ "job": "sla-monitor" }` every hour
- Billing Cycle: `POST /api/scheduler/trigger` with body `{ "job": "billing-cycle" }` monthly

You can also trigger these manually from the Admin Dashboard.
