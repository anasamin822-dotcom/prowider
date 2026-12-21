import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const TEST_TOOL_COOKIE = "prowider_test_token";

function matches(candidate: string | undefined | null): boolean {
  const expected = process.env.TEST_TOOLS_TOKEN;
  if (!expected || !candidate) return false;
  const given = Buffer.from(candidate, "utf8");
  const wanted = Buffer.from(expected, "utf8");
  if (given.length !== wanted.length) return false;
  return timingSafeEqual(given, wanted);
}

/** Route handlers: header x-test-token or the cookie set by /test-tools. */
export async function isTestRequestAuthorized(request: Request): Promise<boolean> {
  const header = request.headers.get("x-test-token");
  if (matches(header)) return true;
  const store = await cookies();
  return matches(store.get(TEST_TOOL_COOKIE)?.value);
}

/** Server components: cookie only. */
export async function hasTestCookie(): Promise<boolean> {
  const store = await cookies();
  return matches(store.get(TEST_TOOL_COOKIE)?.value);
}

export function checkPasscode(value: string): boolean {
  return matches(value);
}
