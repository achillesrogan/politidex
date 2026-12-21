/** Profile money-flow buckets: funding sources, committees, and listed recipients. */

import { readableOrgName, relativeBar } from "./org-display.mjs";

export const MONEY_TOP_N = 8;
export const PROFILE_MONEY_NOTE =
  "Funding sources are committee contributions reported to this official. Committees are the recipient accounts named in those filings. Recipients appear when a listed committee has its own reported-outflows record.";

function ok(row, claims) {
  if (!row || !row.claim) return false;
  if (!claims) return true;
  const claim = claims[row.claim];
  return Boolean(claim && claim.status === "verified" && claim.source_url);
}

function withBars(rows) {
  const max = Math.max(...rows.map((row) => row.amount || 0), 0);
  return rows.map((row) => ({ ...row, bar: relativeBar(row.amount, max) }));
}

export function profileMoneyBuckets(profile, claims) {
  const ties = (profile && profile.ties) || {};
  const moneyRows = ((ties.money && ties.money.rows) || []).filter((row) => ok(row, claims) && Number(row.total) > 0);
  const pacRows = moneyRows.length ? [] : ((profile && profile.pacs) || []).filter((row) => ok(row, claims) && Number(row.largest) > 0);
  const sources = withBars(
    (moneyRows.length ? moneyRows : pacRows).map((row) => ({
      id: "src:" + (row.giver_id || row.claim),
      group: "sources",
      name: readableOrgName(row.giver_name || row.name),
      officialName: row.giver_name || row.name,
      amount: Number(row.total || row.largest),
      category: "FEC PAC",
      claim: row.claim,
      orgSlug: row.org_slug || null,
      sourceHref: row.disbursements_url || row.url || null,
      recipientId: row.recipient_id || null,
      recipientName: row.recipient_name || null,
      recipientRole: row.recipient_role || null,
    })).sort((a, b) => b.amount - a.amount),
  );

  const committeesMap = new Map();
  for (const row of moneyRows) {
    const id = row.recipient_id || row.recipient_name;
    if (!id) continue;
    const current = committeesMap.get(id) || {
      id: "cmte:" + id,
      group: "committees",
      name: readableOrgName(row.recipient_name || id),
      officialName: row.recipient_name || id,
      amount: 0,
      category: row.recipient_role === "leadership_pac" ? "Leadership PAC" : "Campaign committee",
      claim: row.claim,
      officialId: row.recipient_id || null,
      orgSlug: null,
      sourceHref: row.receipts_url || row.disbursements_url || null,
    };
    current.amount += Number(row.total) || 0;
    committeesMap.set(id, current);
  }
  const committees = withBars([...committeesMap.values()].sort((a, b) => b.amount - a.amount));

  const ieRows = ((ties.ie && ties.ie.rows) || []).filter((row) => ok(row, claims) && Number(row.total) > 0);
  const recipients = withBars(
    ieRows.map((row) => ({
      id: "ie:" + (row.spender_id || row.claim),
      group: "recipients",
      name: readableOrgName(row.spender_name),
      officialName: row.spender_name,
      amount: Number(row.total),
      category: row.support_oppose_full || "Independent expenditure",
      claim: row.claim,
      orgSlug: row.org_slug || null,
      officialId: row.spender_id || null,
      sourceHref: row.disbursements_url || null,
    })).sort((a, b) => b.amount - a.amount),
  );

  return { sources, committees, recipients };
}

export function filterMoneyRows(rows, { query = "", category = "any", limit = MONEY_TOP_N, expanded = false } = {}) {
  const needle = String(query || "").trim().toLowerCase();
  const filtered = (rows || []).filter((row) => {
    if (category && category !== "any" && row.category !== category) return false;
    if (!needle) return true;
    return String(row.name || "").toLowerCase().includes(needle) || String(row.officialName || "").toLowerCase().includes(needle);
  });
  if (expanded || filtered.length <= limit) return { rows: filtered, hidden: 0, total: filtered.length };
  return { rows: filtered.slice(0, limit), hidden: filtered.length - limit, total: filtered.length };
}

export function moneyCategories(buckets) {
  const set = new Set();
  for (const group of ["sources", "committees", "recipients"]) {
    for (const row of buckets[group] || []) if (row.category) set.add(row.category);
  }
  return [...set];
}
