import { NextResponse } from "next/server";
import { providerStats, quotaSnapshot } from "@/lib/providers";

export const dynamic = "force-dynamic";

export async function GET() {
  const [providers, quotas] = await Promise.all([providerStats(), quotaSnapshot()]);
  return NextResponse.json({ providers, quotas });
}
