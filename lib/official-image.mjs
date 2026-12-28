/** Verified official portrait hosts. Client-safe: no filesystem access. */

export const EXECUTIVE_IMAGE_HOSTS = [
  "whitehouse.gov",
  "usda.gov",
  "energy.gov",
  "interior.gov",
  "doi.gov",
  "va.gov",
  "commerce.gov",
  "ustr.gov",
  "dni.gov",
  "odni.gov",
  "cia.gov",
  "dol.gov",
  "sba.gov",
  "epa.gov",
  "ed.gov",
  "state.gov",
  "dhs.gov",
  "defense.gov",
  "war.gov",
  "hhs.gov",
  "treasury.gov",
  "hud.gov",
  "transportation.gov",
  "dot.gov",
  "justice.gov",
  "omb.gov",
];

export function officialImageUrl(url) {
  try {
    const parsed = new URL(String(url));
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    if (parsed.protocol !== "https:") return false;
    if (host === "congress.gov" || host.endsWith(".congress.gov")) return true;
    return EXECUTIVE_IMAGE_HOSTS.some((allowed) => host === allowed || host.endsWith("." + allowed));
  } catch {
    return false;
  }
}

export function congressImageUrl(url) {
  try {
    const parsed = new URL(String(url));
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    return parsed.protocol === "https:" && (host === "congress.gov" || host.endsWith(".congress.gov"));
  } catch {
    return false;
  }
}

/** Same-origin cached portraits, when a local file is published under /portraits/. */
export function localPortraitPath(url) {
  const src = String(url || "");
  return src.startsWith("/portraits/") && !src.includes("..") && !src.includes("\\") && !src.includes("//") && !src.includes(":");
}

/** Return a portrait src only when it is a verified official URL or a same-origin /portraits/ path. */
export function verifiedPortraitSrc(portrait) {
  const src = typeof portrait === "string" ? portrait : portrait && portrait.src;
  if (!src || typeof src !== "string") return null;
  if (localPortraitPath(src)) return src;
  return officialImageUrl(src) ? src : null;
}

export function officialInitials(name) {
  const letters = String(name || "").split(/\s+/).filter(Boolean).slice(-2).map((part) => part.slice(0, 1)).join("").toUpperCase();
  return letters || "?";
}
