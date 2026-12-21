import assert from "node:assert/strict";
import test from "node:test";
import { careerFor } from "./career-record.mjs";

test("a current term with no end year is written as an open-ended present term", () => {
  const career = careerFor("A000055");
  assert.ok(career);
  const current = career.terms[career.terms.length - 1];
  assert.match(current.text, /2025–present/);
  assert.equal(current.text.includes("end year not on this record"), false);
  for (const role of career.priorRoles || []) {
    assert.match(role.href, /^https:\/\/.+\.gov\//);
    assert.ok(role.retrieved_at);
    assert.ok(role.text);
  }
});
