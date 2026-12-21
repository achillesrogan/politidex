import assert from "node:assert/strict";
import test from "node:test";
import { PATCH_HEADING, PATCH_NOTE, backerPatches, patchCopyIsNeutral } from "./backer-patches.mjs";

const claims = {
  c_pac: { status: "verified", source_url: "https://www.fec.gov/data/committee/C00000001/", retrieved_at: "2026-11-17T00:00:00Z" },
  c_lda: { status: "verified", source_url: "https://lda.gov/filings/public/filing/x/print/", retrieved_at: "2026-11-17T00:00:00Z" },
};

test("patch grid uses FEC amounts and lobbying matches, and omits empty records", () => {
  const patches = backerPatches({
    ties: {
      money: { rows: [{ claim: "c_pac", giver_id: "C00000001", giver_name: "EXAMPLE WORKERS PAC", total: 10000, count: 2, org_slug: "fec-c00000001" }] },
      lobbying: { rows: [{ claim: "c_lda", client_id: "9", client_name: "EXAMPLE CLIENT INC", client_slug: "lda-client-9-example", bill_label: "H.R. 1", document_url: "https://lda.gov/filings/public/filing/x/print/" }] },
    },
  }, claims);
  assert.equal(patches.length, 2);
  assert.equal(patches[0].category, "FEC PAC");
  assert.equal(patches[0].amount, 10000);
  assert.equal(patches[0].name, "Example Workers PAC");
  assert.equal(patches[1].category, "Lobbying");
  assert.equal(patches[1].orgSlug, "lda-client-9-example");
  assert.deepEqual(backerPatches({ ties: { money: { rows: [] }, lobbying: { rows: [] } } }, claims), []);
  assert.deepEqual(backerPatches({}, claims), []);
});

test("patch heading and note stay neutral", () => {
  assert.equal(PATCH_HEADING, "Top Reported Backers & Lobbying Ties");
  assert.equal(patchCopyIsNeutral(PATCH_HEADING), true);
  assert.equal(patchCopyIsNeutral(PATCH_NOTE), true);
  assert.equal(patchCopyIsNeutral("bought influence"), false);
  assert.doesNotMatch(PATCH_NOTE, /sponsor|owns|bought/i);
});
