import Link from "next/link";
import BackerPatchGrid from "@/components/BackerPatchGrid";
import ConnectionsPanel from "@/components/ConnectionsPanel";
import ProfileCompare from "@/components/ProfileCompare";
import ProfileMoneyFlow from "@/components/ProfileMoneyFlow";
import DeepRecord from "@/components/handheld/DeepRecord";
import { claims as allClaims } from "@/lib/data";
import { backerPatches } from "@/lib/backer-patches.mjs";
import { profileMoneyBuckets } from "@/lib/profile-money.mjs";

export default function ProfileFunnel({
  slug,
  chamber,
  name,
  profile,
  others,
  sources,
}: {
  slug: string;
  chamber: string;
  name: string;
  profile: any;
  others: { slug: string; name: string; office: string | null }[];
  sources: React.ReactNode;
}) {
  const claims = allClaims();
  const patches = backerPatches(profile, claims);
  const buckets = profileMoneyBuckets(profile, claims);
  const hasMoney = Boolean(buckets.sources.length || buckets.committees.length || buckets.recipients.length);
  const hasTies = Boolean(profile && profile.ties);
  const steps = [
    ["overview", "Overview"],
    ...(patches.length ? [["backers", "Top Reported Backers & Lobbying Ties"]] : []),
    ["record", "Role-relevant Record"],
    ...(hasMoney ? [["money-flow", "Money Flow"]] : []),
    ...(hasTies ? [["connections", "Connections/Orgs"]] : []),
    ["sources", "Sources"],
  ];
  return (
    <div className="profile-funnel">
      <nav className="funnel-nav" aria-label="Profile sections">
        {steps.map(([id, label]) => (
          <a key={id} href={"#" + id}>{label}</a>
        ))}
      </nav>
      <ProfileCompare slug={slug} others={others} />
      <BackerPatchGrid profile={profile} />
      <section className="profile-section" id="record" aria-labelledby="record-heading">
        <h2 id="record-heading" className="funnel-heading">Role-relevant Record</h2>
        <DeepRecord slug={slug} chamber={chamber} />
      </section>
      {hasMoney ? <ProfileMoneyFlow buckets={buckets} /> : null}
      {hasTies ? (
        <div id="connections">
          <ConnectionsPanel ties={profile.ties} personName={name} />
        </div>
      ) : null}
      <section className="lcd profile-section" id="sources" aria-labelledby="sources-heading">
        <h2 id="sources-heading">Sources</h2>
        {sources}
        <p className="hint">Each rendered fact links to the official record it came from.</p>
        <p><Link href="/data-sources">Data sources</Link> · <Link href="/methodology">Methodology</Link></p>
      </section>
    </div>
  );
}
