import assert from "node:assert/strict";
import test from "node:test";
import {
  reviewCareerPlaceholders,
  reviewDeadPlaceholders,
  reviewNumbering,
  reviewPortraits,
  reviewRoleAwarePages,
} from "./check-rendered.mjs";

test("executive pages fail when Congress-only labels render", () => {
  const people = new Map([["pat-secretary", { slug: "pat-secretary", kind: "executive", chamber: "executive" }]]);
  const bad = reviewRoleAwarePages([{ slug: "pat-secretary", html: "<p>Terms in Congress</p><p>Party not available</p>", file: "p/pat-secretary.html" }], people);
  assert.ok(bad.errors.length >= 2);
  const good = reviewRoleAwarePages([{ slug: "pat-secretary", html: "<p>Office record</p><p>Executive branch</p>", file: "p/pat-secretary.html" }], people);
  assert.deepEqual(good.errors, []);
});

test("numbering fails on No. — and on duplicate labels in one series", () => {
  const dashed = reviewNumbering([{ slug: "pat-secretary", html: "<span>No. —</span>", file: "p/pat-secretary.html", kind: "profile" }]);
  assert.ok(dashed.errors.some((error) => error.includes("No. —")));
  const dup = reviewNumbering([
    { slug: "one", html: "<span>No. 001</span>", file: "p/one.html", kind: "profile" },
    { slug: "two", html: "<span>No. 001</span>", file: "p/two.html", kind: "profile" },
  ]);
  assert.ok(dup.errors.some((error) => error.includes("duplicate number 001")));
  const ok = reviewNumbering([
    { slug: "one", html: "<span>No. 001</span><span>No. 002</span>", file: "p/one.html", kind: "profile" },
    { slug: "sec", html: "<span>No. E-01</span>", file: "p/sec.html", kind: "profile" },
  ]);
  assert.deepEqual(ok.errors, []);
});

test("dead placeholders fail when every profile of a role repeats them", () => {
  const people = new Map([
    ["ada", { slug: "ada", kind: "congress", chamber: "house" }],
    ["bea", { slug: "bea", kind: "congress", chamber: "house" }],
  ]);
  const allMissing = reviewDeadPlaceholders([
    { slug: "ada", html: "<p>No data on file</p>", file: "p/ada.html" },
    { slug: "bea", html: "<p>No data on file</p>", file: "p/bea.html" },
  ], people);
  assert.ok(allMissing.errors.some((error) => error.includes("No data on file")));
  const mixed = reviewDeadPlaceholders([
    { slug: "ada", html: "<p>No data on file</p>", file: "p/ada.html" },
    { slug: "bea", html: "<p>3 terms</p>", file: "p/bea.html" },
  ], people);
  assert.deepEqual(mixed.errors, []);
});

test("career terms no longer use the missing end-year placeholder", () => {
  const result = reviewCareerPlaceholders(["A000055", "A000148"]);
  assert.deepEqual(result.errors, []);
  assert.equal(result.hits, 0);
});

test("portrait hosts must be official .gov sources and one known missing portrait is allowed", () => {
  const badHost = reviewPortraits([{ slug: "ada", html: '<img src="https://example.com/photo.jpg" />', file: "p/ada.html", kind: "profile" }]);
  assert.ok(badHost.errors.some((error) => error.includes("portrait host")));
  const official = reviewPortraits([{ slug: "ada", html: '<img src="https://www.congress.gov/img/member/a000055_200.jpg" />', file: "p/ada.html", kind: "profile" }]);
  assert.deepEqual(official.errors, []);
  const knownGap = reviewPortraits([{ slug: "alan-armstrong", html: '<div class="plate-ph">AA</div><p>Official portrait not available.</p>', file: "p/alan-armstrong.html", kind: "profile" }]);
  assert.equal(knownGap.missing, 1);
  assert.deepEqual(knownGap.errors, []);
});
