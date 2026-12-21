/** Readable organization names for display. Official ALL-CAPS filing names stay on the claim. */

const KEEP = new Set([
  "PAC", "FEC", "LDA", "USA", "US", "AFL", "CIO", "LLC", "LLP", "INC", "CO",
  "DC", "NY", "II", "III", "IV", "SEIU", "AFSCME", "NEA", "AARP", "UAW",
  "IBEW", "CWA", "NRA", "DNC", "RNC", "DCCC", "NRCC", "DSCC", "NRSC",
  "AIPAC", "NFIB", "AFLCIO",
]);

function tokenCase(token) {
  if (!/[A-Za-z]/.test(token)) return token;
  const letters = token.replace(/[^A-Za-z]/g, "");
  const upper = letters.toUpperCase();
  if (KEEP.has(upper)) return token.replace(letters, upper);
  if (letters.length <= 5 && letters === letters.toUpperCase() && !/[AEIOU]/.test(upper)) {
    return token.replace(letters, upper);
  }
  const lower = token.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function readableOrgName(name) {
  const raw = String(name || "").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  const letters = raw.replace(/[^A-Za-z]/g, "");
  if (!letters || letters !== letters.toUpperCase()) return raw;
  return raw.split(/(\s+|\/|-|,)/).map(tokenCase).join("");
}

export function relativeBar(value, max) {
  const amount = Number(value);
  const top = Number(max);
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(top) || top <= 0) return 0;
  return Math.max(2, Math.min(100, (amount / top) * 100));
}
