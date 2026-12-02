import { createHmac, timingSafeEqual } from "node:crypto";

// Send-link rate limit. Rows live in the accounts database and are shared by
// every server that uses it. Each check deletes rows that are at least one hour old.
// 5 requests per email address per 60 minutes.
// 20 requests per IP address per 60 minutes.
// The stored values are HMAC hashes. The raw email and IP are not stored.
// A missing trusted IP does not record an email hit.
// The count runs inside the email send, so a form post and a JSON post share it.

export const MAGIC_LINK_MAX_AGE_SECONDS = 15 * 60;
export const SEND_LINK_WINDOW_MS = 60 * 60 * 1000;
export const SEND_LINK_EMAIL_LIMIT = 5;
export const SEND_LINK_IP_LIMIT = 20;
export const CONSENT_VERSION = "2026-11-30";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
export const DELETE_ACCOUNT_SQL = [
  "delete from verification_token where identifier = $1",
  "delete from sign_in_limits where kind = 'email' and subject_hash = $2",
  "delete from sessions where \"userId\" = $3",
  "delete from accounts where \"userId\" = $3",
  "delete from users where id = $3",
];
export const EXPIRED_TOKEN_SQL = [
  "delete from verification_token where expires < now()",
  "delete from sessions where expires < now()",
  "delete from sign_in_limits where requested_at <= now() - interval '1 hour'",
  "delete from taste_views where seen_at <= now() - interval '30 days'",
];
// Documented default when EMAIL_FROM is unset. The mailbox is on the Resend subdomain.
export const SIGN_IN_FROM_DEFAULT = "Politidex <noreply@mail.politidex.icu>";

export function emailFrom(env) {
  const source = env || {};
  const value = typeof source.EMAIL_FROM === "string" ? source.EMAIL_FROM.trim() : "";
  return value || SIGN_IN_FROM_DEFAULT;
}

export function newsletterOptIn(value) {
  return value === true;
}

export function sessionReady(env) {
  const source = env || {};
  return Boolean(source.AUTH_SECRET && source.DATABASE_URL);
}

export function productionNeedsAuthUrl(env) {
  const source = env || {};
  return source.NODE_ENV === "production" || source.VERCEL_ENV === "production";
}

export function authEnabled(env) {
  const source = env || {};
  if (!sessionReady(source)) return false;
  if (productionNeedsAuthUrl(source) && !source.AUTH_URL) return false;
  return true;
}

export function signInReady(env) {
  const source = env || {};
  return authEnabled(source) && Boolean(source.AUTH_RESEND_KEY);
}

export function accountDestination(session) {
  const email = session && session.user && session.user.email;
  if (!email) return "/login";
  return null;
}

export function normalizeEmail(value) {
  return String(value || "").normalize("NFKC").toLowerCase().trim();
}

export function consentRecord(optIn, now = Date.now()) {
  if (optIn === true) {
    return {
      newsletter_opt_in: true,
      newsletter_consent_at: new Date(now).toISOString(),
      newsletter_consent_version: CONSENT_VERSION,
    };
  }
  return { newsletter_opt_in: false, newsletter_consent_at: null, newsletter_consent_version: null };
}

export function limitSubjectHash(secret, kind, value) {
  const key = createHmac("sha256", String(secret)).update("politidex-sign-in-limit").digest();
  return createHmac("sha256", key).update(kind + ":" + String(value)).digest("hex");
}

export function trustedIpFromHeaders(headers) {
  const value = typeof headers?.get === "function" ? headers.get("x-real-ip") : headers?.["x-real-ip"];
  if (typeof value !== "string") return null;
  const ip = value.trim();
  if (!ip || ip.includes(",") || ip.length > 80) return null;
  return ip;
}

export async function trustedRequestIp(headers) {
  return trustedIpFromHeaders(headers);
}

export async function readSignInEmail(request) {
  if (!request || typeof request.headers?.get !== "function") return "";
  const type = String(request.headers.get("content-type") || "");
  try {
    if (type.includes("application/json") && typeof request.clone === "function") {
      const body = await request.clone().json();
      return body && typeof body.email === "string" ? body.email : "";
    }
    if (typeof request.clone === "function" && typeof request.clone().formData === "function") {
      const form = await request.clone().formData();
      return String(form?.get("email") || "");
    }
  } catch {
    return "";
  }
  return "";
}

export async function limitSignInRequest(request, { store, secret, email, now } = {}) {
  const address = email || await readSignInEmail(request);
  const ip = await trustedRequestIp(request?.headers);
  return consumeSignInLimit(store, { email: address, ip, secret, now });
}

export function emailLooksValid(value) {
  const email = normalizeEmail(value);
  if (email.length < 3 || email.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function createMemoryLimitStore() {
  const rows = [];
  return {
    rows,
    async prune(cutoffMs) {
      for (let i = rows.length - 1; i >= 0; i -= 1) if (rows[i].at <= cutoffMs) rows.splice(i, 1);
    },
    async count(kind, hash, cutoffMs) {
      return rows.filter((row) => row.kind === kind && row.hash === hash && row.at > cutoffMs).length;
    },
    async insert(kind, hash, at) {
      rows.push({ kind, hash, at });
    },
  };
}

export async function consumeSignInLimit(store, { email, ip, now = Date.now(), secret, windowMs = SEND_LINK_WINDOW_MS, emailLimit = SEND_LINK_EMAIL_LIMIT, ipLimit = SEND_LINK_IP_LIMIT }) {
  if (!ip || !secret) return { ok: false, reason: "ip" };
  const cutoff = now - windowMs;
  await store.prune(cutoff);
  const ipHash = limitSubjectHash(secret, "ip", ip);
  if (await store.count("ip", ipHash, cutoff) >= ipLimit) return { ok: false, reason: "ip" };
  const emailHash = limitSubjectHash(secret, "email", normalizeEmail(email));
  if (await store.count("email", emailHash, cutoff) >= emailLimit) return { ok: false, reason: "email" };
  await store.insert("ip", ipHash, now);
  await store.insert("email", emailHash, now);
  return { ok: true };
}

export function signUnsubscribe(secret, userId, exp) {
  const body = String(userId) + "." + String(exp);
  const sig = createHmac("sha256", String(secret)).update("unsubscribe:" + body).digest("base64url");
  return body + "." + sig;
}

export function readUnsubscribe(secret, token, now = Date.now()) {
  if (!secret || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  const expected = createHmac("sha256", String(secret)).update("unsubscribe:" + userId + "." + exp).digest("base64url");
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  if (!/^\d+$/.test(exp) || Number(exp) < now) return null;
  if (!userId) return null;
  return userId;
}

export function unsubscribeUrl(origin, secret, userId, now = Date.now()) {
  const exp = now + 365 * 24 * 60 * 60 * 1000;
  const token = signUnsubscribe(secret, userId, exp);
  return String(origin || "").replace(/\/$/, "") + "/api/unsubscribe?t=" + encodeURIComponent(token);
}
