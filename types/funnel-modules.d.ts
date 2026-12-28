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

declare module "@/lib/bill-earmarks.mjs" {
  export function loadBillEarmarks(file?: string | null): Record<string, unknown>;
  export function earmarkForVote(vote: unknown, earmarksMap?: Record<string, unknown> | null): {
    label?: string;
    badge?: string;
    note?: string;
    project_count?: number | null;
    disclosed_amount_usd?: number | null;
    sources?: Array<{ label?: string; url?: string }>;
  } | null;
  export function earmarkCopyIsClean(text?: string | null): boolean;
  export function earmarkNote(record?: unknown): string;
  export function earmarkSources(record?: unknown): Array<{ label: string; url: string }>;
  export function earmarkBadgeLabel(record?: unknown): string;
}

declare module "@/lib/bill-summaries.mjs" {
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
}

declare module "@/lib/vote-summary.mjs" {
  export function votePlainSummary(vote: unknown, extras?: unknown): string | null;
  export function summarizeVote(vote: unknown, extras?: unknown): string | null;
  export function loadBillSummaries(file?: string | null): Record<string, unknown>;
  export function billSummaryForVote(vote: unknown, extras?: unknown): { source_url?: string; official_title?: string; crs_first_sentence?: string } | null;
  export function billIndexFromProfile(profile?: unknown): Map<string, { title: string; short_title: string; summary: string }>;
  export function extrasForVote(vote: unknown, index?: Map<string, { title?: string; short_title?: string; summary?: string }> | null, billSummaries?: Record<string, unknown> | null): { title?: string; short_title?: string; summary?: string; source_url?: string };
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

declare module "@/lib/org-profile.mjs" {
  export function readFecCommitteeFields(): { committees?: Record<string, { party?: string; city?: string; state?: string; zip?: string }> };
  export function fecCommitteeFields(committeeId?: string | null): { party?: string; city?: string; state?: string; zip?: string } | null;
  export function classificationBadges(org: unknown, described?: unknown): string[];
  export function filingSummary(org: unknown, described?: unknown): string;
  export function summaryIsGrounded(summary: unknown, described?: unknown): boolean;
  export function sourceLinks(org: unknown, described?: unknown): { label: string; href: string }[];
  export function recipientRows(members: unknown, peopleBySlug?: unknown, peopleByBio?: unknown): any[];
  export function recipientBreakdown(rows: unknown): { parties: { label: string; count: number }[]; chambers: { label: string; count: number }[] };
  export function lobbyingDetails(org: unknown, members?: unknown, described?: unknown): {
    present: boolean;
    issue_area: string | null;
    issues: string[];
    bills: string[];
    registrant: string | null;
    state: string | null;
  };
  export function relatedConnections(input?: unknown): {
    connected_org: string | null;
    registrant: string | null;
    shared: { slug: string; name: string; shared_count: number; shared_names: string[] }[];
  };
  export function sharedRecipientOrgs(org: unknown, catalog?: unknown): { slug: string; name: string; shared_count: number; shared_names: string[] }[];
  export function profileTabs(lobbyingPresent?: boolean): [string, string][];
  export function orgProfileModel(input?: unknown): {
    badges: string[];
    summary: string;
    grounded: boolean;
    stats: { label: string; value: string | number; kind: string; href?: string }[];
    tabs: [string, string][];
    recipients: { slug: string; name: string; relationship: string; total: number | null; claim: string; party: string | null; chamber: string | null }[];
    breakdown: { parties: { label: string; count: number }[]; chambers: { label: string; count: number }[] };
    lobbying: { present: boolean; issue_area: string | null; issues: string[]; bills: string[]; registrant: string | null; state: string | null };
    connections: { connected_org: string | null; registrant: string | null; shared: { slug: string; name: string; shared_count: number; shared_names: string[] }[] };
    links: { label: string; href: string }[];
    location: string | null;
    party: string | null;
    fields: { party?: string; city?: string; state?: string; zip?: string } | null;
  };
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
