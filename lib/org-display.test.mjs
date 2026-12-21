import assert from "node:assert/strict";
import test from "node:test";
import { readableOrgName, relativeBar } from "./org-display.mjs";

test("ALL-CAPS filing names become readable display casing", () => {
  assert.equal(readableOrgName("NATIONAL ASSOCIATION OF REALTORS POLITICAL ACTION COMMITTEE"), "National Association Of Realtors Political Action Committee");
  assert.equal(readableOrgName("SPACE EXPLORATION TECHNOLOGIES CORP. PAC"), "Space Exploration Technologies Corp. PAC");
  assert.equal(readableOrgName("DCCC"), "DCCC");
  assert.equal(readableOrgName("Already Mixed Case PAC"), "Already Mixed Case PAC");
  assert.equal(readableOrgName(""), "");
});

test("relative bars stay within the labeled range", () => {
  assert.equal(relativeBar(50, 100), 50);
  assert.equal(relativeBar(1, 100), 2);
  assert.equal(relativeBar(0, 100), 0);
  assert.equal(relativeBar(10, 0), 0);
});
