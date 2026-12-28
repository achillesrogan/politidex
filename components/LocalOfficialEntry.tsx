import Link from "next/link";
import Fact from "@/components/Fact";
import Breadcrumbs from "@/components/Breadcrumbs";
import ProfileEnrichment from "@/components/ProfileEnrichment";
import ProfilePathBackground from "@/components/ProfilePathBackground";
import Shell from "@/components/handheld/Shell";
import HandheldBehavior from "@/components/handheld/HandheldBehavior";
import { profilePageModel } from "@/lib/profile-enrichment.mjs";
import { profileWithEnrichment } from "@/lib/profile-enrichment-files.mjs";

export default function LocalOfficialEntry({ official, profile }: { official: any; profile?: any }) {
  const merged = profileWithEnrichment(official.slug, profile);
  const facts = (merged && merged.facts) || [];
  const model = profilePageModel({ name: official.name, profile: merged, official });
  const correctionHref = "/corrections?page=" + encodeURIComponent("/p/" + official.slug) + "&official=" + encodeURIComponent(official.name);
  const localLabel = official.jurisdiction_name || official.jurisdiction || "Local";
  const kicker = official.pilot ? localLabel + " · " + official.pilot + " Pilot" : localLabel + " · Local official";
  return (
    <Shell page="entry">
      <HandheldBehavior mode="entry" slug={official.slug} total={1} slugs={[official.slug]} />
      <div id="main" tabIndex={-1}>
        <Breadcrumbs items={[{ href: "/", label: "Browse" }, { label: official.name }]} />
        <div className="screens-entry" id="entry-screens">
          <ProfileEnrichment model={model} part="identity" />
          <div className="profile-funnel">
            <section className="lcd profile-section" id="overview">
              <p className="kicker">{kicker}</p>
              <p className="lede">This page lists a current local official from official {localLabel} records. Personal contact fields are omitted.</p>
            </section>
            <ProfileEnrichment model={model} part="details" />
            <section className="lcd profile-section" id="record">
              <h2>Official record</h2>
              <ul className="vote-facts">
                {facts.map((fact: { label: string; value: string; claim: string }) => (
                  <li key={fact.claim + fact.label}>
                    <Fact claim={fact.claim}>
                      {fact.label}: {fact.value}
                    </Fact>
                  </li>
                ))}
              </ul>
              <p className="hint">Personal phone numbers, personal emails, and street addresses are omitted.</p>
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
