# Testing

## Unit tests

```bash
npm test
```

`tests/allocation.test.ts` covers the pure planner: mandatory seats, rotation order, skipping inactive and exhausted providers, and the pending reason when a plan cannot be completed.
`tests/signature.test.ts` covers the HMAC helper: a valid signature passes, a tampered body fails, a truncated or missing header fails.

## Live checks (no Postman needed)

Open `/test-tools` with the `TEST_TOOLS_TOKEN` passcode, or run `npm run check:concurrency` with `BASE_URL` and `TEST_TOKEN` set.

```bash
BASE_URL=https://prowider-one.vercel.app TEST_TOKEN=<token> npm run check:concurrency
```

The script fires 20 enquiries at once and then verifies against `/api/test/state`:

- no provider above its monthly quota;
- every allocated lead has exactly three assignments;
- no duplicate `(lead_id, provider_id)`;
- duplicate enquiry for the same mobile + service returns `409`;
- the same mobile on a different service returns `201`.

## What was verified on the live deployment

| Check | Result |
|---|---|
| Enquiry created and allocated to three providers | 201, Provider 1 + 2 + 3 for Service 1 |
| Same mobile, same service again | 409 `duplicate_enquiry` |
| Same mobile, different service | 201, allocated |
| 20 simultaneous enquiries | 200 in <1s, 0 duplicates, no provider over quota |
| Payment success webhook | 200, quota reset to 10 |
| Payment failure webhook | 200, subscription unchanged |
| Duplicate webhook event | second call `{ "duplicate": true }`, no second reset |
| Invalid signature | 401, nothing written |
| `/api/test/*` without token | 401 |
| Notification blocked for a provider, then retried | failure recorded, retry marks it sent, no new assignment |
