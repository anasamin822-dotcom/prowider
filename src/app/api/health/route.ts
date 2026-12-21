import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await query<{ leads: string; providers: string }>(
      `select (select count(*) from leads)::text as leads, (select count(*) from providers)::text as providers`
    );
    return NextResponse.json({ ok: true, leads: Number(rows[0].leads), providers: Number(rows[0].providers) });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}
