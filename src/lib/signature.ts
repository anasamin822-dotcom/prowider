import { createHmac, timingSafeEqual } from "node:crypto";

/** Signature format: sha256=<hex hmac of the raw request body>. */
export function signPayload(rawBody: string, secret: string): string {
  return `sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;
}

export function isValidSignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const expected = signPayload(rawBody, secret);
  const given = Buffer.from(header.trim(), "utf8");
  const wanted = Buffer.from(expected, "utf8");
  if (given.length !== wanted.length) return false;
  return timingSafeEqual(given, wanted);
}
