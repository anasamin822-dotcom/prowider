# Prowider

Lead generation and automatic lead distribution, built for the Book My Packers Full Stack Developer internship assessment.

A customer submits one enquiry. Prowider validates it, stores it, and hands it to exactly three eligible providers under fixed rules, a monthly quota of ten leads each and a persistent rotation. Provider dashboards update on their own, a payment webhook can reset a provider's quota, and a failed notification never loses a lead.

- Live demo: https://prowider-one.vercel.app
- Enquiry form: https://prowider-one.vercel.app/request-service
- Provider dashboard: https://prowider-one.vercel.app/dashboard
- Test tools (passcode protected): https://prowider-one.vercel.app/test-tools

## Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js 15 (App Router), React 19, hand-written CSS | Server components read the database directly; no client-side data fetching for the dashboard |
| Backend | Next.js route handlers | Same deployable, no separate service to keep alive |
| Database | PostgreSQL 18 (Neon, free tier) | Real database, real transactions, real constraints |
| Data access | `pg` with SQL | Transactions, advisory locks and `ON CONFLICT` are the point of this exercise; an ORM would hide them |
| Realtime | Server-sent events with a polling fallback | Works on serverless hosting, unlike a long-lived WebSocket server |

No SQLite, no in-memory storage, no JSON files.

## Run locally

```bash
git clone https://github.com/anasamin822-dotcom/prowider.git
cd prowider
npm install

cp .env.example .env.local
# fill DATABASE_URL, PAYMENT_WEBHOOK_SECRET, TEST_TOOLS_TOKEN

npm run db:setup # applies db/schema.sql then db/seed.sql
npm run dev # http://localhost:3000
```

`npm run db:setup` is idempotent: it creates the schema, then seeds three services, eight providers (quota 10 each), the allocation rules, the allocation pools and the rotation cursors.

## Deploy

1. Create a Postgres database (Neon, Supabase, RDS — anything reachable from the host). Use the pooled connection string on serverless.
2. Set `DATABASE_URL`, `PAYMENT_WEBHOOK_SECRET`, `TEST_TOOLS_TOKEN` in the host's environment.
3. `vercel deploy --prod` (or import the repo in Vercel). `vercel.json` pins the functions to `sin1` so the app runs next to the database; change the region if your database lives elsewhere.
4. Run `npm run db:setup` once against the production database.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/leads` | Create an enquiry and allocate it. `409` when the same mobile already has an enquiry for that service. |
| GET | `/api/leads` | List enquiries (`q`, `serviceId`, `page`, `pageSize`). |
| GET | `/api/providers` | Every provider with services, quota and leads received. |
| GET | `/api/providers/:id/leads` | Leads received by one provider. |
| POST | `/api/subscribe` | Create a pending subscription payment for a provider. |
| POST | `/api/webhook/payment-success` | Signed payment callback. Activates the subscription and resets the quota once per event. |
| GET | `/api/stream` | Server-sent events used by the dashboard. |
| GET | `/api/health` | Liveness plus row counts. |
| POST | `/api/test/leads` | Protected: generate 1, 10 or 20 leads (fired together). |
| POST | `/api/test/webhook` | Protected: simulate success, failure, duplicate delivery and a bad signature. |
| POST | `/api/test/retry` | Protected: retry failed or pending notifications. |
| POST | `/api/test/providers` | Protected: block/unblock a provider's notifications, deactivate a provider. |
| GET | `/api/test/state` | Protected: quotas, pending allocations, failed notifications. |

Full request and response shapes: [docs/api.md](docs/api.md).

## How it works

- [Allocation rules and the rotation](docs/allocation.md)
- [Concurrency and database safety](docs/concurrency.md)
- [Webhook security and idempotency](docs/webhook.md)
- [Database design](docs/database.md)
- [Testing](docs/testing.md)

## The three services

| Service | Mandatory providers | Remaining seats |
|---|---|---|
| Service 1 | Provider 1 | two of Provider 2, 3, 4 |
| Service 2 | Provider 5 | two of Provider 6, 7, 8 |
| Service 3 | Provider 1 and Provider 4 | one of Provider 2, 3, 5, 6, 7, 8 |

The rules live in the `allocation_rules` and `allocation_pools` tables, not in code, so restarting the app cannot change them.

## Screens

- `/request-service` — public enquiry form, with the duplicate rule explained.
- `/dashboard` — all eight providers in one view: services, quota bar, leads received, plus a searchable, filterable, paginated table of every enquiry.
- `/test-tools` — passcode-protected panel for concurrency, payment and notification tests.

## Environment variables

| Name | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `PAYMENT_WEBHOOK_SECRET` | HMAC-SHA256 secret shared with the payment gateway |
| `TEST_TOOLS_TOKEN` | Passcode for `/test-tools` and `/api/test/*` |
| `SIMULATE_NOTIFICATION_FAILURE` | Optional. `true` makes every notification fail, for the retry demo |

## Evaluation access

- `/test-tools` passcode: `prowider-test-2026` (the same value as the `x-test-token` header for `/api/test/*`).
- `/test-tools` signs its own webhook calls with `PAYMENT_WEBHOOK_SECRET`, so the success, failure, duplicate and bad-signature cases can all be run from the panel.
