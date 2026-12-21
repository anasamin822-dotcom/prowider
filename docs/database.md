# Database design

PostgreSQL 18. Seven tables do the work, plus two log tables and one cursor.

```
services ──< provider_services >── providers
    │                                  │
    ├──< allocation_rules ─────────────┤      (mandatory seats per service)
    ├──< allocation_pools ─────────────┤      (pool order per service)
    ├──< rotation_cursor               │      (last pool provider per service)
    │                                  │
    └──< leads ──< lead_assignments >──┘
                        │
                        └──< notification_events

providers ──< payments ──< payment_events   (webhook history, idempotency key)
```

## Tables

| Table | Purpose | Key constraints |
|---|---|---|
| `services` | Service 1, 2, 3 | `code` unique |
| `providers` | Eight providers, `monthly_quota` (10), `active`, `quota_period_start`, `notifications_blocked` | `name` unique |
| `provider_services` | Which provider offers which service | PK `(provider_id, service_id)` |
| `allocation_rules` | Mandatory providers per service | PK `(service_id, mandatory_provider_id)` |
| `allocation_pools` | Pool providers per service, with `position` | PK `(service_id, provider_id)` |
| `rotation_cursor` | Last pool provider that received a seat | PK `service_id` |
| `leads` | One row per enquiry, `status` `allocated` / `pending_allocation`, `pending_reason` | **unique `(mobile_normalized, service_id)`** |
| `lead_assignments` | One row per lead-provider pair, notification state on the row | **unique `(lead_id, provider_id)`**, quota trigger |
| `notification_events` | Every send attempt and its result | — |
| `payments` | Subscription payments, `pending` / `success` / `failed` | `event_id` unique |
| `payment_events` | Raw webhook payloads | **`event_id` unique** (idempotency) |

## Decisions

**Quota is derived, not counted.** Usage is `count(lead_assignments where assigned_at >= providers.quota_period_start)`. The period start moves when a subscription payment succeeds, so "reset the quota" is one timestamp update rather than a data migration. There is no counter that can drift.

**Notification state lives on the assignment.** A lead's assignment and its notification are the same fact, so a retry updates one row instead of creating another. `notification_events` keeps the history for debugging.

**Rules in the database.** `allocation_rules` and `allocation_pools` are seeded, not hard-coded, so restarting the app cannot change the rules and the rules can be inspected with SQL.

**Normalised mobile.** `leads.mobile` keeps what the customer typed; `leads.mobile_normalized` (last ten digits) is what the unique index uses.

## Indexes

`leads (service_id, created_at desc)`, `leads (status)`, `lead_assignments (provider_id, assigned_at desc)` — the three shapes the dashboard and the quota check actually query.
