import PortraitImage from "@/components/handheld/PortraitImage";
import { committeeColor } from "@/lib/handheld.mjs";
import { displayIsoDate, type ProfilePageModel } from "@/lib/profile-enrichment.mjs";

function contextLine(model: ProfilePageModel) {
  const context = model.enrichment.office_context;
  if (!context) return null;
  return [context.body, context.jurisdiction, context.district_or_place].filter(Boolean).join(" · ");
}

export default function ProfileEnrichment({ model, part = "all" }: { model: ProfilePageModel; part?: "all" | "identity" | "details" }) {
  const portrait = model.enrichment.portrait;
  const backdrop = committeeColor(model.enrichment.committees[0]?.name || model.name);
  const line = contextLine(model);
  const term = model.enrichment.term;
  const identity = (
      <section className="lcd lcd-portrait" id="overview-identity">
        <div className="lcd-body">
          <PortraitImage
            src={portrait.src}
            name={model.name}
            attribution={portrait.source_publisher || (portrait.src ? "Official portrait" : null)}
            initials={portrait.initials}
            backdrop={backdrop.bg}
            credit={portrait.src && portrait.source_url ? (
              <a className="cite profile-cite-link" href={portrait.source_url} rel="noopener noreferrer">
                {portrait.source_publisher || "Official portrait source"}
              </a>
            ) : (portrait.src ? (portrait.source_publisher || "Official portrait") : null)}
            fallbackCaption={<>Official portrait not available.</>}
          />
          <div className="entry-copy-id">
            <h1 className="page-title">{model.name}</h1>
            {line ? <p className="species">{line}</p> : null}
            {term ? (
              <p className="meta">
                {term.start_date ? "Term start: " + term.start_date : null}
                {term.start_date && term.end_date ? " · " : null}
                {term.end_date ? "Term end: " + term.end_date : null}
                {(term.start_date || term.end_date) && (term.next_election_year || term.next_election_date) ? " · " : null}
                {term.next_election_date ? "Next election: " + term.next_election_date : (term.next_election_year ? "Next election year: " + term.next_election_year : null)}
                {" · "}
                <a className="cite profile-cite-link" href={term.source_url} rel="noopener noreferrer">{term.source_publisher || "source"}</a>
                {displayIsoDate(term.source_date) ? <span className="cite"> · {displayIsoDate(term.source_date)}</span> : null}
              </p>
            ) : null}
          </div>
        </div>
      </section>
  );
  const details = (
    <>
      {model.enrichment.committees.length ? (
        <section className="lcd profile-section" id="committees" aria-labelledby="committees-heading">
          <h2 id="committees-heading">Committees</h2>
          <ul className="posts">
            {model.enrichment.committees.map((item) => (
              <li key={item.name + item.source_url}>
                {item.name}{item.role ? " · " + item.role : ""}{" "}
                <a className="cite profile-cite-link" href={item.source_url} rel="noopener noreferrer">{item.source_publisher || "source"}</a>
                {displayIsoDate(item.source_date) ? <span className="cite"> · {displayIsoDate(item.source_date)}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {model.enrichment.official_links.length ? (
        <section className="lcd profile-section" id="official-links" aria-labelledby="official-links-heading">
          <h2 id="official-links-heading">Official links</h2>
          <ul className="official-link-list">
            {model.enrichment.official_links.map((link) => (
              <li key={link.url}>
                <a className="profile-cite-link" href={link.url} rel="noopener noreferrer">{link.label}</a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {model.enrichment.coverage.length ? (
        <section className="lcd profile-section" id="coverage" aria-labelledby="coverage-heading">
          <h2 id="coverage-heading">Coverage</h2>
          <ul className="coverage-indicators">
            {model.enrichment.coverage.map((item) => (
              <li key={item.id}>
                <strong>{item.label}</strong>
                {": "}
                <span className="coverage-status">{item.status.replace("_", " ")}</span>
                {". "}
                {item.note}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
  if (part === "identity") return identity;
  if (part === "details") return details;
  return <>{identity}{details}</>;
}
