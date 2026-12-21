import { listLeads } from "@/lib/leads";
import { listServices, providerStats } from "@/lib/providers";
import { query } from "@/lib/db";
import LiveRefresher from "./LiveRefresher";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Provider dashboard — Prowider",
  description: "Every provider, its quota and the leads it received.",
};

const PAGE_SIZE = 8;

interface SearchParams {
  q?: string;
  service?: string;
  page?: string;
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const q = params.q?.trim() || undefined;
  const serviceId = params.service ? Number(params.service) : undefined;
  const page = params.page ? Math.max(1, Number(params.page)) : 1;

  const [providers, services, leadPage, recentAssignments] = await Promise.all([
    providerStats(),
    listServices(),
    listLeads({ q, serviceId, page, pageSize: PAGE_SIZE }),
    query<{
      provider_id: number;
      lead_id: string;
      customer_name: string;
      mobile: string;
      city: string;
      service_name: string;
      assigned_at: string;
      notification_status: string;
    }>(
      `select la.provider_id, l.id as lead_id, l.customer_name, l.mobile, l.city, s.name as service_name,
              la.assigned_at, la.notification_status
         from lead_assignments la
         join leads l on l.id = la.lead_id
         join services s on s.id = l.service_id
        order by la.assigned_at desc, la.id desc
        limit 240`
    ),
  ]);

  const byProvider = new Map<number, typeof recentAssignments>();
  for (const row of recentAssignments) {
    const list = byProvider.get(row.provider_id) ?? [];
    if (list.length < 4) list.push(row);
    byProvider.set(row.provider_id, list);
  }

  const totalPages = Math.max(1, Math.ceil(leadPage.total / leadPage.pageSize));
  const buildHref = (nextPage: number) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (serviceId) search.set("service", String(serviceId));
    if (nextPage > 1) search.set("page", String(nextPage));
    const suffix = search.toString();
    return suffix ? `/dashboard?${suffix}` : "/dashboard";
  };

  return (
    <div className="shell">
      <section className="section" style={{ paddingTop: 36 }}>
        <div className="section-head">
          <div>
            <p className="eyebrow">Provider dashboard</p>
            <h1 style={{ fontSize: "clamp(26px, 3vw, 34px)", marginTop: 8 }}>All eight providers, live</h1>
            <p className="muted" style={{ marginTop: 6, fontSize: 14 }}>
              Quota, services and the leads each provider received. Updates arrive without a refresh.
            </p>
          </div>
          <LiveRefresher />
        </div>

        <div className="provider-grid">
          {providers.map((provider) => {
            const leads = byProvider.get(provider.id) ?? [];
            const used = provider.monthlyQuota - provider.remainingQuota;
            const usedPercent = provider.monthlyQuota > 0 ? Math.min(100, Math.round((used / provider.monthlyQuota) * 100)) : 0;
            return (
              <article className="card provider-card" key={provider.id}>
                <div className="provider-head">
                  <div>
                    <h3>{provider.name}</h3>
                    <p className="muted" style={{ fontSize: 12.5 }}>
                      {provider.services.join(" · ") || "No service mapped"}
                    </p>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <span className={`chip ${provider.active ? "ok" : "bad"}`}>{provider.active ? "Active" : "Inactive"}</span>
                    {provider.notificationsBlocked ? <span className="chip bad">Mail blocked</span> : null}
                  </div>
                </div>

                <div>
                  <div className="quota-bar" role="img" aria-label={`${provider.remainingQuota} of ${provider.monthlyQuota} leads left`}>
                    <span style={{ width: `${usedPercent}%` }} />
                  </div>
                  <div className="quota-meta">
                    <span>
                      {used}/{provider.monthlyQuota} this period
                    </span>
                    <span>{provider.remainingQuota} left</span>
                  </div>
                </div>

                <div className="row" style={{ gap: 6 }}>
                  <span className="chip">Total leads: {provider.totalLeadsReceived}</span>
                </div>

                {leads.length === 0 ? (
                  <p className="muted" style={{ fontSize: 12.5 }}>
                    No leads yet.
                  </p>
                ) : (
                  <table className="mini-table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Service</th>
                        <th>Mail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leads.map((lead) => (
                        <tr key={`${lead.provider_id}-${lead.lead_id}`}>
                          <td>
                            <strong style={{ fontWeight: 550 }}>{lead.customer_name}</strong>
                            <br />
                            <span className="muted mono">{lead.mobile}</span>
                          </td>
                          <td>{lead.service_name}</td>
                          <td>
                            <span
                              className={`chip ${
                                lead.notification_status === "sent" ? "ok" : lead.notification_status === "failed" ? "bad" : "warn"
                              }`}
                            >
                              {lead.notification_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>All enquiries</h2>
          <span className="muted" style={{ fontSize: 13 }}>
            {leadPage.total} total
          </span>
        </div>

        <form className="card toolbar" method="get" action="/dashboard">
          <input
            type="search"
            name="q"
            defaultValue={q ?? ""}
            placeholder="Search customer, mobile or city"
            aria-label="Search enquiries"
          />
          <select name="service" defaultValue={serviceId ? String(serviceId) : ""} aria-label="Filter by service">
            <option value="">All services</option>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </select>
          <button className="button small" type="submit">
            Apply
          </button>
          {q || serviceId ? (
            <a className="button ghost small" href="/dashboard">
              Clear
            </a>
          ) : null}
        </form>

        {leadPage.rows.length === 0 ? (
          <div className="card empty-state">
            <h3>No enquiries match this filter</h3>
            <p className="muted">Try a different search term, or clear the filters.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Customer</th>
                  <th>Service</th>
                  <th>City</th>
                  <th>Providers</th>
                  <th>Status</th>
                  <th>Received</th>
                </tr>
              </thead>
              <tbody>
                {leadPage.rows.map((lead) => (
                  <tr key={lead.id}>
                    <td className="mono">{lead.id}</td>
                    <td>
                      <strong style={{ fontWeight: 550 }}>{lead.customer_name}</strong>
                      <br />
                      <span className="muted mono">{lead.mobile}</span>
                    </td>
                    <td>{lead.service_name}</td>
                    <td>{lead.city}</td>
                    <td>{lead.providers ?? "—"}</td>
                    <td>
                      {lead.status === "allocated" ? (
                        <span className="chip ok">Allocated</span>
                      ) : (
                        <span className="chip warn">Pending</span>
                      )}
                    </td>
                    <td className="mono">{new Date(lead.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="pagination">
          <span>
            Page {leadPage.page} of {totalPages}
          </span>
          {leadPage.page > 1 ? (
            <a className="button ghost small" href={buildHref(leadPage.page - 1)}>
              Previous
            </a>
          ) : null}
          {leadPage.page < totalPages ? (
            <a className="button ghost small" href={buildHref(leadPage.page + 1)}>
              Next
            </a>
          ) : null}
        </div>
      </section>
    </div>
  );
}
