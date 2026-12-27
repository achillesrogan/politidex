import Link from "next/link";
import Fact from "@/components/Fact";
import Breadcrumbs from "@/components/Breadcrumbs";
import Shell from "@/components/handheld/Shell";
import HandheldBehavior from "@/components/handheld/HandheldBehavior";

export default function LocalOfficialEntry({ official, profile }: { official: any; profile?: any }) {
  const facts = (profile && profile.facts) || [];
  const correctionHref = "/corrections?page=" + encodeURIComponent("/p/" + official.slug) + "&official=" + encodeURIComponent(official.name);
  const localLabel = official.jurisdiction_name || official.jurisdiction || "Local";
  const kicker = official.pilot ? localLabel + " · " + official.pilot + " Pilot" : localLabel + " · Local official";
  const links = (official.profile_links || []).filter((link: { url?: string }) => link && link.url);
  return (
    <Shell page="entry">
      <HandheldBehavior mode="entry" slug={official.slug} total={1} slugs={[official.slug]} />
      <div id="main" tabIndex={-1}>
        <Breadcrumbs items={[{ href: "/", label: "Browse" }, { label: official.name }]} />
        <div className="screens-entry" id="entry-screens">
          <section className="lcd" id="overview">
            <p className="kicker">{kicker}</p>
            <h1 className="page-title">{official.name}</h1>
            <p className="lede">This page lists a current local official from official {localLabel} records. Personal contact fields are omitted.</p>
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
            <p>
              <a href={official.source_url} rel="noopener noreferrer">Official source page</a>
              {links.map((link: { label: string; url: string }) => (
                <span key={link.url}>
                  {" · "}
                  <a href={link.url} rel="noopener noreferrer">{link.label}</a>
                </span>
              ))}
            </p>
          </section>
          <section className="lcd profile-section" id="sources">
            <h2>Sources</h2>
            <p><Link href="/data-sources">Data sources</Link> · <Link href="/methodology">Methodology</Link></p>
            <p><Link href={correctionHref}>Report an error / Request a correction</Link></p>
          </section>
        </div>
      </div>
    </Shell>
  );
}
