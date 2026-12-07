import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("catalog behavior does not hijack arrows, letters, or swipe, and does not assign location", () => {
  const source = readFileSync(new URL("../components/handheld/HandheldBehavior.tsx", import.meta.url), "utf8");
  assert.equal(source.includes("window.location"), false);
  assert.equal(source.includes("touchstart"), false);
  assert.equal(source.includes("toLowerCase() === \"a\""), false);
  assert.equal(source.includes("toLowerCase() === \"b\""), false);
  assert.match(source, /closest\("\.tablist"\)/);
});
