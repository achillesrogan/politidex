import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { RECORD_SECTIONS, recordCoverage, recordCoverageEnabled } from "./record-coverage.mjs";

const claim = {
  c_vote: { status: "verified", source_url: "https://clerk.house.gov/Votes/20251", retrieved_at: "2026-01-02T00:00:00Z", excerpt: "Yea" },
  c_money: { status: "verified", source_url: "https://www.fec.gov/data/candidate/H0XX/", retrieved_at: "2026-01-02T00:00:00Z", excerpt: "100" },
  c_bill: { status: "verified", source_url: "https://www.congress.gov/bill/119th-congress/house-bill/1", retrieved_at: "2026-01-02T00:00:00Z", excerpt: "H.R. 1" },
  c_draft: { status: "unverified", source_url: "https://www.congress.gov/bill/119th-congress/house-bill/2", retrieved_at: "2026-01-02T00:00:00Z", excerpt: "draft" },
};

test("the coverage flag is on only when it is exactly 1", () => {
  assert.equal(recordCoverageEnabled({}), false);
  assert.equal(recordCoverageEnabled({ POLITIDEX_RECORD_COVERAGE: "" }), false);
  assert.equal(recordCoverageEnabled({ POLITIDEX_RECORD_COVERAGE: "true" }), false);
  assert.equal(recordCoverageEnabled({ POLITIDEX_RECORD_COVERAGE: "0" }), false);
  assert.equal(recordCoverageEnabled({ POLITIDEX_RECORD_COVERAGE: "1" }), true);
});

test("a section is on file only when this official has a verified claim for it", () => {
  const sections = recordCoverage({
    recent_votes: [{ claim: "c_vote" }],
    money: [{ claim: "c_money" }],
    bills: [{ claim: "c_draft" }],
    statements: [],
  }, claim);
  assert.deepEqual(sections.map((section) => section.id), RECORD_SECTIONS.map((section) => section.id));
  assert.equal(sections.find((section) => section.id === "votes").status, "On file");
  assert.equal(sections.find((section) => section.id === "finance").status, "On file");
  assert.equal(sections.find((section) => section.id === "bills").status, "Not on file");
  assert.equal(sections.some((section) => section.id === "statements"), false);
  const pacOnly = recordCoverage({ pacs: [{ claim: "c_money" }] }, claim);
  assert.equal(pacOnly.find((section) => section.id === "finance").status, "On file");
  assert.equal(recordCoverage(null, claim), null);
  assert.equal(recordCoverage({ statements: [{ claim: "c_bill" }] }, claim), null);
  assert.equal(recordCoverage({ recent_votes: [{ claim: "c_vote" }] }, null), null);
  const unverified = recordCoverage({ bills: [{ claim: "c_draft" }] }, {});
  assert.equal(unverified.find((section) => section.id === "bills").status, "Not on file");
});

test("the meter does not score, rank, or compare people", () => {
  const one = recordCoverage({ recent_votes: [{ claim: "c_vote" }] }, claim);
  const two = recordCoverage({ bills: [{ claim: "c_bill" }] }, claim);
  assert.deepEqual(one, recordCoverage({ recent_votes: [{ claim: "c_vote" }] }, claim));
  for (const section of [...one, ...two]) {
    assert.equal("score" in section, false);
    assert.equal("rank" in section, false);
    assert.equal("grade" in section, false);
    assert.equal(/^\d/.test(section.status), false);
  }
  const view = readFileSync(new URL("../components/handheld/RecordCoverage.tsx", import.meta.url), "utf8");
  assert.match(view, /not a score, a rank, or a grade/);
  assert.equal(/vibrate|Audio\(|dpad|data-act/i.test(view), false);
  assert.match(view, /Not on file means no such source is in the stored record/);
  assert.equal(view.includes("Not yet on file"), false);
  assert.equal(view.includes("Statements"), false);
  assert.match(view, /coverage-row/);
  const page = readFileSync(new URL("../app/(field)/p/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(page, /recordCoverageEnabled/);
  assert.match(page, /claimsSnapshotPresent\(\) \? claims\(\) : null/);
  const example = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
  assert.match(example, /^POLITIDEX_RECORD_COVERAGE=$/m);
});
