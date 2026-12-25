/** Submitter source links: https official primary government records only. */

export const SOURCE_LINK_ERROR =
  "Use an https link to an official primary government record, such as a .gov or .mil page, a state legislature, Secretary of State, or ethics site, or a public federal court docket.";

const STATES = new Set([
  "al", "ak", "az", "ar", "ca", "co", "ct", "de", "dc", "fl",
  "ga", "hi", "id", "il", "in", "ia", "ks", "ky", "la", "me",
  "md", "ma", "mi", "mn", "ms", "mo", "mt", "ne", "nv", "nh",
  "nj", "nm", "ny", "nc", "nd", "oh", "ok", "or", "pa", "ri",
  "sc", "sd", "tn", "tx", "ut", "vt", "va", "wa", "wv", "wi", "wy",
]);

const COURT_HOSTS = new Set([
  "courtlistener.com",
  "www.courtlistener.com",
]);

const BLOCKED_HOSTS = new Set([
  "bit.ly", "www.bit.ly",
  "t.co", "www.t.co",
  "tinyurl.com", "www.tinyurl.com",
  "ow.ly", "www.ow.ly",
  "goo.gl", "www.goo.gl",
  "rb.gy", "www.rb.gy",
  "is.gd", "www.is.gd",
  "cutt.ly", "tiny.cc", "buff.ly", "rebrand.ly", "shorturl.at",
  "x.com", "www.x.com",
  "twitter.com", "www.twitter.com", "mobile.twitter.com",
  "facebook.com", "www.facebook.com", "m.facebook.com",
  "instagram.com", "www.instagram.com",
  "tiktok.com", "www.tiktok.com",
  "reddit.com", "www.reddit.com", "old.reddit.com",
  "youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be",
  "linkedin.com", "www.linkedin.com",
  "threads.net", "www.threads.net",
  "bsky.app", "www.bsky.app",
  "medium.com", "www.medium.com",
  "substack.com", "www.substack.com",
  "wordpress.com", "www.wordpress.com",
  "blogspot.com", "www.blogspot.com",
  "wikipedia.org", "www.wikipedia.org", "en.wikipedia.org",
  "wikidata.org", "www.wikidata.org",
]);

const BLOCKED_SUFFIXES = [
  ".medium.com",
  ".substack.com",
  ".wordpress.com",
  ".blogspot.com",
  ".wikipedia.org",
  ".facebook.com",
  ".instagram.com",
  ".tiktok.com",
  ".reddit.com",
  ".youtube.com",
  ".linkedin.com",
  ".bsky.app",
];

function normalizeHost(hostname) {
  return String(hostname || "").toLowerCase().replace(/\.$/, "");
}

function hostBlocked(host) {
  if (!host) return true;
  if (BLOCKED_HOSTS.has(host)) return true;
  return BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

function officialGovOrMil(host) {
  return host.endsWith(".gov") || host.endsWith(".mil");
}

function officialCourtHost(host) {
  return COURT_HOSTS.has(host);
}

const STATE_US_BLOCKED = new Set(["k12", "lib", "cc", "tec", "mus", "cog", "gen", "isa", "nsn", "dst", "fed"]);

// Official state .us hosts that sit outside *.state.<xx>.us. Match the host or a subdomain only.
const STATE_US_OFFICIAL_SUFFIXES = [
  "sos.mn.us",
  "legislature.ohio.us",
  "palegis.us",
  "dccouncil.us",
];

function hostEqualsOrIsSubdomain(host, suffix) {
  return host === suffix || host.endsWith(`.${suffix}`);
}

function officialStateUs(host) {
  if (!host.endsWith(".us")) return false;
  const labels = host.split(".");
  if (labels.some((label) => STATE_US_BLOCKED.has(label))) return false;
  const stateGov = host.match(/\.state\.([a-z]{2})\.us$/);
  if (stateGov && STATES.has(stateGov[1])) return true;
  return STATE_US_OFFICIAL_SUFFIXES.some((suffix) => hostEqualsOrIsSubdomain(host, suffix));
}

export function officialPrimarySourceHost(hostname) {
  const host = normalizeHost(hostname);
  if (!host || host.includes("..") || host === "localhost" || host.endsWith(".local")) return false;
  if (hostBlocked(host)) return false;
  if (officialGovOrMil(host) || officialCourtHost(host) || officialStateUs(host)) return true;
  return false;
}

export function correctionSourceUrl(value) {
  const raw = String(value || "").trim();
  if (raw.length < 12 || raw.length > 500) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "443") return null;
  if (!officialPrimarySourceHost(url.hostname)) return null;
  return url.toString();
}
