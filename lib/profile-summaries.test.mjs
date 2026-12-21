import assert from "node:assert/strict";
import test from "node:test";
import { backersSummary, billsSummary, headerSummary, profileSummaries, statementsSummary, summaryCopyIsNeutral } from "./profile-summaries.mjs";

const claims = {
  c_bill: { status: "verified", source_url: "https://www.congress.gov/bill/119th-congress/house-bill/1", retrieved_at: "2026-11-17T00:00:00Z" },
  c_money: { status: "verified", source_url: "https://www.fec.gov/", retrieved_at: "2026-11-17T00:00:00Z" },
  c_pac: { status: "verified", source_url: "https://www.fec.gov/data/committee/C00000001/", retrieved_at: "2026-11-17T00:00:00Z" },
  c_lda: { status: "verified", source_url: "https://lda.gov/", retrieved_at: "2026-11-17T00:00:00Z" },
  c_stmt: { status: "verified", source_url: "https://www.senate.gov/", retrieved_at: "2026-11-17T00:00:00Z" },
};

test("bill summaries use stored counts, types, and dates, and omit when empty", () => {
  const text = billsSummary({
    bills_119_count_in_window: 12,
    bills: [
      { claim: "c_bill", label: "H.R. 1", type: "HR", date: "2025-01-03", policy_area: "Health", status: "Introduced" },
      { claim: "c_bill", label: "H.Res. 2", type: "HRES", date: "2025-06-12", policy_area: "Health", status: "Became Public Law" },
    ],
  }, claims, { sponsoredBillCount: 98 });
  assert.match(text, /98 bills and resolutions/);
  assert.match(text, /12 of those items/);
  assert.match(text, /2025-01-03 to 2025-06-12/);
  assert.match(text, /Health \(2\)/);
  assert.match(text, /1 marked enacted/);
  assert.equal(summaryCopyIsNeutral(text), true);
  assert.equal(billsSummary({ bills: [] }, claims, null), null);
  assert.equal(billsSummary({}, claims, { sponsoredBillCount: 0 }), null);
});

test("backer summaries use receipts, givers, lobbying, and omit when empty", () => {
  const text = backersSummary({
    money: [
      { label: "Total receipts", value: 150000, claim: "c_money" },
      { label: "Contributions from other political committees (PACs)", value: 20000, claim: "c_money" },
    ],
    money_meta: { coverage_end: "2026-09-30" },
    ties: {
      money: { rows: [{ claim: "c_pac", giver_name: "EXAMPLE PAC", total: 5000, org_type_full: "Labor" }] },
      lobbying: { rows: [{ claim: "c_lda", client_name: "EXAMPLE CLIENT", filing_year: 2026 }] },
    },
  }, claims);
  assert.match(text, /\$150,000/);
  assert.match(text, /EXAMPLE PAC/);
  assert.match(text, /Labor \(1\)/);
  assert.match(text, /LDA filings matched/);
  assert.match(text, /2026-09-30/);
  assert.equal(summaryCopyIsNeutral(text), true);
  assert.equal(backersSummary({ money: [], pacs: [], ties: {} }, claims), null);
});

test("statement summaries omit when no posts or statements are on file", () => {
  assert.equal(statementsSummary({ committees: [{ name: "Judiciary" }], posts: [{ name: "Judiciary", role: "Member" }] }, claims), null);
  const text = statementsSummary({
    statements: [
      { claim: "c_stmt", platform: "Official Senate site", date: "2026-01-02", topic: "Health", text: "Floor remarks" },
      { claim: "c_stmt", platform: "Official Senate site", date: "2026-03-04", topic: "Health", text: "Hearing statement" },
    ],
  }, claims);
  assert.match(text, /2 public statements/);
  assert.match(text, /Official Senate site \(2\)/);
  assert.match(text, /2026-01-02 to 2026-03-04/);
  assert.match(text, /Health \(2\)/);
  const all = profileSummaries({}, claims, null);
  assert.deepEqual(all, { bills: null, backers: null, statements: null });
});

test("header summary uses listed office facts and stays one paragraph", () => {
  const text = headerSummary({
    name: "Ada Example",
    office: "Senator",
    region: "Wisconsin",
    party: "Independent",
    terms: "2 terms",
    receipts: "$10",
  });
  assert.match(text, /Ada Example is listed as Senator for Wisconsin/);
  assert.match(text, /Party: Independent/);
  assert.match(text, /Terms served: 2 terms/);
  assert.match(text, /Current-cycle receipts: \$10/);
  assert.equal(text.includes("\n"), false);
  assert.equal(summaryCopyIsNeutral(text), true);
  assert.equal(headerSummary({}), null);
});
