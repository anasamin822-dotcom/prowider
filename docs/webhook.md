# Webhook security and idempotency

## Signature

The gateway signs the raw request body with a shared secret:

```
x-prowider-signature: sha256=HMAC_SHA256(rawBody, PAYMENT_WEBHOOK_SECRET)
```

The handler reads `await request.text()` — the exact bytes — before parsing JSON, recomputes the digest and compares with `crypto.timingSafeEqual`. A missing or wrong signature gets `401` and nothing is written. `JSON.stringify(JSON.parse(body))` would not be safe here: key order and whitespace can change the bytes and break the comparison.

## Idempotency

`payment_events.event_id` is unique. The first delivery of an event inserts a row; every later delivery hits `on conflict (event_id) do nothing`, gets zero rows back and returns:

```json
{ "duplicate": true, "message": "event already processed, quota was not reset again" }
```

That happens before any payment or provider update, so a gateway that retries five times still resets the quota once. `payments.event_id` is unique as well, so one event cannot be attached to two payments.

## What the webhook actually changes

- success: payment → `success`, provider `quota_period_start = now()`, `monthly_quota = 10`, `active = true`. A new quota period starts, which is why the dashboard's "used" count goes back to zero.
- failure: payment → `failed`, subscription untouched. The event is still recorded, so a retry of the same failure is a duplicate.
- unknown payment: `404`, event marked processed so it cannot be replayed into a different payment later.
- provider/payment mismatch: `409`, nothing changes.

## Nothing activates from the frontend

`POST /api/subscribe` only creates a `pending` payment. There is no endpoint that flips a subscription on without a valid signature, and the test panel's buttons call the same webhook path with a real HMAC — including one button that deliberately sends `sha256=deadbeef` so the rejection is visible.

## Tested on the live deployment

| Case | Result |
|---|---|
| valid success | `200`, quota reset to 10 |
| valid failure | `200`, "payment failed, subscription unchanged" |
| same event twice | first `200` applied, second `200 { "duplicate": true }` |
| invalid signature | `401 { "error": "invalid_signature" }` |
| missing test token | `401` on `/api/test/*` |
