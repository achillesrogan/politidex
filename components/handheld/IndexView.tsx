import Link from "next/link";
import { committeeColor, committeeFilterOptions, listedCommittees } from "@/lib/handheld.mjs";
import Shell from "./Shell";
import HandheldBehavior from "./HandheldBehavior";
import PortraitImage from "./PortraitImage";
import ZipLookup from "./ZipLookup";

export type IndexCard = {
  slug: string;
  numberLabel: string | null;
  name: string;
  party: string | null;
  kind?: string | null;
  chamber: string;
  state: string | null;
  region: string | null;
  category: string | null;
  office: string | null;
  portrait: { src: string; attribution: string } | null;
  committees: { name: string; role: string }[];
};

export default function IndexView({ cards, query = "" }: { cards: IndexCard[]; query?: string }) {
  const parties = [...new Set(cards.map((card) => card.party).filter((party): party is string => Boolean(party)))].sort();
  const states = [...new Set(cards.map((card) => card.state).filter((state): state is string => Boolean(state)))].sort();
  const committeeOptions = committeeFilterOptions(cards);
  return (
    <Shell page="index">
      <HandheldBehavior mode="index" total={cards.length} slugs={cards.map((card) => card.slug)} />
      <div className="screens-index">
        <div className="lcd lcd-index" id="main" tabIndex={-1}>
          <p className="kicker">Catalog · {cards.length} entries</p>
          <h1 className="page-title">A field guide to U.S. federal officials</h1>
          <p className="lede">Politidex is a free, nonpartisan public-record field guide to current members of Congress and executive officeholders. It brings together officeholders, committees, votes, bills, campaign finance, and lobbying filings from official government records, including Congress.gov, the FEC, Senate LDA, and GovInfo. Every published fact links to its primary source. Open a card to read an entry. Filters narrow the list.</p>
          <div className="filters" id="filters">
            <form className="filter-name-form" action="/" method="get" role="search">
              <div className="filter-group filter-name">
                <label htmlFor="name-filter">Name</label>
                <input id="name-filter" name="q" type="search" defaultValue={query} placeholder="Name" />
              </div>
            </form>
            <ZipLookup fieldsOnly />
            <details className="filter-more" id="filter-more">
              <summary className="filter-toggle">
                Filters
                <span className="filter-count" id="filter-count" hidden></span>
              </summary>
              <div className="filter-more-body">
                <div className="filter-group">
                  <label>Party</label>
                  <div className="chips">
                    <button type="button" className="chip" data-filter="party" data-value="" aria-pressed="true">All</button>
                    {parties.map((party) => (
                      <button type="button" className="chip" key={party} data-filter="party" data-value={party} aria-pressed="false">{party}</button>
                    ))}
                  </div>
                </div>
                <div className="filter-group">
                  <label>Chamber</label>
                  <div className="chips">
                    <button type="button" className="chip" data-filter="chamber" data-value="" aria-pressed="true">All</button>
                    <button type="button" className="chip" data-filter="chamber" data-value="senate" aria-pressed="false">Senate</button>
                    <button type="button" className="chip" data-filter="chamber" data-value="house" aria-pressed="false">House</button>
                    <button type="button" className="chip" data-filter="chamber" data-value="executive" aria-pressed="false">Executive</button>
                  </div>
                </div>
                <div className="filter-group">
                  <label htmlFor="state-filter">State</label>
                  <select id="state-filter" defaultValue="">
                    <option value="">All states</option>
                    {states.map((state) => <option key={state} value={state}>{state}</option>)}
                  </select>
                </div>
                <div className="filter-group">
                  <label htmlFor="committee-filter">Committee</label>
                  <select id="committee-filter" defaultValue="all">
                    {committeeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </div>
              </div>
            </details>
            <p className="result-count" id="result-count">Showing {cards.length} of {cards.length} entries</p>
          </div>
          <ZipLookup resultsOnly />
          {cards.length === 0 ? <p className="na">Member profiles are not in this checkout.</p> : (
            <div className="grid" id="grid">
              {cards.map((card) => {
                const committees = listedCommittees(card.committees);
                const executive = card.kind === "executive" || card.chamber === "executive";
                const mark = executive ? "Executive" : card.party;
                return (
                <Link
                  key={card.slug}
                  className="card"
                  data-slug={card.slug}
                  data-name={card.name}
                  data-party={card.party || ""}
                  data-chamber={card.chamber}
                  data-state={card.state || ""}
                  data-committees={committees.map((item) => item.name).join("|")}
                  href={"/p/" + card.slug}
                >
                  <div className="card-top">
                    <span className="num">{card.numberLabel ? "No. " + card.numberLabel : "No. —"}</span>
                    <span className="card-seen" hidden>Seen</span>
                    {mark ? <span className="party-mark">{mark}</span> : null}
                  </div>
                  <PortraitImage src={card.portrait ? card.portrait.src : null} name={card.name} attribution={card.portrait ? card.portrait.attribution : null} initials={initials(card.name)} backdrop={committeeColor(committees[0]?.name || card.name).bg} />
                  <div className="card-body">
                    <h2>{card.name}</h2>
                    <p className="card-compact-meta">
                      <span>{compactPlace(card, executive)}</span>
                      {!executive && card.party ? <span>{card.party}</span> : null}
                    </p>
                    <p className="meta">{[card.office, card.region, executive ? null : card.party].filter(Boolean).join(" · ") || "Details not available"}</p>
                    {committees.length ? (
                      <div className="badges">
                        {committees.map((item) => {
                          const color = committeeColor(item.name);
                          return <span key={item.name} className="badge" data-committee-group={color.group} style={{ background: color.bg, color: color.fg }} title={item.role && item.role !== "Member" ? item.name + " · " + item.role : item.name}>{item.name}</span>;
                        })}
                      </div>
                    ) : null}
                  </div>
                </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Shell>
  );
}

function compactPlace(card: IndexCard, executive: boolean) {
  if (executive) return "Executive";
  const chamber = card.chamber === "senate" ? "Senate" : card.chamber === "house" ? "House" : "";
  return [chamber, card.state].filter(Boolean).join(" · ") || "Details not available";
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(-2).map((part) => part.slice(0, 1)).join("").toUpperCase();
}
