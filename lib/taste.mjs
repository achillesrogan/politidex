import { createHmac, timingSafeEqual } from "node:crypto";

// Anonymous deep-record meter. The cookie stores a version and short hashes.
// It does not store an email address, an IP address, or an FEC identifier.
// The gate is off unless POLITIDEX_DEEP_GATE=1 and the auth and cookie secrets exist.

export const TASTE_COOKIE = "px_taste";
export const TASTE_LIMIT = 3;
export const DEEP_GATE_FLAG = "POLITIDEX_DEEP_GATE";
export const DEEP_DENIED = { error: "sign-in required" };

const ipBuckets = new Map();

export function deepGateEnabled(env) {
  const source = env || {};
  if (source[DEEP_GATE_FLAG] !== "1") return false;
  if (!source.TASTE_COOKIE_SECRET || !source.AUTH_SECRET || !source.DATABASE_URL) return false;
  return true;
}

export function trustedIp(headers) {
  const value = typeof headers?.get === "function" ? headers.get("x-real-ip") : headers?.["x-real-ip"];
  if (typeof value !== "string") return null;
  const ip = value.trim();
  if (!ip || ip.includes(",") || ip.length > 80) return null;
  return ip;
}

export function slugHash(secret, slug) {
  return createHmac("sha256", String(secret)).update("entry:" + String(slug)).digest("hex").slice(0, 16);
}

function mac(secret, body) {
  return createHmac("sha256", String(secret)).update(body).digest("base64url");
}

export function signTaste(secret, hashes) {
  const body = Buffer.from(JSON.stringify({ v: 1, h: hashes }), "utf8").toString("base64url");
  return body + "." + mac(secret, body);
}

export function readTaste(secret, token) {
  if (!secret || typeof token !== "string") return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = mac(secret, body);
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!parsed || Object.keys(parsed).sort().join(",") !== "h,v" || parsed.v !== 1 || !Array.isArray(parsed.h)) return null;
    if (parsed.h.length > TASTE_LIMIT) return null;
    if (!parsed.h.every((item) => typeof item === "string" && /^[0-9a-f]{16}$/.test(item))) return null;
    return parsed.h;
  } catch {
    return null;
  }
}

function unique(list) {
  const out = [];
  for (const item of list) if (!out.includes(item)) out.push(item);
  return out;
}

export function gateResult({ env, signedIn, cookie, slug, ip, ipHashes }) {
  if (!deepGateEnabled(env)) return { allow: true, cookie: null, ipHashes: null };
  if (signedIn) return { allow: true, cookie: null, ipHashes: null };
  const secret = env.TASTE_COOKIE_SECRET;
  const hash = slugHash(secret, slug);
  const parsed = cookie ? readTaste(secret, cookie) : null;
  const tampered = Boolean(cookie) && !parsed;
  if ((tampered || !cookie) && !ip) return { allow: false, cookie: null, ipHashes: null };
  const seen = unique([...(parsed || []), ...((ip ? ipHashes : null) || [])]);
  if (!seen.includes(hash)) {
    if (seen.length >= TASTE_LIMIT) return { allow: false, cookie: null, ipHashes: seen };
    seen.push(hash);
  }
  return { allow: true, cookie: signTaste(secret, seen), ipHashes: ip ? seen : null };
}

export function ipViews(ip) {
  if (!ip) return null;
  return ipBuckets.get(ip) || [];
}

export function noteIpView(ip, hashes) {
  if (!ip || !hashes) return;
  ipBuckets.set(ip, hashes);
}

export function resetIpBuckets() {
  ipBuckets.clear();
}

export function deniedBody() {
  return { error: DEEP_DENIED.error };
}

export const DEEP_BODY_KEYS = ["bills", "givers", "career", "note", "stats", "maxima", "posts"];

export function hasDeepBody(body) {
  if (!body || typeof body !== "object") return false;
  return DEEP_BODY_KEYS.some((key) => Object.prototype.hasOwnProperty.call(body, key));
}
