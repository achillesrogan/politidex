import { indexCards } from "@/lib/handheld.mjs";

export const metadata = { title: "Search", robots: { index: false, follow: false } };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const params = await searchParams;
  const q = String(params.q || "").trim();
  const needle = q.toLowerCase();
  const cards = indexCards().filter((card: { name?: string }) => !needle || String(card.name || "").toLowerCase().includes(needle));
  return (
    <div className="search-page">
      <p className="kicker">Search</p>
      <h1 className="page-title">Search</h1>
      <form className="nav-search nav-search-page" action="/search" method="get" role="search">
        <label htmlFor="search-q">Name</label>
        <input id="search-q" name="q" type="search" defaultValue={q} />
        <button type="submit">Search</button>
      </form>
      {!q ? <p className="lede">Search the catalog by name. Party is a text label only.</p> : null}
      {q && cards.length === 0 ? <p className="lede">No official matches that name.</p> : null}
      {!q && cards.length === 0 ? <p className="na">Member profiles are not in this checkout.</p> : null}
      {cards.length ? (
        <ul className="search-results">
          {cards.map((card: { slug: string; name: string; office?: string | null; party?: string | null }) => (
            <li key={card.slug}>
              <a href={"/p/" + card.slug}>{card.name}</a>
              <span>{[card.office, card.party].filter(Boolean).join(" · ")}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
