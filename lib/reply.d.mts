export const REPLY_FLAG: "POLITIDEX_RIGHT_OF_REPLY";
export const TURNSTILE_ACTION: "reply";
export const REPLY_WINDOW_MS: number;
export const REPLY_EMAIL_LIMIT: number;
export const REPLY_IP_LIMIT: number;
export const VERIFY_MAX_AGE_MS: number;

export function replyFlagOn(env: Record<string, string | undefined> | NodeJS.ProcessEnv | null | undefined): boolean;
export function replyFormReady(env: Record<string, string | undefined> | NodeJS.ProcessEnv | null | undefined): boolean;
export function replyPublicReady(env: Record<string, string | undefined> | NodeJS.ProcessEnv | null | undefined): boolean;
export function reviewerAllowed(env: Record<string, string | undefined> | NodeJS.ProcessEnv | null | undefined, email: string | null | undefined): boolean;
export function publishedView(entry: { date?: string; page?: string; was?: string; now?: string; source?: string; status?: string; amendments?: unknown[]; id?: string } | null): { date: string; page: string; was: string; now: string; source: string; status?: string; amendments?: { date: string; kind: string; note: string; now?: string; source?: string }[] } | null;
export const SOURCE_LINK_ERROR: string;

export type ReplyStore = {
  pruneLimits(cutoffMs: number): Promise<void>;
  countLimit(kind: string, hash: string, cutoffMs: number): Promise<number>;
  insertLimit(kind: string, hash: string, at: number): Promise<void>;
  insertSubmission(row: Record<string, unknown>): Promise<void>;
  pruneUnconfirmed(nowMs: number): Promise<void>;
  deleteSubmission(id: string): Promise<void>;
  findByTokenHash(hash: string): Promise<{ id: string; verifyExpires: string } | null>;
  markVerified(id: string, at: string): Promise<boolean>;
  listPending(): Promise<{ id: string; page: string; statement: string; source: string; email: string; verifiedAt: string | null }[]>;
  acceptSubmission(input: { id: string; was: string; nowText: string; reviewedAt: string }): Promise<{ date: string; page: string; was: string; now: string; source: string } | null>;
  rejectSubmission(id: string, reviewedAt: string): Promise<boolean>;
  removeSubmission(id: string): Promise<boolean>;
  listPublic(): Promise<{ date: string; page: string; was: string; now: string; source: string; status?: string; amendments?: { date: string; kind: string; note: string }[] }[]>;
  appendPublicNote?(id: string, note: { date: string; kind: string; note: string; now?: string; source?: string }): Promise<{ date: string; page: string; was: string; now: string; source: string; status?: string; amendments?: { date: string; kind: string; note: string }[] } | null>;
};

export function verifyTurnstileToken(input: {
  secret?: string;
  token?: string;
  remoteip?: string;
  hostname?: string;
  env?: Record<string, string | undefined> | NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}): Promise<boolean>;

export function sendReplyMail(input: {
  env?: Record<string, string | undefined> | NodeJS.ProcessEnv;
  to: string;
  url: string;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: boolean }>;

export function submitReply(input: {
  env?: Record<string, string | undefined> | NodeJS.ProcessEnv;
  input?: { email?: string; page?: string; statement?: string; sourceUrl?: string; token?: string };
  ip?: string | null;
  hostname?: string;
  store?: ReplyStore | null;
  now?: number;
  verifyTurnstile: (input: { secret?: string; token?: string; remoteip?: string; hostname?: string; env?: Record<string, string | undefined> | NodeJS.ProcessEnv }) => Promise<boolean>;
  sendMail: (input: { env?: Record<string, string | undefined> | NodeJS.ProcessEnv; to: string; url: string }) => Promise<{ ok: boolean }>;
  origin?: string;
}): Promise<{ ok: boolean; reason?: string; error?: string; id?: string }>;

export function confirmReply(input: { store?: ReplyStore | null; token?: string; now?: number }): Promise<{ ok: boolean }>;
export function acceptReply(input: { env?: Record<string, string | undefined> | NodeJS.ProcessEnv; reviewerEmail?: string; id: string; was?: string; nowText?: string; store?: ReplyStore | null; now?: number }): Promise<{ ok: boolean; reason?: string; entry?: { date: string; page: string; was: string; now: string; source: string } | null }>;
export function rejectReply(input: { env?: Record<string, string | undefined> | NodeJS.ProcessEnv; reviewerEmail?: string; id: string; store?: ReplyStore | null; now?: number }): Promise<{ ok: boolean; reason?: string }>;
export function deleteReply(input: { env?: Record<string, string | undefined> | NodeJS.ProcessEnv; reviewerEmail?: string; id: string; store?: ReplyStore | null }): Promise<{ ok: boolean; reason?: string }>;
