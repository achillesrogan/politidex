import Link from "next/link";
import Fact from "@/components/Fact";
import Breadcrumbs from "@/components/Breadcrumbs";
import Shell from "@/components/handheld/Shell";
import HandheldBehavior from "@/components/handheld/HandheldBehavior";

export default function CandidateEntry({ candidate }: { candidate: any }) {
  const region = [candidate.state, candidate.district ? String(candidate.district) : null].filter(Boolean).join("-");
  const correctionHref = "/corrections?page=" + encodeURIComponent("/p/" + candidate.slug) + "&official=" + encodeURIComponent(candidate.name);
  return (
    <Shell page="entry">
      <HandheldBehavior mode="entry" slug={candidate.slug} total={1} slugs={[candidate.slug]} />
      <div id="main" tabIndex={-1}>
        <Breadcrumbs items={[{ href: "/", label: "Browse" }, { label: candidate.name }]} />
        <div className="screens-entry" id="entry-screens">
          <section className="lcd" id="overview">
            <p className="kicker">FEC filing</p>
            <h1 className="page-title">{candidate.name}</h1>
            <p className="lede">This page lists an FEC candidate-master filing. It is not certified ballot access, and it is not a finding that the person will appear on a ballot.</p>
            <ul className="vote-facts">
              <li>
                <Fact claim={candidate.claim}>
                  FEC candidate ID {candidate.fec_id}
                </Fact>
              </li>
              <li>
                <Fact claim={candidate.claim}>
                  {candidate.election_year} {candidate.office} filing
                  {region ? " · " + region : ""}
                  {candidate.party ? " · " + candidate.party : ""}
                </Fact>
              </li>
            </ul>
            <p className="hint">Mailing addresses and personal contact fields from the FEC file are omitted.</p>
            <p><a href={candidate.source_url} rel="noopener noreferrer">FEC candidate record</a></p>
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
