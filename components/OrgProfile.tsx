import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";
import Fact from "@/components/Fact";
import OrgRecipientFilters from "@/components/OrgRecipientList";
import PageTrust from "@/components/PageTrust";
import SourceCard from "@/components/SourceCard";
import { fmtUSD, verified } from "@/lib/data";
import { fmtDate } from "@/lib/dates";
import { committeeTypeLabel, designationLabel, orgCategoryLabel } from "@/lib/labels";
import { publicSourceHref, renderedSourceHref } from "@/lib/source-href.mjs";
import type { SourceCardInfo, SourceLink } from "@/components/SourceCard";

function cardFor(id: string | undefined, opts: { title?: string; extra?: string[]; links?: SourceLink[] }): SourceCardInfo | null {
  const c = verified(id);
  if (!c) return null;
  const cited = renderedSourceHref(c);
  const links: SourceLink[] = [...(opts.links || [])];
  if (cited && !links.some((l) => l.href === cited)) links.push({ label: "Open the cited source", href: cited });
  const bulk = c.check && (c.check as { bulk_url?: string }).bulk_url;
  const desc = c.check && (c.check as { description_url?: string }).description_url;
  if (bulk) links.push({ label: "Official FEC bulk file", href: String(bulk) });
  if (desc) links.push({ label: "FEC description of the bulk file", href: String(desc) });
  return {
    title: opts.title || String(c.text),
    summary: String(c.text),
    excerpt: c.excerpt,
    source_name: c.source_name,
    source_url: cited || c.source_url,
    retrieved_at: c.retrieved_at,
    extra: opts.extra,
    links,
  };
}

export default function OrgProfile({
  org,
  members,
  described,
  totals,
  model,
  retrieved,
}: {
  org: any;
  members: any[];
  described: { description?: string; issue_area?: string | null; href?: string | null; source_name?: string; retrieved_at?: string | null } | null;
  totals: { fecTotal: number | null; fecRows: number; ldaRows: number | null; issues: string[] };
  model: {
    badges: string[];
    summary: string;
    stats: { label: string; value: string | number; kind: string; href?: string }[];
    tabs: [string, string][];
    recipients: { slug: string; name: string; relationship: string; total: number | null; claim: string; party: string | null; chamber: string | null }[];
    breakdown: { parties: { label: string; count: number }[]; chambers: { label: string; count: number }[] };
    lobbying: { present: boolean; issue_area: string | null; issues: string[]; bills: string[]; registrant: string | null; state: string | null };
    connections: { connected_org: string | null; registrant: string | null; shared: { slug: string; name: string; shared_count: number; shared_names: string[] }[] };
    links: { label: string; href: string }[];
    location: string | null;
    party: string | null;
  };
  retrieved?: string | null;
}) {
  const correctionHref = "/corrections?page=" + encodeURIComponent("/org/" + org.slug) + "&official=" + encodeURIComponent(org.name);
  return (
    <article className="org-profile" data-org-profile="">
      <Breadcrumbs items={[{ href: "/", label: "Browse" }, { label: org.name }]} />
      <header className="org-profile-header">
        <div className="org-badges">
          {model.badges.map((badge) => <span key={badge} className="org-badge">{badge}</span>)}
        </div>
        <h1 className="org-profile-name">{org.name}</h1>
        {fmtDate(retrieved) ? <p className="org-as-of">Data as of {fmtDate(retrieved)}</p> : null}
        <p className="org-summary" data-org-desc="">{model.summary}</p>
        <dl className="org-stats">
          {model.stats.map((stat) => (
            <div key={stat.label} className="org-stat">
              <dt>{stat.label}</dt>
              <dd>
                {stat.kind === "usd" && typeof stat.value === "number" ? fmtUSD(stat.value) : stat.href ? (
                  <a className="link" href={stat.href} rel="noopener noreferrer">{String(stat.value)}</a>
                ) : String(stat.value)}
              </dd>
            </div>
          ))}
        </dl>
        {model.links.length ? (
          <p className="org-source-links">
            {model.links.map((link, index) => (
              <span key={link.href}>
                {index ? " · " : ""}
                <a className="link" href={link.href} rel="noopener noreferrer">{link.label}</a>
              </span>
            ))}
          </p>
        ) : null}
      </header>
      <nav className="org-tabs" aria-label="Organization profile sections">
        {model.tabs.map(([id, label]) => (
          <a key={id} href={"#" + id}>{label}</a>
        ))}
      </nav>

      <section className="profile-section org-section" id="overview" aria-labelledby="overview-heading">
        <h2 id="overview-heading" className="funnel-heading">Overview / Filing Profile</h2>
        <dl className="org-fields">
          {org.committee_id ? <><dt>FEC committee ID</dt><dd>{publicSourceHref(org.url) ? <a className="link" href={publicSourceHref(org.url) || undefined} rel="noopener noreferrer">{org.committee_id}</a> : org.committee_id}</dd></> : null}
          {org.lda_id ? <><dt>LDA ID</dt><dd>{org.lda_id}</dd></> : null}
          {(committeeTypeLabel(org.committee_type, org.committee_type_full) || org.committee_type_full) ? <><dt>Committee type</dt><dd>{committeeTypeLabel(org.committee_type, org.committee_type_full) || org.committee_type_full}</dd></> : null}
          {(designationLabel(org.designation, org.designation_full) || org.designation_full) ? <><dt>Designation</dt><dd>{designationLabel(org.designation, org.designation_full) || org.designation_full}</dd></> : null}
          {org.kind === "fec-committee" ? <><dt>Interest group category</dt><dd>{orgCategoryLabel(org.org_type_full)}</dd></> : null}
          {model.connections.connected_org ? <><dt>Connected organization as listed with FEC</dt><dd>{model.connections.connected_org}</dd></> : null}
          {model.party ? <><dt>Party affiliation as listed with FEC</dt><dd>{model.party}</dd></> : null}
          {model.location ? <><dt>Location on the filing record</dt><dd>{model.location}</dd></> : null}
          {model.lobbying.issue_area ? <><dt>LDA general description / sector</dt><dd>{model.lobbying.issue_area}</dd></> : null}
          {described && described.source_name ? <><dt>Filing source</dt><dd>{described.source_name}</dd></> : null}
        </dl>
        {model.links.length ? (
          <p>
            {model.links.map((link, index) => (
              <span key={"overview-" + link.href}>
                {index ? " · " : ""}
                <a className="link" href={link.href} rel="noopener noreferrer">{link.label}</a>
              </span>
            ))}
          </p>
        ) : null}
      </section>

      <section className="profile-section org-section" id="recipients" aria-labelledby="recipients-heading">
        <h2 id="recipients-heading" className="funnel-heading">Recipients / Politicians Backed</h2>
        <p className="text-sm">{org.note}</p>
        {org.lda_disclaimer ? <p className="text-sm">{org.lda_disclaimer}</p> : null}
        {totals.fecTotal != null ? <p className="text-sm">Filed FEC amounts on the linked official records: {fmtUSD(totals.fecTotal)} across {totals.fecRows} listed {totals.fecRows === 1 ? "row" : "rows"}.</p> : null}
        {totals.ldaRows ? <p className="text-sm">LDA matches on the linked official records: {totals.ldaRows}.</p> : null}
        {model.breakdown.parties.length ? (
          <p className="text-sm">Listed members by party: {model.breakdown.parties.map((row) => `${row.label} ${row.count}`).join(", ")}.</p>
        ) : null}
        {model.breakdown.chambers.length ? (
          <p className="text-sm">Listed members by chamber: {model.breakdown.chambers.map((row) => `${row.label} ${row.count}`).join(", ")}.</p>
        ) : null}
        <p className="text-sm">
          This page lists current members whose published Connections panel includes this organization. It is not a complete list of every appearance in the official file.
        </p>
        <OrgRecipientFilters
          parties={model.breakdown.parties.map((row) => row.label)}
          chambers={model.breakdown.chambers.map((row) => row.label)}
        />
        <ul className="org-recipient-list" data-org-recipient-list="">
          {model.recipients.map((row, index) => {
            const member = members[index] || row;
            const card = cardFor(row.claim, {
              title: org.name,
              extra: [row.relationship, row.total != null ? fmtUSD(row.total) : ""].filter(Boolean),
              links: (member.image_urls || []).map((href: string) => ({ label: "Official FEC filing image", href })),
            });
            if (!card) return null;
            return (
              <li
                key={`${row.claim}-${row.slug}-${index}`}
                data-org-recipient=""
                data-name={row.name}
                data-party={row.party || ""}
                data-chamber={row.chamber || ""}
                data-total={row.total == null ? "" : String(row.total)}
              >
                <SourceCard card={card}>
                  <Fact claim={row.claim}>
                    <Link href={`/p/${row.slug}`}>{row.name}</Link>
                    {" — "}
                    {row.relationship}
                    {row.total != null ? ` — ${fmtUSD(row.total)}` : ""}
                    {row.party || row.chamber ? ` (${[row.party, row.chamber].filter(Boolean).join(", ")})` : ""}
                  </Fact>
                </SourceCard>
              </li>
            );
          })}
        </ul>
      </section>

      {model.lobbying.present ? (
        <section className="profile-section org-section" id="lobbying" aria-labelledby="lobbying-heading">
          <h2 id="lobbying-heading" className="funnel-heading">Lobbying & Issues</h2>
          {model.lobbying.issue_area ? <p>LDA general description / sector: {model.lobbying.issue_area}.</p> : <p>Registered LDA filing record.</p>}
          {model.lobbying.registrant ? <p>Registrant named on the LDA client record: {model.lobbying.registrant}.</p> : null}
          {model.lobbying.state ? <p>Client state on the LDA record: {model.lobbying.state}.</p> : null}
          {model.lobbying.issues.length ? <p>Issue areas stored on linked LDA rows: {model.lobbying.issues.join(", ")}.</p> : null}
          {model.lobbying.bills.length ? <p>Bills named on linked LDA matches: {model.lobbying.bills.join(", ")}.</p> : null}
          {org.lda_disclaimer ? <p className="text-sm">{org.lda_disclaimer}</p> : null}
          <p>
            <a className="link" href="https://lda.gov/filings/public/filing/search/" rel="noopener noreferrer">Senate LDA search</a>
            {" · "}
            <a className="link" href="https://lda.gov/" rel="noopener noreferrer">LDA.gov</a>
          </p>
        </section>
      ) : null}

      <section className="profile-section org-section" id="connections" aria-labelledby="connections-heading">
        <h2 id="connections-heading" className="funnel-heading">Connections</h2>
        {model.connections.connected_org ? <p>Connected organization as listed with FEC: {model.connections.connected_org}.</p> : null}
        {model.connections.registrant ? <p>Registrant named on the LDA client record: {model.connections.registrant}.</p> : null}
        {model.connections.shared.length ? (
          <>
            <p>Other listed organizations that share current members with this page:</p>
            <ul className="org-shared-list">
              {model.connections.shared.map((row) => (
                <li key={row.slug}>
                  <Link href={`/org/${row.slug}`}>{row.name}</Link>
                  {` — ${row.shared_count} shared listed ${row.shared_count === 1 ? "member" : "members"}`}
                  {row.shared_names.length ? ` (${row.shared_names.join(", ")})` : ""}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>No other listed organization on this site shares a current member with this page.</p>
        )}
      </section>

      <section className="profile-section org-section" id="sources" aria-labelledby="sources-heading">
        <h2 id="sources-heading" className="funnel-heading">Sources / Report an Error</h2>
        <PageTrust retrieved={retrieved} />
        <p>Each rendered fact links to the official record it came from.</p>
        {model.links.length ? (
          <ul>
            {model.links.map((link) => (
              <li key={"source-" + link.href}><a className="link" href={link.href} rel="noopener noreferrer">{link.label}</a></li>
            ))}
          </ul>
        ) : null}
        <p><Link href="/data-sources">Data sources</Link> · <Link href="/methodology">Methodology</Link></p>
        <p><Link href={correctionHref}>Report an error / Request a correction</Link></p>
      </section>
    </article>
  );
}
