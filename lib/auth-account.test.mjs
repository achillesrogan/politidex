import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { MAGIC_LINK_MAX_AGE_SECONDS, SEND_LINK_EMAIL_LIMIT, SEND_LINK_IP_LIMIT, SEND_LINK_WINDOW_MS, SIGN_IN_FROM_DEFAULT, accountDestination, clientIp, createSendLinkLimiter, emailFrom, emailLooksValid, newsletterOptIn, sessionReady, signInReady } from "./auth-account.mjs";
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
  assert.equal(accountDestination(null), "/login");
  assert.equal(accountDestination({}), "/login");
  assert.equal(accountDestination({ user: {} }), "/login");
  assert.equal(accountDestination({ user: { email: "" } }), "/login");
  assert.equal(accountDestination({ user: { email: "ada@example.com" } }), null);
  const page = readFileSync(new URL("../app/(field)/account/page.tsx", import.meta.url), "utf8");
  assert.match(page, /accountDestination\(session\)/);
  assert.match(page, /redirect\(dest\)/);
  const login = readFileSync(new URL("../app/(field)/login/page.tsx", import.meta.url), "utf8");
  assert.match(login, /Sign-in is not available yet/);
  assert.match(login, /signInReady/);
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
  ]);
  assert.equal(example.includes("TASTE_COOKIE_SECRET"), false);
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
  assert.deepEqual([...used].sort(), ["AUTH_RESEND_KEY", "AUTH_SECRET", "DATABASE_URL", "EMAIL_FROM"]);
  const statements = sqlStatements(readFileSync(new URL("../db/accounts.sql", import.meta.url), "utf8"));
  assert.ok(statements.some((statement) => /newsletter_opt_in\s+BOOLEAN\s+NOT\s+NULL\s+DEFAULT\s+false/i.test(statement)));
  assert.equal(statements.some((statement) => statement.includes(";")), false);
});

test("send-link limits are per email and per IP", () => {
  assert.equal(SEND_LINK_EMAIL_LIMIT, 5);
  assert.equal(SEND_LINK_IP_LIMIT, 20);
  assert.equal(SEND_LINK_WINDOW_MS, 60 * 60 * 1000);
  const limiter = createSendLinkLimiter();
  const now = 1_000_000;
  for (let i = 0; i < 5; i += 1) {
    assert.equal(limiter.check({ email: "Ada@Example.com", ip: "203.0.113." + i, now }).ok, true);
  }
  assert.equal(limiter.check({ email: "ada@example.com", ip: "198.51.100.9", now }).ok, false);
  const byIp = createSendLinkLimiter();
  for (let i = 0; i < 20; i += 1) {
    assert.equal(byIp.check({ email: "person" + i + "@example.com", ip: "203.0.113.10", now }).ok, true);
  }
  assert.equal(byIp.check({ email: "later@example.com", ip: "203.0.113.10", now }).ok, false);
  const later = createSendLinkLimiter();
  assert.equal(later.check({ email: "ada@example.com", ip: "203.0.113.10", now }).ok, true);
  assert.equal(later.check({ email: "ada@example.com", ip: "203.0.113.11", now: now + SEND_LINK_WINDOW_MS }).ok, true);
  assert.equal(clientIp("203.0.113.8, 10.0.0.1"), "203.0.113.8");
  assert.equal(clientIp(""), "unknown");
  assert.equal(emailLooksValid("ada@example.com"), true);
  assert.equal(emailLooksValid("not-an-email"), false);
});

test("expired sign-in limit entries are removed", () => {
  const limiter = createSendLinkLimiter();
  const start = 1_000;
  assert.equal(limiter.check({ email: "old@example.com", ip: "203.0.113.50", now: start }).ok, true);
  assert.equal(limiter.size(), 2);
  assert.equal(limiter.check({ email: "new@example.com", ip: "203.0.113.51", now: start + SEND_LINK_WINDOW_MS }).ok, true);
  assert.equal(limiter.size(), 2);
  assert.equal(limiter.check({ email: "old@example.com", ip: "203.0.113.52", now: start + SEND_LINK_WINDOW_MS }).ok, true);
  const privacy = readFileSync(new URL("../app/(site)/privacy/page.tsx", import.meta.url), "utf8");
  assert.match(privacy, /older than one hour/);
  assert.match(privacy, /30 days/);
  assert.match(privacy, /latest sign-in link/);
  assert.equal(privacy.includes("for the limit window"), false);
});
