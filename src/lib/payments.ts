import { query, withTransaction } from "./db";
import { signPayload, isValidSignature } from "./signature";
import { webhookPayloadSchema } from "./validation";

export interface WebhookOutcome {
  status: number;
  body: Record<string, unknown>;
}

export async function createSubscriptionRequest(providerId: number) {
  const rows = await query<{ id: string; amount: string; currency: string }>(
    `insert into payments (provider_id, amount, currency, status)
     values ($1, 499.00, 'INR', 'pending')
     returning id, amount, currency`,
    [providerId]
  );
  const payment = rows[0];
  return { paymentId: Number(payment.id), amount: Number(payment.amount), currency: payment.currency };
}

/**
 * Handles the payment gateway callback.
 *
 * Order of checks matters:
 *  1. signature over the raw body (nothing is written for an unsigned request);
 *  2. event id uniqueness (a repeat delivery is acknowledged, never re-applied);
 *  3. only then the state change, inside one transaction.
 */
export async function handlePaymentWebhook(rawBody: string, signatureHeader: string | null): Promise<WebhookOutcome> {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET ?? "";
  if (!secret) {
    return { status: 500, body: { error: "webhook_secret_not_configured" } };
  }

  if (!isValidSignature(rawBody, signatureHeader, secret)) {
    return { status: 401, body: { error: "invalid_signature" } };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { error: "invalid_json" } };
  }

  const parsed = webhookPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return { status: 422, body: { error: "invalid_payload", issues: parsed.error.issues } };
  }
  const event = parsed.data;

  return withTransaction(async (client) => {
    // Idempotency gate: the first delivery of an event id wins, every later one
    // is a duplicate. ON CONFLICT DO NOTHING makes this safe under a race.
    const inserted = await client.query<{ id: string }>(
      `insert into payment_events (event_id, provider_id, payment_id, status, payload)
       values ($1, $2, $3, $4, $5::jsonb)
       on conflict (event_id) do nothing
       returning id`,
      [event.event_id, event.provider_id, event.payment_id, event.status, rawBody]
    );

    if (inserted.rowCount === 0) {
      const existing = await client.query<{ id: string; processed: boolean }>(
        `select id, processed from payment_events where event_id = $1`,
        [event.event_id]
      );
      return {
        status: 200,
        body: {
          duplicate: true,
          event_id: event.event_id,
          message: "event already processed, quota was not reset again",
          processed: existing.rows[0]?.processed ?? false,
        },
      };
    }

    const payment = await client.query<{ id: string; provider_id: number }>(
      `select id, provider_id from payments where id = $1 for update`,
      [event.payment_id]
    );
    if (payment.rowCount === 0) {
      await client.query(`update payment_events set processed = true where event_id = $1`, [event.event_id]);
      return { status: 404, body: { error: "payment_not_found", event_id: event.event_id } };
    }
    if (payment.rows[0].provider_id !== event.provider_id) {
      await client.query(`update payment_events set processed = true where event_id = $1`, [event.event_id]);
      return { status: 409, body: { error: "provider_payment_mismatch", event_id: event.event_id } };
    }

    if (event.status === "failed") {
      await client.query(
        `update payments set status = 'failed', event_id = $2, updated_at = now() where id = $1`,
        [event.payment_id, event.event_id]
      );
      await client.query(`update payment_events set processed = true where event_id = $1`, [event.event_id]);
      return {
        status: 200,
        body: { ok: true, status: "failed", event_id: event.event_id, message: "payment failed, subscription unchanged" },
      };
    }

    // Success: activate the subscription and start a fresh quota period.
    await client.query(
      `update payments set status = 'success', event_id = $2, updated_at = now() where id = $1`,
      [event.payment_id, event.event_id]
    );
    await client.query(
      `update providers
          set quota_period_start = now(),
              monthly_quota = 10,
              active = true
        where id = $1`,
      [event.provider_id]
    );
    await client.query(`update payment_events set processed = true where event_id = $1`, [event.event_id]);

    return {
      status: 200,
      body: {
        ok: true,
        status: "success",
        event_id: event.event_id,
        provider_id: event.provider_id,
        message: "subscription active, monthly quota reset to 10",
      },
    };
  });
}

/** Builds a signed callback the way the gateway would, for /test-tools. */
export function buildSignedCallback(input: {
  eventId: string;
  paymentId: number;
  providerId: number;
  status: "success" | "failed";
  amount?: number;
  reason?: string;
}) {
  const body = JSON.stringify({
    event_id: input.eventId,
    payment_id: input.paymentId,
    provider_id: input.providerId,
    status: input.status,
    amount: input.amount ?? 499,
    ...(input.reason ? { reason: input.reason } : {}),
  });
  return { body, signature: signPayload(body, process.env.PAYMENT_WEBHOOK_SECRET ?? "") };
}
