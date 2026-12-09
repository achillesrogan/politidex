// Per-official file list. A section is on file only when this profile stores a verified claim for it.
// The result is not a score, a rank, a grade, or a comparison with anyone else.

export const RECORD_COVERAGE_FLAG = "POLITIDEX_RECORD_COVERAGE";

export const RECORD_SECTIONS = Object.freeze([
  { id: "votes", label: "Roll-call votes" },
  { id: "finance", label: "Campaign finance" },
  { id: "bills", label: "Bills" },
]);

const ON_FILE = "On file";
const NOT_ON_FILE = "Not on file";

export function recordCoverageEnabled(env) {
  return (env || {})[RECORD_COVERAGE_FLAG] === "1";
}

function claimVerified(claims, id) {
  if (typeof id !== "string" || !id) return false;
  const claim = claims && claims[id];
  return Boolean(claim && claim.status === "verified" && claim.source_url && claim.retrieved_at && claim.excerpt);
}

function anyOnFile(items, claims) {
  if (!Array.isArray(items)) return false;
  return items.some((item) => item && claimVerified(claims, item.claim));
}

function hasStoredRows(list) {
  return Array.isArray(list) && list.length > 0;
}

export function recordCoverage(profile, claims) {
  if (claims == null) return null;
  const source = profile || {};
  const stored = hasStoredRows(source.recent_votes)
    || hasStoredRows(source.money)
    || hasStoredRows(source.pacs)
    || hasStoredRows(source.bills);
  if (!stored) return null;
  const present = {
    votes: anyOnFile(source.recent_votes, claims),
    finance: anyOnFile(source.money, claims) || anyOnFile(source.pacs, claims),
    bills: anyOnFile(source.bills, claims),
  };
  return RECORD_SECTIONS.map((section) => ({
    id: section.id,
    label: section.label,
    status: present[section.id] ? ON_FILE : NOT_ON_FILE,
  }));
}
