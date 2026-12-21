"use server";

import { redirect } from "next/navigation";
import { getAuth } from "@/auth";
import { emailLooksValid, signInReady } from "@/lib/auth-account.mjs";

function rethrowRedirect(error: unknown) {
  if (error && typeof error === "object" && "digest" in error && typeof error.digest === "string" && error.digest.startsWith("NEXT_REDIRECT")) {
    throw error;
  }
}

export async function requestLink(formData: FormData) {
  if (!signInReady(process.env)) redirect("/?signin=1");
  const email = String(formData.get("email") || "");
  if (!emailLooksValid(email)) redirect("/?signin=1&invalid=1");
  const next = getAuth();
  if (!next) redirect("/?signin=1");
  try {
    await next.signIn("resend", { email, redirectTo: "/account" });
  } catch (error) {
    rethrowRedirect(error);
    const limited = error && typeof error === "object" && ("type" in error && error.type === "AccessDenied" || "name" in error && error.name === "AccessDenied");
    if (limited) redirect("/?signin=1&limited=1");
    redirect("/?signin=1&error=1");
  }
}
