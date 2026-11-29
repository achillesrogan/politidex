"use server";

import { redirect } from "next/navigation";
import { getAuth } from "@/auth";
import { writeNewsletterOptIn } from "@/lib/accounts-db.mjs";

export async function saveNewsletter(formData: FormData) {
  const next = getAuth();
  if (!next) redirect("/login");
  const session = await next.auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");
  try {
    const wrote = await writeNewsletterOptIn(userId, formData.get("newsletter") === "on");
    if (!wrote) redirect("/account?saved=0");
  } catch {
    redirect("/account?saved=0");
  }
  redirect("/account?saved=1");
}

export async function signOutAccount() {
  const next = getAuth();
  if (!next) redirect("/login");
  await next.signOut({ redirectTo: "/people" });
}
