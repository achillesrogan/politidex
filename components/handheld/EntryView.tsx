import Link from "next/link";
import CareerRecord from "@/components/CareerRecord";
import Fact from "@/components/Fact";
import { BAR_NOTE, CONNECTION_NOTE, SEGMENTS, committeeColor, listedCommittees, segmentsFilled } from "@/lib/handheld.mjs";
import type { Career } from "@/lib/career-record.mjs";
import Shell, { ControlsBar } from "./Shell";
import HandheldBehavior from "./HandheldBehavior";
import PortraitImage from "./PortraitImage";

type Cited = { value: string; claim: string };
type Stat = { label: string; display: string | null; raw: number | null; max: number; claim?: string | null; source?: string | null; retrieved?: string | null; note?: string; applicable?: boolean };

export default function EntryView({
  entry,
  slugs,
  preface,
}: {
  preface?: React.ReactNode;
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
    stats: Stat[];
    career: Career | null;
    bills: { claim: string; label: string; title: string | null; date: string | null; url: string | null }[];
    givers: { claim: string; name: string; amount: number; count: number; url: string | null }[];
    note: string | null;
    prev: { slug: string; numberLabel: string | null; name: string } | null;
    next: { slug: string; numberLabel: string | null; name: string } | null;
    total: number;
  };
  slugs: string[];
}) {
  const committees = listedCommittees(entry.committees, true);
  const backdrop = committeeColor(committees[0]?.name || entry.name);
  const member = entry.memberHref;
  const executive = entry.chamber === "executive";
  return (
    <Shell page="entry" preface={preface}>
      <HandheldBehavior mode="entry" slug={entry.slug} total={entry.total} slugs={slugs} prevHref={entry.prev ? "/p/" + entry.prev.slug : "/people"} nextHref={entry.next ? "/p/" + entry.next.slug : "/people"} />
      <div className="screens-entry is-booting" id="entry-screens">
        <section className="lcd lcd-portrait">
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
                <CitedFact fact={entry.citations.party} chip />
              </div>
              <h1 className="page-title">{entry.name}</h1>
              <p className="species">
                <CitedFact fact={entry.citations.office} />
                {" · "}
                <RegionFacts executive={executive} state={entry.citations.state} district={entry.citations.district} />
              </p>
              <p className="meta"><CitedFact fact={entry.citations.party} /></p>
              {committees.length ? (
                <div className="badges">
                  {committees.map((item) => {
                    const color = committeeColor(item.name);
                    return (
                      <Fact key={item.name} claim={item.claim} className="badge-fact">
                        <span className="badge" style={{ background: color.bg, color: color.fg }}>{item.name}</span>
                      </Fact>
                    );
                  })}
                </div>
              ) : <span className="na">{executive ? "Not applicable" : "Committee assignments not available"}</span>}
            </div>
          </div>
        </section>
        <section className="lcd lcd-data">
          <ul className="tablist" role="tablist" aria-label="Entry sections" aria-orientation="horizontal">
            {["Record", "Path", "Posts", "Bills", "Givers", "Note"].map((label, index) => {
              const id = label.toLowerCase();
              return (
                <li key={id} role="presentation">
                  <button type="button" role="tab" id={"tab-" + id} aria-controls={"panel-" + id} aria-selected={index === 0 ? "true" : "false"} tabIndex={index === 0 ? 0 : -1}>{label}</button>
                </li>
              );
            })}
          </ul>
          <div className="tab-panel" role="tabpanel" id="panel-record" aria-labelledby="tab-record">
            <h2>Recorded figures</h2>
            <p className="hint">Raw counts and dollar amounts. Not scores, ratings, or ranks.</p>
            <p className="bar-note">{BAR_NOTE}</p>
            <div className="facts">
              {entry.stats.map((stat) => <StatRow key={stat.label} stat={stat} />)}
            </div>
          </div>
          <div className="tab-panel" role="tabpanel" id="panel-path" aria-labelledby="tab-path" hidden>
            <h2>Career path</h2>
            <p className="hint">Congressional terms only. Offices before Congress are not in this build. Congress.gov records a special-election or appointed start as that Congress’s start year.</p>
            {entry.career ? <CareerRecord career={entry.career} /> : <p className="na">{executive ? "Not applicable" : "Career path not available"}</p>}
            {member ? <p className="cite"><a href={member} rel="noopener noreferrer">Congress.gov member page</a></p> : null}
          </div>
          <div className="tab-panel" role="tabpanel" id="panel-posts" aria-labelledby="tab-posts" hidden>
            <h2>Posts</h2>
            <p className="hint">Current full-committee roles from the production profile. Chamber leadership titles are not available in that profile.</p>
            {committees.length ? (
              <ul className="posts">
                {committees.map((item) => (
                  <li key={item.name}><Fact claim={item.claim}><strong>{item.role || "Member"}, {item.name}</strong></Fact></li>
                ))}
              </ul>
            ) : <p className="na">{executive ? "Not applicable" : "Posts not available"}</p>}
          </div>
          <div className="tab-panel" role="tabpanel" id="panel-bills" aria-labelledby="tab-bills" hidden>
            <h2>Recently listed sponsored bills, 119th Congress</h2>
            <p className="hint">Items stored on the production profile. Titles that are not in that profile are not filled in.</p>
            {entry.bills.length ? (
              <ul className="bills">
                {entry.bills.map((bill) => (
                  <li key={bill.claim}>
                    <Fact claim={bill.claim}>{bill.url ? <a className="bill-id" href={bill.url} rel="noopener noreferrer">{bill.label}</a> : bill.label} {bill.title || "Title not available"} {bill.date ? <span className="bill-date">Introduced {bill.date}</span> : null}</Fact>
                  </li>
                ))}
              </ul>
            ) : <p className="na">{executive ? "Not applicable" : "Sponsored bills not available"}</p>}
          </div>
          <div className="tab-panel" role="tabpanel" id="panel-givers" aria-labelledby="tab-givers" hidden>
            <h2>Top political-committee givers, 2025–26 cycle</h2>
            <p className="hint">Committee-level givers only. Individual donors are not shown. {CONNECTION_NOTE}</p>
            {entry.givers.length ? (
              <div className="pacs">
                {entry.givers.map((giver) => (
                  <div className="pac" key={giver.claim}>
                    <Fact claim={giver.claim}>
                      {giver.url ? <a href={giver.url} rel="noopener noreferrer">{giver.name}</a> : giver.name}
                      {" — "}{usd(giver.amount)} ({giver.count} {giver.count === 1 ? "payment" : "payments"})
                    </Fact>
                  </div>
                ))}
              </div>
            ) : <p className="na">Committee givers not available</p>}
          </div>
          <div className="tab-panel" role="tabpanel" id="panel-note" aria-labelledby="tab-note" hidden>
            <h2>From the official record</h2>
            <p className="flavor">{entry.note ? (entry.career && entry.career.terms[0] ? <span data-career-fact="" data-source={entry.career.terms[0].href} data-retrieved={entry.career.terms[0].retrieved_at}>{entry.note}</span> : entry.note) : "A term restatement is not available."}</p>
            <p className="hint">This sentence restates official congressional terms when those terms are in the career compilation. It is not an official biographical sketch.</p>
          </div>
        </section>
      </div>
      <ControlsBar hint="Left and right change entry. Up and down change tab. B returns to the index. Compare is not part of this version." backHref="/people" aLabel="Compare" aDisabled />
      <nav className="pager" aria-label="Adjacent entries">
        {entry.prev ? <Link href={"/p/" + entry.prev.slug}><div className="dir">Previous</div><strong>{entry.prev.numberLabel ? "No. " + entry.prev.numberLabel + " · " : ""}{entry.prev.name}</strong></Link> : <span />}
        {entry.next ? <Link href={"/p/" + entry.next.slug} style={{ textAlign: "right" }}><div className="dir">Next</div><strong>{entry.next.numberLabel ? "No. " + entry.next.numberLabel + " · " : ""}{entry.next.name}</strong></Link> : <span />}
      </nav>
    </Shell>
  );
}

function StatRow({ stat }: { stat: Stat }) {
  if (stat.display == null) {
    return (
      <div className="fact">
        <div className="fact-label">{stat.label}</div>
        <div className="fact-value na">{stat.applicable === false ? "Not applicable" : "Not available"}</div>
        {stat.note ? <p className="hint">{stat.note}</p> : null}
      </div>
    );
  }
  const on = segmentsFilled(stat.raw, stat.max);
  const value = stat.claim
    ? <Fact claim={stat.claim}>{stat.display}</Fact>
    : stat.source && stat.retrieved
      ? <span data-career-fact="" data-source={stat.source} data-retrieved={stat.retrieved}>{stat.display}</span>
      : <span>{stat.display}</span>;
  return (
    <div className="fact">
      <div className="fact-label">{stat.label}</div>
      <div className="fact-value">{value}</div>
      <div className="segbar" aria-hidden="true">{Array.from({ length: SEGMENTS }, (_, i) => <i key={i} className={i < on ? "on" : ""} />)}</div>
    </div>
  );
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
    return <span data-career-fact="" data-source={portrait.src} data-retrieved={portrait.retrieved}>{portrait.attribution}</span>;
  }
  return <>{portrait.attribution}</>;
}

function CitedFact({ fact, chip }: { fact: Cited | null; chip?: boolean }) {
  if (!fact) return <span className="na">Not available</span>;
  const value = chip ? <span className="party-mark">{fact.value}</span> : fact.value;
  return <Fact claim={fact.claim}>{value}</Fact>;
}

function RegionFacts({ executive, state, district }: { executive: boolean; state: Cited | null; district: Cited | null }) {
  if (executive) return <span className="na">Not applicable</span>;
  if (!state && !district) return <span className="na">Not available</span>;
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

function usd(amount: number) {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}
