import fs from "node:fs";
import path from "node:path";
import { decorateLocalOfficial } from "./geo-lookup.mjs";

const SITE = path.join(process.cwd(), "data", "build", "site");
const CURATED_OFFICES = path.join(process.cwd(), "data", "geo", "election-offices.json");

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; }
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
  return readJson(path.join(SITE, "candidates.json"));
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
  return readJson(path.join(SITE, "state-legislators.json"));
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
  return readJson(path.join(SITE, "local-officials.json"));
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
    .map((person) => ({
      slug: person.slug,
      name: person.name,
      chamber: person.chamber,
      state: person.state,
      district: person.district,
      party: person.party,
    }));
  return { members };
}
