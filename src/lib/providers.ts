import { query } from "./db";
import type { ProviderStats, Service } from "./types";

export async function listServices(): Promise<Service[]> {
  return query<Service>(`select id, code, name from services order by id`);
}

export async function providerStats(): Promise<ProviderStats[]> {
  const rows = await query<{
    id: number;
    name: string;
    email: string;
    active: boolean;
    monthly_quota: number;
    quota_period_start: string;
    notifications_blocked: boolean;
    services: string | null;
    received: string;
    used: string;
  }>(
    `select p.id, p.name, p.email, p.active, p.monthly_quota, p.quota_period_start, p.notifications_blocked,
            (select string_agg(s.name, ', ' order by s.name)
               from provider_services ps join services s on s.id = ps.service_id
              where ps.provider_id = p.id) as services,
            (select count(*) from lead_assignments la where la.provider_id = p.id) as received,
            (select count(*) from lead_assignments la
              where la.provider_id = p.id and la.assigned_at >= p.quota_period_start) as used
       from providers p
      order by p.id`
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    active: row.active,
    monthlyQuota: row.monthly_quota,
    quotaPeriodStart: row.quota_period_start,
    notificationsBlocked: row.notifications_blocked,
    services: row.services ? row.services.split(", ") : [],
    totalLeadsReceived: Number(row.received),
    remainingQuota: Math.max(0, row.monthly_quota - Number(row.used)),
  }));
}

export async function providerLeads(providerId: number, limit = 50) {
  return query<{
    id: string;
    customer_name: string;
    mobile: string;
    city: string;
    description: string;
    service_name: string;
    assigned_at: string;
    notification_status: string;
    notification_attempts: number;
    last_notification_error: string | null;
  }>(
    `select l.id, l.customer_name, l.mobile, l.city, l.description, s.name as service_name,
            la.assigned_at, la.notification_status, la.notification_attempts, la.last_notification_error
       from lead_assignments la
       join leads l on l.id = la.lead_id
       join services s on s.id = l.service_id
      where la.provider_id = $1
      order by la.assigned_at desc, la.id desc
      limit $2`,
    [providerId, limit]
  );
}

export async function failedNotifications() {
  return query<{
    id: string;
    provider_name: string;
    customer_name: string;
    attempts: number;
    error: string | null;
    at: string | null;
  }>(
    `select la.id, p.name as provider_name, l.customer_name, la.notification_attempts as attempts,
            la.last_notification_error as error, la.last_attempt_at as at
       from lead_assignments la
       join providers p on p.id = la.provider_id
       join leads l on l.id = la.lead_id
      where la.notification_status in ('failed', 'pending')
      order by la.id
      limit 50`
  );
}

export async function quotaSnapshot() {
  return query<{ id: number; name: string; quota: number; used: string; remaining: number; active: boolean }>(
    `select p.id, p.name, p.monthly_quota as quota,
            (select count(*) from lead_assignments la
              where la.provider_id = p.id and la.assigned_at >= p.quota_period_start) as used,
            p.monthly_quota - (select count(*) from lead_assignments la
              where la.provider_id = p.id and la.assigned_at >= p.quota_period_start) as remaining,
            p.active
       from providers p
      order by p.id`
  );
}

/** Latest lead activity timestamp, used by the SSE stream to detect changes. */
export async function activityCursor(): Promise<string> {
  const rows = await query<{ cursor: string }>(
    `select coalesce(max(created_at), to_timestamp(0))::text as cursor from leads`
  );
  return rows[0].cursor;
}
