// Postbuild gate (CI): scan every prerendered HTML page. Fails if any rendered fact lacks a verified claim,
// or if OPSEC / launch-safety rules are violated.
import fs from "node:fs"; import path from "node:path";
import { pathToFileURL } from "node:url";
import { moneyflowPublished, moneyflowSourceHost, moneyflowSourceReady, moneyflowSources } from "../lib/moneyflow-http.mjs";
import { feedHasDeepMarker } from "../lib/headlines.mjs";
import { indexingAllowed, jsonLdDeepLeak, reviewRobots, reviewRobotsClosed, reviewSitemap } from "../lib/seo.mjs";
import { officialImageUrl } from "../lib/handheld.mjs";
import { careerFor } from "../lib/career-record.mjs";
import { isNonvotingRole } from "../lib/role-record.mjs";

/** Career facts on profile HTML. A page with no bioguide id may omit the section; any fact it does render is still checked. */
export function reviewCareerPages(pages, peopleBySlug) {
  const errors = [];
  let facts = 0;
  for (const page of pages) {
    const html = page.html;
    const where = page.file || page.slug;
    const tags = [...html.matchAll(/<[a-z]+[^>]*data-career-fact=""[^>]*>/g)];
    // Skip only the missing-section rule. Executive profiles have no bioguide id.
    // Teaser pages omit the career path. A rendered career fact is still checked.
    for (const m of tags) {
      facts++;
      const tag = m[0];
      const href = (tag.match(/data-source="([^"]*)"/) || [])[1] || "";
      const retrieved = (tag.match(/data-retrieved="([^"]*)"/) || [])[1] || "";
      if (!retrieved) errors.push(`${where}: career fact has no retrieval date`);
      let host = "";
      try { host = new URL(href).hostname.toLowerCase().replace(/\.$/, ""); } catch { host = ""; }
      const allowed = host.endsWith(".gov") || host === "federalregister.gov" || host.endsWith(".federalregister.gov");
      if (!allowed || host === "api.congress.gov" || href.includes("api.congress.gov") || href.includes("api_key=")) {
        errors.push(`${where}: career fact source is not a public .gov or Federal Register URL`);
      }
    }
  }
  return { errors, facts };
}

const DEEP_PANEL_MARKERS = [
  'id="panel-record"',
  'id="panel-path"',
  'id="panel-posts"',
  'id="panel-bills"',
  'id="panel-givers"',
  'id="panel-note"',
  "data-career-section",
  "Top political-committee givers",
  'class="pac"',
  'class="bills"',
  'class="segbar"',
];

export function profileDeepLeak(html) {
  const visible = String(html || "").replace(/<script[\s\S]*?<\/script>/gi, "");
  return DEEP_PANEL_MARKERS.filter((marker) => visible.includes(marker));
}

export function profilePayloadLeak(payload) {
  return DEEP_PANEL_MARKERS.filter((marker) => String(payload || "").includes(marker));
}

const EXECUTIVE_CONGRESS_ONLY = [
  "Terms in Congress",
  "Committee assignments not available",
  "Party not available",
  "Senate class not available",
  "Terms served: Not applicable",
  "Bills and resolutions sponsored",
  "Cosponsored bills and resolutions",
  'id="panel-path"',
  'id="panel-posts"',
  'id="panel-bills"',
  'id="panel-givers"',
  'id="tab-path"',
  'id="tab-posts"',
  'id="tab-bills"',
  'id="tab-givers"',
];

const KNOWN_MISSING_PORTRAIT_SLUGS = new Set(["alan-armstrong"]);

function visibleText(html) {
  return String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ");
}

function decodeEntities(text) {
  return String(text || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#x27;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

/** Visible copy only: scripts, styles, and tags/attributes are removed so cited title excerpts are not treated as UI wording. */
export function renderedCopy(html) {
  return decodeEntities(visibleText(html).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function classTokens(attrs) {
  const match = String(attrs || "").match(/\bclass\s*=\s*"([^"]*)"/i) || String(attrs || "").match(/\bclass\s*=\s*'([^']*)'/i);
  return match ? match[1].split(/\s+/).filter(Boolean) : [];
}

function attrValue(attrs, name) {
  const match = String(attrs || "").match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i"))
    || String(attrs || "").match(new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`, "i"));
  return match ? match[1] : "";
}

const VOID_TAGS = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i;

/** Bounded HTML for elements whose class list contains `className`. Nested same-tag markup stays inside the match. */
export function extractElementsByClass(html, className) {
  const source = String(html || "");
  const found = [];
  const openRe = /<([a-zA-Z][\w:-]*)(\s[^>]*)?>/g;
  let match;
  while ((match = openRe.exec(source))) {
    const tag = match[1];
    const attrs = match[2] || "";
    if (!classTokens(attrs).includes(className)) continue;
    if (/\/>$/.test(match[0]) || VOID_TAGS.test(tag)) {
      found.push(match[0]);
      continue;
    }
    const start = match.index;
    const closeRe = new RegExp(`</?${tag}\\b[^>]*>`, "gi");
    closeRe.lastIndex = openRe.lastIndex;
    let depth = 1;
    let end = source.length;
    let inner;
    while ((inner = closeRe.exec(source))) {
      if (inner[0][1] === "/") depth -= 1;
      else if (!/\/>$/.test(inner[0])) depth += 1;
      if (depth === 0) {
        end = inner.index + inner[0].length;
        break;
      }
    }
    found.push(source.slice(start, end));
    openRe.lastIndex = end;
  }
  return found;
}

/** Bounded HTML for elements whose attribute list contains `attrName`. Nested same-tag markup stays inside the match. */
export function extractElementsByAttr(html, attrName) {
  const source = String(html || "");
  const found = [];
  const openRe = /<([a-zA-Z][\w:-]*)(\s[^>]*)?>/g;
  const attrRe = new RegExp(`(?:^|\\s)${attrName}(?:\\s*=|\\s|$)`, "i");
  let match;
  while ((match = openRe.exec(source))) {
    const tag = match[1];
    const attrs = match[2] || "";
    if (!attrRe.test(attrs)) continue;
    if (/\/>$/.test(match[0]) || VOID_TAGS.test(tag)) {
      found.push(match[0]);
      continue;
    }
    const start = match.index;
    const closeRe = new RegExp(`</?${tag}\\b[^>]*>`, "gi");
    closeRe.lastIndex = openRe.lastIndex;
    let depth = 1;
    let end = source.length;
    let inner;
    while ((inner = closeRe.exec(source))) {
      if (inner[0][1] === "/") depth -= 1;
      else if (!/\/>$/.test(inner[0])) depth += 1;
      if (depth === 0) {
        end = inner.index + inner[0].length;
        break;
      }
    }
    found.push(source.slice(start, end));
    openRe.lastIndex = end;
  }
  return found;
}

function extractElementsByTag(html, tagName) {
  const source = String(html || "");
  const found = [];
  const tag = String(tagName || "").toLowerCase();
  if (!tag) return found;
  const openRe = new RegExp(`<${tag}\\b[^>]*>`, "gi");
  let match;
  while ((match = openRe.exec(source))) {
    if (/\/>$/.test(match[0]) || VOID_TAGS.test(tag)) {
      found.push(match[0]);
      continue;
    }
    const start = match.index;
    const closeRe = new RegExp(`</?${tag}\\b[^>]*>`, "gi");
    closeRe.lastIndex = openRe.lastIndex;
    let depth = 1;
    let end = source.length;
    let inner;
    while ((inner = closeRe.exec(source))) {
      if (inner[0][1] === "/") depth -= 1;
      else if (!/\/>$/.test(inner[0])) depth += 1;
      if (depth === 0) {
        end = inner.index + inner[0].length;
        break;
      }
    }
    found.push(source.slice(start, end));
    openRe.lastIndex = end;
  }
  return found;
}

function stripChunks(html, chunks) {
  let out = String(html || "");
  for (const chunk of chunks) {
    if (chunk) out = out.split(chunk).join(" ");
  }
  return out;
}

/** Drop quoted or cited primary-source blocks so official bill titles, bios, and excerpts are not scanned as Politidex UI copy. */
export function stripCitedPrimarySource(html) {
  let out = String(html || "");
  out = stripChunks(out, extractElementsByAttr(out, "data-career-fact"));
  out = stripChunks(out, extractElementsByAttr(out, "data-fact"));
  out = stripChunks(out, extractElementsByAttr(out, "data-vote-plain"));
  out = stripChunks(out, extractElementsByAttr(out, "data-vote-purpose"));
  out = stripChunks(out, extractElementsByAttr(out, "data-earmark-badge"));
  out = stripChunks(out, extractElementsByAttr(out, "data-earmark-note"));
  out = stripChunks(out, extractElementsByClass(out, "record-popover"));
  out = stripChunks(out, extractElementsByTag(out, "blockquote"));
  return out;
}

function extractElementById(html, id) {
  const source = String(html || "");
  const openRe = /<([a-zA-Z][\w:-]*)(\s[^>]*)?>/g;
  let match;
  while ((match = openRe.exec(source))) {
    const tag = match[1];
    const attrs = match[2] || "";
    if (attrValue(attrs, "id") !== id) continue;
    if (/\/>$/.test(match[0]) || VOID_TAGS.test(tag)) return match[0];
    const start = match.index;
    const closeRe = new RegExp(`</?${tag}\\b[^>]*>`, "gi");
    closeRe.lastIndex = openRe.lastIndex;
    let depth = 1;
    let end = source.length;
    let inner;
    while ((inner = closeRe.exec(source))) {
      if (inner[0][1] === "/") depth -= 1;
      else if (!/\/>$/.test(inner[0])) depth += 1;
      if (depth === 0) {
        end = inner.index + inner[0].length;
        break;
      }
    }
    return source.slice(start, end);
  }
  return "";
}

/** Top Reported Backers & Lobbying Ties container only. */
export function patchGridHtml(html) {
  const sections = extractElementsByClass(html, "patch-strip");
  if (sections.length) return sections.join("\n");
  const byId = extractElementById(html, "backers");
  if (byId) return byId;
  return extractElementsByClass(html, "patch-grid").join("\n");
}

/** Deterministic profile summary paragraphs, or the summaries wrapper if the paragraphs are absent. */
export function profileSummaryHtml(html) {
  const summaries = extractElementsByClass(html, "profile-summary");
  if (summaries.length) return summaries.join("\n");
  return extractElementsByClass(html, "profile-summaries").join("\n");
}

function profileSlugFromFile(file) {
  const base = path.basename(file, path.extname(file));
  if (!base || base === "_none" || base.startsWith("_")) return null;
  return base;
}

export function reviewRoleAwarePages(pages, peopleBySlug) {
  const errors = [];
  for (const page of pages) {
    const person = peopleBySlug.get(page.slug);
    const executive = Boolean(person && (person.kind === "executive" || person.chamber === "executive"));
    if (!executive) continue;
    const html = visibleText(page.html);
    for (const marker of EXECUTIVE_CONGRESS_ONLY) {
      if (html.includes(marker)) errors.push(`${page.file || page.slug}: executive profile renders Congress-only text (${marker})`);
    }
  }
  return { errors };
}

export function reviewNumbering(pages) {
  const errors = [];
  const seen = { congress: new Map(), executive: new Map() };
  for (const page of pages) {
    const html = visibleText(page.html);
    if (html.includes("No. —") || html.includes("No. &#x2014;") || html.includes("No. &mdash;")) {
      errors.push(`${page.file || page.slug}: rendered profile shows No. —`);
    }
    const labels = [...html.matchAll(/No\.\s*(E-\d{2}|\d{3})/g)].map((match) => match[1]);
    const slug = page.slug;
    if (!slug || !labels.length) continue;
    if (page.kind === "index") {
      const counts = new Map();
      for (const item of labels) counts.set(item, (counts.get(item) || 0) + 1);
      for (const [item, count] of counts) {
        if (count > 1) errors.push(`${page.file || "people"}: duplicate number ${item} in the ${item.startsWith("E-") ? "executive" : "congress"} series`);
      }
      continue;
    }
    const label = labels[0];
    const series = label.startsWith("E-") ? "executive" : "congress";
    const prior = seen[series].get(label);
    if (prior && prior !== slug) errors.push(`${page.file || slug}: duplicate number ${label} also used by ${prior}`);
    else seen[series].set(label, slug);
  }
  return { errors };
}

export function reviewDeadPlaceholders(pages, peopleBySlug) {
  const errors = [];
  const byRole = new Map();
  for (const page of pages) {
    const person = peopleBySlug.get(page.slug);
    const role = person ? (person.kind === "executive" || person.chamber === "executive" ? "executive" : person.chamber || person.kind || "congress") : "unknown";
    if (!byRole.has(role)) byRole.set(role, []);
    byRole.get(role).push(page);
  }
  for (const [role, group] of byRole) {
    if (!group.length || role === "unknown") continue;
    for (const phrase of ["No data on file", "end year not on this record"]) {
      const hits = group.filter((page) => visibleText(page.html).includes(phrase));
      if (hits.length === group.length) {
        errors.push(`${role} profiles: every rendered page shows "${phrase}"`);
      }
    }
  }
  return { errors };
}

export function reviewCareerPlaceholders(bioguides) {
  const errors = [];
  const ids = [...bioguides];
  if (!ids.length) return { errors };
  let hits = 0;
  for (const bioguide of ids) {
    const career = careerFor(bioguide);
    const text = ((career && career.terms) || []).map((term) => term.text).join(" ");
    if (text.includes("end year not on this record")) hits++;
  }
  if (hits === ids.length) errors.push(`congress careers: every term list shows "end year not on this record"`);
  return { errors, hits };
}

const PATCH_BANNED = /\b(sponsors?|owns|bought|leaderboard|battle)\b/i;
const SUMMARY_BANNED = /\b(sponsors?|owns|bought|leaderboard|battle|verdict)\b/i;
const PATCH_EMPTY = /no (fec|lda|reported) .{0,40}(ties|backers)|ties on record|no patch/i;

export function reviewPatchAndConnections(pages) {
  const errors = [];
  for (const page of pages) {
    const html = String(page.html || "");
    const text = visibleText(html);
    const where = page.file || page.slug;
    const patchHtml = patchGridHtml(html);
    if (html.includes("patch-strip") || html.includes("patch-grid")) {
      const patchText = visibleText(patchHtml);
      if (!patchText.includes("Top Reported Backers & Lobbying Ties") && !patchHtml.includes("Top Reported Backers &amp; Lobbying Ties") && !html.includes("Top Reported Backers &amp; Lobbying Ties")) {
        errors.push(`${where}: patch grid is missing the neutral heading`);
      }
      if (PATCH_BANNED.test(patchEditorialCopy(patchHtml))) errors.push(`${where}: patch grid uses editorial wording`);
      if (/<img\b/i.test(patchHtml)) {
        errors.push(`${where}: patch grid includes an image`);
      }
    }
    if (PATCH_EMPTY.test(text) && page.kind === "profile") {
      errors.push(`${where}: empty patch-grid placeholder is rendered`);
    }
    if ((html.includes("profile-connections") || text.includes("Connections/Orgs")) && /(?:fec-|lda-)/.test(html) && !/href="\/org\//.test(html)) {
      errors.push(`${where}: Connections panel lists organization ids without /org/ links`);
    }
  }
  return { errors };
}

const RETIRED_NAV = /href="\/(money-flow|connections|politi-matrix|compare|people|login|sign-in|auth)"/;

export function reviewRoleRecords(pages, peopleBySlug) {
  const errors = [];
  const actionsPath = path.join(process.cwd(), "data", "records", "actions.json");
  const priorPath = path.join(process.cwd(), "data", "career", "prior-roles.json");
  const orgsPath = path.join(process.cwd(), "data", "records", "org-descriptions.json");
  const actions = fs.existsSync(actionsPath) ? JSON.parse(fs.readFileSync(actionsPath, "utf8")) : { people: {} };
  const prior = fs.existsSync(priorPath) ? JSON.parse(fs.readFileSync(priorPath, "utf8")) : { members: {}, executives: {} };
  const orgs = fs.existsSync(orgsPath) ? JSON.parse(fs.readFileSync(orgsPath, "utf8")) : { fec: {}, lda_clients: {} };
  const people = actions.people || {};
  if (Object.keys(people).length) {
    const president = Object.values(people).find((row) => row && /President of the United States/.test(row.role || ""));
    const vp = Object.values(people).find((row) => row && /Vice President of the United States/.test(row.role || ""));
    const cabinet = Object.values(people).filter((row) => row && row.chamber === "executive" && row.role && !/President of the United States|Vice President/.test(row.role));
    if (!president || !(president.actions || []).length) errors.push("actions.json: president is missing role-authentic actions");
    if (!vp || !(vp.actions || []).some((row) => row && /tie[-_ ]break/i.test((row.kind || "") + " " + (row.text || "")))) errors.push("actions.json: vice president is missing Senate tie-break records");
    if (cabinet.length && cabinet.filter((row) => (row.actions || []).length).length < cabinet.length) {
      errors.push("actions.json: a cabinet or agency profile is missing role-authentic actions");
    }
    const delegates = Object.values(people).filter((row) => row && isNonvotingRole(row.role));
    if (delegates.length && delegates.some((row) => !(row.notes || []).some((note) => note && note.kind === "nonvoting"))) {
      errors.push("actions.json: a delegate or resident commissioner is missing the non-voting status note");
    }
  }
  if (Object.keys(prior.members || {}).length + Object.keys(prior.executives || {}).length === 0 && Object.keys(people).length) {
    errors.push("prior-roles.json: no verified pre-government roles are stored");
  }
  for (const [id, row] of Object.entries(orgs.fec || {})) {
    if (!row || !String(row.description || "").trim()) errors.push(`org-descriptions.json: FEC committee ${id} has an empty description`);
  }
  for (const [id, row] of Object.entries(orgs.lda_clients || {})) {
    if (!row || !String(row.description || "").trim()) errors.push(`org-descriptions.json: LDA client ${id} has an empty description`);
  }
  for (const page of pages) {
    const html = String(page.html || "");
    const text = visibleText(html);
    const where = page.file || page.slug;
    const person = peopleBySlug.get(page.slug);
    if (page.kind === "org") {
      if (!html.includes("data-org-desc") && !/Committee type|LDA client|LDA registrant|Political committee/.test(text)) {
        errors.push(`${where}: organization page is missing a filing-grounded description`);
      }
      if (!html.includes("data-org-profile")) errors.push(`${where}: organization page is missing the profile layout`);
      if (!html.includes('href="#overview"') || !html.includes('href="#recipients"') || !html.includes('href="#sources"')) {
        errors.push(`${where}: organization page is missing profile section tabs`);
      }
      if (!/Report an error \/ Request a correction/.test(text) && !html.includes("Report an error / Request a correction")) {
        errors.push(`${where}: organization page is missing the correction link`);
      }
      const summary = (html.match(/data-org-desc=""[^>]*>([\s\S]*?)<\/p>/) || [])[1] || "";
      if (/\b(sponsors?|owns|bought|leaderboard|battle|verdict|score|rank)\b/i.test(summary.replace(/<[^>]+>/g, " "))) {
        errors.push(`${where}: organization filing summary uses editorial wording`);
      }
      continue;
    }
    if (!person) continue;
    const executive = person.kind === "executive" || person.chamber === "executive";
    if (html.includes('href="/org/') || html.includes("patch-tile") || html.includes('id="money-flow"') || html.includes("Organization page")) {
      const clickable = [...html.matchAll(/href="\/org\/[^"]+"/g)];
      if (clickable.length && !html.includes("data-org-desc")) {
        errors.push(`${where}: clickable organization card is missing a filing-grounded description`);
      }
    }
    if (executive && Object.keys(people).length && !/Actions in office/.test(text) && people[page.slug]) {
      errors.push(`${where}: executive profile is missing Actions in office`);
    }
    if (isNonvotingRole(person.role) && /Missed votes:/.test(text)) {
      errors.push(`${where}: non-voting member page shows a missed-floor-vote figure`);
    }
    if (isNonvotingRole(person.role) && Object.keys(people).length && !/cannot vote on final House passage/.test(text)) {
      errors.push(`${where}: non-voting member page is missing the factual non-voting status note`);
    }
  }
  return { errors };
}

export function reviewProfileIa(pages) {
  const errors = [];
  for (const page of pages) {
    const html = String(page.html || "");
    const text = visibleText(html);
    const where = page.file || page.slug;
    if (page.kind === "profile") {
      if (!/Report an error \/ Request a correction/.test(text) && !html.includes("Report an error / Request a correction")) {
        errors.push(`${where}: profile is missing the correction link`);
      }
      if (/No sponsored bills on file|No public statements on file|Before Government[\s\S]{0,40}Not available/i.test(text)) {
        errors.push(`${where}: empty summary or prior-role placeholder is rendered`);
      }
      if (SUMMARY_BANNED.test(visibleText(profileSummaryHtml(html)))) {
        errors.push(`${where}: profile summary uses banned wording`);
      }
    }
    if (page.kind === "index" || page.kind === "profile" || page.kind === "doc") {
      const nav = html.match(/<nav[^>]*aria-label="Primary"[\s\S]*?<\/nav>/i);
      if (nav && RETIRED_NAV.test(nav[0])) errors.push(`${where}: primary navigation still links to a retired tool route`);
    }
  }
  return { errors };
}

const PROFILE_BANNED = /\b(grade|score|rank|verdict)\b/i;
const DISCLAIMER_PHRASES = [
  /not a score, rank, grade, or verdict/gi,
  /not a score, a rank, or a grade/gi,
  /not a score and not a rank/gi,
  /not a score or rank/gi,
  /no score, no rank/gi,
  /not a score/gi,
  /not a rank/gi,
  /no score/gi,
  /no rank/gi,
];
const MILITARY_RANK_TITLE = "(?:General of the Army|General of the Air Force|Fleet Admiral|Lieutenant General|Major General|Brigadier General|Lieutenant Colonel|Lieutenant Commander|First Lieutenant|Second Lieutenant|Chief Warrant Officer|Warrant Officer|Sergeant Major|Master Sergeant|Staff Sergeant|Petty Officer|Vice Admiral|Rear Admiral|Lieutenant|Commander|Colonel|Captain|Major|General|Admiral|Sergeant|Corporal|Private|Ambassador|Ensign|Airman|Seaman)";
const MILITARY_RANK_PHRASE = new RegExp(`\\b(?:(?:retired|retiring)\\s+)?(?:with(?: the)? )?rank of\\s+${MILITARY_RANK_TITLE}(?:\\s+E-\\d+)?\\b`, "gi");
const BILL_SPONSOR_METADATA = /\bSponsors?:\s*/gi;

function stripDisclaimerPhrases(text) {
  let out = String(text || "");
  for (const phrase of DISCLAIMER_PHRASES) out = out.replace(phrase, " ");
  return out;
}

function stripOfficialRecordPhrases(text) {
  return String(text || "")
    .replace(MILITARY_RANK_PHRASE, " ")
    .replace(BILL_SPONSOR_METADATA, " ");
}

/** Editorial wording left after cited primary-source text and official bill Sponsor labels are removed. */
export function patchEditorialCopy(patchHtml) {
  return stripOfficialRecordPhrases(renderedCopy(stripCitedPrimarySource(patchHtml)));
}

export function profileEditorialCopy(html) {
  return stripOfficialRecordPhrases(stripDisclaimerPhrases(renderedCopy(stripCitedPrimarySource(html))));
}

export function reviewProfileBanned(pages) {
  const errors = [];
  for (const page of pages) {
    if (page.kind !== "profile") continue;
    const match = profileEditorialCopy(page.html).match(PROFILE_BANNED);
    if (match) errors.push(`${page.file || page.slug}: profile uses banned wording "${match[0]}"`);
  }
  return { errors };
}

export function reviewComparePage(html, file) {
  const errors = [];
  const text = visibleText(html);
  if (/\b(score|rank|leaderboard|xp|battle)\b/i.test(text) && !/No score, no rank/.test(text)) {
    errors.push(`${file}: comparison page uses a score or rank label`);
  }
  return { errors };
}

export function reviewPortraits(pages) {
  const errors = [];
  const missing = new Set();
  let images = 0;
  for (const page of pages) {
    const html = String(page.html || "");
    for (const match of html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi)) {
      const src = match[1];
      if (!src || src.startsWith("data:") || src.startsWith("/")) continue;
      images++;
      if (!officialImageUrl(src)) errors.push(`${page.file || page.slug}: portrait host is not an allowed .gov source`);
    }
    if (page.kind === "profile" && page.slug && !/^tx-/.test(page.slug) && !/<img\b/i.test(html) && /Official portrait not available|plate-ph/.test(html)) {
      missing.add(page.slug);
    }
  }
  const unexpected = [...missing].filter((slug) => !KNOWN_MISSING_PORTRAIT_SLUGS.has(slug));
  if (unexpected.length) errors.push(`missing portraits beyond the known single gap: ${unexpected.length}`);
  return { errors, images, missing: missing.size };
}
function main() {
const root = path.join(process.cwd(), ".next");
const claimsPath = process.env.CLAIMS_PATH || path.join(process.cwd(), "data", "build", "site", "claims.json");
const claims = fs.existsSync(claimsPath) ? JSON.parse(fs.readFileSync(claimsPath, "utf8")).claims : {};
const files = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : files.push(p); } };
walk(root);
const html = files.filter((f) => f.endsWith(".html"));
const errors = []; let facts = 0;
const BANNED = [/politidex\.com/i, /\(?\d{3}\)?[ -]555-\d{4}/, /123 Soon/i, /Political Intelligence Ave/i, /example\.com/i, /DEMO_KEY/, /api_key=/i];
// Private identifiers (maintainer's personal names/handles) are kept OUT of the repo: one regex-safe term per line in
// .opsec-denylist (gitignored) and/or comma-separated in env OPSEC_DENYLIST. Values are never printed.
const privateTerms = [
  ...(fs.existsSync(path.join(process.cwd(), ".opsec-denylist")) ? fs.readFileSync(path.join(process.cwd(), ".opsec-denylist"), "utf8").split("\n") : []),
  ...(process.env.OPSEC_DENYLIST || "").split(","),
].map((t) => t.trim()).filter(Boolean);
const PRIVATE = privateTerms.map((t) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
if (!PRIVATE.length) console.warn("check-rendered: WARNING no private denylist loaded (.opsec-denylist or OPSEC_DENYLIST)");

// On the record / side-by-side pages: ban causal or loaded wording in this section only.
const SBS_BANNED = /\b(instead|skipped|chose|because|ditched|snubbed)\b/i;
const isSbs = (f) => /(?:^|[\/\\])on-the-record(?:[\/\\.]|$)/i.test(f);
for (const f of html) {
  const t = fs.readFileSync(f, "utf8");
  for (const m of t.matchAll(/<[a-z]+[^>]*data-fact=""[^>]*>/g)) {
    facts++;
    const id = (m[0].match(/data-claim="([^"]+)"/) || [])[1];
    const c = id && claims[id];
    if (!c) errors.push(`${path.relative(root, f)}: fact without claim (${m[0].slice(0, 80)})`);
    else if (c.status !== "verified" || !c.source_url || !c.retrieved_at || !c.excerpt) errors.push(`${path.relative(root, f)}: claim ${id} not verified`);
  }
  const builtin = /server[\/]pages[\/](500|404)\.html$/.test(f); // Next built-in error pages; covered by X-Robots-Tag header
  if (!builtin && !/<meta name="robots" content="noindex, nofollow/.test(t)) errors.push(`${path.relative(root, f)}: missing noindex`);
  for (const b of BANNED) if (b.test(t)) errors.push(`${path.relative(root, f)}: banned pattern ${b}`);
  // The official public repo URL is printed in the footer / About by design; do not treat it as an OPSEC hit.
  const scanned = t.replace(/https:\/\/github\.com\/achillesrogan\/politidex/gi, "[official-source-repo]");
  PRIVATE.forEach((b, i) => { if (b.test(scanned)) errors.push(`${path.relative(root, f)}: private denylist term #${i + 1} found`); });
  if (isSbs(f)) {
    const text = t.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
    const m = text.match(SBS_BANNED);
    if (m) errors.push(`${path.relative(root, f)}: on-the-record banned wording "${m[0]}"`);
  }
}
for (const f of files) if (f.endsWith(".map") && f.includes(`${path.sep}static${path.sep}`)) errors.push(`source map shipped: ${path.relative(root, f)}`);
for (const f of files.filter((f) => f.includes(`${path.sep}static${path.sep}`) && f.endsWith(".js"))) {
  const t = fs.readFileSync(f, "utf8"); if (/api_key=|X-Api-Key|DATA_GOV_API_KEY/.test(t)) errors.push(`possible secret reference in client bundle: ${path.relative(root, f)}`);
}
const manifestPath = path.join(process.cwd(), "data", "moneyflow", "pilot", "manifest.json");
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (moneyflowPublished({ not_in_web_bundle: true, pilot: [{ committee_id: "C00000001" }] })) {
    errors.push("a gated money-flow manifest would still be served");
  }
  if (moneyflowPublished(manifest)) {
    for (const row of manifest.pilot || []) {
      const shardPath = path.join(process.cwd(), "data", "moneyflow", "pilot", "shards", `${row.committee_id}.json`);
      if (!fs.existsSync(shardPath)) {
        errors.push(`money-flow shard missing for ${row.committee_id}`);
        continue;
      }
      const shard = JSON.parse(fs.readFileSync(shardPath, "utf8"));
      for (const source of moneyflowSources(shard)) {
        facts++;
        if (!moneyflowSourceReady(source)) errors.push(`money-flow fact ${source && source.id} is not a verified FEC or allowlisted source`);
        else if (!moneyflowSourceHost(source.source_url)) errors.push(`money-flow fact ${source.id} source is not fec.gov or an allowlisted committee site`);
      }
    }
  }
}
const summariesPath = path.join(process.cwd(), "data", "committees", "summaries.json");
if (fs.existsSync(summariesPath)) {
  const summaries = JSON.parse(fs.readFileSync(summariesPath, "utf8"));
  for (const [code, row] of Object.entries(summaries.committees || {})) {
    if (!row || row.review_status !== "approved") continue;
    for (const fact of row.facts || []) {
      facts++;
      if (!fact || !fact.text || !fact.excerpt || !fact.retrieved_at || typeof fact.source_url !== "string" || !fact.source_url.startsWith("https://")) {
        errors.push(`committee summary ${code} is approved without a primary source and date`);
      }
      if (String(fact.text).includes("*")) errors.push(`committee summary ${code} still has a bare asterisk in the text`);
    }
  }
}
const peoplePath = path.join(process.cwd(), "data", "build", "site", "people.json");
const peopleBySlug = new Map();
if (fs.existsSync(peoplePath)) {
  for (const person of JSON.parse(fs.readFileSync(peoplePath, "utf8")).people || []) {
    if (person && person.slug) peopleBySlug.set(person.slug, person);
  }
}
const careerPages = [];
for (const f of html) {
  if (!f.includes(`${path.sep}p${path.sep}`) || f.endsWith(`${path.sep}_none.html`)) continue;
  careerPages.push({ slug: path.basename(f, ".html"), html: fs.readFileSync(f, "utf8"), file: path.relative(root, f), kind: "profile" });
}
const indexPages = [];
for (const f of html) {
  const rel = path.relative(root, f);
  if (rel === `server${path.sep}app${path.sep}index.html` || rel === `server${path.sep}app${path.sep}people.html` || rel === `server${path.sep}app${path.sep}people${path.sep}index.html`) {
    indexPages.push({ slug: rel.includes("people") ? "people" : "home", html: fs.readFileSync(f, "utf8"), file: rel, kind: "index" });
  }
}
const career = reviewCareerPages(careerPages, peopleBySlug);
errors.push(...career.errors);
facts += career.facts;
for (const page of careerPages) {
  for (const marker of jsonLdDeepLeak(page.html)) {
    errors.push(`${page.file}: deep marker in search metadata (${marker})`);
  }
  for (const marker of profileDeepLeak(page.html)) {
    errors.push(`${page.file}: deep panel in profile HTML (${marker})`);
  }
  for (const marker of profilePayloadLeak(page.html)) {
    errors.push(`${page.file}: deep field in profile payload (${marker})`);
  }
}
for (const f of files) {
  const profilePayload = f.includes(`${path.sep}p${path.sep}`) && !f.includes(`${path.sep}_none`) && (f.endsWith(".rsc") || f.endsWith(".body") || f.includes(".rsc"));
  if (!profilePayload) continue;
  const text = fs.readFileSync(f, "utf8");
  for (const marker of profilePayloadLeak(text)) {
    errors.push(`${path.relative(root, f)}: deep field in profile payload (${marker})`);
  }
}
const robotsBody = path.join(root, "server/app/robots.txt.body");
const sitemapBody = path.join(root, "server/app/sitemap.xml.body");
if (!fs.existsSync(robotsBody)) errors.push("robots.txt.body missing");
else {
  const robotsText = fs.readFileSync(robotsBody, "utf8");
  errors.push(...(indexingAllowed(process.env) ? reviewRobots(robotsText) : reviewRobotsClosed(robotsText)));
}
if (indexingAllowed(process.env)) {
  if (!fs.existsSync(sitemapBody)) errors.push("sitemap.xml.body missing");
  else errors.push(...reviewSitemap(fs.readFileSync(sitemapBody, "utf8")));
} else if (fs.existsSync(sitemapBody) && fs.readFileSync(sitemapBody, "utf8").includes("<loc>")) {
  errors.push("sitemap lists pages while indexing is off");
}
const feeds = files.filter((file) => file.endsWith("headlines.xml.body") || file.endsWith(`${path.sep}headlines.xml`));
if (!feeds.length) errors.push("headlines feed missing from the build");
for (const feed of feeds) {
  const xml = fs.readFileSync(feed, "utf8");
  if (!xml.includes("<rss")) errors.push(`${path.relative(root, feed)}: not an RSS document`);
  if (feedHasDeepMarker(xml)) errors.push(`${path.relative(root, feed)}: deep marker in headline feed`);
  if (xml.includes("<item>") && !xml.includes("/p/")) errors.push(`${path.relative(root, feed)}: headline item is not a teaser link`);
}
const qualityPages = [...careerPages, ...indexPages];
errors.push(...reviewPatchAndConnections(careerPages).errors);
errors.push(...reviewProfileIa(qualityPages).errors);
errors.push(...reviewProfileBanned(careerPages).errors);
for (const f of html) {
  if (!/(?:^|[\\/])compare(?:[\\/.]|$)/.test(f)) continue;
  errors.push(...reviewComparePage(fs.readFileSync(f, "utf8"), path.relative(root, f)).errors);
}
errors.push(...reviewRoleAwarePages(careerPages, peopleBySlug).errors);
const orgPages = [];
for (const f of html) {
  if (!f.includes(`${path.sep}org${path.sep}`) || f.endsWith(`${path.sep}_none.html`)) continue;
  orgPages.push({ slug: path.basename(f, ".html"), html: fs.readFileSync(f, "utf8"), file: path.relative(root, f), kind: "org" });
}
errors.push(...reviewRoleRecords([...careerPages, ...orgPages], peopleBySlug).errors);
errors.push(...reviewNumbering(qualityPages).errors);
errors.push(...reviewDeadPlaceholders(careerPages, peopleBySlug).errors);
const portraits = reviewPortraits(qualityPages);
errors.push(...portraits.errors);
if (portraits.missing) console.warn(`check-rendered: WARNING ${portraits.missing} missing portrait${portraits.missing === 1 ? "" : "s"}`);
const bioguides = [...peopleBySlug.values()].map((person) => person && person.bioguide).filter(Boolean);
if (!bioguides.length && fs.existsSync(path.join(process.cwd(), "data", "career", "congress.json"))) {
  try {
    const congress = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "career", "congress.json"), "utf8"));
    bioguides.push(...Object.keys(congress.members || {}));
  } catch { /* career file unreadable */ }
}
errors.push(...reviewCareerPlaceholders(bioguides).errors);
for (const f of html) {
  if (!/(?:^|[\\/])politi-matrix(?:[\\/.]|$)/.test(f)) continue;
  const text = visibleText(fs.readFileSync(f, "utf8"));
  if (/Highest missed-vote rates/i.test(text) || /\bRankings include\b/i.test(text)) {
    errors.push(`${path.relative(root, f)}: politi-matrix still renders a ranked missed-vote list`);
  }
}
const localSnapshot = path.join(process.cwd(), "data", "build", "site", "local-officials.json");
if (fs.existsSync(localSnapshot)) {
  const placeholder = /(?:\b(?:Example|Placeholder|Lorem|John Doe|Jane Doe|TBD|Comm One)\b|Council\d)/i;
  const testName = /\bTest\b/;
  const localDoc = JSON.parse(fs.readFileSync(localSnapshot, "utf8"));
  for (const row of localDoc.officials || []) {
    if (placeholder.test(String(row.name || "")) || testName.test(String(row.name || ""))) errors.push(`local-officials.json: placeholder name ${row.name}`);
  }
}
console.log(`check-rendered: ${html.length} HTML pages, ${facts} rendered facts checked, ${PRIVATE.length} private denylist terms`);
if (errors.length) { console.error(errors.slice(0, 60).join("\n")); console.error(`check-rendered FAILED: ${errors.length} problems`); process.exit(1); }
console.log("check-rendered: OK — every rendered fact has a verified source; OPSEC patterns clean; noindex present");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
