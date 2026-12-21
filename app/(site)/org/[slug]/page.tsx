import { notFound } from "next/navigation";
import OrgProfile from "@/components/OrgProfile";
import { org, orgIndex, verified, people } from "@/lib/data";
import { latestRetrieved } from "@/lib/entity-registry.mjs";
import { orgDescription, orgFilingTotals } from "@/lib/role-record.mjs";
import { fecCommitteeFields, orgProfileModel, sharedRecipientOrgs } from "@/lib/org-profile.mjs";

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

let relatedCatalog: { slug: string; name: string; members: { slug?: string; name?: string; bioguide?: string }[] }[] | null = null;

function catalogForConnections() {
  if (relatedCatalog) return relatedCatalog;
  relatedCatalog = orgIndex().orgs.map((row) => {
    const record = org(row.slug);
    return {
      slug: row.slug,
      name: (record && record.name) || row.name,
      members: ((record && record.members) || []).map((member: { slug?: string; name?: string; bioguide?: string }) => ({
        slug: member.slug,
        name: member.name,
        bioguide: member.bioguide,
      })),
    };
  });
  return relatedCatalog;
}

export default async function OrgPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const o = org(slug);
  if (!o) notFound();
  const members = (o.members || []).filter((m: any) => verified(m.claim));
  if (!members.length) notFound();
  const described = orgDescription({ orgSlug: slug, committeeId: o.committee_id, ldaId: o.lda_id, org: o });
  const totals = orgFilingTotals({ ...o, members });
  const relatedOrgs = sharedRecipientOrgs({ ...o, members }, catalogForConnections());
  const model = orgProfileModel({
    org: o,
    members,
    described,
    totals,
    people: people(),
    fecFields: fecCommitteeFields(o.committee_id),
    relatedOrgs,
  });
  return (
    <OrgProfile
      org={o}
      members={members}
      described={described}
      totals={totals}
      model={model}
      retrieved={latestRetrieved(members.map((m: { claim?: string }) => verified(m.claim)?.retrieved_at))}
    />
  );
}
