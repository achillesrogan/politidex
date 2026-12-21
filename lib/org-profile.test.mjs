import assert from "node:assert/strict";
import test from "node:test";
import {
  classificationBadges,
  fecCommitteeFields,
  filingSummary,
  lobbyingDetails,
  orgProfileModel,
  profileTabs,
  sharedRecipientOrgs,
  summaryIsGrounded,
} from "./org-profile.mjs";
import { orgDescription } from "./role-record.mjs";

const superPac = {
  slug: "fec-c00960435",
  kind: "fec-committee",
  committee_id: "C00960435",
  name: "NO GOING BACK PAC INC.",
  url: "https://www.fec.gov/data/committee/C00960435/",
  committee_type: "O",
  committee_type_full: "Independent expenditure-only (Super PACs)",
  designation: "U",
  designation_full: "Unauthorized",
  connected_org: null,
  members: [
    { slug: "kathy-castor", name: "Kathy Castor", bioguide: "C001066", relationship: "independent expenditure — Oppose", total: 12440489, claim: "ie_1" },
    { slug: "bryan-steil", name: "Bryan Steil", bioguide: "S001213", relationship: "independent expenditure — Support", total: 693847, claim: "ie_2" },
  ],
};

test("Super PAC profile badges and summary stay filing-grounded", () => {
  const described = orgDescription({ orgSlug: superPac.slug, committeeId: superPac.committee_id, org: superPac });
  const summary = filingSummary(superPac, described);
  assert.match(summary, /Independent expenditure-only \(Super PACs\)|independent expenditure-only committee \(Super PAC\)|FEC/);
  assert.equal(summaryIsGrounded(summary, described), true);
  assert.doesNotMatch(summary, /mission|ideolog|score|rank|verdict|goal/i);
  const badges = classificationBadges(superPac, described);
  assert.ok(badges.some((badge) => /Super PAC/.test(badge)));
});

test("FEC committee master location is used when present and party is omitted when blank", () => {
  const fields = fecCommitteeFields("C00960435");
  assert.ok(fields);
  assert.equal(fields.state, "MA");
  assert.equal(fields.city, "BEVERLY");
  assert.equal(fields.party, undefined);
  const model = orgProfileModel({
    org: superPac,
    members: superPac.members,
    described: orgDescription({ orgSlug: superPac.slug, committeeId: superPac.committee_id, org: superPac }),
    totals: { fecTotal: 13134336, fecRows: 2, ldaRows: null, issues: [] },
    people: [
      { slug: "kathy-castor", bioguide: "C001066", party: "Democratic", chamber: "house" },
      { slug: "bryan-steil", bioguide: "S001213", party: "Republican", chamber: "house" },
    ],
    fecFields: fields,
    relatedOrgs: [],
  });
  assert.equal(model.grounded, true);
  assert.ok(model.stats.some((stat) => stat.label === "FEC committee ID" && stat.value === "C00960435"));
  assert.ok(model.stats.some((stat) => /Location on FEC committee master/.test(stat.label) && /BEVERLY, MA/.test(String(stat.value))));
  assert.equal(model.stats.some((stat) => /Party affiliation/.test(stat.label)), false);
  assert.deepEqual(model.tabs.map((tab) => tab[0]), ["overview", "recipients", "connections", "sources"]);
  assert.equal(model.breakdown.parties.length, 2);
  assert.equal(model.breakdown.chambers[0].label, "House");
  assert.ok(model.links.some((link) => link.href.includes("fec.gov/data/committee/C00960435")));
});

test("LDA client profile exposes lobbying tab and stored sector text", () => {
  const org = {
    slug: "lda-client-44400-bluecross",
    kind: "lda-client",
    lda_id: "44400",
    name: "BLUECROSS BLUESHIELD OF TENNESSEE, INC.",
    members: [{ slug: "ada-example", name: "Ada Example", relationship: "lobbying disclosure on H.R. 1 (sponsor)", claim: "lb_1" }],
  };
  const described = {
    description: "Registered LDA lobbying client. LDA general description: Health benefit plan company. Registrant named on the LDA client record: BRIDGE PUBLIC AFFAIRS, LLC. Client state on the LDA record: Tennessee.",
    issue_area: "Health benefit plan company",
    href: "https://lda.gov/",
    entity_type: "registered LDA lobbying client",
  };
  const lobbying = lobbyingDetails(org, org.members, described);
  assert.equal(lobbying.present, true);
  assert.equal(lobbying.issue_area, "Health benefit plan company");
  assert.equal(lobbying.registrant, "BRIDGE PUBLIC AFFAIRS, LLC");
  assert.equal(lobbying.state, "Tennessee");
  assert.deepEqual(lobbying.bills, ["H.R. 1"]);
  const tabs = profileTabs(true).map((tab) => tab[1]);
  assert.ok(tabs.includes("Lobbying & Issues"));
  const model = orgProfileModel({ org, members: org.members, described, totals: { fecTotal: null, fecRows: 0, ldaRows: 1, issues: [] }, people: [], relatedOrgs: [] });
  assert.ok(model.badges.includes("Registered LDA Lobbying Client"));
  assert.equal(model.summary, described.description);
  assert.ok(model.links.some((link) => /lda\.gov/.test(link.href)));
});

test("shared recipient connections stay limited to stored member ties", () => {
  const related = sharedRecipientOrgs(superPac, [
    { slug: "fec-c00960435", name: superPac.name, members: superPac.members },
    { slug: "fec-c00000001", name: "OTHER PAC", members: [{ slug: "kathy-castor", name: "Kathy Castor" }] },
    { slug: "fec-c00000002", name: "UNRELATED PAC", members: [{ slug: "someone-else", name: "Someone Else" }] },
  ]);
  assert.equal(related.length, 1);
  assert.equal(related[0].slug, "fec-c00000001");
  assert.equal(related[0].shared_count, 1);
});

test("empty filing fields are omitted from the summary fallback", () => {
  const summary = filingSummary({ kind: "lda-registrant", lda_id: "9" }, null);
  assert.equal(summary, "Registered LDA lobbying registrant.");
  assert.equal(summaryIsGrounded("This PAC aims to elect champions.", null), false);
});
