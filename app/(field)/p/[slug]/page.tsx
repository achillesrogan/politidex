import { notFound } from "next/navigation";
import EntryView from "@/components/handheld/EntryView";
import PageTrust from "@/components/PageTrust";
import SourceCoverage from "@/components/SourceCoverage";
import { sourceCoverageFor } from "@/lib/source-coverage.mjs";
import { committeeSite } from "@/lib/committees";
import { ldaClaimDates, profileAsOf } from "@/lib/page-as-of.mjs";
import { memberFirstYear } from "@/lib/career-record.mjs";
import { profile, verified } from "@/lib/data";
import { loadCatalog, teaserFor } from "@/lib/handheld.mjs";

export const dynamicParams = false;

export function generateStaticParams() {
  const slugs = loadCatalog().members.map((row) => ({ slug: row.person.slug }));
  return slugs.length ? slugs : [{ slug: "_none" }];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = teaserFor(slug);
  return { title: entry ? entry.name : "Profile", alternates: { canonical: "/p/" + slug } };
}

function pageAsOf(pr: any) {
  const claimDates = [
    ...(pr.facts || []).map((f: { claim?: string }) => verified(f.claim)?.retrieved_at),
    ...(pr.bills || []).map((b: { claim?: string }) => verified(b.claim)?.retrieved_at),
    ...(pr.money || []).map((m: { claim?: string }) => verified(m.claim)?.retrieved_at),
    ...(pr.pacs || []).map((x: { claim?: string }) => verified(x.claim)?.retrieved_at),
    ...(pr.committees || []).map((c: { claim?: string }) => verified(c.claim)?.retrieved_at),
    ...ldaClaimDates(pr.ties, (id) => verified(id)?.retrieved_at),
  ];
  const sites: Record<string, NonNullable<ReturnType<typeof committeeSite>>> = {};
  for (const committee of pr.committees || []) {
    const site = committeeSite(committee?.code);
    if (site && committee.code) sites[committee.code] = site;
  }
  return profileAsOf(claimDates, (pr.committees || []).map((committee: { code?: string }) => committee?.code), sites);
}

export default async function ProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = teaserFor(slug);
  const pr = profile(slug);
  if (!entry || !pr || !verified(pr.facts?.[0]?.claim)) notFound();
  const members = loadCatalog().members;
  const index = members.findIndex((row) => row.person.slug === slug);
  const at = (offset: number) => members[(index + offset + members.length) % members.length];
  const card = (row: (typeof members)[number]) => ({ slug: row.person.slug, numberLabel: row.numberLabel, name: row.person.name });
  const bioguide = entry.bioguide;
  return (
    <>
      <EntryView
        entry={{
          slug: entry.slug,
          numberLabel: entry.numberLabel,
          name: entry.name,
          party: entry.values.party ? entry.values.party.value : null,
          chamber: entry.chamber,
          bioguide: entry.bioguide,
          memberHref: entry.memberHref,
          category: null,
          office: entry.values.office ? entry.values.office.value : null,
          region: null,
          portrait: entry.values.portrait,
          citations: {
            office: entry.values.office,
            party: entry.values.party,
            state: entry.values.state,
            district: entry.values.district,
          },
          committees: entry.values.committees,
          terms: entry.values.terms,
          receipts: entry.values.receipts,
          prev: members.length > 1 ? card(at(-1)) : null,
          next: members.length > 1 ? card(at(1)) : null,
          total: members.length,
        }}
        slugs={members.map((row) => row.person.slug)}
        preface={
          <>
            <PageTrust retrieved={pageAsOf(pr)} />
            {sourceCoverageFor({ bioguide }) ? <SourceCoverage firstYear={memberFirstYear(bioguide)} /> : null}
          </>
        }
      />
    </>
  );
}
