# Prowider — setup, allocation, concurrency and webhook notes

**Assessment:** Book My Packers, Full Stack Developer internship — Prowider lead generation and automatic distribution system.
**Live demo:** https://prowider-one.vercel.app
**Repository:** https://github.com/anasamin822-dotcom/prowider

## 1. Setup instructions

### Local

```bash
git clone https://github.com/anasamin822-dotcom/prowider.git
cd prowider
npm install
cp .env.example .env.local        # fill DATABASE_URL, PAYMENT_WEBHOOK_SECRET, TEST_TOOLS_TOKEN
npm run db:setup                  # creates the schema, then seeds services, providers and rules
npm run dev                       # http://localhost:3000
```

`npm run db:setup` runs `db/schema.sql` and `db/seed.sql`. It is idempotent, so it can be run again safely. The seed creates the three services, the eight providers with a monthly quota of ten, which provider offers which service, the mandatory providers per service, the pool order and the rotation cursors.

### Deployment

1. Provision PostgreSQL (this build uses Neon, free tier, region ap-southeast-1).
2. Set `DATABASE_URL`, `PAYMENT_WEBHOOK_SECRET` and `TEST_TOOLS_TOKEN` in the host environment.
3. Deploy with `vercel deploy --prod`; `vercel.json` pins functions to `sin1` so the app runs beside the database.
4. Run `npm run db:setup` once against the production database.

### Database setup details

PostgreSQL 18, database `neondb`. The app connects with the pooled connection string over TLS. Eleven tables: `services`, `providers`, `provider_services`, `allocation_rules`, `allocation_pools`, `rotation_cursor`, `leads`, `lead_assignments`, `notification_events`, `payments`, `payment_events`. No SQLite, no JSON files, no in-memory storage.

## 2. Allocation algorithm

Every enquiry goes to exactly three providers. The rules are stored in the database, not in code:

| Service | Mandatory | Remaining seats |
|---|---|---|
| Service 1 | Provider 1 | two of Provider 2, 3, 4 |
| Service 2 | Provider 5 | two of Provider 6, 7, 8 |
| Service 3 | Provider 1 and Provider 4 | one of Provider 2, 3, 5, 6, 7, 8 |

For each enquiry the allocator:

1. loads the mandatory providers and checks each one is active and has quota left in the current period;
2. fills the remaining seats from the pool starting after the provider stored in `rotation_cursor`, wrapping around, skipping inactive providers and providers at quota;
3. if any mandatory provider is unavailable, or the pool cannot fill every remaining seat, it does **not** partially allocate: the lead is saved as `pending_allocation` with the reason recorded in `leads.pending_reason`;
4. otherwise it inserts all three assignments, marks the lead `allocated`, and moves the cursor to the last pool provider that received a seat.

The rotation cursor lives in the database, so fairness survives restarts and deploys. Quota usage is derived, not counted: `count(lead_assignments where assigned_at >= providers.quota_period_start)`. A successful subscription payment moves `quota_period_start` to now, which resets the quota without touching any other table.

## 3. Concurrency

The evaluation includes twenty simultaneous submissions. Five mechanisms keep the result correct:

1. **Unique constraint on the duplicate rule.** `unique (mobile_normalized, service_id)`; the insert uses `on conflict do nothing returning id`, so of two simultaneous requests with the same number and service exactly one gets a row, and the other receives `409`.
2. **One advisory lock per allocation transaction.** `pg_advisory_xact_lock(918273645)` serialises quota checks and cursor updates across services, because providers are shared between services (Provider 1 serves Service 1 and Service 3). The lock is released on commit or rollback.
3. **Quota checked inside the lock, and enforced by the database.** A trigger on `lead_assignments` raises if an insert would push a provider past its quota, so no future code path can break the rule silently.
4. **No duplicate assignment.** `unique (lead_id, provider_id)`, and all three seats are inserted in one statement.
5. **All or nothing.** Lead insert, allocation, status update and cursor update share one transaction. Notifications are sent after the commit, so a mail failure can never roll back a saved lead.

Measured on the live deployment: `POST /api/test/leads {"count":20}` returned in under a second with zero duplicate assignments and no provider above quota. Leads that could not be filled (mandatory provider at quota) were stored as pending with a reason, which is the behaviour the brief asks for.

## 4. Webhook security and idempotency

**Signature.** The gateway signs the raw body: `x-prowider-signature: sha256=HMAC_SHA256(rawBody, PAYMENT_WEBHOOK_SECRET)`. The handler reads the raw text before parsing JSON and compares with `crypto.timingSafeEqual`. A missing or wrong signature returns `401` and writes nothing.

**Idempotency.** `payment_events.event_id` is unique. The first delivery inserts a row; every later delivery hits `on conflict (event_id) do nothing`, gets zero rows back and returns `{ "duplicate": true }` before any payment or provider update. So a gateway that retries five times still resets the quota once. `payments.event_id` is unique too, so one event cannot be attached to two payments.

**What a valid success changes.** Payment to `success`, provider `quota_period_start = now()`, `monthly_quota = 10`, `active = true`. A failure marks the payment `failed` and leaves the subscription untouched. An unknown payment returns `404`, a provider/payment mismatch returns `409`, and both events are recorded so they cannot be replayed.

**Nothing activates from the frontend.** `POST /api/subscribe` only creates a pending payment. There is no endpoint that activates a subscription without a valid signature; the test panel's buttons call the same webhook path with a real HMAC, including one that deliberately sends a bad signature so the rejection is visible.

## 5. What was verified

| Check | Result |
|---|---|
| Enquiry created and allocated to three providers | 201; Service 1 went to Providers 1, 2, 3 |
| Same mobile, same service again | 409 `duplicate_enquiry` |
| Same mobile, different service | 201, allocated |
| 20 simultaneous enquiries | 200 in under a second, 0 duplicates, no provider over quota |
| Payment success webhook | 200, quota reset to 10 |
| Payment failure webhook | 200, subscription unchanged |
| Duplicate webhook event | second call `{ "duplicate": true }`, no second reset |
| Invalid signature | 401, nothing written |
| `/api/test/*` without token | 401 |
| Blocked provider mailbox, then retry | failure recorded, retry marks it sent, no new assignment |
| Unit tests (`npm test`) | 10 passing: allocation planner and webhook signature |
