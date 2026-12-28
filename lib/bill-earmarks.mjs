/** Official CPF/CDS earmark disclosures for voting-record rows. */

import fs from "node:fs";
import path from "node:path";
import { parseBillKey, parseMeasure } from "./vote-summary.mjs";

const BILL_EARMARKS_PATH = path.join(process.cwd(), "data", "build", "site", "bill-earmarks.json");
const BADGE = "Earmarks Disclosed";
const EDITORIAL = /\b(pork(?:\s+alert)?|wasteful|boondoggle|corrupt|kickbacks?)\b/i;
const OFFICIAL_HOSTS = /^(?:www\.)?(?:appropriations\.senate\.gov|appropriations\.house\.gov|congress\.gov|govinfo\.gov)$/i;
const RESOLUTION_KINDS = new Set(["HRES", "SRES", "HCONRES", "SCONRES"]);

function clean(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

export function loadBillEarmarks(file) {
  const target = file || BILL_EARMARKS_PATH;
  try {
    const data = JSON.parse(fs.readFileSync(target, "utf8"));
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

export function earmarkCopyIsClean(text) {
  return !EDITORIAL.test(String(text || ""));
}

function officialSource(url) {
  try {
    const parsed = new URL(String(url || ""));
    return parsed.protocol === "https:" && OFFICIAL_HOSTS.test(parsed.hostname);
  } catch {
    return false;
  }
}

function voteDate(vote) {
  const raw = clean(vote && (vote.date || vote.vote_date || vote.action_date));
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

function voteRoll(vote) {
  const raw = vote && (vote.roll ?? vote.roll_call ?? vote.rollcall);
  if (raw == null || raw === "") return "";
  return String(raw).replace(/[^\d]/g, "");
}

function inScope(vote, record) {
  const date = voteDate(vote);
  if (record.min_date) {
    if (!date || date < record.min_date) return false;
  }
  if (record.max_date) {
    if (!date || date > record.max_date) return false;
  }
  if (Array.isArray(record.roll_calls) && record.roll_calls.length) {
    const roll = voteRoll(vote);
    if (!roll) return false;
    const allowed = record.roll_calls.map((item) => String(item).replace(/[^\d]/g, ""));
    if (!allowed.includes(roll)) return false;
  }
  return true;
}

function isProceduralResolution(vote) {
  const measure = parseMeasure(vote && vote.legis);
  if (measure && RESOLUTION_KINDS.has(measure.kind)) return true;
  const parsed = parseBillKey(vote && vote.legis, vote && vote.question, vote && vote.congress);
  return Boolean(parsed && (parsed.type === "hres" || parsed.type === "sres" || parsed.type === "hconres" || parsed.type === "sconres"));
}

function isNomination(vote) {
  const measure = parseMeasure(vote && vote.legis);
  if (measure && measure.kind === "PN") return true;
  return /nomination/i.test(clean(vote && vote.question));
}

export function earmarkForVote(vote, earmarksMap) {
  if (!vote || typeof vote !== "object") return null;
  const map = earmarksMap && typeof earmarksMap === "object" && !Array.isArray(earmarksMap) ? earmarksMap : {};
  if (!Object.keys(map).length) return null;
  if (isNomination(vote) || isProceduralResolution(vote)) return null;
  const parsed = parseBillKey(vote.legis, vote.question, vote.congress);
  if (!parsed || parsed.type === "hres" || parsed.type === "sres") return null;
  const record = map[parsed.key];
  if (!record || typeof record !== "object") return null;
  if (!inScope(vote, record)) return null;
  return record;
}

function formatUsd(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return "";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}

export function earmarkNote(record) {
  if (!record || typeof record !== "object") return "";
  const parts = [
    "Earmarks are member-requested Community Project Funding or Congressionally Directed Spending projects directed to specific recipients or locations.",
  ];
  const note = clean(record.note);
  if (note) parts.push(note);
  const count = Number(record.project_count);
  if (Number.isFinite(count) && count > 0) {
    parts.push("Official disclosure tables list " + count.toLocaleString("en-US") + " projects.");
  }
  const amount = formatUsd(record.disclosed_amount_usd);
  if (amount) parts.push("The disclosed total is " + amount + ".");
  return parts.join(" ");
}

export function earmarkSources(record) {
  const rows = Array.isArray(record && record.sources) ? record.sources : [];
  return rows
    .filter((row) => row && officialSource(row.url))
    .map((row) => ({ label: clean(row.label) || "Official disclosure", url: row.url }));
}

export function earmarkBadgeLabel(record) {
  const label = clean(record && record.badge) || BADGE;
  return label === BADGE ? BADGE : BADGE;
}
