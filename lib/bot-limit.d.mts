export const BOT_WINDOW_MS: number;
export const BOT_DEEP_LIMIT: number;
export const BOT_PEOPLE_LIMIT: number;
export const BOT_DEEP_KIND: string;
export const BOT_PEOPLE_KIND: string;
export const TEASER_CACHE_CONTROL: string;
export const BOT_DENIED: { error: string };
export const BOT_UNAVAILABLE: { error: string };
export const REQUEST_LIMIT_FLAG: string;
export function botLimitMode(env?: Record<string, string | undefined>): "idle" | "db" | "misconfigured";
export function peopleLimitMode(env?: Record<string, string | undefined>): "idle" | "memory" | "misconfigured";
export function limitAddress(ip: string | null | undefined): string;
export function createBotMemoryStore(): {
  rows: { kind: string; hash: string; at: number }[];
  prune(kind: string, cutoffMs: number): Promise<void>;
  count(kind: string, hash: string, cutoffMs: number): Promise<number>;
  insert(kind: string, hash: string, at: number): Promise<void>;
};
export function sharedBotMemory(): ReturnType<typeof createBotMemoryStore>;
export function botSubjectHash(secret: string, kind: string, value: string): Promise<string>;
export function consumeBotLimit(store: {
  prune(kind: string, cutoffMs: number): Promise<void>;
  count(kind: string, hash: string, cutoffMs: number): Promise<number>;
  insert(kind: string, hash: string, at: number): Promise<void>;
}, input: { ip?: string | null; secret?: string; kind: string; now?: number; windowMs?: number; limit: number }): Promise<{ ok: boolean; reason?: string }>;
export function enforceBotLimit(input: {
  mode: string;
  env?: Record<string, string | undefined>;
  ip?: string | null;
  store: {
    prune(kind: string, cutoffMs: number): Promise<void>;
    count(kind: string, hash: string, cutoffMs: number): Promise<number>;
    insert(kind: string, hash: string, at: number): Promise<void>;
  };
  kind: string;
  limit: number;
  now?: number;
  signedIn?: boolean;
}): Promise<{ status: number; body: { error: string } | null }>;
export function teaserCacheRoutes(): { source: string; headers: { key: string; value: string }[] }[];
