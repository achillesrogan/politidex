export const ZIP_STORAGE_KEY: string;
export function normalizeZip(value: unknown): string;
export function lookupZip(snapshot: any, zip: unknown): any;
export function districtLabel(row: { state?: string; district?: number } | null): string;
export function matchRoster(roster: any, district: any): { house: any[]; senate: any[] };
export function sameDistrict(stored: unknown, wanted: unknown): boolean;
export function matchCandidates(snapshot: any, districts: any[]): any[];
export function officeFor(officesDoc: any, state: string): any;
export function zipLeaked(url: unknown, zip: unknown): boolean;
