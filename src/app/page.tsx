import { providerStats, quotaSnapshot } from "@/lib/providers";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

async function counts() {
  const rows = await query<{ leads: string; allocated: string; pending: string }>(
    `select count(*)::text as leads,
            count(*) filter (where status = 'allocated')::text as allocated,
            count(*) filter (where status = 'pending_allocation')::text as pending
       from leads`
  );
  return rows[0] ?? { leads: "0", allocated: "0", pending: "0" };
}

export default async function HomePage() {
  const [stats, quotas, totals] = await Promise.all([providerStats(), quotaSnapshot(), counts()]);
  const seatsLeft = quotas.reduce((sum, quota) => sum + Math.max(0, quota.remaining), 0);

  return (
    <div className="shell">
      <section className="hero fade-up">
        <div className="hero-grid">
          <div>
            <p className="eyebrow">Book My Packers · full stack assessment</p>
            <h1>One enquiry in. Three right providers out.</h1>
            <p className="lede">
              Prowider takes a customer enquiry, checks it, saves it, and routes it to three eligible providers under
              fixed allocation rules, a monthly quota and a fair rotation. Every step is enforced in PostgreSQL, not in
              the browser.
            </p>
            <div className="row hero-actions">
              <a className="button" href="/request-service">
                Submit an enquiry
              </a>
              <a className="button ghost" href="/dashboard">
                Open the dashboard
              </a>
            </div>
            <div className="stat-grid">
              <div className="card stat">
                <p className="value">{totals.leads}</p>
                <p className="label">Enquiries received</p>
              </div>
              <div className="card stat">
                <p className="value">{totals.allocated}</p>
                <p className="label">Allocated to three providers</p>
              </div>
              <div className="card stat">
                <p className="value">{totals.pending}</p>
                <p className="label">Pending allocation</p>
              </div>
              <div className="card stat">
                <p className="value">{seatsLeft}</p>
                <p className="label">Lead seats left this period</p>
              </div>
            </div>
          </div>

          <aside className="card flow-card">
            <p className="eyebrow">What happens on submit</p>
            <ol className="flow-list">
              <li>
                <span className="flow-index">01</span>
                <div>
                  <strong>The enquiry is validated and stored</strong>
                  <span>A unique index on mobile + service blocks a second enquiry for the same service.</span>
                </div>
              </li>
              <li>
                <span className="flow-index">02</span>
                <div>
                  <strong>Three providers are chosen in one transaction</strong>
                  <span>Mandatory providers first, then the rotating pool, all inside one advisory lock.</span>
                </div>
              </li>
              <li>
                <span className="flow-index">03</span>
                <div>
                  <strong>Provider dashboards update by themselves</strong>
                  <span>A server-sent event pushes the change; no refresh needed.</span>
                </div>
              </li>
              <li>
                <span className="flow-index">04</span>
                <div>
                  <strong>Notifications are recorded and retryable</strong>
                  <span>A failed provider email never loses the lead, and a retry never duplicates it.</span>
                </div>
              </li>
            </ol>
          </aside>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Allocation rules, stored in the database</p>
            <h2>Service 1, Service 2 and Service 3</h2>
          </div>
          <span className="chip ok">
            <span className="live-dot" /> {stats.length} providers live
          </span>
        </div>
        <div className="rules-grid">
          <div className="rule">
            <b>Service 1</b> — Provider 1 always receives the lead. Two of Provider 2, 3 and 4 take the other seats, in
            rotation.
          </div>
          <div className="rule">
            <b>Service 2</b> — Provider 5 always receives the lead. Two of Provider 6, 7 and 8 take the other seats, in
            rotation.
          </div>
          <div className="rule">
            <b>Service 3</b> — Provider 1 and Provider 4 always receive the lead. One of Provider 2, 3, 5, 6, 7 and 8
            takes the third seat, in rotation.
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Provider quota right now</h2>
          <a className="button ghost small" href="/dashboard">
            Full dashboard
          </a>
        </div>
        <div className="provider-grid">
          {stats.map((provider) => {
            const usedPercent = Math.min(100, Math.round(((provider.monthlyQuota - provider.remainingQuota) / provider.monthlyQuota) * 100));
            return (
              <article className="card provider-card" key={provider.id}>
                <div className="provider-head">
                  <div>
                    <h3>{provider.name}</h3>
                    <p className="muted" style={{ fontSize: 12.5 }}>
                      {provider.services.join(" · ") || "No service mapped"}
                    </p>
                  </div>
                  <span className={`chip ${provider.active ? "ok" : "bad"}`}>{provider.active ? "Active" : "Inactive"}</span>
                </div>
                <div>
                  <div className="quota-bar" role="img" aria-label={`${provider.remainingQuota} of ${provider.monthlyQuota} leads left`}>
                    <span style={{ width: `${usedPercent}%` }} />
                  </div>
                  <div className="quota-meta">
                    <span>
                      {provider.monthlyQuota - provider.remainingQuota}/{provider.monthlyQuota} used
                    </span>
                    <span>{provider.remainingQuota} left</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
