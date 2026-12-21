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
