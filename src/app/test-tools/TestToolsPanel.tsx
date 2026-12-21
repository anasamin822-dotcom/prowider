"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface ProviderOption {
  id: number;
  name: string;
  notificationsBlocked: boolean;
}

export default function TestToolsPanel({ providers }: { providers: ProviderOption[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [output, setOutput] = useState<Record<string, string>>({});
  const [providerId, setProviderId] = useState(providers[0]?.id ?? 1);

  async function call(key: string, path: string, init?: RequestInit) {
    setBusy(key);
    try {
      const response = await fetch(path, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
      const body = await response.json();
      setOutput((current) => ({ ...current, [key]: JSON.stringify(body, null, 2) }));
      router.refresh();
    } catch (error) {
      setOutput((current) => ({ ...current, [key]: error instanceof Error ? error.message : "request failed" }));
    } finally {
      setBusy(null);
    }
  }

  const leadButton = (count: number) => (
    <button
      className="button small"
      disabled={busy === `leads-${count}`}
      onClick={() => call(`leads-${count}`, "/api/test/leads", { method: "POST", body: JSON.stringify({ count }) })}
    >
      {busy === `leads-${count}` ? "Running…" : count === 1 ? "Generate a test lead" : `Generate ${count} leads simultaneously`}
    </button>
  );

  return (
    <div className="tool-grid">
      <section className="card tool">
        <h3>Generate leads</h3>
        <p>Submits real enquiries through the same code path the public form uses.</p>
        <div className="row">{leadButton(1)}{leadButton(10)}{leadButton(20)}</div>
        <pre className="output">{output["leads-1"] ?? output["leads-10"] ?? output["leads-20"] ?? "No run yet."}</pre>
      </section>

      <section className="card tool">
        <h3>Payment webhooks</h3>
        <p>Creates a pending payment and fires a signed callback. Nothing activates without a valid signature.</p>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="webhook-provider">Provider</label>
          <select id="webhook-provider" value={providerId} onChange={(event) => setProviderId(Number(event.target.value))}>
            {providers.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.name}
              </option>
            ))}
          </select>
        </div>
        <div className="row">
          <button
            className="button small"
            disabled={busy === "wh-success"}
            onClick={() => call("wh-success", "/api/test/webhook", { method: "POST", body: JSON.stringify({ mode: "success", providerId }) })}
          >
            Successful payment
          </button>
          <button
            className="button ghost small"
            disabled={busy === "wh-failed"}
            onClick={() => call("wh-failed", "/api/test/webhook", { method: "POST", body: JSON.stringify({ mode: "failed", providerId }) })}
          >
            Failed payment
          </button>
        </div>
        <div className="row">
          <button
            className="button ghost small"
            disabled={busy === "wh-dup"}
            onClick={() => call("wh-dup", "/api/test/webhook", { method: "POST", body: JSON.stringify({ mode: "duplicate", providerId }) })}
          >
            Duplicate webhook
          </button>
          <button
            className="button ghost small"
            disabled={busy === "wh-bad"}
            onClick={() => call("wh-bad", "/api/test/webhook", { method: "POST", body: JSON.stringify({ mode: "invalid", providerId }) })}
          >
            Invalid signature
          </button>
        </div>
        <pre className="output">{output["wh-success"] ?? output["wh-failed"] ?? output["wh-dup"] ?? output["wh-bad"] ?? "No run yet."}</pre>
      </section>

      <section className="card tool">
        <h3>Notification failure and retry</h3>
        <p>Block one provider&apos;s mailbox, submit a lead, then retry. The assignment is reused, never duplicated.</p>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="block-provider">Provider</label>
          <select id="block-provider" value={providerId} onChange={(event) => setProviderId(Number(event.target.value))}>
            {providers.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.name} {provider.notificationsBlocked ? "(blocked)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="row">
          <button
            className="button ghost small"
            disabled={busy === "block"}
            onClick={() => call("block", "/api/test/providers", { method: "POST", body: JSON.stringify({ providerId, blocked: true }) })}
          >
            Block notifications
          </button>
          <button
            className="button ghost small"
            disabled={busy === "unblock"}
            onClick={() => call("unblock", "/api/test/providers", { method: "POST", body: JSON.stringify({ providerId, blocked: false }) })}
          >
            Unblock
          </button>
          <button
            className="button small"
            disabled={busy === "retry"}
            onClick={() => call("retry", "/api/test/retry", { method: "POST", body: JSON.stringify({}) })}
          >
            Retry failed notifications
          </button>
        </div>
        <pre className="output">{output["retry"] ?? output["block"] ?? output["unblock"] ?? "No run yet."}</pre>
      </section>

      <section className="card tool">
        <h3>Current state</h3>
        <p>Quotas, pending allocations and notifications that still need a retry.</p>
        <div className="row">
          <button
            className="button ghost small"
            disabled={busy === "state"}
            onClick={() => call("state", "/api/test/state", { method: "GET" })}
          >
            Refresh state
          </button>
        </div>
        <pre className="output">{output.state ?? "No run yet."}</pre>
      </section>
    </div>
  );
}
