import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decorateLocalOfficial } from "./geo-lookup.mjs";

const PHASE3_URLS = {
  harris_url: "https://www.harriscountytx.gov/",
  harris_votes_url: "https://www.harrisvotes.com/",
  harris_precinct_url: "https://www.harriscountytx.gov/Harris-County-Commissioner-Court-Precincts",
  houston_citysec_url: "https://www.houstontx.gov/citysec/",
  houston_lookup_url: "https://www.houstontx.gov/council/whoismycm.html",
};

const PHASE3_OFFICES = {
  local_offices: {
    "48201": {
      kind: "county",
      fips: "48201",
      slug: "harris",
      name: "Harris County",
      lookup_url: PHASE3_URLS.harris_precinct_url,
      lookup_label: "Harris County Commissioner Court Precincts",
      offices: [
        { office: "Harris County Clerk Elections", url: PHASE3_URLS.harris_votes_url },
        { office: "Harris County", url: PHASE3_URLS.harris_url },
      ],
    },
    "4835000": {
      kind: "place",
      fips: "4835000",
      slug: "houston",
      name: "City of Houston",
      lookup_url: PHASE3_URLS.houston_lookup_url,
      lookup_label: "Who Is My Council Member?",
      offices: [
        { office: "City of Houston City Secretary / Elections", url: PHASE3_URLS.houston_citysec_url },
      ],
    },
  },
};

function renderedProfileLinks(official) {
  return (official.profile_links || []).map((link) => link.label + " " + link.url).join("\n");
}

test("profile route renders local officials on /p/[slug]", () => {
  const page = readFileSync(new URL("../app/(field)/p/[slug]/page.tsx", import.meta.url), "utf8");
  const entry = readFileSync(new URL("../components/LocalOfficialEntry.tsx", import.meta.url), "utf8");
  assert.match(page, /localOfficialBySlug/);
  assert.match(page, /LocalOfficialEntry/);
  assert.match(page, /localOfficialSlugs/);
  assert.match(entry, /Fact claim=/);
  assert.match(entry, /profile_links/);
  assert.match(entry, /jurisdiction_name/);
  assert.doesNotMatch(entry, /\b(score|rank|grade|leaderboard|XP|battle|verdict)\b/);
});

test("Browse ZIP lookup keeps local officials in the browser", () => {
  const lookup = readFileSync(new URL("../components/handheld/ZipLookup.tsx", import.meta.url), "utf8");
  const geo = readFileSync(new URL("../lib/geo-lookup.mjs", import.meta.url), "utf8");
  const index = readFileSync(new URL("../components/handheld/IndexView.tsx", import.meta.url), "utf8");
  assert.match(index, /ZipLookup/);
  assert.match(lookup, /Local Officials|localSectionHeading/);
  assert.match(lookup, /matchLocalJurisdictions/);
  assert.match(lookup, /\/api\/geo\/local-officials/);
  assert.match(lookup, /zip-local-officials/);
  assert.doesNotMatch(lookup, /[?&]zip=/);
  assert.doesNotMatch(lookup, /harris|houston|48201|4835000/i);
  assert.doesNotMatch(geo, /harris|houston|48201|4835000/i);
});

test("a Harris official profile does not render Houston links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-harris-county-judge",
      name: "County Judge Example",
      office: "Harris County Judge",
      jurisdiction: "harris",
      county_fips: "48201",
      source_url: "https://www.harriscountytx.gov/county-judge-and-commissioners/harris-county-elected-officials",
      ...PHASE3_URLS,
    }],
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, PHASE3_OFFICES);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "Harris County");
  assert.match(rendered, /Harris County Clerk Elections/);
  assert.doesNotMatch(rendered, /houstontx\.gov/);
  assert.doesNotMatch(rendered, /houston citysec|houston lookup|harris votes|harris precinct/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Houston official profile does not render Harris links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-houston-mayor",
      name: "Mayor Example",
      office: "Mayor of Houston",
      jurisdiction: "houston",
      place_fips: "4835000",
      source_url: "https://www.houstontx.gov/mayor/",
      ...PHASE3_URLS,
    }],
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, PHASE3_OFFICES);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of Houston");
  assert.match(rendered, /Who Is My Council Member/);
  assert.doesNotMatch(rendered, /harriscountytx\.gov|harrisvotes\.com/);
  assert.doesNotMatch(rendered, /houston citysec|houston lookup|harris votes|harris precinct/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("registry snapshots keep profile links inside the official jurisdiction", () => {
  const localDoc = {
    jurisdictions: {
      "48453": {
        fips: "48453",
        slug: "travis",
        kind: "county",
        name: "Travis County",
        lookup_url: "https://www.traviscountytx.gov/",
        lookup_label: "Travis County precinct lookup",
        offices: [{ office: "Travis County Elections", url: "https://votetravis.gov/" }],
      },
    },
    officials: [{
      slug: "tx-travis-county-judge",
      name: "County Judge Example",
      office: "Travis County Judge",
      jurisdiction: "travis",
      county_fips: "48453",
      lookup_url: "https://www.traviscountytx.gov/",
      offices: [{ office: "Travis County Elections", url: "https://votetravis.gov/" }],
      ...PHASE3_URLS,
    }],
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, { local_offices: {} });
  const rendered = renderedProfileLinks(decorated);
  assert.match(rendered, /Travis County precinct lookup/);
  assert.match(rendered, /Travis County Elections/);
  assert.doesNotMatch(rendered, /harriscountytx\.gov|harrisvotes\.com|houstontx\.gov/);
  assert.doesNotMatch(rendered, /houston citysec|houston lookup|harris votes|harris precinct/i);
});
