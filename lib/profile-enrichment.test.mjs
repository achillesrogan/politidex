import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  assertValidEnrichmentRecord,
  citedHttpsUrl,
  containsPii,
  groupMilestones,
  displayIsoDate,
  isIsoDate,
  normalizeCommittee,
  normalizeMilestone,
  normalizeOfficialLink,
  normalizeOnTheRecord,
  normalizePathAndBackground,
  officialLinkUrl,
  officialPortraitUrl,
  formatDistrictOrPlace,
  profilePageModel,
  validateEnrichmentRecord,
} from "./profile-enrichment.mjs";
import { officialImageUrl, verifiedPortraitSrc } from "./official-image.mjs";
import { availableProfileSlugs, unmatchedOverlaySlugs } from "./profile-enrichment-files.mjs";

const cited = {
  source_url: "https://house.texas.gov/members/3985",
  source_publisher: "Texas House of Representatives",
  source_date: "2026-01-15",
};

test("the shared enrichment module stays framework-free", () => {
  const source = readFileSync(new URL("./profile-enrichment.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /from ["']react["']|from ["']next\/|document\.|window\./);
  assert.doesNotMatch(source, /<[a-z]+[\s>]/i);
});

test("ISO dates accept year, year-month, and calendar dates", () => {
  assert.equal(isIsoDate("2026"), true);
  assert.equal(isIsoDate("2026-01"), true);
  assert.equal(isIsoDate("2026-01-15"), true);
  assert.equal(isIsoDate("2026-13"), false);
  assert.equal(isIsoDate("01/15/2026"), false);
  assert.equal(isIsoDate("2026-02-31"), false);
  assert.equal(displayIsoDate("2026-01"), "2026-01");
  assert.equal(displayIsoDate("2026"), "2026");
});

test("citation URLs reject http, javascript, data, credentials, and shorteners", () => {
  assert.equal(citedHttpsUrl("https://house.texas.gov/members/"), "https://house.texas.gov/members/");
  assert.equal(citedHttpsUrl("http://house.texas.gov/members/"), null);
  assert.equal(citedHttpsUrl("javascript:alert(1)"), null);
  assert.equal(citedHttpsUrl("data:text/html,hi"), null);
  assert.equal(citedHttpsUrl("https://bit.ly/abcd"), null);
  assert.equal(citedHttpsUrl("https://t.co/abcd"), null);
  assert.equal(citedHttpsUrl("https://tinyurl.com/abcd"), null);
  assert.equal(citedHttpsUrl("https://goo.gl/abcd"), null);
  assert.equal(citedHttpsUrl("https://ow.ly/abcd"), null);
  assert.equal(citedHttpsUrl("https://buff.ly/abcd"), null);
  assert.equal(citedHttpsUrl("https://rb.gy/abcd"), null);
  assert.equal(citedHttpsUrl("https://is.gd/abcd"), null);
  assert.equal(citedHttpsUrl("https://user:pass@house.texas.gov/members/"), null);
});

test("PII patterns reject personal email, phone numbers, and street addresses", () => {
  assert.equal(containsPii("Reach the office at clerk@houstontx.gov"), false);
  assert.equal(containsPii("personal.person@example.invalid"), true);
  assert.equal(containsPii("Call 512-555-0100"), true);
  assert.equal(containsPii("Home at 100 Hidden Street"), true);
  assert.equal(normalizeMilestone({
    category: "career",
    text: "Taught at 100 Hidden Street",
    ...cited,
  }), null);
});

test("milestones, quotes, and committees keep only fully cited rows", () => {
  const milestone = normalizeMilestone({
    category: "education",
    text: "Listed degree from a public university",
    period: "1998",
    ...cited,
  });
  assert.equal(milestone.category, "education");
  assert.equal(milestone.source_publisher, "Texas House of Representatives");
  assert.equal(normalizeMilestone({ category: "education", text: "Uncited degree" }), null);
  assert.equal(normalizeOnTheRecord({
    quote: "The official record is public.",
    attribution: "Member remarks, official journal",
    ...cited,
  }).quote, "The official record is public.");
  assert.equal(normalizeOnTheRecord({ quote: "Missing attribution", ...cited }), null);
  assert.equal(normalizeCommittee({ name: "Public Education", role: "Member", ...cited }).name, "Public Education");
  assert.equal(normalizeCommittee({ name: "Public Education", role: "Member", ...cited }).source_date, "2026-01-15");
  assert.equal(normalizeCommittee({ name: "Public Education", role: "Member", ...cited, source_date: undefined }), null);
  assert.equal(normalizeCommittee({ name: "Public Education", source_url: "http://house.texas.gov/" }), null);
  const undated = validateEnrichmentRecord({
    enrichment: { committees: [{ name: "Public Education", source_url: cited.source_url, source_publisher: cited.source_publisher }] },
  }, { slug: "tx-rep-134" });
  assert.ok(undated.some((error) => error.includes("ISO source_date")));
});

test("read-time normalization drops invalid rows and keeps backward-compatible empty profiles", () => {
  const empty = profilePageModel({
    name: "Ann Johnson",
    profile: { person: { name: "Ann Johnson", kind: "state-legislator", chamber: "lower", district: 134 } },
    legislator: {
      name: "Ann Johnson",
      chamber: "lower",
      district: 134,
      source_url: "https://house.texas.gov/members/3985",
      roll_call_url: "https://journals.house.texas.gov/",
    },
  });
  assert.equal(empty.level, "state");
  assert.equal(empty.has_path_and_background, false);
  assert.equal(empty.enrichment.office_context.body, "Texas House of Representatives");
  assert.equal(empty.enrichment.portrait.initials, "AJ");
  assert.equal(empty.enrichment.portrait.src, null);
  assert.ok(empty.enrichment.official_links.some((link) => link.kind === "legislative_record"));
  assert.equal(empty.enrichment.coverage.find((row) => row.id === "campaign_finance").status, "not_published");
  assert.match(empty.enrichment.coverage.find((row) => row.id === "voting_record").note, /not a score|roll-call|published/i);

  const filtered = normalizePathAndBackground({
    milestones: [
      { category: "career", text: "Valid cited career row", ...cited },
      { category: "career", text: "Short link", source_url: "https://bit.ly/abcd", source_publisher: "Example", source_date: "2026-01-15" },
    ],
    on_the_record: [
      { quote: "Cited remark.", attribution: "Official transcript", ...cited },
      { quote: "Uncited remark.", attribution: "Unknown" },
    ],
  });
  assert.equal(filtered.milestones.length, 1);
  assert.equal(filtered.on_the_record.length, 1);
});

test("strict validation fails fast on bad citations", () => {
  const errors = validateEnrichmentRecord({
    path_and_background: {
      milestones: [{ category: "career", text: "Guessed job", source_url: "http://example.invalid", source_publisher: "", source_date: "yesterday" }],
    },
  }, { slug: "tx-sen-15" });
  assert.ok(errors.length >= 2);
  assert.throws(() => assertValidEnrichmentRecord({
    enrichment: { official_links: [{ kind: "contact", label: "Email", url: "https://tinyurl.com/abcd" }] },
  }));
  assert.equal(validateEnrichmentRecord({}).length, 0);
  assert.equal(validateEnrichmentRecord(null).length, 0);
});

test("Path and Background groups cited milestones by category", () => {
  const model = profilePageModel({
    name: "Example Official",
    profile: {
      person: { name: "Example Official", kind: "local-official" },
      path_and_background: {
        milestones: [
          { category: "community", text: "Served on a published civic board", ...cited, source_url: "https://www.houstontx.gov/mayor/" },
          { category: "education", text: "Listed public university degree", ...cited, source_url: "https://www.houstontx.gov/mayor/" },
        ],
        on_the_record: [{
          quote: "The agenda is posted with the official notice.",
          attribution: "City secretary notice",
          source_url: "https://www.houstontx.gov/citysec/",
          source_publisher: "City of Houston",
          source_date: "2026-02",
        }],
      },
    },
    official: { name: "Example Official", office: "Mayor of Houston", jurisdiction_name: "City of Houston", source_url: "https://www.houstontx.gov/mayor/" },
  });
  assert.equal(model.level, "local");
  assert.equal(model.has_path_and_background, true);
  assert.deepEqual(groupMilestones(model.path_and_background.milestones).map((group) => group.category), ["education", "community"]);
  assert.equal(model.path_and_background.on_the_record[0].source_publisher, "City of Houston");
  assert.equal(model.enrichment.coverage.find((row) => row.id === "path_and_background").status, "available");
});

test("federal, state, and local profile components render Path and Background citations", () => {
  const funnel = readFileSync(new URL("../components/ProfileFunnel.tsx", import.meta.url), "utf8");
  const path = readFileSync(new URL("../components/ProfilePathBackground.tsx", import.meta.url), "utf8");
  const enrichment = readFileSync(new URL("../components/ProfileEnrichment.tsx", import.meta.url), "utf8");
  assert.match(funnel, /ProfilePathBackground/);
  assert.match(path, /source_publisher/);
  assert.match(path, /source_date/);
  assert.match(path, /href=\{href\}/);
  assert.match(enrichment, /loading|PortraitImage/);
  const federal = profilePageModel({
    name: "Example Member",
    profile: { person: { name: "Example Member", kind: "congress", role: "U.S. Representative", stateName: "Texas" } },
  });
  assert.equal(federal.level, "federal");
  assert.equal(federal.has_path_and_background, false);
  assert.equal(federal.enrichment.portrait.initials, "EM");
});

test("official portraits accept Texas and municipal hosts and reject unverified images", () => {
  assert.equal(officialImageUrl("https://house.texas.gov/images/members/3985.jpg"), true);
  assert.equal(officialPortraitUrl("https://www.houstontx.gov/mayor/photo.jpg"), "https://www.houstontx.gov/mayor/photo.jpg");
  assert.equal(verifiedPortraitSrc({ url: "https://senate.texas.gov/members/d15/img/Cook.jpg" }), "https://senate.texas.gov/members/d15/img/Cook.jpg");
  assert.equal(officialPortraitUrl("https://upload.wikimedia.org/wikipedia/commons/a.jpg"), null);
  const model = profilePageModel({
    name: "Molly Cook",
    profile: {
      person: { name: "Molly Cook", kind: "state-legislator" },
      enrichment: { portrait: { url: "https://senate.texas.gov/members/d15/img/Cook.jpg", alt: "Molly Cook" } },
    },
  });
  assert.equal(model.enrichment.portrait.src, "https://senate.texas.gov/members/d15/img/Cook.jpg");
  assert.equal(model.enrichment.portrait.initials, "MC");
});

test("local office context omits a duplicated district and never renders a bare value", () => {
  const harris = profilePageModel({
    name: "Example Commissioner",
    profile: { person: { name: "Example Commissioner", kind: "local-official", role: "Harris County Commissioner, Precinct 1" } },
    official: {
      name: "Example Commissioner",
      office: "Harris County Commissioner, Precinct 1",
      jurisdiction_name: "Harris County",
      precinct: 1,
    },
  });
  assert.equal(harris.enrichment.office_context.body, "Harris County Commissioner, Precinct 1");
  assert.equal(harris.enrichment.office_context.district_or_place, undefined);
  const houston = profilePageModel({
    name: "Example Member",
    profile: { person: { name: "Example Member", kind: "local-official" } },
    official: {
      name: "Example Member",
      office: "Houston City Council, District A",
      jurisdiction_name: "City of Houston",
      district: "A",
    },
  });
  assert.equal(houston.enrichment.office_context.district_or_place, undefined);
  const unlabeled = profilePageModel({
    name: "Example Commissioner",
    profile: { person: { name: "Example Commissioner", kind: "local-official" } },
    official: {
      name: "Example Commissioner",
      office: "County Commissioner",
      jurisdiction_name: "Harris County",
      precinct: 1,
    },
  });
  assert.equal(unlabeled.enrichment.office_context.district_or_place, "Precinct 1");
  assert.equal(formatDistrictOrPlace("A", "City Council", "District"), "District A");
  assert.equal(formatDistrictOrPlace("1", "Harris County Commissioner, Precinct 1", "Precinct"), "");
});

test("validators reject HTML and PII in office context and coverage notes", () => {
  const htmlErrors = validateEnrichmentRecord({
    enrichment: { office_context: { level: "local", body: "<b>Mayor</b>", jurisdiction: "City of Houston" } },
  }, { slug: "tx-houston-mayor" });
  assert.ok(htmlErrors.some((error) => error.includes("HTML")));
  const piiErrors = validateEnrichmentRecord({
    enrichment: {
      office_context: { level: "local", body: "Mayor", jurisdiction: "Call 512-555-0100" },
      coverage: [{ id: "committees", status: "not_published", note: "Email hidden.person@example.invalid" }],
    },
  }, { slug: "tx-houston-mayor" });
  assert.ok(piiErrors.some((error) => error.includes("personal contact")));
  const filtered = profilePageModel({
    name: "Example Official",
    profile: {
      person: { name: "Example Official", kind: "local-official" },
      enrichment: {
        office_context: { level: "local", body: "<i>Mayor</i>", jurisdiction: "City of Houston" },
        coverage: { committees: { status: "available", note: "Reach 100 Hidden Street" } },
      },
    },
  });
  assert.notEqual(filtered.enrichment.office_context.body, "<i>Mayor</i>");
  assert.doesNotMatch(filtered.enrichment.coverage.find((row) => row.id === "committees").note, /Hidden Street/);
});

test("official links keep municipal hosts and reject social networks", () => {
  assert.equal(officialLinkUrl("https://www.houstontx.gov/mayor/"), "https://www.houstontx.gov/mayor/");
  assert.equal(officialLinkUrl("https://www.mctx.org/"), "https://www.mctx.org/");
  assert.equal(officialLinkUrl("https://www.mctxsheriff.org/"), "https://www.mctxsheriff.org/");
  assert.equal(officialLinkUrl("https://www.mctotx.org/about_us/index.php"), "https://www.mctotx.org/about_us/index.php");
  assert.equal(officialLinkUrl("https://mocotreasurer.org/about/"), "https://mocotreasurer.org/about/");
  assert.equal(officialLinkUrl("https://www.mctxdao.org/"), "https://www.mctxdao.org/");
  assert.equal(officialLinkUrl("https://www.cityofconroe.org/government/index.php"), "https://www.cityofconroe.org/government/index.php");
  assert.equal(officialLinkUrl("https://www.hidalgocounty.us/105/Elections-Department"), "https://www.hidalgocounty.us/105/Elections-Department");
  assert.equal(officialLinkUrl("https://www.gptx.org/Government/Mayor-and-City-Council"), "https://www.gptx.org/Government/Mayor-and-City-Council");
  assert.equal(officialLinkUrl("https://www.smith-county.com/284/County-Judge"), "https://www.smith-county.com/284/County-Judge");
  assert.equal(officialLinkUrl("https://www.facebook.com/cityoffice"), null);
  assert.equal(officialLinkUrl("https://x.com/cityoffice"), null);
  assert.equal(officialLinkUrl("https://twitter.com/cityoffice"), null);
  assert.equal(officialLinkUrl("https://www.instagram.com/cityoffice"), null);
  assert.equal(officialLinkUrl("https://www.tiktok.com/@cityoffice"), null);
  assert.equal(officialLinkUrl("https://www.linkedin.com/company/cityoffice"), null);
  assert.equal(officialLinkUrl("https://www.youtube.com/watch?v=abcd"), null);
  const errors = validateEnrichmentRecord({
    enrichment: { official_links: [{ kind: "official_profile", label: "Social page", url: "https://www.facebook.com/cityoffice" }] },
  });
  assert.ok(errors.some((error) => error.includes("official https://")));
});

test("repo enrichment overlay validates with zero dropped cited rows", () => {
  const doc = JSON.parse(readFileSync(new URL("../data/enrichment/profiles.json", import.meta.url), "utf8"));
  assert.equal(doc.schema_version, 1);
  const slugs = Object.keys(doc.profiles || {});
  assert.ok(slugs.length >= 40);
  assert.ok(slugs.some((slug) => slug.startsWith("tx-sen-")));
  assert.ok(slugs.some((slug) => slug.startsWith("tx-rep-")));
  assert.ok(slugs.some((slug) => slug.startsWith("tx-houston-") || slug.startsWith("tx-harris-")));
  assert.ok(slugs.some((slug) => slug.startsWith("tx-montgomery-")));
  const federal = slugs.filter((slug) => !slug.startsWith("tx-"));
  const state = slugs.filter((slug) => slug.startsWith("tx-sen-") || slug.startsWith("tx-rep-"));
  const local = slugs.filter((slug) => slug.startsWith("tx-") && !slug.startsWith("tx-sen-") && !slug.startsWith("tx-rep-"));
  assert.ok(federal.length >= 10 && federal.length <= 15);
  assert.ok(state.length >= 15 && state.length <= 25);
  assert.ok(local.length >= 15 && local.length <= 30);
  assert.ok(slugs.includes("tx-dallas-county-county-judge"));
  assert.equal(slugs.includes("tx-dallas-county-judge"), false);
  assert.deepEqual(unmatchedOverlaySlugs(doc, availableProfileSlugs()), []);
  assert.deepEqual(unmatchedOverlaySlugs({ profiles: { "tx-sen-15": {}, "missing-slug": {} } }, ["tx-sen-15"]), ["missing-slug"]);
  for (const slug of slugs) {
    assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    const record = doc.profiles[slug];
    assert.deepEqual(validateEnrichmentRecord(record, { slug }), []);
    for (const committee of record.enrichment?.committees || []) {
      assert.equal(normalizeCommittee(committee)?.name, committee.name);
      assert.equal(isIsoDate(committee.source_date), true);
    }
    for (const milestone of record.path_and_background?.milestones || []) {
      assert.equal(normalizeMilestone(milestone)?.text, milestone.text);
    }
    for (const quote of record.path_and_background?.on_the_record || []) {
      assert.equal(normalizeOnTheRecord(quote)?.quote, quote.quote);
    }
    for (const link of record.enrichment?.official_links || []) {
      assert.equal(normalizeOfficialLink(link)?.url, officialLinkUrl(link.url));
    }
    const portrait = record.enrichment?.portrait?.url;
    if (portrait) assert.equal(officialPortraitUrl(portrait), portrait);
    assert.equal(containsPii(record), false);
    assert.doesNotMatch(JSON.stringify(record), /<\/?[a-z][\s\S]*>/i);
  }
});
