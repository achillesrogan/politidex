import Fact from "@/components/Fact";
import { verified } from "@/lib/data";

export default function ProfileVotingRecord({
  analysis,
  recentVotes,
  nonvoting,
  notes,
}: {
  analysis: any;
  recentVotes: any[];
  nonvoting?: boolean;
  notes?: { kind?: string; text: string }[];
}) {
  const missed = !nonvoting && analysis && analysis.missed && verified(analysis.missed.claim) ? analysis.missed : null;
  const present = analysis && analysis.present && verified(analysis.present.claim) ? analysis.present : null;
  const partyLine = !nonvoting && analysis && analysis.party_line && verified(analysis.party_line.claim) ? analysis.party_line : null;
  const divergence = !nonvoting && analysis && analysis.divergence && verified(analysis.divergence.claim) ? analysis.divergence : null;
  const votes = (recentVotes || []).filter((row) => verified(row.claim));
  const roleNotes = (notes || []).filter((note) => note && (note.kind === "nonvoting" || note.kind === "speaker" || note.kind === "freshman"));
  if (!missed && !present && !partyLine && !divergence && !votes.length && !roleNotes.length) return null;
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
      {votes.length ? (
        <>
          <h3>Recently listed roll calls</h3>
          <ul className="vote-list">
            {votes.map((vote) => (
              <li key={vote.claim}>
                <Fact claim={vote.claim}>
                  {vote.date}: {vote.position} on {vote.chamber} roll call {vote.roll}
                  {vote.question ? " (" + vote.question + ")" : ""}
                  {vote.legis ? " — " + vote.legis : ""}
                </Fact>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
