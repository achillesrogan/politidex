import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { districtLabel, localPilotPlaces, lookupZip, matchCandidates, matchLocalOfficials, matchRoster, matchStateLegislator, normalizeZip, shouldFinishPendingLookup, sldLabel, texasDistricts, vacantStateSeat, zipLeaked, zipToKeepAfterLoad } from "./geo-lookup.mjs";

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

test("Texas ZIP lookup keeps Senate and split House districts", () => {
  const snapshot = {
    zips: {
      "77008": {
        split: true,
        districts: [{ state: "TX", district: 18, share: 0.51 }, { state: "TX", district: 7, share: 0.49 }],
        sldu: [{ state: "TX", district: 15, label: "TX-SD-15", share: 1 }],
        sldl: [
          { state: "TX", district: 145, label: "TX-HD-145", share: 0.6485 },
          { state: "TX", district: 134, label: "TX-HD-134", share: 0.3515 },
        ],
        sldl_split: true,
      },
      "85033": { split: true, districts: [{ state: "AZ", district: 9 }] },
    },
  };
  const texas = texasDistricts(lookupZip(snapshot, "77008"));
  assert.equal(texas.texas, true);
  assert.equal(sldLabel(texas.sldu[0], "sldu"), "TX-SD-15");
  assert.deepEqual(texas.sldl.map((row) => row.label), ["TX-HD-145", "TX-HD-134"]);
  const arizona = texasDistricts(lookupZip(snapshot, "85033"));
  assert.equal(arizona.texas, false);
  const index = {
    legislators: [
      { slug: "tx-sen-15", name: "Molly Cook", chamber: "senate", district: 15 },
      { slug: "tx-rep-134", name: "Ann Johnson", chamber: "house", district: 134 },
    ],
    vacant: { sldu: [14], sldl: [1] },
  };
  assert.equal(matchStateLegislator(index, "sldu", 15).slug, "tx-sen-15");
  assert.equal(matchStateLegislator(index, "sldl", 134).slug, "tx-rep-134");
  assert.equal(vacantStateSeat(index, "sldu", 14), true);
});

test("Houston / Harris ZIP lookup keeps county and place FIPS", () => {
  const snapshot = {
    zips: {
      "77008": {
        split: true,
        districts: [{ state: "TX", district: 18, share: 0.51 }, { state: "TX", district: 7, share: 0.49 }],
        sldu: [{ state: "TX", district: 15, label: "TX-SD-15", share: 1 }],
        sldl: [
          { state: "TX", district: 145, label: "TX-HD-145", share: 0.6485 },
          { state: "TX", district: 134, label: "TX-HD-134", share: 0.3515 },
        ],
        counties: [{ fips: "48201", name: "Harris County", land_share: 1 }],
        places: [{ fips: "4835000", name: "Houston city", land_share: 1 }],
      },
      "85033": { split: true, districts: [{ state: "AZ", district: 9 }] },
    },
  };
  const local = localPilotPlaces(lookupZip(snapshot, "77008"));
  assert.equal(local.harris, true);
  assert.equal(local.houston, true);
  assert.equal(local.counties[0].fips, "48201");
  assert.equal(local.places[0].fips, "4835000");
  const arizona = localPilotPlaces(lookupZip(snapshot, "85033"));
  assert.equal(arizona.local, false);
  const index = {
    officials: [
      { slug: "tx-harris-county-judge", name: "Lina Hidalgo", jurisdiction: "harris", scope: "countywide" },
      { slug: "tx-houston-mayor", name: "John Whitmire", jurisdiction: "houston", scope: "citywide" },
    ],
  };
  assert.equal(matchLocalOfficials(index, "harris")[0].slug, "tx-harris-county-judge");
  assert.equal(matchLocalOfficials(index, "houston")[0].slug, "tx-houston-mayor");
});

test("a typed ZIP is never overwritten by a saved localStorage ZIP", () => {
  assert.equal(zipToKeepAfterLoad({ currentZip: "77008", userEdited: true, savedZip: "85033" }), "77008");
  assert.equal(zipToKeepAfterLoad({ currentZip: "770", userEdited: true, savedZip: "85033" }), "770");
  assert.equal(zipToKeepAfterLoad({ currentZip: "", userEdited: true, savedZip: "85033" }), "");
  assert.equal(zipToKeepAfterLoad({ currentZip: "", userEdited: false, savedZip: "85033" }), "85033");
  assert.equal(zipToKeepAfterLoad({ currentZip: "", userEdited: false, savedZip: "" }), "");
});

test("a lookup requested before district files load stays pending until they are ready", () => {
  assert.equal(shouldFinishPendingLookup({ pending: true, ready: false }), false);
  assert.equal(shouldFinishPendingLookup({ pending: true, ready: true }), true);
  assert.equal(shouldFinishPendingLookup({ pending: false, ready: true }), false);
});

test("Browse ZIP lookup queues work until files load and stays out of the catalog GET form", () => {
  const lookup = readFileSync(new URL("../components/handheld/ZipLookup.tsx", import.meta.url), "utf8");
  const index = readFileSync(new URL("../components/handheld/IndexView.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../app/handheld.css", import.meta.url), "utf8");
  assert.match(lookup, /pendingLookup/);
  assert.match(lookup, /zipToKeepAfterLoad/);
  assert.match(lookup, /shouldFinishPendingLookup/);
  assert.match(lookup, /Loading district files/);
  assert.match(lookup, /scrollIntoView/);
  assert.doesNotMatch(lookup, /disabled=\{!state\.ready\}/);
  assert.doesNotMatch(lookup, /id="zip-filter"[^>]*\sname=/);
  assert.match(lookup, /onSubmit=\{\(event\) => \{\s*event\.preventDefault\(\);/);
  const details = index.slice(index.indexOf('id="filter-more"'), index.indexOf("</details>"));
  assert.equal(details.includes("ZipLookup"), false);
  assert.match(index, /<ZipLookup fieldsOnly \/>/);
  const getForm = index.slice(index.indexOf('method="get"'), index.indexOf("</form>"));
  assert.equal(getForm.includes("zip-filter"), false);
  assert.equal(getForm.includes("ZipLookup"), false);
  assert.match(css, /\.zip-lookup-controls input/);
  assert.match(css, /#zip-lookup-go/);
  assert.match(css, /min-height: 44px/);
});
