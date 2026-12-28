export function parseMeasure(legis?: string | null): { kind: string; number: string; label: string } | null;
export function formatLegis(legis?: string | null): string;
export function voteSummaryCopyIsClean(text?: string | null): boolean;
export function isOneSentence(text?: string | null): boolean;
export function billIndexFromProfile(profile?: unknown): Map<string, { title: string; short_title: string; summary: string }>;
export function extrasForVote(vote: unknown, index?: Map<string, { title?: string; short_title?: string; summary?: string }> | null): { title?: string; short_title?: string; summary?: string };
export function votePlainSummary(vote: unknown, extras?: unknown): string | null;
