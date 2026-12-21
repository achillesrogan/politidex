/** Role-authentic actions, tenure notes, and filing-grounded organization descriptions. */

import fs from "node:fs";
import path from "node:path";

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function officialHttps(url) {
  try {
    const parsed = new URL(String(url || ""));
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    if (host === "localhost") return null;
    if (host.endsWith(".gov") || host === "federalregister.gov" || host.endsWith(".federalregister.gov")) return parsed.href;
    return null;
  } catch {
    return null;
  }
}

function ready(row) {
  if (!row || !row.text) return null;
  const href = officialHttps(row.href || row.source_url);
  const retrieved = String(row.retrieved_at || "").trim();
  if (!href || !retrieved) return null;
  return {
    kind: row.kind || "record",
    text: String(row.text).replace(/\s+/g, " ").trim(),
    href,
    retrieved_at: retrieved,
    source_name: String(row.source_name || "Official record"),
    excerpt: row.excerpt || "",
    date: row.date || null,
  };
}

let actionsFile;
let orgsFile;
let coverageFile;

export function readActionsFile() {
  if (!actionsFile) actionsFile = readJson(path.join(process.cwd(), "data", "records", "actions.json"), { people: {} });
  return actionsFile;
}

export function readOrgDescriptions() {
  if (!orgsFile) orgsFile = readJson(path.join(process.cwd(), "data", "records", "org-descriptions.json"), { fec: {}, lda_clients: {} });
  return orgsFile;
}

export function readRecordCoverage() {
  if (!coverageFile) coverageFile = readJson(path.join(process.cwd(), "data", "records", "coverage.json"), {});
  return coverageFile;
}

export function actionsFor({ slug, bioguide } = {}) {
  const people = readActionsFile().people || {};
  const row = (slug && people[slug]) || Object.values(people).find((item) => item && bioguide && item.bioguide === bioguide) || null;
  if (!row) return { notes: [], actions: [], role: null, chamber: null };
  return {
    notes: (row.notes || []).map(ready).filter(Boolean),
    actions: (row.actions || []).map(ready).filter(Boolean),
    role: row.role || null,
    chamber: row.chamber || null,
    name: row.name || null,
  };
}

function canonicalOfficeRole(role) {
  return String(role || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:u\.s\.|us)\s+/i, "")
    .trim();
}

export function isNonvotingRole(role) {
  const normalized = canonicalOfficeRole(role);
  return /^delegate$/i.test(normalized) || /^resident commissioner$/i.test(normalized);
}

function committeeIdFromSlug(slug) {
  const match = String(slug || "").match(/^fec-(c\d{8})$/i);
  return match ? match[1].toUpperCase() : null;
}

function ldaIdFromSlug(slug) {
  const match = String(slug || "").match(/^lda-(?:client|registrant)-(\d+)/i);
  return match ? match[1] : null;
}

export function orgDescription({ orgSlug, committeeId, ldaId, kind, org } = {}) {
  const file = readOrgDescriptions();
  const fecId = committeeId || committeeIdFromSlug(orgSlug) || (org && org.committee_id) || null;
  const clientId = ldaId || ldaIdFromSlug(orgSlug) || (org && org.lda_id) || null;
  if (fecId && file.fec && file.fec[fecId]) {
    const row = file.fec[fecId];
    if (row && row.description && officialHttps(row.href) && row.retrieved_at) return row;
  }
  if (clientId && file.lda_clients && file.lda_clients[String(clientId)]) {
    const row = file.lda_clients[String(clientId)];
    if (row && row.description && row.retrieved_at) return row;
  }
  if (org) return describeFromOrgRecord(org);
  if (fecId) {
    return {
      description: "FEC political committee " + fecId + ".",
      href: "https://www.fec.gov/data/committee/" + fecId + "/",
      retrieved_at: file.retrieved_at || null,
      source_name: "Federal Election Commission",
      entity_type: "FEC committee",
    };
  }
  if (clientId || /^lda-/.test(String(orgSlug || ""))) {
    const registrant = /^lda-registrant-/.test(String(orgSlug || ""));
    return {
      description: registrant ? "Registered LDA lobbying registrant." : "Registered LDA lobbying client.",
      href: "https://lda.gov/",
      retrieved_at: file.retrieved_at || null,
      source_name: "Senate Office of Public Records, LDA.gov",
      entity_type: registrant ? "registered LDA lobbying registrant" : "registered LDA lobbying client",
    };
  }
  return null;
}

export function describeFromOrgRecord(org) {
  if (!org) return null;
  if (org.kind === "fec-committee" || org.committee_id) {
    const parts = [];
    const typeLabel = org.committee_type_full || org.committee_type;
    if (typeLabel) parts.push("FEC committee type: " + typeLabel + ".");
    if (org.designation_full || org.designation) parts.push("Designation: " + (org.designation_full || org.designation) + ".");
    if (org.connected_org) parts.push("Connected organization as listed with FEC: " + org.connected_org + ".");
    if (org.org_type_full) parts.push("Interest group category: " + org.org_type_full + ".");
    if (!parts.length) return null;
    return {
      description: parts.join(" "),
      href: org.url || (org.committee_id ? "https://www.fec.gov/data/committee/" + org.committee_id + "/" : null),
      retrieved_at: org.retrieved_at || null,
      source_name: "Federal Election Commission",
      entity_type: org.committee_type_full || "FEC committee",
    };
  }
  if (String(org.kind || "").startsWith("lda")) {
    return {
      description: org.kind === "lda-registrant" ? "Registered LDA lobbying registrant." : "Registered LDA lobbying client.",
      href: org.url || "https://lda.gov/",
      retrieved_at: org.retrieved_at || null,
      source_name: "Senate Office of Public Records, LDA.gov",
      entity_type: org.kind === "lda-registrant" ? "registered LDA lobbying registrant" : "registered LDA lobbying client",
    };
  }
  return null;
}

export function orgFilingTotals(org) {
  const members = (org && org.members) || [];
  let fec = 0;
  let lda = 0;
  let fecRows = 0;
  let ldaRows = 0;
  const issues = new Map();
  for (const member of members) {
    const amount = Number(member && member.total);
    if (Number.isFinite(amount) && amount !== 0 && (org.kind === "fec-committee" || member.relationship)) {
      if (org.kind === "fec-committee") {
        fec += amount;
        fecRows += 1;
      }
    }
    if (String(org.kind || "").startsWith("lda")) {
      ldaRows += 1;
      const issue = String(member.general_issue || member.issue || "").trim();
      if (issue) issues.set(issue, (issues.get(issue) || 0) + 1);
    }
  }
  return {
    fecTotal: fecRows ? fec : null,
    fecRows,
    ldaRows: ldaRows || null,
    issues: [...issues.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name]) => name),
  };
}
