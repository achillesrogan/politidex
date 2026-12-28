import { PATH_AND_BACKGROUND_HEADING, displayIsoDate } from "@/lib/profile-enrichment.mjs";

type Milestone = {
  category: string;
  text: string;
  period?: string;
  source_url: string;
  source_publisher: string | null;
  source_date: string | null;
};

type Quote = {
  quote: string;
  context?: string;
  attribution: string;
  source_url: string;
  source_publisher: string | null;
  source_date: string | null;
};

function Citation({ href, publisher, date }: { href: string; publisher: string | null; date: string | null }) {
  return (
    <span className="fact-source">
      <a className="cite profile-cite-link" href={href} rel="noopener noreferrer">{publisher || "source"}</a>
      {displayIsoDate(date) ? <span className="cite"> · {displayIsoDate(date)}</span> : null}
    </span>
  );
}

export default function ProfilePathBackground({
  groups,
  quotes,
}: {
  groups: Array<{ category: string; label: string; milestones: Milestone[] }>;
  quotes: Quote[];
}) {
  if (!groups.length && !quotes.length) return null;
  return (
    <section className="lcd profile-section path-and-background" id="path-and-background" aria-labelledby="path-and-background-heading">
      <h2 id="path-and-background-heading" className="funnel-heading">{PATH_AND_BACKGROUND_HEADING}</h2>
      <p className="hint">Cited public records and attributed on-the-record statements. Each item links to its source.</p>
      {groups.map((group) => (
        <div key={group.category} className="path-background-group">
          <h3>{group.label}</h3>
          <ul className="posts">
            {group.milestones.map((item) => (
              <li key={item.category + item.text + item.source_url}>
                {item.period ? <span className="path-period">{item.period}: </span> : null}
                {item.text}{" · "}
                <Citation href={item.source_url} publisher={item.source_publisher} date={item.source_date} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      {quotes.length ? (
        <div className="path-background-quotes">
          <h3>On the record</h3>
          <ul className="posts">
            {quotes.map((item) => (
              <li key={item.quote + item.source_url}>
                <blockquote>
                  <p>“{item.quote}”</p>
                  <footer>
                    {item.attribution}
                    {item.context ? " · " + item.context : ""}
                  </footer>
                </blockquote>
                <Citation href={item.source_url} publisher={item.source_publisher} date={item.source_date} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
