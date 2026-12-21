import { query, withTransaction } from "./db";

/**
 * Provider notifications.
 *
 * A real deployment swaps `sendProviderEmail` for Resend / SES / SMTP. For the
 * assessment the transport is simulated so the failure and retry paths can be
 * demonstrated from /test-tools: a provider can be switched to "notifications
 * blocked", which makes the transport throw exactly like a bounce would.
 */
async function sendProviderEmail(params: {
  to: string;
  providerName: string;
  customerName: string;
  city: string;
  serviceName: string;
}): Promise<void> {
  if (process.env.SIMULATE_NOTIFICATION_FAILURE === "true") {
    throw new Error("simulated SMTP outage: connection refused");
  }
  console.info(
    `[notify] to=${params.to} provider=${params.providerName} lead=${params.customerName} (${params.city}) service=${params.serviceName}`
  );
}

export interface NotifySummary {
  sent: number;
  failed: number;
  errors: string[];
}

interface AssignmentRow {
  id: string;
  provider_id: number;
  provider_name: string;
  email: string;
  notifications_blocked: boolean;
  notification_attempts: number;
  customer_name: string;
  city: string;
  service_name: string;
}

/**
 * Sends (or re-sends) notifications for the given assignments.
 * It only ever updates existing assignment rows, so a retry can never create a
 * duplicate lead assignment.
 */
export async function notifyAssignments(assignmentIds: number[]): Promise<NotifySummary> {
  const summary: NotifySummary = { sent: 0, failed: 0, errors: [] };
  if (assignmentIds.length === 0) return summary;

  const rows = await query<AssignmentRow>(
    `select la.id, la.provider_id, p.name as provider_name, p.email,
            p.notifications_blocked, la.notification_attempts,
            l.customer_name, l.city, s.name as service_name
       from lead_assignments la
       join providers p on p.id = la.provider_id
       join leads l on l.id = la.lead_id
       join services s on s.id = l.service_id
      where la.id = any($1::bigint[])`,
    [assignmentIds]
  );

  const sentIds: number[] = [];
  const failures: { id: number; attempt: number; error: string }[] = [];

  for (const row of rows) {
    const attempt = row.notification_attempts + 1;
    try {
      if (row.notifications_blocked) {
        throw new Error("provider mailbox rejected the message (simulated bounce)");
      }
      await sendProviderEmail({
        to: row.email,
        providerName: row.provider_name,
        customerName: row.customer_name,
        city: row.city,
        serviceName: row.service_name,
      });
      sentIds.push(Number(row.id));
      summary.sent += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push({ id: Number(row.id), attempt, error: message });
      summary.failed += 1;
      summary.errors.push(`${row.provider_name}: ${message}`);
    }
  }

  if (sentIds.length > 0) {
    await withTransaction(async (client) => {
      await client.query(
        `update lead_assignments
            set notification_status = 'sent',
                notification_attempts = notification_attempts + 1,
                last_notification_error = null,
                last_attempt_at = now()
          where id = any($1::bigint[])`,
        [sentIds]
      );
      await client.query(
        `insert into notification_events (assignment_id, attempt, status, error)
         select id, notification_attempts, 'sent', null
           from lead_assignments where id = any($1::bigint[])`,
        [sentIds]
      );
    });
  }

  for (const failure of failures) {
    await withTransaction(async (client) => {
      await client.query(
        `update lead_assignments
            set notification_status = 'failed',
                notification_attempts = notification_attempts + 1,
                last_notification_error = $2,
                last_attempt_at = now()
          where id = $1`,
        [failure.id, failure.error]
      );
      await client.query(
        `insert into notification_events (assignment_id, attempt, status, error) values ($1, $2, 'failed', $3)`,
        [failure.id, failure.attempt, failure.error]
      );
    });
  }

  return summary;
}

/** Re-sends every notification that is still pending or has failed. */
export async function retryFailedNotifications(): Promise<NotifySummary> {
  const rows = await query<{ id: string }>(
    `select id from lead_assignments
      where notification_status in ('failed', 'pending')
      order by id
      limit 200`
  );
  return notifyAssignments(rows.map((row) => Number(row.id)));
}
