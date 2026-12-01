// Send-link rate limit. In memory, per server instance.
// It resets when the process restarts and is not shared across instances.
// 5 requests per email address per 60 minutes.
// 20 requests per IP address per 60 minutes.
// Each check drops entries older than that window. A restart clears the rest.
// The limit is not shared across servers.
// A missing or unusable IP shares the bucket "unknown".
// The login action counts a request before Auth.js sends the link.
// POST /api/auth/signin/resend counts a direct request the same way.
// Those two paths do not both run for one submission.

export const MAGIC_LINK_MAX_AGE_SECONDS = 15 * 60;
export const SEND_LINK_WINDOW_MS = 60 * 60 * 1000;
export const SEND_LINK_EMAIL_LIMIT = 5;
export const SEND_LINK_IP_LIMIT = 20;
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

export function signInReady(env) {
  const source = env || {};
  return sessionReady(source) && Boolean(source.AUTH_RESEND_KEY);
}

export function accountDestination(session) {
  const email = session && session.user && session.user.email;
  if (!email) return "/login";
  return null;
}

export function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

export function emailLooksValid(value) {
  const email = normalizeEmail(value);
  if (email.length < 3 || email.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function clientIp(forwardedFor) {
  const first = String(forwardedFor || "").split(",")[0].trim();
  if (!first || first.length > 80) return "unknown";
  return first;
}

export function createSendLinkLimiter(options = {}) {
  const windowMs = options.windowMs || SEND_LINK_WINDOW_MS;
  const emailLimit = options.emailLimit || SEND_LINK_EMAIL_LIMIT;
  const ipLimit = options.ipLimit || SEND_LINK_IP_LIMIT;
  const hits = new Map();
  function prune(now) {
    for (const [key, times] of hits) {
      const fresh = times.filter((time) => now - time < windowMs);
      if (fresh.length) hits.set(key, fresh);
      else hits.delete(key);
    }
  }
  function allow(key, limit, now) {
    const prev = hits.get(key) || [];
    if (prev.length >= limit) return false;
    prev.push(now);
    hits.set(key, prev);
    return true;
  }
  return {
    check({ email, ip, now = Date.now() }) {
      prune(now);
      const emailOk = allow("e:" + normalizeEmail(email), emailLimit, now);
      const ipOk = allow("i:" + (ip || "unknown"), ipLimit, now);
      return { ok: emailOk && ipOk };
    },
    size() {
      return hits.size;
    },
  };
}

export const sendLinkLimiter = createSendLinkLimiter();
