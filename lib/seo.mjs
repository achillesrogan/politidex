// Teaser-only search metadata. Pages stay noindex until a later launch decision.
// Descriptions and JSON-LD use office, place, terms, receipts, and committee names.
// They do not use bills, givers, career path, notes, or bar lengths.

export const NOINDEX = {
  index: false,
  follow: false,
  nocache: true,
  googleBot: { index: false, follow: false },
};

export const AI_CRAWLERS = [
  "GPTBot",
  "ChatGPT-User",
  "OAI-SearchBot",
  "ClaudeBot",
  "anthropic-ai",
  "Claude-Web",
  "CCBot",
  "PerplexityBot",
  "Google-Extended",
  "Bytespider",
  "Amazonbot",
  "Applebot-Extended",
  "FacebookBot",
  "Diffbot",
  "ImagesiftBot",
  "cohere-ai",
  "Meta-ExternalAgent",
];

export const DEEP_SEO_MARKERS = [
  "panel-bills",
  "panel-givers",
  "panel-path",
  "panel-note",
  "Top political-committee",
  "sponsored bills",
  "career path",
  "class=\"segbar\"",
];

const GOV_HOSTS = [
  "congress.gov",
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

export function officialCardImage(url) {
  try {
    const parsed = new URL(String(url));
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    if (parsed.protocol !== "https:") return false;
    return GOV_HOSTS.some((allowed) => host === allowed || host.endsWith("." + allowed));
  } catch {
    return false;
  }
}

export const PRIVATE_ROBOT_PATHS = ["/api/", "/login", "/account"];
export const INDEXING_FLAG = "POLITIDEX_ALLOW_INDEXING";

export function indexingAllowed(env) {
  return (env || {})[INDEXING_FLAG] === "1";
}

export function openRobotsRules() {
  return [
    { userAgent: "*", allow: ["/", "/rss/headlines.xml"], disallow: PRIVATE_ROBOT_PATHS.slice() },
    ...AI_CRAWLERS.map((userAgent) => ({ userAgent, disallow: "/" })),
  ];
}

export function robotsRules(env) {
  if (!indexingAllowed(env)) return [{ userAgent: "*", disallow: "/" }];
  return openRobotsRules();
}

export function jsonLdScript(data) {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function reviewRobotsClosed(text) {
  const errors = [];
  const body = String(text || "");
  const star = starRobotSection(body);
  if (!/^Disallow: \/\s*$/m.test(star)) errors.push("robots: not block-all");
  if (star.includes("Allow:")) errors.push("robots: allows fetch while indexing is off");
  if (/^Sitemap:/im.test(body)) errors.push("robots: advertises a sitemap while indexing is off");
  return errors;
}

export function sitemapXml(env, slugs, siteUrl) {
  if (!indexingAllowed(env)) return null;
  const base = String(siteUrl || "").replace(/\/$/, "");
  const urls = sitemapPaths(slugs).map((path) => "  <url><loc>" + escapeXml(base + path) + "</loc></url>").join("\n");
  return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n" + urls + "\n</urlset>\n";
}

function escapeXml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function reviewRobots(text) {
  const errors = [];
  const body = String(text || "");
  const star = starRobotSection(body);
  if (!star.includes("Allow: /")) errors.push("robots: search engines cannot fetch");
  if (!star.includes("Allow: /rss/headlines.xml")) errors.push("robots: headlines feed is not allowed");
  if (star.includes("Disallow: /rss")) errors.push("robots: headlines feed is disallowed");
  if (/^Disallow: \/\s*$/m.test(star)) errors.push("robots: star agent is fully disallowed");
  for (const path of PRIVATE_ROBOT_PATHS) {
    if (!star.includes("Disallow: " + path)) errors.push("robots: " + path + " is not disallowed");
  }
  for (const name of ["GPTBot", "ClaudeBot", "CCBot", "PerplexityBot", "Google-Extended", "Bytespider", "Amazonbot", "Applebot-Extended"]) {
    if (!new RegExp("User-Agent: " + name + "\\s+Disallow: /(?:\\s|$)").test(body)) errors.push("robots: " + name + " is not blocked");
  }
  return errors;
}

function starRobotSection(body) {
  const marker = "User-Agent: *";
  const start = body.indexOf(marker);
  if (start < 0) return "";
  const rest = body.slice(start + marker.length);
  const next = rest.search(/\nUser-Agent:/);
  return next < 0 ? rest : rest.slice(0, next);
}

export function sitemapPaths(slugs) {
  const paths = ["/"];
  for (const slug of slugs || []) {
    if (!slug || slug === "_none") continue;
    paths.push("/p/" + slug);
  }
  return paths;
}

export function memberTitle(entry) {
  const name = entry && entry.name ? String(entry.name) : "Profile";
  const office = text(entry && entry.office);
  return office ? name + ", " + office : name;
}

export function memberDescription(entry) {
  const name = text(entry && entry.name);
  const office = text(entry && entry.office);
  const region = text(entry && entry.region);
  const party = text(entry && entry.party);
  const terms = text(entry && entry.terms);
  const receipts = text(entry && entry.receipts);
  const committees = Array.isArray(entry && entry.committees) ? entry.committees.map(text).filter(Boolean) : [];
  const bits = [];
  if (name && office) bits.push(name + " is " + office + ".");
  else if (name) bits.push(name + ".");
  if (region) bits.push(region + ".");
  if (party) bits.push("Party: " + party + ".");
  if (terms) bits.push("Terms served: " + terms + ".");
  if (receipts) bits.push("Current-cycle receipts: " + receipts + ".");
  if (committees.length) bits.push("Committees: " + committees.join(", ") + ".");
  return bits.join(" ").trim();
}

export function governmentBody(chamber) {
  if (chamber === "senate") return "United States Senate";
  if (chamber === "house") return "United States House of Representatives";
  if (chamber === "executive") return "Executive branch of the United States";
  return null;
}

export function memberJsonLd(entry, canonical) {
  const body = governmentBody(entry && entry.chamber);
  const image = entry && officialCardImage(entry.image) ? entry.image : undefined;
  const data = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: text(entry && entry.name) || undefined,
    url: canonical,
    jobTitle: text(entry && entry.office) || undefined,
    description: memberDescription(entry) || undefined,
    image,
  };
  if (body) data.worksFor = { "@type": "GovernmentOrganization", name: body };
  return data;
}

export function memberSeo(entry, siteUrl) {
  const base = String(siteUrl || "").replace(/\/$/, "");
  const canonical = base + "/p/" + (entry && entry.slug ? entry.slug : "");
  const title = memberTitle(entry);
  const description = memberDescription(entry);
  const image = entry && officialCardImage(entry.image) ? entry.image : base + "/og-image.png";
  const card = image.endsWith("/og-image.png") ? "summary_large_image" : "summary";
  return {
    title,
    description,
    robots: NOINDEX,
    alternates: { canonical: "/p/" + (entry && entry.slug ? entry.slug : "") },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "profile",
      images: [{ url: image, alt: text(entry && entry.name) || "Politidex" }],
    },
    twitter: { card, title, description, images: [image] },
    jsonLd: memberJsonLd({ ...entry, image: officialCardImage(entry && entry.image) ? entry.image : null }, canonical),
  };
}

export function seoHasDeepMarker(value) {
  const textValue = typeof value === "string" ? value : JSON.stringify(value);
  return DEEP_SEO_MARKERS.some((marker) => textValue.includes(marker));
}

export function jsonLdDeepLeak(html) {
  const blocks = [...String(html || "").matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  const hits = [];
  for (const block of blocks) {
    for (const marker of DEEP_SEO_MARKERS) if (block[1].includes(marker)) hits.push(marker);
  }
  return hits;
}

export function reviewSitemap(text) {
  const body = String(text || "");
  const errors = [];
  if (!body.includes("https://www.politidex.icu/")) errors.push("sitemap: missing /");
  if (body.includes("https://www.politidex.icu/people")) errors.push("sitemap: lists retired /people");
  if (body.includes("/api/") || body.includes("/deep") || body.includes("/account") || body.includes("/login")) {
    errors.push("sitemap: lists a non-teaser path");
  }
  return errors;
}

function text(value) {
  if (value == null) return "";
  return String(value).replace(/\s+/g, " ").trim();
}
