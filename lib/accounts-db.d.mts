export function getPool(): import("pg").Pool | null;
export function dbBotStore(db: { query(sql: string, params?: unknown[]): Promise<{ rows: { n?: number }[] }> }): {
  prune(kind: string, cutoffMs: number): Promise<void>;
  count(kind: string, hash: string, cutoffMs: number): Promise<number>;
  insert(kind: string, hash: string, at: number): Promise<void>;
};
export function readNewsletterOptIn(userId: string | number | null | undefined): Promise<boolean>;
export function writeNewsletterOptIn(userId: string | number, optIn: boolean, now?: number): Promise<boolean>;
export function withDbTransaction<T>(db: { connect(): Promise<{ query(sql: string, params?: unknown[]): Promise<unknown>; release(): void }> }, run: (client: { query(sql: string, params?: unknown[]): Promise<unknown> }) => Promise<T>, options?: { lock?: boolean }): Promise<T>;
export function consumeDbSignInLimit(input?: { email?: string; ip?: string | null; now?: number; request?: Request }): Promise<{ ok: boolean; reason?: string }>;
export function allowSignInEmail(input?: { request?: Request; email?: string; now?: number }): Promise<{ ok: boolean; reason?: string }>;
export function deleteAccount(userId: string | number, email: string): Promise<boolean>;
export function clearNewsletterById(userId: string | number): Promise<boolean>;
export function deleteExpiredAuthRows(): Promise<boolean>;
export function readTasteEntries(ipHash: string | null | undefined): Promise<string[]>;
export const TASTE_INSERT_SQL: string;
export function newTasteHashes(existing: string[] | null | undefined, next: string[] | null | undefined): string[];
export function writeTasteRows(db: { query(sql: string, params?: unknown[]): Promise<unknown> } | null, ipHash: string, hashes: string[] | null | undefined, existing?: string[] | null): Promise<string[]>;
export function writeTasteEntries(ipHash: string, hashes: string[] | null | undefined, existing?: string[] | null): Promise<boolean>;
