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
  const enrichment = readFileSync(new URL("../components/ProfileEnrichment.tsx", import.meta.url), "utf8");
  const path = readFileSync(new URL("../components/ProfilePathBackground.tsx", import.meta.url), "utf8");
  assert.match(page, /localOfficialBySlug/);
  assert.match(page, /LocalOfficialEntry/);
  assert.match(page, /localOfficialSlugs/);
  assert.match(entry, /Fact claim=/);
  assert.match(entry, /jurisdiction_name/);
  assert.match(entry, /ProfileEnrichment/);
  assert.match(entry, /ProfilePathBackground/);
  assert.match(enrichment, /PortraitImage/);
  assert.match(path, /source_publisher/);
  assert.match(path, /on_the_record|quotes/);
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

test("an Austin official profile does not render Travis links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-austin-mayor",
      name: "Mayor Example",
      office: "Mayor of Austin",
      jurisdiction: "austin",
      place_fips: "4805000",
      source_url: "https://www.austintexas.gov/mayor",
      lookup_url: "https://www.austintexas.gov/council/district-map",
      lookup_label: "City Council District Map",
      offices: [{ office: "City of Austin City Clerk / Elections", url: "https://www.austintexas.gov/clerk/programs/elections" }],
      travis_lookup_url: "https://www.traviscountytx.gov/commissioners-court/gis-comm-pct",
      travis_votes_url: "https://votetravis.gov/",
    }],
  };
  const officesDoc = {
    local_offices: {
      "4805000": {
        kind: "place",
        fips: "4805000",
        slug: "austin",
        name: "City of Austin",
        lookup_url: "https://www.austintexas.gov/council/district-map",
        lookup_label: "City Council District Map",
        offices: [{ office: "City of Austin City Clerk / Elections", url: "https://www.austintexas.gov/clerk/programs/elections" }],
      },
      "48453": {
        kind: "county",
        fips: "48453",
        slug: "travis",
        name: "Travis County",
        lookup_url: "https://www.traviscountytx.gov/commissioners-court/gis-comm-pct",
        lookup_label: "Travis County Commissioner Precinct Lookup",
        offices: [{ office: "Travis County Clerk Elections", url: "https://votetravis.gov/" }],
      },
    },
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of Austin");
  assert.match(rendered, /City Council District Map/);
  assert.match(rendered, /City of Austin City Clerk \/ Elections/);
  assert.doesNotMatch(rendered, /traviscountytx\.gov|votetravis\.gov/);
  assert.doesNotMatch(rendered, /travis lookup|travis votes/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Travis official profile does not render Austin links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-travis-county-judge",
      name: "County Judge Example",
      office: "Travis County Judge",
      jurisdiction: "travis",
      county_fips: "48453",
      source_url: "https://www.traviscountytx.gov/commissioners-court/county-judge",
      lookup_url: "https://www.traviscountytx.gov/commissioners-court/gis-comm-pct",
      lookup_label: "Travis County Commissioner Precinct Lookup",
      offices: [{ office: "Travis County Clerk Elections", url: "https://votetravis.gov/" }],
      austin_lookup_url: "https://www.austintexas.gov/council/district-map",
      austin_elections_url: "https://www.austintexas.gov/clerk/programs/elections",
    }],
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
    },
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "Travis County");
  assert.match(rendered, /Travis County Commissioner Precinct Lookup/);
  assert.match(rendered, /Travis County Clerk Elections/);
  assert.doesNotMatch(rendered, /austintexas\.gov/);
  assert.doesNotMatch(rendered, /austin lookup|austin elections/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Fort Worth official profile does not render Tarrant links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-fort-worth-mayor",
      name: "Mayor Example",
      office: "Mayor of Fort Worth",
      jurisdiction: "fort-worth",
      place_fips: "4827000",
      source_url: "https://www.fortworthtexas.gov/government/elected-officials",
      lookup_url: "https://www.fortworthtexas.gov/my-area",
      lookup_label: "My Area council district lookup",
      offices: [{ office: "City of Fort Worth City Secretary / Elections", url: "https://www.fortworthtexas.gov/departments/citysecretary/elections" }],
      tarrant_lookup_url: "https://www.tarrantcountytx.gov/en/elections/interactive-maps/voting-precinct-maps.html",
      tarrant_elections_url: "https://www.tarrantcountytx.gov/en/elections.html",
    }],
  };
  const officesDoc = {
    local_offices: {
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
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of Fort Worth");
  assert.match(rendered, /My Area council district lookup/);
  assert.match(rendered, /City of Fort Worth City Secretary \/ Elections/);
  assert.doesNotMatch(rendered, /tarrantcountytx\.gov/);
  assert.doesNotMatch(rendered, /tarrant lookup|tarrant elections/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Tarrant official profile does not render Fort Worth links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-tarrant-county-judge",
      name: "County Judge Example",
      office: "Tarrant County Judge",
      jurisdiction: "tarrant",
      county_fips: "48439",
      source_url: "https://www.tarrantcountytx.gov/en/county/about-tarrant/elected-county-officials.html",
      lookup_url: "https://www.tarrantcountytx.gov/en/elections/interactive-maps/voting-precinct-maps.html",
      lookup_label: "Tarrant County voting precinct maps",
      offices: [{ office: "Tarrant County Elections", url: "https://www.tarrantcountytx.gov/en/elections.html" }],
      fort_worth_lookup_url: "https://www.fortworthtexas.gov/my-area",
      fort_worth_elections_url: "https://www.fortworthtexas.gov/departments/citysecretary/elections",
    }],
  };
  const officesDoc = {
    local_offices: {
      "48439": {
        kind: "county",
        fips: "48439",
        slug: "tarrant",
        name: "Tarrant County",
        lookup_url: "https://www.tarrantcountytx.gov/en/elections/interactive-maps/voting-precinct-maps.html",
        lookup_label: "Tarrant County voting precinct maps",
        offices: [{ office: "Tarrant County Elections", url: "https://www.tarrantcountytx.gov/en/elections.html" }],
      },
    },
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "Tarrant County");
  assert.match(rendered, /Tarrant County voting precinct maps/);
  assert.match(rendered, /Tarrant County Elections/);
  assert.doesNotMatch(rendered, /fortworthtexas\.gov/);
  assert.doesNotMatch(rendered, /fort worth lookup|fort_worth/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Dallas official profile does not render Dallas County links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-dallas-mayor",
      name: "Mayor Example",
      office: "Mayor of Dallas",
      jurisdiction: "dallas",
      place_fips: "4819000",
      source_url: "https://dallascityhall.com/government/citymayor/Pages/default.aspx",
      lookup_url: "https://dallascityhall.com/government/citysecretary/elections/Pages/MAPS.aspx",
      lookup_label: "City Council District Map",
      offices: [{ office: "City of Dallas City Secretary / Elections", url: "https://dallascityhall.com/government/citysecretary/elections/Pages/elections.aspx" }],
      county_lookup_url: "https://www.dallascounty.org/government/comcrt/whois.php",
      county_votes_url: "https://www.dallascountyvotes.org/",
    }],
  };
  const officesDoc = {
    local_offices: {
      "4819000": {
        kind: "place",
        fips: "4819000",
        slug: "dallas",
        name: "City of Dallas",
        lookup_url: "https://dallascityhall.com/government/citysecretary/elections/Pages/MAPS.aspx",
        lookup_label: "City Council District Map",
        offices: [{ office: "City of Dallas City Secretary / Elections", url: "https://dallascityhall.com/government/citysecretary/elections/Pages/elections.aspx" }],
      },
    },
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of Dallas");
  assert.match(rendered, /City Council District Map/);
  assert.match(rendered, /City of Dallas City Secretary \/ Elections/);
  assert.doesNotMatch(rendered, /dallascounty\.org|dallascountyvotes\.org/);
  assert.doesNotMatch(rendered, /dallas county lookup|dallas_county/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Dallas County official profile does not render Dallas links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-dallas-county-county-judge",
      name: "County Judge Example",
      office: "Dallas County Judge",
      jurisdiction: "dallas-county",
      county_fips: "48113",
      source_url: "https://www.dallascounty.org/government/elected-officials/",
      lookup_url: "https://www.dallascounty.org/government/comcrt/whois.php",
      lookup_label: "Who is My Commissioner?",
      offices: [{ office: "Dallas County Elections Department", url: "https://www.dallascountyvotes.org/" }],
      dallas_lookup_url: "https://dallascityhall.com/government/citysecretary/elections/Pages/MAPS.aspx",
      dallas_elections_url: "https://dallascityhall.com/government/citysecretary/elections/Pages/elections.aspx",
    }],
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
    },
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "Dallas County");
  assert.match(rendered, /Who is My Commissioner/);
  assert.match(rendered, /Dallas County Elections Department/);
  assert.doesNotMatch(rendered, /dallascityhall\.com/);
  assert.doesNotMatch(rendered, /dallas lookup|dallas elections/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a San Antonio official profile does not render Bexar links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-san-antonio-mayor",
      name: "Mayor Example",
      office: "Mayor of San Antonio",
      jurisdiction: "san-antonio",
      place_fips: "4865000",
      source_url: "https://www.sa.gov/Directory/Departments/OCC/Archives-Records/History/Elected-Officials",
      lookup_url: "https://www.sanantonio.gov/Council/Find-My-Council-Member",
      lookup_label: "Find My Council Member",
      offices: [{ office: "City of San Antonio City Clerk / Elections", url: "https://www.sa.gov/Directory/Departments/OCC/Government/Elections-Campaign-Finance/Elections" }],
      bexar_lookup_url: "https://maps.bexar.org/PrecinctFinder/",
      bexar_elections_url: "https://www.bexar.org/m/directory/department?did=40",
    }],
  };
  const officesDoc = {
    local_offices: {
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
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of San Antonio");
  assert.match(rendered, /Find My Council Member/);
  assert.match(rendered, /City of San Antonio City Clerk \/ Elections/);
  assert.doesNotMatch(rendered, /bexar\.org/);
  assert.doesNotMatch(rendered, /bexar lookup|bexar elections/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Bexar official profile does not render San Antonio links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-bexar-county-judge",
      name: "County Judge Example",
      office: "Bexar County Judge",
      jurisdiction: "bexar",
      county_fips: "48029",
      source_url: "https://www.bexar.org/27/Government",
      lookup_url: "https://maps.bexar.org/PrecinctFinder/",
      lookup_label: "Who Represents Me? Precinct Finder",
      offices: [{ office: "Bexar County Elections Department", url: "https://www.bexar.org/m/directory/department?did=40" }],
      san_antonio_lookup_url: "https://www.sanantonio.gov/Council/Find-My-Council-Member",
      san_antonio_elections_url: "https://www.sa.gov/Directory/Departments/OCC/Government/Elections-Campaign-Finance/Elections",
    }],
  };
  const officesDoc = {
    local_offices: {
      "48029": {
        kind: "county",
        fips: "48029",
        slug: "bexar",
        name: "Bexar County",
        lookup_url: "https://maps.bexar.org/PrecinctFinder/",
        lookup_label: "Who Represents Me? Precinct Finder",
        offices: [{ office: "Bexar County Elections Department", url: "https://www.bexar.org/m/directory/department?did=40" }],
      },
    },
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "Bexar County");
  assert.match(rendered, /Who Represents Me\? Precinct Finder/);
  assert.match(rendered, /Bexar County Elections Department/);
  assert.doesNotMatch(rendered, /sa\.gov|sanantonio\.gov/);
  assert.doesNotMatch(rendered, /san antonio lookup|san_antonio/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("an El Paso official profile does not render El Paso County links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-el-paso-mayor",
      name: "Mayor Example",
      office: "Mayor of El Paso",
      jurisdiction: "el-paso",
      place_fips: "4824000",
      source_url: "https://www.elpasotexas.gov/government",
      lookup_url: "https://gis.elpasotexas.gov/districting/",
      lookup_label: "Find Your Representative",
      offices: [{ office: "City of El Paso City Clerk / Elections", url: "https://www2.elpasotexas.gov/municipal-clerk/CCElectionDocs/elections/" }],
      elpaso_county_lookup_url: "https://epcountyvotestx.gov/maps/county-commissioner-maps",
      elpaso_county_votes_url: "https://www.epcountyvotes.com/",
    }],
  };
  const officesDoc = {
    local_offices: {
      "4824000": {
        kind: "place",
        fips: "4824000",
        slug: "el-paso",
        name: "City of El Paso",
        lookup_url: "https://gis.elpasotexas.gov/districting/",
        lookup_label: "Find Your Representative",
        offices: [{ office: "City of El Paso City Clerk / Elections", url: "https://www2.elpasotexas.gov/municipal-clerk/CCElectionDocs/elections/" }],
      },
    },
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of El Paso");
  assert.match(rendered, /Find Your Representative/);
  assert.match(rendered, /City of El Paso City Clerk \/ Elections/);
  assert.doesNotMatch(rendered, /epcounty\.com|epcountyvotes\.com|epcountyvotestx\.gov/);
  assert.doesNotMatch(rendered, /el paso county lookup|elpaso_county/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Plano official profile does not render Collin County links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-plano-mayor",
      name: "Mayor Example",
      office: "Mayor of Plano",
      jurisdiction: "plano",
      place_fips: "4858016",
      source_url: "https://www.plano.gov/contact-mayor-and-city-council",
      lookup_url: "https://www.plano.gov/asset/cc9999c9-3306-450d-92d0-8bbc03356b89",
      lookup_label: "City Council District Map",
      offices: [{ office: "City of Plano Elections", url: "https://www.plano.gov/elections" }],
      collin_lookup_url: "https://www.collincountytx.gov/government/commissioners-court/precincts",
      collin_elections_url: "https://www.collincountytx.gov/elections",
    }],
  };
  const officesDoc = {
    local_offices: {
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
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of Plano");
  assert.match(rendered, /City Council District Map/);
  assert.match(rendered, /City of Plano Elections/);
  assert.doesNotMatch(rendered, /collincountytx\.gov/);
  assert.doesNotMatch(rendered, /collin lookup|collin elections/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Denton official profile does not render Denton County links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-denton-mayor",
      name: "Mayor Example",
      office: "Mayor of Denton",
      jurisdiction: "denton",
      place_fips: "4819972",
      source_url: "https://www.cityofdenton.com/413/City-Council",
      lookup_url: "https://www.cityofdenton.com/DocumentCenter/View/4843/All-City-Council-Voter-Districts-PDF",
      lookup_label: "City Council District Map",
      offices: [{ office: "City of Denton Elections", url: "https://www.cityofdenton.com/421/Elections" }],
      county_lookup_url: "https://www.dentoncounty.gov/216/Precinct-1-Map",
      county_elections_url: "https://www.votedenton.gov/",
    }],
  };
  const officesDoc = {
    local_offices: {
      "4819972": {
        kind: "place",
        fips: "4819972",
        slug: "denton",
        name: "City of Denton",
        lookup_url: "https://www.cityofdenton.com/DocumentCenter/View/4843/All-City-Council-Voter-Districts-PDF",
        lookup_label: "City Council District Map",
        offices: [{ office: "City of Denton Elections", url: "https://www.cityofdenton.com/421/Elections" }],
      },
    },
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of Denton");
  assert.match(rendered, /City Council District Map/);
  assert.match(rendered, /City of Denton Elections/);
  assert.doesNotMatch(rendered, /dentoncounty\.gov|votedenton\.gov/);
  assert.doesNotMatch(rendered, /county lookup|county elections/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a McAllen official profile does not render Hidalgo County links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-mcallen-mayor",
      name: "Mayor Example",
      office: "Mayor of McAllen",
      jurisdiction: "mcallen",
      place_fips: "4845384",
      source_url: "https://mcallen.net/departments/commission",
      lookup_url: "https://www.mcallen.net/images/default-source/city-commission/electiondistrictsall.png?sfvrsn=2",
      lookup_label: "City Commission District Map",
      offices: [{ office: "City of McAllen City Secretary / Elections", url: "https://mcallen.net/departments/secretary/city-elections" }],
      hidalgo_lookup_url: "https://www.hidalgocounty.us/487/Maps",
      hidalgo_elections_url: "https://www.hidalgocounty.us/105/Elections-Department",
    }],
  };
  const officesDoc = {
    local_offices: {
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
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of McAllen");
  assert.match(rendered, /City Commission District Map/);
  assert.match(rendered, /City of McAllen City Secretary \/ Elections/);
  assert.doesNotMatch(rendered, /hidalgocounty\.us/);
  assert.doesNotMatch(rendered, /hidalgo lookup|hidalgo elections/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Sugar Land official profile does not render Fort Bend County links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-sugar-land-mayor",
      name: "Mayor Example",
      office: "Mayor of Sugar Land",
      jurisdiction: "sugar-land",
      place_fips: "4870808",
      source_url: "https://www.sugarlandtx.gov/160/Mayor-City-Council",
      lookup_url: "https://www.sugarlandtx.gov/1714/Know-Your-District",
      lookup_label: "Know Your District",
      offices: [{ office: "City of Sugar Land City Clerk / Elections", url: "https://www.sugarlandtx.gov/101/City-Clerk" }],
      fort_bend_lookup_url: "https://www.fortbendcountytx.gov/government/departments/commissioners-court/current-redistricting-boundaries-adopted-jan-1-2026",
      fort_bend_elections_url: "https://www.fortbendcountytx.gov/government/departments/elections-voter-registration",
    }],
  };
  const officesDoc = {
    local_offices: {
      "4870808": {
        kind: "place",
        fips: "4870808",
        slug: "sugar-land",
        name: "City of Sugar Land",
        lookup_url: "https://www.sugarlandtx.gov/1714/Know-Your-District",
        lookup_label: "Know Your District",
        offices: [{ office: "City of Sugar Land City Clerk / Elections", url: "https://www.sugarlandtx.gov/101/City-Clerk" }],
      },
    },
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of Sugar Land");
  assert.match(rendered, /Know Your District/);
  assert.match(rendered, /City of Sugar Land City Clerk \/ Elections/);
  assert.doesNotMatch(rendered, /fortbendcountytx\.gov/);
  assert.doesNotMatch(rendered, /fort bend lookup|fort bend elections/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Conroe official profile does not render Montgomery County links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-conroe-mayor",
      name: "Mayor Example",
      office: "Mayor of Conroe",
      jurisdiction: "conroe",
      place_fips: "4816432",
      source_url: "https://www.cityofconroe.org/government/index.php",
      lookup_url: "https://www.cityofconroe.org/services/geographic_information_system/interactive_maps/index.php",
      lookup_label: "Interactive Maps",
      offices: [{ office: "City of Conroe Elections", url: "https://www.cityofconroe.org/government/elections.php" }],
      montgomery_lookup_url: "https://gis.mctx.org/",
      montgomery_elections_url: "https://elections.mctx.org/",
    }],
  };
  const officesDoc = {
    local_offices: {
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
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of Conroe");
  assert.match(rendered, /Interactive Maps/);
  assert.match(rendered, /City of Conroe Elections/);
  assert.doesNotMatch(rendered, /mctx\.org/);
  assert.doesNotMatch(rendered, /montgomery lookup|montgomery elections/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Round Rock official profile does not render Williamson County links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-round-rock-mayor",
      name: "Mayor Example",
      office: "Mayor of Round Rock",
      jurisdiction: "round-rock",
      place_fips: "4863500",
      source_url: "https://www.roundrocktexas.gov/city-about-round-rock/city-council/city-council-members/",
      lookup_url: "https://www.roundrocktexas.gov/city-about-round-rock/city-council/",
      lookup_label: "Round Rock City Council",
      offices: [{ office: "City of Round Rock Elections", url: "https://www.roundrocktexas.gov/city-departments/administration/city-clerk/elections-elecciones/" }],
      williamson_lookup_url: "https://www.wilcotx.gov/190/Maps",
      williamson_elections_url: "https://www.wilcotx.gov/elections",
    }],
  };
  const officesDoc = {
    local_offices: {
      "4863500": {
        kind: "place",
        fips: "4863500",
        slug: "round-rock",
        name: "City of Round Rock",
        lookup_url: "https://www.roundrocktexas.gov/city-about-round-rock/city-council/",
        lookup_label: "Round Rock City Council",
        offices: [{ office: "City of Round Rock Elections", url: "https://www.roundrocktexas.gov/city-departments/administration/city-clerk/elections-elecciones/" }],
      },
    },
  };
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of Round Rock");
  assert.match(rendered, /Round Rock City Council/);
  assert.match(rendered, /City of Round Rock Elections/);
  assert.doesNotMatch(rendered, /wilcotx\.gov/);
  assert.doesNotMatch(rendered, /williamson lookup|williamson elections/i);
  assert.ok(decorated.profile_links.every((link) => link.label !== link.label.toLowerCase()));
});

test("a Brownsville official profile does not render Cameron County links or raw field labels", () => {
  const localDoc = {
    officials: [{
      slug: "tx-brownsville-mayor",
      name: "Mayor Example",
      office: "Mayor of Brownsville",
      jurisdiction: "brownsville",
      place_fips: "4810768",
      source_url: "https://www.brownsvilletx.gov/807/City-Commission",
      lookup_url: "https://www.brownsvilletx.gov/808/Electoral-District-Map",
      lookup_label: "Electoral District Map",
      offices: [{ office: "City of Brownsville Elections", url: "https://www.brownsvilletx.gov/2458/Elections-Resources" }],
      cameron_lookup_url: "https://www.cameroncountytx.gov/elections/index.php/maps/",
      cameron_elections_url: "https://www.cameroncountytx.gov/elections/",
    }],
  };
  const officesDoc = {
    local_offices: {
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
  const decorated = decorateLocalOfficial(localDoc.officials[0], localDoc, officesDoc);
  const rendered = renderedProfileLinks(decorated);
  assert.equal(decorated.jurisdiction_name, "City of Brownsville");
  assert.match(rendered, /Electoral District Map/);
  assert.match(rendered, /City of Brownsville Elections/);
  assert.doesNotMatch(rendered, /cameroncountytx\.gov/);
  assert.doesNotMatch(rendered, /cameron lookup|cameron elections/i);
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
