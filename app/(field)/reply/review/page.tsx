import { connection } from "next/server";
import { redirect } from "next/navigation";
import Shell from "@/components/handheld/Shell";
import { auth } from "@/auth";
import { replyDb } from "@/lib/reply-db.mjs";
import { replyFlagOn, reviewerAllowed } from "@/lib/reply.mjs";
import { acceptCorrection, deleteCorrection, rejectCorrection } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Correction queue" };

export default async function ReviewQueue({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  await connection();
  const session = await auth();
  const email = session?.user?.email;
  if (!email) redirect("/?signin=1");
  const params = await searchParams;
  const allowed = replyFlagOn(process.env) && reviewerAllowed(process.env, email);
  const store = allowed ? replyDb() : null;
  let rows: { id: string; page: string; statement: string; source: string; email: string }[] = [];
  if (store) {
    try {
      rows = await store.listPending();
    } catch {
      rows = [];
    }
  }
  return (
    <Shell page="index">
      <div className="screens-plain">
        <div className="lcd lcd-index" id="main" tabIndex={-1}>
          <p className="kicker">Private</p>
          <h1 className="page-title">Correction queue</h1>
          {params.done === "accepted" ? <p role="status">Accepted. The public log can show that entry.</p> : null}
          {params.done === "rejected" ? <p role="status">Not published.</p> : null}
          {params.done === "deleted" ? <p role="status">Deleted. It was not published.</p> : null}
          {params.done === "no" ? <p role="status">That action did not change the queue.</p> : null}
          {allowed ? null : <p>This queue is not available.</p>}
          {rows.map((row) => (
            <article key={row.id} className="reply-queue">
              <p>{row.page}</p>
              <p>{row.statement}</p>
              <p><a href={row.source}>{row.source}</a></p>
              <p>{row.email}</p>
              <form action={acceptCorrection}>
                <input type="hidden" name="id" value={row.id} />
                <label htmlFor={"was-" + row.id}>What the record said</label>
                <textarea id={"was-" + row.id} name="was" required rows={3} />
                <label htmlFor={"now-" + row.id}>What it says now</label>
                <textarea id={"now-" + row.id} name="now" required rows={3} />
                <button className="reply-btn" type="submit">Accept</button>
              </form>
              <form action={rejectCorrection}>
                <input type="hidden" name="id" value={row.id} />
                <button className="reply-btn" type="submit">Do not publish</button>
              </form>
              <form action={deleteCorrection}>
                <input type="hidden" name="id" value={row.id} />
                <button className="reply-btn" type="submit">Delete</button>
              </form>
            </article>
          ))}
        </div>
      </div>
    </Shell>
  );
}
