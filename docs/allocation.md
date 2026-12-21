# Allocation rules and the rotation

Every enquiry goes to exactly three providers. The rules are data, not code:

- `allocation_rules` holds the mandatory providers of each service.
- `allocation_pools` holds the providers that compete for the remaining seats, in rotation order.
- `rotation_cursor` holds the last pool provider that received a seat, per service.

| Service | Mandatory | Pool (remaining seats) |
|---|---|---|
| Service 1 | Provider 1 | Provider 2, 3, 4 — two seats |
| Service 2 | Provider 5 | Provider 6, 7, 8 — two seats |
| Service 3 | Provider 1, Provider 4 | Provider 2, 3, 5, 6, 7, 8 — one seat |

## The algorithm

1. Load the mandatory providers for the service. Each one must be active and have quota left. If any is not, the enquiry is not partially allocated: it is saved as `pending_allocation` with the reason ("mandatory provider 5 has used its full monthly quota").
2. Fill the remaining seats from the pool, starting after the provider in `rotation_cursor` and wrapping around. Inactive providers and providers at quota are skipped.
3. If the pool cannot fill every remaining seat, the enquiry becomes `pending_allocation` with a reason that names the problem.
4. Otherwise insert all three assignments, mark the lead `allocated`, and move the cursor to the last pool provider that received a seat.

Because the cursor lives in the database, the rotation survives restarts and deploys. Two enquiries for the same service never go to the same pair twice in a row while the pool has capacity: the second enquiry starts one provider further along.

## Why a cursor and not a count

A count-based rule ("give it to the provider with the fewest leads") drifts when several providers tie, and it is not obviously fair to a human reading the dashboard. A stored cursor is one row, deterministic, and easy to explain: the next seat starts after the last one.

## Pending is a feature

The brief says the system must not silently break its own rules when a mandatory provider is exhausted or inactive. So the lead is stored, the reason is written to `leads.pending_reason`, and the dashboard shows it as Pending. `/test-tools` lists every pending allocation.

Run 20 enquiries at once against a fresh database and this is what happens: Service 1 and Service 2 keep allocating, and Service 3 stops once Provider 1 (shared with Service 1) reaches its tenth lead. That is the quota doing its job, not a failure.
