# API

All endpoints are JSON. Errors return `{ "error": "<code>" }` with a 4xx/5xx status. The test endpoints need the `x-test-token` header (or the cookie set by `/test-tools`).

## POST /api/leads

Creates a customer enquiry and allocates it.

```json
{
  "customerName": "Anas Amin",
  "mobile": "+91 98290 12345",
  "city": "Dehradun",
  "serviceId": 1,
  "description": "Household shifting from Dehradun to Delhi next week."
}
```

`201` when the enquiry is created, whether it was allocated or left pending:

```json
{
  "leadId": 12,
  "status": "allocated",
  "pendingReason": null,
  "assignedTo": [
    { "providerId": 1, "providerName": "Provider 1" },
    { "providerId": 2, "providerName": "Provider 2" },
    { "providerId": 3, "providerName": "Provider 3" }
  ],
  "notification": { "sent": 3, "failed": 0, "errors": [] }
}
```

`409` when the same mobile number already submitted an enquiry for the same service:

```json
{ "error": "duplicate_enquiry", "message": "This mobile number has already submitted an enquiry for this service.", "leadId": 12 }
```

`422` when validation fails, with one message per field.

## GET /api/leads

Query: `q`, `serviceId`, `page`, `pageSize` (max 50). Returns `{ rows, total, page, pageSize }`.

## GET /api/providers

Returns every provider with `services`, `monthlyQuota`, `totalLeadsReceived`, `remainingQuota`, `active`, plus a quota snapshot.

## GET /api/providers/:id/leads

Returns the leads one provider received, newest first, with the notification status of each assignment.

## POST /api/subscribe

```json
{ "provider_id": 3 }
```

`201`:

```json
{ "status": "pending", "paymentId": 7, "amount": 499, "currency": "INR",
  "message": "Payment pending. The subscription activates only after a signed payment-success webhook." }
```

The provider's quota is untouched here on purpose.

## POST /api/webhook/payment-success

Headers: `x-prowider-signature: sha256=<hex hmac of the raw body>`.

```json
{ "event_id": "evt_123", "payment_id": 7, "provider_id": 3, "status": "success", "amount": 499 }
```

| Case | Status | Body |
|---|---|---|
| valid success | 200 | `{ "ok": true, "status": "success", "message": "subscription active, monthly quota reset to 10" }` |
| valid failure | 200 | `{ "ok": true, "status": "failed", "message": "payment failed, subscription unchanged" }` |
| repeated `event_id` | 200 | `{ "duplicate": true, "message": "event already processed, quota was not reset again" }` |
| bad signature | 401 | `{ "error": "invalid_signature" }` |
| unknown payment | 404 | `{ "error": "payment_not_found" }` |
| provider/payment mismatch | 409 | `{ "error": "provider_payment_mismatch" }` |

## GET /api/stream

Server-sent events. Emits `ready` once, then `leads` whenever a new enquiry is stored, and a comment keep-alive every two seconds. The connection closes after about 45 seconds and the browser reconnects.

## Test endpoints (protected)

| Endpoint | Body | Effect |
|---|---|---|
| `POST /api/test/leads` | `{ "count": 1 \| 10 \| 20 }` | Fires that many enquiries at the same moment |
| `POST /api/test/webhook` | `{ "mode": "success" \| "failed" \| "duplicate" \| "invalid", "providerId": 1 }` | Creates a pending payment and fires the callback |
| `POST /api/test/retry` | `{}` | Re-sends failed and pending notifications |
| `POST /api/test/providers` | `{ "providerId": 3, "blocked": true }` or `{ "active": false }` | Simulates a bounced mailbox, or deactivates a provider |
| `GET /api/test/state` | — | Quotas, pending allocations, failed notifications |
