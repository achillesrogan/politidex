import assert from "node:assert/strict";
import test from "node:test";
import { countOfficialsWithPriorRoles, priorRolesFromSources } from "./prior-roles.mjs";

const claims = {
  c_role: { status: "verified", source_url: "https://bioguide.congress.gov/search/bio/A000055", retrieved_at: "2026-11-17T00:00:00Z", excerpt: "Teacher", source_name: "Biographical Directory of the United States Congress" },
  c_draft: { status: "unverified", source_url: "https://bioguide.congress.gov/search/bio/A000055", retrieved_at: "2026-11-17T00:00:00Z", excerpt: "Teacher" },
};

test("prior roles render only from verified official sources", () => {
  const rows = priorRolesFromSources({
    profile: { prior_roles: [{ claim: "c_role", text: "Public school teacher", startYear: 1988, endYear: 1996 }] },
    claims,
  });
  assert.equal(rows.length, 1);
  assert.match(rows[0].text, /Public school teacher \(1988–1996\)/);
  assert.equal(rows[0].href.startsWith("https://bioguide.congress.gov/"), true);
  assert.deepEqual(priorRolesFromSources({ profile: { prior_roles: [{ claim: "c_draft", text: "Guessed job" }] }, claims }), []);
  assert.deepEqual(priorRolesFromSources({ profile: { prior_roles: [{ text: "Invented role", href: "https://example.com", retrieved_at: "2026-11-17" }] } }), []);
  assert.deepEqual(priorRolesFromSources({ profile: {} }), []);
});

test("the current repo snapshot has no verified pre-government roles", () => {
  assert.equal(countOfficialsWithPriorRoles({ congressMembers: { A000055: { terms: [] } }, people: [], profiles: {}, file: null }), 0);
});
