/** Canonical Congress.gov bill-explanation contract for web and mobile clients. */

export const CRS_LABEL = "CRS summary";
export const PURPOSE_LABEL = "Official bill purpose (CRS summary pending)";

function clean(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function congressSource(url) {
  const value = clean(url);
  return value.startsWith("https://www.congress.gov/") ? value : "";
}

export function billExplanation(record) {
  const row = record && typeof record === "object" ? record : {};
  const crsText = clean(row.crs_summary_text);
  const crsFirst = clean(row.crs_first_sentence);
  const official = clean(row.official_title);
  const storedKind = clean(row.explanation_kind);
  const storedText = clean(row.explanation_text);
  const storedFirst = clean(row.explanation_first_sentence);
  const storedLabel = clean(row.explanation_label);
  const source = congressSource(row.source_url);

  if (crsFirst || crsText || storedKind === "crs_summary") {
    const text = crsText || storedText || crsFirst || storedFirst;
    const first = crsFirst || storedFirst || text;
    return {
      explanation_kind: "crs_summary",
      explanation_text: text,
      explanation_first_sentence: first,
      explanation_label: storedLabel && storedKind === "crs_summary" ? storedLabel : CRS_LABEL,
      official_title: official,
      source_url: source,
      crs_pending: false,
    };
  }

  const purpose = official || (storedKind === "official_purpose" ? storedText : "");
  if (purpose) {
    return {
      explanation_kind: "official_purpose",
      explanation_text: purpose,
      explanation_first_sentence: storedFirst || purpose,
      explanation_label: PURPOSE_LABEL,
      official_title: official || purpose,
      source_url: source,
      crs_pending: true,
    };
  }

  return {
    explanation_kind: "",
    explanation_text: "",
    explanation_first_sentence: "",
    explanation_label: "",
    official_title: official,
    source_url: source,
    crs_pending: false,
  };
}

export function normalizeBillSummary(record) {
  if (!record || typeof record !== "object") return null;
  const explanation = billExplanation(record);
  return {
    ...record,
    official_title: clean(record.official_title) || explanation.official_title,
    crs_summary_text: clean(record.crs_summary_text),
    crs_first_sentence: clean(record.crs_first_sentence),
    source_url: explanation.source_url || clean(record.source_url),
    explanation_kind: explanation.explanation_kind,
    explanation_text: explanation.explanation_text,
    explanation_first_sentence: explanation.explanation_first_sentence,
    explanation_label: explanation.explanation_label,
  };
}

export function votePurposeView(record) {
  const explanation = billExplanation(record);
  if (explanation.explanation_kind !== "official_purpose" || !explanation.explanation_text) {
    return {
      show: false,
      label: "",
      text: "",
      source_url: explanation.source_url,
    };
  }
  return {
    show: true,
    label: PURPOSE_LABEL,
    text: explanation.explanation_text,
    source_url: explanation.source_url,
  };
}
