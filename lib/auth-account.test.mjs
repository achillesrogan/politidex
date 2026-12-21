import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { withDbTransaction } from "./accounts-db.mjs";
import { CONSENT_VERSION, DELETE_ACCOUNT_SQL, EXPIRED_TOKEN_SQL, MAGIC_LINK_MAX_AGE_SECONDS, SEND_LINK_EMAIL_LIMIT, SEND_LINK_IP_LIMIT, SEND_LINK_WINDOW_MS, SESSION_MAX_AGE_SECONDS, SIGN_IN_FROM_DEFAULT, accountDestination, authEnabled, consentRecord, consumeSignInLimit, createMemoryLimitStore, emailFrom, emailLooksValid, limitSignInRequest, limitSubjectHash, newsletterOptIn, normalizeEmail, readUnsubscribe, sessionReady, signInReady, signUnsubscribe, trustedIpFromHeaders, unsubscribeUrl } from "./auth-account.mjs";
import { sqlStatements } from "../scripts/db-migrate.mjs";

test("the newsletter flag defaults to false", () => {
  const sql = readFileSync(new URL("../db/accounts.sql", import.meta.url), "utf8");
  assert.match(sql, /newsletter_opt_in\s+BOOLEAN\s+NOT\s+NULL\s+DEFAULT\s+false/i);
  assert.equal(/seen_entries|saved_members|first_seen_at|saved_at/.test(sql), false);
  for (const word of ["fec", "donor", "civic", "bioguide", "committee_id"]) {
    assert.equal(new RegExp("\\b" + word + "\\b", "i").test(sql), false, word);
  }
  assert.equal(newsletterOptIn(undefined), false);
  assert.equal(newsletterOptIn(null), false);
  assert.equal(newsletterOptIn(false), false);
  assert.equal(newsletterOptIn("true"), false);
  assert.equal(newsletterOptIn(true), true);
});

test("account redirects without a session and sign-in waits for its env", () => {
  assert.equal(accountDestination(null), "/?signin=1");
  assert.equal(accountDestination({}), "/?signin=1");
  assert.equal(accountDestination({ user: {} }), "/?signin=1");
  assert.equal(accountDestination({ user: { email: "" } }), "/?signin=1");
  assert.equal(accountDestination({ user: { email: "ada@example.com" } }), null);
  const page = readFileSync(new URL("../app/(field)/account/page.tsx", import.meta.url), "utf8");
  assert.match(page, /accountDestination\(session\)/);
  assert.match(page, /redirect\(dest\)/);
  const login = readFileSync(new URL("../components/handheld/HeaderSignIn.tsx", import.meta.url), "utf8");
  assert.match(login, /Sign-in is not available yet/);
  assert.match(login, /\/api\/auth\/ready/);
  assert.equal(signInReady({}), false);
  assert.equal(signInReady({ AUTH_SECRET: "set", DATABASE_URL: "set" }), false);
  assert.equal(sessionReady({ AUTH_SECRET: "set", DATABASE_URL: "set" }), true);
  assert.equal(signInReady({ AUTH_SECRET: "set", DATABASE_URL: "set", AUTH_RESEND_KEY: "set" }), true);
  const auth = readFileSync(new URL("../auth.ts", import.meta.url), "utf8");
  assert.match(auth, /PostgresAdapter/);
  assert.match(auth, /strategy: "database"/);
  assert.match(auth, /from: emailFrom\(process\.env\)/);
  assert.match(auth, /AUTH_RESEND_KEY/);
  assert.match(auth, /maxAge: MAGIC_LINK_MAX_AGE_SECONDS/);
  assert.equal(MAGIC_LINK_MAX_AGE_SECONDS, 15 * 60);
  assert.equal(SIGN_IN_FROM_DEFAULT, "Politidex <noreply@mail.politidex.icu>");
  assert.equal(emailFrom({}), SIGN_IN_FROM_DEFAULT);
  assert.equal(emailFrom({ EMAIL_FROM: "  " }), SIGN_IN_FROM_DEFAULT);
  assert.equal(emailFrom({ EMAIL_FROM: "Desk <desk@mail.politidex.icu>" }), "Desk <desk@mail.politidex.icu>");
  const example = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
  assert.deepEqual(example.trim().split("\n"), [
    "DATABASE_URL=",
    "AUTH_SECRET=",
    "AUTH_RESEND_KEY=",
    "EMAIL_FROM=",
    "AUTH_URL=",
    "TASTE_COOKIE_SECRET=",
    "POLITIDEX_DEEP_GATE=",
    "POLITIDEX_REQUEST_LIMITS=",
    "POLITIDEX_ALLOW_INDEXING=",
    "POLITIDEX_PEOPLE_INDEX=",
    "POLITIDEX_FOLLOWS=",
    "POLITIDEX_RECORD_COVERAGE=",
    "POLITIDEX_RIGHT_OF_REPLY=",
    "TURNSTILE_SITE_KEY=",
    "TURNSTILE_SECRET_KEY=",
    "POLITIDEX_REVIEWER_EMAILS=",
  ]);
  const privacy = readFileSync(new URL("../app/(site)/privacy/page.tsx", import.meta.url), "utf8");
  assert.equal(/no user accounts|there are no accounts/i.test(privacy), false);
  assert.match(privacy, /Resend/);
  assert.match(privacy, /newsletter/i);
  assert.match(privacy, /15 minutes/);
  assert.match(privacy, /SITE\.editorEmail/);
  const account = readFileSync(new URL("../app/(field)/account/page.tsx", import.meta.url), "utf8");
  assert.equal(/Saved members|Seen entries|seen_entries|saved_members/.test(account), false);
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.scripts["db:migrate"], "node scripts/db-migrate.mjs");
  const authFiles = [
    "auth.ts",
    "lib/auth-account.mjs",
    "lib/accounts-db.mjs",
    "scripts/db-migrate.mjs",
    "app/(field)/login/actions.ts",
    "app/(field)/account/actions.ts",
    "app/api/auth/[...nextauth]/route.ts",
  ];
  const used = new Set();
  for (const file of authFiles) {
    const text = readFileSync(new URL("../" + file, import.meta.url), "utf8");
    for (const match of text.matchAll(/(?:process\.env|source)\.([A-Z0-9_]+)/g)) used.add(match[1]);
    assert.equal(text.includes("DATABASE_URL_UNPOOLED"), false, file);
    assert.equal(/NEXTAUTH_|RESEND_API_KEY|AUTH_EMAIL_FROM|TASTE_COOKIE_SECRET/.test(text), false, file);
  }
  assert.deepEqual([...used].sort(), ["AUTH_RESEND_KEY", "AUTH_SECRET", "AUTH_URL", "DATABASE_URL", "EMAIL_FROM", "NODE_ENV", "VERCEL_ENV"]);
  const statements = sqlStatements(readFileSync(new URL("../db/accounts.sql", import.meta.url), "utf8"));
  assert.ok(statements.some((statement) => /newsletter_opt_in\s+BOOLEAN\s+NOT\s+NULL\s+DEFAULT\s+false/i.test(statement)));
  assert.equal(statements.some((statement) => statement.includes(";")), false);
});

test("send-link limits hash the subject and skip the email when the IP is missing", async () => {
  assert.equal(SEND_LINK_EMAIL_LIMIT, 5);
  assert.equal(SEND_LINK_IP_LIMIT, 20);
  assert.equal(normalizeEmail("Ada＠Example.com"), normalizeEmail("ada@example.com"));
  const secret = "test-secret";
  const store = createMemoryLimitStore();
  const now = 1_000_000;
  const missed = await consumeSignInLimit(store, { email: "ada@example.com", ip: null, now, secret });
  assert.equal(missed.ok, false);
  assert.equal(store.rows.length, 0);
  for (let i = 0; i < 5; i += 1) {
    const result = await consumeSignInLimit(store, { email: "Ada@Example.com", ip: "203.0.113." + i, now, secret });
    assert.equal(result.ok, true);
  }
  const blocked = await consumeSignInLimit(store, { email: "ada@example.com", ip: "198.51.100.9", now, secret });
  assert.equal(blocked.ok, false);
  assert.equal(store.rows.some((row) => row.hash === limitSubjectHash(secret, "ip", "198.51.100.9")), false);
  const byIp = createMemoryLimitStore();
  for (let i = 0; i < 20; i += 1) {
    assert.equal((await consumeSignInLimit(byIp, { email: "person" + i + "@example.com", ip: "203.0.113.10", now, secret })).ok, true);
  }
  assert.equal((await consumeSignInLimit(byIp, { email: "later@example.com", ip: "203.0.113.10", now, secret })).ok, false);
  assert.equal(JSON.stringify(store.rows).includes("ada@example.com"), false);
  assert.equal(JSON.stringify(store.rows).includes("203.0.113"), false);
  const headers = { get(name) { return name === "x-forwarded-for" ? "198.51.100.1" : name === "x-real-ip" ? "203.0.113.4" : null; } };
  assert.equal(trustedIpFromHeaders(headers), "203.0.113.4");
  assert.equal(trustedIpFromHeaders({ get() { return null; } }), null);
});

test("a JSON sign-in request is limited the same as a form request", async () => {
  const secret = "test-secret";
  const store = createMemoryLimitStore();
  const now = 5_000;
  const ip = "203.0.113.8";
  async function post(kind) {
    const request = kind === "json"
      ? new Request("https://www.politidex.icu/api/auth/signin/resend", {
        method: "POST",
        headers: { "content-type": "application/json", "x-real-ip": ip },
        body: JSON.stringify({ email: "Ada@Example.com" }),
      })
      : new Request("https://www.politidex.icu/api/auth/signin/resend", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "x-real-ip": ip },
        body: new URLSearchParams({ email: "ada@example.com" }),
      });
    return limitSignInRequest(request, { store, secret, now });
  }
  for (let i = 0; i < 3; i += 1) assert.equal((await post("json")).ok, true);
  for (let i = 0; i < 2; i += 1) assert.equal((await post("form")).ok, true);
  assert.equal((await post("json")).ok, false);
  assert.equal((await post("form")).ok, false);
  assert.equal(store.rows.some((row) => row.kind === "email" && row.hash === limitSubjectHash(secret, "email", "ada@example.com")), true);
  const before = store.rows.length;
  const forwarded = new Request("https://www.politidex.icu/api/auth/signin/resend", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.9" },
    body: JSON.stringify({ email: "other@example.com" }),
  });
  const missed = await limitSignInRequest(forwarded, { store, secret, now });
  assert.equal(missed.ok, false);
  assert.equal(missed.reason, "ip");
  assert.equal(store.rows.length, before);
  assert.equal(JSON.stringify(store.rows).includes("ada@example.com"), false);
  assert.equal(JSON.stringify(store.rows).includes(ip), false);
  const auth = readFileSync(new URL("../auth.ts", import.meta.url), "utf8");
  assert.ok(auth.indexOf("allowSignInEmail") < auth.indexOf("api.resend.com/emails"));
  const route = readFileSync(new URL("../app/api/auth/[...nextauth]/route.ts", import.meta.url), "utf8");
  assert.equal(route.includes("formData"), false);
  assert.equal(readFileSync(new URL("../lib/auth-account.mjs", import.meta.url), "utf8").includes("ipAddress"), false);
  const queries = [];
  const client = {
    async query(sql) { queries.push(sql); },
    release() { queries.push("release"); },
  };
  const db = { async connect() { return client; } };
  await withDbTransaction(db, async () => "ok", { lock: true });
  assert.deepEqual(queries, ["begin", "select pg_advisory_xact_lock(hashtext($1))", "commit", "release"]);
  queries.length = 0;
  await assert.rejects(() => withDbTransaction(db, async () => { throw new Error("db down"); }));
  assert.equal(queries.includes("rollback"), true);
  assert.equal(queries.includes("release"), true);
  const deletion = readFileSync(new URL("../lib/accounts-db.mjs", import.meta.url), "utf8");
  assert.match(deletion, /deleteAccount[\s\S]*withDbTransaction/);
  assert.match(deletion, /allowSignInEmail[\s\S]*consumeDbSignInLimit/);
});

test("expired sign-in rows, consent, deletion, unsubscribe, and AUTH_URL", async () => {
  const secret = "test-secret";
  const store = createMemoryLimitStore();
  const start = 1_000;
  assert.equal((await consumeSignInLimit(store, { email: "old@example.com", ip: "203.0.113.50", now: start, secret })).ok, true);
  assert.equal(store.rows.length, 2);
  assert.equal((await consumeSignInLimit(store, { email: "new@example.com", ip: "203.0.113.51", now: start + SEND_LINK_WINDOW_MS, secret })).ok, true);
  assert.equal(store.rows.length, 2);
  assert.equal(store.rows.some((row) => row.hash === limitSubjectHash(secret, "email", "old@example.com")), false);
  const on = consentRecord(true, start);
  assert.equal(on.newsletter_opt_in, true);
  assert.equal(on.newsletter_consent_version, CONSENT_VERSION);
  assert.equal(typeof on.newsletter_consent_at, "string");
  const off = consentRecord(false, start);
  assert.equal(off.newsletter_opt_in, false);
  assert.equal(off.newsletter_consent_at, null);
  assert.equal(off.newsletter_consent_version, null);
  assert.equal(DELETE_ACCOUNT_SQL.some((statement) => statement.startsWith("delete from users")), true);
  assert.equal(EXPIRED_TOKEN_SQL.length, 4);
  assert.equal(SESSION_MAX_AGE_SECONDS, 30 * 24 * 60 * 60);
  const token = signUnsubscribe(secret, "42", start + 1000);
  assert.equal(readUnsubscribe(secret, token, start), "42");
  assert.equal(readUnsubscribe(secret, token, start + 1001), null);
  assert.equal(readUnsubscribe("other", token, start), null);
  assert.match(unsubscribeUrl("https://www.politidex.icu", secret, "42", start), /\/api\/unsubscribe\?t=/);
  assert.equal(authEnabled({ NODE_ENV: "production", AUTH_SECRET: "s", DATABASE_URL: "db" }), false);
  assert.equal(authEnabled({ NODE_ENV: "production", AUTH_SECRET: "s", DATABASE_URL: "db", AUTH_URL: "https://www.politidex.icu" }), true);
  assert.equal(authEnabled({ NODE_ENV: "development", AUTH_SECRET: "s", DATABASE_URL: "db" }), true);
  const privacy = readFileSync(new URL("../app/(site)/privacy/page.tsx", import.meta.url), "utf8");
  assert.match(privacy, /at least one hour old/);
  assert.match(privacy, /December 1, 2026/);
  assert.match(privacy, /at least 10 minutes old/);
  assert.match(privacy, /shared network/);
  assert.match(privacy, /30 days/);
  assert.match(privacy, /latest sign-in link/);
  assert.match(privacy, /hash of that address/);
  assert.equal(privacy.includes("for the limit window"), false);
  const sql = readFileSync(new URL("../db/accounts.sql", import.meta.url), "utf8");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS sign_in_limits/);
  assert.match(sql, /subject_hash TEXT NOT NULL/);
  assert.match(sql, /newsletter_consent_at/);
  assert.match(sql, /newsletter_consent_version/);
  const account = readFileSync(new URL("../app/(field)/account/page.tsx", import.meta.url), "utf8");
  assert.match(account, /Delete my account/);
  assert.match(account, /confirm/);
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.scripts["db:cleanup-tokens"], "node scripts/cleanup-auth-tokens.mjs");
});
