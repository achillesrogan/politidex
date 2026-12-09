import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { MISSING_FACT, NOT_APPLICABLE, UNVERIFIED_FACT, missingFactLabel } from "./fact-gap.mjs";

test("a missing fact is named and an inapplicable one stays inapplicable", () => {
  assert.equal(missingFactLabel(false), NOT_APPLICABLE);
  assert.equal(missingFactLabel(true), MISSING_FACT);
  assert.equal(missingFactLabel(undefined), MISSING_FACT);
  assert.equal(UNVERIFIED_FACT, "Not yet verified");
  const fact = readFileSync(new URL("../components/Fact.tsx", import.meta.url), "utf8");
  assert.match(fact, /className="na">\{UNVERIFIED_FACT\}/);
  assert.match(fact, /data-fact=""/);
});
