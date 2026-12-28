/** Verified official portrait hosts. Client-safe: no filesystem access. */

export const STATE_IMAGE_HOSTS = [
  "texas.gov",
  "house.texas.gov",
  "senate.texas.gov",
  "capitol.texas.gov",
  "lrl.texas.gov",
  "ethics.texas.gov",
];

export const LOCAL_IMAGE_HOSTS = [
  "houstontx.gov",
  "harriscountytx.gov",
  "austintexas.gov",
  "traviscountytx.gov",
  "fortworthtexas.gov",
  "tarrantcountytx.gov",
  "dallascityhall.com",
  "dallascounty.org",
  "sa.gov",
  "sanantonio.gov",
  "bexar.org",
  "elpasotexas.gov",
  "collincountytx.gov",
  "plano.gov",
  "dentoncounty.gov",
  "cityofdenton.com",
  "hidalgocounty.us",
  "mcallen.net",
  "fortbendcountytx.gov",
  "sugarlandtx.gov",
  "cityofconroe.org",
  "mctx.org",
  "mctxsheriff.org",
  "mctotx.org",
  "mocotreasurer.org",
  "mctxdao.org",
  "wilcotx.gov",
  "roundrocktexas.gov",
  "cameroncountytx.gov",
  "brownsvilletx.gov",
];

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
    if (EXECUTIVE_IMAGE_HOSTS.some((allowed) => host === allowed || host.endsWith("." + allowed))) return true;
    if (STATE_IMAGE_HOSTS.some((allowed) => host === allowed || host.endsWith("." + allowed))) return true;
    return LOCAL_IMAGE_HOSTS.some((allowed) => host === allowed || host.endsWith("." + allowed));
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
  const src = typeof portrait === "string" ? portrait : portrait && (portrait.src || portrait.url || portrait.imageUrl);
  if (!src || typeof src !== "string") return null;
  if (localPortraitPath(src)) return src;
  return officialImageUrl(src) ? src : null;
}

export function officialInitials(name) {
  const letters = String(name || "").split(/\s+/).filter(Boolean).slice(-2).map((part) => part.slice(0, 1)).join("").toUpperCase();
  return letters || "?";
}
