"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/auth";
import { clientIp, emailLooksValid, sendLinkLimiter, signInReady } from "@/lib/auth-account.mjs";

export async function requestLink(formData: FormData) {
  if (!signInReady(process.env)) redirect("/login");
  const email = String(formData.get("email") || "");
  if (!emailLooksValid(email)) redirect("/login?invalid=1");
  const headerList = await headers();
  const ip = clientIp(headerList.get("x-forwarded-for"));
  if (!sendLinkLimiter.check({ email, ip }).ok) redirect("/login?limited=1");
  const next = getAuth();
  if (!next) redirect("/login");
  await next.signIn("resend", { email, redirectTo: "/account" });
}
