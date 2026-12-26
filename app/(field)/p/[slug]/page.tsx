import { notFound } from "next/navigation";
import EntryView from "@/components/handheld/EntryView";
import ProfileCompare from "@/components/ProfileCompare";
import ProfileFunnel from "@/components/ProfileFunnel";
import PageTrust from "@/components/PageTrust";
import SourceCoverage from "@/components/SourceCoverage";
import { sourceCoverageFor } from "@/lib/source-coverage.mjs";
import { committeeSite } from "@/lib/committees";
import { ldaClaimDates, profileAsOf } from "@/lib/page-as-of.mjs";
import { memberFirstYear } from "@/lib/career-record.mjs";
import { claims, claimsSnapshotPresent, profile, verified } from "@/lib/data";
import { recordCoverage, recordCoverageEnabled } from "@/lib/record-coverage.mjs";
import { loadCatalog, teaserFor } from "@/lib/handheld.mjs";
import { headerSummary } from "@/lib/profile-summaries.mjs";
import { jsonLdScript, memberSeo } from "@/lib/seo.mjs";
import { SITE } from "@/lib/site";
import CandidateEntry from "@/components/CandidateEntry";
import StateLegislatorEntry from "@/components/StateLegislatorEntry";
import LocalOfficialEntry from "@/components/LocalOfficialEntry";
import { candidateBySlug, candidateSlugs, localOfficialBySlug, localOfficialSlugs, stateLegislatorBySlug, stateLegislatorSlugs } from "@/lib/geo-files.mjs";

export const dynamicParams = false;

export function generateStaticParams() {
  const slugs = loadCatalog().members.map((row) => ({ slug: row.person.slug }));
  const extra = candidateSlugs().filter((slug) => !slugs.some((row) => row.slug === slug)).map((slug) => ({ slug }));
  const stateExtra = stateLegislatorSlugs()
    .filter((slug) => !slugs.some((row) => row.slug === slug) && !extra.some((row) => row.slug === slug))
    .map((slug) => ({ slug }));
  const localExtra = localOfficialSlugs()
    .filter((slug) => !slugs.some((row) => row.slug === slug) && !extra.some((row) => row.slug === slug) && !stateExtra.some((row) => row.slug === slug))
    .map((slug) => ({ slug }));
  const all = slugs.concat(extra, stateExtra, localExtra);
  return all.length ? all : [{ slug: "_none" }];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const candidate = candidateBySlug(slug);
  if (candidate && !candidate.incumbent_slug) {
    return { title: candidate.name, robots: { index: false, follow: false } };
  }
  const legislator = stateLegislatorBySlug(slug);
  if (legislator) {
    return { title: legislator.name, robots: { index: false, follow: false } };
  }
  const localOfficial = localOfficialBySlug(slug);
  if (localOfficial) {
    return { title: localOfficial.name, robots: { index: false, follow: false } };
  }
  const entry = teaserFor(slug);
  if (!entry) return { title: "Profile", robots: { index: false, follow: false } };
  const region = entry.values.state
    ? entry.values.state.value + (entry.values.district ? " " + entry.values.district.value : "")
    : null;
  const seo = memberSeo({
    slug: entry.slug,
    name: entry.name,
    office: entry.values.office ? entry.values.office.value : null,
    chamber: entry.chamber,
    region,
    party: entry.values.party ? entry.values.party.value : null,
    terms: entry.values.terms && entry.values.terms.display ? entry.values.terms.display : null,
    receipts: entry.values.receipts && entry.values.receipts.display ? entry.values.receipts.display : null,
    committees: (entry.values.committees || []).map((item: { name: string }) => item.name),
    image: entry.values.portrait ? entry.values.portrait.src : null,
  }, SITE.url);
  return {
    title: seo.title,
    description: seo.description,
    robots: seo.robots,
    alternates: seo.alternates,
    openGraph: seo.openGraph,
    twitter: seo.twitter,
  };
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
  const candidate = candidateBySlug(slug);
  if (candidate && !candidate.incumbent_slug && verified(candidate.claim)) {
    return <CandidateEntry candidate={candidate} />;
  }
  const legislator = stateLegislatorBySlug(slug);
  const legislatorProfile = legislator ? profile(slug) : null;
  if (legislator && verified(legislator.claim)) {
    return <StateLegislatorEntry legislator={legislator} profile={legislatorProfile} />;
  }
  const localOfficial = localOfficialBySlug(slug);
  const localProfile = localOfficial ? profile(slug) : null;
  if (localOfficial && verified(localOfficial.claim)) {
    return <LocalOfficialEntry official={localOfficial} profile={localProfile} />;
  }
  const entry = teaserFor(slug);
  const pr = profile(slug);
  if (!entry || !pr || !verified(pr.facts?.[0]?.claim)) notFound();
  const members = loadCatalog().members;
  const index = members.findIndex((row) => row.person.slug === slug);
  const at = (offset: number) => members[(index + offset + members.length) % members.length];
  const card = (row: (typeof members)[number]) => ({ slug: row.person.slug, numberLabel: row.numberLabel, name: row.person.name });
  const bioguide = entry.bioguide;
  const seo = memberSeo({
    slug: entry.slug,
    name: entry.name,
    office: entry.values.office ? entry.values.office.value : null,
    chamber: entry.chamber,
    region: entry.values.state ? entry.values.state.value : null,
    party: entry.values.party ? entry.values.party.value : null,
    terms: entry.values.terms && entry.values.terms.display ? entry.values.terms.display : null,
    receipts: entry.values.receipts && entry.values.receipts.display ? entry.values.receipts.display : null,
    committees: (entry.values.committees || []).map((item: { name: string }) => item.name),
    image: entry.values.portrait ? entry.values.portrait.src : null,
  }, SITE.url);
  const region = entry.values.state
    ? entry.values.state.value + (entry.values.district ? " " + entry.values.district.value : "")
    : null;
  const summary = headerSummary({
    name: entry.name,
    office: entry.values.office ? entry.values.office.value : null,
    region,
    party: entry.values.party ? entry.values.party.value : null,
    terms: entry.values.terms && entry.values.terms.display ? entry.values.terms.display : null,
    receipts: entry.values.receipts && entry.values.receipts.display ? entry.values.receipts.display : null,
  });
  const others = members.map((row) => ({ slug: row.person.slug, name: row.person.name, office: row.person.role || null }));
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(seo.jsonLd) }} />
      <EntryView
        entry={{
          slug: entry.slug,
          numberLabel: entry.numberLabel,
          name: entry.name,
          party: entry.values.party ? entry.values.party.value : null,
          chamber: entry.chamber,
          bioguide: entry.bioguide,
          memberHref: entry.memberHref,
          category: entry.chamber === "executive" ? (entry.values.office ? entry.values.office.value : null) : null,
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
        coverage={recordCoverageEnabled(process.env) ? recordCoverage(pr, claimsSnapshotPresent() ? claims() : null) : null}
        slugs={members.map((row) => row.person.slug)}
        summary={summary}
        toolbar={<ProfileCompare slug={entry.slug} others={others} />}
        preface={
          <>
            <PageTrust retrieved={pageAsOf(pr)} />
            {sourceCoverageFor({ bioguide }) ? <SourceCoverage firstYear={memberFirstYear(bioguide)} /> : null}
          </>
        }
      >
        <ProfileFunnel
          slug={entry.slug}
          chamber={entry.chamber}
          name={entry.name}
          bioguide={entry.bioguide}
          role={entry.values.office ? entry.values.office.value : null}
          profile={pr}
          sources={
            <>
              <PageTrust retrieved={pageAsOf(pr)} />
              {sourceCoverageFor({ bioguide }) ? <SourceCoverage firstYear={memberFirstYear(bioguide)} /> : null}
            </>
          }
        />
      </EntryView>
    </>
  );
}
