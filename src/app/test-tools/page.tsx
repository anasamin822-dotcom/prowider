import { hasTestCookie } from "@/lib/testAuth";
import { providerStats } from "@/lib/providers";
import { unlockTestTools } from "./actions";
import TestToolsPanel from "./TestToolsPanel";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Test tools — Prowider",
  description: "Protected panel for exercising allocation, payments and notification retries.",
};

export default async function TestToolsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  const unlocked = await hasTestCookie();

  if (!unlocked) {
    return (
      <div className="shell narrow">
        <section className="card form-card" style={{ marginTop: 48 }}>
          <p className="eyebrow">Protected area</p>
          <h1 style={{ fontSize: 26, marginTop: 8 }}>Test tools need a passcode</h1>
          <p className="muted" style={{ marginTop: 8 }}>
            This panel can create leads and fire payment webhooks, so it is closed to ordinary visitors. The passcode is
            the <span className="mono">TEST_TOOLS_TOKEN</span> environment variable.
          </p>
          {params.error ? (
            <div className="alert bad" style={{ marginTop: 16 }}>
              That passcode did not match. Try again.
            </div>
          ) : null}
          <form action={unlockTestTools} style={{ marginTop: 18 }}>
            <div className="field">
              <label htmlFor="passcode">Passcode</label>
              <input id="passcode" name="passcode" type="password" autoComplete="off" required />
            </div>
            <button className="button" type="submit">
              Unlock
            </button>
          </form>
        </section>
      </div>
    );
  }

  const providers = await providerStats();

  return (
    <div className="shell">
      <section className="section" style={{ paddingTop: 36 }}>
        <div className="section-head">
          <div>
            <p className="eyebrow">Protected area</p>
            <h1 style={{ fontSize: "clamp(24px, 3vw, 32px)", marginTop: 8 }}>Test tools</h1>
            <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>
              Exercise the whole system without Postman: concurrent leads, payment callbacks, notification failures.
            </p>
          </div>
        </div>
        <TestToolsPanel
          providers={providers.map((provider) => ({
            id: provider.id,
            name: provider.name,
            notificationsBlocked: provider.notificationsBlocked,
          }))}
        />
      </section>
    </div>
  );
}
