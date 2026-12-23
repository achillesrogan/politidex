import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";
import Fact from "@/components/Fact";
import { fmtDate } from "@/lib/dates";
import { missingFactLabel } from "@/lib/fact-gap.mjs";
import { committeeColor, listedCommittees } from "@/lib/handheld.mjs";
import Shell from "./Shell";
import HandheldBehavior from "./HandheldBehavior";
import PortraitImage from "./PortraitImage";
import DeepRecord from "./DeepRecord";
import RecordCoverage from "./RecordCoverage";

type Cited = { value: string; claim: string };
type MeterFact = { display: string | null; applicable?: boolean; claim?: string | null; source?: string | null; retrieved?: string | null };

export default function EntryView({
  entry,
  slugs,
  preface,
  coverage,
  summary,
  toolbar,
  children,
}: {
  coverage?: { id: string; label: string; status: string }[] | null;
  preface?: React.ReactNode;
  summary?: string | null;
  toolbar?: React.ReactNode;
  children?: React.ReactNode;
  entry: {
    slug: string;
    numberLabel: string | null;
    name: string;
    party: string | null;
    chamber: string;
    bioguide: string | null;
    memberHref: string | null;
    category: string | null;
    office: string | null;
    region: string | null;
    portrait: { src: string; attribution: string; retrieved: string | null; sourceUrl?: string | null } | null;
    citations: { office: Cited | null; party: Cited | null; state: Cited | null; district: Cited | null };
    committees: { name: string; role: string; claim: string }[];
    terms: MeterFact | null;
    receipts: MeterFact | null;
    prev: { slug: string; numberLabel: string | null; name: string } | null;
    next: { slug: string; numberLabel: string | null; name: string } | null;
    total: number;
  };
  slugs: string[];
}) {
  const committees = listedCommittees(entry.committees, true);
  const backdrop = committeeColor(committees[0]?.name || entry.name);
  const executive = entry.chamber === "executive";
  return (
    <Shell page="entry" preface={preface}>
      <HandheldBehavior mode="entry" slug={entry.slug} total={entry.total} slugs={slugs} prevHref={entry.prev ? "/p/" + entry.prev.slug : "/"} nextHref={entry.next ? "/p/" + entry.next.slug : "/"} />
      <div id="main" tabIndex={-1}>
      <Breadcrumbs items={[{ href: "/", label: "Browse" }, { label: entry.name }]} />
      <div className="screens-entry is-booting" id="entry-screens">
        <section className="lcd lcd-portrait" id="overview">
          <div className="lcd-body">
            <PortraitImage
              src={entry.portrait ? entry.portrait.src : null}
              name={entry.name}
              attribution={entry.portrait ? entry.portrait.attribution : null}
              initials={initials(entry.name)}
              backdrop={backdrop.bg}
              credit={entry.portrait ? <PortraitCredit portrait={entry.portrait} /> : null}
              fallbackCaption={<>Official portrait not available. {entry.bioguide ? "Bioguide ID " + entry.bioguide + "." : ""}</>}
            />
            <div className="entry-copy-id">
              <p className="boot-status" id="boot-status">Scanning record…</p>
              <div className="entry-id">
                <span className="num">{entry.numberLabel ? "No. " + entry.numberLabel : "No. —"}</span>
                {executive ? <span className="party-mark">Executive</span> : <CitedFact fact={entry.citations.party} chip />}
              </div>
              <h1 className="page-title">{entry.name}</h1>
              <p className="species">
                <CitedFact fact={entry.citations.office} />
                {executive ? null : (
                  <>
                    {" · "}
                    <RegionFacts executive={executive} state={entry.citations.state} district={entry.citations.district} />
                  </>
                )}
              </p>
              {executive ? <p className="meta">Executive branch</p> : <p className="meta"><CitedFact fact={entry.citations.party} /></p>}
              {committees.length ? (
                <div className="badges">
                  {committees.map((item) => {
                    const color = committeeColor(item.name);
                    return (
                      <Fact key={item.name} claim={item.claim} className="badge-fact">
                        <span className="badge" data-committee-group={color.group} style={{ background: color.bg, color: color.fg }}>{item.name}</span>
                      </Fact>
                    );
                  })}
                </div>
              ) : null}
              {executive ? null : <p className="meta">Terms served: <MeterValue fact={entry.terms} executive={executive} /></p>}
              {executive && !entry.receipts ? null : <p className="meta">Current-cycle receipts: <MeterValue fact={entry.receipts} executive={false} /></p>}
              {summary ? <p className="profile-summary profile-header-summary">{summary}</p> : null}
              {toolbar ? <div className="profile-action-bar">{toolbar}</div> : null}
              {coverage && coverage.length ? <RecordCoverage sections={coverage} /> : null}
            </div>
          </div>
        </section>
        {children || <DeepRecord slug={entry.slug} chamber={entry.chamber} />}
      </div>
      <nav className="pager" aria-label="Adjacent entries">
        {entry.prev ? <Link className="console-btn" href={"/p/" + entry.prev.slug}>Previous<span>{entry.prev.numberLabel ? "No. " + entry.prev.numberLabel + " · " : ""}{entry.prev.name}</span></Link> : <span />}
        {entry.next ? <Link className="console-btn" href={"/p/" + entry.next.slug}>Next<span>{entry.next.numberLabel ? "No. " + entry.next.numberLabel + " · " : ""}{entry.next.name}</span></Link> : <span />}
      </nav>
      </div>
    </Shell>
  );
}

function MeterValue({ fact, executive }: { fact: MeterFact | null; executive: boolean }) {
  if (fact && fact.applicable === false) return <span className="na">{missingFactLabel(false)}</span>;
  if (!fact || !fact.display) return <span className="na">{missingFactLabel(executive ? false : undefined)}</span>;
  if (fact.claim) return <Fact claim={fact.claim}>{fact.display}</Fact>;
  if (fact.source && fact.retrieved) return <span data-career-fact="" data-source={fact.source} data-retrieved={fact.retrieved}>{fact.display} <a className="cite" href={fact.source} rel="noopener noreferrer">source</a> <span className="cite">retrieved {fmtDate(fact.retrieved)}</span></span>;
  return <span>{fact.display}</span>;
}

function isCongressSource(url: string) {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/\.$/, "");
    return host === "congress.gov" || host.endsWith(".congress.gov");
  } catch {
    return false;
  }
}

function PortraitCredit({ portrait }: { portrait: { src: string; attribution: string; retrieved: string | null; sourceUrl?: string | null } }) {
  // Only congress.gov depiction credits go through the career-fact checker (congress.gov / fec.gov / lda.gov).
  if (portrait.retrieved && isCongressSource(portrait.src)) {
    return <span data-career-fact="" data-source={portrait.src} data-retrieved={portrait.retrieved}>{portrait.attribution} <a className="cite" href={portrait.src} rel="noopener noreferrer">source</a> <span className="cite">retrieved {fmtDate(portrait.retrieved)}</span></span>;
  }
  return <>{portrait.attribution}</>;
}

function CitedFact({ fact, chip }: { fact: Cited | null; chip?: boolean }) {
  if (!fact) return <span className="na">{missingFactLabel(undefined)}</span>;
  const value = chip ? <span className="party-mark">{fact.value}</span> : fact.value;
  return <Fact claim={fact.claim}>{value}</Fact>;
}

function RegionFacts({ executive, state, district }: { executive: boolean; state: Cited | null; district: Cited | null }) {
  if (executive) return <span className="na">Not applicable</span>;
  if (!state && !district) return <span className="na">{missingFactLabel(undefined)}</span>;
  return (
    <>
      {state ? <Fact claim={state.claim}>{state.value}</Fact> : null}
      {state && district ? " · " : null}
      {district ? <Fact claim={district.claim}>{district.value}</Fact> : null}
    </>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(-2).map((part) => part.slice(0, 1)).join("").toUpperCase();
}

