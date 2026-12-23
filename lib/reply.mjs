import { createHash, randomBytes, randomUUID } from "node:crypto";
import { emailFrom, emailLooksValid, limitSubjectHash, normalizeEmail } from "./auth-account.mjs";
import { limitAddress } from "./bot-limit.mjs";
import { SOURCE_LINK_ERROR, correctionSourceUrl } from "./correction-source.mjs";
import { appendFollowUp, publicCorrectionView } from "./corrections.mjs";

export const REPLY_FLAG = "POLITIDEX_RIGHT_OF_REPLY";
export const TURNSTILE_ACTION = "reply";
export const REPLY_WINDOW_MS = 60 * 60 * 1000;
export const REPLY_EMAIL_LIMIT = 5;
export const REPLY_IP_LIMIT = 20;
export const VERIFY_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const TURNSTILE_HOSTS = Object.freeze(["politidex.icu", "www.politidex.icu"]);

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

function filled(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function replyFlagOn(env) {
  return (env || {})[REPLY_FLAG] === "1";
}

export function replyFormReady(env) {
  const source = env || {};
  return replyFlagOn(source)
    && filled(source.TURNSTILE_SITE_KEY)
    && filled(source.TURNSTILE_SECRET_KEY)
    && filled(source.DATABASE_URL)
    && filled(source.AUTH_SECRET)
    && filled(source.AUTH_RESEND_KEY);
}

export function replyPublicReady(env) {
  const source = env || {};
  return replyFlagOn(source) && filled(source.DATABASE_URL);
}

export function turnstileHostnames(env) {
  const source = env || {};
  const hosts = new Set(TURNSTILE_HOSTS);
  const production = source.NODE_ENV === "production" || source.VERCEL_ENV === "production";
  if (!production) {
    for (const host of LOCAL_HOSTS) hosts.add(host);
  }
  return hosts;
}

export function correctionPage(value) {
  const raw = String(value || "").trim();
  let path = raw;
  if (/^https:\/\//i.test(raw)) {
    let url;
    try { url = new URL(raw); } catch { return null; }
    if (url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (host !== "politidex.icu" && host !== "www.politidex.icu") return null;
    path = url.pathname;
  }
  if (!path.startsWith("/") || path.includes("..") || path.includes("//") || path.length > 200) return null;
  if (!/^\/[a-z0-9][a-z0-9/_-]*$/i.test(path)) return null;
  return path;
}

export function correctionSource(value) {
  return correctionSourceUrl(value);
}

export { SOURCE_LINK_ERROR };

export function correctionStatement(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length < 20 || text.length > 4000) return null;
  return text;
}

export function reviewText(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length < 1 || text.length > 2000) return null;
  return text;
}

export function reviewerAllowed(env, email) {
  const list = String((env || {}).POLITIDEX_REVIEWER_EMAILS || "")
    .split(",")
    .map((item) => normalizeEmail(item))
    .filter(Boolean);
  return list.includes(normalizeEmail(email));
}

export function tokenHash(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

export function formatDay(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const match = String(value || "").match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : "";
}

export function publishedView(entry) {
  if (!entry) return null;
  const view = publicCorrectionView({
    date: entry.date,
    page: entry.page,
    was: entry.was,
    now: entry.now,
    source: entry.source,
    status: entry.status,
    amendments: entry.amendments,
    id: entry.id,
  });
  if (!view) {
    return {
      date: entry.date,
      page: entry.page,
      was: entry.was,
      now: entry.now,
      source: entry.source,
    };
  }
  return view;
}

export function createMemoryReplyStore() {
  const limits = [];
  const submissions = [];
  const published = [];
  return {
    limits,
    submissions,
    published,
    async pruneLimits(cutoffMs) {
      for (let i = limits.length - 1; i >= 0; i -= 1) {
        if (limits[i].at <= cutoffMs) limits.splice(i, 1);
      }
    },
    async countLimit(kind, hash, cutoffMs) {
      return limits.filter((row) => row.kind === kind && row.hash === hash && row.at > cutoffMs).length;
    },
    async insertLimit(kind, hash, at) {
      limits.push({ kind, hash, at });
    },
    async insertSubmission(row) {
      submissions.push({ ...row });
    },
    async deleteSubmission(id) {
      const index = submissions.findIndex((row) => row.id === id);
      if (index >= 0) submissions.splice(index, 1);
    },
    async findByTokenHash(hash) {
      return submissions.find((row) => row.status === "pending_email" && row.verifyTokenHash === hash) || null;
    },
    async pruneUnconfirmed(nowMs) {
      const cutoff = Number(nowMs);
      for (let i = submissions.length - 1; i >= 0; i -= 1) {
        const row = submissions[i];
        if (row.status === "pending_email" && Date.parse(row.verifyExpires) <= cutoff) submissions.splice(i, 1);
      }
    },
    async markVerified(id, at) {
      const row = submissions.find((item) => item.id === id && item.status === "pending_email");
      if (!row) return false;
      row.status = "pending_review";
      row.verifiedAt = at;
      row.verifyTokenHash = null;
      row.verifyExpires = null;
      return true;
    },
    async listPending(nowMs = Date.now()) {
      await this.pruneUnconfirmed(nowMs);
      return submissions
        .filter((row) => row.status === "pending_review")
        .map((row) => ({
          id: row.id,
          page: row.page,
          statement: row.statement,
          source: row.sourceUrl,
          email: row.email,
          verifiedAt: row.verifiedAt,
        }));
    },
    async acceptSubmission({ id, was, nowText, reviewedAt }) {
      const row = submissions.find((item) => item.id === id && item.status === "pending_review");
      if (!row) return null;
      const entry = publishedView({
        date: formatDay(reviewedAt),
        page: row.page,
        was,
        now: nowText,
        source: row.sourceUrl,
      });
      published.push({ id: row.id, status: "accepted", amendments: [], ...entry });
      row.status = "accepted";
      row.reviewedAt = reviewedAt;
      row.email = "";
      row.statement = "";
      row.emailHash = "";
      return entry;
    },
    async removeSubmission(id) {
      const index = submissions.findIndex((row) => row.id === id && row.status !== "accepted");
      if (index < 0) return false;
      submissions.splice(index, 1);
      return true;
    },
    async rejectSubmission(id, reviewedAt) {
      const row = submissions.find((item) => item.id === id && item.status === "pending_review");
      if (!row) return false;
      row.status = "rejected";
      row.reviewedAt = reviewedAt;
      row.email = "";
      row.statement = "";
      row.emailHash = "";
      return true;
    },
    async listPublic(nowMs = Date.now()) {
      await this.pruneUnconfirmed(nowMs);
      return published.map((entry) => publishedView(entry));
    },
    async appendPublicNote(id, note) {
      const index = published.findIndex((entry) => entry.id === id);
      if (index < 0) return null;
      const next = appendFollowUp(published[index], note);
      if (!next) return null;
      published[index] = { ...published[index], ...next };
      return publishedView(published[index]);
    },
  };
}

async function consumeReplyLimit(store, { email, ip, secret, now }) {
  const cutoff = now - REPLY_WINDOW_MS;
  await store.pruneLimits(cutoff);
  const emailHash = limitSubjectHash(secret, "reply-email", email);
  const ipHash = limitSubjectHash(secret, "reply-ip", ip);
  if (await store.countLimit("reply-email", emailHash, cutoff) >= REPLY_EMAIL_LIMIT) return { ok: false };
  if (await store.countLimit("reply-ip", ipHash, cutoff) >= REPLY_IP_LIMIT) return { ok: false };
  await store.insertLimit("reply-email", emailHash, now);
  await store.insertLimit("reply-ip", ipHash, now);
  return { ok: true };
}

export async function verifyTurnstileToken({ secret, token, remoteip, hostname, env, fetchImpl = fetch }) {
  if (typeof token !== "string" || token.length === 0 || token.length > 2048) return false;
  if (!filled(secret)) return false;
  const allowed = turnstileHostnames(env);
  if (!hostname || !allowed.has(hostname)) return false;
  let result;
  try {
    const response = await fetchImpl("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        secret: String(secret).trim(),
        response: token,
        remoteip: remoteip || "",
      }),
    });
    if (!response.ok) return false;
    result = await response.json();
  } catch {
    return false;
  }
  return Boolean(result && result.success === true && result.action === TURNSTILE_ACTION && allowed.has(result.hostname));
}

export async function sendReplyMail({ env, to, url, fetchImpl = fetch }) {
  const key = env && env.AUTH_RESEND_KEY;
  if (!filled(key) || !emailLooksValid(to) || typeof url !== "string" || !url.startsWith("https://")) return { ok: false };
  const response = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + String(key).trim(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: emailFrom(env),
      to,
      subject: "Confirm a Politidex correction",
      text: "Confirm this correction:\n\n" + url + "\n\nThe link works for 24 hours. If you did not ask for this, you can ignore it. Nothing is published until a person accepts it.",
    }),
  });
  return { ok: Boolean(response && response.ok) };
}

export async function submitReply({
  env,
  input,
  ip,
  hostname,
  store,
  now = Date.now(),
  verifyTurnstile,
  sendMail,
  origin,
  randomToken = () => randomBytes(32).toString("base64url"),
}) {
  if (!replyFormReady(env) || !store) return { ok: false, reason: "inert" };
  if (typeof store.pruneUnconfirmed === "function") await store.pruneUnconfirmed(now);
  const email = normalizeEmail(input && input.email);
  const page = correctionPage(input && input.page);
  const statement = correctionStatement(input && input.statement);
  const sourceUrl = correctionSource(input && input.sourceUrl);
  if (!emailLooksValid(email) || !page || !statement) return { ok: false, reason: "invalid" };
  if (!sourceUrl) return { ok: false, reason: "source", error: SOURCE_LINK_ERROR };
  const address = limitAddress(ip);
  if (!address) return { ok: false, reason: "ip" };
  const passed = await verifyTurnstile({
    secret: env.TURNSTILE_SECRET_KEY,
    token: input && input.token,
    remoteip: address,
    hostname,
    env,
  });
  if (!passed) return { ok: false, reason: "turnstile" };
  const limited = await consumeReplyLimit(store, { email, ip: address, secret: env.AUTH_SECRET, now });
  if (!limited.ok) return { ok: false, reason: "limit" };
  const token = randomToken();
  const id = randomUUID();
  await store.insertSubmission({
    id,
    status: "pending_email",
    page,
    statement,
    sourceUrl,
    email,
    emailHash: limitSubjectHash(env.AUTH_SECRET, "reply-email", email),
    verifyTokenHash: tokenHash(token),
    verifyExpires: new Date(now + VERIFY_MAX_AGE_MS).toISOString(),
    createdAt: new Date(now).toISOString(),
    verifiedAt: null,
    reviewedAt: null,
  });
  const link = String(origin || "https://www.politidex.icu").replace(/\/$/, "") + "/reply/verify?token=" + encodeURIComponent(token);
  let sent = false;
  try {
    const mail = await sendMail({ env, to: email, url: link });
    sent = Boolean(mail && mail.ok);
  } catch {
    sent = false;
  }
  if (!sent) {
    await store.deleteSubmission(id);
    return { ok: false, reason: "mail" };
  }
  return { ok: true, id };
}

export async function confirmReply({ store, token, now = Date.now() }) {
  if (!store || typeof token !== "string" || token.length < 20 || token.length > 200) return { ok: false };
  if (typeof store.pruneUnconfirmed === "function") await store.pruneUnconfirmed(now);
  const row = await store.findByTokenHash(tokenHash(token));
  if (!row || Date.parse(row.verifyExpires) <= now) return { ok: false };
  return { ok: await store.markVerified(row.id, new Date(now).toISOString()) };
}

export async function acceptReply({ env, reviewerEmail, id, was, nowText, store, now = Date.now() }) {
  if (!replyFlagOn(env) || !store) return { ok: false, reason: "inert" };
  if (!reviewerAllowed(env, reviewerEmail)) return { ok: false, reason: "reviewer" };
  const wasText = reviewText(was);
  const nextText = reviewText(nowText);
  if (!wasText || !nextText) return { ok: false, reason: "invalid" };
  const entry = await store.acceptSubmission({
    id,
    was: wasText,
    nowText: nextText,
    reviewedAt: new Date(now).toISOString(),
  });
  if (!entry) return { ok: false, reason: "missing" };
  return { ok: true, entry: publishedView(entry) };
}

export async function deleteReply({ env, reviewerEmail, id, store }) {
  if (!replyFlagOn(env) || !store) return { ok: false, reason: "inert" };
  if (!reviewerAllowed(env, reviewerEmail)) return { ok: false, reason: "reviewer" };
  const removed = await store.removeSubmission(id);
  return removed ? { ok: true } : { ok: false, reason: "missing" };
}

export async function rejectReply({ env, reviewerEmail, id, store, now = Date.now() }) {
  if (!replyFlagOn(env) || !store) return { ok: false, reason: "inert" };
  if (!reviewerAllowed(env, reviewerEmail)) return { ok: false, reason: "reviewer" };
  const removed = await store.rejectSubmission(id, new Date(now).toISOString());
  return removed ? { ok: true } : { ok: false, reason: "missing" };
}
