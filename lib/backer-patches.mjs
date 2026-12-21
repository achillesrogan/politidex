/** Top reported FEC and LDA organization ties for the profile patch grid. */

import { readableOrgName, relativeBar } from "./org-display.mjs";
import { orgDescription } from "./role-record.mjs";

export const PATCH_HEADING = "Top Reported Backers & Lobbying Ties";
export const PATCH_NOTE =
  "These tiles list organizations that appear in FEC committee-contribution filings and LDA lobbying-disclosure matches stored for this official. Dollar amounts are the filed totals in those FEC records. A tile is a filing match. It does not, by itself, imply coordination, influence, or wrongdoing.";
export const PATCH_BAR_NOTE =
  "Bar length: relative to the largest filed dollar amount in this strip. Not a score or rank.";
export const PATCH_LIMIT = 8;

const BANNED = /\b(sponsors?|owns|bought|score|rank|leaderboard|xp|battle)\b/i;

function verifiedRow(row, claims) {
  if (!row || !row.claim) return false;
  if (!claims) return true;
  const claim = claims[row.claim];
  return Boolean(claim && claim.status === "verified" && claim.source_url && claim.retrieved_at);
}

function moneyPatches(ties, claims) {
  const rows = ((ties && ties.money && ties.money.rows) || []).filter((row) => verifiedRow(row, claims) && Number(row.total) > 0);
  return rows.map((row) => ({
    id: "fec:" + (row.giver_id || row.claim),
    name: readableOrgName(row.giver_name),
    officialName: row.giver_name,
    category: "FEC PAC",
    amount: Number(row.total),
    amountLabel: null,
    filings: row.count || null,
    claim: row.claim,
    orgSlug: row.org_slug || null,
    sourceHref: row.disbursements_url || null,
    kind: "fec",
    committeeId: row.giver_id || null,
  }));
}

function lobbyingPatches(ties, claims) {
  const rows = ((ties && ties.lobbying && ties.lobbying.rows) || []).filter((row) => verifiedRow(row, claims));
  const byClient = new Map();
  for (const row of rows) {
    const key = String(row.client_id || row.client_slug || row.client_name || row.claim);
    const current = byClient.get(key);
    const amount = Number(row.income || row.expenses || row.amount || 0);
    if (!current) {
      byClient.set(key, {
        id: "lda:" + key,
        name: readableOrgName(row.client_name),
        officialName: row.client_name,
        category: "Lobbying",
        amount: Number.isFinite(amount) && amount > 0 ? amount : 0,
        filings: 1,
        claim: row.claim,
        orgSlug: row.client_slug || null,
        sourceHref: row.document_url || null,
        kind: "lda",
        ldaId: row.client_id || null,
        bills: row.bill_label ? [row.bill_label] : [],
      });
    } else {
      current.filings += 1;
      if (Number.isFinite(amount) && amount > current.amount) current.amount = amount;
      if (row.bill_label && !current.bills.includes(row.bill_label)) current.bills.push(row.bill_label);
    }
  }
  return [...byClient.values()];
}

function iePatches(ties, claims) {
  const rows = ((ties && ties.ie && ties.ie.rows) || []).filter((row) => verifiedRow(row, claims) && Number(row.total) > 0);
  return rows.map((row) => ({
    id: "ie:" + (row.spender_id || row.claim),
    name: readableOrgName(row.spender_name),
    officialName: row.spender_name,
    category: "Independent expenditure",
    amount: Number(row.total),
    filings: row.count || null,
    claim: row.claim,
    orgSlug: row.org_slug || null,
    sourceHref: row.disbursements_url || null,
    kind: "ie",
    committeeId: row.spender_id || null,
  }));
}

function pacFallback(profile, claims) {
  const rows = ((profile && profile.pacs) || []).filter((row) => verifiedRow(row, claims) && Number(row.largest) > 0);
  return rows.map((row) => ({
    id: "pac:" + (row.name || row.claim),
    name: readableOrgName(row.name),
    officialName: row.name,
    category: "FEC PAC",
    amount: Number(row.largest),
    filings: row.count || null,
    claim: row.claim,
    orgSlug: row.org_slug || null,
    sourceHref: row.url || null,
    kind: "fec",
    committeeId: row.committee_id || null,
  }));
}

export function backerPatches(profile, claims) {
  const ties = profile && profile.ties;
  const fec = moneyPatches(ties, claims);
  const fallback = fec.length ? [] : pacFallback(profile, claims);
  const lobbying = lobbyingPatches(ties, claims);
  const ie = iePatches(ties, claims);
  const pool = [...fec, ...fallback, ...ie, ...lobbying];
  if (!pool.length) return [];
  const dollars = pool.filter((row) => row.amount > 0).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  const filings = pool.filter((row) => !(row.amount > 0)).sort((a, b) => (b.filings || 0) - (a.filings || 0) || a.name.localeCompare(b.name));
  const picked = [];
  const seen = new Set();
  for (const row of [...dollars, ...filings]) {
    const key = row.kind + ":" + (row.orgSlug || row.officialName || row.id);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(row);
    if (picked.length >= PATCH_LIMIT) break;
  }
  const maxAmount = Math.max(...picked.map((row) => row.amount || 0), 0);
  const maxFilings = Math.max(...picked.map((row) => row.filings || 0), 0);
  return picked.map((row) => {
    const useDollars = row.amount > 0;
    const max = useDollars ? maxAmount : maxFilings;
    const value = useDollars ? row.amount : row.filings || 0;
    const described = orgDescription({
      orgSlug: row.orgSlug,
      committeeId: row.committeeId,
      ldaId: row.ldaId,
      kind: row.kind,
    });
    return {
      ...row,
      description: described && described.description ? described.description : null,
      descriptionHref: described && (described.href || described.public_href) ? (described.href || described.public_href) : null,
      bar: relativeBar(value, max),
      barLabel: useDollars
        ? "Relative to the largest filed dollar amount in this strip"
        : "Relative to the largest matched-filing count in this strip",
    };
  });
}

export function patchCopyIsNeutral(text) {
  return !BANNED.test(String(text || ""));
}
