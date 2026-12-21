import { NextResponse } from "next/server";
import { handlePaymentWebhook } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // The signature is computed over the exact bytes received, so read text, not JSON.
  const rawBody = await request.text();
  const signature = request.headers.get("x-prowider-signature");
  const outcome = await handlePaymentWebhook(rawBody, signature);
  return NextResponse.json(outcome.body, { status: outcome.status });
}
