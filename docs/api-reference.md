# Task Master - API Reference

## Authentication

All API routes (except `/api/auth/*`) require authentication via NextAuth session cookie.

## API Routes

### Auth
- `GET/POST /api/auth/[...nextauth]` — NextAuth endpoints

### Subscriptions
- `GET /api/subscriptions` — List current user's subscriptions
- `POST /api/subscriptions` — Create new subscription (body: `{ outcomeId }`)

### Tasks
- `GET /api/tasks` — List tasks (role-filtered)
  - Query params: `status`, `assignedToMe`
- `GET /api/tasks/:id` — Get task details
- `PATCH /api/tasks/:id` — Update task status
  - Operator: `{ status: "QA_REVIEW", result }`
  - QA: `{ status: "approved" | "rejected", notes }`

### Outcomes
- `GET /api/outcomes` — List active outcomes

### Notifications
- `GET /api/notifications` — Get notifications + unread count
- `PATCH /api/notifications` — Mark notification(s) as read

### Admin
- `GET /api/admin/analytics` — Dashboard analytics
- `GET /api/admin/users` — List users
- `POST /api/admin/users` — Create user
- `GET /api/admin/pods` — List pods
- `POST /api/admin/pods` — Create pod
- `GET /api/admin/outcomes` — List all outcomes
- `POST /api/admin/outcomes` — Create outcome
- `GET /api/admin/escalations` — List escalations
- `PATCH /api/admin/escalations` — Resolve escalation

### Scheduler
- `POST /api/scheduler/trigger` — Trigger automation job
  - Body: `{ "job": "sla-monitor" | "billing-cycle" }`

### Webhooks
- `POST /api/webhooks/stripe` — Stripe webhook handler
