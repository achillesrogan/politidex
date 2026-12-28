import Fact from "@/components/Fact";
import { verified } from "@/lib/data";
import { earmarkBadgeLabel, earmarkCopyIsClean, earmarkForVote, earmarkNote, earmarkSources } from "@/lib/bill-earmarks.mjs";
import { votePurposeView } from "@/lib/bill-summaries.mjs";
import { billIndexFromProfile, billSummaryForVote, extrasForVote, votePlainSummary } from "@/lib/vote-summary.mjs";

function VotePlain({ vote, extras }: { vote: any; extras?: Record<string, any> }) {
  const summary = votePlainSummary(vote, extras);
  if (!summary) return null;
  const bill = billSummaryForVote(vote, extras);
  const purpose = votePurposeView(bill);
  const source = bill && typeof bill.source_url === "string" && bill.source_url.startsWith("https://www.congress.gov/") ? bill.source_url : "";
  return (
    <span className="vote-plain" data-vote-plain="">
      {summary}
      {purpose.show ? (
        <span className="vote-purpose" data-vote-purpose="">
          {" "}
          {purpose.label}: {purpose.text}
          {purpose.source_url ? (
            <>
              {" "}
              <a className="vote-plain-source cite" href={purpose.source_url} rel="noopener noreferrer">
                Congress.gov
              </a>
            </>
          ) : null}
        </span>
      ) : source ? (
        <>
          {" "}
          <a className="vote-plain-source cite" href={source} rel="noopener noreferrer">
            Congress.gov
          </a>
        </>
      ) : null}
    </span>
  );
}

function VoteEarmark({ vote, billEarmarks }: { vote: any; billEarmarks?: Record<string, any> }) {
  const record = earmarkForVote(vote, billEarmarks);
  if (!record) return null;
  const note = earmarkNote(record);
  const badge = earmarkBadgeLabel(record);
  if (!note || !earmarkCopyIsClean(note) || !earmarkCopyIsClean(badge)) return null;
  const sources = earmarkSources(record);
  return (
    <span className="vote-earmark">
      <span className="vote-earmark-badge" data-earmark-badge="">{badge}</span>
      <span className="vote-earmark-note" data-earmark-note="">
        {note}
        {sources.length ? (
          <>
            {" "}
            {sources.map((source, index) => (
              <span key={source.url}>
                {index ? " · " : ""}
                <a className="vote-earmark-source cite" href={source.url} rel="noopener noreferrer">
                  {source.label}
                </a>
              </span>
            ))}
          </>
        ) : null}
      </span>
    </span>
  );
}

export default function ProfileVotingRecord({
  analysis,
  recentVotes,
  nonvoting,
  notes,
  votePatterns,
  bills,
  cosponsors,
  billSummaries,
  billEarmarks,
}: {
  analysis: any;
  recentVotes: any[];
  nonvoting?: boolean;
  notes?: { kind?: string; text: string }[];
  votePatterns?: any;
  bills?: any[];
  cosponsors?: any[];
  billSummaries?: Record<string, any>;
  billEarmarks?: Record<string, any>;
}) {
  const missed = !nonvoting && analysis && analysis.missed && verified(analysis.missed.claim) ? analysis.missed : null;
  const present = analysis && analysis.present && verified(analysis.present.claim) ? analysis.present : null;
  const partyLine = !nonvoting && analysis && analysis.party_line && verified(analysis.party_line.claim) ? analysis.party_line : null;
  const divergence = !nonvoting && analysis && analysis.divergence && verified(analysis.divergence.claim) ? analysis.divergence : null;
  const votes = (recentVotes || []).filter((row) => verified(row.claim));
  const roleNotes = (notes || []).filter((note) => note && (note.kind === "nonvoting" || note.kind === "speaker" || note.kind === "freshman"));
  const split = votePatterns && votePatterns.party_split && verified(votePatterns.party_split.claim) ? votePatterns.party_split : null;
  const bipartisan = votePatterns && votePatterns.bipartisan_cosponsorship && verified(votePatterns.bipartisan_cosponsorship.claim) ? votePatterns.bipartisan_cosponsorship : null;
  const areas = ((votePatterns && votePatterns.policy_areas) || []).filter((row: any) => verified(row.claim));
  const nominations = votePatterns && votePatterns.nominations && verified(votePatterns.nominations.claim) ? votePatterns.nominations : null;
  const billIndex = billIndexFromProfile({ bills, cosponsors });
  if (!missed && !present && !partyLine && !divergence && !votes.length && !roleNotes.length && !split && !bipartisan && !areas.length && !nominations) return null;
  const total = analysis && Number.isFinite(analysis.total) ? analysis.total : null;
  return (
    <section className="lcd profile-section" id="voting-record" aria-labelledby="voting-record-heading">
      <h2 id="voting-record-heading">Voting record</h2>
      <p className="hint">Raw roll-call counts from the official House Clerk or Senate tally. Absences can reflect illness, family leave, or official duties. These figures are not a score or rank.</p>
      {roleNotes.length ? (
        <ul className="vote-facts">
          {roleNotes.map((note) => (
            <li key={note.kind + note.text}>{note.text}</li>
          ))}
        </ul>
      ) : null}
      <ul className="vote-facts">
        {missed ? (
          <li>
            <Fact claim={missed.claim}>
              Missed votes: {(Number(missed.rate) * 100).toFixed(1)}% ({missed.count}/{total ?? "—"})
            </Fact>
          </li>
        ) : null}
        {present ? (
          <li>
            <Fact claim={present.claim}>Voted Present: {present.count}</Fact>
          </li>
        ) : null}
        {partyLine ? (
          <li>
            <Fact claim={partyLine.claim}>
              Yea/Nay votes with the majority of the listed party: {partyLine.with} of {partyLine.of} ({(Number(partyLine.rate) * 100).toFixed(1)}%)
            </Fact>
          </li>
        ) : null}
        {divergence ? (
          <li>
            <Fact claim={divergence.claim}>
              Measures where procedural and final-passage votes pointed in opposite directions: {divergence.count} of {divergence.of}
            </Fact>
          </li>
        ) : null}
      </ul>
      {split || bipartisan || areas.length || nominations ? (
        <div id="vote-patterns">
          <h3>Voting & Policy Pattern Breakdown</h3>
          <p className="hint">Counts from official House Clerk or Senate roll calls and Congress.gov policy areas. These figures are not a score, rank, grade, or verdict. <a href="/methodology#voting-pattern-breakdown">Published method</a>.</p>
          <ul className="vote-facts">
            {split ? (
              <li>
                <Fact claim={split.claim}>
                  Party-split votes with own party majority: {split.own_party} of {split.eligible}. With the other party majority: {split.other_party} of {split.eligible}.
                </Fact>
              </li>
            ) : null}
            {bipartisan ? (
              <li>
                <Fact claim={bipartisan.claim}>
                  Cosponsored bills whose sponsor is from another party: {bipartisan.other_party} of {bipartisan.of}
                  {bipartisan.share != null ? " (" + (Number(bipartisan.share) * 100).toFixed(1) + "%)" : ""}.
                </Fact>
              </li>
            ) : null}
            {areas.map((row: any) => (
              <li key={row.group}>
                <Fact claim={row.claim}>
                  {row.group}: Yea {row.yea}, Nay {row.nay}
                </Fact>
                {row.votes && row.votes.length ? (
                  <ul className="vote-list">
                    {row.votes.map((vote: any) => (
                      <li key={(vote.id || "") + vote.roll}>
                        <a href={vote.source_url} rel="noopener noreferrer">
                          {vote.chamber} roll call {vote.roll}
                          {vote.legis ? " — " + vote.legis : ""}
                        </a>
                        <VotePlain vote={vote} extras={extrasForVote(vote, billIndex, billSummaries)} />
                        <VoteEarmark vote={vote} billEarmarks={billEarmarks} />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
            {nominations ? (
              <li>
                <Fact claim={nominations.claim}>
                  Senate nomination votes: Yea {nominations.yea}, Nay {nominations.nay}, Present {nominations.present}, Not Voting {nominations.not_voting}.
                </Fact>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
      {votes.length ? (
        <>
          <h3>Recently listed roll calls</h3>
          <p className="hint">Each line restates the official roll-call question and measure in one plain-English sentence, with the official Congress.gov title or CRS summary when that text is on file.</p>
          <ul className="vote-list">
            {votes.map((vote) => (
              <li key={vote.claim}>
                <Fact claim={vote.claim}>
                  {vote.date}: {vote.position} on {vote.chamber} roll call {vote.roll}
                  {vote.question ? " (" + vote.question + ")" : ""}
                  {vote.legis ? " — " + vote.legis : ""}
                  <VotePlain vote={vote} extras={extrasForVote(vote, billIndex, billSummaries)} />
                  <VoteEarmark vote={vote} billEarmarks={billEarmarks} />
                </Fact>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
