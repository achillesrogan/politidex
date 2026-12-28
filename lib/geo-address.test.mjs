import assert from "node:assert/strict";
import test from "node:test";
import {
  ADDRESS_LOOKUP_CACHE_CONTROL,
  ADDRESS_MAX_LENGTH,
  censusGeocoderUrl,
  emptyAddressLookup,
  extractZipFromText,
  parseCensusGeocoderResponse,
  parseCongressionalDistrictNumber,
  validateAddressInput,
} from "./geo-address.mjs";
import {
  ADDRESS_NEED_ZIP_NOTE,
  ADDRESS_PRIVACY_NOTE,
  ADDRESS_ZIP_FALLBACK_NOTE,
  addressLeaked,
  classifySearchInput,
  lookupByResolvedAddress,
} from "./geo-lookup.mjs";

const houstonMatch = {
  result: {
    addressMatches: [
      {
        matchedAddress: "901 BAGBY ST, HOUSTON, TX, 77002",
        addressComponents: { zip: "77002", city: "HOUSTON", state: "TX" },
        geographies: {
          States: [{ STATE: "48", STUSAB: "TX", GEOID: "48" }],
          Counties: [{ STATE: "48", COUNTY: "201", GEOID: "48201", NAME: "Harris County" }],
          "Incorporated Places": [{ STATE: "48", PLACE: "35000", GEOID: "4835000", NAME: "Houston city" }],
          "120th Congressional Districts": [{ STATE: "48", CD120: "18", BASENAME: "18" }],
          "2026 State Legislative Districts - Upper": [{ STATE: "48", SLDU: "013", BASENAME: "13" }],
          "2026 State Legislative Districts - Lower": [{ STATE: "48", SLDL: "147", BASENAME: "147" }],
        },
      },
    ],
  },
};

const atLargeMatch = {
  result: {
    addressMatches: [
      {
        addressComponents: { zip: "82001", state: "WY" },
        geographies: {
          States: [{ STATE: "56", STUSAB: "WY" }],
          Counties: [{ STATE: "56", COUNTY: "021", GEOID: "56021", NAME: "Laramie County" }],
          "Incorporated Places": [{ STATE: "56", PLACE: "13900", GEOID: "5613900", NAME: "Cheyenne city" }],
          "119th Congressional Districts": [{ STATE: "56", CD119: "00", NAME: "Congressional District (at Large)" }],
          "State Legislative Districts - Upper": [{ SLDU: "008" }],
          "State Legislative Districts - Lower": [{ SLDL: "011" }],
        },
      },
    ],
  },
};

const unincorporatedMatch = {
  result: {
    addressMatches: [
      {
        addressComponents: { zip: "20233", state: "MD" },
        geographies: {
          States: [{ STATE: "24", STUSAB: "MD" }],
          Counties: [{ STATE: "24", COUNTY: "033", GEOID: "24033", NAME: "Prince George's County" }],
          "Census Designated Places": [{ STATE: "24", PLACE: "75725", GEOID: "2475725", NAME: "Suitland CDP" }],
          "120th Congressional Districts": [{ CD120: "04" }],
          "2026 State Legislative Districts - Upper": [{ SLDU: "024" }],
          "2026 State Legislative Districts - Lower": [{ SLDL: "024" }],
        },
      },
    ],
  },
};

test("main-bar classifier separates ZIP, street address, and official name", () => {
  assert.equal(classifySearchInput("77008").kind, "zip");
  assert.equal(classifySearchInput("77008-1234").zip, "77008");
  assert.equal(classifySearchInput("  85033  ").kind, "zip");
  assert.equal(classifySearchInput("Ted Cruz").kind, "name");
  assert.equal(classifySearchInput("Ada Lovelace").kind, "name");
  const whiteHouse = classifySearchInput("1600 Pennsylvania Ave NW, Washington, DC 20500");
  assert.equal(whiteHouse.kind, "address");
  assert.equal(whiteHouse.zip, "20500");
  const houston = classifySearchInput("123 Main St, Houston, TX 77008");
  assert.equal(houston.kind, "address");
  assert.equal(houston.zip, "77008");
  assert.equal(classifySearchInput("901 Bagby St Houston TX").kind, "address");
});

test("Census parser reads a normal district, at-large 00/98, unincorporated place, and no match", () => {
  const houston = parseCensusGeocoderResponse(houstonMatch);
  assert.equal(houston.matched, true);
  assert.equal(houston.stateFips, "48");
  assert.equal(houston.stateCode, "TX");
  assert.equal(houston.congressionalDistrict, "TX-18");
  assert.equal(houston.stateSenateDistrict, "13");
  assert.equal(houston.stateHouseDistrict, "147");
  assert.equal(houston.countyFips, "48201");
  assert.equal(houston.countyName, "Harris County");
  assert.equal(houston.placeFips, "4835000");
  assert.equal(houston.placeName, "Houston city");
  assert.equal(houston.zip, "77002");
  assert.equal(houston.source, "U.S. Census Bureau Geocoder");
  assert.equal(JSON.stringify(houston).includes("BAGBY"), false);
  assert.equal(JSON.stringify(houston).includes("901"), false);

  const atLarge = parseCensusGeocoderResponse(atLargeMatch);
  assert.equal(atLarge.congressionalDistrict, "WY-00");
  assert.equal(parseCongressionalDistrictNumber(atLarge.congressionalDistrict), 0);
  assert.equal(atLarge.stateSenateDistrict, "8");
  assert.equal(atLarge.stateHouseDistrict, "11");

  const dc = parseCensusGeocoderResponse({
    result: {
      addressMatches: [{
        addressComponents: { zip: "20500", state: "DC" },
        geographies: {
          States: [{ STATE: "11", STUSAB: "DC" }],
          Counties: [{ GEOID: "11001", NAME: "District of Columbia", COUNTY: "001", STATE: "11" }],
          "Incorporated Places": [{ GEOID: "1150000", PLACE: "50000", STATE: "11", NAME: "Washington city" }],
          "119th Congressional Districts": [{ CD119: "98", NAME: "Delegate District (at Large)" }],
          "2026 State Legislative Districts - Upper": [{ SLDU: "002", NAME: "Ward 2" }],
        },
      }],
    },
  });
  assert.equal(dc.congressionalDistrict, "DC-98");
  assert.equal(dc.stateHouseDistrict, null);
  assert.equal(dc.placeFips, "1150000");

  const unincorporated = parseCensusGeocoderResponse(unincorporatedMatch, "20233");
  assert.equal(unincorporated.matched, true);
  assert.equal(unincorporated.placeFips, null);
  assert.equal(unincorporated.placeName, null);
  assert.equal(unincorporated.countyFips, "24033");
  assert.equal(unincorporated.congressionalDistrict, "MD-4");

  const missing = parseCensusGeocoderResponse({ result: { addressMatches: [] } }, "77008");
  assert.deepEqual(missing, emptyAddressLookup("77008"));
  assert.equal(missing.matched, false);
  assert.equal(missing.zip, "77008");
});

test("narrowed address lookup keeps one federal district and exact local FIPS", () => {
  const geo = parseCensusGeocoderResponse(houstonMatch);
  const narrowed = lookupByResolvedAddress(geo, {
    roster: {
      members: [
        { slug: "sen-a", chamber: "senate", state: "TX", district: null, name: "Senator A" },
        { slug: "sen-b", chamber: "senate", state: "TX", district: null, name: "Senator B" },
        { slug: "house-18", chamber: "house", state: "TX", district: 18, name: "House Eighteen" },
        { slug: "house-7", chamber: "house", state: "TX", district: 7, name: "House Seven" },
      ],
    },
    localOfficials: {
      jurisdictions: {
        "48201": { fips: "48201", slug: "harris", kind: "county", name: "Harris County" },
        "4835000": { fips: "4835000", slug: "houston", kind: "place", name: "Houston city" },
      },
      officials: [
        { slug: "tx-harris-county-judge", name: "County Judge", jurisdiction: "harris", county_fips: "48201" },
        { slug: "tx-houston-mayor", name: "Mayor", jurisdiction: "houston", place_fips: "4835000" },
        { slug: "other-city", name: "Other", jurisdiction: "austin", place_fips: "4805000" },
      ],
    },
    offices: { offices: { TX: { office: "Texas SOS" } } },
    candidates: [
      { slug: "fec-h18", office: "House", state: "TX", district: 18 },
      { slug: "fec-h7", office: "House", state: "TX", district: 7 },
      { slug: "fec-s", office: "Senate", state: "TX", district: null },
    ],
  });
  assert.equal(narrowed.matched, true);
  assert.deepEqual(narrowed.districts.map((row) => row.label), ["TX-18"]);
  assert.deepEqual(narrowed.federal.house.map((row) => row.slug), ["house-18"]);
  assert.deepEqual(narrowed.federal.senate.map((row) => row.slug), ["sen-a", "sen-b"]);
  assert.equal(narrowed.sldu[0].district, 13);
  assert.equal(narrowed.sldl[0].district, 147);
  assert.deepEqual(narrowed.local.map((row) => row.fips).sort(), ["48201", "4835000"]);
  assert.equal(narrowed.local.find((row) => row.fips === "4835000").officials[0].slug, "tx-houston-mayor");
  assert.deepEqual(narrowed.candidates.map((row) => row.slug).sort(), ["fec-h18", "fec-s"]);
  assert.equal(narrowed.split, false);
});

test("address validation, ZIP fallback helpers, and privacy notes stay generic", () => {
  assert.equal(validateAddressInput("").ok, false);
  assert.equal(validateAddressInput("77008").ok, false);
  assert.equal(validateAddressInput("x".repeat(ADDRESS_MAX_LENGTH + 1)).ok, false);
  assert.equal(validateAddressInput("123 Main\nSt").ok, false);
  assert.equal(validateAddressInput("123 Main St, Houston, TX 77008\n").ok, false);
  assert.equal(validateAddressInput("  123 Main St, Houston, TX 77008  ").ok, true);
  assert.equal(extractZipFromText("123 Main St, Houston, TX 77008"), "77008");
  const url = censusGeocoderUrl("123 Main St, Houston, TX 77008");
  assert.match(url, /^https:\/\/geocoding\.geo\.census\.gov\/geocoder\/geographies\/onelineaddress\?/);
  assert.match(url, /benchmark=Public_AR_Current/);
  assert.match(url, /vintage=Current_Current/);
  assert.match(url, /format=json/);
  assert.equal(ADDRESS_LOOKUP_CACHE_CONTROL, "private, no-store");
  assert.match(ADDRESS_PRIVACY_NOTE, /never stored or logged/);
  assert.match(ADDRESS_ZIP_FALLBACK_NOTE, /ZIP-wide districts/);
  assert.match(ADDRESS_NEED_ZIP_NOTE, /5-digit ZIP/);
  assert.equal(addressLeaked("https://www.politidex.icu/?q=123%20Main%20St", "123 Main St"), true);
  assert.equal(addressLeaked("https://www.politidex.icu/", "123 Main St"), false);
});
