import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { isTestRequestAuthorized } from "@/lib/testAuth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isTestRequestAuthorized(request))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { providerId?: unknown; blocked?: unknown; active?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    /* validated below */
  }

  const providerId = Number(body.providerId);
  if (!Number.isInteger(providerId) || providerId <= 0) {
    return NextResponse.json({ error: "provider_id_required" }, { status: 422 });
  }

  const sets: string[] = [];
  const params: unknown[] = [providerId];
  if (typeof body.blocked === "boolean") {
    params.push(body.blocked);
    sets.push(`notifications_blocked = $${params.length}`);
  }
  if (typeof body.active === "boolean") {
    params.push(body.active);
    sets.push(`active = $${params.length}`);
  }
  if (sets.length === 0) {
    return NextResponse.json({ error: "nothing_to_update" }, { status: 422 });
  }

  const rows = await query<{ id: number; name: string; active: boolean; notifications_blocked: boolean }>(
    `update providers set ${sets.join(", ")} where id = $1
     returning id, name, active, notifications_blocked`,
    params
  );
  if (rows.length === 0) {
    return NextResponse.json({ error: "provider_not_found" }, { status: 404 });
  }
  return NextResponse.json({ provider: rows[0] });
}
