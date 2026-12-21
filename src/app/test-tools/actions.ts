"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { checkPasscode, TEST_TOOL_COOKIE } from "@/lib/testAuth";

export async function unlockTestTools(formData: FormData) {
  const passcode = String(formData.get("passcode") ?? "");
  if (!checkPasscode(passcode)) {
    redirect("/test-tools?error=1");
  }
  const store = await cookies();
  store.set(TEST_TOOL_COOKIE, passcode, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
  redirect("/test-tools");
}
