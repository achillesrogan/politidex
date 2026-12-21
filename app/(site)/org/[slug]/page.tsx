import { notFound } from "next/navigation";
import Breadcrumbs from "@/components/Breadcrumbs";
import Fact from "@/components/Fact";
import EntityLink from "@/components/EntityLink";
import PageTrust from "@/components/PageTrust";
import SourceCard from "@/components/SourceCard";
import { org, orgIndex, verified, fmtUSD, claims as allClaims } from "@/lib/data";
import { entityRecord, latestRetrieved } from "@/lib/entity-registry.mjs";
import { orgDescription, orgFilingTotals } from "@/lib/role-record.mjs";
import { orgCategoryLabel, designationLabel, committeeTypeLabel } from "@/lib/labels";
import type { SourceCardInfo, SourceLink } from "@/components/SourceCard";
import { publicSourceHref, renderedSourceHref } from "@/lib/source-href.mjs";

export const dynamicParams = false;
export function generateStaticParams() {
  const orgs = orgIndex().orgs;
  return orgs.length ? orgs.map((o) => ({ slug: o.slug })) : [{ slug: "_none" }];
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const o = org(slug);
  return { title: o ? o.name : "Organization", alternates: { canonical: `/org/${slug}` } };
}

function cardFor(id: string | undefined, opts: { title?: string; summary?: string; extra?: string[]; links?: SourceLink[] }): SourceCardInfo | null {
  const c = verified(id);
  if (!c) return null;
  const cited = renderedSourceHref(c);
  const links: SourceLink[] = [...(opts.links || [])];
  if (cited && !links.some((l) => l.href === cited)) links.push({ label: "Open the cited source", href: cited });
  const bulk = c.check && (c.check as any).bulk_url;
  const desc = c.check && (c.check as any).description_url;
  if (bulk) links.push({ label: "Official FEC bulk file", href: String(bulk) });
  if (desc) links.push({ label: "FEC description of the bulk file", href: String(desc) });
  return { title: opts.title || String(c.text), summary: opts.summary || String(c.text), excerpt: c.excerpt, source_name: c.source_name, source_url: cited || c.source_url, retrieved_at: c.retrieved_at, extra: opts.extra, links };
}

export default async function OrgPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const o = org(slug);
  if (!o) notFound();
  const members = (o.members || []).filter((m: any) => verified(m.claim));
  if (!members.length) notFound();
  const C = allClaims();
  const kindLabel = o.kind === "fec-committee" ? "Political committee (FEC)" : o.kind === "lda-client" && o.client_individual ? "LDA client (individual)" : o.kind === "lda-client" ? "LDA client" : o.kind === "lda-registrant" && o.registrant_individual ? "LDA registrant (individual)" : o.kind === "lda-registrant" ? "LDA registrant" : "Organization";
  const described = orgDescription({ orgSlug: slug, committeeId: o.committee_id, ldaId: o.lda_id, org: o });
  const totals = orgFilingTotals({ ...o, members });
  return (
    <article>
      <Breadcrumbs items={[{ href: "/", label: "Browse" }, { label: o.name }]} />
      <header className="mb-6 border-b-4 border-double border-[var(--color-ink)] pb-4">
        <div className="tag text-[var(--color-muted)]">{kindLabel}</div>
        <h1 className="font-display text-4xl sm:text-5xl font-black masthead-shadow mt-1">
          <EntityLink entity={entityRecord({
            kind: o.kind === "lda-registrant" ? "registrant" : o.kind === "lda-client" ? "client" : "pac",
            name: o.name,
            official_id: o.committee_id || o.lda_id,
            source_name: verified(members[0]?.claim)?.source_name || "",
            source_url: o.url || verified(members[0]?.claim)?.source_url || "",
            retrieved_at: latestRetrieved(members.map((m: { claim?: string }) => verified(m.claim)?.retrieved_at)),
          })}>{o.name}</EntityLink>
        </h1>
        <div className="mt-3"><PageTrust retrieved={latestRetrieved(members.map((m: { claim?: string }) => verified(m.claim)?.retrieved_at))} /></div>
        {o.connected_org && <p className="text-lg text-[var(--color-muted)] mt-1">Connected organization (as listed with FEC): {o.connected_org}</p>}
        {described && described.description ? <p className="mt-3" data-org-desc="">{described.description}</p> : null}
      </header>
      <section className="newspaper-card p-5 sm:p-6 border-l-4 !border-l-[var(--color-record)]">
        <div className="tag text-[var(--color-record)]">Record</div>
        <h2 className="font-display text-2xl font-bold mt-1 mb-3">Documented connections to current members</h2>
        <p className="text-sm text-[var(--color-muted)] mb-4">{o.note}</p>
        {o.lda_disclaimer && <p className="text-sm text-[var(--color-muted)] mb-4">{o.lda_disclaimer}</p>}
        <dl className="grid gap-1 sm:grid-cols-[12rem_1fr] mb-4 text-sm">
          {o.committee_id && <><dt className="font-semibold">FEC committee ID</dt><dd>{publicSourceHref(o.url) ? <a className="link" href={publicSourceHref(o.url) || undefined} rel="noopener noreferrer">{o.committee_id}</a> : o.committee_id}</dd></>}
          {(committeeTypeLabel(o.committee_type, o.committee_type_full) || o.committee_type_full) && <><dt className="font-semibold">Committee type</dt><dd>{committeeTypeLabel(o.committee_type, o.committee_type_full) || o.committee_type_full}</dd></>}
          {o.kind === "fec-committee" && <><dt className="font-semibold">Interest group category</dt><dd>{orgCategoryLabel(o.org_type_full)}</dd></>}
          {(designationLabel(o.designation, o.designation_full) || o.designation_full) && <><dt className="font-semibold">Designation</dt><dd>{designationLabel(o.designation, o.designation_full) || o.designation_full}</dd></>}
        </dl>
        {totals.fecTotal != null ? <p className="text-sm mb-2">Filed FEC amounts on the linked official records: {fmtUSD(totals.fecTotal)} across {totals.fecRows} listed {totals.fecRows === 1 ? "row" : "rows"}.</p> : null}
        {totals.ldaRows ? <p className="text-sm mb-2">LDA matches on the linked official records: {totals.ldaRows}.</p> : null}
        {described && described.issue_area ? <p className="text-sm mb-2">LDA general description / sector: {described.issue_area}.</p> : null}
        {totals.issues.length ? <p className="text-sm mb-2">Issue areas stored on linked LDA rows: {totals.issues.join(", ")}.</p> : null}
        <p className="text-sm text-[var(--color-muted)] mb-3">
          This page lists current members whose published Connections panel includes this organization. It is not a complete list of every appearance in the official file.
        </p>
        <ul className="grid gap-2">
          {members.map((m: any, i: number) => {
            const c = C[m.claim];
            const card = cardFor(m.claim, { title: o.name, extra: [m.relationship, m.total != null ? fmtUSD(m.total) : ""].filter(Boolean),
              links: (m.image_urls || []).map((href: string) => ({ label: "Official FEC filing image", href })) });
            if (!card || !c) return null;
            return (
              <li key={`${m.claim}-${i}`} className="border-b border-[var(--color-rule)]/60 pb-2">
                <SourceCard card={card}>
                  <Fact claim={m.claim}>
                    <EntityLink entity={entityRecord({
                      kind: "member",
                      name: m.name,
                      official_id: m.bioguide,
                      source_name: c.source_name,
                      source_url: c.source_url,
                      retrieved_at: c.retrieved_at,
                      href: `/p/${m.slug}`,
                    })}>{m.name}</EntityLink>
                    {" — "}
                    {m.relationship}
                    {m.total != null ? ` — ${fmtUSD(m.total)}` : ""}
                  </Fact>
                </SourceCard>
              </li>
            );
          })}
        </ul>
      </section>
    </article>
  );
}
