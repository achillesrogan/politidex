"use server";

import { redirect } from "next/navigation";
import { getAuth } from "@/auth";
import { deleteAccount, writeNewsletterOptIn } from "@/lib/accounts-db.mjs";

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

export async function deleteAccountAction(formData: FormData) {
  const next = getAuth();
  if (!next) redirect("/login");
  const session = await next.auth();
  const userId = session?.user?.id;
  const email = session?.user?.email;
  if (!userId || !email) redirect("/login");
  if (formData.get("confirm") !== "yes") redirect("/account?delete=confirm");
  try {
    const removed = await deleteAccount(userId, email);
    if (!removed) redirect("/account?deleted=0");
  } catch {
    redirect("/account?deleted=0");
  }
  await next.signOut({ redirectTo: "/login?deleted=1" });
}

export async function signOutAccount() {
  const next = getAuth();
  if (!next) redirect("/login");
  await next.signOut({ redirectTo: "/people" });
}
