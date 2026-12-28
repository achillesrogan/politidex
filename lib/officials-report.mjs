/** Pure My Elected Officials Report contract. Framework-free and safe for mobile reuse. */

import {
  districtLabel,
  federalOfficialsForZip,
  matchCandidates,
  matchLocalJurisdictions,
  matchStateLegislator,
  officeFor,
  sldLabel,
  vacantStateSeat,
} from "./geo-lookup.mjs";
import { officialInitials, verifiedPortraitSrc } from "./official-image.mjs";
import { officialGovHref, publicSourceHref } from "./source-href.mjs";

export const OFFICIALS_REPORT_TITLE = "My Elected Officials Report";
export const OFFICIALS_REPORT_CORRECTIONS = "corrections@politidex.icu";
export const OFFICIALS_REPORT_DISCLAIMER =
  "Politidex is an independent, non-government civic field guide. This report is not an official government publication and is not a voter-registration record. Confirm districts and ballot information with the official election office. Facts come from Congress.gov, the U.S. Census Bureau, the FEC, and official state legislature and municipal or county .gov sites. Report an error to corrections@politidex.icu.";

const STREET_FIELD_KEYS = new Set([
  "address",
  "street",
  "streetaddress",
  "street_address",
  "query",
  "rawaddress",
  "raw_address",
  "matchedaddress",
  "matched_address",
]);

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function formatOfficialsReportDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return MONTHS[date.getUTCMonth()] + " " + date.getUTCDate() + ", " + date.getUTCFullYear();
}

export function publicPlaceName(name) {
  return String(name || "")
    .replace(/\s+(city|town|village|CDP|municipality)$/i, "")
    .trim();
}

function isoTimestamp(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date().toISOString();
}

function httpsPrimaryHref(raw) {
  const gov = officialGovHref(raw);
  if (gov) return gov;
  const href = publicSourceHref(raw);
  if (!href) return null;
  try {
    const host = new URL(href).hostname.toLowerCase().replace(/\.$/, "");
    if (host === "congress.gov" || host.endsWith(".congress.gov")) return href;
    if (host === "fec.gov" || host.endsWith(".fec.gov")) return href;
  } catch {
    return null;
  }
  return null;
}

function storedPrimaryHref(raw) {
  return publicSourceHref(raw);
}

function firstSourceUrl(row, fallbacks) {
  const stored = [
    row && row.source_url,
    row && row.congress_gov_url,
    row && row.official_url,
    row && row.website,
    row && row.fec_url,
  ];
  for (const candidate of stored) {
    const href = storedPrimaryHref(candidate) || httpsPrimaryHref(candidate);
    if (href) return href;
  }
  for (const candidate of fallbacks || []) {
    const href = storedPrimaryHref(candidate) || httpsPrimaryHref(candidate);
    if (href) return href;
  }
  return "";
}

function federalFallbackUrl(member) {
  const bioguide = String((member && member.bioguide) || "").trim();
  if (/^[A-Z]\d{6}$/i.test(bioguide)) {
    return "https://bioguide.congress.gov/search/bio/" + bioguide.toUpperCase();
  }
  if (member && member.chamber === "senate") return "https://www.senate.gov/senators/";
  if (member && member.chamber === "house") return "https://www.house.gov/representatives/";
  return "https://www.congress.gov/";
}

function candidateFallbackUrl(row) {
  const id = String((row && (row.fec_id || row.candidate_id)) || "").trim();
  if (/^[A-Z0-9]+$/i.test(id)) return "https://www.fec.gov/data/candidate/" + id.toUpperCase() + "/";
  return "https://www.fec.gov/data/candidates/";
}

function stateFallbackUrl(member) {
  if (member && member.chamber === "senate") return "https://senate.texas.gov/";
  if (member && member.chamber === "house") return "https://house.texas.gov/";
  return "https://wrm.capitol.texas.gov/";
}

function portraitFields(row, name) {
  const src = verifiedPortraitSrc(row && row.portrait);
  return {
    portrait: src,
    initials: officialInitials(name),
  };
}

function partyLabel(value) {
  const text = String(value || "").trim();
  return text || null;
}

function reportOfficial({
  name,
  role,
  office,
  party,
  district,
  jurisdiction,
  slug,
  portraitRow,
  summaryLines,
  sourceUrl,
}) {
  const displayName = String(name || "").trim();
  const profileSlug = String(slug || "").trim();
  const portraits = portraitFields(portraitRow, displayName);
  return {
    name: displayName,
    role: String(role || office || "").trim(),
    office: String(office || role || "").trim(),
    party: partyLabel(party),
    district: district ? String(district) : "",
    jurisdiction: jurisdiction ? String(jurisdiction) : "",
    slug: profileSlug,
    profilePath: profileSlug ? "/p/" + profileSlug : "",
    portrait: portraits.portrait,
    initials: portraits.initials,
    summaryLines: (summaryLines || []).map((line) => String(line || "").trim()).filter(Boolean),
    sourceUrl: sourceUrl || "",
  };
}

function districtList(input) {
  const labels = [];
  const seen = new Set();
  function add(label) {
    const text = String(label || "").trim();
    if (!text || seen.has(text)) return;
    seen.add(text);
    labels.push(text);
  }
  for (const row of input.districts || []) add(districtLabel(row));
  for (const row of input.sldu || []) add("TX Senate " + (row.district != null ? row.district : sldLabel(row, "sldu")));
  for (const row of input.sldl || []) add("TX House " + (row.district != null ? row.district : sldLabel(row, "sldl")));
  return labels;
}

function zipGeographyLabel(input) {
  const parts = [];
  const zip = String(input.zip || "").replace(/\D/g, "").slice(0, 5);
  if (zip.length === 5) parts.push("ZIP " + zip);
  const place = publicPlaceName(((input.places || [])[0] || {}).name);
  const county = String((((input.counties || [])[0] || {}).name) || "").trim();
  const state = ((input.districts || [])[0] || {}).state || input.stateCode || "";
  if (place && state) parts.push(place + ", " + state);
  else if (county && state) parts.push(county + ", " + state);
  else if (state) parts.push(state);
  parts.push(...districtList(input));
  return parts.join(" · ");
}

function addressGeographyLabel(input) {
  const parts = [];
  const place = publicPlaceName(input.placeName || ((input.places || [])[0] || {}).name);
  const county = String(input.countyName || (((input.counties || [])[0] || {}).name) || "").trim();
  const state = input.stateCode || ((input.districts || [])[0] || {}).state || "";
  if (place && state) parts.push(place + ", " + state);
  else if (county && state) parts.push(county + ", " + state);
  else if (state) parts.push(state);
  for (const row of input.districts || []) {
    const label = districtLabel(row);
    if (label) parts.push(label);
  }
  for (const row of input.sldu || []) {
    if (row && row.district != null) parts.push("TX Senate " + row.district);
  }
  for (const row of input.sldl || []) {
    if (row && row.district != null) parts.push("TX House " + row.district);
  }
  return parts.join(" · ");
}

function federalOfficials(input) {
  const federal = federalOfficialsForZip(input.roster, input.districts);
  const rows = [];
  for (const member of federal.senate) {
    const district = member.state || "";
    rows.push(reportOfficial({
      name: member.name,
      role: "U.S. Senator",
      office: "U.S. Senator",
      party: member.party,
      district,
      jurisdiction: member.state || "",
      slug: member.slug,
      portraitRow: member,
      summaryLines: [
        "U.S. Senate · " + (member.state || "United States"),
        "Current officeholder from the stored congressional roster.",
      ],
      sourceUrl: firstSourceUrl(member, [federalFallbackUrl(member)]),
    }));
  }
  for (const member of federal.house) {
    const matched = member.matched_district || {};
    const label = districtLabel(matched);
    const lines = [
      "U.S. House · " + (label || member.state || ""),
      "Current officeholder from the stored congressional roster.",
    ];
    if (matched.share != null && input.mode !== "address") {
      lines.push("ZIP overlap share " + Math.round(Number(matched.share) * 100) + "%.");
    }
    rows.push(reportOfficial({
      name: member.name,
      role: "U.S. Representative",
      office: "U.S. Representative",
      party: member.party,
      district: label,
      jurisdiction: label || member.state || "",
      slug: member.slug,
      portraitRow: member,
      summaryLines: lines,
      sourceUrl: firstSourceUrl(member, [federalFallbackUrl(member)]),
    }));
  }
  return rows;
}

function stateOfficials(input) {
  const rows = [];
  for (const district of input.sldu || []) {
    const member = matchStateLegislator(input.legislators, "sldu", district.district);
    if (!member) {
      if (vacantStateSeat(input.legislators, "sldu", district.district)) continue;
      continue;
    }
    const label = "TX Senate " + district.district;
    rows.push(reportOfficial({
      name: member.name,
      role: "Texas Senate",
      office: member.office || "Texas Senate",
      party: member.party,
      district: label,
      jurisdiction: "Texas",
      slug: member.slug,
      portraitRow: member,
      summaryLines: [
        "Texas Senate · District " + district.district,
        "Current officeholder from the official Texas Senate roster.",
      ],
      sourceUrl: firstSourceUrl(member, [stateFallbackUrl(member)]),
    }));
  }
  for (const district of input.sldl || []) {
    const member = matchStateLegislator(input.legislators, "sldl", district.district);
    if (!member) continue;
    const label = "TX House " + district.district;
    rows.push(reportOfficial({
      name: member.name,
      role: "Texas House",
      office: member.office || "Texas House",
      party: member.party,
      district: label,
      jurisdiction: "Texas",
      slug: member.slug,
      portraitRow: member,
      summaryLines: [
        "Texas House · District " + district.district,
        "Current officeholder from the official Texas House roster.",
      ],
      sourceUrl: firstSourceUrl(member, [stateFallbackUrl(member)]),
    }));
  }
  return rows;
}

function localOfficials(input) {
  const matched = matchLocalJurisdictions(
    { counties: input.counties, places: input.places },
    input.localOfficials,
    input.offices,
  );
  const rows = [];
  for (const jurisdiction of matched) {
    for (const official of jurisdiction.officials || []) {
      const lines = [
        (official.office || "Local office") + " · " + jurisdiction.name,
        "Current officeholder from official " + jurisdiction.name + " records.",
      ];
      if (jurisdiction.land_share != null && input.mode !== "address") {
        lines.push("ZIP overlap share " + Math.round(Number(jurisdiction.land_share) * 100) + "%.");
      }
      rows.push(reportOfficial({
        name: official.name,
        role: official.office || "Local official",
        office: official.office || "Local official",
        party: official.party,
        district: official.district != null ? String(official.district) : "",
        jurisdiction: jurisdiction.name,
        slug: official.slug,
        portraitRow: official,
        summaryLines: lines,
        sourceUrl: firstSourceUrl(official, [jurisdiction.lookup_url, ...(jurisdiction.offices || []).map((office) => office && office.url)]),
      }));
    }
  }
  return rows;
}

function electionOfficeRows(input) {
  const rows = [];
  const seen = new Set();
  function add(entry) {
    const url = storedPrimaryHref(entry && entry.sourceUrl) || httpsPrimaryHref(entry && entry.sourceUrl);
    const name = String((entry && entry.name) || "").trim();
    if (!name || !url || seen.has(url + "|" + name)) return;
    seen.add(url + "|" + name);
    rows.push({
      name,
      role: entry.role || "Election office",
      office: entry.office || name,
      party: null,
      district: entry.district || "",
      jurisdiction: entry.jurisdiction || "",
      slug: "",
      profilePath: "",
      portrait: null,
      initials: officialInitials(name),
      summaryLines: (entry.summaryLines || []).filter(Boolean),
      sourceUrl: url,
    });
  }
  const states = [...new Set((input.districts || []).map((row) => row.state).filter(Boolean))];
  for (const code of states) {
    const office = officeFor(input.offices, code);
    if (!office) continue;
    add({
      name: office.office || ((office.name || code) + " election office"),
      role: "State election office",
      office: office.office || "Election office",
      jurisdiction: office.name || code,
      sourceUrl: office.election_url || office.address_lookup_url || office.source_url,
      summaryLines: [
        (office.name || code) + " election office",
        "Official voting information from the state election office and Vote.gov.",
      ],
    });
    if (office.vote_gov_url) {
      add({
        name: "Vote.gov",
        role: "Federal voting information",
        office: "Vote.gov",
        jurisdiction: "United States",
        sourceUrl: office.vote_gov_url,
        summaryLines: ["Official federal voting information."],
      });
    }
  }
  const matched = matchLocalJurisdictions(
    { counties: input.counties, places: input.places },
    input.localOfficials,
    input.offices,
  );
  for (const jurisdiction of matched) {
    if (jurisdiction.lookup_url) {
      add({
        name: jurisdiction.lookup_label || ("Official " + jurisdiction.name + " district lookup"),
        role: "Local district lookup",
        office: jurisdiction.lookup_heading || "Official district lookup",
        jurisdiction: jurisdiction.name,
        sourceUrl: jurisdiction.lookup_url,
        summaryLines: ["Official " + jurisdiction.name + " district lookup."],
      });
    }
    for (const office of jurisdiction.offices || []) {
      add({
        name: office.office,
        role: "Local election office",
        office: office.office,
        jurisdiction: jurisdiction.name,
        sourceUrl: office.url,
        summaryLines: [jurisdiction.name + " election office."],
      });
    }
  }
  return rows;
}

function candidateOfficials(input) {
  const matched = matchCandidates({ candidates: input.candidates || [] }, input.districts);
  return matched.map((row) => {
    const district = row.state && row.district ? row.state + "-" + row.district : (row.state || "");
    const office = row.office === "Senate" ? "U.S. Senate" : row.office === "House" ? "U.S. House" : (row.office || "Federal office");
    return reportOfficial({
      name: row.name,
      role: (row.election_year ? row.election_year + " " : "") + office + " candidate filing",
      office,
      party: row.party,
      district,
      jurisdiction: district,
      slug: row.incumbent_slug || row.slug,
      portraitRow: row,
      summaryLines: [
        (row.election_year ? row.election_year + " " : "") + office + (district ? " · " + district : ""),
        "FEC candidate-master filing, not certified ballot access.",
      ],
      sourceUrl: firstSourceUrl(row, [candidateFallbackUrl(row)]),
    });
  });
}

function candidateSectionTitle(rows) {
  const years = [...new Set(rows.map((row) => {
    const match = String(row.role || "").match(/\b(20\d{2})\b/);
    return match ? match[1] : "";
  }).filter(Boolean))].sort();
  if (!years.length) return "Federal Candidates";
  if (years.length === 1) return years[0] + " Federal Candidates";
  if (years.length === 2) return years[0] + " and " + years[1] + " Federal Candidates";
  return years.slice(0, -1).join(", ") + ", and " + years[years.length - 1] + " Federal Candidates";
}

function stripStreetFields(value) {
  if (Array.isArray(value)) return value.map(stripStreetFields);
  if (!value || typeof value !== "object") return value;
  const next = {};
  for (const [key, item] of Object.entries(value)) {
    if (STREET_FIELD_KEYS.has(String(key).toLowerCase())) continue;
    next[key] = stripStreetFields(item);
  }
  return next;
}

export function reportContainsStreetAddress(report, address) {
  const text = String(address || "").trim();
  if (!text) return false;
  const haystack = JSON.stringify(report || {});
  if (haystack.includes(text)) return true;
  const compact = text.replace(/\s+/g, " ");
  return compact !== text && haystack.includes(compact);
}

/**
 * Build a print/PDF/mobile-ready officials report from a ZIP lookup
 * or a narrowed street-address lookup. Never copies a raw street address.
 */
export function buildOfficialsReport(rawInput = {}) {
  const input = stripStreetFields(rawInput || {});
  const mode = input.mode === "address" ? "address" : "zip";
  const generatedAt = isoTimestamp(input.generatedAt);
  const zip = String(input.zip || "").replace(/\D/g, "").slice(0, 5);
  const scope = {
    mode,
    geographyLabel: mode === "address" ? addressGeographyLabel(input) : zipGeographyLabel(input),
    districts: districtList(input),
  };
  if (zip.length === 5) scope.zip = zip;

  const federal = federalOfficials({ ...input, mode });
  const state = stateOfficials({ ...input, mode });
  const local = localOfficials({ ...input, mode });
  const electionOffices = electionOfficeRows({ ...input, mode });
  const candidates = candidateOfficials({ ...input, mode });

  const sections = {
    federal,
    state,
    local,
  };
  if (electionOffices.length) sections.electionOffices = electionOffices;
  if (candidates.length) sections.candidates = candidates;

  const coverageNotes = [];
  if (mode === "zip" && input.split) {
    coverageNotes.push("This ZIP overlaps more than one congressional district. Every overlapping district is listed.");
  }
  if (mode === "zip" && input.sldSplit) {
    coverageNotes.push("This ZIP overlaps more than one Texas legislative district. Every overlapping district is listed.");
  }
  if (mode === "address") {
    coverageNotes.push("Districts are narrowed from the resolved public geography. Confirm a residence with the official election office.");
  } else {
    coverageNotes.push("A 5-digit ZIP can overlap more than one district. Confirm a residence with the official election office.");
  }

  return {
    title: OFFICIALS_REPORT_TITLE,
    scope,
    generatedAt,
    generatedAtDisplay: formatOfficialsReportDate(generatedAt),
    sections,
    candidateSectionTitle: candidates.length ? candidateSectionTitle(candidates) : "",
    coverageNotes,
    disclaimer: OFFICIALS_REPORT_DISCLAIMER,
    sources: [
      "Congress.gov",
      "U.S. Census Bureau",
      "FEC",
      "Official state legislature .gov sites",
      "Official municipal and county .gov sites",
      OFFICIALS_REPORT_CORRECTIONS,
    ],
  };
}
