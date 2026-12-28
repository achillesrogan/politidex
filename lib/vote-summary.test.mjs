import assert from "node:assert/strict";
import test from "node:test";
import {
  billIndexFromProfile,
  extrasForVote,
  formatLegis,
  isOneSentence,
  loadBillSummaries,
  parseBillKey,
  summarizeVote,
  votePlainSummary,
  voteSummaryCopyIsClean,
} from "./vote-summary.mjs";

function check(vote, extras) {
  const text = votePlainSummary(vote, extras);
  assert.equal(typeof text, "string");
  assert.equal(isOneSentence(text), true, text);
  assert.equal(voteSummaryCopyIsClean(text), true, text);
  assert.equal(text.includes("  "), false);
  return text;
}

test("formats House Clerk measure numbers", () => {
  assert.equal(formatLegis("H R 23"), "H.R. 23");
  assert.equal(formatLegis("H J RES 87"), "H.J.Res. 87");
  assert.equal(formatLegis("H CON RES 14"), "H.Con.Res. 14");
  assert.equal(formatLegis("H RES 5"), "H.Res. 5");
  assert.equal(formatLegis("S 4784"), "S. 4784");
  assert.equal(formatLegis("PN 1429-2"), "PN 1429-2");
});

test("passage uses the official measure and optional title", () => {
  const text = check({
    question: "On Passage",
    legis: "H R 23",
    desc: "Laken Riley Act",
  });
  assert.match(text, /^Final vote on whether to pass H\.R\. 23, the Laken Riley Act\.$/);
});

test("suspend the rules explains the two-thirds fast track", () => {
  const text = check({
    question: "On Motion to Suspend the Rules and Pass",
    legis: "S 6088",
    desc: "Connected Vehicle Security Act",
  });
  assert.match(text, /two-thirds majority/);
  assert.match(text, /S\. 6088/);
  assert.match(text, /without floor amendments/);
});

test("motion to table is a neutral procedural sentence", () => {
  const text = check({ question: "On Motion to Table", legis: "H.R. 1", desc: "To require a study of rural hospitals." });
  assert.match(text, /^Procedural vote to set aside and end consideration of H\.R\. 1, a bill to require a study of rural hospitals\.$/);
});

test("motion to recommit sends the measure back to committee", () => {
  const text = check({ question: "On Motion to Recommit", legis: "H.R. 99" });
  assert.equal(text, "Procedural vote to send H.R. 99 back to committee rather than voting on final passage.");
});

test("cloture and cloture on the motion to proceed stay distinct", () => {
  const cloture = check({
    question: "On Cloture on the Motion to Proceed S. 4784",
    legis: "S. 4784",
    desc: "An original bill to authorize appropriations for fiscal year 2027 for military activities of the Department of Defense, and for other purposes.",
  });
  assert.match(cloture, /end debate on whether to take up S\. 4784/);
  const plain = check({ question: "On Cloture", legis: "PN 1425", desc: "Alex Example, of Ohio, to be United States District Judge" });
  assert.match(plain, /confirm|nomination|PN 1425|Alex Example/);
});

test("previous question explains the House rule vote", () => {
  const text = check({ question: "On Ordering the Previous Question", legis: "H RES 5", desc: "Providing for consideration of H.R. 29" });
  assert.match(text, /Procedural House vote to end debate on the rule governing floor consideration/);
  assert.match(text, /H\.Res\. 5/);
});

test("agreeing to a House rule sets floor debate rules", () => {
  const text = check({
    question: "On Agreeing to the Resolution",
    legis: "H RES 5",
    desc: "Providing for consideration of H.R. 29",
  });
  assert.equal(text, "Vote to set the floor debate and amendment rules for H.R. 29.");
});

test("amendment, conference report, nomination, and veto override stay sourced", () => {
  assert.match(check({ question: "On Agreeing to the Amendment", legis: "S. 5", desc: "Laken Riley Act" }), /agree to the amendment to S\. 5/);
  assert.match(check({ question: "On Agreeing to the Conference Report", legis: "H.R. 1" }), /conference report on H\.R\. 1/);
  assert.match(check({ question: "On the Nomination PN1425", legis: "PN 1425", desc: "Alex Example, of Ohio, to be United States District Judge" }), /confirm Alex Example, of Ohio, to be United States District Judge/);
  assert.match(check({ question: "Passage, Objections of the President To The Contrary Notwithstanding", legis: "H R 185" }), /override the presidential veto of H\.R\. 185/);
  assert.match(check({ question: "On the Motion to Concur in the House Amendment to S. 1353", legis: "S. 1353" }), /concur in the amendment to S\. 1353/);
  assert.match(check({ question: "On the Motion to Proceed", legis: "S.J.Res. 84" }), /take up S\.J\.Res\. 84/);
});

test("CRS or Congress.gov summaries are distilled to one official sentence", () => {
  const text = check({
    question: "On Passage",
    legis: "S. 4784",
    crs_summary: "National Defense Authorization Act for Fiscal Year 2027. This bill sets forth policies and authorities for FY2027 for Department of Defense programs. Among other elements, the bill authorizes procurement.",
  });
  assert.match(text, /sets forth policies and authorities for FY2027/);
  assert.equal(text.includes("Among other elements"), false);
});

test("Senate procedural vote titles are not treated as the bill subject", () => {
  const text = check({
    question: "On Cloture on the Motion to Proceed S. 4784",
    legis: "S. 4784",
    desc: "Upon Reconsideration, Motion to Invoke Cloture on the Motion to Proceed to S. 4784",
    document_title: "An original bill to authorize appropriations for fiscal year 2027 for military activities of the Department of Defense.",
  });
  assert.match(text, /take up S\. 4784, an original bill to authorize/);
  assert.equal(/Upon Reconsideration/i.test(text), false);
});

test("fallback works when only a bill number and question exist", () => {
  const text = check({ question: "On Passage", legis: "H.R. 1" });
  assert.equal(text, "Final vote on whether to pass H.R. 1.");
});

test("profile bill titles fill in when the roll call stores only a number", () => {
  const index = billIndexFromProfile({
    bills: [{ label: "H.R. 1", title: "Example Study Act" }],
  });
  const extras = extrasForVote({ legis: "H R 1" }, index);
  const text = check({ question: "On Passage", legis: "H R 1" }, extras);
  assert.match(text, /Example Study Act/);
});

test("summaries stay one sentence, scannable, and free of editorial banned words", () => {
  const long = check({
    question: "On Passage",
    legis: "S. 4784",
    desc: "An original bill to authorize appropriations for fiscal year 2027 for military activities of the Department of Defense, for military construction, and for defense activities of the Department of Energy, to prescribe military personnel strengths for such fiscal year, and for other purposes.",
  });
  assert.ok(long.length <= 240);
  assert.equal(/\s\S*$/.test(long.slice(0, -1)) || long.length < 240, true);
  const samples = [
    votePlainSummary({ question: "On Motion to Suspend the Rules and Pass", legis: "H.R. 2" }),
    votePlainSummary({ question: "On the Nomination", legis: "PN 12" }),
    votePlainSummary({ question: "On Cloture", legis: "S. 9" }),
  ];
  for (const text of samples) {
    assert.equal(isOneSentence(text), true, text);
    assert.equal(voteSummaryCopyIsClean(text), true, text);
  }
  assert.equal(voteSummaryCopyIsClean("This vote is a score of the official."), false);
});

test("nomination summaries strip Confirmation prefixes and keep middle initials in one sentence", () => {
  const text = check({
    question: "On the Nomination PN123",
    legis: "PN 123",
    desc: "Confirmation: Peter A. Feldman, of Maryland, to be a Commissioner of the Consumer Product Safety Commission",
  });
  assert.equal(/confirm Confirmation:/i.test(text), false);
  assert.match(text, /confirm Peter A\. Feldman, of Maryland, to be a Commissioner/);
  assert.equal(isOneSentence(text), true);
  assert.equal(isOneSentence("Vote on whether to agree to S.Amdt. 23 to S. 5."), true);
});

test("concurrent resolutions are not classified as motions to concur", () => {
  const text = check({
    question: "On the Concurrent Resolution H.Con.Res. 14",
    legis: "H.Con.Res. 14",
    desc: "A concurrent resolution establishing the congressional budget for the United States Government for fiscal year 2025.",
  });
  assert.match(text, /^Vote on whether to adopt concurrent resolution H\.Con\.Res\. 14/);
  assert.equal(/concur in the amendment/i.test(text), false);
  const house = check({
    question: "On Agreeing to the Resolution, as Amended",
    legis: "H CON RES 14",
    desc: "Establishing the congressional budget for the United States Government for fiscal year 2025",
  });
  assert.match(house, /adopt concurrent resolution H\.Con\.Res\. 14/);
});

test("bare Senate amendment labels recover the amendment number from the official question", () => {
  const text = check({
    question: "On the Amendment S.Amdt. 23 to S. 5",
    legis: "S.Amdt.",
    desc: "To expand the list of criminal offenses that subject inadmissible aliens to mandatory detention.",
  });
  assert.match(text, /S\.Amdt\. 23 to S\. 5/);
  assert.equal(/amendment to S\.Amdt\./i.test(text), false);
  const waiver = check({
    question: "On the Motion (Motion to Waive All Applicable Budgetary Discipline Re: Sanders Amdt. No. 5159)",
    legis: "S.Amdt.",
    desc: "To reduce the price of prescription drugs.",
  });
  assert.match(waiver, /waive budget rules for S\.Amdt\. 5159/);
  assert.equal(/Motion to Waive All Applicable Budgetary Discipline/i.test(waiver), false);
});

test("substantive House resolutions are not described as special floor rules", () => {
  const adopt = check({
    question: "On Agreeing to the Resolution",
    legis: "H RES 1156",
    desc: "Expressing support for tax policies that help working families.",
  });
  assert.match(adopt, /^Vote on whether to adopt House resolution H\.Res\. 1156/);
  assert.equal(/floor debate and amendment rules/i.test(adopt), false);
  const previous = check({
    question: "On Ordering the Previous Question",
    legis: "H RES 1156",
    desc: "Expressing support for tax policies that help working families.",
  });
  assert.equal(previous, "Procedural vote to end debate and move directly to a final vote on H.Res. 1156.");
  const rule = check({
    question: "On Agreeing to the Resolution",
    legis: "H RES 5",
    desc: "Providing for consideration of H.R. 29",
  });
  assert.equal(rule, "Vote to set the floor debate and amendment rules for H.R. 29.");
});

test("House amendment votes on a bill keep the amendment-to wording", () => {
  const text = check({ question: "On Agreeing to the Amendment", legis: "H.R. 3383" });
  assert.match(text, /the amendment to H\.R\. 3383/);
  assert.equal(text, "Vote on whether to agree to the amendment to H.R. 3383.");
  const senate = check({ question: "On the Amendment S.Amdt. 23 to S. 5", legis: "S.Amdt." });
  assert.equal(senate, "Vote on whether to agree to S.Amdt. 23 to S. 5.");
});

test("truncated summaries drop unclosed quotes and amended suspension votes stay accurate", () => {
  const quoted = check({
    question: "On Passage",
    legis: "H.R. 1",
    desc: 'A bill to provide grants relating to "California State Nonroad Engine and Vehicle Pollution Control Standards authorization and related implementation guidance for state programs and related matters that continue well beyond a short title.',
  });
  assert.equal((quoted.match(/"/g) || []).length % 2, 0);
  assert.equal(/"California State Nonroad Engine\.$/.test(quoted), false);
  assert.equal(/\b(?:relating to|to|for|of|on|in|with|and|or)\.$/i.test(quoted), false);
  const amended = check({
    question: "On Motion to Suspend the Rules and Pass, as Amended",
    legis: "H R 7273",
    desc: "NASA Authorization Act",
  });
  assert.match(amended, /pass the amended bill H\.R\. 7273/);
  assert.equal(/without floor amendments/i.test(amended), false);
});

const BILL_SUMMARIES = {
  "119-hr-23": {
    label: "H.R. 23",
    short_title: "Illegitimate Court Counteraction Act",
    official_title: "To impose sanctions with respect to the International Criminal Court engaged in any effort to investigate, arrest, detain, or prosecute any protected person of the United States and its allies.",
    display_title: "Illegitimate Court Counteraction Act",
    crs_first_sentence: "This bill imposes sanctions against foreign persons (individuals and entities) who assist the International Criminal Court (ICC) in investigating, arresting, detaining, or prosecuting certain individuals.",
    source_url: "https://www.congress.gov/bill/119th-congress/house-bill/23",
  },
  "119-sjres-10": {
    label: "S.J.Res. 10",
    short_title: "",
    official_title: "A joint resolution terminating the national emergency declared with respect to energy.",
    display_title: "A joint resolution terminating the national emergency declared with respect to energy.",
    crs_first_sentence: "This joint resolution terminates the national emergency relating to energy declared by the President on January 20, 2025, in Executive Order 14156.",
    source_url: "https://www.congress.gov/bill/119th-congress/senate-joint-resolution/10",
  },
  "119-hres-53": {
    label: "H.Res. 53",
    short_title: "",
    official_title: "Providing for consideration of the bill (H.R. 471) to expedite under the National Environmental Policy Act of 1969 and improve forest management activities on National Forest System lands, on public lands under the jurisdiction of the Bureau of Land Management, and on Tribal lands to return resilience to overgrown, fire-prone forested lands, and for other purposes, and providing for consideration of the bill (S. 5) to require the Secretary of Homeland Security to take into custody aliens who have been charged in the United States with theft, and for other purposes.",
    display_title: "Providing for consideration of the bill (H.R. 471) to expedite under the National Environmental Policy Act of 1969 and improve forest management activities on National Forest System lands.",
    crs_first_sentence: "",
    source_url: "https://www.congress.gov/bill/119th-congress/house-resolution/53",
  },
  "119-hr-6500": {
    label: "H.R. 6500",
    short_title: "Continuing Appropriations and Extensions Act, 2027",
    official_title: "Making continuing appropriations and extensions for fiscal year 2027, and for other purposes.",
    display_title: "Continuing Appropriations and Extensions Act, 2027",
    crs_first_sentence: "This act provides continuing FY2027 appropriations for federal agencies through December 11, 2026, and extends various expiring programs and authorities.",
    source_url: "https://www.congress.gov/bill/119th-congress/house-bill/6500",
  },
};

test("parseBillKey normalizes House Clerk and Senate measure numbers", () => {
  assert.equal(parseBillKey("H R 23", "On Passage", 119).key, "119-hr-23");
  assert.equal(parseBillKey("H.R. 23", "On Passage", 119).key, "119-hr-23");
  assert.equal(parseBillKey("H J RES 25", "", 119).key, "119-hjres-25");
  assert.equal(parseBillKey("H RES 53", "", 119).key, "119-hres-53");
  assert.equal(parseBillKey("H CON RES 14", "", 119).key, "119-hconres-14");
  assert.equal(parseBillKey("S.J.Res. 10", "On Passage of the Bill", 119).key, "119-sjres-10");
  assert.equal(parseBillKey("S. 5", "", 119).key, "119-s-5");
  assert.equal(parseBillKey("S.Amdt.", "On the Amendment S.Amdt. 6747 to S.Amdt. 6732 to H.R. 6500", 119).key, "119-hr-6500");
  assert.equal(parseBillKey("PN 1425", "On the Nomination", 119), null);
});

test("summarizeVote explains H.R. 23 with the official CRS first sentence", () => {
  const text = check({ question: "On Passage", legis: "H R 23" }, { billSummaries: BILL_SUMMARIES });
  assert.equal(
    text,
    "Final vote on whether to pass H.R. 23 (Illegitimate Court Counteraction Act), which imposes sanctions against foreign persons (individuals and entities) who assist the International Criminal Court (ICC) in investigating, arresting, detaining, or prosecuting certain individuals.",
  );
  assert.equal(summarizeVote({ question: "On Passage", legis: "H.R. 23" }, { billSummaries: BILL_SUMMARIES }), text);
});

test("S.J.Res. 10 uses the official CRS joint-resolution sentence", () => {
  const text = check({ question: "On Passage of the Bill", legis: "S.J.Res. 10" }, { billSummaries: BILL_SUMMARIES });
  assert.match(text, /S\.J\.Res\. 10/);
  assert.match(text, /which terminates the national emergency relating to energy declared by the President on January 20, 2025, in Executive Order 14156/);
});

test("amendment votes include the underlying official bill substance", () => {
  const text = check({
    question: "On the Amendment S.Amdt. 6747 to S.Amdt. 6732 to H.R. 6500",
    legis: "S.Amdt.",
  }, { billSummaries: BILL_SUMMARIES });
  assert.match(text, /S\.Amdt\. 6747 to S\.Amdt\. 6732 to H\.R\. 6500/);
  assert.match(text, /which provides continuing FY2027 appropriations/);
});

test("bills with no CRS summary fall back to the official title", () => {
  const text = check({
    question: "On Ordering the Previous Question",
    legis: "H RES 53",
  }, { billSummaries: BILL_SUMMARIES });
  assert.match(text, /H\.Res\. 53/);
  assert.match(text, /Providing for consideration|floor consideration|H\.R\. 471/);
  assert.equal(/which invent/i.test(text), false);
});

test("Wave records without CRS summaries still explain the official purpose title", () => {
  const text = check({ question: "On Passage", legis: "H.R. 10939" }, {
    billSummaries: {
      "119-hr-10939": {
        label: "H.R. 10939",
        short_title: "Nigerian Accountability Act",
        official_title: "To require the Secretary of State to report on accountability.",
        display_title: "Nigerian Accountability Act",
        crs_first_sentence: "",
        source_url: "https://www.congress.gov/bill/119th-congress/house-bill/10939",
      },
    },
  });
  assert.match(text, /H\.R\. 10939 \(Nigerian Accountability Act\)/);
  assert.match(text, /a bill to require the Secretary of State to report on accountability/);
});

test("votes missing from the bill-summary map keep the PR 82 fallback", () => {
  const text = check({ question: "On Passage", legis: "H.R. 1" }, { billSummaries: BILL_SUMMARIES });
  assert.equal(text, "Final vote on whether to pass H.R. 1.");
});

test("loadBillSummaries returns an empty object when the snapshot file is absent", () => {
  assert.deepEqual(loadBillSummaries("/tmp/politidex-missing-bill-summaries.json"), {});
});

test("CRS clauses that start with The bill or a bare verb become which-clauses", () => {
  const summaries = {
    "119-hr-9340": {
      label: "H.R. 9340",
      short_title: "Ratepayer Protection Act",
      official_title: "To require consideration of ratepayer protections.",
      display_title: "Ratepayer Protection Act",
      crs_first_sentence: "The bill requires each state to consider certain ratepayer protections.",
      source_url: "https://www.congress.gov/bill/119th-congress/house-bill/9340",
    },
    "119-hres-780": {
      label: "H.Res. 780",
      short_title: "",
      official_title: "Providing for consideration of H.R. 1.",
      display_title: "Providing for consideration of H.R. 1.",
      crs_first_sentence: "Sets forth the rule for consideration of H.R. 1.",
      source_url: "https://www.congress.gov/bill/119th-congress/house-resolution/780",
    },
  };
  const bill = check({ question: "On Passage", legis: "H.R. 9340" }, { billSummaries: summaries });
  assert.match(bill, /which requires each state to consider certain ratepayer protections/);
  assert.equal(/, The bill/.test(bill), false);
  const rule = check({ question: "On Agreeing to the Resolution", legis: "H RES 780" }, { billSummaries: summaries });
  assert.match(rule, /H\.Res\. 780/);
  assert.match(rule, /which sets forth the rule for consideration of H\.R\. 1/);
  assert.equal(/, Sets forth/.test(rule), false);
});

test("recommit keeps send-back wording intact and attaches the bill explanation at the end", () => {
  const text = check({
    question: "On Motion to Recommit",
    legis: "S. 1071",
  }, {
    billSummaries: {
      "119-s-1071": {
        label: "S. 1071",
        short_title: "National Defense Authorization Act for Fiscal Year 2026",
        official_title: "To authorize appropriations for fiscal year 2026 for military activities of the Department of Defense.",
        display_title: "National Defense Authorization Act for Fiscal Year 2026",
        crs_first_sentence: "This bill sets forth policies and authorities for FY2026 for Department of Defense programs.",
        source_url: "https://www.congress.gov/bill/119th-congress/senate-bill/1071",
      },
    },
  });
  assert.match(text, /send S\. 1071 \(National Defense Authorization Act for Fiscal Year 2026\) back to committee rather than voting on final passage/);
  assert.match(text, /a bill that sets forth policies and authorities for FY2026/);
  assert.equal(/which sets forth policies[\s\S]*back to committee/.test(text), false);
});

test("truncated official titles drop dangling prepositions and rule votes keep H.Res. identifiers", () => {
  const truncated = check({
    question: "On Passage",
    legis: "H.R. 88",
  }, {
    billSummaries: {
      "119-hr-88": {
        label: "H.R. 88",
        short_title: "",
        official_title: "To require a study of rural hospitals relating to emergency capacity, staffing, reimbursement, quality reporting, and related implementation guidance for state programs and related matters that continue well beyond a short official title.",
        display_title: "To require a study of rural hospitals relating to emergency capacity, staffing, reimbursement, quality reporting, and related implementation guidance for state programs and related matters that continue well beyond a short official title.",
        crs_first_sentence: "",
        source_url: "https://www.congress.gov/bill/119th-congress/house-bill/88",
      },
    },
  });
  assert.equal(/\b(?:relating to|regarding|to|for|of|on|in|with|by|from|under|and|or|the|a|an)\.$/i.test(truncated), false, truncated);
  const rule = check({
    question: "On Agreeing to the Resolution",
    legis: "H RES 53",
  }, { billSummaries: BILL_SUMMARIES });
  assert.match(rule, /H\.Res\. 53/);
  assert.match(rule, /providing for consideration|floor debate and amendment rules/);
});

test("official state sponsor of terrorism wording stays clean", () => {
  assert.equal(voteSummaryCopyIsClean("Vote on whether to adopt House resolution H.Res. 1099, which condemns a state sponsor of terrorism."), true);
  assert.equal(voteSummaryCopyIsClean("This vote is a score of the official."), false);
});
