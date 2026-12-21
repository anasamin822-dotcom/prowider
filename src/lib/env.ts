// Central place for environment configuration. Everything is read lazily so a
// missing value fails where it is used, with a message that says what to set.
export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  return url;
}

export function webhookSecret(): string {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) throw new Error("PAYMENT_WEBHOOK_SECRET is not configured");
  return secret;
}

export function testToolsToken(): string {
  const token = process.env.TEST_TOOLS_TOKEN;
  if (!token) throw new Error("TEST_TOOLS_TOKEN is not configured");
  return token;
}
