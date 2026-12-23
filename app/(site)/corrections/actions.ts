"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { replyDb } from "@/lib/reply-db.mjs";
import { sendReplyMail, submitReply, verifyTurnstileToken } from "@/lib/reply.mjs";

function hostName(value: string | null) {
  return String(value || "").split(",")[0].trim().split(":")[0].toLowerCase();
}

export async function submitCorrection(formData: FormData) {
  const headerList = await headers();
  const result = await submitReply({
    env: process.env,
    input: {
      email: String(formData.get("email") || ""),
      page: String(formData.get("page") || ""),
      statement: String(formData.get("statement") || ""),
      sourceUrl: String(formData.get("source_url") || ""),
      token: String(formData.get("cf-turnstile-response") || ""),
    },
    ip: headerList.get("x-real-ip"),
    hostname: hostName(headerList.get("x-forwarded-host") || headerList.get("host")),
    store: replyDb(),
    verifyTurnstile: verifyTurnstileToken,
    sendMail: sendReplyMail,
    origin: process.env.AUTH_URL || "https://www.politidex.icu",
  });
  if (result.ok) redirect("/corrections?reply=sent");
  if (result.reason === "source") redirect("/corrections?reply=source");
  redirect("/corrections?reply=unavailable");
}
