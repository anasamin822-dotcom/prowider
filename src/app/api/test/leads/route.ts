import { NextResponse } from "next/server";
import { createLead } from "@/lib/leads";
import { listServices } from "@/lib/providers";
import { isTestRequestAuthorized } from "@/lib/testAuth";

export const dynamic = "force-dynamic";

const NAMES = ["Aarav Sharma", "Ishita Verma", "Rahul Nair", "Sneha Kulkarni", "Vikram Singh", "Priya Menon", "Aditya Rao", "Neha Gupta", "Karan Joshi", "Meera Iyer"];
const CITIES = ["Dehradun", "Delhi", "Jaipur", "Lucknow", "Pune", "Indore", "Chandigarh", "Noida"];

export async function POST(request: Request) {
  if (!(await isTestRequestAuthorized(request))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let count = 1;
  try {
    const body = (await request.json()) as { count?: unknown };
    const requested = Number(body.count ?? 1);
    if (Number.isFinite(requested)) count = Math.min(20, Math.max(1, Math.trunc(requested)));
  } catch {
    /* default count */
  }

  const services = await listServices();
  const stamp = Date.now().toString().slice(-7);

  // Fired together on purpose: this is the simultaneous-submission path.
  const results = await Promise.all(
    Array.from({ length: count }, (_, index) => {
      const service = services[index % services.length];
      return createLead({
        customerName: NAMES[index % NAMES.length],
        mobile: `9${stamp}${String(index).padStart(2, "0")}`,
        city: CITIES[index % CITIES.length],
        serviceId: service.id,
        description: `Generated test enquiry ${index + 1} for ${service.name}. Please call before visiting.`,
      });
    })
  );

  const allocated = results.filter((result) => result.kind === "created" && result.status === "allocated").length;
  const pending = results.filter((result) => result.kind === "created" && result.status === "pending_allocation").length;
  const duplicates = results.filter((result) => result.kind === "duplicate").length;
  const failedNotifications = results.reduce(
    (total, result) => (result.kind === "created" ? total + result.notification.failed : total),
    0
  );

  return NextResponse.json({ requested: count, allocated, pending, duplicates, failedNotifications });
}
