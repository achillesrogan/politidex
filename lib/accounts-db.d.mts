export function getPool(): import("pg").Pool | null;
export function dbBotStore(db: { query(sql: string, params?: unknown[]): Promise<{ rows: { n?: number }[] }> }): {
  prune(kind: string, cutoffMs: number): Promise<void>;
  count(kind: string, hash: string, cutoffMs: number): Promise<number>;
  insert(kind: string, hash: string, at: number): Promise<void>;
};
export function readNewsletterOptIn(userId: string | number | null | undefined): Promise<boolean>;
export function writeNewsletterOptIn(userId: string | number, optIn: boolean, now?: number): Promise<boolean>;
export function consumeDbSignInLimit(input: { email: string; ip?: string | null; now?: number }): Promise<{ ok: boolean; reason?: string }>;
export function deleteAccount(userId: string | number, email: string): Promise<boolean>;
export function clearNewsletterById(userId: string | number): Promise<boolean>;
export function deleteExpiredAuthRows(): Promise<boolean>;
export function readTasteEntries(ipHash: string | null | undefined): Promise<string[]>;
export function writeTasteEntries(ipHash: string, hashes: string[]): Promise<boolean>;
