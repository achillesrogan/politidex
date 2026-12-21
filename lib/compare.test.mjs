import assert from "node:assert/strict";
import test from "node:test";
import { COMPARE_FIELDS, compareRows, peopleIndexOpen, requestedSlugs } from "./compare.mjs";

test("comparison stays off unless the people index flag is exactly 1", () => {
  assert.equal(peopleIndexOpen({}), false);
  assert.equal(peopleIndexOpen({ POLITIDEX_PEOPLE_INDEX: "true" }), false);
  assert.equal(peopleIndexOpen({ POLITIDEX_PEOPLE_INDEX: "1" }), true);
});

test("officials stay in the requested order and fields have no score", () => {
  assert.deepEqual(requestedSlugs("b, a, b"), ["b", "a"]);
  const rows = compareRows(["b", "a"], [
    { slug: "a", name: "A", office: "Senator", party: "Democratic", state: "WI", region: "WI", receipts: "$10" },
    { slug: "b", name: "B", office: "Representative", party: "Republican", state: "AL", region: "AL 7", receipts: "$20" },
  ]);
  assert.deepEqual(rows.map((row) => row.slug), ["b", "a"]);
  assert.deepEqual(COMPARE_FIELDS, ["name", "office", "party", "state", "region", "receipts"]);
  assert.equal(JSON.stringify(rows).includes("score"), false);
});
