import Link from "next/link";
import Fact from "@/components/Fact";
import Breadcrumbs from "@/components/Breadcrumbs";
import Shell from "@/components/handheld/Shell";
import HandheldBehavior from "@/components/handheld/HandheldBehavior";

export default function StateLegislatorEntry({ legislator, profile }: { legislator: any; profile?: any }) {
  const facts = (profile && profile.facts) || [];
  const correctionHref = "/corrections?page=" + encodeURIComponent("/p/" + legislator.slug) + "&official=" + encodeURIComponent(legislator.name);
  return (
    <Shell page="entry">
      <HandheldBehavior mode="entry" slug={legislator.slug} total={1} slugs={[legislator.slug]} />
      <div id="main" tabIndex={-1}>
        <Breadcrumbs items={[{ href: "/", label: "Browse" }, { label: legislator.name }]} />
        <div className="screens-entry" id="entry-screens">
          <section className="lcd" id="overview">
            <p className="kicker">Texas Legislature · Pilot</p>
            <h1 className="page-title">{legislator.name}</h1>
            <p className="lede">This page lists a current Texas state legislator from official Texas House, Senate, and Legislative Reference Library records. Open States is used only as an index.</p>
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
            <p>
              <a href={legislator.source_url} rel="noopener noreferrer">Official member page</a>
              {" · "}
              <a href={legislator.roll_call_url} rel="noopener noreferrer">Official roll-call record</a>
              {legislator.lrl_url ? (
                <>
                  {" · "}
                  <a href={legislator.lrl_url} rel="noopener noreferrer">Legislative Reference Library</a>
                </>
              ) : null}
            </p>
            {profile && profile.vote_patterns ? <p className="hint">{profile.vote_patterns.note}</p> : null}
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
