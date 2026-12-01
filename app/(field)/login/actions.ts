"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/auth";
import { consumeDbSignInLimit } from "@/lib/accounts-db.mjs";
import { emailLooksValid, signInReady, trustedRequestIp } from "@/lib/auth-account.mjs";

export async function requestLink(formData: FormData) {
  if (!signInReady(process.env)) redirect("/login");
  const email = String(formData.get("email") || "");
  if (!emailLooksValid(email)) redirect("/login?invalid=1");
  const headerList = await headers();
  const ip = await trustedRequestIp(headerList);
  let decision: { ok: boolean; reason?: string } = { ok: false, reason: "ip" };
  try {
    decision = await consumeDbSignInLimit({ email, ip });
  } catch {
    redirect("/login?error=1");
  }
  if (!decision.ok) redirect("/login?limited=1");
  const next = getAuth();
  if (!next) redirect("/login");
  await next.signIn("resend", { email, redirectTo: "/account" });
}
