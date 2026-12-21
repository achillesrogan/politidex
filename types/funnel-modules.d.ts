declare module "@/lib/backer-patches.mjs" {
  export const PATCH_HEADING: string;
  export const PATCH_NOTE: string;
  export const PATCH_BAR_NOTE: string;
  export const PATCH_LIMIT: number;
  export function backerPatches(profile: unknown, claims?: unknown): Array<{
    id: string;
    name: string;
    officialName?: string;
    category: string;
    amount: number;
    filings?: number | null;
    claim: string;
    orgSlug?: string | null;
    sourceHref?: string | null;
    kind: string;
    description?: string | null;
    bar: number;
    barLabel: string;
  }>;
  export function patchCopyIsNeutral(text: string): boolean;
}

declare module "@/lib/profile-money.mjs" {
  export const MONEY_TOP_N: number;
  export const PROFILE_MONEY_NOTE: string;
  export function profileMoneyBuckets(profile: unknown, claims?: unknown): {
    sources: any[];
    committees: any[];
    recipients: any[];
  };
  export function filterMoneyRows(rows: any[], opts?: { query?: string; category?: string; limit?: number; expanded?: boolean }): {
    rows: any[];
    hidden: number;
    total: number;
  };
  export function moneyCategories(buckets: { sources?: any[]; committees?: any[]; recipients?: any[] }): string[];
}

declare module "@/lib/org-display.mjs" {
  export function readableOrgName(name: string): string;
  export function relativeBar(value: number, max: number): number;
}

declare module "@/lib/profile-summaries.mjs" {
  export function billsSummary(profile: unknown, claims?: unknown, career?: unknown): string | null;
  export function backersSummary(profile: unknown, claims?: unknown): string | null;
  export function statementsSummary(profile: unknown, claims?: unknown): string | null;
  export function profileSummaries(profile: unknown, claims?: unknown, career?: unknown): {
    bills: string | null;
    backers: string | null;
    statements: string | null;
  };
  export function headerSummary(input?: {
    name?: string | null;
    office?: string | null;
    region?: string | null;
    party?: string | null;
    terms?: string | null;
    receipts?: string | null;
  }): string | null;
  export function summaryCopyIsNeutral(text: string): boolean;
}

declare module "@/lib/role-record.mjs" {
  export function actionsFor(input?: { slug?: string | null; bioguide?: string | null }): {
    notes: Array<{ kind?: string; text: string; href: string; retrieved_at: string; source_name?: string }>;
    actions: Array<{ kind?: string; text: string; href: string; retrieved_at: string; source_name?: string }>;
    role: string | null;
    chamber: string | null;
    name?: string | null;
  };
  export function isNonvotingRole(role?: string | null): boolean;
  export function orgDescription(input?: unknown): {
    description: string;
    href?: string | null;
    retrieved_at?: string | null;
    source_name?: string;
    entity_type?: string;
    issue_area?: string | null;
  } | null;
  export function describeFromOrgRecord(org: unknown): { description: string } | null;
  export function orgFilingTotals(org: unknown): {
    fecTotal: number | null;
    fecRows: number;
    ldaRows: number | null;
    issues: string[];
  };
  export function readRecordCoverage(): Record<string, unknown>;
}

declare module "@/lib/prior-roles.mjs" {
  export const BEFORE_GOVERNMENT_HEADING: string;
  export const PRIOR_ROLES_HEADING: string;
  export function priorRolesFor(input?: unknown): Array<{
    text: string;
    href: string;
    retrieved_at: string;
    source_name: string;
    claim?: string | null;
  }>;
}
