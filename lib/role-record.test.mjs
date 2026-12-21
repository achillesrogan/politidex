import assert from "node:assert/strict";
import test from "node:test";
import { describeFromOrgRecord, isNonvotingRole, orgDescription } from "./role-record.mjs";

test("delegate roles are marked non-voting", () => {
  assert.equal(isNonvotingRole("Delegate"), true);
  assert.equal(isNonvotingRole("Resident Commissioner"), true);
  assert.equal(isNonvotingRole("Representative"), false);
});

test("U.S. office labels used on real-data profiles are non-voting", () => {
  // ProfileFunnel prefers the Office fact, which ingest writes as "U.S. {role}".
  const officeRole = (office, recordRole, personRole) => office || recordRole || personRole || null;
  for (const office of ["U.S. Delegate", "U.S. Resident Commissioner", "US Delegate", "us resident commissioner", "U.S.  Delegate"]) {
    const role = officeRole(office, "Delegate", "Delegate");
    assert.equal(isNonvotingRole(role), true, office);
    const missedVotes = !isNonvotingRole(role) ? "Missed votes:" : null;
    assert.equal(missedVotes, null, office);
  }
  assert.equal(isNonvotingRole(officeRole("U.S. Representative", "Representative", "Representative")), false);
  assert.equal(isNonvotingRole("U.S. Senator"), false);
  assert.equal(isNonvotingRole("Delegate committee"), false);
  assert.equal(isNonvotingRole("Resident"), false);
  assert.equal(isNonvotingRole(""), false);
  assert.equal(isNonvotingRole(null), false);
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
