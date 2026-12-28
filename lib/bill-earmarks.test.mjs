import assert from "node:assert/strict";
import test from "node:test";
import {
  earmarkBadgeLabel,
  earmarkCopyIsClean,
  earmarkForVote,
  earmarkNote,
  earmarkSources,
  loadBillEarmarks,
} from "./bill-earmarks.mjs";

const EARMARKS = {
  "119-hr-5371": {
    label: "H.R. 5371",
    badge: "Earmarks Disclosed",
    disclosure_type: "CPF/CDS",
    fiscal_year: "FY2026",
    public_law: "P.L. 119-37",
    min_date: "2025-11-01",
    note: "Official Congressional disclosures list member-requested Community Project Funding (House) and Congressionally Directed Spending (Senate) projects, commonly called earmarks, in the Agriculture and Military Construction-VA divisions of this enacted law.",
    sources: [
      { label: "Senate Appropriations (Ag CDS/CPF)", url: "https://www.appropriations.senate.gov/wp-content/uploads/media/doc/fy26_ag_cds_public_law.pdf" },
    ],
    project_count: 872,
    disclosed_amount_usd: null,
  },
  "119-hr-1520": {
    label: "H.R. 1520",
    badge: "Earmarks Disclosed",
    min_date: "2026-12-01",
    note: "Official Congressional disclosures list member-requested Community Project Funding projects, commonly called earmarks.",
    sources: [
      { label: "Senate Appropriations (FY27 MilCon-VA CDS/CPF)", url: "https://www.appropriations.senate.gov/wp-content/uploads/2026/12/MCVACDSFY27.pdf" },
    ],
  },
};

test("loadBillEarmarks returns an empty object when the snapshot file is absent", () => {
  assert.deepEqual(loadBillEarmarks("/tmp/politidex-missing-bill-earmarks.json"), {});
});

test("H.R. 5371 September plain CR votes stay unbadged while the November earmarked vote matches", () => {
  const september = earmarkForVote({
    date: "2025-09-19",
    roll: 281,
    legis: "H R 5371",
    question: "On Passage",
    chamber: "house",
  }, EARMARKS);
  const november = earmarkForVote({
    date: "2025-11-12",
    roll: 285,
    legis: "H.R. 5371",
    question: "On Motion to Concur in the Senate Amendment",
    chamber: "house",
  }, EARMARKS);
  assert.equal(september, null);
  assert.equal(november && november.label, "H.R. 5371");
  assert.equal(november && november.badge, "Earmarks Disclosed");
});

test("snapshot House and Senate date formats still honor min_date scoping", () => {
  assert.equal(earmarkForVote({
    date: "19-Sep-2025",
    roll: 281,
    legis: "H R 5371",
    question: "On Passage",
    chamber: "house",
  }, EARMARKS), null);
  assert.equal(earmarkForVote({
    date: "September 19, 2025",
    roll: 535,
    legis: "H.R. 5371",
    question: "On Passage of the Bill",
    chamber: "senate",
  }, EARMARKS), null);
  const november = earmarkForVote({
    date: "12-Nov-2025",
    roll: 285,
    legis: "H.R. 5371",
    question: "On Motion to Concur in the Senate Amendment",
    chamber: "house",
  }, EARMARKS);
  assert.equal(november && november.label, "H.R. 5371");
  const december = earmarkForVote({
    date: "December 11, 2026",
    roll: 305,
    legis: "H.R. 1520",
    question: "On the Amendment",
    chamber: "senate",
  }, EARMARKS);
  assert.equal(december && december.label, "H.R. 1520");
  const decemberTimed = earmarkForVote({
    date: "December 11, 2026,  07:59 PM",
    roll: 305,
    legis: "H.R. 1520",
    question: "On the Amendment",
    chamber: "senate",
  }, EARMARKS);
  assert.equal(decemberTimed && decemberTimed.label, "H.R. 1520");
  assert.equal(earmarkForVote({
    date: "September 19, 2025,  11:15 AM",
    roll: 535,
    legis: "H.R. 5371",
    question: "On Passage of the Bill",
    chamber: "senate",
  }, EARMARKS), null);
});

test("H.R. 1520 badges only December 2026 FY27 vehicle votes", () => {
  assert.equal(earmarkForVote({ date: "2025-06-23", legis: "H.R. 1520", question: "On Passage" }, EARMARKS), null);
  assert.equal(earmarkForVote({ date: "2026-11-19", legis: "H R 1520", question: "On Passage" }, EARMARKS), null);
  const december = earmarkForVote({ date: "2026-12-11", legis: "H.R. 1520", question: "On Motion to Concur" }, EARMARKS);
  assert.equal(december && december.label, "H.R. 1520");
});

test("procedural H.Res. rule votes and nominations never receive the badge", () => {
  for (const legis of ["H RES 722", "H.Res. 873", "H RES 992", "H.Res. 1014", "H RES 1032", "H.Res. 1423"]) {
    assert.equal(earmarkForVote({
      date: "2025-11-12",
      legis,
      question: "On Agreeing to the Resolution Providing for consideration of H.R. 5371",
    }, EARMARKS), null, legis);
  }
  assert.equal(earmarkForVote({ date: "2025-11-12", legis: "PN 1425", question: "On the Nomination" }, EARMARKS), null);
});

test("missing dates do not badge a min_date-scoped record", () => {
  assert.equal(earmarkForVote({ legis: "H.R. 5371", question: "On Passage" }, EARMARKS), null);
});

test("neutral copy checks reject editorial wording and accept disclosure copy", () => {
  assert.equal(earmarkCopyIsClean("Earmarks Disclosed"), true);
  assert.equal(earmarkCopyIsClean(earmarkNote(EARMARKS["119-hr-5371"])), true);
  assert.equal(earmarkCopyIsClean("pork alert"), false);
  assert.equal(earmarkCopyIsClean("wasteful boondoggle"), false);
  assert.equal(earmarkCopyIsClean("corrupt kickback"), false);
  const note = earmarkNote(EARMARKS["119-hr-5371"]);
  assert.match(note, /Community Project Funding/);
  assert.match(note, /872 projects/);
  assert.equal(note.includes("pork"), false);
  assert.equal(earmarkBadgeLabel(EARMARKS["119-hr-5371"]), "Earmarks Disclosed");
  assert.deepEqual(earmarkSources(EARMARKS["119-hr-5371"]).map((row) => row.url), [
    "https://www.appropriations.senate.gov/wp-content/uploads/media/doc/fy26_ag_cds_public_law.pdf",
  ]);
});

test("unofficial source URLs are dropped from the rendered source list", () => {
  const sources = earmarkSources({
    sources: [
      { label: "News", url: "https://example.com/earmarks" },
      { label: "Odd port", url: "https://www.congress.gov:8443/bill/119th-congress/house-bill/7744" },
      { label: "Congress.gov", url: "https://www.congress.gov/bill/119th-congress/house-bill/7744" },
    ],
  });
  assert.deepEqual(sources, [{ label: "Congress.gov", url: "https://www.congress.gov/bill/119th-congress/house-bill/7744" }]);
});
