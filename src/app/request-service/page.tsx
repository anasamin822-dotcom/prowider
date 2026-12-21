import { listServices } from "@/lib/providers";
import RequestForm from "./RequestForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Request a service — Prowider",
  description: "Submit an enquiry and Prowider routes it to three eligible providers.",
};

export default async function RequestServicePage() {
  const services = await listServices();

  return (
    <div className="shell">
      <section className="hero" style={{ paddingBottom: 8 }}>
        <p className="eyebrow">Customer enquiry</p>
        <h1 style={{ fontSize: "clamp(28px, 3.4vw, 38px)", marginTop: 10 }}>Tell us what you need.</h1>
        <p className="lede" style={{ fontSize: 16 }}>
          One form, no account. Your enquiry goes to three providers who cover that service.
        </p>
      </section>

      <div className="hero-grid" style={{ alignItems: "start", paddingBottom: 40 }}>
        <RequestForm services={services} />

        <aside className="card flow-card">
          <p className="eyebrow">Before you submit</p>
          <ol className="flow-list">
            <li>
              <span className="flow-index">01</span>
              <div>
                <strong>One enquiry per service</strong>
                <span>Your mobile number can raise one enquiry per service. A second one for the same service is blocked.</span>
              </div>
            </li>
            <li>
              <span className="flow-index">02</span>
              <div>
                <strong>Exactly three providers</strong>
                <span>Some providers are mandatory for a service; the rest rotate so the load stays fair.</span>
              </div>
            </li>
            <li>
              <span className="flow-index">03</span>
              <div>
                <strong>Quota is respected</strong>
                <span>No provider receives more than ten leads a month. If the rules cannot be met, the enquiry waits as pending instead of breaking the rules.</span>
              </div>
            </li>
          </ol>
        </aside>
      </div>
    </div>
  );
}
