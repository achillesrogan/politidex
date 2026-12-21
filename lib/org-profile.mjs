/** Filing-grounded organization profile model. Uses stored FEC/LDA fields only. */

import fs from "node:fs";
import path from "node:path";

const FEC_TYPE_BADGE = {
  O: "Super PAC (Independent Expenditure-Only)",
  U: "Single-candidate independent expenditure committee",
  N: "Nonqualified PAC",
  Q: "Qualified PAC",
  V: "Hybrid PAC (Nonqualified)",
  W: "Hybrid PAC (Qualified)",
  X: "Nonqualified party committee",
  Y: "Qualified party committee",
  D: "Leadership PAC",
  B: "Lobbyist/registrant PAC",
};

const ORG_BANNED = /\b(sponsors?|owns|bought|leaderboard|battle|verdict|score|rank)\b/i;

let fecFieldsFile;

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

export function readFecCommitteeFields() {
  if (!fecFieldsFile) {
    fecFieldsFile = readJson(path.join(process.cwd(), "data", "records", "fec-committee-fields.json"), { committees: {} });
  }
  return fecFieldsFile;
}

export function fecCommitteeFields(committeeId) {
  if (!committeeId) return null;
  const row = (readFecCommitteeFields().committees || {})[String(committeeId).toUpperCase()]
    || (readFecCommitteeFields().committees || {})[String(committeeId)];
  return row || null;
}

function clean(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text || null;
}

function ldaBits(description) {
  const text = String(description || "");
  const pick = (re) => {
    const match = text.match(re);
    return match ? clean(match[1]) : null;
  };
  return {
    general: pick(/LDA general description:\s*([^.]+)\./i),
    registrant: pick(/Registrant named on the LDA client record:\s*([^.]+)\./i),
    state: pick(/Client state on the LDA record:\s*([^.]+)\./i),
  };
}

function officialHref(url) {
  try {
    const parsed = new URL(String(url || ""));
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    if (host.endsWith(".gov")) return parsed.href;
    return null;
  } catch {
    return null;
  }
}

export function classificationBadges(org, described) {
  const badges = [];
  const kind = String(org && org.kind || "");
  const typeCode = clean(org && org.committee_type);
  if (kind === "fec-committee" || (org && org.committee_id)) {
    if (typeCode && FEC_TYPE_BADGE[typeCode]) badges.push(FEC_TYPE_BADGE[typeCode]);
    else if (clean(org && org.committee_type_full)) badges.push(clean(org.committee_type_full));
    else if (described && described.entity_type) badges.push(clean(described.entity_type));
    else badges.push("FEC political committee");
    if (described && described.entity_type && !badges.includes(clean(described.entity_type))) {
      badges.push(clean(described.entity_type));
    }
    if (clean(org && org.designation_full)) badges.push("Designation: " + clean(org.designation_full));
  } else if (kind === "lda-client") {
    badges.push(org && org.client_individual ? "Registered LDA lobbying client (individual)" : "Registered LDA Lobbying Client");
  } else if (kind === "lda-registrant") {
    badges.push(org && org.registrant_individual ? "Registered LDA lobbying registrant (individual)" : "Registered LDA Lobbying Registrant");
  } else if (described && described.entity_type) {
    badges.push(clean(described.entity_type));
  } else {
    badges.push("Organization");
  }
  return [...new Set(badges.filter(Boolean))];
}

export function filingSummary(org, described) {
  const stored = described && clean(described.description);
  if (stored) return stored;
  const kind = String(org && org.kind || "");
  if (kind === "fec-committee" || (org && org.committee_id)) {
    const id = clean(org && org.committee_id);
    return id ? "FEC political committee " + id + "." : "FEC political committee.";
  }
  if (kind === "lda-registrant") return "Registered LDA lobbying registrant.";
  if (kind === "lda-client") return "Registered LDA lobbying client.";
  return "Organization listed on official FEC or LDA filings.";
}

export function summaryIsGrounded(summary, described) {
  const text = clean(summary);
  if (!text) return false;
  if (ORG_BANNED.test(text)) return false;
  if (described && clean(described.description) && text === clean(described.description)) return true;
  return /FEC |LDA |political committee|lobbying/i.test(text);
}

function locationLine(fields, ldaState) {
  const city = clean(fields && fields.city);
  const state = clean(fields && fields.state) || clean(ldaState);
  const zip = clean(fields && fields.zip);
  const parts = [city, state, zip].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

export function sourceLinks(org, described) {
  const links = [];
  const fecId = clean(org && org.committee_id);
  const fecHref = officialHref(org && org.url) || (fecId ? "https://www.fec.gov/data/committee/" + fecId + "/" : null);
  if (fecHref) links.push({ label: "FEC.gov committee record", href: fecHref });
  const describedHref = officialHref(described && described.href);
  if (describedHref && !links.some((link) => link.href === describedHref)) {
    links.push({ label: described && described.source_name ? described.source_name : "Official filing record", href: describedHref });
  }
  if (String(org && org.kind || "").startsWith("lda") || (org && org.lda_id)) {
    links.push({ label: "Senate LDA search", href: "https://lda.gov/filings/public/filing/search/" });
    links.push({ label: "LDA.gov", href: "https://lda.gov/" });
  }
  return links;
}

function recipientKey(member) {
  return clean(member && (member.slug || member.bioguide || member.name));
}

function chamberLabel(chamber) {
  const value = clean(chamber);
  if (!value) return null;
  if (/^house$/i.test(value)) return "House";
  if (/^senate$/i.test(value)) return "Senate";
  if (/^executive$/i.test(value)) return "Executive";
  return value;
}

export function recipientRows(members, peopleBySlug, peopleByBio) {
  const bySlug = peopleBySlug || new Map();
  const byBio = peopleByBio || new Map();
  const rows = [];
  for (const member of members || []) {
    const person = (member.slug && bySlug.get(member.slug)) || (member.bioguide && byBio.get(member.bioguide)) || null;
    rows.push({
      slug: member.slug,
      name: member.name,
      bioguide: member.bioguide || (person && person.bioguide) || null,
      relationship: member.relationship || "",
      total: Number.isFinite(Number(member.total)) ? Number(member.total) : null,
      claim: member.claim,
      party: person && person.party ? person.party : null,
      chamber: chamberLabel(person && person.chamber),
      image_urls: member.image_urls || [],
    });
  }
  return rows;
}

export function recipientBreakdown(rows) {
  const parties = new Map();
  const chambers = new Map();
  for (const row of rows || []) {
    if (row.party) parties.set(row.party, (parties.get(row.party) || 0) + 1);
    if (row.chamber) chambers.set(row.chamber, (chambers.get(row.chamber) || 0) + 1);
  }
  const list = (map) => [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([label, count]) => ({ label, count }));
  return { parties: list(parties), chambers: list(chambers) };
}

export function lobbyingDetails(org, members, described) {
  const bits = ldaBits(described && described.description);
  const issues = [];
  const bills = [];
  const seenIssue = new Set();
  const seenBill = new Set();
  const issue = clean(described && described.issue_area) || bits.general;
  if (issue) {
    issues.push(issue);
    seenIssue.add(issue.toLowerCase());
  }
  for (const member of members || []) {
    const storedIssue = clean(member.general_issue || member.issue || member.general_issue_code_display);
    if (storedIssue && !seenIssue.has(storedIssue.toLowerCase())) {
      seenIssue.add(storedIssue.toLowerCase());
      issues.push(storedIssue);
    }
    const rel = clean(member.relationship) || "";
    const bill = rel.match(/lobbying disclosure on ([^(]+)/i);
    if (bill) {
      const label = clean(bill[1]);
      if (label && !seenBill.has(label.toLowerCase())) {
        seenBill.add(label.toLowerCase());
        bills.push(label);
      }
    }
  }
  const lda = String(org && org.kind || "").startsWith("lda") || Boolean(org && org.lda_id) || Boolean(issue) || bills.length > 0;
  return {
    present: lda,
    issue_area: issue,
    issues,
    bills,
    registrant: bits.registrant,
    state: bits.state,
  };
}

export function relatedConnections({ org, described, relatedOrgs }) {
  const connected = clean(org && org.connected_org) || clean(described && described.connected_org);
  const bits = ldaBits(described && described.description);
  const shared = (relatedOrgs || []).filter((row) => row && row.slug && row.slug !== (org && org.slug));
  return {
    connected_org: connected,
    registrant: bits.registrant,
    shared,
  };
}

export function sharedRecipientOrgs(org, catalog) {
  const mine = new Set((org && org.members || []).map(recipientKey).filter(Boolean));
  if (!mine.size) return [];
  const hits = [];
  for (const other of catalog || []) {
    if (!other || other.slug === org.slug) continue;
    const shared = [];
    for (const member of other.members || []) {
      const key = recipientKey(member);
      if (key && mine.has(key)) shared.push(member.name || member.slug);
    }
    const unique = [...new Set(shared)];
    if (unique.length) {
      hits.push({
        slug: other.slug,
        name: other.name,
        shared_count: unique.length,
        shared_names: unique.slice(0, 4),
      });
    }
  }
  hits.sort((a, b) => b.shared_count - a.shared_count || String(a.name).localeCompare(String(b.name)));
  return hits.slice(0, 12);
}

export function profileTabs(lobbyingPresent) {
  const tabs = [
    ["overview", "Overview / Filing Profile"],
    ["recipients", "Recipients / Politicians Backed"],
  ];
  if (lobbyingPresent) tabs.push(["lobbying", "Lobbying & Issues"]);
  tabs.push(["connections", "Connections"]);
  tabs.push(["sources", "Sources / Report an Error"]);
  return tabs;
}

export function orgProfileModel({ org, members, described, totals, people, fecFields, relatedOrgs } = {}) {
  const peopleBySlug = new Map();
  const peopleByBio = new Map();
  for (const person of people || []) {
    if (person && person.slug) peopleBySlug.set(person.slug, person);
    if (person && person.bioguide) peopleByBio.set(person.bioguide, person);
  }
  const fields = fecFields || fecCommitteeFields(org && org.committee_id);
  const summary = filingSummary(org, described);
  const lobbying = lobbyingDetails(org, members, described);
  const recipients = recipientRows(members, peopleBySlug, peopleByBio);
  const connections = relatedConnections({ org, described, relatedOrgs });
  const ldaState = lobbying.state;
  const location = locationLine(fields, ldaState);
  const party = clean(fields && fields.party) || clean(org && org.party);
  const stats = [];
  if (totals && totals.fecTotal != null) stats.push({ label: "Filed amounts on linked records", value: totals.fecTotal, kind: "usd" });
  stats.push({ label: "Current members listed", value: String((members || []).length), kind: "text" });
  if (org && org.committee_id) stats.push({ label: "FEC committee ID", value: org.committee_id, kind: "text", href: officialHref(org.url) || ("https://www.fec.gov/data/committee/" + org.committee_id + "/") });
  if (org && org.lda_id) stats.push({ label: "LDA ID", value: String(org.lda_id), kind: "text" });
  if (connections.connected_org) stats.push({ label: "Connected organization", value: connections.connected_org, kind: "text" });
  if (party) stats.push({ label: "Party affiliation as listed with FEC", value: party, kind: "text" });
  if (location) stats.push({ label: fields && (fields.city || fields.state) ? "Location on FEC committee master" : "Location on LDA record", value: location, kind: "text" });
  return {
    badges: classificationBadges(org, described),
    summary,
    grounded: summaryIsGrounded(summary, described),
    stats,
    tabs: profileTabs(lobbying.present),
    recipients,
    breakdown: recipientBreakdown(recipients),
    lobbying,
    connections,
    links: sourceLinks(org, described),
    location,
    party,
    fields: fields || null,
  };
}
