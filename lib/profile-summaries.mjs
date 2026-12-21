/** Deterministic one-paragraph summaries from verified structured profile records. */

const BANNED = /\b(sponsors?|owns|bought|score|rank|leaderboard|xp|battle|verdict)\b/i;

function verified(row, claims) {
  if (!row || !row.claim) return false;
  if (!claims) return true;
  const claim = claims[row.claim];
  return Boolean(claim && claim.status === "verified" && claim.source_url && claim.retrieved_at);
}

function usd(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return null;
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

function dateWindow(dates) {
  const clean = [...new Set((dates || []).map((item) => String(item || "").slice(0, 10)).filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item)))].sort();
  if (!clean.length) return null;
  if (clean[0] === clean[clean.length - 1]) return clean[0];
  return clean[0] + " to " + clean[clean.length - 1];
}

function topCounts(map, limit = 3) {
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
}

function moneyValue(profile, claims, label) {
  const row = ((profile && profile.money) || []).find((item) => item && item.label === label && verified(item, claims));
  return row ? Number(row.value) : null;
}

export function billsSummary(profile, claims, career) {
  const bills = ((profile && profile.bills) || []).filter((bill) => verified(bill, claims));
  const windowCount = Number.isInteger(profile && profile.bills_119_count_in_window) ? profile.bills_119_count_in_window : bills.length;
  const careerCount = career && Number.isInteger(career.sponsoredBillCount) ? career.sponsoredBillCount : null;
  if (!bills.length && !(windowCount > 0) && !(careerCount > 0)) return null;

  const types = new Map();
  const areas = new Map();
  const statuses = new Map();
  let enacted = 0;
  let statusKnown = 0;
  for (const bill of bills) {
    const type = String(bill.type || (String(bill.label || "").match(/^[A-Z.]+/) || [])[0] || "").replace(/\./g, "").toUpperCase();
    if (type) types.set(type, (types.get(type) || 0) + 1);
    const area = String(bill.policy_area || bill.policyArea || bill.subject || "").trim();
    if (area) areas.set(area, (areas.get(area) || 0) + 1);
    const status = String(bill.status || bill.latest_action || bill.latestAction || "").trim();
    if (status) {
      statusKnown += 1;
      statuses.set(status, (statuses.get(status) || 0) + 1);
      if (/\benacted\b|\bbecame law\b|\bpublic law\b/i.test(status) || bill.enacted === true) enacted += 1;
    } else if (bill.enacted === true) {
      statusKnown += 1;
      enacted += 1;
    }
  }

  const parts = [];
  if (careerCount > 0) {
    parts.push("Congress.gov lists " + careerCount + " bills and resolutions introduced by this official across the stored career record. Amendments are not included.");
  }
  if (windowCount > 0) {
    parts.push("The 119th Congress window on this profile lists " + windowCount + " of those items.");
  }
  if (bills.length) {
    parts.push("This page lists " + bills.length + " of the most recently listed 119th Congress items.");
  }
  const window = dateWindow(bills.map((bill) => bill.date));
  if (window) parts.push("Those listed items were introduced from " + window + ".");
  if (areas.size) {
    parts.push("Policy areas stored on the listed items: " + topCounts(areas).map(([name, count]) => name + " (" + count + ")").join(", ") + ".");
  } else if (types.size) {
    parts.push("Listed types on that recent window: " + topCounts(types, 6).map(([name, count]) => name + " (" + count + ")").join(", ") + ".");
  }
  if (statusKnown) {
    parts.push("Status fields stored on " + statusKnown + " listed items include " + enacted + " marked enacted or public law.");
    const topStatus = topCounts(statuses, 2);
    if (topStatus.length) parts.push("Most common stored status text: " + topStatus.map(([name, count]) => name + " (" + count + ")").join(", ") + ".");
  }
  const paragraph = parts.join(" ");
  return paragraph || null;
}

export function backersSummary(profile, claims) {
  const receipts = moneyValue(profile, claims, "Total receipts");
  const pac = moneyValue(profile, claims, "Contributions from other political committees (PACs)");
  const ties = (profile && profile.ties) || {};
  const money = ((ties.money && ties.money.rows) || []).filter((row) => verified(row, claims) && Number(row.total) > 0);
  const pacs = money.length ? [] : ((profile && profile.pacs) || []).filter((row) => verified(row, claims) && Number(row.largest) > 0);
  const lobbying = ((ties.lobbying && ties.lobbying.rows) || []).filter((row) => verified(row, claims));
  const ie = ((ties.ie && ties.ie.rows) || []).filter((row) => verified(row, claims) && Number(row.total) > 0);
  if (receipts == null && pac == null && !money.length && !pacs.length && !lobbying.length && !ie.length) return null;

  const parts = [];
  if (receipts != null) parts.push("FEC records list " + usd(receipts) + " in total receipts for the 2025–26 cycle.");
  if (pac != null) parts.push("Contributions from other political committees on that cycle total " + usd(pac) + ".");
  const givers = (money.length ? money : pacs).slice().sort((a, b) => Number(b.total || b.largest) - Number(a.total || a.largest)).slice(0, 3);
  if (givers.length) {
    parts.push(
      "The largest listed committee givers on this profile are " +
        givers.map((row) => (row.giver_name || row.name) + " (" + usd(row.total || row.largest) + ")").join(", ") +
        ".",
    );
  }
  const sectors = new Map();
  for (const row of money) {
    const label = String(row.org_type_full || "").trim();
    if (label) sectors.set(label, (sectors.get(label) || 0) + 1);
  }
  if (sectors.size) {
    parts.push("Interest-group categories stored on those FEC rows: " + topCounts(sectors).map(([name, count]) => name + " (" + count + ")").join(", ") + ".");
  }
  if (lobbying.length) {
    const clients = [];
    for (const row of lobbying) {
      const name = String(row.client_name || "").trim();
      if (name && !clients.includes(name)) clients.push(name);
    }
    parts.push("LDA filings matched on this profile: " + lobbying.length + (clients.length ? ". Clients named on those matches include " + clients.slice(0, 3).join(", ") : "") + ".");
  }
  if (ie.length) {
    parts.push("Independent-expenditure rows on file: " + ie.length + ", totaling " + usd(ie.reduce((sum, row) => sum + Number(row.total || 0), 0)) + ".");
  }
  const window = dateWindow([
    profile && profile.money_meta && profile.money_meta.coverage_end,
    ...money.map((row) => row.retrieved_at),
    ...lobbying.map((row) => row.filing_year ? String(row.filing_year) + "-01-01" : ""),
  ]);
  if (profile && profile.money_meta && profile.money_meta.coverage_end) {
    parts.push("The FEC totals coverage end date on file is " + String(profile.money_meta.coverage_end).slice(0, 10) + ".");
  } else if (window) {
    parts.push("Stored filing dates on these rows run from " + window + ".");
  }
  const paragraph = parts.join(" ");
  return paragraph || null;
}

export function statementsSummary(profile, claims) {
  const rows = []
    .concat((profile && profile.statements) || [])
    .concat((profile && profile.public_statements) || [])
    .concat(((profile && profile.posts) || []).filter((row) => row && (row.platform || row.topic || row.statement || row.source_kind === "statement")));
  const verifiedRows = rows.filter((row) => verified(row, claims) || (row && row.source_url && row.retrieved_at && (row.text || row.statement || row.title)));
  if (!verifiedRows.length) return null;
  const platforms = new Map();
  const topics = new Map();
  for (const row of verifiedRows) {
    const platform = String(row.platform || row.source_name || row.source || "").trim();
    if (platform) platforms.set(platform, (platforms.get(platform) || 0) + 1);
    const topic = String(row.topic || row.subject || "").trim();
    if (topic) topics.set(topic, (topics.get(topic) || 0) + 1);
  }
  const parts = ["This profile stores " + verifiedRows.length + " public statements on the structured record."];
  if (platforms.size) parts.push("Platforms or sources on record: " + topCounts(platforms, 4).map(([name, count]) => name + " (" + count + ")").join(", ") + ".");
  const window = dateWindow(verifiedRows.map((row) => row.date || row.published_at));
  if (window) parts.push("Those statements span " + window + ".");
  if (topics.size) parts.push("Recurring topics stored on the record: " + topCounts(topics).map(([name, count]) => name + " (" + count + ")").join(", ") + ".");
  return parts.join(" ");
}

export function headerSummary({
  name,
  office,
  region,
  party,
  terms,
  receipts,
} = {}) {
  const parts = [];
  const who = String(name || "").trim();
  const role = String(office || "").trim();
  const place = String(region || "").trim();
  if (who && role) parts.push(who + " is listed as " + role + (place ? " for " + place : "") + ".");
  else if (who) parts.push(who + ".");
  if (party) parts.push("Party: " + String(party).trim() + ".");
  if (terms) parts.push("Terms served: " + String(terms).trim() + ".");
  if (receipts) parts.push("Current-cycle receipts: " + String(receipts).trim() + ".");
  const paragraph = parts.join(" ");
  return paragraph && summaryCopyIsNeutral(paragraph) ? paragraph : paragraph || null;
}

export function profileSummaries(profile, claims, career) {
  return {
    bills: billsSummary(profile, claims, career),
    backers: backersSummary(profile, claims),
    statements: statementsSummary(profile, claims),
  };
}

export function summaryCopyIsNeutral(text) {
  return !BANNED.test(String(text || ""));
}
