import { NextResponse } from "next/server";
import { retryFailedNotifications } from "@/lib/notify";
import { isTestRequestAuthorized } from "@/lib/testAuth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isTestRequestAuthorized(request))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const summary = await retryFailedNotifications();
  return NextResponse.json({
    ...summary,
    note: "Retries update the existing assignment rows; no new lead assignments are created.",
  });
}
