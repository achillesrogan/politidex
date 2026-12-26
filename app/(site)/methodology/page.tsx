import HowToRead from "@/components/HowToRead";
import ReadingFold from "@/components/ReadingFold";
import PageHead from "@/components/PageHead";
import { SITE } from "@/lib/site";
export const metadata = { title: "Methodology & Verification Standard" };
export default function Methodology() {
  return (
    <div className="max-w-3xl">
      <PageHead kicker="Methodology" title="The Verification Standard" dek="Zero unsourced claims. If a statement is not tied to a stored claim with a source, it does not appear on Politidex." />
      <HowToRead folded />
      <div className="prose-news">
                <ReadingFold heading={<h2 id="what-is-published">What is published</h2>}>

        <p>There is no public open-data API. This page is the published method. The profiles and the other pages are the published record. A few routes exist only so the site’s own screens can load a teaser, a deep record, or a money-flow figure. Those routes are not a bulk data service, and they are not offered for reuse.</p>
        <p>An entry is checked as a claim. Each published fact carries a source URL, a retrieval time, and a supporting excerpt or total. <code>npm run build</code> does not re-fetch those sources. It runs the test suite, then checks that every referenced claim already has a source URL, a retrieval time, an excerpt, a check spec, and a status. After the pages are built, the build fails if a rendered fact lacks a verified claim or if a page is missing noindex. A match the stored rules hold back is not in the published data. Automated checks gate every fact. Humans spot-check. They do not approve every fact or every AI-drafted summary. A reported correction is checked against the cited source.</p>
        <p>To report an error, email <a href={`mailto:${SITE.correctionsEmail}`}>{SITE.correctionsEmail}</a>. The <a href="/corrections">corrections page</a> lists dated changes. Editorial questions go to <a href={`mailto:${SITE.editorEmail}`}>{SITE.editorEmail}</a>.</p>
        </ReadingFold>
        <ReadingFold heading={<h2 id="1-every-claim-is-an-object-with-proof-attached">1. Every claim is an object with proof attached</h2>}>

        <p>Each fact shown on the site — a party affiliation, a vote position, a dollar figure, a committee seat, a connection — is stored as a <em>claim object</em> with:</p>
        <ul>
          <li>a stable claim ID;</li>
          <li>the public source URL a reader can open;</li>
          <li>the retrieval time (UTC);</li>
          <li>the exact supporting field value or excerpt from that source (for example, the member’s recorded position in a roll-call XML file, or the reported receipts figure in the FEC record).</li>
        </ul>
        </ReadingFold>
        <ReadingFold heading={<h2 id="2-what-the-build-checks">2. What the build checks</h2>}>

        <p>The build does not download the sources again. <code>scripts/check-claims.mjs</code> reads the claims already stored with the site and fails if a referenced claim is missing a source URL, a retrieval time, an excerpt, a check spec, or a status. <code>scripts/check-rendered.mjs</code> then reads the built pages and fails if a rendered fact has no verified claim. Match-rule tests in the same build exercise the stored matching code. They do not open the live filings. A separate script, <code>ingest/verify.py</code>, can re-fetch sources, and it is not part of <code>npm run build</code>.</p>
        </ReadingFold>
        <ReadingFold heading={<h2 id="3-ai-may-only-restate-verified-claims">3. AI may only restate verified claims</h2>}>

        <p>Where AI helps draft a short summary, the intended limit is that the draft only restates stored claims. The build does not run a second pass over those sentences. What the build does run is the claim check and the rendered-page check described above. AI is not a source of facts.</p>
        </ReadingFold>
        <ReadingFold heading={<h2 id="4-what-is-published-and-what-is-held">4. What is published, and what is held</h2>}>

        <p>A fact is in the published data only when the stored claim is marked verified and the build’s checks accept it. Ambiguous matches are not published. The build does not re-fetch the source to confirm the excerpt. Automated checks gate publication. Humans spot-check. There is no human approval of every passing match. Pages stay noindex until that tag is deliberately removed.</p>
        </ReadingFold>
        <ReadingFold heading={<h2 id="5-public-corrections-log">5. Public corrections log</h2>}>

        <p>Errors are corrected openly and dated on the <a href="/corrections">corrections page</a>. Report a problem to <a href={`mailto:${SITE.correctionsEmail}`}>{SITE.correctionsEmail}</a>.</p>
        </ReadingFold>
        <ReadingFold heading={<h2 id="6-build-time-enforcement">6. Build-time enforcement</h2>}>

        <p>The site’s build fails if any rendered fact references a claim that is missing, unverified, or lacks a source URL, retrieval time, or supporting value. This check runs automatically on every build.</p>
        </ReadingFold>
        <ReadingFold heading={<h2 id="record-versus-analysis">Record versus Analysis</h2>}>

        <p>Profiles separate two kinds of content, and they are styled differently:</p>
        <ul>
          <li><strong>Record</strong> (blue label): facts copied from official records, each with a citation.</li>
          <li><strong>Analysis</strong> (amber label): measures we compute from the record using the methods described below. Analysis is not an allegation of wrongdoing and is not legal advice.</li>
        </ul>
        </ReadingFold>
        <ReadingFold heading={<h2 id="on-the-record">On the record (side by side)</h2>}>

        <p>A planned “On the record” section would place two independently verified records next to each other. Politidex would not add a conclusion. This section is not published on the site today. An entry would be published only when both halves pass verification:</p>
        <ul>
          <li><strong>Record A.</strong> An official House Clerk or Senate roll-call XML file lists the member as Not Voting on a named vote. The claim stores the vote number, question, date, time, and position. The build does not re-fetch that roll call.</li>
          <li><strong>Record B.</strong> A credible primary source names that same member at a specific event on the same date. Qualifying sources are the organizer’s own event page or official release; the member’s official site, press release, or verified social post; or an official public schedule. A news report on its own does not qualify, unless it quotes a primary record that can be re-checked. The build does not re-fetch that source. It only checks that a stored claim has its source fields.</li>
        </ul>
        <p>Every entry uses a fixed template: “[Member] is recorded as Not Voting on [vote, date, time]. [Source] places [Member] at [event] on [date].” A standing note on the page states that Politidex presents the records without drawing conclusions, and that absences have many causes. Loaded or causal wording is barred from the section, and the build fails if it appears there.</p>
        </ReadingFold>
        <ReadingFold heading={<h2 id="politi-matrix-version-1">Politi-Matrix, version 1</h2>}>

        <p>The Politi-Matrix is meant to compare how officials present themselves with what the record shows. Version 1 uses <strong>record data only</strong>. Stated positions will be added only where a sourced quote or official statement exists, and will be labeled as such.</p>
        <ReadingFold heading={<h3 id="missed-vote-rate">Missed-vote rate</h3>}>

        <p>Of all recorded roll-call votes in the current Congress in which the member is listed on the official tally, the share recorded as “Not Voting.” Members who joined or left mid-term are only counted for roll calls on which they appear.</p>
        </ReadingFold>
        <ReadingFold heading={<h3 id="present-votes">“Present” votes</h3>}>

        <p>The number of roll calls on which the member voted “Present” rather than Yea or Nay.</p>
        </ReadingFold>
        <ReadingFold heading={<h3 id="party-line-rate">Party-line rate</h3>}>

        <p>Of the member’s Yea/Nay votes, the share that matched the majority of their own party’s Yea/Nay votes on the same roll call, using the party listed on the official tally. Ties are excluded. Not computed for independents.</p>
        </ReadingFold>
        <ReadingFold heading={<h3 id="procedural-versus-final-passage-divergence">Procedural versus final-passage divergence</h3>}>

        <p>For measures that received both a procedural roll call (such as cloture, a motion to proceed, or ordering the previous question) and a final-passage roll call under the same measure number, the number of measures where the member’s procedural vote and passage vote point in opposite directions. This can have ordinary explanations; it is shown as a pattern in the record, not as a judgment.</p>
        </ReadingFold>
        <ReadingFold heading={<h3 id="voting-pattern-breakdown">Voting-pattern counts</h3>}>

        <p>Profiles may also show a Voting &amp; Policy Pattern Breakdown computed from the same official House Clerk and Senate roll-call files, plus Congress.gov bill policy areas. The counts are:</p>
        <ul>
          <li>On party-split Yea/Nay votes, where the Democratic majority position and the Republican majority position differ, the number of votes with the member’s own party majority and the number with the other party majority. Ties are excluded. Independents are omitted from this count.</li>
          <li>The share of listed cosponsored bills whose sponsor is from another major party, using the party stored on each member record.</li>
          <li>Yea and Nay counts grouped by Congress.gov policy area into Defense &amp; Foreign Policy, Trade, Fiscal &amp; Spending, Healthcare, Energy &amp; Environment, and Other.</li>
          <li>Senate nomination votes, listed separately because a nomination has no bill policy area.</li>
        </ul>
        <p>Each count links to the official roll-call source. These figures are not a score, rank, grade, or verdict. A reserved flag, <code>POLITIDEX_ARCHETYPES</code>, stays off and is not used to publish ideological labels.</p>
        </ReadingFold>
        <ReadingFold heading={<h3 id="texas-state-legislature-pilot">Texas state legislature pilot</h3>}>

        <p>The Browse ZIP lookup can also show Texas Senate and Texas House districts from the Census Bureau SLDU and SLDL to 2020 ZCTA relationship files. Open States data is used only as an index. A Texas legislator is published only when the official House or Senate roster, the official member page, and the Texas Legislative Reference Library listing confirm the name, district, chamber, and party. Personal contact fields are omitted. Roll-call material is limited to official journal links labeled “Official roll-call record” unless a primary journal file is parsed. Split ZIPs list every overlapping district with land-area share. Street addresses are not collected. The official address lookup is <a href="https://wrm.capitol.texas.gov/">Who Represents Me?</a>.</p>
        </ReadingFold>
        <ReadingFold heading={<h3 id="houston-harris-local-pilot">Houston / Harris County local pilot</h3>}>

        <p>The Browse ZIP lookup can also show Harris County and City of Houston overlap from the Census Bureau 2020 ZCTA-to-County and ZCTA-to-Place relationship files. A local official is published only when an official Harris County or City of Houston page lists the name and office. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or council districts, so the lookup lists the piloted officials and links to the official Harris County precinct page and Houston Who Is My Council Member page. Street addresses are not collected. Official election links are <a href="https://www.harrisvotes.com/">Harris County Clerk Elections</a> and the <a href="https://www.houstontx.gov/citysec/">City of Houston City Secretary</a>.</p>
        </ReadingFold>
        <ReadingFold heading={<h3 id="limits">Limits</h3>}>

        <ul>
          <li>Roll-call votes are only a subset of congressional action; voice votes and unanimous consent are not recorded by name.</li>
          <li>Absences can reflect illness, family leave, or official duties.</li>
          <li>Official records can be amended or published late. Each profile shows the retrieval date.</li>
        </ul>
        </ReadingFold>
        </ReadingFold>
        <ReadingFold heading={<h2 id="connections">Connections</h2>}>

        <p>Each current member’s profile has a Connections panel built only from official records. A connection documents that a relationship appears in the record. It does not, by itself, imply coordination, influence, or wrongdoing. Individual contributors are never shown.</p>
        <ul>
          <li><strong>Money.</strong> Itemized committee contributions (FEC transaction type 24K, memo-coded rows excluded from totals) to the member’s principal campaign committee, from the official <a href="https://www.fec.gov/campaign-finance-data/contributions-committees-candidates-file-description/">contributions from committees to candidates</a> file, and to the member’s leadership PAC, from the official <a href="https://www.fec.gov/campaign-finance-data/any-transaction-one-committee-another-file-description/">any transaction from one committee to another</a> file, 2026 cycle. Interest group grouping uses only the FEC committee master’s <em>Interest group category</em> (ORG_TP). Politidex does not invent industry labels. The build does not re-fetch those bulk files. It checks that each published total already has a verified claim.</li>
          <li><strong>Lobbying.</strong> Senate Lobbying Disclosure Act quarterly filings retrieved from <a href="https://lda.gov/api/v1/filings/">LDA.gov</a> for 2025–2026. A match is listed only when the filing’s specific-issues text names a bill the member sponsored or cosponsored in the 119th Congress (Congress.gov), the prefix is a case-sensitive bill form, the filing period does not end before that bill was introduced, the excerpt does not cite a 110th–118th Congress law or public law, and the text immediately before the number in a Title (number) list, or between this bill number and the next (including a House/Senate companion cited in the same cluster, such as H.R. 1492/S. 832), contains a distinctive multi-word short title or acronym. A title attached to the next number in a Title (number) list is not used to corroborate this bill. Those titles come from Congress.gov bill titles when a formal short title is listed; when Congress.gov has only a long official title, a short title or acronym is used only if many LDA filings attach the same distinctive name to that bill number (for example, H.R. 1492, the EPIC Act). A filing date is never, by itself, a reason to publish. Bare lists of bill numbers and ambiguous mentions go to a review queue and are not published. The build does not re-fetch the filing. It checks that the stored claim has an excerpt. That does not prove the bill match is correct. Match rules are tested separately, on stored examples, by the build’s test suite. LDA filings do not say which congressional offices were contacted; a listed filing does not mean the member was lobbied. Each lobbying page states that the Senate Office of Public Records cannot vouch for the accuracy of the data after retrieval, and Politidex does not use the Senate seal.</li>
          <li><strong>Outside spending.</strong> Independent expenditures in the official FEC 2026 independent expenditures file, supporting or opposing the member. For each spender, candidate, and transaction ID, the row with the highest file number (latest amendment) is used. A later filing is merged with an earlier one only when the later row's previous-file number (or amendment chain) points to the earlier filing and they share spender, candidate, amount, payee, and support or oppose. Two unlinked notices or reports with the same amount are counted as separate expenditures. The build does not re-fetch that file. It checks that each published total already has a verified claim.</li>
          <li><strong>People.</strong> Cosponsorship counts from Congress.gov (the same verified figures already shown on the profile) are listed separately from lobbyists. A lobbyist is listed only when the covered-position text names the member. Title, chamber, and state-tag checks apply to every match kind, including full-name matches. Title plus surname only is never published. Where legislators-historical records another person who shares the first and last name (or a nickname variant such as Rob/Robert/Bob), a published match also needs a state tag, service years, or chamber that uniquely fits this member; otherwise the row is rejected or sent to review. Clear mismatches (wrong chamber, wrong state, years that do not overlap this member’s service) are dropped. A covered position is a government job the lobbyist reports having held. It does not mean the lobbyist works for or with this member now. The covered-position excerpt is shown as filed; Politidex does not characterize the relationship. Duplicate rows for the same lobbyist and registrant are collapsed to one.</li>
        </ul>
        <p>Remaining limits on bill matching: two Congresses can use the same bill number. Even with a short-title or acronym match in the local window, a filing can still be discussing a similarly named measure if it does not cite an earlier Congress or public law. Year-like Senate numbers (2000–2030) are published only with that distinctive-title corroboration. Mentions that cannot be corroborated, and bare lists of bill numbers, are queued for review rather than shown.</p>
                <p>Record cards use a plain-English summary of the verified total. The machine-check expression stays on the claim and behind a “How this was checked” disclosure, with links to the official FEC filing image (when the bulk file lists an image number), the FEC receipts or disbursements view filtered by committee and cycle, and the official bulk file. Interest group category is shown as “Not categorized by FEC” when the committee master leaves ORG_TP blank. Committee type and designation are explained in plain words, with the official FEC label in parentheses. A connected organization name is shown only as listed on the FEC committee master. Committee assignment pop-ups describe what a committee does and when it was created only when an official House or Senate committee page or history office supplies a verified excerpt; committees without such a source have no pop-up.</p>
        <p>Organization pages at <code>/org/…</code> list current members whose published Connections panel includes that committee, client, or registrant. That list is not a complete extract of every row in the official file.</p>
        </ReadingFold>
      </div>
    </div>
  );
}
