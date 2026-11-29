import Link from "next/link";
import { committeeColor } from "@/lib/handheld.mjs";
import Shell, { Controls, ControlsBar } from "./Shell";
import HandheldBehavior from "./HandheldBehavior";

export type IndexCard = {
  slug: string;
  numberLabel: string | null;
  name: string;
  party: string | null;
  chamber: string;
  state: string | null;
  region: string | null;
  category: string | null;
  office: string | null;
  portrait: { src: string; attribution: string } | null;
  committees: { name: string; role: string }[];
};

export default function IndexView({ cards }: { cards: IndexCard[] }) {
  const parties = [...new Set(cards.map((card) => card.party).filter((party): party is string => Boolean(party)))].sort();
  const states = [...new Set(cards.map((card) => card.state).filter((state): state is string => Boolean(state)))].sort();
  const committees = [...new Set(cards.flatMap((card) => card.committees.map((item) => item.name)))].sort();
  return (
    <Shell page="index" total={cards.length}>
      <HandheldBehavior mode="index" total={cards.length} slugs={cards.map((card) => card.slug)} />
      <div className="screens-index">
        <div className="rail" role="group" aria-label="Device controls">
          <Controls hint="Arrows move the cursor. A or Enter opens an entry." backHref="/" aLabel="Open" />
        </div>
        <div className="lcd lcd-index" id="main">
          <p className="kicker">Catalog · {cards.length} entries</p>
          <h1 className="page-title">Public record catalog</h1>
          <p className="lede">Each card is a current member of Congress or an executive officeholder. Type pills are current full-committee assignments, colored by committee area. Party is a text label only. Arrow keys move the cursor. A or Enter opens an entry.</p>
          <form className="filters" id="filters">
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
              <select id="committee-filter" defaultValue="">
                <option value="">All committees</option>
                {committees.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
            <p className="result-count" id="result-count">Showing {cards.length} of {cards.length} entries</p>
          </form>
          {cards.length === 0 ? <p className="na">Member profiles are not in this checkout.</p> : (
            <div className="grid" id="grid">
              {cards.map((card) => (
                <Link
                  key={card.slug}
                  className="card"
                  data-slug={card.slug}
                  data-party={card.party || ""}
                  data-chamber={card.chamber}
                  data-state={card.state || ""}
                  data-committees={card.committees.map((item) => item.name).join("|")}
                  href={"/p/" + card.slug}
                >
                  <div className="card-top">
                    <span className="num">{card.numberLabel ? "No. " + card.numberLabel : "No. —"}</span>
                    <span className="card-seen" hidden>Seen</span>
                    <span className="party-mark">{card.party || "Party not available"}</span>
                  </div>
                  <div className="plate">
                    <div className="plate-bg" style={{ background: committeeColor(card.committees[0]?.name || card.name).bg }} />
                    {card.portrait ? <img src={card.portrait.src} alt={card.portrait.attribution} /> : <div className="plate-ph">{initials(card.name)}</div>}
                  </div>
                  <div className="card-body">
                    <h2>{card.name}</h2>
                    <p className="meta">{[card.office, card.region, card.party].filter(Boolean).join(" · ") || "Details not available"}</p>
                    {card.committees.length ? (
                      <div className="badges">
                        {card.committees.map((item) => {
                          const color = committeeColor(item.name);
                          return <span key={item.name} className="badge" style={{ background: color.bg, color: color.fg }} title={item.role && item.role !== "Member" ? item.name + " · " + item.role : item.name}>{item.name}</span>;
                        })}
                      </div>
                    ) : <span className="na">Committee assignments not available</span>}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
      <ControlsBar hint="Arrows move the cursor. A or Enter opens an entry. B returns home." backHref="/" aLabel="Open" />
    </Shell>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(-2).map((part) => part.slice(0, 1)).join("").toUpperCase();
}
