import Link from "next/link";
import Fact from "@/components/Fact";
import Breadcrumbs from "@/components/Breadcrumbs";
import ProfileEnrichment from "@/components/ProfileEnrichment";
import ProfilePathBackground from "@/components/ProfilePathBackground";
import Shell from "@/components/handheld/Shell";
import HandheldBehavior from "@/components/handheld/HandheldBehavior";
import { profilePageModel } from "@/lib/profile-enrichment.mjs";
import { profileWithEnrichment } from "@/lib/profile-enrichment-files.mjs";

export default function StateLegislatorEntry({ legislator, profile }: { legislator: any; profile?: any }) {
  const merged = profileWithEnrichment(legislator.slug, profile);
  const facts = (merged && merged.facts) || [];
  const model = profilePageModel({ name: legislator.name, profile: merged, legislator });
  const correctionHref = "/corrections?page=" + encodeURIComponent("/p/" + legislator.slug) + "&official=" + encodeURIComponent(legislator.name);
  return (
    <Shell page="entry">
      <HandheldBehavior mode="entry" slug={legislator.slug} total={1} slugs={[legislator.slug]} />
      <div id="main" tabIndex={-1}>
        <Breadcrumbs items={[{ href: "/", label: "Browse" }, { label: legislator.name }]} />
        <div className="screens-entry" id="entry-screens">
          <ProfileEnrichment model={model} part="identity" />
          <div className="profile-funnel">
            <section className="lcd profile-section" id="overview">
              <p className="kicker">Texas Legislature · Pilot</p>
              <p className="lede">This page lists a current Texas state legislator from official Texas House, Senate, and Legislative Reference Library records. Open States is used only as an index.</p>
            </section>
            <ProfileEnrichment model={model} part="details" />
            <section className="lcd profile-section" id="record">
              <h2>Official record</h2>
              <ul className="vote-facts">
                {facts.map((fact: { label: string; value: string; claim: string }) => (
                  <li key={fact.claim + fact.label}>
                    <Fact claim={fact.claim}>
                      {fact.label}: {fact.label === "Official roll-call record" ? "Texas Legislature journal" : fact.value}
                    </Fact>
                  </li>
                ))}
              </ul>
              <p className="hint">Personal phone numbers, personal emails, and street addresses are omitted.</p>
              {merged && merged.vote_patterns ? <p className="hint">{merged.vote_patterns.note}</p> : null}
            </section>
            <ProfilePathBackground groups={model.grouped_milestones} quotes={model.path_and_background.on_the_record} />
            <section className="lcd profile-section" id="sources">
              <h2>Sources</h2>
              <p><Link href="/data-sources">Data sources</Link> · <Link href="/methodology">Methodology</Link></p>
              <p><Link href={correctionHref}>Report an error / Request a correction</Link></p>
            </section>
          </div>
        </div>
      </div>
    </Shell>
  );
}
