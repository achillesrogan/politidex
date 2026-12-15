import { Fragment } from "react";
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
      <div className="tag text-[var(--color-muted)]">Reference</div>
      <details className="reading-fold" open>
        <summary>
          <h1 className="font-display text-3xl sm:text-5xl font-black leading-tight mt-1 masthead-shadow">Definitions</h1>
        </summary>
        <div className="reading-fold-body">
          <p className="mt-3 mb-8 border-b-4 border-double border-[var(--color-ink)] pb-4 text-xl text-[var(--color-muted)] max-w-3xl">Plain-language definitions of terms used on Politidex, each with an official reference.</p>
          <dl className="reading-defs">
            {READING_TERMS.map((term: ReadingTerm) => (
              <Fragment key={term.id}>
                <dt id={term.id} className="font-display text-xl font-bold">{term.title}</dt>
                <dd className="mt-1">{term.plain} <a className="link text-sm" href={term.source_url} rel="noopener noreferrer">Official reference</a></dd>
              </Fragment>
            ))}
            {TERMS.map(([t, d, u]) => (
              <Fragment key={t}>
                <dt id={t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")} className="font-display text-xl font-bold">{t}</dt>
                <dd className="mt-1">{d} <a className="link text-sm" href={u} rel="noopener noreferrer">Official reference</a></dd>
              </Fragment>
            ))}
          </dl>
        </div>
      </details>
    </div>
  );
}
