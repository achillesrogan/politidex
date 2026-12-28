import Link from "next/link";
import BackerPatchGrid from "@/components/BackerPatchGrid";
import ConnectionsPanel from "@/components/ConnectionsPanel";
import ProfileActions from "@/components/ProfileActions";
import ProfileCategoryTabs from "@/components/ProfileCategoryTabs";
import ProfileCosponsors from "@/components/ProfileCosponsors";
import ProfileMoneyFlow from "@/components/ProfileMoneyFlow";
import ProfilePathBackground from "@/components/ProfilePathBackground";
import ProfilePriorRoles from "@/components/ProfilePriorRoles";
import ProfileSummaries from "@/components/ProfileSummaries";
import ProfileVotingRecord from "@/components/ProfileVotingRecord";
import { DeepRecordPanel, DeepRecordProvider } from "@/components/handheld/DeepRecord";
import { claims as allClaims } from "@/lib/data";
import { backerPatches } from "@/lib/backer-patches.mjs";
import { careerFor } from "@/lib/career-record.mjs";
import { priorRolesFor } from "@/lib/prior-roles.mjs";
import { profileMoneyBuckets } from "@/lib/profile-money.mjs";
import { profileSummaries } from "@/lib/profile-summaries.mjs";
import { actionsFor, isNonvotingRole, orgDescription } from "@/lib/role-record.mjs";
import { loadBillEarmarks } from "@/lib/bill-earmarks.mjs";
import { loadBillSummaries } from "@/lib/vote-summary.mjs";
import { profilePageModel } from "@/lib/profile-enrichment.mjs";
import { profileWithEnrichment } from "@/lib/profile-enrichment-files.mjs";

export default function ProfileFunnel({
  slug,
  chamber,
  name,
  bioguide,
  role,
  profile,
  sources,
}: {
  slug: string;
  chamber: string;
  name: string;
  bioguide?: string | null;
  role?: string | null;
  profile: any;
  sources: React.ReactNode;
}) {
  const claims = allClaims();
  const merged = profileWithEnrichment(slug, profile);
  const enrichmentModel = profilePageModel({ name, profile: merged });
  const patches = backerPatches(profile, claims);
  const rawBuckets = profileMoneyBuckets(profile, claims);
  const withOrgDesc = (rows: any[]) =>
    rows.map((row) => {
      const described = orgDescription({ orgSlug: row.orgSlug, committeeId: row.officialId || row.committeeId });
      return { ...row, description: described && described.description ? described.description : null };
    });
  const buckets = {
    sources: withOrgDesc(rawBuckets.sources),
    committees: withOrgDesc(rawBuckets.committees),
    recipients: withOrgDesc(rawBuckets.recipients),
  };
  const hasMoney = Boolean(buckets.sources.length || buckets.committees.length || buckets.recipients.length);
  const hasTies = Boolean(profile && profile.ties);
  const executive = chamber === "executive";
  const career = !executive && bioguide ? careerFor(bioguide) : null;
  const summaries = profileSummaries(profile, claims, career);
  const record = actionsFor({ slug, bioguide });
  const priorRoles = priorRolesFor({ bioguide, slug, profile, claims });
  const officeRole = role || record.role || (profile && profile.person && profile.person.role) || null;
  const nonvoting = isNonvotingRole(officeRole);
  const billSummaries = loadBillSummaries();
  const billEarmarks = loadBillEarmarks();
  const hasVotes = !executive && Boolean(profile && (profile.analysis || profile.vote_patterns || (profile.recent_votes || []).length || nonvoting || record.notes.length));
  const hasActions = Boolean(record.notes.length || record.actions.length);
  const hasCosponsors = !executive && Boolean(profile && (profile.cosponsors || []).length);
  const hasPath = Boolean(priorRoles.length || (!executive && bioguide) || enrichmentModel.has_path_and_background);
  const hasPost = Boolean(!executive || summaries.statements);
  const hasBills = Boolean(!executive || summaries.bills || hasCosponsors);
  const hasGivers = Boolean(patches.length || summaries.backers || hasMoney || !executive);
  const tabs = [
    ...(hasPath ? [{ id: "path", label: "Path" }] : []),
    { id: "record", label: "Record" },
    ...(hasPost ? [{ id: "post", label: "Post" }] : []),
    ...(hasBills ? [{ id: "bills", label: "Bills" }] : []),
    ...(hasGivers ? [{ id: "givers", label: "Givers" }] : []),
    ...(hasTies ? [{ id: "connections", label: "Connections" }] : []),
    { id: "sources", label: "Sources" },
  ];
  const correctionHref = "/corrections?page=" + encodeURIComponent("/p/" + slug) + "&official=" + encodeURIComponent(name);
  const panels = {
    path: (
      <>
        {!executive ? <DeepRecordPanel panel="path" hidePriorRoles={priorRoles.length > 0} /> : null}
        <ProfilePriorRoles roles={priorRoles} />
        <ProfilePathBackground groups={enrichmentModel.grouped_milestones} quotes={enrichmentModel.path_and_background.on_the_record} />
        {!executive ? <DeepRecordPanel panel="note" /> : null}
      </>
    ),
    record: (
      <>
        <section className="profile-section" id="record" aria-labelledby="record-heading">
          <h2 id="record-heading" className="funnel-heading">Role-relevant Record</h2>
          <DeepRecordPanel panel="record" hidePriorRoles={priorRoles.length > 0} showStatus />
        </section>
        {hasActions ? <ProfileActions notes={record.notes} actions={record.actions} /> : null}
        {hasVotes ? <ProfileVotingRecord analysis={profile.analysis} recentVotes={profile.recent_votes} nonvoting={nonvoting} notes={record.notes} votePatterns={profile.vote_patterns} bills={profile.bills} cosponsors={profile.cosponsors} billSummaries={billSummaries} billEarmarks={billEarmarks} /> : null}
        {executive ? <DeepRecordPanel panel="note" /> : null}
      </>
    ),
    post: (
      <>
        {!executive ? <DeepRecordPanel panel="posts" /> : null}
        <ProfileSummaries bills={null} backers={null} statements={summaries.statements} />
      </>
    ),
    bills: (
      <>
        <ProfileSummaries bills={executive ? null : summaries.bills} backers={null} statements={null} />
        {!executive ? <DeepRecordPanel panel="bills" /> : null}
        {hasCosponsors ? <ProfileCosponsors rows={profile.cosponsors} /> : null}
      </>
    ),
    givers: (
      <>
        <BackerPatchGrid profile={profile} />
        <ProfileSummaries bills={null} backers={summaries.backers} statements={null} />
        {hasMoney ? <ProfileMoneyFlow buckets={buckets} /> : null}
        {!executive ? <DeepRecordPanel panel="givers" /> : null}
      </>
    ),
    connections: hasTies ? (
      <div id="connections">
        <ConnectionsPanel ties={profile.ties} personName={name} />
      </div>
    ) : null,
    sources: (
      <section className="lcd profile-section" id="sources" aria-labelledby="sources-heading">
        <h2 id="sources-heading">Sources</h2>
        {sources}
        <p className="hint">Each rendered fact links to the official record it came from.</p>
        <p><Link href="/data-sources">Data sources</Link> · <Link href="/methodology">Methodology</Link></p>
        <p><Link href={correctionHref}>Report an error / Request a correction</Link></p>
      </section>
    ),
  };
  return (
    <div className="profile-funnel">
      <DeepRecordProvider slug={slug} chamber={chamber}>
        <ProfileCategoryTabs tabs={tabs} panels={panels} defaultTab="record" />
      </DeepRecordProvider>
    </div>
  );
}
