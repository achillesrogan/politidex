import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("profile route renders Houston and Harris County officials on /p/[slug]", () => {
  const page = readFileSync(new URL("../app/(field)/p/[slug]/page.tsx", import.meta.url), "utf8");
  const entry = readFileSync(new URL("../components/LocalOfficialEntry.tsx", import.meta.url), "utf8");
  assert.match(page, /localOfficialBySlug/);
  assert.match(page, /LocalOfficialEntry/);
  assert.match(page, /localOfficialSlugs/);
  assert.match(entry, /Fact claim=/);
  assert.match(entry, /harrisvotes\.com/);
  assert.match(entry, /houstontx\.gov\/citysec/);
  assert.doesNotMatch(entry, /\b(score|rank|grade|leaderboard|XP|battle|verdict)\b/);
});

test("Browse ZIP lookup keeps Houston and Harris County officials in the browser", () => {
  const lookup = readFileSync(new URL("../components/handheld/ZipLookup.tsx", import.meta.url), "utf8");
  const index = readFileSync(new URL("../components/handheld/IndexView.tsx", import.meta.url), "utf8");
  assert.match(index, /ZipLookup/);
  assert.match(lookup, /Local Officials & Elections \(Houston \/ Harris County Pilot\)/);
  assert.match(lookup, /harrisvotes\.com/);
  assert.match(lookup, /houstontx\.gov\/citysec/);
  assert.match(lookup, /\/api\/geo\/local-officials/);
  assert.doesNotMatch(lookup, /[?&]zip=/);
});
