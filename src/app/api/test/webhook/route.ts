import { NextResponse } from "next/server";
import { buildSignedCallback, createSubscriptionRequest, handlePaymentWebhook } from "@/lib/payments";
import { isTestRequestAuthorized } from "@/lib/testAuth";

export const dynamic = "force-dynamic";

type Mode = "success" | "failed" | "duplicate" | "invalid";

export async function POST(request: Request) {
  if (!(await isTestRequestAuthorized(request))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { mode?: Mode; providerId?: unknown } = {};
  try {
    body = (await request.json()) as { mode?: Mode; providerId?: unknown };
  } catch {
    /* defaults below */
  }
  const mode: Mode = body.mode ?? "success";
  const providerId = Number(body.providerId ?? 1);

  const subscription = await createSubscriptionRequest(providerId);
  const eventId = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const callback = buildSignedCallback({
    eventId,
    paymentId: subscription.paymentId,
    providerId,
    status: mode === "failed" ? "failed" : "success",
    amount: subscription.amount,
    reason: mode === "failed" ? "card declined by issuer (simulated)" : undefined,
  });

  if (mode === "invalid") {
    const bad = { body: callback.body, signature: "sha256=deadbeef" };
    const outcome = await handlePaymentWebhook(bad.body, bad.signature);
    return NextResponse.json({
      mode,
      signature: bad.signature,
      status: outcome.status,
      response: outcome.body,
      note: "A bad signature is rejected before anything is written.",
    });
  }

  if (mode === "duplicate") {
    const first = await handlePaymentWebhook(callback.body, callback.signature);
    const second = await handlePaymentWebhook(callback.body, callback.signature);
    return NextResponse.json({
      mode,
      eventId,
      firstDelivery: { status: first.status, response: first.body },
      secondDelivery: { status: second.status, response: second.body },
    });
  }

  const outcome = await handlePaymentWebhook(callback.body, callback.signature);
  return NextResponse.json({
    mode,
    eventId,
    paymentId: subscription.paymentId,
    status: outcome.status,
    response: outcome.body,
  });
}
