// Per-address request limits for the deep record and the people catalog.
// The stored value is an HMAC of the platform client IP. The address is not stored.
// Rows expire on the next check for that kind. Sign-in rows are a different kind
// and are not deleted by this prune.
// A shared network uses one counter. The ceilings below are high enough that a
// household or a small office is not cut off, which also means one client on a
// campus address can send more requests before the rest of that network waits.

export const BOT_WINDOW_MS = 10 * 60 * 1000;
export const BOT_DEEP_LIMIT = 600;
export const BOT_PEOPLE_LIMIT = 600;
export const REQUEST_LIMIT_FLAG = "POLITIDEX_REQUEST_LIMITS";
export const BOT_DEEP_KIND = "bot-deep";
export const BOT_PEOPLE_KIND = "bot-people";
export const TEASER_CACHE_CONTROL = "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800";
export const BOT_DENIED = { error: "too many requests" };
export const BOT_UNAVAILABLE = { error: "unavailable" };

let memoryStore = null;

export function botLimitMode(env) {
  const source = env || {};
  if (source[REQUEST_LIMIT_FLAG] !== "1") return "idle";
  if (!source.AUTH_SECRET || !source.DATABASE_URL) return "misconfigured";
  return "db";
}

export function peopleLimitMode(env) {
  const source = env || {};
  if (source[REQUEST_LIMIT_FLAG] !== "1") return "idle";
  if (!source.AUTH_SECRET) return "misconfigured";
  return "memory";
}

export function limitAddress(ip) {
  const value = String(ip || "").trim().toLowerCase();
  if (!value) return "";
  const mapped = value.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) return mapped[1];
  if (!value.includes(":")) return value;
  const parts = expandIPv6(value);
  if (!parts) return value;
  return parts.slice(0, 4).join(":");
}

function expandIPv6(ip) {
  if (ip.split("::").length > 2) return null;
  const halves = ip.split("::");
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (ip.includes("::") && missing < 0) return null;
  const parts = ip.includes("::")
    ? head.concat(Array(missing).fill("0"), tail)
    : ip.split(":");
  if (parts.length !== 8) return null;
  const normalized = parts.map((part) => (/^[0-9a-f]{1,4}$/.test(part) ? part.replace(/^0+/, "") || "0" : null));
  return normalized.every(Boolean) ? normalized : null;
}

export function createBotMemoryStore() {
  const rows = [];
  return {
    rows,
    async prune(kind, cutoffMs) {
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (rows[i].kind === kind && rows[i].at <= cutoffMs) rows.splice(i, 1);
      }
    },
    async count(kind, hash, cutoffMs) {
      return rows.filter((row) => row.kind === kind && row.hash === hash && row.at > cutoffMs).length;
    },
    async insert(kind, hash, at) {
      rows.push({ kind, hash, at });
    },
  };
}

export function sharedBotMemory() {
  if (!memoryStore) memoryStore = createBotMemoryStore();
  return memoryStore;
}

async function hmacBytes(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return new Uint8Array(signature);
}

export async function botSubjectHash(secret, kind, value) {
  const derived = await hmacBytes(new TextEncoder().encode(String(secret)), "politidex-sign-in-limit");
  const digest = await hmacBytes(derived, kind + ":" + String(value));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function consumeBotLimit(store, { ip, secret, kind, now = Date.now(), windowMs = BOT_WINDOW_MS, limit }) {
  const subject = limitAddress(ip);
  if (!subject || !secret) return { ok: false, reason: "ip" };
  const cutoff = now - windowMs;
  await store.prune(kind, cutoff);
  const hash = await botSubjectHash(secret, kind, subject);
  if (await store.count(kind, hash, cutoff) >= limit) return { ok: false, reason: "limit" };
  await store.insert(kind, hash, now);
  return { ok: true };
}

export async function enforceBotLimit({ mode, env, ip, store, kind, limit, now, signedIn = false }) {
  if (mode === "idle") return { status: 200, body: null };
  if (mode === "misconfigured") return { status: 503, body: BOT_UNAVAILABLE };
  if (signedIn) return { status: 200, body: null };
  try {
    const decision = await consumeBotLimit(store, {
      ip,
      secret: env && env.AUTH_SECRET,
      kind,
      limit,
      now,
    });
    if (decision.ok) return { status: 200, body: null };
    if (decision.reason === "limit") return { status: 429, body: BOT_DENIED };
    return { status: 503, body: BOT_UNAVAILABLE };
  } catch {
    return { status: 503, body: BOT_UNAVAILABLE };
  }
}

export function teaserCacheRoutes() {
  const header = { key: "Cache-Control", value: TEASER_CACHE_CONTROL };
  return [
    { source: "/", headers: [header] },
    { source: "/people", headers: [header] },
    { source: "/p/:slug", headers: [header] },
    { source: "/api/entry/:slug", headers: [header] },
  ];
}
