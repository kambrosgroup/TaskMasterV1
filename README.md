# Task Master

A unified task orchestration platform built with Next.js, PostgreSQL, and BullMQ.

## Overview

Task Master replaces fragmented no-code integrations (Webflow, Airtable, Make.com, Memberstack, Slack) with a single unified codebase. It provides:

- **Client Portal** — Browse outcomes, manage subscriptions, track tasks
- **Operator Dashboard** — View assigned tasks, submit work, see AI suggestions
- **QA Review Portal** — Review operator submissions, approve/reject
- **Admin Panel** — Manage users, pods, outcomes, escalations, analytics
- **Automation Engine** — 5 core flows powered by BullMQ workers
- **AI Integration** — OpenAI-powered routing, drafting, research, and assist
- **Payment Processing** — Stripe integration for subscriptions and payment release
- **Notification System** — In-app notifications + email via Resend

## Quick Start

```bash
# Start PostgreSQL + Redis
docker-compose up -d

# Install dependencies
npm install

# Configure environment
cp .env.example .env

# Generate Prisma client and run migrations
npm run db:generate
npm run db:migrate

# Seed database with demo data
npm run db:seed

# Start workers (separate terminal)
npm run worker

# Start dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Demo Accounts

All accounts use password: `password123`

- `admin@taskmaster.com` — Admin
- `operator1@taskmaster.com` — Operator (Demand Gen)
- `operator2@taskmaster.com` — Operator (Fin Ops)
- `operator3@taskmaster.com` — Operator (Rev Ops)
- `qa@taskmaster.com` — QA Reviewer
- `client@taskmaster.com` — Client
- `designer@taskmaster.com` — Outcome Designer

## Documentation

- [Architecture](docs/architecture.md)
- [Setup Guide](docs/setup.md)
- [API Reference](docs/api-reference.md)

## Scripts

- `npm run dev` — Start Next.js dev server
- `npm run build` — Build for production
- `npm run worker` — Start BullMQ workers
- `npm run db:generate` — Generate Prisma client
- `npm run db:migrate` — Run database migrations
- `npm run db:seed` — Seed database
- `npm run db:studio` — Open Prisma Studio
- `npm test` — Run unit tests
- `npm run test:e2e` — Run E2E tests

## License

Private — for Task Master project use only.
