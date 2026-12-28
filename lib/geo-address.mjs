/** Pure U.S. Census Bureau Geocoder helpers. No React, DOM, or Node APIs. */

export const CENSUS_GEOCODER_SOURCE = "U.S. Census Bureau Geocoder";
export const CENSUS_GEOCODER_SOURCE_URL = "https://geocoding.geo.census.gov/";
export const CENSUS_GEOCODER_ENDPOINT = "https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress";
export const CENSUS_BENCHMARK = "Public_AR_Current";
export const CENSUS_VINTAGE = "Current_Current";
export const ADDRESS_LOOKUP_CACHE_CONTROL = "private, no-store";
export const ADDRESS_MAX_LENGTH = 200;
export const ADDRESS_LOOKUP_TIMEOUT_MS = 8000;
export const ADDRESS_LOOKUP_INVALID = { error: "invalid address" };
export const ADDRESS_LOOKUP_UNAVAILABLE = { error: "unavailable" };
export const ADDRESS_LOOKUP_DENIED = { error: "too many requests" };

const STATE_BY_FIPS = {
  "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO", "09": "CT", "10": "DE",
  "11": "DC", "12": "FL", "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN", "19": "IA",
  "20": "KS", "21": "KY", "22": "LA", "23": "ME", "24": "MD", "25": "MA", "26": "MI", "27": "MN",
  "28": "MS", "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH", "34": "NJ", "35": "NM",
  "36": "NY", "37": "NC", "38": "ND", "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI",
  "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA",
  "54": "WV", "55": "WI", "56": "WY", "60": "AS", "66": "GU", "69": "MP", "72": "PR", "78": "VI",
};

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;
const ZIP_ONLY = /^\d{5}(?:-\d{4})?$/;

export function emptyAddressLookup(zip) {
  return {
    matched: false,
    stateFips: null,
    stateCode: null,
    congressionalDistrict: null,
    stateSenateDistrict: null,
    stateHouseDistrict: null,
    countyFips: null,
    countyName: null,
    placeFips: null,
    placeName: null,
    zip: fiveDigitZip(zip) || null,
    source: CENSUS_GEOCODER_SOURCE,
    sourceUrl: CENSUS_GEOCODER_SOURCE_URL,
  };
}

export function fiveDigitZip(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 5);
  return digits.length === 5 ? digits : "";
}

export function extractZipFromText(value) {
  const matches = String(value || "").match(/\b\d{5}(?:-\d{4})?\b/g);
  if (!matches || !matches.length) return "";
  return fiveDigitZip(matches[matches.length - 1]);
}

export function validateAddressInput(value) {
  if (typeof value !== "string") return { ok: false, error: ADDRESS_LOOKUP_INVALID.error };
  if (CONTROL_CHARS.test(value)) return { ok: false, error: ADDRESS_LOOKUP_INVALID.error };
  const address = value.trim();
  if (!address) return { ok: false, error: ADDRESS_LOOKUP_INVALID.error };
  if (address.length > ADDRESS_MAX_LENGTH) return { ok: false, error: ADDRESS_LOOKUP_INVALID.error };
  if (ZIP_ONLY.test(address)) return { ok: false, error: ADDRESS_LOOKUP_INVALID.error };
  return { ok: true, address };
}

export function censusGeocoderUrl(address) {
  const url = new URL(CENSUS_GEOCODER_ENDPOINT);
  url.searchParams.set("address", String(address || ""));
  url.searchParams.set("benchmark", CENSUS_BENCHMARK);
  url.searchParams.set("vintage", CENSUS_VINTAGE);
  url.searchParams.set("format", "json");
  return url.toString();
}

function padDigits(value, length) {
  const digits = String(value || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.padStart(length, "0").slice(-length);
}

function geographyRows(geographies, match) {
  if (!geographies || typeof geographies !== "object") return [];
  for (const [key, rows] of Object.entries(geographies)) {
    if (match(String(key)) && Array.isArray(rows) && rows.length) return rows;
  }
  return [];
}

function firstRow(geographies, match) {
  return geographyRows(geographies, match)[0] || null;
}

function congressionalCode(row) {
  if (!row || typeof row !== "object") return "";
  const sessionKeys = Object.keys(row)
    .filter((key) => /^CD\d+$/i.test(key))
    .sort((a, b) => Number(b.replace(/\D/g, "")) - Number(a.replace(/\D/g, "")));
  for (const key of sessionKeys) {
    const digits = String(row[key] ?? "").replace(/\D/g, "");
    if (digits) return digits.padStart(2, "0").slice(-2);
  }
  const fallback = String(row.CD || "").replace(/\D/g, "");
  if (fallback) return fallback.padStart(2, "0").slice(-2);
  const basename = String(row.BASENAME || "").trim();
  if (/^\d+$/.test(basename)) return basename.padStart(2, "0").slice(-2);
  if (/at large/i.test(String(row.NAME || "") + " " + basename)) return "00";
  return "";
}

function legislativeCode(row, field) {
  if (!row || typeof row !== "object") return "";
  const raw = row[field] != null && row[field] !== "" ? row[field] : row.BASENAME;
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  return String(Number(digits));
}

export function congressionalDistrictLabel(stateCode, code) {
  const state = String(stateCode || "").toUpperCase();
  const digits = String(code || "").replace(/\D/g, "");
  if (!state || !digits) return null;
  if (digits === "00" || digits === "98" || Number(digits) === 0 || Number(digits) === 98) {
    return state + "-" + digits.padStart(2, "0").slice(-2);
  }
  return state + "-" + String(Number(digits));
}

export function parseCongressionalDistrictNumber(label) {
  const text = String(label || "").trim();
  if (!text) return null;
  const match = text.match(/-(\d+)\s*$/);
  const digits = match ? match[1] : text.replace(/\D/g, "");
  if (!digits) return null;
  const number = Number(digits);
  return Number.isFinite(number) ? number : null;
}

function stateFromMatch(match) {
  const geos = (match && match.geographies) || {};
  const stateRow = firstRow(geos, (key) => key === "States");
  const components = (match && match.addressComponents) || {};
  const stateFips = padDigits((stateRow && (stateRow.STATE || stateRow.GEOID)) || "", 2);
  const stateCode = String((stateRow && stateRow.STUSAB) || components.state || STATE_BY_FIPS[stateFips] || "").toUpperCase() || null;
  return {
    stateFips: stateFips || null,
    stateCode: stateCode && stateCode.length === 2 ? stateCode : (STATE_BY_FIPS[stateFips] || null),
  };
}

function countyFromMatch(match, stateFips) {
  const row = firstRow((match && match.geographies) || {}, (key) => key === "Counties");
  if (!row) return { countyFips: null, countyName: null };
  const geoid = padDigits(row.GEOID, 5);
  const composed = stateFips && row.COUNTY ? padDigits(stateFips, 2) + padDigits(row.COUNTY, 3) : "";
  const countyFips = (geoid.length === 5 ? geoid : composed) || null;
  const countyName = String(row.NAME || row.BASENAME || "").trim() || null;
  return { countyFips, countyName };
}

function placeFromMatch(match, stateFips) {
  const row = firstRow((match && match.geographies) || {}, (key) => key === "Incorporated Places");
  if (!row) return { placeFips: null, placeName: null };
  const geoid = padDigits(row.GEOID, 7);
  const composed = stateFips && row.PLACE ? padDigits(stateFips, 2) + padDigits(row.PLACE, 5) : "";
  const placeFips = (geoid.length === 7 ? geoid : composed) || null;
  const placeName = String(row.NAME || row.BASENAME || "").trim() || null;
  return { placeFips, placeName };
}

function zipFromMatch(match, fallbackZip) {
  const components = (match && match.addressComponents) || {};
  return fiveDigitZip(components.zip) || fiveDigitZip(fallbackZip) || extractZipFromText(fallbackZip) || null;
}

/** Parse a Census Geocoder geographies payload into the web-agnostic lookup contract. */
export function parseCensusGeocoderResponse(payload, fallbackZip) {
  const matches = payload && payload.result && Array.isArray(payload.result.addressMatches)
    ? payload.result.addressMatches
    : [];
  const match = matches[0];
  if (!match) return emptyAddressLookup(fallbackZip);
  const { stateFips, stateCode } = stateFromMatch(match);
  const geos = match.geographies || {};
  const congress = firstRow(geos, (key) => /Congressional Districts$/i.test(key));
  const senate = firstRow(geos, (key) => /State Legislative Districts - Upper$/i.test(key));
  const house = firstRow(geos, (key) => /State Legislative Districts - Lower$/i.test(key));
  const county = countyFromMatch(match, stateFips);
  const place = placeFromMatch(match, stateFips);
  const cd = congressionalCode(congress);
  return {
    matched: Boolean(stateCode || stateFips),
    stateFips,
    stateCode,
    congressionalDistrict: congressionalDistrictLabel(stateCode, cd),
    stateSenateDistrict: legislativeCode(senate, "SLDU") || null,
    stateHouseDistrict: legislativeCode(house, "SLDL") || null,
    countyFips: county.countyFips,
    countyName: county.countyName,
    placeFips: place.placeFips,
    placeName: place.placeName,
    zip: zipFromMatch(match, fallbackZip),
    source: CENSUS_GEOCODER_SOURCE,
    sourceUrl: CENSUS_GEOCODER_SOURCE_URL,
  };
}

export function addressLookupHeaders() {
  return {
    "Cache-Control": ADDRESS_LOOKUP_CACHE_CONTROL,
    "X-Robots-Tag": "noindex, nofollow",
  };
}

export function createAddressLookupLimiter({ windowMs = 10 * 60 * 1000, limit = 30 } = {}) {
  const hits = new Map();
  return {
    allow(key, now = Date.now()) {
      const id = String(key || "anon");
      const cutoff = now - windowMs;
      const recent = (hits.get(id) || []).filter((at) => at > cutoff);
      if (recent.length >= limit) {
        hits.set(id, recent);
        return false;
      }
      recent.push(now);
      hits.set(id, recent);
      return true;
    },
  };
}
