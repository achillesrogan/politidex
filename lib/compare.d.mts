export const PEOPLE_INDEX_FLAG: string;
export const COMPARE_FIELDS: string[];
export function peopleIndexOpen(env: { POLITIDEX_PEOPLE_INDEX?: string } | NodeJS.ProcessEnv | null | undefined): boolean;
export function requestedSlugs(raw: string | null | undefined): string[];
export function compareRows(slugs: string[], cards: { slug: string; name?: string | null; office?: string | null; party?: string | null; state?: string | null; region?: string | null; receipts?: string | null }[]): { slug: string; missing: boolean; name?: string; office?: string; party?: string; state?: string; region?: string; receipts?: string }[];
