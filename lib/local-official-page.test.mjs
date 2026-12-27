import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("profile route renders local officials on /p/[slug]", () => {
  const page = readFileSync(new URL("../app/(field)/p/[slug]/page.tsx", import.meta.url), "utf8");
  const entry = readFileSync(new URL("../components/LocalOfficialEntry.tsx", import.meta.url), "utf8");
  assert.match(page, /localOfficialBySlug/);
  assert.match(page, /LocalOfficialEntry/);
  assert.match(page, /localOfficialSlugs/);
  assert.match(entry, /Fact claim=/);
  assert.match(entry, /profile_links/);
  assert.match(entry, /jurisdiction_name/);
  assert.doesNotMatch(entry, /\b(score|rank|grade|leaderboard|XP|battle|verdict)\b/);
});

test("Browse ZIP lookup keeps local officials in the browser", () => {
  const lookup = readFileSync(new URL("../components/handheld/ZipLookup.tsx", import.meta.url), "utf8");
  const geo = readFileSync(new URL("../lib/geo-lookup.mjs", import.meta.url), "utf8");
  const index = readFileSync(new URL("../components/handheld/IndexView.tsx", import.meta.url), "utf8");
  assert.match(index, /ZipLookup/);
  assert.match(lookup, /Local Officials|localSectionHeading/);
  assert.match(lookup, /matchLocalJurisdictions/);
  assert.match(lookup, /\/api\/geo\/local-officials/);
  assert.match(lookup, /zip-local-officials/);
  assert.doesNotMatch(lookup, /[?&]zip=/);
  assert.doesNotMatch(lookup, /harris|houston|48201|4835000/i);
  assert.doesNotMatch(geo, /harris|houston|48201|4835000/i);
});
