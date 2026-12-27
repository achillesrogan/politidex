/** Browser-side ZIP lookup helpers. The ZIP never belongs in a URL or query string. */

export const ZIP_STORAGE_KEY = "politidex.zip";

export function normalizeZip(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 5);
  return digits.length === 5 ? digits : "";
}

export function lookupZip(snapshot, zip) {
  const code = normalizeZip(zip);
  if (!code || !snapshot || !snapshot.zips) return null;
  return snapshot.zips[code] || null;
}

export function districtLabel(row) {
  if (!row) return "";
  if (row.label) return row.label;
  if (!row.district) return row.state + " at-large";
  return row.state + "-" + row.district;
}

export function sldLabel(row, chamber) {
  if (!row) return "";
  if (row.label) return row.label;
  const prefix = chamber === "sldu" || row.chamber === "sldu" ? "SD" : "HD";
  return row.state + "-" + prefix + "-" + row.district;
}

export function texasDistricts(entry) {
  const sldu = ((entry && entry.sldu) || []).filter((row) => row.state === "TX");
  const sldl = ((entry && entry.sldl) || []).filter((row) => row.state === "TX");
  return { sldu, sldl, texas: sldu.length + sldl.length > 0 };
}

export function matchStateLegislator(index, chamber, district) {
  const rows = (index && index.legislators) || [];
  const wanted = chamber === "sldu" || chamber === "senate" || chamber === "upper" ? "senate" : "house";
  return rows.find((row) => row.chamber === wanted && Number(row.district) === Number(district)) || null;
}

export function vacantStateSeat(index, chamber, district) {
  const key = chamber === "sldu" || chamber === "senate" || chamber === "upper" ? "sldu" : "sldl";
  const vacant = ((index && index.vacant) || {})[key] || [];
  return vacant.map(Number).includes(Number(district));
}

export function matchRoster(roster, district) {
  const members = (roster && roster.members) || [];
  const state = district && district.state;
  const number = district ? Number(district.district) : null;
  const house = members.filter((row) => row.chamber === "house" && row.state === state && sameDistrict(row.district, number));
  const senate = members.filter((row) => row.chamber === "senate" && row.state === state);
  return { house, senate };
}

export function sameDistrict(stored, wanted) {
  const a = stored == null || stored === "" ? 0 : Number(stored);
  const b = wanted == null || wanted === "" ? 0 : Number(wanted);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  if (a === b) return true;
  return (a === 0 || a === 98) && (b === 0 || b === 98);
}

export function matchCandidates(snapshot, districts) {
  const rows = (snapshot && snapshot.candidates) || [];
  const states = new Set((districts || []).map((row) => row.state));
  return rows.filter((row) => {
    if (!states.has(row.state) && row.office !== "President") return false;
    if (row.office === "Senate") return states.has(row.state);
    if (row.office === "House") {
      return (districts || []).some((district) => district.state === row.state && sameDistrict(row.district, district.district));
    }
    return false;
  });
}

export function officeFor(officesDoc, state) {
  return officesDoc && officesDoc.offices ? officesDoc.offices[state] || null : null;
}

export function localPilotPlaces(entry) {
  const counties = (entry && entry.counties) || [];
  const places = (entry && entry.places) || [];
  const harris = counties.some((row) => String(row.fips) === "48201");
  const houston = places.some((row) => String(row.fips) === "4835000");
  return { counties, places, harris, houston, local: harris || houston };
}

export function localOfficeFor(officesDoc, fips) {
  return officesDoc && officesDoc.local_offices ? officesDoc.local_offices[fips] || null : null;
}

export function matchLocalOfficials(index, scope) {
  const rows = (index && index.officials) || [];
  if (!scope) return rows;
  return rows.filter((row) => row.jurisdiction === scope || row.scope === scope);
}

export function zipLeaked(url, zip) {
  const code = normalizeZip(zip);
  if (!code) return false;
  return String(url || "").includes(code);
}

/** Keep a ZIP the visitor already typed. Restore a saved ZIP only when the field is still untouched. */
export function zipToKeepAfterLoad({ currentZip, userEdited, savedZip } = {}) {
  if (userEdited) return String(currentZip ?? "");
  const saved = normalizeZip(savedZip);
  if (saved) return saved;
  return String(currentZip ?? "");
}

export function shouldFinishPendingLookup({ pending, ready } = {}) {
  return Boolean(pending) && Boolean(ready);
}
