import { describe, expect, it } from "vitest";
import { isValidSignature, signPayload } from "../src/lib/signature";

const secret = "test-secret";
const body = JSON.stringify({ event_id: "evt_1", payment_id: 1, provider_id: 2, status: "success" });

describe("webhook signatures", () => {
  it("accepts a signature computed over the same body", () => {
    expect(isValidSignature(body, signPayload(body, secret), secret)).toBe(true);
  });

  it("rejects a tampered body", () => {
    const signature = signPayload(body, secret);
    expect(isValidSignature(body.replace("success", "failed"), signature, secret)).toBe(false);
  });

  it("rejects a different secret", () => {
    expect(isValidSignature(body, signPayload(body, "other"), secret)).toBe(false);
  });

  it("rejects a missing or malformed header", () => {
    expect(isValidSignature(body, null, secret)).toBe(false);
    expect(isValidSignature(body, "sha256=deadbeef", secret)).toBe(false);
    expect(isValidSignature(body, "not-a-signature", secret)).toBe(false);
  });
});
