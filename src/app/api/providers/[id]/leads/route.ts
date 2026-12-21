import { NextResponse } from "next/server";
import { providerLeads } from "@/lib/providers";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const providerId = Number(id);
  if (!Number.isInteger(providerId) || providerId <= 0) {
    return NextResponse.json({ error: "invalid_provider_id" }, { status: 400 });
  }
  const leads = await providerLeads(providerId);
  return NextResponse.json({ providerId, count: leads.length, leads });
}
