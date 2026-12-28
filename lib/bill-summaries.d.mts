export const CRS_LABEL: string;
export const PURPOSE_LABEL: string;
export function billExplanation(record?: unknown): {
  explanation_kind: "" | "crs_summary" | "official_purpose";
  explanation_text: string;
  explanation_first_sentence: string;
  explanation_label: string;
  official_title: string;
  source_url: string;
  crs_pending: boolean;
};
export function normalizeBillSummary(record?: unknown): Record<string, unknown> | null;
export function votePurposeView(record?: unknown): {
  show: boolean;
  label: string;
  text: string;
  source_url: string;
};
