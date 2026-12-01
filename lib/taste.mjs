import { createHmac, timingSafeEqual } from "node:crypto";

// Anonymous deep-record meter. The cookie stores a version and short hashes.
// It does not store an email address, an IP address, or an FEC identifier.
// The gate is off unless POLITIDEX_DEEP_GATE=1 and the auth and cookie secrets exist.

export const TASTE_COOKIE = "px_taste";
export const TASTE_LIMIT = 3;
export const TASTE_IP_LIMIT = 60;
export const TASTE_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
export const DEEP_GATE_FLAG = "POLITIDEX_DEEP_GATE";
export const DEEP_DENIED = { error: "sign-in required" };
export const DEEP_UNAVAILABLE = { error: "sign-in is not available yet" };

// A shared network (NAT, campus) uses one IP allowance. 60 is larger than the
// 3-entry browser meter so one address does not block everyone. Clearing the
// cookie can open more records until that network allowance is full.

export function deepGateMode(env) {
  const source = env || {};
  if (source[DEEP_GATE_FLAG] !== "1") return "off";
  if (!source.TASTE_COOKIE_SECRET || !source.AUTH_SECRET || !source.DATABASE_URL) return "misconfigured";
  return "on";
}

export function deepGateEnabled(env) {
  return deepGateMode(env) === "on";
}

export function tasteIpHash(secret, ip) {
  const key = createHmac("sha256", String(secret)).update("politidex-taste-ip").digest();
  return createHmac("sha256", key).update(String(ip)).digest("hex");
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

export function gateResult({ env, signedIn, cookie, slug, ip, ipHashes, ipLimit = TASTE_IP_LIMIT }) {
  const mode = deepGateMode(env);
  if (mode === "off") return { status: 200, allow: true, cookie: null, ipHashes: null };
  if (mode === "misconfigured") return { status: 503, allow: false, cookie: null, ipHashes: null };
  if (signedIn) return { status: 200, allow: true, cookie: null, ipHashes: null };
  const secret = env.TASTE_COOKIE_SECRET;
  const hash = slugHash(secret, slug);
  const parsed = cookie ? readTaste(secret, cookie) : null;
  const tampered = Boolean(cookie) && !parsed;
  const ipList = ip ? (ipHashes || []).slice() : null;
  if ((tampered || !cookie) && !ip) return { status: 401, allow: false, cookie: null, ipHashes: null };
  if (!parsed) {
    if (!ipList.includes(hash)) {
      if (ipList.length >= ipLimit) return { status: 401, allow: false, cookie: null, ipHashes: ipList };
      ipList.push(hash);
    }
    return { status: 200, allow: true, cookie: signTaste(secret, [hash]), ipHashes: ipList };
  }
  if (parsed.includes(hash)) return { status: 200, allow: true, cookie: null, ipHashes: ipList };
  if (parsed.length >= TASTE_LIMIT) return { status: 401, allow: false, cookie: null, ipHashes: ipList };
  if (ipList && !ipList.includes(hash) && ipList.length >= ipLimit) return { status: 401, allow: false, cookie: null, ipHashes: ipList };
  const nextCookie = parsed.concat(hash);
  if (ipList && !ipList.includes(hash)) ipList.push(hash);
  return { status: 200, allow: true, cookie: signTaste(secret, nextCookie), ipHashes: ipList };
}

export function deniedBody() {
  return { error: DEEP_DENIED.error };
}

export function unavailableBody() {
  return { error: DEEP_UNAVAILABLE.error };
}

export const DEEP_BODY_KEYS = ["bills", "givers", "career", "note", "stats", "maxima", "posts"];

export function hasDeepBody(body) {
  if (!body || typeof body !== "object") return false;
  return DEEP_BODY_KEYS.some((key) => Object.prototype.hasOwnProperty.call(body, key));
}
