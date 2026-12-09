"use server";

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { replyDb } from "@/lib/reply-db.mjs";
import { acceptReply, deleteReply, rejectReply } from "@/lib/reply.mjs";

async function reviewerEmail() {
  const session = await auth();
  return session?.user?.email || "";
}

export async function acceptCorrection(formData: FormData) {
  const result = await acceptReply({
    env: process.env,
    reviewerEmail: await reviewerEmail(),
    id: String(formData.get("id") || ""),
    was: String(formData.get("was") || ""),
    nowText: String(formData.get("now") || ""),
    store: replyDb(),
  });
  redirect(result.ok ? "/reply/review?done=accepted" : "/reply/review?done=no");
}

export async function rejectCorrection(formData: FormData) {
  const result = await rejectReply({
    env: process.env,
    reviewerEmail: await reviewerEmail(),
    id: String(formData.get("id") || ""),
    store: replyDb(),
  });
  redirect(result.ok ? "/reply/review?done=rejected" : "/reply/review?done=no");
}

export async function deleteCorrection(formData: FormData) {
  const result = await deleteReply({
    env: process.env,
    reviewerEmail: await reviewerEmail(),
    id: String(formData.get("id") || ""),
    store: replyDb(),
  });
  redirect(result.ok ? "/reply/review?done=deleted" : "/reply/review?done=no");
}
