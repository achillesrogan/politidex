import Link from "next/link";
import BackerPatchGrid from "@/components/BackerPatchGrid";
import ConnectionsPanel from "@/components/ConnectionsPanel";
import ProfileCompare from "@/components/ProfileCompare";
import ProfileCosponsors from "@/components/ProfileCosponsors";
import ProfileMoneyFlow from "@/components/ProfileMoneyFlow";
import ProfileSummaries from "@/components/ProfileSummaries";
import ProfileVotingRecord from "@/components/ProfileVotingRecord";
import DeepRecord from "@/components/handheld/DeepRecord";
import { claims as allClaims } from "@/lib/data";
import { backerPatches } from "@/lib/backer-patches.mjs";
import { careerFor } from "@/lib/career-record.mjs";
import { profileMoneyBuckets } from "@/lib/profile-money.mjs";
import { profileSummaries } from "@/lib/profile-summaries.mjs";

export default function ProfileFunnel({
  slug,
  chamber,
  name,
  bioguide,
  profile,
  others,
  sources,
}: {
  slug: string;
  chamber: string;
  name: string;
  bioguide?: string | null;
  profile: any;
  others: { slug: string; name: string; office: string | null }[];
  sources: React.ReactNode;
}) {
  const claims = allClaims();
  const patches = backerPatches(profile, claims);
  const buckets = profileMoneyBuckets(profile, claims);
  const hasMoney = Boolean(buckets.sources.length || buckets.committees.length || buckets.recipients.length);
  const hasTies = Boolean(profile && profile.ties);
  const executive = chamber === "executive";
  const career = !executive && bioguide ? careerFor(bioguide) : null;
  const summaries = profileSummaries(profile, claims, career);
  const hasVotes = !executive && Boolean(profile && (profile.analysis || (profile.recent_votes || []).length));
  const hasCosponsors = !executive && Boolean(profile && (profile.cosponsors || []).length);
  const steps = [
    ["overview", "Overview"],
    ...(patches.length ? [["backers", "Top Reported Backers & Lobbying Ties"]] : []),
    ["record", "Role-relevant Record"],
    ...(hasVotes ? [["voting-record", "Voting record"]] : []),
    ...(hasMoney ? [["money-flow", "Money Flow"]] : []),
    ...(hasTies ? [["connections", "Connections/Orgs"]] : []),
    ...(hasCosponsors ? [["cosponsors", "Cosponsorship partners"]] : []),
    ["compare", "Compare"],
    ["sources", "Sources"],
  ];
  const correctionHref = "/corrections?page=" + encodeURIComponent("/p/" + slug) + "&official=" + encodeURIComponent(name);
  return (
    <div className="profile-funnel">
      <nav className="funnel-nav" aria-label="Profile sections">
        {steps.map(([id, label]) => (
          <a key={id} href={"#" + id}>{label}</a>
        ))}
      </nav>
      <ProfileCompare slug={slug} others={others} />
      <BackerPatchGrid profile={profile} />
      <ProfileSummaries bills={executive ? null : summaries.bills} backers={summaries.backers} statements={summaries.statements} />
      <section className="profile-section" id="record" aria-labelledby="record-heading">
        <h2 id="record-heading" className="funnel-heading">Role-relevant Record</h2>
        <DeepRecord slug={slug} chamber={chamber} />
      </section>
      {hasVotes ? <ProfileVotingRecord analysis={profile.analysis} recentVotes={profile.recent_votes} /> : null}
      {hasMoney ? <ProfileMoneyFlow buckets={buckets} /> : null}
      {hasTies ? (
        <div id="connections">
          <ConnectionsPanel ties={profile.ties} personName={name} />
        </div>
      ) : null}
      {hasCosponsors ? <ProfileCosponsors rows={profile.cosponsors} /> : null}
      <section className="lcd profile-section" id="sources" aria-labelledby="sources-heading">
        <h2 id="sources-heading">Sources</h2>
        {sources}
        <p className="hint">Each rendered fact links to the official record it came from.</p>
        <p><Link href="/data-sources">Data sources</Link> · <Link href="/methodology">Methodology</Link></p>
        <p><Link href={correctionHref}>Report an error / Request a correction</Link></p>
      </section>
    </div>
  );
}
