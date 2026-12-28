export function loadBillEarmarks(file?: string | null): Record<string, {
  label?: string;
  badge?: string;
  disclosure_type?: string;
  fiscal_year?: string;
  public_law?: string;
  min_date?: string;
  max_date?: string;
  roll_calls?: Array<string | number>;
  divisions?: string[];
  project_count?: number | null;
  disclosed_amount_usd?: number | null;
  note?: string;
  sources?: Array<{ label?: string; url?: string }>;
}>;
export function earmarkForVote(vote: unknown, earmarksMap?: Record<string, unknown> | null): {
  label?: string;
  badge?: string;
  note?: string;
  project_count?: number | null;
  disclosed_amount_usd?: number | null;
  sources?: Array<{ label?: string; url?: string }>;
  min_date?: string;
  max_date?: string;
} | null;
export function earmarkCopyIsClean(text?: string | null): boolean;
export function earmarkNote(record?: unknown): string;
export function earmarkSources(record?: unknown): Array<{ label: string; url: string }>;
export function earmarkBadgeLabel(record?: unknown): string;
