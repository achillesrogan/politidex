/** Verified roles held before government service. Missing rows stay omitted. */

import fs from "node:fs";
import path from "node:path";

export const BEFORE_GOVERNMENT_HEADING = "Before Government";
export const PRIOR_ROLES_HEADING = "Prior Roles";

const OFFICIAL_HOST = /(^|\.)((congress\.gov)|(senate\.gov)|(house\.gov)|(whitehouse\.gov)|(gov))$/i;

function text(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function officialHttps(url) {
  try {
    const parsed = new URL(String(url || ""));
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    if (host === "bioguide.congress.gov" || host.endsWith(".gov") || OFFICIAL_HOST.test(host)) return parsed.href;
    return null;
  } catch {
    return null;
  }
}

function claimReady(claim) {
  return Boolean(claim && claim.status === "verified" && claim.source_url && claim.retrieved_at && claim.excerpt);
}

function rowFrom(item, claims) {
  if (!item || typeof item !== "object") return null;
  const description = text(item.text || item.description || item.role || item.title);
  if (!description) return null;
  const claim = item.claim && claims ? claims[item.claim] : null;
  if (item.claim && claims && !claimReady(claim)) return null;
  const href = officialHttps((claim && claim.source_url) || item.href || item.source_url);
  const retrieved = text((claim && claim.retrieved_at) || item.retrieved_at || item.retrieved);
  if (!href || !retrieved) return null;
  const start = text(item.start || item.startYear || item.start_year);
  const end = text(item.end || item.endYear || item.end_year);
  const dates = start && end ? start + "–" + end : start || end || "";
  return {
    text: dates ? description + " (" + dates + ")" : description,
    href,
    retrieved_at: retrieved,
    source_name: text((claim && claim.source_name) || item.source_name) || "Official record",
    claim: item.claim || null,
  };
}

function collect(list, claims) {
  const rows = [];
  for (const item of list || []) {
    const row = rowFrom(item, claims);
    if (row) rows.push(row);
  }
  return rows;
}

function readPriorFile() {
  try {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "career", "prior-roles.json"), "utf8"));
  } catch {
    return null;
  }
}

function congressMember(bioguide) {
  if (!bioguide) return null;
  try {
    const doc = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "career", "congress.json"), "utf8"));
    return (doc.members && doc.members[bioguide]) || null;
  } catch {
    return null;
  }
}

export function priorRolesFromSources({ bioguide, slug, profile, careerMember, claims, file } = {}) {
  const seen = new Set();
  const rows = [];
  const buckets = [
    collect(profile && (profile.prior_roles || profile.before_government || profile.priorRoles), claims),
    collect((careerMember || congressMember(bioguide) || {}).prior_roles || (careerMember || congressMember(bioguide) || {}).before_government, claims),
    collect(file && file.members && bioguide && file.members[bioguide], claims),
    collect(file && file.executives && slug && file.executives[slug], claims),
  ];
  for (const bucket of buckets) {
    for (const row of bucket) {
      const key = row.text + "|" + row.href;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(row);
    }
  }
  return rows;
}

export function priorRolesFor({ bioguide, slug, profile, careerMember, claims } = {}) {
  return priorRolesFromSources({
    bioguide,
    slug,
    profile,
    careerMember,
    claims,
    file: readPriorFile(),
  });
}

export function countOfficialsWithPriorRoles({ congressMembers, profiles, people, claims, file } = {}) {
  const slugs = new Set();
  const members = congressMembers || {};
  for (const [bioguide, member] of Object.entries(members)) {
    const person = (people || []).find((row) => row && row.bioguide === bioguide);
    const profile = person && profiles ? profiles[person.bioguide] || profiles[person.slug] : null;
    if (priorRolesFromSources({ bioguide, slug: person && person.slug, profile, careerMember: member, claims, file }).length) {
      slugs.add((person && person.slug) || bioguide);
    }
  }
  for (const person of people || []) {
    if (!person || person.kind !== "executive") continue;
    const profile = profiles ? profiles[person.slug] || profiles["exec-" + person.slug] : null;
    if (priorRolesFromSources({ slug: person.slug, profile, claims, file }).length) slugs.add(person.slug);
  }
  return slugs.size;
}
