import assert from "node:assert/strict";
import test from "node:test";
import { factAnchor, factHref } from "./fact-anchor.mjs";

test("a fact link is a stable hash and carries no tracking parameters", () => {
  assert.equal(factAnchor("vote-119-1"), "fact-vote-119-1");
  assert.equal(factHref("/p/ada-example?utm_source=x&fbclid=1", "vote-119-1"), "/p/ada-example#fact-vote-119-1");
  assert.equal(factHref("/p/ada-example#old", "vote-119-1").includes("utm_"), false);
  assert.equal(factHref("/p/ada-example", "vote-119-1").includes("fbclid"), false);
  assert.equal(factHref("/p/ada-example", "vote-119-1").includes("gclid"), false);
});
