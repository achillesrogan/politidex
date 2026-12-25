import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("profile route renders Texas state legislators on /p/[slug]", () => {
  const page = readFileSync(new URL("../app/(field)/p/[slug]/page.tsx", import.meta.url), "utf8");
  const entry = readFileSync(new URL("../components/StateLegislatorEntry.tsx", import.meta.url), "utf8");
  assert.match(page, /stateLegislatorBySlug/);
  assert.match(page, /StateLegislatorEntry/);
  assert.match(page, /stateLegislatorSlugs/);
  assert.match(entry, /Official roll-call record/);
  assert.match(entry, /Fact claim=/);
  assert.doesNotMatch(entry, /\b(score|rank|grade|leaderboard|XP|battle|verdict)\b/);
});

test("Browse ZIP lookup keeps Texas state districts in the browser", () => {
  const lookup = readFileSync(new URL("../components/handheld/ZipLookup.tsx", import.meta.url), "utf8");
  assert.match(lookup, /State Legislature \(Texas Pilot\)/);
  assert.match(lookup, /wrm\.capitol\.texas\.gov/);
  assert.match(lookup, /\/api\/geo\/state-legislators/);
  assert.doesNotMatch(lookup, /[?&]zip=/);
});
