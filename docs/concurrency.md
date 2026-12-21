# Concurrency and database safety

The evaluation includes "20 leads simultaneously". Five mechanisms keep that correct.

## 1. Duplicate enquiries: a unique index

```sql
constraint leads_unique_mobile_service unique (mobile_normalized, service_id)
```

`mobile` is normalised to its last ten digits, so `+91 98290 12345` and `9829012345` collide as they should. The insert uses `on conflict (mobile_normalized, service_id) do nothing returning id`; zero returned rows means the enquiry already exists, and the API answers `409`. Two simultaneous requests with the same number and service cannot both succeed: one of them gets no row back.

## 2. Allocation: one advisory lock per transaction

```sql
select pg_advisory_xact_lock(918273645);
```

Providers are shared between services (Provider 1 serves Service 1 and Service 3), so a quota check has to be serialised across services, not only inside one. The lock is taken at the start of the allocation transaction and released automatically on commit or rollback. Twenty simultaneous enquiries queue for a few milliseconds each instead of racing.

## 3. Quota: checked inside the lock, enforced by the database

The allocation reads each provider's usage for the current period:

```sql
p.monthly_quota - (select count(*) from lead_assignments la
                    where la.provider_id = p.id and la.assigned_at >= p.quota_period_start)
```

That number is only trustworthy because of the lock. As a second line of defence a trigger refuses any insert that would push a provider past its quota, so a future code path cannot quietly break the rule.

## 4. No duplicate assignment

```sql
constraint lead_assignments_unique unique (lead_id, provider_id)
```

All three seats are inserted in one statement (`insert ... select ... from unnest($2::int[]) on conflict do nothing`), so a retried allocation cannot create a second row for the same provider.

## 5. All or nothing

The lead insert, the allocation, the status update and the cursor update happen in one transaction. If any step fails, nothing is written: there is no lead with two assignments, and no assignment without a lead. Notifications are deliberately sent after the commit, so a mail failure cannot roll back a saved lead.

## Measured

`POST /api/test/leads {"count":20}` on the live deployment:

```json
{ "requested": 20, "allocated": 9, "pending": 11, "duplicates": 0, "failedNotifications": 0 }
```

Nine allocated, eleven pending because the mandatory providers for Service 2 and Service 3 had already reached their quota in earlier tests, and zero duplicate or over-quota assignments. The pending rows carry their reasons. Response time for all twenty: under a second.

`scripts/concurrency-check.mjs` runs the same test from a terminal and prints a pass/fail summary: no provider above quota, no duplicate `(lead_id, provider_id)`, no duplicate `(mobile, service)`.
