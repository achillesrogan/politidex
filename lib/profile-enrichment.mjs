/** UI-agnostic official-profile enrichment. No React, DOM, Next.js, or HTML. */

import { officialImageUrl, officialInitials, localPortraitPath, verifiedPortraitSrc } from "./official-image.mjs";

export const OFFICE_LEVELS = Object.freeze(["federal", "state", "local"]);
export const MILESTONE_CATEGORIES = Object.freeze([
  "education",
  "career",
  "prior_office",
  "military_service",
  "community",
  "milestone",
]);
export const OFFICIAL_LINK_KINDS = Object.freeze([
  "official_profile",
  "contact",
  "biography",
  "campaign_finance",
  "legislative_record",
  "other",
]);
export const COVERAGE_KEYS = Object.freeze([
  "voting_record",
  "campaign_finance",
  "committees",
  "path_and_background",
]);
export const COVERAGE_STATUSES = Object.freeze(["available", "partial", "not_published"]);
export const PATH_AND_BACKGROUND_HEADING = "Path & Background";
export const MILESTONE_CATEGORY_LABELS = Object.freeze({
  education: "Education",
  career: "Career",
  prior_office: "Prior office",
  military_service: "Military service",
  community: "Community service",
  milestone: "Notable milestones",
});
export const COVERAGE_LABELS = Object.freeze({
  voting_record: "Voting record",
  campaign_finance: "Campaign finance",
  committees: "Committees",
  path_and_background: "Path & Background",
});

const SOCIAL_HOSTS = Object.freeze([
  "facebook.com",
  "x.com",
  "twitter.com",
  "instagram.com",
  "tiktok.com",
  "linkedin.com",
  "youtube.com",
  "youtu.be",
]);

const OFFICIAL_LINK_HOSTS = Object.freeze([
  "texas.gov",
  "house.texas.gov",
  "senate.texas.gov",
  "capitol.texas.gov",
  "lrl.texas.gov",
  "ethics.texas.gov",
  "journals.house.texas.gov",
  "journals.senate.texas.gov",
  "houstontx.gov",
  "harriscountytx.gov",
  "harrisvotes.com",
  "austintexas.gov",
  "traviscountytx.gov",
  "votetravis.gov",
  "fortworthtexas.gov",
  "tarrantcountytx.gov",
  "dallascityhall.com",
  "dallascounty.org",
  "dallascountyvotes.org",
  "sa.gov",
  "sanantonio.gov",
  "bexar.org",
  "elpasotexas.gov",
  "epcounty.com",
  "epcountytx.gov",
  "epcountyvotes.com",
  "epcountyvotestx.gov",
  "collincountytx.gov",
  "plano.gov",
  "dentoncounty.gov",
  "votedenton.gov",
  "cityofdenton.com",
  "hidalgocounty.us",
  "mcallen.net",
  "fortbendcountytx.gov",
  "sugarlandtx.gov",
  "mctx.org",
  "mctxsheriff.org",
  "mctotx.org",
  "mocotreasurer.org",
  "mctxdao.org",
  "cityofconroe.org",
  "wilcotx.gov",
  "roundrocktexas.gov",
  "cameroncountytx.gov",
  "brownsvilletx.gov",
  "smith-county.com",
  "gptx.org",
  "amarillo.gov",
  "killeentexas.gov",
  "kaufmancounty.net",
  "elliscountytx.gov",
  "rockwallcountytexas.com",
  "taylorcounty.texas.gov",
  "randallcounty.gov",
  "huntcounty.net",
  "co.gregg.tx.us",
  "waco-texas.com",
  "cityofmesquite.com",
  "midlandtexas.gov",
  "abilenetx.gov",
  "cstx.gov",
]);

const SHORTENER_HOSTS = Object.freeze([
  "bit.ly",
  "bitly.com",
  "t.co",
  "tinyurl.com",
  "goo.gl",
  "ow.ly",
  "buff.ly",
  "rb.gy",
  "is.gd",
  "tiny.cc",
  "cutt.ly",
  "rebrand.ly",
  "shorturl.at",
  "trib.al",
  "lnkd.in",
  "db.tt",
  "qr.ae",
  "v.gd",
  "soo.gd",
  "s.id",
  "t.ly",
]);

const OFFICIAL_EMAIL_HOSTS = Object.freeze([
  "house.texas.gov",
  "senate.texas.gov",
  "capitol.texas.gov",
  "lrl.texas.gov",
  "texas.gov",
  "houstontx.gov",
  "harriscountytx.gov",
  "austintexas.gov",
  "traviscountytx.gov",
  "fortworthtexas.gov",
  "tarrantcountytx.gov",
  "dallascityhall.com",
  "dallascounty.org",
  "sa.gov",
  "sanantonio.gov",
  "bexar.org",
  "elpasotexas.gov",
  "collincountytx.gov",
  "plano.gov",
  "dentoncounty.gov",
  "cityofdenton.com",
  "hidalgocounty.us",
  "mcallen.net",
  "fortbendcountytx.gov",
  "sugarlandtx.gov",
  "cityofconroe.org",
  "wilcotx.gov",
  "roundrocktexas.gov",
  "cameroncountytx.gov",
  "brownsvilletx.gov",
]);

const PHONE_RE = /(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4})/;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const STREET_RE = /\b\d{1,6}\s+[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,4}\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Way|Court|Ct|Circle|Cir|Place|Pl|Terrace|Ter|Parkway|Pkwy)\b\.?/i;
const ISO_DATE_RE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
const HTML_RE = /<\/?[a-z][\s\S]*>/i;

function text(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function hostOf(url) {
  try {
    return new URL(String(url)).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return "";
  }
}

function hostAllowed(host, allowed) {
  return allowed.some((item) => host === item || host.endsWith("." + item));
}

export function isShortenerHost(host) {
  const name = String(host || "").toLowerCase().replace(/\.$/, "");
  return SHORTENER_HOSTS.some((item) => name === item || name.endsWith("." + item));
}

export function isSocialHost(host) {
  const name = String(host || "").toLowerCase().replace(/\.$/, "");
  return SOCIAL_HOSTS.some((item) => name === item || name.endsWith("." + item));
}

export function officialLinkUrl(raw) {
  const href = citedHttpsUrl(raw);
  if (!href) return null;
  const host = hostOf(href);
  if (!host || isSocialHost(host)) return null;
  if (host === "gov" || host.endsWith(".gov") || host.endsWith(".gov.mp") || host.endsWith(".us")) return href;
  return hostAllowed(host, OFFICIAL_LINK_HOSTS) ? href : null;
}

function officeMentionsPlace(body, value) {
  const needle = text(value);
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(?:^|[^A-Za-z0-9])" + escaped + "(?:$|[^A-Za-z0-9])", "i").test(text(body));
}

export function formatDistrictOrPlace(value, body, label = "District") {
  const raw = text(value);
  if (!raw) return "";
  if (officeMentionsPlace(body, raw)) return "";
  if (/^(district|precinct|place|position)\b/i.test(raw)) return raw;
  const prefix = text(label) || "District";
  return prefix + " " + raw;
}

function districtLabelFor(official) {
  if (!official || typeof official !== "object") return "District";
  if (official.precinct != null && official.precinct !== "") return "Precinct";
  if (official.position != null && official.position !== "") return "Position";
  if (official.scope === "place" || official.place != null) return "Place";
  return "District";
}

export function isIsoDate(value) {
  const raw = text(value);
  const match = raw.match(ISO_DATE_RE);
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1600 || year > 2200) return false;
  if (!match[2]) return true;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return false;
  if (!match[3]) return true;
  const day = Number(match[3]);
  const stamp = new Date(Date.UTC(year, month - 1, day));
  return stamp.getUTCFullYear() === year && stamp.getUTCMonth() === month - 1 && stamp.getUTCDate() === day;
}

function officialEmailHost(host) {
  const name = String(host || "").toLowerCase().replace(/\.$/, "");
  if (!name) return false;
  if (name === "gov" || name.endsWith(".gov") || name.endsWith(".gov.mp")) return true;
  if (name.endsWith(".us") || name.endsWith(".tx.us")) return true;
  return hostAllowed(name, OFFICIAL_EMAIL_HOSTS);
}

export function containsPii(value) {
  const blob = typeof value === "string" ? value : JSON.stringify(value ?? "");
  if (!blob) return false;
  if (PHONE_RE.test(blob) || STREET_RE.test(blob)) return true;
  const emails = blob.match(EMAIL_RE) || [];
  return emails.some((email) => {
    const host = email.split("@")[1] || "";
    return !officialEmailHost(host);
  });
}

export function citedHttpsUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  let parsed;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || isShortenerHost(host)) return null;
  if (parsed.protocol === "javascript:" || parsed.protocol === "data:") return null;
  return parsed.href;
}

export function officialPortraitUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  if (localPortraitPath(raw.trim())) return raw.trim();
  const href = citedHttpsUrl(raw);
  if (!href) return null;
  return officialImageUrl(href) ? href : null;
}

function cleanCopy(value) {
  const copy = text(value);
  if (!copy || HTML_RE.test(copy) || containsPii(copy)) return "";
  return copy;
}

function citationReady(entry, { requirePublisher = true, requireDate = true } = {}) {
  if (!entry || typeof entry !== "object") return null;
  const sourceUrl = citedHttpsUrl(entry.source_url || entry.url);
  if (!sourceUrl) return null;
  const publisher = cleanCopy(entry.source_publisher || entry.publisher || entry.source_name);
  if (requirePublisher && !publisher) return null;
  const date = text(entry.source_date || entry.date);
  if (requireDate && !isIsoDate(date)) return null;
  if (date && !isIsoDate(date)) return null;
  if (containsPii(entry)) return null;
  return {
    source_url: sourceUrl,
    source_publisher: publisher || null,
    source_date: date || null,
  };
}

export function normalizeOfficeContext(raw, fallback = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  const level = OFFICE_LEVELS.includes(source.level) ? source.level : (OFFICE_LEVELS.includes(fallback.level) ? fallback.level : null);
  if (!level) return null;
  const body = cleanCopy(source.body || fallback.body);
  const jurisdiction = cleanCopy(source.jurisdiction || fallback.jurisdiction);
  const district = formatDistrictOrPlace(
    source.district_or_place || fallback.district_or_place,
    body,
    fallback.district_label || "District",
  );
  const context = { level };
  if (body) context.body = body;
  if (jurisdiction) context.jurisdiction = jurisdiction;
  if (district) context.district_or_place = district;
  return context;
}

export function normalizeTerm(raw) {
  if (!raw || typeof raw !== "object") return null;
  const start = text(raw.start_date);
  const end = text(raw.end_date);
  const year = text(raw.next_election_year);
  const nextDate = text(raw.next_election_date);
  if (start && !isIsoDate(start)) return null;
  if (end && !isIsoDate(end)) return null;
  if (nextDate && !isIsoDate(nextDate)) return null;
  if (year && !/^\d{4}$/.test(year)) return null;
  if (!start && !end && !year && !nextDate) return null;
  const citation = citationReady(raw, { requirePublisher: true, requireDate: true });
  if (!citation) return null;
  const term = { ...citation };
  if (start) term.start_date = start;
  if (end) term.end_date = end;
  if (year) term.next_election_year = year;
  if (nextDate) term.next_election_date = nextDate;
  return term;
}

export function normalizeCommittee(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = cleanCopy(raw.name);
  if (!name) return null;
  const citation = citationReady(raw, { requirePublisher: true, requireDate: true });
  if (!citation) return null;
  const row = { name, source_url: citation.source_url, source_publisher: citation.source_publisher, source_date: citation.source_date };
  const role = cleanCopy(raw.role);
  if (role) row.role = role;
  return row;
}

export function normalizeOfficialLink(raw) {
  if (!raw || typeof raw !== "object") return null;
  const url = officialLinkUrl(raw.url);
  const label = cleanCopy(raw.label);
  const kind = OFFICIAL_LINK_KINDS.includes(raw.kind) ? raw.kind : "other";
  if (!url || !label) return null;
  if (containsPii(label) || containsPii(url)) return null;
  return { kind, label, url };
}

export function normalizePortrait(raw, name) {
  const initials = officialInitials(name);
  const fallback = { url: null, src: null, alt: cleanCopy(name) || "Official", initials, monogram: initials };
  if (!raw) return fallback;
  const candidate = typeof raw === "string" ? { url: raw } : raw;
  const src = officialPortraitUrl(candidate.url || candidate.src || candidate.imageUrl);
  if (!src) return fallback;
  const portrait = {
    url: src,
    src,
    alt: cleanCopy(candidate.alt) || cleanCopy(name) || "Official portrait",
    initials,
    monogram: initials,
  };
  const sourceUrl = citedHttpsUrl(candidate.source_url);
  const publisher = cleanCopy(candidate.source_publisher);
  if (sourceUrl) portrait.source_url = sourceUrl;
  if (publisher) portrait.source_publisher = publisher;
  return portrait;
}

export function normalizeMilestone(raw) {
  if (!raw || typeof raw !== "object") return null;
  const category = MILESTONE_CATEGORIES.includes(raw.category) ? raw.category : null;
  const body = cleanCopy(raw.text);
  if (!category || !body) return null;
  const citation = citationReady(raw, { requirePublisher: true, requireDate: true });
  if (!citation) return null;
  const row = { category, text: body, ...citation };
  const period = cleanCopy(raw.period);
  if (period) {
    if (containsPii(period) || HTML_RE.test(period)) return null;
    row.period = period;
  }
  return row;
}

export function normalizeOnTheRecord(raw) {
  if (!raw || typeof raw !== "object") return null;
  const quote = cleanCopy(raw.quote);
  const attribution = cleanCopy(raw.attribution);
  if (!quote || !attribution) return null;
  const citation = citationReady(raw, { requirePublisher: true, requireDate: true });
  if (!citation) return null;
  const row = { quote, attribution, ...citation };
  const context = cleanCopy(raw.context);
  if (context) row.context = context;
  return row;
}

function coverageNote(key, status, level) {
  const office = level === "federal" ? "this federal office" : level === "state" ? "this state office" : "this local office";
  if (status === "available") {
    if (key === "voting_record") return "An official voting record is published for " + office + ".";
    if (key === "campaign_finance") return "An official campaign-finance record is published for " + office + ".";
    if (key === "committees") return "Official committee or board assignments are published for " + office + ".";
    return "Cited Path & Background records are published for this official.";
  }
  if (status === "partial") {
    if (key === "voting_record") return "An official roll-call source is listed. Position-level vote rows are not yet published for " + office + ".";
    if (key === "campaign_finance") return "An official campaign-finance portal is listed. Itemized totals are not yet published for " + office + ".";
    if (key === "committees") return "Some official committee or board assignments are published for " + office + ".";
    return "Some cited Path & Background records are published for this official.";
  }
  if (key === "voting_record") return "A voting record is not yet published for " + office + ".";
  if (key === "campaign_finance") return "A campaign-finance record is not yet published for " + office + ".";
  if (key === "committees") return "Committee or board assignments are not yet published for " + office + ".";
  return "Cited Path & Background records are not yet published for this official.";
}

export function normalizeCoverage(raw, inferred) {
  const source = raw && typeof raw === "object" ? raw : {};
  const rows = [];
  for (const key of COVERAGE_KEYS) {
    const incoming = Array.isArray(source)
      ? source.find((item) => item && (item.id === key || item.key === key))
      : source[key];
    const fallback = inferred && inferred[key] ? inferred[key] : { status: "not_published" };
    const status = incoming && COVERAGE_STATUSES.includes(incoming.status) ? incoming.status : fallback.status;
    const note = incoming && cleanCopy(incoming.note) ? cleanCopy(incoming.note) : (fallback.note || coverageNote(key, status, inferred && inferred.level));
    rows.push({
      id: key,
      label: COVERAGE_LABELS[key],
      status,
      note,
    });
  }
  return rows;
}

function inferredCoverage({ level, profile, enrichment, path }) {
  const votes = Boolean(
    (profile && ((profile.recent_votes || []).length || (profile.vote_patterns && profile.vote_patterns.roll_call_url)))
    || (enrichment && (enrichment.official_links || []).some((link) => link.kind === "legislative_record")),
  );
  const finance = Boolean(
    (profile && ((profile.money || []).length || (profile.pacs || []).length))
    || (enrichment && (enrichment.official_links || []).some((link) => link.kind === "campaign_finance")),
  );
  const committees = Boolean(
    (enrichment && (enrichment.committees || []).length)
    || (profile && (profile.committees || []).length),
  );
  const background = Boolean(path && ((path.milestones || []).length || (path.on_the_record || []).length));
  return {
    level,
    voting_record: {
      status: votes ? (level === "federal" && profile && (profile.recent_votes || []).length ? "available" : "partial") : "not_published",
    },
    campaign_finance: {
      status: finance ? (level === "federal" && profile && ((profile.money || []).length || (profile.pacs || []).length) ? "available" : "partial") : "not_published",
    },
    committees: { status: committees ? "available" : "not_published" },
    path_and_background: { status: background ? "available" : "not_published" },
  };
}

export function normalizeEnrichment(raw, { name, level, fallbackContext } = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  const office = normalizeOfficeContext(source.office_context, { level, ...(fallbackContext || {}) });
  const committees = (Array.isArray(source.committees) ? source.committees : []).map(normalizeCommittee).filter(Boolean);
  const links = (Array.isArray(source.official_links) ? source.official_links : []).map(normalizeOfficialLink).filter(Boolean);
  const portrait = normalizePortrait(source.portrait, name);
  const term = normalizeTerm(source.term);
  return {
    office_context: office,
    term,
    committees,
    official_links: links,
    portrait,
    coverage: source.coverage || null,
  };
}

export function normalizePathAndBackground(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  return {
    milestones: (Array.isArray(source.milestones) ? source.milestones : []).map(normalizeMilestone).filter(Boolean),
    on_the_record: (Array.isArray(source.on_the_record) ? source.on_the_record : []).map(normalizeOnTheRecord).filter(Boolean),
  };
}

export function groupMilestones(milestones) {
  const groups = [];
  for (const category of MILESTONE_CATEGORIES) {
    const rows = (milestones || []).filter((item) => item && item.category === category);
    if (rows.length) groups.push({ category, label: MILESTONE_CATEGORY_LABELS[category], milestones: rows });
  }
  return groups;
}

export function displayIsoDate(value) {
  const raw = text(value);
  return isIsoDate(raw) ? raw : "";
}

export function citationView(entry) {
  if (!entry) return null;
  const href = citedHttpsUrl(entry.source_url || entry.url);
  if (!href) return null;
  return {
    href,
    publisher: text(entry.source_publisher) || null,
    date: text(entry.source_date) || null,
  };
}

function derivedLinks({ legislator, official }) {
  const links = [];
  if (legislator && legislator.source_url) {
    const row = normalizeOfficialLink({ kind: "official_profile", label: "Official member page", url: legislator.source_url });
    if (row) links.push(row);
  }
  if (legislator && legislator.roll_call_url) {
    const row = normalizeOfficialLink({ kind: "legislative_record", label: "Official roll-call record", url: legislator.roll_call_url });
    if (row) links.push(row);
  }
  if (legislator && legislator.lrl_url) {
    const row = normalizeOfficialLink({ kind: "other", label: "Legislative Reference Library", url: legislator.lrl_url });
    if (row) links.push(row);
  }
  if (official && official.source_url) {
    const row = normalizeOfficialLink({ kind: "official_profile", label: "Official source page", url: official.source_url });
    if (row) links.push(row);
  }
  for (const link of (official && official.profile_links) || []) {
    const row = normalizeOfficialLink({ kind: "other", label: link && link.label, url: link && link.url });
    if (row) links.push(row);
  }
  const seen = new Set();
  return links.filter((link) => {
    if (seen.has(link.url)) return false;
    seen.add(link.url);
    return true;
  });
}

function fallbackContext({ level, person, legislator, official }) {
  if (level === "state") {
    const chamber = (legislator && legislator.chamber) || (person && person.chamber);
    const district = (legislator && legislator.district) || (person && person.district);
    return {
      level: "state",
      body: chamber === "upper" || chamber === "senate" ? "Texas Senate" : "Texas House of Representatives",
      jurisdiction: "Texas",
      district_or_place: district != null && district !== "" ? "District " + district : "",
    };
  }
  if (level === "local") {
    return {
      level: "local",
      body: (official && official.office) || (person && person.role) || "",
      jurisdiction: (official && (official.jurisdiction_name || official.jurisdiction)) || "",
      district_or_place: (official && (official.district || official.precinct || official.position || official.place)) || (person && person.district) || "",
      district_label: districtLabelFor(official),
    };
  }
  return {
    level: "federal",
    body: (person && person.role) || "",
    jurisdiction: (person && (person.stateName || person.state)) || "United States",
    district_or_place: person && person.district != null ? String(person.district) : "",
    district_label: "District",
  };
}

export function officeLevelFor(profile, extras = {}) {
  const kind = (profile && profile.person && profile.person.kind) || extras.kind;
  if (kind === "state-legislator" || extras.legislator) return "state";
  if (kind === "local-official" || extras.official) return "local";
  return "federal";
}

export function profilePageModel({
  name,
  profile,
  legislator,
  official,
  overlay,
} = {}) {
  const person = (profile && profile.person) || {};
  const displayName = text(name || person.name || (legislator && legislator.name) || (official && official.name));
  const level = officeLevelFor(profile, { legislator, official, kind: person.kind });
  const sourceEnrichment = (overlay && overlay.enrichment) || (profile && profile.enrichment) || {};
  const sourcePath = (overlay && overlay.path_and_background) || (profile && profile.path_and_background) || {};
  const enrichment = normalizeEnrichment(sourceEnrichment, {
    name: displayName,
    level,
    fallbackContext: fallbackContext({ level, person, legislator, official }),
  });
  if (!enrichment.official_links.length) enrichment.official_links = derivedLinks({ legislator, official });
  if (!enrichment.portrait.src) {
    const incoming = verifiedPortraitSrc(
      (legislator && legislator.portrait)
      || (official && official.portrait)
      || (profile && profile.portrait)
      || null,
    );
    if (incoming) enrichment.portrait = normalizePortrait({ url: incoming, src: incoming }, displayName);
  }
  const path = normalizePathAndBackground(sourcePath);
  const inferred = inferredCoverage({ level, profile, enrichment, path });
  enrichment.coverage = normalizeCoverage(enrichment.coverage, inferred);
  if (!enrichment.office_context) {
    enrichment.office_context = normalizeOfficeContext(null, fallbackContext({ level, person, legislator, official }));
  }
  return {
    name: displayName,
    level,
    enrichment,
    path_and_background: path,
    grouped_milestones: groupMilestones(path.milestones),
    has_path_and_background: Boolean(path.milestones.length || path.on_the_record.length),
  };
}

function pushError(errors, message) {
  errors.push(message);
}

function requireCited(errors, entry, where, { requireDate = true, requirePublisher = true, urlKey = "source_url" } = {}) {
  if (!entry || typeof entry !== "object") {
    pushError(errors, where + " is not an object");
    return;
  }
  const url = entry[urlKey] || entry.url || entry.source_url;
  if (!citedHttpsUrl(url)) pushError(errors, where + " needs a valid https:// source URL");
  if (requirePublisher && !text(entry.source_publisher)) pushError(errors, where + " needs source_publisher");
  if (requireDate && !isIsoDate(entry.source_date)) pushError(errors, where + " needs an ISO source_date");
  if (entry.source_date && !isIsoDate(entry.source_date)) pushError(errors, where + " has an invalid source_date");
  if (containsPii(entry)) pushError(errors, where + " contains a personal contact field");
  if (HTML_RE.test(JSON.stringify(entry))) pushError(errors, where + " contains HTML");
}

export function validateEnrichmentRecord(record, { slug } = {}) {
  const errors = [];
  const where = slug ? slug : "profile";
  if (record == null) return errors;
  if (typeof record !== "object") {
    pushError(errors, where + " enrichment record is not an object");
    return errors;
  }
  const enrichment = record.enrichment;
  const path = record.path_and_background;
  if (enrichment != null) {
    if (typeof enrichment !== "object") pushError(errors, where + " enrichment is not an object");
    else {
      if (enrichment.office_context && enrichment.office_context.level && !OFFICE_LEVELS.includes(enrichment.office_context.level)) {
        pushError(errors, where + " office_context.level is invalid");
      }
      if (enrichment.office_context && typeof enrichment.office_context === "object") {
        for (const key of ["body", "jurisdiction", "district_or_place"]) {
          const value = enrichment.office_context[key];
          if (value == null || value === "") continue;
          if (HTML_RE.test(String(value))) pushError(errors, where + " office_context." + key + " contains HTML");
          if (containsPii(value)) pushError(errors, where + " office_context." + key + " contains a personal contact field");
        }
      }
      if (enrichment.term) {
        requireCited(errors, enrichment.term, where + " term");
        if (enrichment.term.start_date && !isIsoDate(enrichment.term.start_date)) pushError(errors, where + " term.start_date is invalid");
        if (enrichment.term.end_date && !isIsoDate(enrichment.term.end_date)) pushError(errors, where + " term.end_date is invalid");
        if (enrichment.term.next_election_date && !isIsoDate(enrichment.term.next_election_date)) pushError(errors, where + " term.next_election_date is invalid");
        if (enrichment.term.next_election_year && !/^\d{4}$/.test(String(enrichment.term.next_election_year))) {
          pushError(errors, where + " term.next_election_year is invalid");
        }
      }
      for (const [index, committee] of (enrichment.committees || []).entries()) {
        if (!text(committee && committee.name)) pushError(errors, where + " committee " + index + " needs a name");
        requireCited(errors, committee, where + " committee " + index, { requireDate: true });
      }
      for (const [index, link] of (enrichment.official_links || []).entries()) {
        if (!officialLinkUrl(link && link.url)) pushError(errors, where + " official link " + index + " needs a valid official https:// URL");
        if (!text(link && link.label)) pushError(errors, where + " official link " + index + " needs a label");
        if (link && link.kind && !OFFICIAL_LINK_KINDS.includes(link.kind)) pushError(errors, where + " official link " + index + " has an invalid kind");
        if (containsPii(link)) pushError(errors, where + " official link " + index + " contains a personal contact field");
      }
      const coverage = enrichment.coverage;
      const coverageRows = Array.isArray(coverage) ? coverage : (coverage && typeof coverage === "object" ? Object.values(coverage) : []);
      for (const [index, row] of coverageRows.entries()) {
        const note = row && typeof row === "object" ? row.note : null;
        if (note == null || note === "") continue;
        if (HTML_RE.test(String(note))) pushError(errors, where + " coverage " + index + " contains HTML");
        if (containsPii(note)) pushError(errors, where + " coverage " + index + " contains a personal contact field");
      }
      if (enrichment.portrait) {
        const src = enrichment.portrait.url || enrichment.portrait.src;
        if (src && !officialPortraitUrl(src)) pushError(errors, where + " portrait URL is not an allowed official https:// image");
        if (containsPii(enrichment.portrait)) pushError(errors, where + " portrait contains a personal contact field");
      }
    }
  }
  if (path != null) {
    if (typeof path !== "object") pushError(errors, where + " path_and_background is not an object");
    else {
      for (const [index, milestone] of (path.milestones || []).entries()) {
        if (!MILESTONE_CATEGORIES.includes(milestone && milestone.category)) pushError(errors, where + " milestone " + index + " has an invalid category");
        if (!text(milestone && milestone.text)) pushError(errors, where + " milestone " + index + " needs text");
        requireCited(errors, milestone, where + " milestone " + index);
      }
      for (const [index, quote] of (path.on_the_record || []).entries()) {
        if (!text(quote && quote.quote)) pushError(errors, where + " on-the-record " + index + " needs a quote");
        if (!text(quote && quote.attribution)) pushError(errors, where + " on-the-record " + index + " needs attribution");
        requireCited(errors, quote, where + " on-the-record " + index);
      }
    }
  }
  return errors;
}

export function assertValidEnrichmentRecord(record, options) {
  const errors = validateEnrichmentRecord(record, options);
  if (errors.length) {
    const error = new Error(errors[0]);
    error.errors = errors;
    throw error;
  }
  return true;
}

export function mergeEnrichmentOverlay(profile, overlay) {
  if (!overlay || typeof overlay !== "object") return profile || null;
  const next = { ...(profile || {}) };
  if (overlay.enrichment) next.enrichment = overlay.enrichment;
  if (overlay.path_and_background) next.path_and_background = overlay.path_and_background;
  return next;
}
