"use client";

import { useState } from "react";
import type { Service } from "@/lib/types";

interface SubmitResponse {
  leadId: number;
  status: "allocated" | "pending_allocation";
  pendingReason: string | null;
  assignedTo: { providerId: number; providerName: string }[];
  notification: { sent: number; failed: number };
}

export default function RequestForm({ services }: { services: Service[] }) {
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [result, setResult] = useState<SubmitResponse | null>(null);
  const [duplicate, setDuplicate] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setErrors([]);
    setResult(null);
    setDuplicate(null);

    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          customerName: data.get("customerName"),
          mobile: data.get("mobile"),
          city: data.get("city"),
          serviceId: Number(data.get("serviceId")),
          description: data.get("description"),
        }),
      });
      const body = await response.json();

      if (response.status === 409) {
        setDuplicate(body.message ?? "This enquiry already exists.");
        return;
      }
      if (!response.ok) {
        setErrors(body.issues ?? [body.error ?? "Something went wrong. Try again."]);
        return;
      }
      setResult(body as SubmitResponse);
      form.reset();
    } catch {
      setErrors(["Could not reach the server. Check the connection and try again."]);
    } finally {
      setPending(false);
    }
  }

  if (result) {
    return (
      <section className="card form-card fade-up" aria-live="polite">
        <p className="eyebrow">Enquiry received</p>
        <h2 style={{ marginTop: 8 }}>
          {result.status === "allocated" ? "Sent to three providers" : "Saved, waiting for a free provider"}
        </h2>
        <p className="muted" style={{ marginTop: 8 }}>
          Enquiry #{result.leadId}
          {result.status === "allocated"
            ? ` went to ${result.assignedTo.map((provider) => provider.providerName).join(", ")}.`
            : " could not be allocated yet."}
        </p>
        {result.pendingReason ? (
          <div className="alert bad" style={{ marginTop: 16 }}>
            {result.pendingReason}
          </div>
        ) : null}
        <div className="row" style={{ marginTop: 18 }}>
          <a className="button" href="/dashboard">
            See it on the dashboard
          </a>
          <button className="button ghost" type="button" onClick={() => setResult(null)}>
            Submit another enquiry
          </button>
        </div>
      </section>
    );
  }

  return (
    <form className="card form-card" onSubmit={onSubmit} noValidate>
      <h2 style={{ fontSize: 18, marginBottom: 16 }}>Service request</h2>

      {errors.length > 0 ? (
        <div className="alert bad" role="alert">
          Please check the form:
          <ul>
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {duplicate ? (
        <div className="alert bad" role="alert">
          {duplicate}
        </div>
      ) : null}

      <div className="field">
        <label htmlFor="customerName">Customer name</label>
        <input id="customerName" name="customerName" autoComplete="name" required minLength={2} placeholder="e.g. Anas Amin" />
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="mobile">Mobile number</label>
          <input id="mobile" name="mobile" inputMode="tel" autoComplete="tel" required placeholder="98290 12345" />
          <span className="hint">Used once per service to prevent duplicate enquiries.</span>
        </div>
        <div className="field">
          <label htmlFor="city">City</label>
          <input id="city" name="city" autoComplete="address-level2" required placeholder="Dehradun" />
        </div>
      </div>

      <div className="field">
        <label htmlFor="serviceId">Service type</label>
        <select id="serviceId" name="serviceId" required defaultValue="">
          <option value="" disabled>
            Choose a service
          </option>
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.name}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="description">Description of the requirement</label>
        <textarea
          id="description"
          name="description"
          required
          minLength={10}
          placeholder="What needs to be moved, when, and from where to where?"
        />
      </div>

      <button className="button" type="submit" disabled={pending} style={{ width: "100%" }}>
        {pending ? "Submitting…" : "Submit enquiry"}
      </button>
    </form>
  );
}
