export const SIGN_IN_FROM_DEFAULT: string;
export function emailFrom(env?: Record<string, string | undefined>): string;
export const MAGIC_LINK_MAX_AGE_SECONDS: number;
export const SEND_LINK_WINDOW_MS: number;
export const SEND_LINK_EMAIL_LIMIT: number;
export const SEND_LINK_IP_LIMIT: number;
export function newsletterOptIn(value: unknown): boolean;
export function sessionReady(env?: Record<string, string | undefined>): boolean;
export function signInReady(env?: Record<string, string | undefined>): boolean;
export function accountDestination(session: { user?: { email?: string | null } } | null | undefined): "/login" | null;
export function normalizeEmail(value: unknown): string;
export function emailLooksValid(value: unknown): boolean;
export function clientIp(forwardedFor: string | null | undefined): string;
export function createSendLinkLimiter(options?: { windowMs?: number; emailLimit?: number; ipLimit?: number }): {
  check(input: { email: string; ip?: string; now?: number }): { ok: boolean };
};
export const sendLinkLimiter: {
  check(input: { email: string; ip?: string; now?: number }): { ok: boolean };
};
