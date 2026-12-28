/** Browser-side ZIP lookup helpers. The ZIP never belongs in a URL or query string. */

import { officialInitials, verifiedPortraitSrc } from "./official-image.mjs";
import {
  extractZipFromText,
  fiveDigitZip,
  parseCongressionalDistrictNumber,
} from "./geo-address.mjs";

export { officialInitials, verifiedPortraitSrc };
export { extractZipFromText, fiveDigitZip };
export const ZIP_STORAGE_KEY = "politidex.zip";
let pendingMainSearch = "";
export function setPendingMainSearch(value) {
  pendingMainSearch = String(value || "");
  if (typeof window !== "undefined") window.dispatchEvent(new Event("politidex:main-search"));
}
export function takePendingMainSearch() {
  const value = pendingMainSearch;
  pendingMainSearch = "";
  return value;
}
export const SEARCH_PLACEHOLDER = "Name, 5-digit ZIP, or street address";
export const ADDRESS_PRIVACY_NOTE = "Pinpointed via the U.S. Census Bureau Geocoder — your address is never stored or logged by Politidex.";
export const ADDRESS_ZIP_FALLBACK_NOTE = "Exact street-level narrowing wasn't available, so ZIP-wide districts are shown instead.";
export const ADDRESS_NEED_ZIP_NOTE = "No Census match for that address. Add a 5-digit ZIP to look up ZIP-wide districts.";

const ZIP_ONLY = /^\d{5}(?:-\d{4})?$/;
const STATE_ABBR = /\b(?:A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b/i;
const STREET_START = /^\d+[A-Za-z]?(?:\s*[-/]\s*\d+[A-Za-z]?)?\s+[A-Za-z0-9]/;

export function normalizeZip(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 5);
  return digits.length === 5 ? digits : "";
}

export function lookupZip(snapshot, zip) {
  const code = normalizeZip(zip);
  if (!code || !snapshot || !snapshot.zips) return null;
  return snapshot.zips[code] || null;
}

export function districtLabel(row) {
  if (!row) return "";
  if (row.label) return row.label;
  if (!row.district) return row.state + " at-large";
  return row.state + "-" + row.district;
}

export function sldLabel(row, chamber) {
  if (!row) return "";
  if (row.label) return row.label;
  const prefix = chamber === "sldu" || row.chamber === "sldu" ? "SD" : "HD";
  return row.state + "-" + prefix + "-" + row.district;
}

export function texasDistricts(entry) {
  const sldu = ((entry && entry.sldu) || []).filter((row) => row.state === "TX");
  const sldl = ((entry && entry.sldl) || []).filter((row) => row.state === "TX");
  return { sldu, sldl, texas: sldu.length + sldl.length > 0 };
}

export function matchStateLegislator(index, chamber, district) {
  const rows = (index && index.legislators) || [];
  const wanted = chamber === "sldu" || chamber === "senate" || chamber === "upper" ? "senate" : "house";
  return rows.find((row) => row.chamber === wanted && Number(row.district) === Number(district)) || null;
}

export function vacantStateSeat(index, chamber, district) {
  const key = chamber === "sldu" || chamber === "senate" || chamber === "upper" ? "sldu" : "sldl";
  const vacant = ((index && index.vacant) || {})[key] || [];
  return vacant.map(Number).includes(Number(district));
}

export function matchRoster(roster, district) {
  const members = (roster && roster.members) || [];
  const state = district && district.state;
  const number = district ? Number(district.district) : null;
  const house = members.filter((row) => row.chamber === "house" && row.state === state && sameDistrict(row.district, number));
  const senate = members.filter((row) => row.chamber === "senate" && row.state === state);
  return { house, senate };
}

export function uniqueOfficials(rows) {
  const seen = new Set();
  const out = [];
  for (const row of rows || []) {
    const key = row && row.slug;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

export function federalOfficialsForZip(roster, districts) {
  const senate = [];
  const house = [];
  for (const district of districts || []) {
    const matched = matchRoster(roster, district);
    for (const member of matched.senate) senate.push(member);
    for (const member of matched.house) {
      house.push({ ...member, matched_district: district });
    }
  }
  return { senate: uniqueOfficials(senate), house: uniqueOfficials(house) };
}

export function sameDistrict(stored, wanted) {
  const a = stored == null || stored === "" ? 0 : Number(stored);
  const b = wanted == null || wanted === "" ? 0 : Number(wanted);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  if (a === b) return true;
  return (a === 0 || a === 98) && (b === 0 || b === 98);
}

export function matchCandidates(snapshot, districts) {
  const rows = (snapshot && snapshot.candidates) || [];
  const states = new Set((districts || []).map((row) => row.state));
  return rows.filter((row) => {
    if (!states.has(row.state) && row.office !== "President") return false;
    if (row.office === "Senate") return states.has(row.state);
    if (row.office === "House") {
      return (districts || []).some((district) => district.state === row.state && sameDistrict(row.district, district.district));
    }
    return false;
  });
}

export function officeFor(officesDoc, state) {
  return officesDoc && officesDoc.offices ? officesDoc.offices[state] || null : null;
}

export function localPilotPlaces(entry) {
  const counties = (entry && entry.counties) || [];
  const places = (entry && entry.places) || [];
  return { counties, places, local: counties.length + places.length > 0 };
}

export function localOfficeFor(officesDoc, fips) {
  if (!officesDoc || !officesDoc.local_offices || fips == null || fips === "") return null;
  return officesDoc.local_offices[String(fips)] || null;
}

export function officialFips(row) {
  if (!row) return "";
  if (row.fips) return String(row.fips);
  if (row.county_fips) return String(row.county_fips);
  if (row.place_fips) return String(row.place_fips);
  return "";
}

function upsertJurisdiction(registry, fips, patch) {
  const key = String(fips || "");
  if (!key) return;
  const current = registry[key] || { fips: key };
  const next = { ...current };
  for (const [field, value] of Object.entries(patch || {})) {
    if (value == null || value === "") continue;
    if (Array.isArray(value) && !value.length && Array.isArray(next[field]) && next[field].length) continue;
    next[field] = value;
  }
  next.fips = key;
  if (!next.kind) next.kind = key.length === 7 ? "place" : "county";
  registry[key] = next;
}

export function localJurisdictionRegistry(localDoc, officesDoc) {
  const registry = {};
  const jurisdictions = (localDoc && localDoc.jurisdictions) || {};
  for (const [key, row] of Object.entries(jurisdictions)) {
    const fips = String((row && row.fips) || (/^\d+$/.test(key) ? key : "") || "");
    if (!fips) continue;
    upsertJurisdiction(registry, fips, {
      ...(row || {}),
      slug: (row && (row.slug || row.jurisdiction)) || (!/^\d+$/.test(key) ? key : undefined),
    });
  }
  const localOffices = (officesDoc && officesDoc.local_offices) || {};
  for (const [key, row] of Object.entries(localOffices)) {
    const fips = String((row && row.fips) || key);
    upsertJurisdiction(registry, fips, row || {});
  }
  for (const official of (localDoc && localDoc.officials) || []) {
    const fips = officialFips(official);
    if (!fips) continue;
    upsertJurisdiction(registry, fips, {
      slug: official.jurisdiction || undefined,
      state: official.state || undefined,
      name: official.jurisdiction_name || undefined,
      kind: official.jurisdiction_kind || (official.county_fips ? "county" : official.place_fips ? "place" : undefined),
    });
  }
  return registry;
}

export function officialJurisdictionFips(row, registry) {
  const direct = officialFips(row);
  if (direct) return direct;
  const slug = row && row.jurisdiction;
  if (!slug) return "";
  if (/^\d+$/.test(String(slug))) return String(slug);
  const entries = registry ? Object.values(registry) : [];
  const hit = entries.find((meta) => meta && (meta.slug === slug || meta.jurisdiction === slug));
  return hit ? String(hit.fips) : "";
}

export function matchLocalOfficials(index, scope) {
  const rows = (index && index.officials) || [];
  if (!scope) return rows;
  const wanted = String(scope);
  const registry = localJurisdictionRegistry(index, null);
  return rows.filter((row) => {
    if (row.jurisdiction === wanted || row.scope === wanted) return true;
    if (officialFips(row) === wanted) return true;
    return officialJurisdictionFips(row, registry) === wanted;
  });
}

function geoShareRows(entry) {
  const counties = ((entry && entry.counties) || []).map((row) => ({ ...row, kind: "county" }));
  const places = ((entry && entry.places) || []).map((row) => ({ ...row, kind: "place" }));
  return counties.concat(places);
}

export function matchLocalJurisdictions(entry, localDoc, officesDoc) {
  const registry = localJurisdictionRegistry(localDoc, officesDoc);
  const officials = (localDoc && localDoc.officials) || [];
  const matched = [];
  for (const row of geoShareRows(entry)) {
    const fips = String(row.fips || "");
    const meta = registry[fips];
    if (!fips || !meta) continue;
    const slug = meta.slug || meta.jurisdiction || "";
    matched.push({
      fips,
      kind: meta.kind || row.kind,
      name: meta.name || row.name || fips,
      slug,
      state: meta.state || "",
      land_share: row.land_share,
      lookup_url: meta.lookup_url || "",
      lookup_label: meta.lookup_label || "",
      lookup_heading: meta.lookup_heading || "",
      split_note: meta.split_note || "",
      offices: meta.offices || [],
      list_class: slug ? "zip-local-list zip-" + slug + "-list" : "zip-local-list",
      officials: officials.filter((official) => officialJurisdictionFips(official, registry) === fips),
    });
  }
  return matched;
}

export function localSectionHeading(localDoc) {
  const pilot = localDoc && localDoc.pilot;
  return pilot ? "Local Officials & Elections (" + pilot + " Pilot)" : "Local Officials & Elections";
}

function labelForJurisdictionUrl(url, meta, official) {
  if (!url) return "";
  if (url === (meta.lookup_url || official.lookup_url)) {
    return meta.lookup_label || official.lookup_label || "";
  }
  for (const office of [...(meta.offices || []), ...(official.offices || [])]) {
    if (office && office.url === url) return office.office || "";
  }
  return "";
}

function jurisdictionUrlPrefix(official) {
  const slug = official && official.jurisdiction;
  return slug ? String(slug) + "_" : "";
}

export function decorateLocalOfficial(official, localDoc, officesDoc) {
  if (!official) return null;
  const registry = localJurisdictionRegistry(localDoc, officesDoc);
  const fips = officialJurisdictionFips(official, registry);
  const meta = (fips && registry[fips]) || {};
  const links = [];
  const seen = new Set();
  const allowedUrls = new Set();
  function remember(url) {
    if (url) allowedUrls.add(url);
  }
  function addLink(label, url) {
    if (!url || seen.has(url)) return;
    const text = String(label || "").trim();
    if (!text || text === text.toLowerCase()) return;
    seen.add(url);
    links.push({ label: text, url });
  }
  remember(meta.lookup_url || official.lookup_url);
  for (const office of [...(meta.offices || []), ...(official.offices || [])]) {
    remember(office && office.url);
  }
  const lookupLabel = meta.lookup_label || official.lookup_label || ((meta.name || official.jurisdiction_name) ? (meta.name || official.jurisdiction_name) + " lookup" : "Official lookup");
  addLink(lookupLabel, meta.lookup_url || official.lookup_url);
  for (const office of meta.offices || official.offices || []) {
    addLink(office.office, office.url);
  }
  const prefix = jurisdictionUrlPrefix(official);
  const fallbackLabel = official.jurisdiction_name || meta.name || "Official link";
  for (const [key, value] of Object.entries(official)) {
    if (!key.endsWith("_url") || key === "source_url" || key === "roster_url") continue;
    if (typeof value !== "string") continue;
    const scoped = prefix && key.startsWith(prefix);
    if (!scoped && !allowedUrls.has(value)) continue;
    addLink(labelForJurisdictionUrl(value, meta, official) || fallbackLabel, value);
  }
  return {
    ...official,
    fips: fips || official.fips,
    jurisdiction_name: official.jurisdiction_name || meta.name || "",
    jurisdiction_kind: official.jurisdiction_kind || meta.kind || "",
    lookup_url: official.lookup_url || meta.lookup_url || "",
    offices: official.offices || meta.offices || [],
    profile_links: links,
    pilot: (localDoc && localDoc.pilot) || official.pilot || "",
  };
}

export function zipLeaked(url, zip) {
  const code = normalizeZip(zip);
  if (!code) return false;
  return String(url || "").includes(code);
}

export function addressLeaked(url, address) {
  const text = String(address || "").trim();
  if (!text) return false;
  const haystack = String(url || "");
  if (haystack.includes(text)) return true;
  try {
    if (haystack.includes(encodeURIComponent(text))) return true;
  } catch { /* ignore malformed */ }
  const compact = text.replace(/\s+/g, "+");
  return compact !== text && haystack.includes(compact);
}

/** Classify a main-bar query as a 5-digit ZIP, a street address, or an official name. */
export function classifySearchInput(value) {
  const text = String(value || "").trim();
  if (!text) return { kind: "empty", zip: "", address: "", name: "" };
  if (ZIP_ONLY.test(text)) {
    return { kind: "zip", zip: fiveDigitZip(text), address: "", name: "" };
  }
  if (looksLikeStreetAddress(text)) {
    return { kind: "address", zip: extractZipFromText(text), address: text, name: "" };
  }
  return { kind: "name", zip: "", address: "", name: text };
}

function looksLikeStreetAddress(value) {
  const text = String(value || "").trim();
  if (!STREET_START.test(text) || !/[A-Za-z]/.test(text)) return false;
  if (extractZipFromText(text)) return true;
  if (text.includes(",")) return true;
  if (STATE_ABBR.test(text)) return true;
  return text.split(/\s+/).filter(Boolean).length >= 3;
}

function districtRow(state, district, label) {
  if (!state || district == null || district === "") return null;
  const number = Number(district);
  if (!Number.isFinite(number)) return null;
  return { state, district: number, label: label || undefined };
}

/** Narrow Federal, State, and Local officials from an exact Census address geography. */
export function lookupByResolvedAddress(geo, snapshots) {
  const empty = {
    matched: false,
    districts: [],
    sldu: [],
    sldl: [],
    counties: [],
    places: [],
    split: false,
    federal: { senate: [], house: [] },
    local: [],
    candidates: [],
  };
  if (!geo || !geo.matched || !geo.stateCode) return empty;
  const docs = snapshots || {};
  const districtNumber = parseCongressionalDistrictNumber(geo.congressionalDistrict);
  const districts = districtNumber == null
    ? []
    : [{ state: geo.stateCode, district: districtNumber, label: geo.congressionalDistrict }];
  const sldu = [];
  const sldl = [];
  const senate = districtRow(geo.stateCode, geo.stateSenateDistrict, geo.stateSenateDistrict ? geo.stateCode + "-SD-" + geo.stateSenateDistrict : "");
  const house = districtRow(geo.stateCode, geo.stateHouseDistrict, geo.stateHouseDistrict ? geo.stateCode + "-HD-" + geo.stateHouseDistrict : "");
  if (senate) sldu.push(senate);
  if (house) sldl.push(house);
  const counties = geo.countyFips ? [{ fips: String(geo.countyFips), name: geo.countyName || String(geo.countyFips) }] : [];
  const places = geo.placeFips ? [{ fips: String(geo.placeFips), name: geo.placeName || String(geo.placeFips) }] : [];
  const federal = federalOfficialsForZip(docs.roster, districts);
  const local = matchLocalJurisdictions({ counties, places }, docs.localOfficials, docs.offices);
  const candidates = matchCandidates({ candidates: docs.candidates || [] }, districts);
  return {
    matched: true,
    districts,
    sldu,
    sldl,
    counties,
    places,
    split: false,
    federal,
    local,
    candidates,
    zip: geo.zip || null,
    stateCode: geo.stateCode,
  };
}

/** Keep a ZIP the visitor already typed. Restore a saved ZIP only when the field is still untouched. */
export function zipToKeepAfterLoad({ currentZip, userEdited, savedZip } = {}) {
  if (userEdited) return String(currentZip ?? "");
  const saved = normalizeZip(savedZip);
  if (saved) return saved;
  return String(currentZip ?? "");
}

export function shouldFinishPendingLookup({ pending, ready } = {}) {
  return Boolean(pending) && Boolean(ready);
}
