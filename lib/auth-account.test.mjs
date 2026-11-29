import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SEND_LINK_EMAIL_LIMIT, SEND_LINK_IP_LIMIT, SEND_LINK_WINDOW_MS, SIGN_IN_FROM_DEFAULT, accountDestination, clientIp, createSendLinkLimiter, emailFrom, emailLooksValid, newsletterOptIn, sessionReady, signInReady } from "./auth-account.mjs";

test("the newsletter flag defaults to false", () => {
  const sql = readFileSync(new URL("../db/accounts.sql", import.meta.url), "utf8");
  assert.match(sql, /newsletter_opt_in\s+BOOLEAN\s+NOT\s+NULL\s+DEFAULT\s+false/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS seen_entries/);
  assert.match(sql, /first_seen_at/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS saved_members/);
  assert.match(sql, /saved_at/);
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
  assert.equal(SIGN_IN_FROM_DEFAULT, "Politidex <noreply@mail.politidex.icu>");
  assert.equal(emailFrom({}), SIGN_IN_FROM_DEFAULT);
  assert.equal(emailFrom({ EMAIL_FROM: "  " }), SIGN_IN_FROM_DEFAULT);
  assert.equal(emailFrom({ EMAIL_FROM: "Desk <desk@mail.politidex.icu>" }), "Desk <desk@mail.politidex.icu>");
  const example = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
  assert.match(example, /^EMAIL_FROM=$/m);
  assert.equal(example.includes("mail.politidex.icu"), false);
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.scripts["db:migrate"], "node scripts/db-migrate.mjs");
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
