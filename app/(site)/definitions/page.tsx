import PageHead from "@/components/PageHead";
import ReadingFold from "@/components/ReadingFold";
import { READING_TERMS, type ReadingTerm } from "@/lib/reading-terms.mjs";
export const metadata = { title: "Definitions" };
const TERMS: [string, string, string][] = [
  ["Roll-call vote", "A vote in which each member’s position is recorded by name. Voice votes and unanimous consent are not recorded by name.", "https://www.senate.gov/legislative/votes_new.htm"],
  ["Cloture", "The Senate procedure for ending debate on a pending matter; it generally requires three-fifths of senators duly chosen and sworn.", "https://www.senate.gov/about/powers-procedures/filibusters-cloture.htm"],
  ["Not Voting", "Recorded on an official tally when a member does not cast Yea, Nay, or Present on a roll call.", "https://clerk.house.gov/Votes"],
  ["Principal campaign committee", "The committee a federal candidate designates to receive contributions and make expenditures for their campaign.", "https://www.fec.gov/help-candidates-and-committees/registering-candidate/"],
  ["Cosponsor", "A member who formally adds their name in support of a bill introduced by another member (the sponsor).", "https://www.congress.gov/help/legislative-glossary"],
];
export default function Definitions() {
  return (
    <div className="max-w-3xl">
      <PageHead kicker="Reference" title="Definitions" dek="Plain-language definitions of terms used on Politidex, each with an official reference." />
      <div className="grid gap-4">
        {READING_TERMS.map((term: ReadingTerm, index) => (
          <ReadingFold key={term.id} open={index === 0} className="newspaper-card p-5" heading={<dt id={term.id} className="font-display text-xl font-bold">{term.title}</dt>}>
            <dd className="mt-1">{term.plain} <a className="link text-sm" href={term.source_url} rel="noopener noreferrer">Official reference</a></dd>
          </ReadingFold>
        ))}
        {TERMS.map(([t, d, u]) => {
          const id = t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          return (
          <ReadingFold key={t} className="newspaper-card p-5" heading={<dt id={id} className="font-display text-xl font-bold">{t}</dt>}>
            <dd className="mt-1">{d} <a className="link text-sm" href={u} rel="noopener noreferrer">Official reference</a></dd>
          </ReadingFold>
          );
        })}
      </div>
    </div>
  );
}
