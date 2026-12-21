import { query, withTransaction } from "./db";
import { planAllocation, nextCursor } from "./allocation";
import { notifyAssignments, type NotifySummary } from "./notify";
import { normalizeMobile, type LeadInput } from "./validation";
import type { LeadStatus } from "./types";

// One advisory lock for all allocations. Providers are shared between services
// (Provider 1 serves Service 1 and Service 3), so the quota check has to be
// serialized across services, not only inside one service.
const ALLOCATION_LOCK_KEY = 918_273_645;

export interface CreatedLead {
  kind: "created";
  leadId: number;
  status: LeadStatus;
  pendingReason: string | null;
  assignments: { assignmentId: number; providerId: number; providerName: string }[];
  notification: NotifySummary;
}

export interface DuplicateLead {
  kind: "duplicate";
  leadId: number;
}

export type CreateLeadResult = CreatedLead | DuplicateLead;

export async function createLead(input: LeadInput): Promise<CreateLeadResult> {
  const mobileNormalized = normalizeMobile(input.mobile);

  const outcome = await withTransaction(async (client) => {
    // Serializes quota checks and cursor updates; concurrent submissions queue here
    // instead of racing each other.
    await client.query("select pg_advisory_xact_lock($1)", [ALLOCATION_LOCK_KEY]);

    const inserted = await client.query<{ id: string }>(
      `insert into leads (customer_name, mobile, mobile_normalized, city, service_id, description, status)
       values ($1, $2, $3, $4, $5, $6, 'pending_allocation')
       on conflict (mobile_normalized, service_id) do nothing
       returning id`,
      [input.customerName, input.mobile, mobileNormalized, input.city, input.serviceId, input.description]
    );

    if (inserted.rowCount === 0) {
      const existing = await client.query<{ id: string }>(
        `select id from leads where mobile_normalized = $1 and service_id = $2`,
        [mobileNormalized, input.serviceId]
      );
      return { kind: "duplicate" as const, leadId: Number(existing.rows[0].id) };
    }

    const leadId = Number(inserted.rows[0].id);

    const [mandatory, pool, cursor, providerRows] = await Promise.all([
      client.query<{ mandatory_provider_id: number }>(
        `select mandatory_provider_id from allocation_rules where service_id = $1 order by mandatory_provider_id`,
        [input.serviceId]
      ),
      client.query<{ provider_id: number }>(
        `select provider_id from allocation_pools where service_id = $1 order by position`,
        [input.serviceId]
      ),
      client.query<{ last_provider_id: number | null }>(
        `select last_provider_id from rotation_cursor where service_id = $1`,
        [input.serviceId]
      ),
      client.query<{ id: number; active: boolean; remaining: string }>(
        `select p.id, p.active,
                p.monthly_quota - (
                  select count(*) from lead_assignments la
                   where la.provider_id = p.id
                     and la.assigned_at >= p.quota_period_start
                ) as remaining
           from providers p`
      ),
    ]);

    const poolProviderIds = pool.rows.map((row) => row.provider_id);
    const providerState = new Map(
      providerRows.rows.map((row) => [
        row.id,
        { active: row.active, remainingQuota: Number(row.remaining) },
      ])
    );

    const plan = planAllocation({
      mandatoryProviderIds: mandatory.rows.map((row) => row.mandatory_provider_id),
      poolProviderIds,
      lastProviderId: cursor.rows[0]?.last_provider_id ?? null,
      providerState,
      seats: 3,
    });

    if (plan.pendingReason) {
      await client.query(`update leads set status = 'pending_allocation', pending_reason = $2 where id = $1`, [
        leadId,
        plan.pendingReason,
      ]);
      return {
        kind: "created" as const,
        leadId,
        status: "pending_allocation" as LeadStatus,
        pendingReason: plan.pendingReason,
        assignmentIds: [] as number[],
        assignments: [] as { assignmentId: number; providerId: number; providerName: string }[],
      };
    }

    // One statement for all seats: fewer round trips, and still atomic inside the transaction.
    const insertedAssignments = await client.query<{ id: string; provider_id: number; provider_name: string }>(
      `with ins as (
         insert into lead_assignments (lead_id, provider_id)
         select $1, provider_id from unnest($2::int[]) as provider_id
         on conflict (lead_id, provider_id) do nothing
         returning id, provider_id
       )
       select ins.id, ins.provider_id, p.name as provider_name
         from ins join providers p on p.id = ins.provider_id`,
      [leadId, plan.providerIds]
    );
    const assignmentRows = insertedAssignments.rows;

    await client.query(`update leads set status = 'allocated', pending_reason = null where id = $1`, [leadId]);

    const cursorValue = nextCursor(plan, poolProviderIds, cursor.rows[0]?.last_provider_id ?? null);
    await client.query(
      `update rotation_cursor set last_provider_id = $2, updated_at = now() where service_id = $1`,
      [input.serviceId, cursorValue]
    );

    return {
      kind: "created" as const,
      leadId,
      status: "allocated" as LeadStatus,
      pendingReason: null,
      assignmentIds: assignmentRows.map((row) => Number(row.id)),
      assignments: assignmentRows.map((row) => ({
        assignmentId: Number(row.id),
        providerId: row.provider_id,
        providerName: row.provider_name,
      })),
    };
  });

  if (outcome.kind === "duplicate") return outcome;

  // Notifications run after the transaction commits: a mail failure must never
  // roll back a saved lead.
  const notification = await notifyAssignments(outcome.assignmentIds);
  return { ...outcome, notification };
}

export interface LeadListOptions {
  q?: string;
  serviceId?: number;
  status?: LeadStatus;
  page?: number;
  pageSize?: number;
}

export interface LeadRow {
  id: string;
  customer_name: string;
  mobile: string;
  city: string;
  description: string;
  status: LeadStatus;
  pending_reason: string | null;
  created_at: string;
  service_id: number;
  service_name: string;
  providers: string | null;
}

export async function listLeads(options: LeadListOptions) {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, options.pageSize ?? 10));
  const filters: string[] = [];
  const params: unknown[] = [];

  if (options.q) {
    params.push(`%${options.q}%`);
    filters.push(
      `(l.customer_name ilike $${params.length} or l.mobile ilike $${params.length} or l.city ilike $${params.length})`
    );
  }
  if (options.serviceId) {
    params.push(options.serviceId);
    filters.push(`l.service_id = $${params.length}`);
  }
  if (options.status) {
    params.push(options.status);
    filters.push(`l.status = $${params.length}`);
  }

  const where = filters.length > 0 ? `where ${filters.join(" and ")}` : "";

  const countRows = await query<{ total: string }>(
    `select count(*)::text as total from leads l ${where}`,
    params
  );

  params.push(pageSize, (page - 1) * pageSize);
  const rows = await query<LeadRow>(
    `select l.id, l.customer_name, l.mobile, l.city, l.description, l.status, l.pending_reason,
            l.created_at, l.service_id, s.name as service_name,
            (select string_agg(p.name, ', ' order by p.name)
               from lead_assignments la join providers p on p.id = la.provider_id
              where la.lead_id = l.id) as providers
       from leads l
       join services s on s.id = l.service_id
       ${where}
      order by l.created_at desc, l.id desc
      limit $${params.length - 1} offset $${params.length}`,
    params
  );

  return { rows, total: Number(countRows[0]?.total ?? 0), page, pageSize };
}

export async function pendingAllocations() {
  return query<{
    id: string;
    customer_name: string;
    mobile: string;
    city: string;
    service_name: string;
    pending_reason: string | null;
    created_at: string;
  }>(
    `select l.id, l.customer_name, l.mobile, l.city, s.name as service_name, l.pending_reason, l.created_at
       from leads l join services s on s.id = l.service_id
      where l.status = 'pending_allocation'
      order by l.created_at desc
      limit 50`
  );
}
