import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  OFFICIALS_REPORT_DISCLAIMER,
  OFFICIALS_REPORT_TITLE,
  buildOfficialsReport,
  publicPlaceName,
  reportContainsStreetAddress,
} from "./officials-report.mjs";

const GENERATED_AT = "2026-12-28T07:27:00.000Z";
const STREET = "123 Main St, Houston, TX 77008";

const roster = {
  members: [
    { slug: "tx-senate-a", name: "Senate A", chamber: "senate", state: "TX", district: null, party: "Republican", bioguide: "A000001", portrait: { src: "https://www.congress.gov/img/member/a000001_200.jpg" } },
    { slug: "tx-house-18", name: "House Eighteen", chamber: "house", state: "TX", district: 18, party: "Democratic", bioguide: "B000002" },
    { slug: "tx-house-7", name: "House Seven", chamber: "house", state: "TX", district: 7, party: "Republican", bioguide: "C000003" },
  ],
};

const legislators = {
  legislators: [
    { slug: "tx-sen-15", name: "Molly Cook", chamber: "senate", district: 15, party: "Democratic", office: "Texas Senate", source_url: "https://senate.texas.gov/member.php?d=15" },
    { slug: "tx-sen-13", name: "Senate Thirteen", chamber: "senate", district: 13, party: "Democratic", office: "Texas Senate", source_url: "https://senate.texas.gov/member.php?d=13" },
    { slug: "tx-rep-145", name: "Christina Morales", chamber: "house", district: 145, party: "Democratic", office: "Texas House", source_url: "https://house.texas.gov/members/member-page/?district=145" },
    { slug: "tx-rep-147", name: "House One Forty Seven", chamber: "house", district: 147, party: "Democratic", office: "Texas House", source_url: "https://house.texas.gov/members/member-page/?district=147" },
    { slug: "tx-rep-134", name: "Ann Johnson", chamber: "house", district: 134, party: "Democratic", office: "Texas House", source_url: "https://house.texas.gov/members/member-page/?district=134" },
  ],
  vacant: { sldu: [], sldl: [] },
};

const localOfficials = {
  jurisdictions: {
    "48201": { fips: "48201", slug: "harris", kind: "county", name: "Harris County", lookup_url: "https://www.harriscountytx.gov/Harris-County-Commissioner-Court-Precincts", lookup_label: "Harris County Commissioner Court Precincts", offices: [{ office: "Harris County Clerk Elections", url: "https://www.harrisvotes.com/" }] },
    "4835000": { fips: "4835000", slug: "houston", kind: "place", name: "City of Houston", lookup_url: "https://www.houstontx.gov/council/whoismycm.html", lookup_label: "Who Is My Council Member?", offices: [{ office: "City of Houston City Secretary / Elections", url: "https://www.houstontx.gov/citysec/" }] },
  },
  officials: [
    { slug: "tx-harris-county-judge", name: "Lina Hidalgo", office: "Harris County Judge", jurisdiction: "harris", county_fips: "48201", source_url: "https://www.harriscountytx.gov/Government/Harris-County-Leadership" },
    { slug: "tx-houston-mayor", name: "John Whitmire", office: "Mayor of Houston", jurisdiction: "houston", place_fips: "4835000", source_url: "https://www.houstontx.gov/mayor/" },
  ],
};

const offices = {
  offices: {
    TX: {
      name: "Texas",
      office: "Elections Division, Office of the Secretary of State",
      election_url: "https://www.sos.texas.gov/elections",
      address_lookup_url: "https://www.sos.texas.gov/elections",
      vote_gov_url: "https://vote.gov/",
    },
  },
  local_offices: localOfficials.jurisdictions,
};

const candidates = [
  { slug: "fec-h18", name: "House Filing Eighteen", office: "House", state: "TX", district: 18, election_year: 2028, party: "DEM", fec_id: "H8TX18001", source_url: "https://www.fec.gov/data/candidate/H8TX18001/" },
  { slug: "fec-h7", name: "House Filing Seven", office: "House", state: "TX", district: 7, election_year: 2028, party: "REP", fec_id: "H8TX07001", source_url: "https://www.fec.gov/data/candidate/H8TX07001/" },
  { slug: "fec-s", name: "Senate Filing", office: "Senate", state: "TX", district: null, election_year: 2026, party: "REP", fec_id: "S6TX00001", source_url: "https://www.fec.gov/data/candidate/S6TX00001/" },
];

function zipInput(extra = {}) {
  return {
    mode: "zip",
    zip: "77008",
    generatedAt: GENERATED_AT,
    split: true,
    sldSplit: true,
    districts: [
      { state: "TX", district: 18, share: 0.51 },
      { state: "TX", district: 7, share: 0.49 },
    ],
    sldu: [{ state: "TX", district: 15, label: "TX-SD-15", share: 1 }],
    sldl: [
      { state: "TX", district: 145, label: "TX-HD-145", share: 0.65 },
      { state: "TX", district: 134, label: "TX-HD-134", share: 0.35 },
    ],
    counties: [{ fips: "48201", name: "Harris County", land_share: 1 }],
    places: [{ fips: "4835000", name: "Houston city", land_share: 1 }],
    roster,
    legislators,
    localOfficials,
    offices,
    candidates,
    ...extra,
  };
}

function addressInput(extra = {}) {
  return {
    mode: "address",
    zip: "77008",
    generatedAt: GENERATED_AT,
    stateCode: "TX",
    placeName: "Houston city",
    countyName: "Harris County",
    split: false,
    districts: [{ state: "TX", district: 18, label: "TX-18" }],
    sldu: [{ state: "TX", district: 13, label: "TX-SD-13" }],
    sldl: [{ state: "TX", district: 147, label: "TX-HD-147" }],
    counties: [{ fips: "48201", name: "Harris County" }],
    places: [{ fips: "4835000", name: "Houston city" }],
    roster,
    legislators,
    localOfficials,
    offices,
    candidates,
    address: STREET,
    query: STREET,
    street: STREET,
    ...extra,
  };
}

function allEntries(report) {
  return [
    ...(report.sections.federal || []),
    ...(report.sections.state || []),
    ...(report.sections.local || []),
    ...(report.sections.electionOffices || []),
    ...(report.sections.candidates || []),
  ];
}

test("ZIP-mode report groups Federal, State, Local, election offices, and federal candidates", () => {
  const report = buildOfficialsReport(zipInput());
  assert.equal(report.title, OFFICIALS_REPORT_TITLE);
  assert.equal(report.scope.mode, "zip");
  assert.equal(report.scope.zip, "77008");
  assert.match(report.scope.geographyLabel, /ZIP 77008/);
  assert.deepEqual(report.scope.districts.slice(0, 2), ["TX-18", "TX-7"]);
  assert.equal(report.generatedAt, GENERATED_AT);
  assert.equal(report.generatedAtDisplay, "December 28, 2026");
  assert.deepEqual(report.sections.federal.map((row) => row.slug), ["tx-senate-a", "tx-house-18", "tx-house-7"]);
  assert.deepEqual(report.sections.state.map((row) => row.slug), ["tx-sen-15", "tx-rep-145", "tx-rep-134"]);
  assert.deepEqual(report.sections.local.map((row) => row.slug), ["tx-harris-county-judge", "tx-houston-mayor"]);
  assert.ok(report.sections.electionOffices.length >= 3);
  assert.ok(report.sections.electionOffices.some((row) => row.sourceUrl === "https://vote.gov/"));
  assert.ok(report.sections.electionOffices.some((row) => row.sourceUrl === "https://www.sos.texas.gov/elections"));
  assert.ok(report.sections.candidates.some((row) => row.slug === "fec-h18"));
  assert.ok(report.sections.candidates.some((row) => row.slug === "fec-s"));
  assert.match(report.candidateSectionTitle, /Federal Candidates/);
  assert.match(report.disclaimer, /non-government/);
  assert.match(report.disclaimer, /Congress\.gov/);
  assert.match(report.disclaimer, /U\.S\. Census Bureau/);
  assert.match(report.disclaimer, /FEC/);
  assert.match(report.disclaimer, /corrections@politidex\.icu/);
  assert.equal(report.disclaimer, OFFICIALS_REPORT_DISCLAIMER);
});

test("address-narrowed report uses public geography and omits overlapping ZIP districts", () => {
  const report = buildOfficialsReport(addressInput());
  assert.equal(report.scope.mode, "address");
  assert.equal(report.scope.geographyLabel, "Houston, TX · TX-18 · TX Senate 13 · TX House 147");
  assert.deepEqual(report.sections.federal.map((row) => row.slug), ["tx-senate-a", "tx-house-18"]);
  assert.equal(report.sections.federal.some((row) => row.slug === "tx-house-7"), false);
  assert.deepEqual(report.sections.state.map((row) => row.slug), ["tx-sen-13", "tx-rep-147"]);
  assert.deepEqual(report.sections.local.map((row) => row.name), ["Lina Hidalgo", "John Whitmire"]);
  assert.equal(report.sections.candidates.some((row) => row.slug === "fec-h7"), false);
  assert.equal(publicPlaceName("Houston city"), "Houston");
});

test("report entries keep verified portraits, profile paths, and official source links", () => {
  const report = buildOfficialsReport(zipInput());
  const senator = report.sections.federal[0];
  assert.equal(senator.portrait, "https://www.congress.gov/img/member/a000001_200.jpg");
  assert.equal(senator.profilePath, "/p/tx-senate-a");
  assert.equal(senator.party, "Republican");
  assert.match(senator.sourceUrl, /^https:\/\/(bioguide\.)?congress\.gov\//);
  const house = report.sections.federal.find((row) => row.slug === "tx-house-18");
  assert.equal(house.portrait, null);
  assert.equal(house.initials, "HE");
  const state = report.sections.state[0];
  assert.equal(state.sourceUrl, "https://senate.texas.gov/member.php?d=15");
  const local = report.sections.local[0];
  assert.equal(local.sourceUrl, "https://www.harriscountytx.gov/Government/Harris-County-Leadership");
  const candidate = report.sections.candidates.find((row) => row.slug === "fec-h18");
  assert.equal(candidate.sourceUrl, "https://www.fec.gov/data/candidate/H8TX18001/");
  for (const entry of allEntries(report)) {
    assert.ok(entry.sourceUrl.startsWith("https://"), entry.name);
    assert.equal(entry.summaryLines.some((line) => /\b(score|rank|grade|verdict)\b/i.test(line)), false);
  }
});

test("address-mode report never includes a raw street address", () => {
  const report = buildOfficialsReport(addressInput());
  const payload = JSON.stringify(report);
  assert.equal(payload.includes(STREET), false);
  assert.equal(payload.includes("123 Main"), false);
  assert.equal(payload.includes("Main St"), false);
  assert.equal(reportContainsStreetAddress(report, STREET), false);
  assert.equal(Object.hasOwn(report, "address"), false);
  assert.equal(Object.hasOwn(report.scope, "address"), false);
  assert.equal(report.scope.geographyLabel.includes("Main"), false);
});

test("officials-report module stays framework-free with no DOM or filesystem imports", () => {
  const source = readFileSync(new URL("./officials-report.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /from ["']react/);
  assert.doesNotMatch(source, /from ["']react-dom/);
  assert.doesNotMatch(source, /node:fs/);
  assert.doesNotMatch(source, /from ["']fs["']/);
  assert.doesNotMatch(source, /\bwindow\b/);
  assert.doesNotMatch(source, /\bdocument\b/);
  assert.doesNotMatch(source, /\blocalStorage\b/);
  assert.doesNotMatch(source, /\bsessionStorage\b/);
});
