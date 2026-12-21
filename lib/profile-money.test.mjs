import assert from "node:assert/strict";
import test from "node:test";
import { filterMoneyRows, profileMoneyBuckets } from "./profile-money.mjs";

const claims = {
  c1: { status: "verified", source_url: "https://www.fec.gov/", retrieved_at: "2026-11-17T00:00:00Z" },
  c2: { status: "verified", source_url: "https://www.fec.gov/", retrieved_at: "2026-11-17T00:00:00Z" },
};

test("profile money buckets group sources and recipient committees", () => {
  const buckets = profileMoneyBuckets({
    ties: {
      money: {
        rows: [
          { claim: "c1", giver_id: "C1", giver_name: "ALPHA PAC", total: 5000, recipient_id: "C9", recipient_name: "FRIENDS OF EXAMPLE", recipient_role: "principal" },
          { claim: "c2", giver_id: "C2", giver_name: "BETA PAC", total: 2000, recipient_id: "C9", recipient_name: "FRIENDS OF EXAMPLE", recipient_role: "principal" },
        ],
      },
    },
  }, claims);
  assert.equal(buckets.sources.length, 2);
  assert.equal(buckets.committees.length, 1);
  assert.equal(buckets.committees[0].amount, 7000);
  const top = filterMoneyRows(buckets.sources, { limit: 1 });
  assert.equal(top.rows.length, 1);
  assert.equal(top.hidden, 1);
});
