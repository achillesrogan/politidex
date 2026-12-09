export const RECORD_COVERAGE_FLAG: "POLITIDEX_RECORD_COVERAGE";

export const RECORD_SECTIONS: readonly { id: string; label: string }[];

export function recordCoverageEnabled(env: { POLITIDEX_RECORD_COVERAGE?: string } | NodeJS.ProcessEnv | null | undefined): boolean;

export function recordCoverage(
  profile: {
    recent_votes?: { claim?: string }[] | null;
    money?: { claim?: string }[] | null;
    pacs?: { claim?: string }[] | null;
    bills?: { claim?: string }[] | null;
    statements?: { claim?: string }[] | null;
  } | null | undefined,
  claims: Record<string, { status?: string; source_url?: string; retrieved_at?: string; excerpt?: string }> | null | undefined,
): { id: string; label: string; status: string }[] | null;
