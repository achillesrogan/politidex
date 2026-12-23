import assert from "node:assert/strict";
import test from "node:test";
import { DEEP_FIELDS, TEASER_FIELDS, assignNumbers, cleanAttribution, committeeColor, committeeFilterOptions, compareMembers, entryDeep, entryFor, formatStatDisplay, memberStats, officialImageUrl, officeLine, portraitFor, portraitFromDepiction, regionLine, segmentsFilled, statMaxima, teaserFor, withCatalog } from "./handheld.mjs";

test("catalog numbers follow state, then chamber, then last name", () => {
  const members = [
    { slug: "b", name: "Ada Zee", kind: "congress", chamber: "house", stateName: "Wisconsin" },
    { slug: "a", name: "Bea Zee", kind: "congress", chamber: "senate", stateName: "Wisconsin" },
    { slug: "c", name: "Cy Adams", kind: "congress", chamber: "senate", stateName: "Alabama" },
  ];
  const numbers = assignNumbers(members);
  assert.equal(numbers.get("c").numberLabel, "001");
  assert.equal(numbers.get("a").numberLabel, "002");
  assert.equal(numbers.get("b").numberLabel, "003");
  assert.ok(compareMembers(members[2], members[1]) < 0);
});

test("executive numbers use a separate E- series in office order", () => {
  const members = [
    { slug: "sec", name: "Pat Secretary", kind: "executive", chamber: "executive", role: "Secretary of the Treasury" },
    { slug: "prez", name: "Alex President", kind: "executive", chamber: "executive", role: "President of the United States" },
    { slug: "agency", name: "Riley Agency", kind: "executive", chamber: "executive", role: "Administrator of the Environmental Protection Agency" },
    { slug: "vp", name: "Jamie Vice", kind: "executive", chamber: "executive", role: "Vice President of the United States" },
    { slug: "house", name: "Cy Adams", kind: "congress", chamber: "house", stateName: "Alabama" },
  ];
  const numbers = assignNumbers(members);
  assert.equal(numbers.get("house").numberLabel, "001");
  assert.equal(numbers.get("prez").numberLabel, "E-01");
  assert.equal(numbers.get("vp").numberLabel, "E-02");
  assert.equal(numbers.get("sec").numberLabel, "E-03");
  assert.equal(numbers.get("agency").numberLabel, "E-04");
  assert.equal(new Set([...numbers.values()].map((row) => row.numberLabel)).size, 5);
});

test("senator region lines keep class when present and omit a missing-class placeholder", () => {
  assert.equal(regionLine({ chamber: "senate", stateName: "Vermont" }), "Vermont");
  assert.equal(regionLine({ chamber: "senate", stateName: "Vermont", senateClass: 1 }), "Vermont · Class 1");
  assert.equal(regionLine({ chamber: "senate", stateName: "Vermont", senate_class: 3 }), "Vermont · Class 3");
  assert.equal(regionLine({ chamber: "house", stateName: "Alabama", district: 4 }), "Alabama-4");
});

test("committee colors follow the committee, not the party label", () => {
  const left = committeeColor("Appropriations");
  const right = committeeColor("Appropriations");
  assert.deepEqual(left, right);
  assert.notDeepEqual(committeeColor("Appropriations"), committeeColor("Judiciary"));
  assert.equal(committeeColor("Committee on Appropriations").bg, committeeColor("Appropriations").bg);
  const swapped = ["Democratic", "Republican"].map(() => committeeColor("Appropriations"));
  assert.deepEqual(swapped[0], swapped[1]);
});

test("maxima ignore missing figures and bars stay relative", () => {
  const max = statMaxima([
    { terms: 2, bills: null, committees: 1, receipts: 10, pac: null, cosponsored: null },
    { terms: 5, bills: 9, committees: null, receipts: null, pac: 4, cosponsored: null },
  ]);
  assert.equal(max.terms, 5);
  assert.equal(max.bills, 9);
  assert.equal(max.committees, 1);
  assert.equal(max.receipts, 10);
  assert.equal(max.pac, 4);
  assert.equal(max.cosponsored, 0);
  assert.equal(segmentsFilled(null, max.terms), 0);
  assert.equal(segmentsFilled(5, max.terms), 12);
  assert.equal(segmentsFilled(1, 12), 1);
});

test("office lines name the chamber and keep executives", () => {
  assert.equal(officeLine({ kind: "congress", chamber: "senate", role: "Senator" }), "Senate · Senator");
  assert.equal(officeLine({ kind: "congress", chamber: "house", role: "Representative" }), "House · Representative");
  assert.equal(officeLine({ kind: "executive", chamber: "executive", role: "Secretary of the Treasury" }), "Executive · Secretary of the Treasury");
});

test("official portraits stay on congress.gov and drop other images", () => {
  const official = portraitFromDepiction({
    imageUrl: "https://www.congress.gov/img/member/a000055_200.jpg",
    attribution: "<a href=\"https://www.congress.gov\">Image courtesy of the Member</a>",
  }, "2026-11-17T19:44:34+00:00");
  assert.equal(official.src, "https://www.congress.gov/img/member/a000055_200.jpg");
  assert.equal(official.attribution, "Image courtesy of the Member");
  assert.equal(official.retrieved, "2026-11-17T19:44:34+00:00");
  assert.equal(portraitFromDepiction({ imageUrl: "https://example.com/photo.jpg", attribution: "unofficial" }, "2026-11-17T00:00:00Z"), null);
  assert.equal(portraitFromDepiction({ imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/x.jpg", attribution: "wiki" }, null), null);
  assert.equal(portraitFromDepiction(null, null), null);
  assert.equal(formatStatDisplay(1, "terms"), "1 term");
  assert.equal(formatStatDisplay(15, "terms"), "15 terms");
  assert.equal(cleanAttribution("Collection of the U.S. House of Representatives About this object"), "Collection of the U.S. House of Representatives");
  assert.equal(officialImageUrl("https://www.whitehouse.gov/wp-content/uploads/2025/06/President-Donald-J.-Trump.png"), true);
  assert.equal(officialImageUrl("https://www.wikipedia.org/photo.jpg"), false);
});

test("portraitFor reads the committed congress.gov map and ignores unofficial urls", () => {
  const panetta = portraitFor("P000613", null);
  assert.ok(panetta);
  assert.equal(officialImageUrl(panetta.src), true);
  assert.equal(panetta.src, "https://www.congress.gov/img/member/116_rp_ca_20_panetta_jimmy_200.jpg");
  assert.equal(panetta.attribution, "Congressional Pictorial Directory");
  const override = portraitFor("P000613", { portrait: { imageUrl: "https://www.congress.gov/img/member/override_200.jpg", attribution: "Override", retrieved_at: "2026-11-29T00:00:00Z" } });
  assert.equal(override.src, "https://www.congress.gov/img/member/override_200.jpg");
  assert.equal(portraitFor("P000613", { portrait: { imageUrl: "https://example.com/photo.jpg" } }).src, panetta.src);
  assert.equal(portraitFor("MISSING000", null), null);
  assert.equal(portraitFor(null, null), null);
  assert.equal(portraitFor("A000383", null, "alan-armstrong"), null);
  const trump = portraitFor(null, null, "donald-j-trump");
  assert.ok(trump);
  assert.equal(officialImageUrl(trump.src), true);
  assert.equal(trump.src, "https://www.whitehouse.gov/wp-content/uploads/2025/06/President-Donald-J.-Trump.png");
  assert.equal(trump.attribution, "Official portrait, The White House");
  assert.equal(trump.sourceUrl, "https://www.whitehouse.gov/administration/");
});

function verifiedClaim(id) {
  return { status: "verified", source_url: "https://www.congress.gov/member/A000001", retrieved_at: "2026-11-17T00:00:00Z", excerpt: id };
}

function catalogFor(party, slug, extra = {}) {
  const claims = {
    c_office: verifiedClaim("c_office"),
    c_party: verifiedClaim("c_party"),
    c_state: verifiedClaim("c_state"),
    c_district: verifiedClaim("c_district"),
    c_receipts: extra.receiptsVerified === false
      ? { status: "unverified", source_url: "https://www.fec.gov/data/candidate/H0", retrieved_at: "2026-11-17T00:00:00Z", excerpt: "receipts" }
      : { status: "verified", source_url: "https://www.fec.gov/data/candidate/H0", retrieved_at: "2026-11-17T00:00:00Z", excerpt: "receipts = 100" },
    c_committee: verifiedClaim("c_committee"),
    c_bill: verifiedClaim("c_bill"),
    c_pac: verifiedClaim("c_pac"),
  };
  const executive = extra.executive === true;
  const row = {
    person: {
      slug,
      name: slug,
      kind: executive ? "executive" : "congress",
      chamber: executive ? "executive" : "house",
      party,
      state: executive ? null : "WI",
      stateName: executive ? null : "Wisconsin",
      district: executive ? null : 1,
      bioguide: executive ? null : "A000001",
      role: executive ? "Secretary of the Treasury" : "Representative",
    },
    profile: {
      facts: [
        { label: "Office", value: executive ? "Secretary of the Treasury" : "U.S. Representative", claim: "c_office" },
        { label: "Party", value: party, claim: "c_party" },
        ...(executive ? [] : [
          { label: "State", value: "Wisconsin", claim: "c_state" },
          { label: "District", value: "1", claim: "c_district" },
        ]),
      ],
      money: [{ label: "Total receipts", value: 100, claim: "c_receipts" }],
      committees: executive ? [] : [{ name: "Agriculture", role: "Member", claim: "c_committee" }],
      bills: [{ claim: "c_bill", label: "H.R. 1", title: "A bill", date: "2026-01-01", url: "https://www.congress.gov/bill/119th-congress/house-bill/1" }],
      pacs: [{ claim: "c_pac", name: "Example PAC", largest: 10, count: 1, url: "https://www.fec.gov/data/committee/C00000001/" }],
    },
    career: executive ? null : {
      terms: [{ text: "U.S. House, Wisconsin, 2025-2027", href: "https://www.congress.gov/member/A000001", retrieved_at: "2026-11-17T00:00:00Z", source_name: "Congress.gov" }],
      sponsoredBillCount: 3,
    },
    stats: {
      terms: executive ? null : 1,
      bills: executive ? null : 3,
      committees: executive ? null : 1,
      receipts: extra.receiptsVerified === false ? null : 100,
      pac: 10,
      cosponsored: null,
      committeeRows: executive ? [] : [{ name: "Agriculture", role: "Member", claim: "c_committee" }],
      receiptsClaim: extra.receiptsVerified === false ? null : "c_receipts",
      pacClaim: "c_pac",
    },
    number: 1,
    numberLabel: "001",
  };
  return { members: [row], maxima: { terms: 12, bills: 40, committees: 4, receipts: 5000, pac: 80, cosponsored: 0 }, total: 1, claims };
}

function cited(value) {
  if (value == null || value.applicable === false) return true;
  if (Array.isArray(value)) return value.every((item) => item && item.claim);
  if (value.claim) return true;
  return Boolean(value.source && value.retrieved);
}

test("committee options drop empty names and default to All committees", () => {
  const claims = {
    c: { status: "verified", source_url: "https://www.senate.gov/committees/", retrieved_at: "2026-11-17T00:00:00Z", excerpt: "member" },
  };
  const stats = memberStats({}, {
    committees: [
      { name: null, role: "Member", claim: "c" },
      { name: "", role: "Member", claim: "c" },
      { name: "   ", role: "Member", claim: "c" },
      { name: "Rules", role: "Member", claim: "c" },
    ],
  }, null, claims);
  assert.deepEqual(stats.committeeRows.map((row) => row.name), ["Rules"]);
  assert.equal(stats.committees, 1);
  const options = committeeFilterOptions([
    { committees: [{ name: null, role: "Member" }, { name: "", role: "Member" }, { name: "Rules", role: "Member" }] },
    { committees: [{ name: "Agriculture", role: "Chair" }] },
  ]);
  assert.equal(options[0].value, "all");
  assert.equal(options[0].label, "All committees");
  assert.equal(options.every((option) => option.label && option.value), true);
  assert.deepEqual(options.map((option) => option.label), ["All committees", "Agriculture", "Rules"]);
  const catalog = catalogFor("Democratic", "ada");
  catalog.members[0].stats.committeeRows.push({ name: null, role: "Member", claim: "c_committee" });
  catalog.members[0].stats.committeeRows.push({ name: "", role: "Member", claim: "c_committee" });
  const teaser = withCatalog(catalog, () => teaserFor("ada"));
  const page = withCatalog(catalog, () => entryFor("ada"));
  assert.deepEqual(teaser.values.committees.map((item) => item.name), ["Agriculture"]);
  assert.deepEqual(page.committees.map((item) => item.name), ["Agriculture"]);
});

test("teasers omit deep fields, cite every value, and use one field set", () => {
  const democratic = catalogFor("Democratic", "ada");
  const republican = catalogFor("Republican", "bea");
  const left = withCatalog(democratic, () => teaserFor("ada"));
  const right = withCatalog(republican, () => teaserFor("bea"));
  assert.deepEqual(left.fields, TEASER_FIELDS);
  assert.deepEqual(Object.keys(left.values), TEASER_FIELDS);
  assert.deepEqual(Object.keys(left.values), Object.keys(right.values));
  for (const field of TEASER_FIELDS) {
    assert.equal(cited(left.values[field]), true, field);
    assert.equal(cited(right.values[field]), true, field);
  }
  for (const field of DEEP_FIELDS) {
    assert.equal(Object.hasOwn(left, field), false, field);
    assert.equal(Object.hasOwn(left.values, field), false, field);
  }
  assert.equal(left.values.receipts.claim, "c_receipts");
  assert.equal(left.values.terms.display, "1 term");
  assert.equal(left.values.terms.source.startsWith("https://www.congress.gov/"), true);
  const page = withCatalog(democratic, () => entryFor("ada"));
  assert.ok(page.givers.length);
  assert.ok(page.bills.length);
  assert.ok(page.stats[0].max > 0);
  const hidden = withCatalog(catalogFor("Democratic", "ada", { receiptsVerified: false }), () => teaserFor("ada"));
  assert.equal(hidden.values.receipts, null);
  const executive = withCatalog(catalogFor("Democratic", "sec", { executive: true }), () => teaserFor("sec"));
  assert.equal(executive.values.terms.applicable, false);
  assert.equal(executive.values.terms.display, null);
  const executiveDeep = withCatalog(catalogFor("Democratic", "sec", { executive: true }), () => entryDeep("sec"));
  assert.equal(executiveDeep.kind, "executive");
  assert.deepEqual(executiveDeep.stats.map((row) => row.label), ["Office", "Branch"]);
  assert.equal(executiveDeep.stats.some((row) => row.label === "Terms in Congress"), false);
  assert.equal(JSON.stringify(executiveDeep).includes("Cosponsored"), false);
  const congressDeep = withCatalog(catalogFor("Democratic", "ada"), () => entryDeep("ada"));
  assert.equal(congressDeep.stats.some((row) => row.label === "Cosponsored bills and resolutions"), false);
});
