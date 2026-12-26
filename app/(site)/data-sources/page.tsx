import PageHead from "@/components/PageHead";
import ReadingFold from "@/components/ReadingFold";
export const metadata = { title: "Data Sources" };
const SOURCES = [
  ["Congress.gov API v3 (Library of Congress)", "https://api.congress.gov/", "Member records, sponsored and cosponsored legislation.", "U.S. government work; attribution suggested: “Data retrieved from Congress.gov.” Free API key, 5,000 requests/hour."],
  ["Office of the Clerk, U.S. House — roll-call votes", "https://clerk.house.gov/Votes", "Every recorded House vote, member by member (official XML).", "U.S. government work."],
  ["Office of the Clerk, U.S. House — member data", "https://clerk.house.gov/xml/lists/MemberData.xml", "House committee assignments.", "U.S. government work."],
  ["U.S. Senate — roll-call votes", "https://www.senate.gov/legislative/votes_new.htm", "Every recorded Senate vote, senator by senator (official XML).", "U.S. government work."],
  ["U.S. Senate — committee memberships", "https://www.senate.gov/general/committee_assignments/assignments.htm", "Senate committee rosters (official XML).", "U.S. government work."],
  ["Federal Election Commission — OpenFEC API", "https://api.open.fec.gov/developers/", "Candidate financial totals and leadership PAC sponsor identifiers.", "Public records. Individual contributor information may not be sold or used to solicit contributions or for commercial purposes (52 U.S.C. § 30111(a)(4)); Politidex shows committee-level data only."],
  ["Federal Election Commission — 2026 bulk files", "https://www.fec.gov/data/browse-data/?tab=bulk-data", "Committee master (type, designation, Interest group category, connected organization); contributions from committees to candidates (PAS2, transaction type 24K); any transaction from one committee to another (OTH, 24K receipts to leadership PACs); independent expenditures.", "Public records. Same 52 U.S.C. § 30111(a)(4) restriction; committee-level data only."],
  ["Senate Office of Public Records — LDA.gov", "https://lda.gov/api/v1/filings/", "Lobbying disclosure filings: specific-issues text matched to bills a member sponsored or cosponsored, and covered-position listings that name a member.", "Must cite the retrieval date. The Senate Office of Public Records cannot vouch for the accuracy of the data after retrieval. No Senate seal."],
  ["The White House — The Cabinet", "https://www.whitehouse.gov/administration/cabinet/", "Current Cabinet officials and titles.", "U.S. government work."],
  ["U.S. Senate — senators’ contact information (XML)", "https://www.senate.gov/general/contact_information/senators_cfm.xml", "Senate roster fields used to join official records (state, class, and official listings).", "U.S. government work."],
  ["unitedstates/congress-legislators", "https://github.com/unitedstates/congress-legislators", "Cross-reference IDs (Bioguide, FEC, Senate LIS) used to join records.", "CC0 1.0 (public domain dedication). Used as an index; facts are verified against official sources."],
  ["U.S. Census Bureau — Congressional District relationship files", "https://www.census.gov/geographies/reference-files/time-series/geo/relationship-files.2020.html", "ZCTA-to-congressional-district overlap used for the Browse ZIP lookup. A 5-digit ZIP is matched in the browser; street addresses are not collected.", "U.S. government work."],
  ["U.S. Census Bureau — State Legislative District relationship files", "https://www.census.gov/programs-surveys/geography/technical-documentation/records-layout/2020-CD-SLD-record-layout.html", "ZCTA-to-SLDU and ZCTA-to-SLDL overlap for Texas Senate and Texas House districts in the Browse ZIP lookup.", "U.S. government work."],
  ["Texas House of Representatives, Texas Senate, and Texas Legislative Reference Library", "https://capitol.texas.gov/", "Current Texas legislator names, districts, chambers, and parties. Open States is an index only; published facts are confirmed on official Texas pages.", "Official Texas legislative records."],
  ["Texas Secretary of State — elections", "https://www.sos.texas.gov/elections", "Statewide candidate filings and voter information links shown with a Texas ZIP lookup, plus VoteTexas.gov registration.", "Official Texas election records."],
  ["U.S. Census Bureau — ZCTA to County and Place relationship files", "https://www.census.gov/programs-surveys/geography/technical-documentation/records-layout/2020-zcta-record-layout.html", "ZCTA-to-county and ZCTA-to-place overlap for the Houston / Harris County local pilot in the Browse ZIP lookup.", "U.S. government work."],
  ["Harris County and City of Houston official pages", "https://www.harriscountytx.gov/county-judge-and-commissioners/harris-county-elected-officials", "Current Harris County and City of Houston local officials. Personal contact fields are omitted.", "Official local government records."],
  ["Harris County Clerk Elections and City of Houston City Secretary", "https://www.harrisvotes.com/", "Official local election office links shown with a Houston or Harris County ZIP lookup.", "Official local election records."],
  ["Federal Election Commission — candidate master", "https://www.fec.gov/campaign-finance-data/candidate-master-file-description/", "2027 and 2028 federal candidate filings. Mailing addresses and personal contact fields are omitted. A filing is not certified ballot access.", "Public records. Same 52 U.S.C. § 30111(a)(4) restriction."],
  ["Vote.gov and state election offices", "https://vote.gov/", "Official federal voting information, plus the state or territory election office listed by the FEC.", "Official government voter information."],
];
export default function DataSources() {
  return (
    <div className="max-w-4xl">
      <PageHead kicker="Data" title="Data sources" dek="Politidex relies on official, public, primary sources. Third-party datasets are used only to join records and are never the citation of record." />
      <div className="grid gap-4">
        {SOURCES.map(([name, url, use, terms]) => (
          <article key={name} className="newspaper-card p-5">
            <h2 className="font-display text-xl font-bold"><a className="link" href={url} rel="noopener noreferrer">{name}</a></h2>
            <p className="mt-1"><strong>Used for:</strong> {use}</p>
            <p className="mt-1 text-[var(--color-muted)]"><strong>Terms:</strong> {terms}</p>
          </article>
        ))}
      </div>
      <div className="prose-news mt-8">
        <ReadingFold heading={<h2 id="not-used-as-sources">Not used as sources</h2>}>
        <p>Unsourced social-media claims, leaked documents, paywalled opposition research, and scraped news text. AI models are not sources of fact. The OpenSecrets public API (discontinued April 2025) and the ProPublica Congress API (retired 2024) are not used.</p>
        </ReadingFold>
        <ReadingFold heading={<h2 id="planned">Planned</h2>}>
        <p>House and Senate financial-disclosure reports, and state campaign-finance and ethics filings.</p>
        </ReadingFold>
      </div>
    </div>
  );
}
