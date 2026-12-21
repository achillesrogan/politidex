import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { AI_CRAWLERS, NOINDEX, PRIVATE_ROBOT_PATHS, indexingAllowed, jsonLdDeepLeak, jsonLdScript, memberDescription, memberJsonLd, memberSeo, officialCardImage, reviewRobots, reviewRobotsClosed, reviewSitemap, robotsRules, seoHasDeepMarker, sitemapPaths, sitemapXml } from "./seo.mjs";

const entry = {
  slug: "ada-example",
  name: "Ada Example",
  office: "Senator",
  chamber: "senate",
  region: "Wisconsin",
  party: "Independent",
  terms: "2 terms",
  receipts: "$10",
  committees: ["Agriculture"],
  image: "https://www.congress.gov/img/member/a.jpg",
};

test("member search text uses teaser fields and stays noindex", () => {
  const seo = memberSeo(entry, "https://www.politidex.icu");
  assert.equal(seo.robots.index, false);
  assert.deepEqual(seo.robots, NOINDEX);
  assert.equal(seo.alternates.canonical, "/p/ada-example");
  assert.match(seo.title, /Ada Example/);
  assert.match(seo.title, /Senator/);
  assert.match(seo.description, /Wisconsin/);
  assert.match(seo.description, /Terms served/);
  assert.match(seo.description, /Current-cycle receipts/);
  assert.match(seo.description, /Agriculture/);
  assert.equal(seoHasDeepMarker(seo), false);
  assert.equal(seoHasDeepMarker(memberDescription(entry)), false);
  assert.equal(seoHasDeepMarker(memberJsonLd(entry, "https://www.politidex.icu/p/ada-example")), false);
  assert.equal(seo.openGraph.images[0].url, "https://www.congress.gov/img/member/a.jpg");
  assert.equal(seo.twitter.card, "summary");
  assert.equal(seo.jsonLd["@type"], "Person");
  assert.equal(seo.jsonLd.worksFor["@type"], "GovernmentOrganization");
  assert.equal(seo.jsonLd.worksFor.name, "United States Senate");
});

test("cards reject non-government photos and fall back to the site image", () => {
  assert.equal(officialCardImage("https://upload.wikimedia.org/wikipedia/commons/a.jpg"), false);
  assert.equal(officialCardImage("https://news.example/photo.jpg"), false);
  assert.equal(officialCardImage("http://www.congress.gov/img/a.jpg"), false);
  assert.equal(officialCardImage("https://www.whitehouse.gov/wp-content/uploads/portrait.png"), true);
  const seo = memberSeo({ ...entry, image: "https://upload.wikimedia.org/wikipedia/commons/a.jpg" }, "https://www.politidex.icu");
  assert.equal(seo.openGraph.images[0].url, "https://www.politidex.icu/og-image.png");
  assert.equal(seo.jsonLd.image, undefined);
  assert.equal(seo.twitter.card, "summary_large_image");
});

test("json-ld escapes a script closer", () => {
  const hostile = "</script><script>alert(1)</script>\u2028\u2029";
  const serialized = jsonLdScript({ name: hostile });
  assert.equal(serialized.includes("<"), false);
  assert.equal(serialized.includes("\u2028"), false);
  assert.equal(serialized.includes("\u2029"), false);
  assert.equal(JSON.parse(serialized).name, hostile);
  const page = readFileSync(new URL("../app/(field)/p/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(page, /jsonLdScript\(seo\.jsonLd\)/);
  assert.equal(page.includes("JSON.stringify(seo.jsonLd)"), false);
});

test("indexing stays off until the flag is exactly 1", () => {
  assert.equal(indexingAllowed({}), false);
  assert.equal(indexingAllowed({ POLITIDEX_ALLOW_INDEXING: "true" }), false);
  assert.equal(indexingAllowed({ POLITIDEX_ALLOW_INDEXING: "1" }), true);
  assert.deepEqual(robotsRules({}), [{ userAgent: "*", disallow: "/" }]);
  assert.deepEqual(reviewRobotsClosed("User-Agent: *\nDisallow: /\n"), []);
  assert.ok(reviewRobotsClosed("User-Agent: *\nAllow: /\nDisallow: /api/\n").length > 0);
  assert.equal(sitemapXml({}, ["ada-example"], "https://www.politidex.icu"), null);
  const open = sitemapXml({ POLITIDEX_ALLOW_INDEXING: "1" }, ["ada-example"], "https://www.politidex.icu");
  assert.match(open, /https:\/\/www\.politidex\.icu\/p\/ada-example/);
  assert.equal(open.includes("/api/"), false);
});

test("robots let search engines fetch, hide private paths, and block known AI crawlers", () => {
  const rules = robotsRules({ POLITIDEX_ALLOW_INDEXING: "1" });
  assert.equal(rules[0].userAgent, "*");
  assert.deepEqual(rules[0].allow, ["/", "/rss/headlines.xml"]);
  assert.deepEqual(rules[0].disallow, PRIVATE_ROBOT_PATHS);
  const blocked = new Set(rules.slice(1).map((rule) => rule.userAgent));
  for (const name of ["GPTBot", "ClaudeBot", "CCBot", "PerplexityBot", "Google-Extended", "Bytespider", "Amazonbot", "Applebot-Extended"]) {
    assert.equal(blocked.has(name), true, name);
  }
  assert.equal(rules.slice(1).every((rule) => rule.disallow === "/"), true);
  assert.equal(AI_CRAWLERS.includes("GPTBot"), true);
  const sample = [
    "User-Agent: *",
    "Allow: /",
    "Allow: /rss/headlines.xml",
    "Disallow: /api/",
    "Disallow: /login",
    "Disallow: /account",
    "",
    "User-Agent: GPTBot",
    "Disallow: /",
    "",
    "User-Agent: ClaudeBot",
    "Disallow: /",
    "",
    "User-Agent: CCBot",
    "Disallow: /",
    "",
    "User-Agent: PerplexityBot",
    "Disallow: /",
    "",
    "User-Agent: Google-Extended",
    "Disallow: /",
    "",
    "User-Agent: Bytespider",
    "Disallow: /",
    "",
    "User-Agent: Amazonbot",
    "Disallow: /",
    "",
    "User-Agent: Applebot-Extended",
    "Disallow: /",
    "",
  ].join("\n");
  assert.deepEqual(reviewRobots(sample), []);
  assert.ok(reviewRobots(sample.replace("Disallow: /login\n", "")).some((error) => error.includes("/login")));
  assert.ok(reviewRobots("User-Agent: *\nAllow: /\nDisallow: /\n").length > 0);
});

test("built robots and sitemap stay noindex-safe", () => {
  const robots = "User-Agent: *\nAllow: /\nAllow: /rss/headlines.xml\nDisallow: /api/\nDisallow: /login\nDisallow: /account\n\nUser-Agent: GPTBot\nDisallow: /\n\nUser-Agent: ClaudeBot\nDisallow: /\n\nUser-Agent: CCBot\nDisallow: /\n\nUser-Agent: PerplexityBot\nDisallow: /\n\nUser-Agent: Google-Extended\nDisallow: /\n\nUser-Agent: Bytespider\nDisallow: /\n\nUser-Agent: Amazonbot\nDisallow: /\n\nUser-Agent: Applebot-Extended\nDisallow: /\n";
  assert.deepEqual(reviewRobots(robots), []);
  assert.ok(reviewRobots("User-Agent: *\nDisallow: /\n").length > 0);
  const page = '<html><head><meta name="robots" content="noindex, nofollow"></head><script type="application/ld+json">{"@type":"Person","name":"Ada Example"}</script></html>';
  assert.deepEqual(jsonLdDeepLeak(page), []);
  assert.ok(jsonLdDeepLeak(page.replace("Ada Example", "Top political-committee givers")).length > 0);
  assert.deepEqual(reviewSitemap("<urlset><loc>https://www.politidex.icu/</loc></urlset>"), []);
  assert.ok(reviewSitemap("<loc>https://www.politidex.icu/api/entry/ada/deep</loc><loc>https://www.politidex.icu/</loc>").length > 0);
  assert.ok(reviewSitemap("<urlset><loc>https://www.politidex.icu/people</loc></urlset>").some((error) => error.includes("/people")));
});

test("the sitemap lists teaser pages only", () => {
  const paths = sitemapPaths(["ada-example", "_none", ""]);
  assert.deepEqual(paths, ["/", "/p/ada-example"]);
  assert.equal(paths.some((path) => path.startsWith("/api") || path.includes("deep") || path === "/account"), false);
});
