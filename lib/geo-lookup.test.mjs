import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { decorateLocalOfficial, districtLabel, federalOfficialsForZip, localJurisdictionRegistry, localPilotPlaces, localSectionHeading, lookupZip, matchCandidates, matchLocalJurisdictions, matchLocalOfficials, matchRoster, matchStateLegislator, normalizeZip, shouldFinishPendingLookup, sldLabel, texasDistricts, uniqueOfficials, vacantStateSeat, zipLeaked, zipToKeepAfterLoad } from "./geo-lookup.mjs";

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

test("federal ZIP cards list each senator once and keep every overlapping House member", () => {
  const roster = {
    members: [
      { slug: "house-18", chamber: "house", state: "TX", district: 18, name: "House Eighteen", party: "Democratic" },
      { slug: "house-7", chamber: "house", state: "TX", district: 7, name: "House Seven", party: "Republican" },
      { slug: "sen-a", chamber: "senate", state: "TX", district: null, name: "Senator A", party: "Republican" },
      { slug: "sen-b", chamber: "senate", state: "TX", district: null, name: "Senator B", party: "Republican" },
    ],
  };
  const federal = federalOfficialsForZip(roster, [
    { state: "TX", district: 18, share: 0.51 },
    { state: "TX", district: 7, share: 0.49 },
  ]);
  assert.deepEqual(federal.senate.map((row) => row.slug), ["sen-a", "sen-b"]);
  assert.deepEqual(federal.house.map((row) => row.slug), ["house-18", "house-7"]);
  assert.equal(federal.house[0].matched_district.district, 18);
  assert.deepEqual(uniqueOfficials([{ slug: "sen-a" }, { slug: "sen-a" }, { slug: "sen-b" }]).map((row) => row.slug), ["sen-a", "sen-b"]);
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

test("local ZIP lookup keeps county and place FIPS for any registered jurisdiction", () => {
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
  assert.equal(local.local, true);
  assert.equal(local.counties[0].fips, "48201");
  assert.equal(local.places[0].fips, "4835000");
  const arizona = localPilotPlaces(lookupZip(snapshot, "85033"));
  assert.equal(arizona.local, false);
  const index = {
    officials: [
      { slug: "tx-harris-county-judge", name: "Lina Hidalgo", jurisdiction: "harris", county_fips: "48201", scope: "countywide" },
      { slug: "tx-houston-mayor", name: "John Whitmire", jurisdiction: "houston", place_fips: "4835000", scope: "citywide" },
    ],
  };
  assert.equal(matchLocalOfficials(index, "harris")[0].slug, "tx-harris-county-judge");
  assert.equal(matchLocalOfficials(index, "houston")[0].slug, "tx-houston-mayor");
  assert.equal(matchLocalOfficials(index, "48201")[0].slug, "tx-harris-county-judge");
});

test("Phase 3 local-officials shape still matches county and place FIPS", () => {
  const entry = {
    counties: [{ fips: "48201", name: "Harris County", land_share: 1 }],
    places: [{ fips: "4835000", name: "Houston city", land_share: 1 }],
  };
  const localDoc = {
    officials: [
      { slug: "tx-harris-county-judge", name: "Lina Hidalgo", office: "Harris County Judge", jurisdiction: "harris", county_fips: "48201" },
      { slug: "tx-houston-mayor", name: "John Whitmire", office: "Mayor of Houston", jurisdiction: "houston", place_fips: "4835000" },
    ],
  };
  const officesDoc = {
    local_offices: {
      "48201": {
        kind: "county",
        fips: "48201",
        slug: "harris",
        name: "Harris County",
        lookup_url: "https://www.harriscountytx.gov/Harris-County-Commissioner-Court-Precincts",
        offices: [{ office: "Harris County Clerk Elections", url: "https://www.harrisvotes.com/" }],
      },
      "4835000": {
        kind: "place",
        fips: "4835000",
        slug: "houston",
        name: "City of Houston",
        lookup_url: "https://www.houstontx.gov/council/whoismycm.html",
        offices: [{ office: "City of Houston City Secretary / Elections", url: "https://www.houstontx.gov/citysec/" }],
      },
    },
  };
  const matched = matchLocalJurisdictions(entry, localDoc, officesDoc);
  assert.deepEqual(matched.map((row) => row.fips), ["48201", "4835000"]);
  assert.equal(matched[0].officials[0].slug, "tx-harris-county-judge");
  assert.equal(matched[1].officials[0].slug, "tx-houston-mayor");
  assert.equal(matched[0].lookup_url, "https://www.harriscountytx.gov/Harris-County-Commissioner-Court-Precincts");
  assert.equal(localSectionHeading({ pilot: "Houston / Harris County" }), "Local Officials & Elections (Houston / Harris County Pilot)");
});

test("legacy jurisdiction slugs resolve through the FIPS registry", () => {
  const entry = {
    counties: [{ fips: "48201", name: "Harris County", land_share: 0.8 }],
    places: [{ fips: "4835000", name: "Houston city", land_share: 0.6 }],
  };
  const localDoc = {
    officials: [
      { slug: "tx-harris-county-judge", name: "Lina Hidalgo", jurisdiction: "harris" },
      { slug: "tx-houston-mayor", name: "John Whitmire", jurisdiction: "houston" },
    ],
  };
  const officesDoc = {
    local_offices: {
      "48201": { slug: "harris", name: "Harris County", kind: "county", lookup_url: "https://www.harriscountytx.gov/", offices: [] },
      "4835000": { slug: "houston", name: "City of Houston", kind: "place", lookup_url: "https://www.houstontx.gov/", offices: [] },
    },
  };
  const matched = matchLocalJurisdictions(entry, localDoc, officesDoc);
  assert.equal(matched[0].land_share, 0.8);
  assert.equal(matched[0].officials[0].slug, "tx-harris-county-judge");
  assert.equal(matched[1].officials[0].slug, "tx-houston-mayor");
});

test("a second mocked metro renders from the same FIPS registry", () => {
  const entry = {
    counties: [
      { fips: "48453", name: "Travis County", land_share: 0.91 },
      { fips: "48209", name: "Hays County", land_share: 0.09 },
    ],
    places: [{ fips: "4805000", name: "Austin city", land_share: 1 }],
  };
  const localDoc = {
    jurisdictions: {
      "48453": { fips: "48453", slug: "travis", kind: "county", name: "Travis County", lookup_url: "https://www.traviscountytx.gov/", offices: [{ office: "Travis County Elections", url: "https://votetravis.gov/" }] },
      "4805000": { fips: "4805000", slug: "austin", kind: "place", name: "City of Austin", lookup_url: "https://www.austintexas.gov/", offices: [{ office: "City of Austin Elections", url: "https://www.austintexas.gov/elections" }] },
    },
    officials: [
      { slug: "tx-travis-county-judge", name: "County Judge Example", office: "Travis County Judge", jurisdiction: "travis", county_fips: "48453" },
      { slug: "tx-austin-mayor", name: "Mayor Example", office: "Mayor of Austin", jurisdiction: "austin", place_fips: "4805000" },
    ],
  };
  const matched = matchLocalJurisdictions(entry, localDoc, { local_offices: {} });
  assert.deepEqual(matched.map((row) => row.fips), ["48453", "4805000"]);
  assert.equal(matched[0].officials[0].slug, "tx-travis-county-judge");
  assert.equal(matched[1].lookup_url, "https://www.austintexas.gov/");
  assert.equal(matched[1].offices[0].url, "https://www.austintexas.gov/elections");
  const registry = localJurisdictionRegistry(localDoc, { local_offices: {} });
  assert.equal(registry["48453"].name, "Travis County");
  const decorated = decorateLocalOfficial(localDoc.officials[1], localDoc, { local_offices: {} });
  assert.equal(decorated.jurisdiction_name, "City of Austin");
  assert.equal(decorated.profile_links[0].url, "https://www.austintexas.gov/");
});

test("Austin / Travis and Fort Worth / Tarrant ZIPs match registered FIPS jurisdictions", () => {
  const zipDoc = {
    zips: {
      "78701": {
        split: false,
        districts: [{ state: "TX", district: 37, share: 1 }],
        counties: [{ fips: "48453", name: "Travis County", land_share: 1 }],
        places: [{ fips: "4805000", name: "Austin city", land_share: 1 }],
      },
      "76102": {
        split: false,
        districts: [{ state: "TX", district: 12, share: 1 }],
        counties: [{ fips: "48439", name: "Tarrant County", land_share: 1 }],
        places: [{ fips: "4827000", name: "Fort Worth city", land_share: 1 }],
      },
    },
  };
  const officesDoc = {
    local_offices: {
      "48453": {
        kind: "county",
        fips: "48453",
        slug: "travis",
        name: "Travis County",
        lookup_url: "https://www.traviscountytx.gov/commissioners-court/gis-comm-pct",
        lookup_label: "Travis County Commissioner Precinct Lookup",
        offices: [{ office: "Travis County Clerk Elections", url: "https://votetravis.gov/" }],
      },
      "4805000": {
        kind: "place",
        fips: "4805000",
        slug: "austin",
        name: "City of Austin",
        lookup_url: "https://www.austintexas.gov/council/district-map",
        lookup_label: "City Council District Map",
        offices: [{ office: "City of Austin City Clerk / Elections", url: "https://www.austintexas.gov/clerk/programs/elections" }],
      },
      "48439": {
        kind: "county",
        fips: "48439",
        slug: "tarrant",
        name: "Tarrant County",
        lookup_url: "https://www.tarrantcountytx.gov/en/elections/interactive-maps/voting-precinct-maps.html",
        lookup_label: "Tarrant County voting precinct maps",
        offices: [{ office: "Tarrant County Elections", url: "https://www.tarrantcountytx.gov/en/elections.html" }],
      },
      "4827000": {
        kind: "place",
        fips: "4827000",
        slug: "fort-worth",
        name: "City of Fort Worth",
        lookup_url: "https://www.fortworthtexas.gov/my-area",
        lookup_label: "My Area council district lookup",
        offices: [{ office: "City of Fort Worth City Secretary / Elections", url: "https://www.fortworthtexas.gov/departments/citysecretary/elections" }],
      },
    },
  };
  const localDoc = {
    officials: [
      { slug: "tx-travis-county-judge", name: "County Judge Example", office: "Travis County Judge", jurisdiction: "travis", county_fips: "48453" },
      { slug: "tx-austin-mayor", name: "Mayor Example", office: "Mayor of Austin", jurisdiction: "austin", place_fips: "4805000" },
      { slug: "tx-tarrant-county-judge", name: "County Judge Example", office: "Tarrant County Judge", jurisdiction: "tarrant", county_fips: "48439" },
      { slug: "tx-fort-worth-mayor", name: "Mayor Example", office: "Mayor of Fort Worth", jurisdiction: "fort-worth", place_fips: "4827000" },
    ],
  };
  const austin = matchLocalJurisdictions(lookupZip(zipDoc, "78701"), localDoc, officesDoc);
  assert.deepEqual(austin.map((row) => row.fips), ["48453", "4805000"]);
  assert.equal(austin[0].officials[0].slug, "tx-travis-county-judge");
  assert.equal(austin[1].lookup_url, "https://www.austintexas.gov/council/district-map");
  const fortWorth = matchLocalJurisdictions(lookupZip(zipDoc, "76102"), localDoc, officesDoc);
  assert.deepEqual(fortWorth.map((row) => row.fips), ["48439", "4827000"]);
  assert.equal(fortWorth[0].officials[0].slug, "tx-tarrant-county-judge");
  assert.equal(fortWorth[1].offices[0].url, "https://www.fortworthtexas.gov/departments/citysecretary/elections");
});

test("Dallas / Dallas County and San Antonio / Bexar ZIPs match registered FIPS jurisdictions", () => {
  const zipDoc = {
    zips: {
      "75201": {
        split: false,
        districts: [{ state: "TX", district: 30, share: 1 }],
        counties: [{ fips: "48113", name: "Dallas County", land_share: 1 }],
        places: [{ fips: "4819000", name: "Dallas city", land_share: 1 }],
      },
      "78205": {
        split: false,
        districts: [{ state: "TX", district: 20, share: 1 }],
        counties: [{ fips: "48029", name: "Bexar County", land_share: 1 }],
        places: [{ fips: "4865000", name: "San Antonio city", land_share: 1 }],
      },
    },
  };
  const officesDoc = {
    local_offices: {
      "48113": {
        kind: "county",
        fips: "48113",
        slug: "dallas-county",
        name: "Dallas County",
        lookup_url: "https://www.dallascounty.org/government/comcrt/whois.php",
        lookup_label: "Who is My Commissioner?",
        offices: [{ office: "Dallas County Elections Department", url: "https://www.dallascountyvotes.org/" }],
      },
      "4819000": {
        kind: "place",
        fips: "4819000",
        slug: "dallas",
        name: "City of Dallas",
        lookup_url: "https://dallascityhall.com/government/citysecretary/elections/Pages/MAPS.aspx",
        lookup_label: "City Council District Map",
        offices: [{ office: "City of Dallas City Secretary / Elections", url: "https://dallascityhall.com/government/citysecretary/elections/Pages/elections.aspx" }],
      },
      "48029": {
        kind: "county",
        fips: "48029",
        slug: "bexar",
        name: "Bexar County",
        lookup_url: "https://maps.bexar.org/PrecinctFinder/",
        lookup_label: "Who Represents Me? Precinct Finder",
        offices: [{ office: "Bexar County Elections Department", url: "https://www.bexar.org/m/directory/department?did=40" }],
      },
      "4865000": {
        kind: "place",
        fips: "4865000",
        slug: "san-antonio",
        name: "City of San Antonio",
        lookup_url: "https://www.sanantonio.gov/Council/Find-My-Council-Member",
        lookup_label: "Find My Council Member",
        offices: [{ office: "City of San Antonio City Clerk / Elections", url: "https://www.sa.gov/Directory/Departments/OCC/Government/Elections-Campaign-Finance/Elections" }],
      },
    },
  };
  const localDoc = {
    officials: [
      { slug: "tx-dallas-county-county-judge", name: "County Judge Example", office: "Dallas County Judge", jurisdiction: "dallas-county", county_fips: "48113" },
      { slug: "tx-dallas-mayor", name: "Mayor Example", office: "Mayor of Dallas", jurisdiction: "dallas", place_fips: "4819000" },
      { slug: "tx-bexar-county-judge", name: "County Judge Example", office: "Bexar County Judge", jurisdiction: "bexar", county_fips: "48029" },
      { slug: "tx-san-antonio-mayor", name: "Mayor Example", office: "Mayor of San Antonio", jurisdiction: "san-antonio", place_fips: "4865000" },
    ],
  };
  const dallas = matchLocalJurisdictions(lookupZip(zipDoc, "75201"), localDoc, officesDoc);
  assert.deepEqual(dallas.map((row) => row.fips), ["48113", "4819000"]);
  assert.equal(dallas[0].officials[0].slug, "tx-dallas-county-county-judge");
  assert.equal(dallas[1].lookup_url, "https://dallascityhall.com/government/citysecretary/elections/Pages/MAPS.aspx");
  const sanAntonio = matchLocalJurisdictions(lookupZip(zipDoc, "78205"), localDoc, officesDoc);
  assert.deepEqual(sanAntonio.map((row) => row.fips), ["48029", "4865000"]);
  assert.equal(sanAntonio[0].officials[0].slug, "tx-bexar-county-judge");
  assert.equal(sanAntonio[1].offices[0].url, "https://www.sa.gov/Directory/Departments/OCC/Government/Elections-Campaign-Finance/Elections");
});

test("El Paso / El Paso County and Collin County / Plano ZIPs match registered FIPS jurisdictions", () => {
  const zipDoc = {
    zips: {
      "79901": {
        split: false,
        districts: [{ state: "TX", district: 16, share: 1 }],
        counties: [{ fips: "48141", name: "El Paso County", land_share: 1 }],
        places: [{ fips: "4824000", name: "El Paso city", land_share: 1 }],
      },
      "75074": {
        split: false,
        districts: [{ state: "TX", district: 3, share: 1 }],
        counties: [{ fips: "48085", name: "Collin County", land_share: 1 }],
        places: [{ fips: "4858016", name: "Plano city", land_share: 1 }],
      },
    },
  };
  const officesDoc = {
    local_offices: {
      "48141": {
        kind: "county",
        fips: "48141",
        slug: "el-paso-county",
        name: "El Paso County",
        lookup_url: "https://epcountyvotestx.gov/maps/county-commissioner-maps",
        lookup_label: "County Commissioner Precincts 1-4 Maps",
        offices: [{ office: "El Paso County Elections Department", url: "https://www.epcountyvotes.com/" }],
      },
      "4824000": {
        kind: "place",
        fips: "4824000",
        slug: "el-paso",
        name: "City of El Paso",
        lookup_url: "https://gis.elpasotexas.gov/districting/",
        lookup_label: "Find Your Representative",
        offices: [{ office: "City of El Paso City Clerk / Elections", url: "https://www2.elpasotexas.gov/municipal-clerk/CCElectionDocs/elections/" }],
      },
      "48085": {
        kind: "county",
        fips: "48085",
        slug: "collin",
        name: "Collin County",
        lookup_url: "https://www.collincountytx.gov/government/commissioners-court/precincts",
        lookup_label: "Precincts and State Districts",
        offices: [{ office: "Collin County Elections", url: "https://www.collincountytx.gov/elections" }],
      },
      "4858016": {
        kind: "place",
        fips: "4858016",
        slug: "plano",
        name: "City of Plano",
        lookup_url: "https://www.plano.gov/asset/cc9999c9-3306-450d-92d0-8bbc03356b89",
        lookup_label: "City Council District Map",
        offices: [{ office: "City of Plano Elections", url: "https://www.plano.gov/elections" }],
      },
    },
  };
  const localDoc = {
    officials: [
      { slug: "tx-el-paso-county-county-judge", name: "County Judge Example", office: "El Paso County Judge", jurisdiction: "el-paso-county", county_fips: "48141" },
      { slug: "tx-el-paso-mayor", name: "Mayor Example", office: "Mayor of El Paso", jurisdiction: "el-paso", place_fips: "4824000" },
      { slug: "tx-collin-county-judge", name: "County Judge Example", office: "Collin County Judge", jurisdiction: "collin", county_fips: "48085" },
      { slug: "tx-plano-mayor", name: "Mayor Example", office: "Mayor of Plano", jurisdiction: "plano", place_fips: "4858016" },
    ],
  };
  const elPaso = matchLocalJurisdictions(lookupZip(zipDoc, "79901"), localDoc, officesDoc);
  assert.deepEqual(elPaso.map((row) => row.fips), ["48141", "4824000"]);
  assert.equal(elPaso[0].officials[0].slug, "tx-el-paso-county-county-judge");
  assert.equal(elPaso[1].lookup_url, "https://gis.elpasotexas.gov/districting/");
  const plano = matchLocalJurisdictions(lookupZip(zipDoc, "75074"), localDoc, officesDoc);
  assert.deepEqual(plano.map((row) => row.fips), ["48085", "4858016"]);
  assert.equal(plano[0].officials[0].slug, "tx-collin-county-judge");
  assert.equal(plano[1].offices[0].url, "https://www.plano.gov/elections");
});

test("Denton / Denton County and Hidalgo County / McAllen ZIPs match registered FIPS jurisdictions", () => {
  const zipDoc = {
    zips: {
      "76201": {
        split: false,
        districts: [{ state: "TX", district: 13, share: 1 }],
        counties: [{ fips: "48121", name: "Denton County", land_share: 1 }],
        places: [{ fips: "4819972", name: "Denton city", land_share: 1 }],
      },
      "78501": {
        split: false,
        districts: [{ state: "TX", district: 15, share: 1 }],
        counties: [{ fips: "48215", name: "Hidalgo County", land_share: 1 }],
        places: [{ fips: "4845384", name: "McAllen city", land_share: 1 }],
      },
    },
  };
  const officesDoc = {
    local_offices: {
      "48121": {
        kind: "county",
        fips: "48121",
        slug: "denton-county",
        name: "Denton County",
        lookup_url: "https://www.dentoncounty.gov/216/Precinct-1-Map",
        lookup_label: "Commissioner Precinct Maps",
        offices: [{ office: "Denton County Elections", url: "https://www.votedenton.gov/" }],
      },
      "4819972": {
        kind: "place",
        fips: "4819972",
        slug: "denton",
        name: "City of Denton",
        lookup_url: "https://www.cityofdenton.com/DocumentCenter/View/4843/All-City-Council-Voter-Districts-PDF",
        lookup_label: "City Council District Map",
        offices: [{ office: "City of Denton Elections", url: "https://www.cityofdenton.com/421/Elections" }],
      },
      "48215": {
        kind: "county",
        fips: "48215",
        slug: "hidalgo",
        name: "Hidalgo County",
        lookup_url: "https://www.hidalgocounty.us/487/Maps",
        lookup_label: "Hidalgo County Precinct Maps",
        offices: [{ office: "Hidalgo County Elections Department", url: "https://www.hidalgocounty.us/105/Elections-Department" }],
      },
      "4845384": {
        kind: "place",
        fips: "4845384",
        slug: "mcallen",
        name: "City of McAllen",
        lookup_url: "https://www.mcallen.net/images/default-source/city-commission/electiondistrictsall.png?sfvrsn=2",
        lookup_label: "City Commission District Map",
        offices: [{ office: "City of McAllen City Secretary / Elections", url: "https://mcallen.net/departments/secretary/city-elections" }],
      },
    },
  };
  const localDoc = {
    officials: [
      { slug: "tx-denton-county-county-judge", name: "County Judge Example", office: "Denton County Judge", jurisdiction: "denton-county", county_fips: "48121" },
      { slug: "tx-denton-mayor", name: "Mayor Example", office: "Mayor of Denton", jurisdiction: "denton", place_fips: "4819972" },
      { slug: "tx-hidalgo-county-judge", name: "County Judge Example", office: "Hidalgo County Judge", jurisdiction: "hidalgo", county_fips: "48215" },
      { slug: "tx-mcallen-mayor", name: "Mayor Example", office: "Mayor of McAllen", jurisdiction: "mcallen", place_fips: "4845384" },
    ],
  };
  const denton = matchLocalJurisdictions(lookupZip(zipDoc, "76201"), localDoc, officesDoc);
  assert.deepEqual(denton.map((row) => row.fips), ["48121", "4819972"]);
  assert.equal(denton[0].officials[0].slug, "tx-denton-county-county-judge");
  assert.equal(denton[1].lookup_url, "https://www.cityofdenton.com/DocumentCenter/View/4843/All-City-Council-Voter-Districts-PDF");
  const mcallen = matchLocalJurisdictions(lookupZip(zipDoc, "78501"), localDoc, officesDoc);
  assert.deepEqual(mcallen.map((row) => row.fips), ["48215", "4845384"]);
  assert.equal(mcallen[0].officials[0].slug, "tx-hidalgo-county-judge");
  assert.equal(mcallen[1].offices[0].url, "https://mcallen.net/departments/secretary/city-elections");
});

test("Fort Bend / Sugar Land and Montgomery County / Conroe ZIPs match registered FIPS jurisdictions", () => {
  const zipDoc = {
    zips: {
      "77479": {
        split: false,
        districts: [{ state: "TX", district: 22, share: 1 }],
        counties: [{ fips: "48157", name: "Fort Bend County", land_share: 1 }],
        places: [{ fips: "4870808", name: "Sugar Land city", land_share: 1 }],
      },
      "77301": {
        split: false,
        districts: [{ state: "TX", district: 8, share: 1 }],
        counties: [{ fips: "48339", name: "Montgomery County", land_share: 1 }],
        places: [{ fips: "4816432", name: "Conroe city", land_share: 1 }],
      },
    },
  };
  const officesDoc = {
    local_offices: {
      "48157": {
        kind: "county",
        fips: "48157",
        slug: "fort-bend",
        name: "Fort Bend County",
        lookup_url: "https://www.fortbendcountytx.gov/government/departments/commissioners-court/current-redistricting-boundaries-adopted-jan-1-2026",
        lookup_label: "Commissioner Precinct Boundaries",
        offices: [{ office: "Fort Bend County Elections", url: "https://www.fortbendcountytx.gov/government/departments/elections-voter-registration" }],
      },
      "4870808": {
        kind: "place",
        fips: "4870808",
        slug: "sugar-land",
        name: "City of Sugar Land",
        lookup_url: "https://www.sugarlandtx.gov/1714/Know-Your-District",
        lookup_label: "Know Your District",
        offices: [{ office: "City of Sugar Land City Clerk / Elections", url: "https://www.sugarlandtx.gov/101/City-Clerk" }],
      },
      "48339": {
        kind: "county",
        fips: "48339",
        slug: "montgomery",
        name: "Montgomery County",
        lookup_url: "https://gis.mctx.org/",
        lookup_label: "Montgomery County GIS lookup",
        offices: [{ office: "Montgomery County Elections", url: "https://elections.mctx.org/" }],
      },
      "4816432": {
        kind: "place",
        fips: "4816432",
        slug: "conroe",
        name: "City of Conroe",
        lookup_url: "https://www.cityofconroe.org/services/geographic_information_system/interactive_maps/index.php",
        lookup_label: "Interactive Maps",
        offices: [{ office: "City of Conroe Elections", url: "https://www.cityofconroe.org/government/elections.php" }],
      },
    },
  };
  const localDoc = {
    officials: [
      { slug: "tx-fort-bend-county-judge", name: "County Judge Example", office: "Fort Bend County Judge", jurisdiction: "fort-bend", county_fips: "48157" },
      { slug: "tx-sugar-land-mayor", name: "Mayor Example", office: "Mayor of Sugar Land", jurisdiction: "sugar-land", place_fips: "4870808" },
      { slug: "tx-montgomery-county-judge", name: "County Judge Example", office: "Montgomery County Judge", jurisdiction: "montgomery", county_fips: "48339" },
      { slug: "tx-conroe-mayor", name: "Mayor Example", office: "Mayor of Conroe", jurisdiction: "conroe", place_fips: "4816432" },
    ],
  };
  const sugarLand = matchLocalJurisdictions(lookupZip(zipDoc, "77479"), localDoc, officesDoc);
  assert.deepEqual(sugarLand.map((row) => row.fips), ["48157", "4870808"]);
  assert.equal(sugarLand[0].officials[0].slug, "tx-fort-bend-county-judge");
  assert.equal(sugarLand[1].lookup_url, "https://www.sugarlandtx.gov/1714/Know-Your-District");
  const conroe = matchLocalJurisdictions(lookupZip(zipDoc, "77301"), localDoc, officesDoc);
  assert.deepEqual(conroe.map((row) => row.fips), ["48339", "4816432"]);
  assert.equal(conroe[0].officials[0].slug, "tx-montgomery-county-judge");
  assert.equal(conroe[1].offices[0].url, "https://www.cityofconroe.org/government/elections.php");
});

test("Williamson / Round Rock and Cameron County / Brownsville ZIPs match registered FIPS jurisdictions", () => {
  const zipDoc = {
    zips: {
      "78664": {
        split: false,
        districts: [{ state: "TX", district: 31, share: 1 }],
        counties: [{ fips: "48491", name: "Williamson County", land_share: 1 }],
        places: [{ fips: "4863500", name: "Round Rock city", land_share: 1 }],
      },
      "78520": {
        split: false,
        districts: [{ state: "TX", district: 34, share: 1 }],
        counties: [{ fips: "48061", name: "Cameron County", land_share: 1 }],
        places: [{ fips: "4810768", name: "Brownsville city", land_share: 1 }],
      },
    },
  };
  const officesDoc = {
    local_offices: {
      "48491": {
        kind: "county",
        fips: "48491",
        slug: "williamson",
        name: "Williamson County",
        lookup_url: "https://www.wilcotx.gov/190/Maps",
        lookup_label: "Williamson County Maps",
        offices: [{ office: "Williamson County Elections", url: "https://www.wilcotx.gov/elections" }],
      },
      "4863500": {
        kind: "place",
        fips: "4863500",
        slug: "round-rock",
        name: "City of Round Rock",
        lookup_url: "https://www.roundrocktexas.gov/city-about-round-rock/city-council/",
        lookup_label: "Round Rock City Council",
        offices: [{ office: "City of Round Rock Elections", url: "https://www.roundrocktexas.gov/city-departments/administration/city-clerk/elections-elecciones/" }],
      },
      "48061": {
        kind: "county",
        fips: "48061",
        slug: "cameron",
        name: "Cameron County",
        lookup_url: "https://www.cameroncountytx.gov/elections/index.php/maps/",
        lookup_label: "Cameron County District Maps",
        offices: [{ office: "Cameron County Elections", url: "https://www.cameroncountytx.gov/elections/" }],
      },
      "4810768": {
        kind: "place",
        fips: "4810768",
        slug: "brownsville",
        name: "City of Brownsville",
        lookup_url: "https://www.brownsvilletx.gov/808/Electoral-District-Map",
        lookup_label: "Electoral District Map",
        offices: [{ office: "City of Brownsville Elections", url: "https://www.brownsvilletx.gov/2458/Elections-Resources" }],
      },
    },
  };
  const localDoc = {
    officials: [
      { slug: "tx-williamson-county-judge", name: "County Judge Example", office: "Williamson County Judge", jurisdiction: "williamson", county_fips: "48491" },
      { slug: "tx-round-rock-mayor", name: "Mayor Example", office: "Mayor of Round Rock", jurisdiction: "round-rock", place_fips: "4863500" },
      { slug: "tx-cameron-county-judge", name: "County Judge Example", office: "Cameron County Judge", jurisdiction: "cameron", county_fips: "48061" },
      { slug: "tx-brownsville-mayor", name: "Mayor Example", office: "Mayor of Brownsville", jurisdiction: "brownsville", place_fips: "4810768" },
    ],
  };
  const roundRock = matchLocalJurisdictions(lookupZip(zipDoc, "78664"), localDoc, officesDoc);
  assert.deepEqual(roundRock.map((row) => row.fips), ["48491", "4863500"]);
  assert.equal(roundRock[0].officials[0].slug, "tx-williamson-county-judge");
  assert.equal(roundRock[1].lookup_url, "https://www.roundrocktexas.gov/city-about-round-rock/city-council/");
  const brownsville = matchLocalJurisdictions(lookupZip(zipDoc, "78520"), localDoc, officesDoc);
  assert.deepEqual(brownsville.map((row) => row.fips), ["48061", "4810768"]);
  assert.equal(brownsville[0].officials[0].slug, "tx-cameron-county-judge");
  assert.equal(brownsville[1].offices[0].url, "https://www.brownsvilletx.gov/2458/Elections-Resources");
});

test("Wave 4A ZIPs match registered FIPS jurisdictions", () => {
  const zipDoc = {
    zips: {
      "77515": {
        split: false,
        districts: [{ state: "TX", district: 14, share: 1 }],
        counties: [{ fips: "48039", name: "Brazoria County", land_share: 1 }],
        places: [],
      },
      "76010": {
        split: false,
        districts: [{ state: "TX", district: 25, share: 1 }],
        counties: [{ fips: "48439", name: "Tarrant County", land_share: 1 }],
        places: [{ fips: "4804000", name: "Arlington city", land_share: 1 }],
      },
    },
  };
  const officesDoc = {
    local_offices: {
      "48039": {
        kind: "county",
        fips: "48039",
        slug: "brazoria",
        name: "Brazoria County",
        lookup_url: "https://www.brazoriacountytx.gov/government/commissioners_court/index.php",
        lookup_label: "Brazoria County Commissioners Court",
        offices: [{ office: "Brazoria County", url: "https://www.brazoriacountytx.gov/" }],
      },
      "4804000": {
        kind: "place",
        fips: "4804000",
        slug: "arlington",
        name: "City of Arlington",
        lookup_url: "https://www.arlingtontx.gov/Government/City-Government/City-Council/City-Council-District-Map",
        lookup_label: "City Council District Map",
        offices: [{ office: "City of Arlington City Secretary", url: "https://www.arlingtontx.gov/Government/City-Government/City-Secretary" }],
      },
    },
  };
  const localDoc = {
    officials: [
      { slug: "tx-brazoria-county-judge", name: "County Judge Example", office: "Brazoria County Judge", jurisdiction: "brazoria", county_fips: "48039" },
      { slug: "tx-arlington-mayor", name: "Mayor Example", office: "Mayor of Arlington", jurisdiction: "arlington", place_fips: "4804000" },
    ],
  };
  const brazoria = matchLocalJurisdictions(lookupZip(zipDoc, "77515"), localDoc, officesDoc);
  assert.deepEqual(brazoria.map((row) => row.fips), ["48039"]);
  assert.equal(brazoria[0].officials[0].slug, "tx-brazoria-county-judge");
  const arlington = matchLocalJurisdictions(lookupZip(zipDoc, "76010"), localDoc, officesDoc);
  assert.deepEqual(arlington.map((row) => row.fips), ["4804000"]);
  assert.equal(arlington[0].officials[0].slug, "tx-arlington-mayor");
  assert.equal(arlington[0].lookup_url, "https://www.arlingtontx.gov/Government/City-Government/City-Council/City-Council-District-Map");
});

test("Wave 4B ZIPs match registered FIPS jurisdictions", () => {
  const zipDoc = {
    zips: {
      "75040": {
        split: false,
        districts: [{ state: "TX", district: 32, share: 1 }],
        counties: [{ fips: "48113", name: "Dallas County", land_share: 1 }],
        places: [{ fips: "4829000", name: "Garland city", land_share: 1 }],
      },
    },
  };
  const officesDoc = {
    local_offices: {
      "4829000": {
        kind: "place",
        fips: "4829000",
        slug: "garland",
        name: "City of Garland",
        lookup_url: "https://www.garlandtx.gov/758/City-Council",
        lookup_label: "City Council",
        offices: [{ office: "City of Garland Elections", url: "https://www.garlandtx.gov/elections" }],
      },
    },
  };
  const localDoc = {
    officials: [
      { slug: "tx-garland-mayor", name: "Mayor Example", office: "Mayor of Garland", jurisdiction: "garland", place_fips: "4829000" },
    ],
  };
  const garland = matchLocalJurisdictions(lookupZip(zipDoc, "75040"), localDoc, officesDoc);
  assert.deepEqual(garland.map((row) => row.fips), ["4829000"]);
  assert.equal(garland[0].officials[0].slug, "tx-garland-mayor");
  assert.equal(garland[0].lookup_url, "https://www.garlandtx.gov/758/City-Council");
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
  assert.doesNotMatch(lookup, /id="name-filter"[^>]*\sname=/);
  assert.match(lookup, /onSubmit=\{\(event\) => \{\s*event\.preventDefault\(\);/);
  const details = index.slice(index.indexOf('id="filter-more"'), index.indexOf("</details>"));
  assert.equal(details.includes("ZipLookup"), false);
  assert.match(index, /<ZipLookup fieldsOnly initialQuery=\{query\} \/>/);
  assert.equal(index.includes('method="get"'), false);
  assert.equal(index.includes("zip-filter"), false);
  assert.match(lookup, /classifySearchInput/);
  assert.match(lookup, /\/api\/geo\/address-lookup/);
  assert.match(lookup, /ADDRESS_PRIVACY_NOTE/);
  assert.match(css, /\.zip-lookup-controls input/);
  assert.match(css, /#zip-lookup-go/);
  assert.match(css, /min-height: 44px/);
  assert.match(lookup, /id="zip-federal"/);
  assert.match(lookup, />Federal</);
  assert.match(lookup, />State</);
  assert.match(lookup, />Local</);
  assert.match(lookup, /zip-card-grid/);
  assert.match(lookup, /className="zip-card"/);
  assert.match(lookup, /zip-card-thumb/);
  assert.match(lookup, /zip-status-banner/);
  assert.match(css, /\.zip-card-grid/);
  assert.match(css, /\.zip-card/);
  assert.match(css, /\.zip-card-thumb/);
  assert.doesNotMatch(lookup, /[?&]zip=/);
  assert.match(lookup, /My Elected Officials Report/);
  assert.match(lookup, /officials-report-open/);
  assert.match(css, /@media print/);
  assert.match(css, /officials-report-open/);
  assert.match(css, /officials-report-portal/);
  assert.match(css, /body\.officials-report-open > \*:not\(\.officials-report-portal\)/);
  assert.match(css, /break-inside: avoid/);
  const reportUi = readFileSync(new URL("../components/handheld/OfficialsReport.tsx", import.meta.url), "utf8");
  assert.match(reportUi, /createPortal/);
  assert.match(reportUi, /document\.body/);
});
