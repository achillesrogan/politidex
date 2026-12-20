import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { limitSubjectHash } from "./auth-account.mjs";
import { consumeDbBotLimit, dbBotStore } from "./accounts-db.mjs";
import { hasDeepBody } from "./taste.mjs";
import {
  BOT_DEEP_KIND,
  BOT_DEEP_LIMIT,
  BOT_DENIED,
  BOT_PEOPLE_KIND,
  BOT_PEOPLE_LIMIT,
  BOT_UNAVAILABLE,
  BOT_WINDOW_MS,
  TEASER_CACHE_CONTROL,
  botSubjectHash,
  botLimitMode,
  consumeBotLimit,
  limitAddress,
  createBotMemoryStore,
  enforceBotLimit,
  peopleLimitMode,
  teaserCacheRoutes,
} from "./bot-limit.mjs";

const SECRET = "test-secret";
const IP = "203.0.113.10";

test("request limits stay off until the flag is 1", async () => {
  const offEnv = { AUTH_SECRET: SECRET, DATABASE_URL: "set" };
  assert.equal(botLimitMode(offEnv), "idle");
  assert.equal(peopleLimitMode(offEnv), "idle");
  assert.equal(botLimitMode({ POLITIDEX_REQUEST_LIMITS: "1" }), "misconfigured");
  assert.equal(botLimitMode({ POLITIDEX_REQUEST_LIMITS: "1", AUTH_SECRET: SECRET }), "misconfigured");
  assert.equal(peopleLimitMode({ POLITIDEX_REQUEST_LIMITS: "1" }), "misconfigured");
  const onEnv = { POLITIDEX_REQUEST_LIMITS: "1", AUTH_SECRET: SECRET, DATABASE_URL: "set" };
  assert.equal(botLimitMode(onEnv), "db");
  assert.equal(peopleLimitMode({ POLITIDEX_REQUEST_LIMITS: "1", AUTH_SECRET: SECRET }), "memory");
  const store = createBotMemoryStore();
  const off = await enforceBotLimit({ mode: botLimitMode(offEnv), env: offEnv, ip: null, store, kind: BOT_DEEP_KIND, limit: 1 });
  assert.equal(off.status, 200);
  assert.equal(store.rows.length, 0);
  const missing = await enforceBotLimit({
    mode: botLimitMode({ POLITIDEX_REQUEST_LIMITS: "1", AUTH_SECRET: SECRET }),
    env: { POLITIDEX_REQUEST_LIMITS: "1", AUTH_SECRET: SECRET },
    ip: IP,
    store,
    kind: BOT_DEEP_KIND,
    limit: 1,
  });
  assert.equal(missing.status, 503);
  assert.equal(hasDeepBody(missing.body), false);
  assert.equal(store.rows.length, 0);
  const open = await enforceBotLimit({ mode: "db", env: onEnv, ip: IP, store, kind: BOT_DEEP_KIND, limit: BOT_DEEP_LIMIT });
  assert.equal(open.status, 200);
  assert.equal(store.rows.length, 1);
  const signedIn = await enforceBotLimit({ mode: "db", env: onEnv, ip: null, store, kind: BOT_DEEP_KIND, limit: 1, signedIn: true });
  assert.equal(signedIn.status, 200);
  assert.equal(store.rows.length, 1);
  const closed = await enforceBotLimit({ mode: "db", env: onEnv, ip: null, store, kind: BOT_DEEP_KIND, limit: BOT_DEEP_LIMIT });
  assert.equal(closed.status, 503);
  assert.deepEqual(closed.body, BOT_UNAVAILABLE);
  assert.equal(hasDeepBody(closed.body), false);
});

test("a shared address can browse, then the next request is refused", async () => {
  assert.equal(BOT_DEEP_LIMIT, 600);
  assert.ok(BOT_PEOPLE_LIMIT >= 600);
  const store = createBotMemoryStore();
  for (let i = 0; i < 30; i += 1) {
    const decision = await consumeBotLimit(store, { ip: IP, secret: SECRET, kind: BOT_PEOPLE_KIND, limit: BOT_PEOPLE_LIMIT });
    assert.equal(decision.ok, true);
  }
  const limited = await enforceBotLimit({
    mode: "memory",
    env: { AUTH_SECRET: SECRET },
    ip: IP,
    store,
    kind: BOT_DEEP_KIND,
    limit: 2,
  });
  assert.equal(limited.status, 200);
  const again = await enforceBotLimit({
    mode: "memory",
    env: { AUTH_SECRET: SECRET },
    ip: IP,
    store,
    kind: BOT_DEEP_KIND,
    limit: 2,
  });
  assert.equal(again.status, 200);
  const blocked = await enforceBotLimit({
    mode: "memory",
    env: { AUTH_SECRET: SECRET },
    ip: IP,
    store,
    kind: BOT_DEEP_KIND,
    limit: 2,
  });
  assert.equal(blocked.status, 429);
  assert.deepEqual(blocked.body, BOT_DENIED);
  assert.equal(hasDeepBody(blocked.body), false);
});

test("expired rows are removed by kind and the stored value is not the address", async () => {
  const now = 1_700_000_000_000;
  const store = createBotMemoryStore();
  await store.insert("ip", "sign-in-hash", now - BOT_WINDOW_MS);
  await store.insert("email", "email-hash", now - BOT_WINDOW_MS);
  await store.insert(BOT_DEEP_KIND, "old-bot", now - BOT_WINDOW_MS);
  const decision = await consumeBotLimit(store, { ip: IP, secret: SECRET, kind: BOT_DEEP_KIND, limit: 5, now });
  assert.equal(decision.ok, true);
  assert.deepEqual(store.rows.map((row) => row.kind).sort(), ["bot-deep", "email", "ip"]);
  const fresh = store.rows.find((row) => row.kind === BOT_DEEP_KIND && row.hash !== "old-bot");
  assert.equal(fresh.hash, await botSubjectHash(SECRET, BOT_DEEP_KIND, IP));
  assert.equal(fresh.hash, limitSubjectHash(SECRET, BOT_DEEP_KIND, IP));
  assert.equal(fresh.hash.includes(IP), false);
  const later = now + BOT_WINDOW_MS;
  const again = await consumeBotLimit(store, { ip: IP, secret: SECRET, kind: BOT_DEEP_KIND, limit: 1, now: later });
  assert.equal(again.ok, true);
});

test("the database prune is limited to the bot kind and does not keep the address", async () => {
  const calls = [];
  const db = {
    async query(sql, params) {
      calls.push({ sql, params });
      return { rows: [{ n: 0 }] };
    },
  };
  const decision = await consumeBotLimit(dbBotStore(db), {
    ip: IP,
    secret: SECRET,
    kind: BOT_DEEP_KIND,
    limit: 2,
    now: 1_000_000,
  });
  assert.equal(decision.ok, true);
  assert.match(calls[0].sql, /delete from sign_in_limits where kind = \$1/);
  assert.equal(calls[0].params[0], BOT_DEEP_KIND);
  assert.equal(calls.some((call) => call.sql.startsWith("delete from sign_in_limits where requested_at")), false);
  assert.equal(JSON.stringify(calls).includes(IP), false);
});

test("a store error fails closed with no deep record", async () => {
  const store = {
    async prune() { throw new Error("db down"); },
    async count() { return 0; },
    async insert() {},
  };
  const result = await enforceBotLimit({
    mode: "db",
    env: { AUTH_SECRET: SECRET, DATABASE_URL: "set" },
    ip: IP,
    store,
    kind: BOT_DEEP_KIND,
    limit: 2,
  });
  assert.equal(result.status, 503);
  assert.equal(hasDeepBody(result.body), false);
});

test("teaser cache headers stay public and the limit has no captcha", () => {
  assert.equal(TEASER_CACHE_CONTROL, "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800");
  assert.equal(TEASER_CACHE_CONTROL.includes("private"), false);
  const routes = teaserCacheRoutes();
  assert.deepEqual(routes.map((route) => route.source), ["/", "/people", "/p/:slug", "/api/entry/:slug"]);
  const deep = readFileSync(new URL("../app/api/entry/[slug]/deep/route.ts", import.meta.url), "utf8");
  const middleware = readFileSync(new URL("../middleware.ts", import.meta.url), "utf8");
  const people = readFileSync(new URL("../app/(field)/people/page.tsx", import.meta.url), "utf8");
  assert.match(deep, /consumeDbBotLimit/);
  assert.match(deep, /session\?\.user\?\.email/);
  assert.match(deep, /trustedRequestIp/);
  assert.equal(limitAddress("2001:db8:85a3:1::1"), limitAddress("2001:0db8:85a3:0001:0000:0000:0000:0002"));
  assert.notEqual(limitAddress("2001:db8:85a3:1::1"), limitAddress("2001:db8:85a3:2::1"));
  assert.equal(limitAddress(IP), IP);
  assert.equal(limitAddress("::ffff:" + IP), IP);
  assert.match(middleware, /trustedRequestIp/);
  const accounts = readFileSync(new URL("./accounts-db.mjs", import.meta.url), "utf8");
  assert.match(accounts, /consumeDbBotLimit[\s\S]*politidex-request-limit/);
  assert.equal(deep.includes("x-forwarded-for"), false);
  assert.equal(middleware.includes("x-forwarded-for"), false);
  assert.equal(/captcha|honeypot|turnstile|recaptcha/i.test(deep + middleware + people), false);
});
