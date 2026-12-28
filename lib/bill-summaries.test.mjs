import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  PURPOSE_LABEL,
  billExplanation,
  normalizeBillSummary,
  votePurposeView,
} from "./bill-summaries.mjs";
import { billSummaryForVote, extrasForVote, votePlainSummary } from "./vote-summary.mjs";

const CRS_RECORD = {
  label: "H.R. 23",
  short_title: "Illegitimate Court Counteraction Act",
  official_title: "To impose sanctions with respect to the International Criminal Court engaged in any effort to investigate, arrest, detain, or prosecute any protected person of the United States and its allies.",
  display_title: "Illegitimate Court Counteraction Act",
  crs_summary_text: "This bill imposes sanctions against foreign persons.",
  crs_first_sentence: "This bill imposes sanctions against foreign persons.",
  source_url: "https://www.congress.gov/bill/119th-congress/house-bill/23",
};

const WAVE_RECORD = {
  label: "H.R. 10939",
  short_title: "Nigerian Accountability Act",
  official_title: "To require the Secretary of State to report on accountability.",
  display_title: "Nigerian Accountability Act",
  crs_summary_text: "",
  crs_first_sentence: "",
  source_url: "https://www.congress.gov/bill/119th-congress/house-bill/10939",
};

test("CRS records expose a mobile-reusable explanation contract", () => {
  const explanation = billExplanation(CRS_RECORD);
  assert.equal(explanation.explanation_kind, "crs_summary");
  assert.equal(explanation.explanation_label, "CRS summary");
  assert.match(explanation.explanation_first_sentence, /This bill imposes sanctions/);
  assert.equal(explanation.crs_pending, false);
  const normalized = normalizeBillSummary(CRS_RECORD);
  assert.equal(normalized.explanation_kind, "crs_summary");
  assert.equal(normalized.official_title, CRS_RECORD.official_title);
});

test("missing CRS summaries fall back to the official legislative purpose title", () => {
  const explanation = billExplanation(WAVE_RECORD);
  assert.equal(explanation.explanation_kind, "official_purpose");
  assert.equal(explanation.explanation_label, PURPOSE_LABEL);
  assert.equal(explanation.explanation_text, WAVE_RECORD.official_title);
  assert.equal(explanation.crs_pending, true);
  const view = votePurposeView(WAVE_RECORD);
  assert.equal(view.show, true);
  assert.equal(view.label, "Official bill purpose (CRS summary pending)");
  assert.equal(view.text, WAVE_RECORD.official_title);
  assert.equal(view.source_url, WAVE_RECORD.source_url);
});

test("already-cached Wave records without explanation fields stay backward compatible", () => {
  const legacy = {
    label: "H.Res. 53",
    short_title: "",
    official_title: "Providing for consideration of the bill (H.R. 471).",
    display_title: "Providing for consideration of the bill (H.R. 471).",
    source_url: "https://www.congress.gov/bill/119th-congress/house-resolution/53",
  };
  const normalized = normalizeBillSummary(legacy);
  assert.equal(normalized.explanation_kind, "official_purpose");
  assert.equal(normalized.explanation_text, legacy.official_title);
  assert.equal(normalized.crs_first_sentence, "");
  const extras = extrasForVote(
    { question: "On Agreeing to the Resolution", legis: "H RES 53" },
    null,
    { "119-hres-53": legacy },
  );
  const text = votePlainSummary({ question: "On Agreeing to the Resolution", legis: "H RES 53" }, extras);
  assert.match(text, /H\.Res\. 53/);
  assert.match(text, /Providing for consideration|H\.R\. 471/);
  const summary = billSummaryForVote(
    { question: "On Agreeing to the Resolution", legis: "H RES 53" },
    { billSummaries: { "119-hres-53": legacy } },
  );
  assert.equal(summary.explanation_kind, "official_purpose");
});

test("UI purpose view keeps the pending label and Congress.gov source link", () => {
  const view = votePurposeView(WAVE_RECORD);
  const markup = view.show
    ? `<span class="vote-purpose" data-vote-purpose="">${view.label}: ${view.text} <a class="vote-plain-source cite" href="${view.source_url}">Congress.gov</a></span>`
    : "";
  assert.match(markup, /Official bill purpose \(CRS summary pending\)/);
  assert.match(markup, /To require the Secretary of State to report on accountability/);
  assert.match(markup, /https:\/\/www\.congress\.gov\/bill\/119th-congress\/house-bill\/10939/);
  assert.equal(votePurposeView(CRS_RECORD).show, false);
  const ui = readFileSync(new URL("../components/ProfileVotingRecord.tsx", import.meta.url), "utf8");
  assert.match(ui, /votePurposeView/);
  assert.match(ui, /data-vote-purpose/);
  assert.match(ui, /Congress\.gov/);
  assert.match(ui, /purpose\.label/);
});
