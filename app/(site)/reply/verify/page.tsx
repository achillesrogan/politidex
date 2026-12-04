import { connection } from "next/server";
import { replyDb } from "@/lib/reply-db.mjs";
import { confirmReply, replyFlagOn } from "@/lib/reply.mjs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Confirm a correction" };

export default async function ConfirmCorrection({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  await connection();
  const params = await searchParams;
  const store = replyFlagOn(process.env) ? replyDb() : null;
  const result = store ? await confirmReply({ store, token: params.token }) : { ok: false };
  return (
    <div className="max-w-3xl">
      <h1 className="page-title">Confirm a correction</h1>
      <p>{result.ok ? "Email confirmed. A person will review this. Nothing is published until then." : "This link is not valid."}</p>
    </div>
  );
}
