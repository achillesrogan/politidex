import assert from "node:assert/strict";
import test from "node:test";
import { describeFromOrgRecord, isNonvotingRole, orgDescription } from "./role-record.mjs";

test("delegate roles are marked non-voting", () => {
  assert.equal(isNonvotingRole("Delegate"), true);
  assert.equal(isNonvotingRole("Resident Commissioner"), true);
  assert.equal(isNonvotingRole("Representative"), false);
});

test("org descriptions stay filing-grounded and omit empty records", () => {
  const fec = describeFromOrgRecord({
    kind: "fec-committee",
    committee_id: "C00000001",
    committee_type_full: "PAC - qualified",
    connected_org: "EXAMPLE CORP",
    org_type_full: "Corporation",
    url: "https://www.fec.gov/data/committee/C00000001/",
  });
  assert.match(fec.description, /Connected organization as listed with FEC: EXAMPLE CORP/);
  assert.equal(describeFromOrgRecord({ kind: "other" }), null);
  const lda = orgDescription({ orgSlug: "lda-client-9-example", ldaId: "9" });
  if (lda) assert.match(lda.description, /LDA/);
});
