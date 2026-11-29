import assert from "node:assert/strict";
import test from "node:test";
import { assignNumbers, committeeColor, compareMembers, segmentsFilled, statMaxima } from "./handheld.mjs";

test("catalog numbers follow state, then chamber, then last name", () => {
  const members = [
    { slug: "b", name: "Ada Zee", kind: "congress", chamber: "house", stateName: "Wisconsin" },
    { slug: "a", name: "Bea Zee", kind: "congress", chamber: "senate", stateName: "Wisconsin" },
    { slug: "c", name: "Cy Adams", kind: "congress", chamber: "senate", stateName: "Alabama" },
  ];
  const numbers = assignNumbers(members);
  assert.equal(numbers.get("c").numberLabel, "001");
  assert.equal(numbers.get("a").numberLabel, "002");
  assert.equal(numbers.get("b").numberLabel, "003");
  assert.ok(compareMembers(members[2], members[1]) < 0);
});

test("committee colors follow the committee, not the party label", () => {
  const left = committeeColor("Appropriations");
  const right = committeeColor("Appropriations");
  assert.deepEqual(left, right);
  assert.notDeepEqual(committeeColor("Appropriations"), committeeColor("Judiciary"));
  const swapped = ["Democratic", "Republican"].map(() => committeeColor("Appropriations"));
  assert.deepEqual(swapped[0], swapped[1]);
});

test("maxima ignore missing figures and bars stay relative", () => {
  const max = statMaxima([
    { terms: 2, bills: null, committees: 1, receipts: 10, pac: null, cosponsored: null },
    { terms: 5, bills: 9, committees: null, receipts: null, pac: 4, cosponsored: null },
  ]);
  assert.equal(max.terms, 5);
  assert.equal(max.bills, 9);
  assert.equal(max.committees, 1);
  assert.equal(max.receipts, 10);
  assert.equal(max.pac, 4);
  assert.equal(max.cosponsored, 0);
  assert.equal(segmentsFilled(null, max.terms), 0);
  assert.equal(segmentsFilled(5, max.terms), 12);
  assert.equal(segmentsFilled(1, 12), 1);
});
