import { NextResponse } from "next/server";
import { createSubscriptionRequest } from "@/lib/payments";

export const dynamic = "force-dynamic";

/**
 * POST /api/subscribe  { provider_id }
 * Creates a pending payment. Nothing is activated here: only a signed webhook can
 * turn the subscription on.
 */
export async function POST(request: Request) {
  let body: { provider_id?: unknown };
  try {
    body = (await request.json()) as { provider_id?: unknown };
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const providerId = Number(body.provider_id);
  if (!Number.isInteger(providerId) || providerId <= 0) {
    return NextResponse.json({ error: "provider_id_required" }, { status: 422 });
  }

  const payment = await createSubscriptionRequest(providerId);
  return NextResponse.json(
    {
      status: "pending",
      paymentId: payment.paymentId,
      amount: payment.amount,
      currency: payment.currency,
      message: "Payment pending. The subscription activates only after a signed payment-success webhook.",
    },
    { status: 201 }
  );
}
