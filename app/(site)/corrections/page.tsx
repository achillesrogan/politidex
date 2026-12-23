import { connection } from "next/server";
import PageHead from "@/components/PageHead";
import PageTrust from "@/components/PageTrust";
import ReplyForm from "@/components/ReplyForm";
import { correctionLogLines, publicCorrectionView } from "@/lib/corrections.mjs";
import { replyDb } from "@/lib/reply-db.mjs";
import { replyFormReady, replyPublicReady } from "@/lib/reply.mjs";
import { SITE } from "@/lib/site";
import log from "@/data/corrections.json";

export const dynamic = "force-dynamic";
export const metadata = { title: "Corrections" };
type FollowUp = { date: string; kind: string; note: string; now?: string; source?: string };
type Entry = { date: string; page: string; was: string; now: string; source: string; status?: string; amendments?: FollowUp[] };

export default async function Corrections({ searchParams }: { searchParams: Promise<{ reply?: string; page?: string; official?: string }> }) {
  await connection();
  const params = await searchParams;
  const pageHint = String(params.page || "").trim();
  const officialHint = String(params.official || "").trim();
  const defaultPage = [officialHint, pageHint].filter(Boolean).join(" — ");
  const entries = ((log.entries as Entry[]) || []).map((entry) => publicCorrectionView(entry)).filter(Boolean) as Entry[];
  let published: Entry[] = [];
  if (replyPublicReady(process.env)) {
    try {
      const store = replyDb();
      published = store ? ((await store.listPublic()) as Entry[]) : [];
    } catch {
      published = [];
    }
  }
  const shown = entries.concat(published);
  const ready = replyFormReady(process.env);
  const notice = params.reply === "sent" || params.reply === "unavailable" || params.reply === "source" ? params.reply : null;
  return (
    <div className="max-w-3xl">
      <PageHead kicker="Accountability" title="Corrections" dek="We correct errors openly. Every correction is dated and listed here." />
      <PageTrust />
      <div className="prose-news">
        <h2>Report an error</h2>
        <p>Email <a href={`mailto:${SITE.correctionsEmail}`}>{SITE.correctionsEmail}</a> with the page link, what is wrong, and a link to a public record that shows the correct information. Please do not send private personal information about anyone.</p>
        <h2>How we handle reports</h2>
        <ol>
          <li>We check the report against the cited primary source and any source you provide.</li>
          <li>If the record supports the correction, we fix the claim, re-run verification, and log the change below.</li>
          <li>If an official source itself is later amended, we update to the amended record and note the date.</li>
        </ol>
        <p>Politidex is maintained by a small volunteer team; we do not promise a fixed response time, but corrections take priority over new features.</p>
        <h2>Corrections log</h2>
      </div>
<ReplyForm ready={ready} siteKey={ready ? process.env.TURNSTILE_SITE_KEY : ""} notice={notice} defaultPage={defaultPage} />
      {shown.length === 0 ? (
        <p className="newspaper-card p-5 text-[var(--color-muted)]">No corrections have been logged.</p>
      ) : (
        <ul className="grid gap-3">{shown.map((e, i) => {
          const lines = correctionLogLines(e);
          const original = lines[0];
          const followUps = lines.slice(1);
          return (
            <li key={i} className="newspaper-card p-4">
              <strong>{original.date}</strong> — {original.text} {original.source ? <>(<a className="link" href={original.source}>source</a>)</> : null}
              {e.status === "amended" || e.status === "retracted" ? <p>{e.status === "retracted" ? "This entry is marked retracted." : "This entry is marked amended."}</p> : null}
              {followUps.length ? (
                <ul>
                  {followUps.map((note, noteIndex) => (
                    <li key={noteIndex}><strong>{note.date}</strong> — {note.text}{note.source ? <> (<a className="link" href={note.source}>source</a>)</> : null}</li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}</ul>
      )}
    </div>
  );
}
