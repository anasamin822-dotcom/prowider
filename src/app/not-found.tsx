export default function NotFound() {
  return (
    <div className="shell narrow">
      <section className="card empty-state">
        <p className="eyebrow">404</p>
        <h1>That page is not part of Prowider.</h1>
        <p className="muted">
          The address you opened does not exist. The enquiry form and the provider dashboard are both one click away.
        </p>
        <div className="row">
          <a className="button" href="/request-service">
            Request a service
          </a>
          <a className="button ghost" href="/dashboard">
            Open dashboard
          </a>
        </div>
      </section>
    </div>
  );
}
