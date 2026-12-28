import fs from "node:fs";
import path from "node:path";
import { decorateLocalOfficial } from "./geo-lookup.mjs";
import { portraitThumbFor } from "./handheld.mjs";
import { verifiedPortraitSrc } from "./official-image.mjs";

const SITE = path.join(process.cwd(), "data", "build", "site");
const CURATED_OFFICES = path.join(process.cwd(), "data", "geo", "election-offices.json");

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; }
}

function profileForSlug(slug) {
  if (!slug || process.env.POLITIDEX_DATA === "0") return null;
  return readJson(path.join(SITE, "profiles", slug + ".json"));
}

function peopleBySlug() {
  const people = readJson(path.join(SITE, "people.json"));
  return new Map(((people && people.people) || []).filter((person) => person && person.slug).map((person) => [person.slug, person]));
}

/** Attach a verified portrait thumbnail, dropping any unverified image URL already on the row. */
export function withVerifiedPortrait(row, people) {
  if (!row) return row;
  const person = (people && row.slug && people.get(row.slug)) || row;
  const slug = row.incumbent_slug || row.slug || (person && person.slug) || null;
  const bioguide = row.bioguide || (person && person.bioguide) || null;
  const resolved = portraitThumbFor(bioguide, profileForSlug(slug), slug);
  const incoming = verifiedPortraitSrc(row.portrait);
  const src = (resolved && resolved.src) || incoming;
  const next = { ...row };
  if (src) next.portrait = { src };
  else delete next.portrait;
  return next;
}

export function zipDistricts() {
  if (process.env.POLITIDEX_DATA === "0") return null;
  return readJson(path.join(SITE, "geo", "zip-districts.json"));
}

export function electionOffices() {
  return readJson(path.join(SITE, "election-offices.json")) || readJson(CURATED_OFFICES);
}

export function candidatesSnapshot() {
  if (process.env.POLITIDEX_DATA === "0") return null;
  const doc = readJson(path.join(SITE, "candidates.json"));
  if (!doc) return null;
  const people = peopleBySlug();
  return { ...doc, candidates: ((doc.candidates) || []).map((row) => withVerifiedPortrait(row, people)) };
}

export function candidateBySlug(slug) {
  const doc = candidatesSnapshot();
  const rows = (doc && doc.candidates) || [];
  return rows.find((row) => row.slug === slug) || null;
}

export function candidateSlugs() {
  const doc = candidatesSnapshot();
  return ((doc && doc.candidates) || []).filter((row) => !row.incumbent_slug).map((row) => row.slug);
}

export function stateLegislatorsSnapshot() {
  if (process.env.POLITIDEX_DATA === "0") return null;
  const doc = readJson(path.join(SITE, "state-legislators.json"));
  if (!doc) return null;
  const people = peopleBySlug();
  return { ...doc, legislators: ((doc.legislators) || []).map((row) => withVerifiedPortrait(row, people)) };
}

export function stateLegislatorBySlug(slug) {
  const doc = stateLegislatorsSnapshot();
  const rows = (doc && doc.legislators) || [];
  return rows.find((row) => row.slug === slug) || null;
}

export function stateLegislatorSlugs() {
  const doc = stateLegislatorsSnapshot();
  return ((doc && doc.legislators) || []).map((row) => row.slug);
}

export function localOfficialsSnapshot() {
  if (process.env.POLITIDEX_DATA === "0") return null;
  const doc = readJson(path.join(SITE, "local-officials.json"));
  if (!doc) return null;
  const people = peopleBySlug();
  return { ...doc, officials: ((doc.officials) || []).map((row) => withVerifiedPortrait(row, people)) };
}

export function localOfficialBySlug(slug) {
  const doc = localOfficialsSnapshot();
  const rows = (doc && doc.officials) || [];
  const row = rows.find((item) => item.slug === slug) || null;
  if (!row) return null;
  return decorateLocalOfficial(row, doc, electionOffices());
}

export function localOfficialSlugs() {
  const doc = localOfficialsSnapshot();
  return ((doc && doc.officials) || []).map((row) => row.slug);
}

export function rosterSnapshot() {
  if (process.env.POLITIDEX_DATA === "0") return { members: [] };
  const people = readJson(path.join(SITE, "people.json"));
  const members = ((people && people.people) || [])
    .filter((person) => person && (person.chamber === "house" || person.chamber === "senate"))
    .map((person) => withVerifiedPortrait({
      slug: person.slug,
      name: person.name,
      chamber: person.chamber,
      state: person.state,
      district: person.district,
      party: person.party,
      bioguide: person.bioguide || null,
      source_url: person.bioguide
        ? "https://bioguide.congress.gov/search/bio/" + String(person.bioguide).toUpperCase()
        : (person.chamber === "senate" ? "https://www.senate.gov/senators/" : "https://www.house.gov/representatives/"),
    }));
  return { members };
}
