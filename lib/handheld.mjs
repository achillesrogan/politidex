/** Handheld catalog built from production profile files and the career compilation. Missing fields stay null. */
import fs from "node:fs";
import path from "node:path";
import { careerFor } from "./career-record.mjs";
import { priorRolesFor } from "./prior-roles.mjs";
import { memberUrl } from "./career-public.mjs";

export { committeeColor, committeeSubjectGroup, committeeKey, COMMITTEE_SUBJECT_GROUPS } from "./committee-subjects.mjs";

export const SEGMENTS = 12;
export const CONTACTS = { editor: "editor@politidex.icu", corrections: "corrections@politidex.icu" };
export const CONNECTION_NOTE = "A connection documents a fact. It is not, by itself, evidence of coordination, influence, or wrongdoing.";
export const BAR_NOTE = "Bar length: relative to the largest value among current members. Not a score or rank.";

export function segmentsFilled(value, max) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || !max) return 0;
  return Math.max(1, Math.min(SEGMENTS, Math.round((amount / max) * SEGMENTS)));
}

function lastName(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  return parts[parts.length - 1] || "";
}

export function compareMembers(a, b) {
  const state = String(a.stateName || a.state || "").localeCompare(String(b.stateName || b.state || ""));
  if (state) return state;
  const rank = (member) => (member.chamber === "senate" ? 0 : member.chamber === "house" ? 1 : 2);
  const chamber = rank(a) - rank(b);
  if (chamber) return chamber;
  const name = lastName(a.name).localeCompare(lastName(b.name));
  if (name) return name;
  return String(a.name).localeCompare(String(b.name));
}

const EXECUTIVE_OFFICE_ORDER = [
  "President of the United States",
  "Vice President of the United States",
  "Secretary of State",
  "Secretary of the Treasury",
  "Secretary of Defense",
  "Secretary of War",
  "Attorney General",
  "Secretary of the Interior",
  "Secretary of Agriculture",
  "Secretary of Commerce",
  "Secretary of Labor",
  "Secretary of Health and Human Services",
  "Secretary of Housing and Urban Development",
  "Secretary of Transportation",
  "Secretary of Energy",
  "Secretary of Education",
  "Secretary of Veterans Affairs",
  "Secretary of Homeland Security",
  "Director of the Office of Management and Budget",
  "United States Trade Representative",
  "Director of National Intelligence",
  "Director of the Central Intelligence Agency",
  "Administrator of the Environmental Protection Agency",
  "Administrator of the Small Business Administration",
];

export function executiveOfficeRank(role) {
  const index = EXECUTIVE_OFFICE_ORDER.indexOf(String(role || "").trim());
  return index < 0 ? EXECUTIVE_OFFICE_ORDER.length : index;
}

export function compareExecutives(a, b) {
  const office = executiveOfficeRank(a.role) - executiveOfficeRank(b.role);
  if (office) return office;
  const role = String(a.role || "").localeCompare(String(b.role || ""));
  if (role) return role;
  const name = lastName(a.name).localeCompare(lastName(b.name));
  if (name) return name;
  return String(a.name).localeCompare(String(b.name));
}

export function assignNumbers(members) {
  const congress = members.filter((member) => member.kind === "congress" || member.chamber === "senate" || member.chamber === "house");
  const executives = members.filter((member) => isExecutive(member));
  const numbers = new Map();
  congress.slice().sort(compareMembers).forEach((member, index) => {
    const n = index + 1;
    numbers.set(member.slug, { number: n, numberLabel: String(n).padStart(3, "0"), series: "congress" });
  });
  executives.slice().sort(compareExecutives).forEach((member, index) => {
    const n = index + 1;
    numbers.set(member.slug, { number: n, numberLabel: "E-" + String(n).padStart(2, "0"), series: "executive" });
  });
  return numbers;
}

export function catalogSort(a, b) {
  const series = (row) => (isExecutive(row.person) ? 1 : 0);
  const group = series(a) - series(b);
  if (group) return group;
  const numbered = (a.number || 100000) - (b.number || 100000);
  if (numbered) return numbered;
  return isExecutive(a.person) ? compareExecutives(a.person, b.person) : compareMembers(a.person, b.person);
}

function finite(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function statMaxima(rows) {
  const max = { terms: 0, bills: 0, committees: 0, receipts: 0, pac: 0, cosponsored: 0 };
  for (const row of rows) {
    const terms = finite(row.terms);
    const bills = finite(row.bills);
    const committees = finite(row.committees);
    const receipts = finite(row.receipts);
    const pac = finite(row.pac);
    const cosponsored = finite(row.cosponsored);
    if (terms != null) max.terms = Math.max(max.terms, terms);
    if (bills != null) max.bills = Math.max(max.bills, bills);
    if (committees != null) max.committees = Math.max(max.committees, committees);
    if (receipts != null) max.receipts = Math.max(max.receipts, receipts);
    if (pac != null) max.pac = Math.max(max.pac, pac);
    if (cosponsored != null) max.cosponsored = Math.max(max.cosponsored, cosponsored);
  }
  return max;
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; }
}

function siteFile(rel) {
  return path.join(process.cwd(), "data", "build", "site", rel);
}

function claimOk(claims, id) {
  const claim = id && claims[id];
  return Boolean(claim && claim.status === "verified" && claim.source_url && claim.retrieved_at && claim.excerpt);
}

function moneyRow(profile, label, claims) {
  const row = (profile && profile.money || []).find((item) => item && item.label === label && claimOk(claims, item.claim));
  if (!row) return null;
  return { value: finite(row.value), claim: row.claim };
}

export function committeeLabel(row) {
  const name = row && row.name;
  if (typeof name !== "string") return "";
  return name.trim();
}

export function listedCommittees(rows, withClaim) {
  const listed = [];
  for (const row of rows || []) {
    const name = committeeLabel(row);
    if (!name) continue;
    const item = { name, role: (row && row.role) || "Member" };
    if (withClaim) item.claim = row.claim;
    listed.push(item);
  }
  return listed;
}

export const ALL_COMMITTEES = "all";

export function committeeFilterOptions(cards) {
  const names = new Set();
  for (const card of cards || []) {
    for (const item of listedCommittees(card && card.committees)) names.add(item.name);
  }
  return [
    { value: ALL_COMMITTEES, label: "All committees" },
    ...[...names].sort().map((name) => ({ value: name, label: name })),
  ];
}

export function memberStats(person, profile, career, claims) {
  const committees = [];
  for (const row of (profile && profile.committees) || []) {
    const name = committeeLabel(row);
    if (!name || !claimOk(claims, row.claim)) continue;
    committees.push({ ...row, name });
  }
  const receipts = moneyRow(profile, "Total receipts", claims);
  const pac = moneyRow(profile, "Contributions from other political committees (PACs)", claims);
  return {
    terms: career && Array.isArray(career.terms) ? career.terms.length : null,
    bills: career && Number.isInteger(career.sponsoredBillCount) ? career.sponsoredBillCount : null,
    committees: committees.length ? committees.length : null,
    receipts: receipts ? receipts.value : null,
    pac: pac ? pac.value : null,
    cosponsored: null,
    committeeRows: committees,
    receiptsClaim: receipts && receipts.claim,
    pacClaim: pac && pac.claim,
  };
}

let catalogCache = null;

export function loadCatalog() {
  if (catalogCache) return catalogCache;
  if (process.env.POLITIDEX_DATA === "0") {
    catalogCache = { members: [], maxima: statMaxima([]), total: 0, claims: {} };
    return catalogCache;
  }
  const peopleDoc = readJson(siteFile("people.json"));
  const claimsDoc = readJson(siteFile("claims.json"));
  const claims = (claimsDoc && claimsDoc.claims) || {};
  const people = (peopleDoc && peopleDoc.people) || [];
  const listed = [];
  for (const person of people) {
    const profile = readJson(siteFile(path.join("profiles", person.slug + ".json")));
    const office = profile && profile.facts && profile.facts[0];
    if (!office || !claimOk(claims, office.claim)) continue;
    const career = person.bioguide ? careerFor(person.bioguide) : null;
    const stats = memberStats(person, profile, career, claims);
    listed.push({ person, profile, career, stats });
  }
  const numbers = assignNumbers(listed.map((row) => row.person));
  const maxima = statMaxima(listed.filter((row) => row.person.kind === "congress" || row.person.chamber === "senate" || row.person.chamber === "house").map((row) => row.stats));
  const members = listed.map((row) => {
    const id = numbers.get(row.person.slug) || { number: null, numberLabel: null, series: null };
    return { ...row, ...id };
  }).sort(catalogSort);
  catalogCache = { members, maxima, total: members.length, claims };
  return catalogCache;
}

export function withCatalog(catalog, run) {
  const previous = catalogCache;
  catalogCache = catalog;
  try {
    return run();
  } finally {
    catalogCache = previous;
  }
}

export function senateClassOf(person) {
  const raw = person && (person.senateClass ?? person.senate_class ?? person.class);
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 && value <= 3 ? value : null;
}

export function regionLine(person) {
  if (!person.stateName && !person.state) return null;
  const state = person.stateName || person.state;
  if (person.chamber === "house" && person.district != null) {
    return person.district === 0 ? state + " at-large" : state + "-" + person.district;
  }
  if (person.chamber === "senate") {
    const senateClass = senateClassOf(person);
    return senateClass ? state + " · Class " + senateClass : state;
  }
  return state;
}

export function categoryLine(person) {
  if (person.role) return person.role;
  return null;
}

export function officeLine(person) {
  const role = person.role || null;
  if (person.kind === "executive" || person.chamber === "executive") {
    return ["Executive", role].filter(Boolean).join(" · ") || "Executive";
  }
  const chamber = person.chamber === "senate" ? "Senate" : person.chamber === "house" ? "House" : null;
  return [chamber, role].filter(Boolean).join(" · ") || null;
}

export function stripHtml(value) {
  return String(value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export function cleanAttribution(value) {
  return stripHtml(value).replace(/\s+About this object\s*$/i, "").trim();
}

export function formatStatDisplay(raw, kind) {
  if (raw == null || !Number.isFinite(Number(raw))) return null;
  const amount = Number(raw);
  if (kind === "usd") return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  if (kind === "terms") return amount.toLocaleString("en-US") + (amount === 1 ? " term" : " terms");
  return amount.toLocaleString("en-US");
}

export function isExecutive(person) {
  return Boolean(person && (person.kind === "executive" || person.chamber === "executive"));
}

function verifiedFact(profile, claims, label) {
  const row = ((profile && profile.facts) || []).find((item) => item && item.label === label && claimOk(claims, item.claim));
  if (!row || row.value == null || row.value === "") return null;
  return { value: String(row.value), claim: row.claim };
}

const EXECUTIVE_IMAGE_HOSTS = [
  "whitehouse.gov",
  "usda.gov",
  "energy.gov",
  "interior.gov",
  "doi.gov",
  "va.gov",
  "commerce.gov",
  "ustr.gov",
  "dni.gov",
  "odni.gov",
  "cia.gov",
  "dol.gov",
  "sba.gov",
  "epa.gov",
  "ed.gov",
  "state.gov",
  "dhs.gov",
  "defense.gov",
  "war.gov",
  "hhs.gov",
  "treasury.gov",
  "hud.gov",
  "transportation.gov",
  "dot.gov",
  "justice.gov",
  "omb.gov",
];

export function officialImageUrl(url) {
  try {
    const parsed = new URL(String(url));
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    if (parsed.protocol !== "https:") return false;
    if (host === "congress.gov" || host.endsWith(".congress.gov")) return true;
    return EXECUTIVE_IMAGE_HOSTS.some((allowed) => host === allowed || host.endsWith("." + allowed));
  } catch {
    return false;
  }
}

export function congressImageUrl(url) {
  try {
    const parsed = new URL(String(url));
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    return parsed.protocol === "https:" && (host === "congress.gov" || host.endsWith(".congress.gov"));
  } catch {
    return false;
  }
}

export function portraitFromDepiction(depiction, retrieved) {
  if (!depiction || !officialImageUrl(depiction.imageUrl)) return null;
  const sourceUrl = officialImageUrl(depiction.sourceUrl) ? depiction.sourceUrl : null;
  return {
    src: depiction.imageUrl,
    attribution: cleanAttribution(depiction.attribution) || (congressImageUrl(depiction.imageUrl) ? "Official congressional depiction" : "Official portrait"),
    retrieved: retrieved || null,
    sourceUrl,
  };
}

let portraitsCache = null;

function loadPortraitsDoc() {
  if (!portraitsCache) portraitsCache = readJson(path.join(process.cwd(), "data", "portraits.json")) || {};
  return portraitsCache;
}

export function portraitFor(bioguide, profile, slug) {
  const stored = profile && profile.portrait;
  if (stored && stored.imageUrl) {
    const fromProfile = portraitFromDepiction(stored, stored.retrieved_at || stored.retrievedAt || null);
    if (fromProfile) return fromProfile;
  }
  const doc = loadPortraitsDoc();
  const byBioguide = doc.portraits || doc;
  if (bioguide && byBioguide[bioguide]) {
    const fromMap = portraitFromDepiction(byBioguide[bioguide], byBioguide[bioguide].retrieved_at || byBioguide[bioguide].retrievedAt || null);
    if (fromMap) return fromMap;
  }
  const bySlug = doc.executives || {};
  if (slug && bySlug[slug]) {
    const fromExec = portraitFromDepiction(bySlug[slug], bySlug[slug].retrieved_at || bySlug[slug].retrievedAt || null);
    if (fromExec) return fromExec;
  }
  if (!bioguide) return null;
  const raw = readJson(path.join(process.cwd(), "data", "raw", "congress", "member", bioguide + ".json"));
  const member = raw && (raw.member || raw);
  if (!member) return null;
  return portraitFromDepiction(member.depiction, raw._retrieved_at || null);
}

export function indexCards() {
  return loadCatalog().members.map((row) => ({
    slug: row.person.slug,
    numberLabel: row.numberLabel,
    name: row.person.name,
    party: row.person.party,
    kind: row.person.kind,
    chamber: row.person.chamber,
    state: row.person.state,
    region: regionLine(row.person),
    category: categoryLine(row.person),
    office: officeLine(row.person),
    portrait: portraitFor(row.person.bioguide, row.profile, row.person.slug),
    committees: listedCommittees(row.stats.committeeRows),
  }));
}

export const TEASER_FIELDS = Object.freeze([
  "name",
  "portrait",
  "office",
  "party",
  "state",
  "district",
  "committees",
  "terms",
  "receipts",
]);

const DEEP_FIELDS = Object.freeze(["givers", "bills", "career", "posts", "note", "maxima"]);

export function teaserFieldList() {
  return TEASER_FIELDS;
}

function memberBySlug(slug) {
  const catalog = loadCatalog();
  const index = catalog.members.findIndex((row) => row.person.slug === slug);
  if (index < 0) return null;
  return { catalog, index, row: catalog.members[index] };
}

function citedValue(fact) {
  if (!fact) return null;
  return { value: fact.value, claim: fact.claim };
}

function termsFact(row, href, retrieved) {
  if (isExecutive(row.person)) return { applicable: false, display: null, claim: null, source: null, retrieved: null };
  const count = row.stats.terms;
  if (!Number.isInteger(count) || !href || !retrieved) return null;
  return {
    value: count,
    display: formatStatDisplay(count, "terms"),
    claim: null,
    source: href,
    retrieved,
  };
}

function receiptsFact(row) {
  const amount = row.stats.receipts;
  const claim = row.stats.receiptsClaim;
  if (amount == null || !claim) return null;
  return { value: amount, display: formatStatDisplay(amount, "usd"), claim, source: null, retrieved: null };
}

export function teaserFor(slug) {
  const found = memberBySlug(slug);
  if (!found) return null;
  const { row } = found;
  const href = row.person.bioguide ? memberUrl(row.person.bioguide) : null;
  const retrieved = row.career && row.career.terms[0] ? row.career.terms[0].retrieved_at : null;
  const office = citedValue(verifiedFact(row.profile, found.catalog.claims, "Office"));
  const portrait = portraitFor(row.person.bioguide, row.profile, row.person.slug);
  const values = {
    name: office ? { value: row.person.name, claim: office.claim } : null,
    portrait: portrait ? { ...portrait, source: portrait.sourceUrl || portrait.src } : null,
    office,
    party: citedValue(verifiedFact(row.profile, found.catalog.claims, "Party")),
    state: citedValue(verifiedFact(row.profile, found.catalog.claims, "State")),
    district: citedValue(verifiedFact(row.profile, found.catalog.claims, "District")),
    committees: listedCommittees(row.stats.committeeRows, true),
    terms: termsFact(row, href, retrieved),
    receipts: receiptsFact(row),
  };
  return {
    slug: row.person.slug,
    numberLabel: row.numberLabel,
    name: row.person.name,
    chamber: row.person.chamber,
    bioguide: row.person.bioguide,
    memberHref: href,
    fields: TEASER_FIELDS,
    values,
  };
}

function careerNote(person, career) {
  if (!career || !career.terms.length) return null;
  const current = career.terms[career.terms.length - 1];
  const prior = career.terms.length > 1 ? " Earlier congressional terms are listed under Path." : "";
  return person.name + " — " + current.text + prior;
}

export function entryDeep(slug) {
  const found = memberBySlug(slug);
  if (!found) return null;
  const { catalog, index, row } = found;
  const prev = catalog.members[(index - 1 + catalog.members.length) % catalog.members.length];
  const next = catalog.members[(index + 1) % catalog.members.length];
  const href = row.person.bioguide ? memberUrl(row.person.bioguide) : null;
  const retrieved = row.career && row.career.terms[0] ? row.career.terms[0].retrieved_at : null;
  const executive = isExecutive(row.person);
  const bills = ((row.profile && row.profile.bills) || []).filter((bill) => claimOk(catalog.claims, bill.claim)).map((bill) => ({
    claim: bill.claim,
    label: bill.label,
    title: bill.title || null,
    date: bill.date || null,
    url: bill.url || null,
  }));
  const givers = ((row.profile && row.profile.pacs) || []).filter((pac) => claimOk(catalog.claims, pac.claim)).map((pac) => ({
    claim: pac.claim,
    name: pac.name,
    amount: pac.largest,
    count: pac.count,
    url: pac.url || null,
  }));
  const stats = executive
    ? executiveFacts(row, catalog.claims)
    : [
      stat("Terms in Congress", row.stats.terms, catalog.maxima.terms, "terms", null, href, retrieved, "Each recorded congressional term is counted once.", true),
      stat("Bills and resolutions sponsored", row.stats.bills, catalog.maxima.bills, null, null, href, retrieved, "Amendments are not included.", true),
      ...(row.stats.committees == null ? [] : [stat("Current full-committee assignments", row.stats.committees, catalog.maxima.committees, null, row.stats.committeeRows[0] && row.stats.committeeRows[0].claim, null, null, "Subcommittees are omitted.", true)]),
      stat("Total receipts, 2025–26 cycle", row.stats.receipts, catalog.maxima.receipts, "usd", row.stats.receiptsClaim, null, null, "", true),
      stat("Contributions from other political committees, 2025–26 cycle", row.stats.pac, catalog.maxima.pac, "usd", row.stats.pacClaim, null, null, "This is the official aggregate, not a sum of the givers list.", true),
      ...(row.stats.cosponsored == null ? [] : [stat("Cosponsored bills and resolutions", row.stats.cosponsored, catalog.maxima.cosponsored, null, null, href, retrieved, "A single Congress.gov cosponsored total is not stored on the production profile.", true)]),
    ].filter((item) => item.display != null || item.applicable !== false);
  return {
    slug: row.person.slug,
    kind: executive ? "executive" : "congress",
    chamber: row.person.chamber,
    role: row.person.role || null,
    party: row.person.party,
    category: categoryLine(row.person),
    office: officeLine(row.person),
    region: regionLine(row.person),
    posts: executive ? [] : listedCommittees(row.stats.committeeRows, true),
    stats,
    maxima: catalog.maxima,
    career: executive
      ? (priorRolesFor({ slug: row.person.slug, profile: row.profile, claims: catalog.claims }).length
        ? { terms: [], priorRoles: priorRolesFor({ slug: row.person.slug, profile: row.profile, claims: catalog.claims }) }
        : null)
      : row.career
        ? { ...row.career, priorRoles: priorRolesFor({ bioguide: row.person.bioguide, slug: row.person.slug, profile: row.profile, claims: catalog.claims }) }
        : row.career,
    bills: executive ? [] : bills,
    givers: executive ? [] : givers,
    note: executive ? executiveNote(row) : careerNote(row.person, row.career),
    prev: neighbor(prev),
    next: neighbor(next),
    total: catalog.total,
    slugs: catalog.members.map((item) => item.person.slug),
  };
}

function executiveFacts(row, claims) {
  const facts = [];
  const office = verifiedFact(row.profile, claims, "Office");
  if (office) facts.push({ label: "Office", display: office.value, raw: null, max: 0, claim: office.claim, source: null, retrieved: null, note: "", applicable: true });
  facts.push({ label: "Branch", display: "Executive", raw: null, max: 0, claim: office ? office.claim : null, source: null, retrieved: null, note: "", applicable: true });
  if (row.person.role && (!office || row.person.role !== office.value)) {
    facts.push({ label: "Role", display: row.person.role, raw: null, max: 0, claim: office ? office.claim : null, source: null, retrieved: null, note: "", applicable: true });
  }
  return facts;
}

function executiveNote(row) {
  const office = row.person.role || (row.profile && row.profile.facts && row.profile.facts[0] && row.profile.facts[0].value) || null;
  if (!office) return null;
  return row.person.name + " holds the office of " + office + ".";
}

export function entryFor(slug) {
  const teaser = teaserFor(slug);
  const deep = entryDeep(slug);
  if (!teaser || !deep) return null;
  return {
    slug: teaser.slug,
    numberLabel: teaser.numberLabel,
    name: teaser.name,
    party: deep.party,
    chamber: teaser.chamber,
    bioguide: teaser.bioguide,
    memberHref: teaser.memberHref,
    category: deep.category,
    office: deep.office,
    region: deep.region,
    citations: {
      office: teaser.values.office,
      party: teaser.values.party,
      state: teaser.values.state,
      district: teaser.values.district,
    },
    portrait: teaser.values.portrait,
    committees: teaser.values.committees,
    stats: deep.stats,
    career: deep.career,
    bills: deep.bills,
    givers: deep.givers,
    note: deep.note,
    prev: deep.prev,
    next: deep.next,
    total: deep.total,
    slugs: deep.slugs,
  };
}

export { DEEP_FIELDS };

function neighbor(row) {
  if (!row) return null;
  return { slug: row.person.slug, numberLabel: row.numberLabel, name: row.person.name };
}

function stat(label, raw, max, kind, claim, source, retrieved, note, applicable) {
  if (applicable === false) {
    return { label, display: null, raw: null, max, claim: null, source: null, retrieved: null, note, applicable: false };
  }
  const display = formatStatDisplay(raw, kind);
  return { label, display, raw: display == null ? null : Number(raw), max, claim: claim || null, source: source || null, retrieved: retrieved || null, note, applicable: true };
}
