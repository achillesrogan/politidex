import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readDisplay, writeDisplay } from "./display.mjs";
import { feedHasDeepMarker, hasHeadlineItems, headlinesFeed } from "./headlines.mjs";

test("display preferences keep only text size and density", () => {
  assert.deepEqual(readDisplay(null), { text: "base", density: "regular" });
  assert.deepEqual(readDisplay('{"text":"large","density":"compact","saved":["ada"]}'), { text: "base", density: "regular" });
  assert.deepEqual(writeDisplay({ text: "large", density: "compact" }), { text: "large", density: "compact" });
  const source = readFileSync(new URL("../components/DisplayPrefs.tsx", import.meta.url), "utf8");
  const sql = readFileSync(new URL("../db/accounts.sql", import.meta.url), "utf8");
  assert.match(source, /localStorage/);
  assert.equal(/saved_members|seen_entries|DATABASE_URL|newsletter/.test(source), false);
  assert.equal(sql.includes("text_size"), false);
});

test("the headline feed is title and teaser link only", () => {
  const empty = headlinesFeed({ siteUrl: "https://www.politidex.icu", items: [] });
  assert.match(empty, /<rss version="2.0">/);
  assert.match(empty, /<channel>/);
  assert.equal(empty.includes("<item>"), false);
  assert.equal(feedHasDeepMarker(empty), false);
  const noisy = headlinesFeed({
    siteUrl: "https://www.politidex.icu",
    items: [{
      title: "A public note",
      link: "https://www.politidex.icu/p/ada-example",
      bills: "Top political-committee givers",
      note: "id=\"panel-bills\"",
    }],
  });
  assert.match(noisy, /<title>A public note<\/title>/);
  assert.match(noisy, /<link>https:\/\/www\.politidex\.icu\/p\/ada-example<\/link>/);
  assert.equal(feedHasDeepMarker(noisy), false);
  assert.equal(noisy.includes("panel-bills"), false);
  const invented = headlinesFeed({
    siteUrl: "https://www.politidex.icu",
    items: [{ title: "Not a teaser", link: "https://news.example/story" }],
  });
  assert.equal(invented.includes("<item>"), false);
  const route = readFileSync(new URL("../app/rss/headlines.xml/route.ts", import.meta.url), "utf8");
  assert.match(route, /HEADLINE_ITEMS/);
  assert.equal(hasHeadlineItems(), false);
  const footer = readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
  assert.match(footer, /hasHeadlineItems\(\)/);
  const privacy = readFileSync(new URL("../app/(site)/privacy/page.tsx", import.meta.url), "utf8");
  assert.match(privacy, /px_display/);
  assert.ok(privacy.includes("This browser stores the slugs of entries opened on this device in localStorage under the name politidex.seen; the list stays on the device and is not sent to the server, and you can clear it by removing this site’s stored data in the browser."));
  assert.match(privacy, /localStorage/);
  assert.match(privacy, /not a cookie/);
  assert.match(privacy, /not sent to the server/);
  assert.match(route, /noindex, nofollow/);
});
