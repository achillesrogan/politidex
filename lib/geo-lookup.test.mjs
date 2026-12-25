import assert from "node:assert/strict";
import test from "node:test";
import { districtLabel, lookupZip, matchCandidates, matchRoster, normalizeZip, zipLeaked } from "./geo-lookup.mjs";

const snapshot = {
  zips: {
    "85033": {
      split: true,
      districts: [
        { state: "AZ", district: 9, share: 0.6 },
        { state: "AZ", district: 8, share: 0.4 },
      ],
    },
  },
};

test("ZIP lookup stays on a 5-digit code and does not invent a match", () => {
  assert.equal(normalizeZip("85033-1234"), "85033");
  assert.equal(normalizeZip("8503"), "");
  assert.equal(lookupZip(snapshot, "85033").split, true);
  assert.equal(lookupZip(snapshot, "00000"), null);
});

test("split ZIP keeps every overlapping district", () => {
  const hit = lookupZip(snapshot, "85033");
  assert.deepEqual(hit.districts.map(districtLabel), ["AZ-9", "AZ-8"]);
});

test("roster and candidate matching use state and district", () => {
  const roster = {
    members: [
      { slug: "house-9", chamber: "house", state: "AZ", district: 9, name: "House Nine" },
      { slug: "sen-a", chamber: "senate", state: "AZ", district: null, name: "Senator A" },
      { slug: "house-1", chamber: "house", state: "CA", district: 1, name: "Other" },
    ],
  };
  const matched = matchRoster(roster, { state: "AZ", district: 9 });
  assert.equal(matched.house[0].slug, "house-9");
  assert.equal(matched.senate.length, 1);
  const candidates = matchCandidates({
    candidates: [
      { slug: "fec-h1", office: "House", state: "AZ", district: 9, election_year: 2028 },
      { slug: "fec-s1", office: "Senate", state: "AZ", district: null, election_year: 2028 },
      { slug: "fec-h2", office: "House", state: "AZ", district: 1, election_year: 2028 },
    ],
  }, snapshot.zips["85033"].districts);
  assert.deepEqual(candidates.map((row) => row.slug).sort(), ["fec-h1", "fec-s1"]);
});

test("ZIP digits are treated as leaked when they appear in a URL", () => {
  assert.equal(zipLeaked("https://www.politidex.icu/?zip=85033", "85033"), true);
  assert.equal(zipLeaked("https://www.politidex.icu/", "85033"), false);
});
