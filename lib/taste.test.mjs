import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DEEP_BODY_KEYS, TASTE_IP_LIMIT, TASTE_LIMIT, deepGateEnabled, deepGateMode, deniedBody, gateResult, hasDeepBody, readTaste, signTaste, slugHash, tasteIpHash, trustedIp, unavailableBody } from "./taste.mjs";
import { TASTE_INSERT_SQL, newTasteHashes, writeTasteRows } from "./accounts-db.mjs";
import { profileDeepLeak } from "../scripts/check-rendered.mjs";

const env = {
  POLITIDEX_DEEP_GATE: "1",
  TASTE_COOKIE_SECRET: "cookie-secret",
  AUTH_SECRET: "auth-secret",
  DATABASE_URL: "db",
};

function open(state, slug, ip) {
  const result = gateResult({
    env,
    signedIn: false,
    cookie: state.cookie,
    slug,
    ip,
    ipHashes: state.ipHashes,
  });
  if (result.allow && result.cookie) state.cookie = result.cookie;
  if (result.ipHashes) state.ipHashes = result.ipHashes;
  return result;
}

test("the meter allows three records and refuses the fourth", () => {
  const state = { cookie: null, ipHashes: [] };
  assert.equal(open(state, "one", "203.0.113.8").allow, true);
  assert.equal(open(state, "two", "203.0.113.8").allow, true);
  assert.equal(open(state, "three", "203.0.113.8").allow, true);
  assert.equal(open(state, "two", "203.0.113.8").allow, true);
  assert.equal(open(state, "four", "203.0.113.8").allow, false);
  assert.equal(TASTE_LIMIT, 3);
});

test("a signed-in session is not metered and the flag defaults off", () => {
  assert.equal(deepGateEnabled({}), false);
  assert.equal(deepGateMode({ POLITIDEX_DEEP_GATE: "1" }), "misconfigured");
  assert.equal(deepGateEnabled({ POLITIDEX_DEEP_GATE: "1" }), false);
  assert.equal(gateResult({ env: { POLITIDEX_DEEP_GATE: "1" }, signedIn: false, cookie: null, slug: "one", ip: "203.0.113.8", ipHashes: [] }).status, 503);
  assert.equal(hasDeepBody(unavailableBody()), false);
  assert.equal(deepGateEnabled(env), true);
  const openGate = gateResult({ env: {}, signedIn: false, cookie: null, slug: "one", ip: null, ipHashes: null });
  assert.equal(openGate.allow, true);
  const signed = gateResult({ env, signedIn: true, cookie: null, slug: "four", ip: null, ipHashes: ["a".repeat(16), "b".repeat(16), "c".repeat(16)] });
  assert.equal(signed.allow, true);
  assert.equal(signed.cookie, null);
});

test("a tampered cookie is rejected and a cleared cookie uses the IP bucket", () => {
  const state = { cookie: null, ipHashes: [] };
  open(state, "one", "203.0.113.9");
  open(state, "two", "203.0.113.9");
  open(state, "three", "203.0.113.9");
  const cleared = gateResult({ env, signedIn: false, cookie: null, slug: "four", ip: "203.0.113.9", ipHashes: state.ipHashes });
  assert.equal(cleared.allow, true);
  const full = Array.from({ length: TASTE_IP_LIMIT }, (_, i) => i.toString(16).padStart(16, "0"));
  const blocked = gateResult({ env, signedIn: false, cookie: null, slug: "five", ip: "203.0.113.9", ipHashes: full });
  assert.equal(blocked.allow, false);
  const flipped = state.cookie.slice(0, -1) + (state.cookie.endsWith("a") ? "b" : "a");
  assert.equal(readTaste(env.TASTE_COOKIE_SECRET, flipped), null);
  const tampered = gateResult({ env, signedIn: false, cookie: flipped, slug: "four", ip: null, ipHashes: null });
  assert.equal(tampered.allow, false);
  const hashed = tasteIpHash(env.TASTE_COOKIE_SECRET, "203.0.113.9");
  assert.equal(hashed.includes("203.0.113.9"), false);
  const noIp = gateResult({ env, signedIn: false, cookie: null, slug: "one", ip: null, ipHashes: null });
  assert.equal(noIp.allow, false);
});

test("the cookie and the 401 body hold no deep record and no identity", () => {
  const result = gateResult({ env, signedIn: false, cookie: null, slug: "ada-example", ip: "203.0.113.10", ipHashes: [] });
  const decoded = JSON.parse(Buffer.from(result.cookie.split(".")[0], "base64url").toString("utf8"));
  assert.deepEqual(Object.keys(decoded).sort(), ["h", "v"]);
  assert.equal(JSON.stringify(decoded).includes("ada-example"), false);
  assert.equal(JSON.stringify(decoded).includes("203.0.113.10"), false);
  assert.equal(JSON.stringify(decoded).includes("@"), false);
  assert.equal(/C[0-9]{8}/.test(JSON.stringify(decoded)), false);
  assert.equal(decoded.h[0], slugHash(env.TASTE_COOKIE_SECRET, "ada-example"));
  const body = deniedBody();
  assert.equal(body.error, "sign-in required");
  assert.equal(hasDeepBody(body), false);
  for (const key of DEEP_BODY_KEYS) assert.equal(Object.hasOwn(body, key), false);
  const forged = signTaste(env.TASTE_COOKIE_SECRET, [slugHash(env.TASTE_COOKIE_SECRET, "ada-example")]);
  assert.equal(readTaste("other-secret", forged), null);
});

test("a repeat visit writes only the new entry and leaves older times alone", async () => {
  const calls = [];
  const db = {
    async query(sql, params) {
      calls.push({ sql, params });
      return { rows: [] };
    },
  };
  const fresh = await writeTasteRows(db, "ip-hash", ["kept", "opened"], ["kept"]);
  assert.deepEqual(fresh, ["opened"]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].sql, TASTE_INSERT_SQL);
  assert.deepEqual(calls[0].params, ["ip-hash", "opened"]);
  assert.equal(TASTE_INSERT_SQL.includes("do update"), false);
  assert.deepEqual(newTasteHashes(["kept"], ["kept"]), []);
  const privacy = readFileSync(new URL("../app/(site)/privacy/page.tsx", import.meta.url), "utf8");
  assert.match(privacy, /30 days after that entry was opened/);
  assert.match(privacy, /does not change the time on the older rows/);
});

test("the trusted IP is x-real-ip and profile HTML cannot contain a deep panel", () => {
  const headers = { get(name) { return name === "x-forwarded-for" ? "198.51.100.1" : name === "x-real-ip" ? "203.0.113.4" : null; } };
  assert.equal(trustedIp(headers), "203.0.113.4");
  assert.equal(trustedIp({ get() { return null; }, "x-forwarded-for": "198.51.100.1" }), null);
  assert.equal(trustedIp({ get(name) { return name === "x-real-ip" ? "203.0.113.4, 10.0.0.1" : null; } }), null);
  assert.deepEqual(profileDeepLeak('<section id="panel-bills"></section>'), ['id="panel-bills"']);
  assert.deepEqual(profileDeepLeak("<p>Terms served</p>"), []);
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /politidex-viewed-v3/);
  assert.match(sw, /pathname\.startsWith\("\/api\/"\)/);
  assert.match(sw, /\/api\/entry\//);
  const example = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
  assert.match(example, /^TASTE_COOKIE_SECRET=$/m);
  assert.match(example, /^POLITIDEX_DEEP_GATE=$/m);
});
