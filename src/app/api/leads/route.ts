import { NextResponse } from "next/server";
import { createLead, listLeads } from "@/lib/leads";
import { leadInputSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = leadInputSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_failed", issues: parsed.error.issues.map((issue) => issue.message) },
      { status: 422 }
    );
  }

  try {
    const result = await createLead(parsed.data);

    if (result.kind === "duplicate") {
      return NextResponse.json(
        {
          error: "duplicate_enquiry",
          message: "This mobile number has already submitted an enquiry for this service.",
          leadId: result.leadId,
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        leadId: result.leadId,
        status: result.status,
        pendingReason: result.pendingReason,
        assignedTo: result.assignments.map((assignment) => ({
          providerId: assignment.providerId,
          providerName: assignment.providerName,
        })),
        notification: result.notification,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("lead creation failed", error);
    return NextResponse.json({ error: "allocation_failed" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const serviceId = url.searchParams.get("serviceId");
  const page = Number(url.searchParams.get("page") ?? "1");
  const result = await listLeads({
    q: url.searchParams.get("q") ?? undefined,
    serviceId: serviceId ? Number(serviceId) : undefined,
    page: Number.isFinite(page) ? page : 1,
    pageSize: Number(url.searchParams.get("pageSize") ?? "20"),
  });
  return NextResponse.json(result);
}
