import assert from "node:assert/strict";
import test from "node:test";
import {
  reviewCareerPlaceholders,
  reviewDeadPlaceholders,
  reviewNumbering,
  reviewPortraits,
  reviewRoleAwarePages,
  reviewPatchAndConnections,
  reviewComparePage,
  reviewProfileIa,
  reviewRoleRecords,
  reviewProfileBanned,
  stripCitedPrimarySource,
} from "./check-rendered.mjs";

test("organization profile pages need filing tabs, a grounded summary, and a correction link", () => {
  const people = new Map();
  const missing = reviewRoleRecords([{
    slug: "fec-c00960435",
    kind: "org",
    file: "org/fec-c00960435.html",
    html: "<p>Political committee</p>",
  }], people);
  assert.ok(missing.errors.some((error) => error.includes("profile layout") || error.includes("filing-grounded")));
  const present = reviewRoleRecords([{
    slug: "fec-c00960435",
    kind: "org",
    file: "org/fec-c00960435.html",
    html: '<article data-org-profile=""><p data-org-desc="">FEC committee type: Independent expenditure-only (Super PACs).</p><a href="#overview">Overview</a><a href="#recipients">Recipients</a><a href="#sources">Sources</a><a href="/corrections">Report an error / Request a correction</a></article>',
  }], people);
  assert.equal(present.errors.filter((error) => /organization page/.test(error)).length, 0);
});

test("executive pages fail when Congress-only labels render", () => {
  const people = new Map([["pat-secretary", { slug: "pat-secretary", kind: "executive", chamber: "executive" }]]);
  const bad = reviewRoleAwarePages([{ slug: "pat-secretary", html: "<p>Terms in Congress</p><p>Party not available</p>", file: "p/pat-secretary.html" }], people);
  assert.ok(bad.errors.length >= 2);
  const good = reviewRoleAwarePages([{ slug: "pat-secretary", html: "<p>Office record</p><p>Executive branch</p>", file: "p/pat-secretary.html" }], people);
  assert.deepEqual(good.errors, []);
});

test("numbering fails on No. — and on duplicate labels in one series", () => {
  const dashed = reviewNumbering([{ slug: "pat-secretary", html: "<span>No. —</span>", file: "p/pat-secretary.html", kind: "profile" }]);
  assert.ok(dashed.errors.some((error) => error.includes("No. —")));
  const dup = reviewNumbering([
    { slug: "one", html: "<span>No. 001</span>", file: "p/one.html", kind: "profile" },
    { slug: "two", html: "<span>No. 001</span>", file: "p/two.html", kind: "profile" },
  ]);
  assert.ok(dup.errors.some((error) => error.includes("duplicate number 001")));
  const ok = reviewNumbering([
    { slug: "one", html: "<span>No. 001</span><span>No. 002</span>", file: "p/one.html", kind: "profile" },
    { slug: "sec", html: "<span>No. E-01</span>", file: "p/sec.html", kind: "profile" },
  ]);
  assert.deepEqual(ok.errors, []);
});

test("dead placeholders fail when every profile of a role repeats them", () => {
  const people = new Map([
    ["ada", { slug: "ada", kind: "congress", chamber: "house" }],
    ["bea", { slug: "bea", kind: "congress", chamber: "house" }],
  ]);
  const allMissing = reviewDeadPlaceholders([
    { slug: "ada", html: "<p>No data on file</p>", file: "p/ada.html" },
    { slug: "bea", html: "<p>No data on file</p>", file: "p/bea.html" },
  ], people);
  assert.ok(allMissing.errors.some((error) => error.includes("No data on file")));
  const mixed = reviewDeadPlaceholders([
    { slug: "ada", html: "<p>No data on file</p>", file: "p/ada.html" },
    { slug: "bea", html: "<p>3 terms</p>", file: "p/bea.html" },
  ], people);
  assert.deepEqual(mixed.errors, []);
});

test("career terms no longer use the missing end-year placeholder", () => {
  const result = reviewCareerPlaceholders(["A000055", "A000148"]);
  assert.deepEqual(result.errors, []);
  assert.equal(result.hits, 0);
});

test("patch grids keep the neutral heading and fail on empty placeholders or logos", () => {
  const good = reviewPatchAndConnections([{ slug: "ada", kind: "profile", file: "p/ada.html", html: '<section class="patch-strip"><h2>Top Reported Backers & Lobbying Ties</h2><p>FEC PAC</p></section>' }]);
  assert.deepEqual(good.errors, []);
  const empty = reviewPatchAndConnections([{ slug: "sec", kind: "profile", file: "p/sec.html", html: "<p>No FEC/LDA ties on record</p>" }]);
  assert.ok(empty.errors.some((error) => error.includes("placeholder")));
  const logo = reviewPatchAndConnections([{ slug: "ada", kind: "profile", file: "p/ada.html", html: '<section class="patch-strip"><h2>Top Reported Backers & Lobbying Ties</h2><img src="/logo.png" /></section>' }]);
  assert.ok(logo.errors.some((error) => error.includes("image")));
});

test("banned patch and summary wording is scoped away from bill Sponsor excerpts", () => {
  const billExcerpt = '<p class="bill-excerpt">Sponsor: Rep. Ada Example. Congress.gov lists this measure.</p>';
  const patchOk = reviewPatchAndConnections([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: '<section class="patch-strip"><h2>Top Reported Backers & Lobbying Ties</h2><ul class="patch-grid"><li class="patch-tile"><p>FEC PAC</p></li></ul></section>' + billExcerpt,
  }]);
  assert.deepEqual(patchOk.errors, []);
  const patchBad = reviewPatchAndConnections([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: '<section class="patch-strip"><h2>Top Reported Backers & Lobbying Ties</h2><p>This PAC bought access.</p></section>' + billExcerpt,
  }]);
  assert.ok(patchBad.errors.some((error) => error.includes("editorial wording")));
  const summaryOk = reviewProfileIa([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: '<p>Report an error / Request a correction</p><h2>Sponsored bills</h2><p class="profile-summary">Congress.gov lists 3 bills and resolutions introduced by this official.</p>' + billExcerpt,
  }]);
  assert.equal(summaryOk.errors.filter((error) => error.includes("banned wording")).length, 0);
  const summaryBad = reviewProfileIa([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: '<p>Report an error / Request a correction</p><p class="profile-summary">This official bought influence.</p>' + billExcerpt,
  }]);
  assert.ok(summaryBad.errors.some((error) => error.includes("banned wording")));
});

test("profiles carry a correction link and nav omits retired tool routes", () => {
  const missing = reviewProfileIa([{ slug: "ada", kind: "profile", file: "p/ada.html", html: "<article></article>" }]);
  assert.ok(missing.errors.some((error) => error.includes("correction link")));
  const good = reviewProfileIa([{ slug: "ada", kind: "profile", file: "p/ada.html", html: '<nav aria-label="Primary"><a href="/">Browse</a></nav><p>Report an error / Request a correction</p>' }]);
  assert.deepEqual(good.errors, []);
  const nav = reviewProfileIa([{ slug: "home", kind: "index", file: "index.html", html: '<nav aria-label="Primary"><a href="/money-flow">Money</a></nav>' }]);
  assert.ok(nav.errors.some((error) => error.includes("retired")));
});

test("Congress.gov Sponsor excerpts do not fail scoped patch-grid or profile-summary wording checks", () => {
  const excerpt = '<blockquote class="bill-excerpt">Sponsor: Rep. Example Member [D-XX]</blockquote>';
  const clean = [
    '<section class="lcd profile-section patch-strip" id="backers">',
    "<h2>Top Reported Backers &amp; Lobbying Ties</h2>",
    '<ul class="patch-grid"><li class="patch-tile"><p class="patch-name">Example PAC</p></li></ul>',
    "</section>",
    '<div class="profile-summaries">',
    '<section class="lcd profile-section" id="bills-summary"><h2>Sponsored bills</h2>',
    '<p class="profile-summary">Congress.gov lists 12 bills and resolutions introduced by this official.</p>',
    "</section></div>",
    excerpt,
  ].join("");
  assert.deepEqual(reviewPatchAndConnections([{ slug: "ada", kind: "profile", file: "p/ada.html", html: clean }]).errors, []);
  assert.deepEqual(reviewProfileIa([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: `<p>Report an error / Request a correction</p>${clean}`,
  }]).errors, []);

  const patchBanned = clean.replace("Example PAC", "This PAC sponsors the campaign");
  assert.ok(reviewPatchAndConnections([{ slug: "ada", kind: "profile", file: "p/ada.html", html: patchBanned }]).errors.some((error) => error.includes("patch grid uses editorial wording")));

  const summaryBanned = clean.replace(
    "Congress.gov lists 12 bills and resolutions introduced by this official.",
    "This official owns the outcome.",
  );
  assert.ok(reviewProfileIa([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: `<p>Report an error / Request a correction</p>${summaryBanned}`,
  }]).errors.some((error) => error.includes("profile summary uses banned wording")));
});

test("comparison pages may say no score and no rank", () => {
  const ok = reviewComparePage("<p>No score, no rank, and no highlighted winner.</p>", "compare.html");
  assert.deepEqual(ok.errors, []);
});

test("portrait hosts must be official .gov sources and one known missing portrait is allowed", () => {
  const badHost = reviewPortraits([{ slug: "ada", html: '<img src="https://example.com/photo.jpg" />', file: "p/ada.html", kind: "profile" }]);
  assert.ok(badHost.errors.some((error) => error.includes("portrait host")));
  const official = reviewPortraits([{ slug: "ada", html: '<img src="https://www.congress.gov/img/member/a000055_200.jpg" />', file: "p/ada.html", kind: "profile" }]);
  assert.deepEqual(official.errors, []);
  const knownGap = reviewPortraits([{ slug: "alan-armstrong", html: '<div class="plate-ph">AA</div><p>Official portrait not available.</p>', file: "p/alan-armstrong.html", kind: "profile" }]);
  assert.equal(knownGap.missing, 1);
  assert.deepEqual(knownGap.errors, []);
  const texasHost = reviewPortraits([{ slug: "tx-sen-15", html: '<img src="https://senate.texas.gov/members/d15/img/example.jpg" />', file: "p/tx-sen-15.html", kind: "profile" }]);
  assert.deepEqual(texasHost.errors, []);
  const stateFallback = reviewPortraits([{ slug: "tx-houston-mayor", html: '<div class="plate-ph">JW</div><p>Official portrait not available.</p>', file: "p/tx-houston-mayor.html", kind: "profile" }]);
  assert.equal(stateFallback.missing, 0);
  assert.deepEqual(stateFallback.errors, []);
});

test("U.S. Delegate and Resident Commissioner pages omit missed-vote figures", () => {
  const people = new Map([
    ["example-delegate", { slug: "example-delegate", kind: "congress", chamber: "house", role: "U.S. Delegate" }],
    ["example-commissioner", { slug: "example-commissioner", kind: "congress", chamber: "house", role: "U.S. Resident Commissioner" }],
    ["example-representative", { slug: "example-representative", kind: "congress", chamber: "house", role: "U.S. Representative" }],
  ]);
  const missed = reviewRoleRecords([
    { slug: "example-delegate", kind: "profile", file: "p/example-delegate.html", html: "<p>This official cannot vote on final House passage.</p><p>Missed votes: 1.0% (1/100)</p>" },
    { slug: "example-commissioner", kind: "profile", file: "p/example-commissioner.html", html: "<p>This official cannot vote on final House passage.</p><p>Missed votes: 2.0% (2/100)</p>" },
  ], people);
  assert.equal(missed.errors.filter((error) => error.includes("missed-floor-vote")).length, 2);
  const omitted = reviewRoleRecords([
    { slug: "example-delegate", kind: "profile", file: "p/example-delegate.html", html: "<p>This official cannot vote on final House passage.</p>" },
    { slug: "example-commissioner", kind: "profile", file: "p/example-commissioner.html", html: "<p>This official cannot vote on final House passage.</p>" },
    { slug: "example-representative", kind: "profile", file: "p/example-representative.html", html: "<p>Missed votes: 1.0% (1/100)</p>" },
  ], people);
  assert.equal(omitted.errors.filter((error) => error.includes("missed-floor-vote") || error.includes("non-voting")).length, 0);
});

test("profile pages fail when grade, score, rank, or verdict wording appears", () => {
  const bad = reviewProfileBanned([{ slug: "ada", kind: "profile", file: "p/ada.html", html: "<p>This member has a score of 12.</p>" }]);
  assert.ok(bad.errors.some((error) => error.includes("banned wording")));
  const ok = reviewProfileBanned([{ slug: "ada", kind: "profile", file: "p/ada.html", html: "<p>These figures are not a score, rank, grade, or verdict.</p>" }]);
  assert.deepEqual(ok.errors, []);
});

test("money-reading disclaimer may say the length is not a score and not a rank", () => {
  const ok = reviewProfileBanned([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: "<p>A bar’s length is that stored number divided by the largest stored number in the same group. The length is not a score and not a rank.</p><p>This is not a score, a rank, or a grade.</p>",
  }]);
  assert.deepEqual(ok.errors, []);
});

test("official military rank biography lines do not fail the profile banned-word scan", () => {
  const ok = reviewProfileBanned([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: '<ul><li data-career-fact="" data-source="https://www.govinfo.gov/content/pkg/CDIR-2026-02-20/text/CDIR-2026-02-20.txt" data-retrieved="2026-12-21T02:19:26+00:00">officer, U.S. Army Reserves 1976-80 (retiring with the rank of Captain) <a class="cite" href="https://www.govinfo.gov/content/pkg/CDIR-2026-02-20/text/CDIR-2026-02-20.txt">Official Congressional Directory</a> <span class="cite">retrieved 2026-12-21</span></li></ul><p>The length is not a score and not a rank.</p>',
  }]);
  assert.deepEqual(ok.errors, []);
  const attained = reviewProfileBanned([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: "<p>U.S. Air Force Reserves (having attained the rank of Colonel)</p>",
  }]);
  assert.deepEqual(attained.errors, []);
});

test("official Congress.gov bill titles SCORE and grade crossing do not fail the profile banned-word scan", () => {
  const score = reviewProfileBanned([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: '<ul><li><span data-career-fact="" data-source="https://www.congress.gov/bill/119th-congress/house-bill/10785" data-retrieved="2026-12-21T02:19:26+00:00">HR 10785: SCORE for Small Business Act of 2026 <a class="cite" href="https://www.congress.gov/bill/119th-congress/house-bill/10785">GovInfo BILLSTATUS / Congress.gov</a> <span class="cite">retrieved 2026-12-21</span></span></li></ul>',
  }]);
  assert.deepEqual(score.errors, []);
  const citedExcerpt = reviewProfileBanned([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: '<span data-fact="" data-claim="c_lda"><a class="cite" href="https://lda.gov/filings/public/filing/x/print/" title="Senate Office of Public Records (LDA.gov) — retrieved 2026-11-17 — “ents Act (SCORE ACT), Entirety H.R.4693”">[source]</a></span><blockquote>ents Act (SCORE ACT), Entirety H.R.4693/S.2469</blockquote>',
  }]);
  assert.deepEqual(citedExcerpt.errors, []);
  const grade = reviewProfileBanned([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: '<span data-career-fact="" data-source="https://www.congress.gov/bill/119th-congress/house-resolution/1605" data-retrieved="2026-12-21T02:19:26+00:00">HRES 1605: Expressing support for reducing highway-rail grade crossing-related incidents, fatalities, and injuries. <a class="cite" href="https://www.congress.gov/bill/119th-congress/house-resolution/1605">Congress.gov</a></span>',
  }]);
  assert.deepEqual(grade.errors, []);
});

test("official record popovers may repeat cited bill titles and filing names", () => {
  const grade = reviewProfileBanned([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: '<dialog class="record-popover newspaper-card"><h3>Example Client</h3><ul><li>119th Congress title: A resolution on pre-K through 12th grade education</li></ul><blockquote>pre-K through 12th grade and higher education systems</blockquote></dialog>',
  }]);
  assert.deepEqual(grade.errors, []);
  const scoreName = reviewProfileBanned([{
    slug: "ada",
    kind: "profile",
    file: "p/ada.html",
    html: '<dialog class="record-popover newspaper-card"><h3>ELIZABETH SCORE</h3><p>A lobbying disclosure filing lists a covered position for ELIZABETH SCORE.</p></dialog>',
  }]);
  assert.deepEqual(scoreName.errors, []);
});

test("Congress.gov Sponsor metadata inside the backers strip does not fail the patch-grid wording check", () => {
  const html = [
    '<section class="lcd profile-section patch-strip" id="backers">',
    "<h2>Top Reported Backers &amp; Lobbying Ties</h2>",
    '<ul class="patch-grid"><li class="patch-tile">',
    '<p class="patch-name">Example Client</p>',
    '<span class="patch-tag">Lobbying</span>',
    '<span data-fact="" data-claim="c_lda" class="patch-amt">1 matched filing',
    '<span class="fact-source"><a class="cite" href="https://lda.gov/filings/public/filing/x/print/" title="Senate Office of Public Records (LDA.gov) — retrieved 2026-11-17 — “Healthy Start Reauthorization Act of 2025. Sponsor: Rep. Example Member [D-XX]”">[source]</a></span>',
    "</span>",
    "<blockquote>Healthy Start Reauthorization Act of 2025. Sponsor: Rep. Example Member [D-XX]</blockquote>",
    "</li></ul></section>",
  ].join("");
  assert.deepEqual(reviewPatchAndConnections([{ slug: "ada", kind: "profile", file: "p/ada.html", html }]).errors, []);
});

test("editorial banned words in Politidex UI copy still fail check:rendered", () => {
  const profileCases = [
    ["score", "<p>This member has a score of 12.</p>"],
    ["rank", "<p>This member has a rank of 3 among peers.</p>"],
    ["grade", "<p>This member received a grade of A.</p>"],
    ["verdict", "<p>The published verdict is final.</p>"],
  ];
  for (const [word, html] of profileCases) {
    const result = reviewProfileBanned([{ slug: "ada", kind: "profile", file: "p/ada.html", html }]);
    assert.ok(result.errors.some((error) => error.includes("banned wording") && error.includes(word)), word);
  }

  const patchCases = [
    ["sponsors", "This PAC sponsors the campaign."],
    ["owns", "This PAC owns the outcome."],
    ["leaderboard", "See the backer leaderboard."],
    ["battle", "This is a battle of filings."],
  ];
  for (const [word, copy] of patchCases) {
    const html = `<section class="patch-strip"><h2>Top Reported Backers & Lobbying Ties</h2><p>${copy}</p></section>`;
    const result = reviewPatchAndConnections([{ slug: "ada", kind: "profile", file: "p/ada.html", html }]);
    assert.ok(result.errors.some((error) => error.includes("patch grid uses editorial wording")), word);
  }

  const xp = reviewComparePage("<p>This comparison awards 40 XP.</p>", "compare.html");
  assert.ok(xp.errors.some((error) => error.includes("score or rank")));
  const compareLeaderboard = reviewComparePage("<p>Open the leaderboard.</p>", "compare.html");
  assert.ok(compareLeaderboard.errors.some((error) => error.includes("score or rank")));
  const compareBattle = reviewComparePage("<p>This is a battle of records.</p>", "compare.html");
  assert.ok(compareBattle.errors.some((error) => error.includes("score or rank")));
});

test("official vote-plain summaries are treated as cited roll-call restatements", () => {
  const html = '<section id="voting-record"><p>These figures are not a score or rank.</p><span class="vote-plain" data-vote-plain="">Final vote on whether to pass H.R. 1, the Scorecard Study Act.</span></section>';
  const editorial = stripCitedPrimarySource(html);
  assert.equal(editorial.includes("Scorecard Study Act"), false);
  assert.deepEqual(reviewProfileBanned([{ slug: "ada", kind: "profile", file: "p/ada.html", html }]).errors, []);
});

test("official bill-purpose fallback text is treated as cited Congress.gov wording", () => {
  const html = '<section id="voting-record"><span class="vote-purpose" data-vote-purpose="">Official bill purpose (CRS summary pending): To require a Scorecard Study. <a href="https://www.congress.gov/bill/119th-congress/house-bill/1">Congress.gov</a></span></section>';
  const editorial = stripCitedPrimarySource(html);
  assert.equal(editorial.includes("Scorecard Study"), false);
});

test("official earmark disclosure notes are treated as cited source text", () => {
  const html = '<section id="voting-record"><span class="vote-earmark-badge" data-earmark-badge="">Earmarks Disclosed</span><span class="vote-earmark-note" data-earmark-note="">Official disclosure tables list 872 projects for the Scorecard Study Act.</span></section>';
  const editorial = stripCitedPrimarySource(html);
  assert.equal(editorial.includes("Scorecard Study Act"), false);
  assert.equal(editorial.includes("Earmarks Disclosed"), false);
});

test("role-record checks require descriptions on clickable org cards when those cards render", () => {
  const people = new Map([["ada", { slug: "ada", kind: "congress", chamber: "house", role: "Representative" }]]);
  const missing = reviewRoleRecords([{ slug: "ada", kind: "profile", file: "p/ada.html", html: '<a href="/org/fec-c00000001">PAC</a>' }], people);
  assert.ok(missing.errors.some((error) => error.includes("filing-grounded description")));
  const present = reviewRoleRecords([{ slug: "ada", kind: "profile", file: "p/ada.html", html: '<a href="/org/fec-c00000001">PAC</a><p data-org-desc="">FEC committee type: PAC - qualified.</p>' }], people);
  assert.equal(present.errors.filter((error) => error.includes("filing-grounded")).length, 0);
});
