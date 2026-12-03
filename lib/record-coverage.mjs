// Per-official file list. A section is on file only when this profile stores a verified claim for it.
// The result is not a score, a rank, a grade, or a comparison with anyone else.

export const RECORD_COVERAGE_FLAG = "POLITIDEX_RECORD_COVERAGE";

export const RECORD_SECTIONS = Object.freeze([
  { id: "votes", label: "Roll-call votes" },
  { id: "finance", label: "Campaign finance" },
  { id: "bills", label: "Bills" },
  { id: "statements", label: "Statements" },
]);

const ON_FILE = "On file";
const NOT_YET = "Not yet on file";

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

export function recordCoverage(profile, claims) {
  const source = profile || {};
  const present = {
    votes: anyOnFile(source.recent_votes, claims),
    finance: anyOnFile(source.money, claims) || anyOnFile(source.pacs, claims),
    bills: anyOnFile(source.bills, claims),
    statements: anyOnFile(source.statements, claims),
  };
  return RECORD_SECTIONS.map((section) => ({
    id: section.id,
    label: section.label,
    status: present[section.id] ? ON_FILE : NOT_YET,
  }));
}
