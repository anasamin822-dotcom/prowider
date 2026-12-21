import { NextResponse } from "next/server";
import { failedNotifications, quotaSnapshot } from "@/lib/providers";
import { pendingAllocations } from "@/lib/leads";
import { isTestRequestAuthorized } from "@/lib/testAuth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await isTestRequestAuthorized(request))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const [quotas, pending, failures] = await Promise.all([
    quotaSnapshot(),
    pendingAllocations(),
    failedNotifications(),
  ]);
  return NextResponse.json({ quotas, pendingAllocations: pending, failedNotifications: failures });
}
