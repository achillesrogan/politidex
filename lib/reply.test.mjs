import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sqlStatements } from "../scripts/db-migrate.mjs";
import {
  acceptReply,
  VERIFY_MAX_AGE_MS,
  confirmReply,
  createMemoryReplyStore,
  deleteReply,
  rejectReply,
  replyFormReady,
  sendReplyMail,
  submitReply,
  verifyTurnstileToken,
  SOURCE_LINK_ERROR,
} from "./reply.mjs";

const readyEnv = {
  POLITIDEX_RIGHT_OF_REPLY: "1",
  TURNSTILE_SITE_KEY: "site-key",
  TURNSTILE_SECRET_KEY: "turnstile-secret",
  DATABASE_URL: "postgres://local/test",
  AUTH_SECRET: "auth-secret",
  AUTH_RESEND_KEY: "resend-key",
  POLITIDEX_REVIEWER_EMAILS: "editor@politidex.icu",
};

const input = {
  email: "Ada@Example.com",
  page: "/p/ada-example",
  statement: "The office line does not match the cited public record.",
  sourceUrl: "https://www.congress.gov/member/ada-example",
  token: "widget-token",
};

function passingTurnstile(check) {
  return async (payload) => {
    if (check) check(payload);
    return payload.token === "widget-token" && payload.hostname === "www.politidex.icu";
  };
}

async function send(env, fields, store, extra = {}) {
  const mail = [];
  const result = await submitReply({
    env,
    input: fields,
    ip: "203.0.113.10",
    hostname: "www.politidex.icu",
    store,
    now: 1_000_000,
    verifyTurnstile: passingTurnstile(extra.check),
    sendMail: async (message) => {
      mail.push(message);
      return { ok: extra.mailOk !== false };
    },
    origin: "https://www.politidex.icu",
    randomToken: () => "token-token-token-token-token-token",
    ...extra.over,
  });
  return { result, mail };
}

test("the form is inert unless the flag is exactly 1 and the keys are set", async () => {
  assert.equal(replyFormReady({}), false);
  assert.equal(replyFormReady({ ...readyEnv, POLITIDEX_RIGHT_OF_REPLY: "true" }), false);
  assert.equal(replyFormReady({ ...readyEnv, TURNSTILE_SITE_KEY: "" }), false);
  assert.equal(replyFormReady({ ...readyEnv, TURNSTILE_SECRET_KEY: "  " }), false);
  assert.equal(replyFormReady({ ...readyEnv, AUTH_RESEND_KEY: "" }), false);
  assert.equal(replyFormReady(readyEnv), true);
  const store = createMemoryReplyStore();
  let called = false;
  const inert = await submitReply({
    env: {},
    input,
    ip: "203.0.113.10",
    hostname: "www.politidex.icu",
    store,
    verifyTurnstile: async () => { called = true; return true; },
    sendMail: async () => { called = true; return { ok: true }; },
  });
  assert.equal(inert.ok, false);
  assert.equal(inert.reason, "inert");
  assert.equal(called, false);
  assert.equal(store.submissions.length, 0);
  const form = readFileSync(new URL("../components/ReplyForm.tsx", import.meta.url), "utf8");
  assert.match(form, /disabled=\{!ready\}/);
  assert.match(form, /ready && siteKey/);
  const privacy = readFileSync(new URL("../app/(site)/privacy/page.tsx", import.meta.url), "utf8");
  assert.match(privacy, /<h2>Correction form<\/h2>/);
  assert.ok(privacy.includes("A correction form, when it is turned on, collects the email address, the page, the statement of what is wrong, a link to a public source, and a Cloudflare Turnstile response. Cloudflare Turnstile is used to tell a person from an automated submission. The accounts database stores the email address, the page, the statement, and the source link until a person reviews them. It also stores a hash of the email address and a hash of the IP address, with the time of the request. The limit is 5 submissions per email address and 20 per IP address in 60 minutes. The IP address itself is not stored in that limit table. The confirmation link works for 24 hours. Nothing submitted is published on its own. If a person accepts it, the public corrections log shows the date, the page, what the record said, what it says now, and the source link. The public log does not show the email address, the IP address, or the Turnstile response. An unpublished submission can be deleted from the private queue, or by emailing editor@politidex.icu. A correction a person has already accepted stays in the public log. If that published entry is later amended or retracted, the original entry stays and a dated follow-up note is added. An accepted entry is removed from the public log only for a legal reason, a privacy reason, or to remove personal information."));
  assert.ok(privacy.includes("When the correction form is turned on, this browser loads a Cloudflare Turnstile script from challenges.cloudflare.com, and Cloudflare receives the visitor’s IP address. The server also sends that IP address to Cloudflare to check the Turnstile response. Resend sends the confirmation email. The email address and the statement stay on the private row until a person accepts or rejects the submission. They are removed at that moment and are not kept after the review. An unconfirmed submission is deleted 24 hours after it is sent."));
  const example = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
  assert.match(example, /^POLITIDEX_RIGHT_OF_REPLY=$/m);
  assert.match(example, /^TURNSTILE_SITE_KEY=$/m);
  assert.match(example, /^TURNSTILE_SECRET_KEY=$/m);
  const corrections = readFileSync(new URL("../app/(site)/corrections/page.tsx", import.meta.url), "utf8");
  assert.equal(corrections.includes(".email"), false);
  const migrate = readFileSync(new URL("../scripts/db-migrate.mjs", import.meta.url), "utf8");
  assert.equal(migrate.includes("replies.sql"), false);
  const sql = readFileSync(new URL("../db/replies.sql", import.meta.url), "utf8");
  const publicTable = sql.slice(sql.indexOf("CREATE TABLE IF NOT EXISTS reply_public"));
  assert.equal(/email/i.test(publicTable), false);
  assert.equal(sqlStatements(sql).some((statement) => statement.includes(";")), false);
});

test("a verified submission stays private until a reviewer accepts it", async () => {
  const store = createMemoryReplyStore();
  const sent = await send(readyEnv, input, store);
  assert.equal(sent.result.ok, true);
  assert.equal(sent.mail.length, 1);
  assert.match(sent.mail[0].url, /token-token-token-token-token-token/);
  assert.equal(JSON.stringify(store.limits).includes("ada@example.com"), false);
  assert.equal(JSON.stringify(store.limits).includes("203.0.113.10"), false);
  assert.equal(JSON.stringify(store.submissions).includes("203.0.113.10"), false);
  const early = await acceptReply({
    env: readyEnv,
    reviewerEmail: "editor@politidex.icu",
    id: store.submissions[0].id,
    was: "Office was wrong.",
    nowText: "Office matches the source.",
    store,
  });
  assert.equal(early.ok, false);
  assert.equal((await store.listPublic(1_000_000)).length, 0);
  const token = "token-token-token-token-token-token";
  assert.equal((await confirmReply({ store, token, now: 1_000_000 })).ok, true);
  assert.equal((await confirmReply({ store, token, now: 1_000_000 })).ok, false);
  const stranger = await acceptReply({
    env: readyEnv,
    reviewerEmail: "other@politidex.icu",
    id: store.submissions[0].id,
    was: "Office was wrong.",
    nowText: "Office matches the source.",
    store,
  });
  assert.equal(stranger.reason, "reviewer");
  assert.equal((await store.listPublic(1_000_000)).length, 0);
  const accepted = await acceptReply({
    env: readyEnv,
    reviewerEmail: "Editor@Politidex.icu",
    id: store.submissions[0].id,
    was: "Office was wrong.",
    nowText: "Office matches the source.",
    store,
    now: 1_100_000,
  });
  assert.equal(accepted.ok, true);
  const published = await store.listPublic();
  assert.equal(published.length, 1);
  assert.deepEqual(Object.keys(published[0]).sort(), ["amendments", "date", "now", "page", "source", "status", "was"]);
  assert.equal(published[0].status, "accepted");
  assert.deepEqual(published[0].amendments, []);
  assert.equal(JSON.stringify(published).includes("ada@example.com"), false);
  assert.equal(published[0].was, "Office was wrong.");
  assert.equal(published[0].source, input.sourceUrl);
  const kept = store.submissions[0];
  assert.equal(kept.status, "accepted");
  assert.equal(kept.email, "");
  assert.equal(kept.statement, "");
  assert.equal(kept.emailHash, "");
  assert.equal(JSON.stringify(published).includes(input.statement), false);
});

test("a source link that is not an official https record is refused with a neutral error", async () => {
  const store = createMemoryReplyStore();
  const blocked = await send(readyEnv, { ...input, sourceUrl: "https://x.com/example/status/1" }, store);
  assert.equal(blocked.result.ok, false);
  assert.equal(blocked.result.reason, "source");
  assert.equal(blocked.result.error, SOURCE_LINK_ERROR);
  assert.equal(store.submissions.length, 0);
  const http = await send(readyEnv, { ...input, sourceUrl: "http://www.congress.gov/member/ada-example" }, store);
  assert.equal(http.result.reason, "source");
  const form = readFileSync(new URL("../components/ReplyForm.tsx", import.meta.url), "utf8");
  const actions = readFileSync(new URL("../app/(site)/corrections/actions.ts", import.meta.url), "utf8");
  assert.match(form, /SOURCE_LINK_ERROR/);
  assert.match(form, /notice === "source"/);
  assert.match(actions, /reply=source/);
});

test("mail failure, rate limits, and a bad challenge do not publish", async () => {
  const failed = createMemoryReplyStore();
  const unsent = await send(readyEnv, input, failed, { mailOk: false });
  assert.equal(unsent.result.reason, "mail");
  assert.equal(failed.submissions.length, 0);
  const blocked = createMemoryReplyStore();
  const bad = await send(readyEnv, { ...input, token: "nope" }, blocked);
  assert.equal(bad.result.reason, "turnstile");
  assert.equal(blocked.submissions.length, 0);
  const limited = createMemoryReplyStore();
  for (let i = 0; i < 5; i += 1) {
    const once = await send(readyEnv, { ...input, page: "/p/ada-example-" + i }, limited, {
      over: { randomToken: () => "token-token-token-token-token-" + i },
    });
    assert.equal(once.result.ok, true);
  }
  const sixth = await send(readyEnv, input, limited);
  assert.equal(sixth.result.reason, "limit");
  const byIp = createMemoryReplyStore();
  for (let i = 0; i < 20; i += 1) {
    const once = await send(readyEnv, { ...input, email: "person" + i + "@politidex.icu" }, byIp, {
      over: { randomToken: () => "token-token-token-token-token-" + i },
    });
    assert.equal(once.result.ok, true);
  }
  const later = await send(readyEnv, { ...input, email: "later@politidex.icu" }, byIp);
  assert.equal(later.result.reason, "limit");
  const missingIp = await submitReply({
    env: readyEnv,
    input,
    ip: null,
    hostname: "www.politidex.icu",
    store: createMemoryReplyStore(),
    verifyTurnstile: passingTurnstile(),
    sendMail: async () => { throw new Error("mail should not send"); },
  });
  assert.equal(missingIp.reason, "ip");
});

test("review blanks the email and statement, and an unconfirmed row expires after 24 hours", async () => {
  const reviewed = createMemoryReplyStore();
  await send(readyEnv, input, reviewed);
  await confirmReply({ store: reviewed, token: "token-token-token-token-token-token", now: 1_000_000 });
  const id = reviewed.submissions[0].id;
  assert.equal((await rejectReply({ env: readyEnv, reviewerEmail: "editor@politidex.icu", id, store: reviewed, now: 1_100_000 })).ok, true);
  const row = reviewed.submissions[0];
  assert.equal(row.status, "rejected");
  assert.equal(row.email, "");
  assert.equal(row.statement, "");
  assert.equal(row.emailHash, "");
  assert.equal(JSON.stringify(row).includes("ada@example.com"), false);
  assert.equal(JSON.stringify(row).includes(input.statement), false);
  assert.equal((await reviewed.listPublic(1_100_000)).length, 0);

  const aging = createMemoryReplyStore();
  await send(readyEnv, input, aging);
  const token = "token-token-token-token-token-token";
  assert.equal((await confirmReply({ store: aging, token: "not-the-token-not-the-token-not", now: 1_000_000 + VERIFY_MAX_AGE_MS - 1 })).ok, false);
  assert.equal(aging.submissions.length, 1);
  assert.equal(aging.submissions[0].email, "ada@example.com");
  assert.equal((await confirmReply({ store: aging, token, now: 1_000_000 + VERIFY_MAX_AGE_MS })).ok, false);
  assert.equal(aging.submissions.length, 0);

  const db = readFileSync(new URL("./reply-db.mjs", import.meta.url), "utf8");
  assert.match(db, /email = '', statement = '', email_hash = ''/);
  assert.match(db, /status = 'pending_email' and verify_expires <= \$1/);
  const sql = readFileSync(new URL("../db/replies.sql", import.meta.url), "utf8");
  assert.match(sql, /blank email, email_hash, and statement/);
  assert.match(sql, /unconfirmed row is deleted once verify_expires has passed/);
  const privacy = readFileSync(new URL("../app/(site)/privacy/page.tsx", import.meta.url), "utf8");
  assert.match(privacy, /until a person reviews them/);
});

test("an accepted public entry is amended by a dated follow-up, not a silent rewrite", async () => {
  const store = createMemoryReplyStore();
  await send(readyEnv, input, store);
  await confirmReply({ store, token: "token-token-token-token-token-token", now: 1_000_000 });
  const accepted = await acceptReply({
    env: readyEnv,
    reviewerEmail: "editor@politidex.icu",
    id: store.submissions[0].id,
    was: "Office was wrong.",
    nowText: "Office matches the source.",
    store,
    now: 1_100_000,
  });
  assert.equal(accepted.ok, true);
  const noted = await store.appendPublicNote(store.published[0].id, {
    date: "2026-12-11",
    kind: "retracted",
    note: "The cited record was withdrawn.",
  });
  assert.equal(noted.was, "Office was wrong.");
  assert.equal(noted.now, "Office matches the source.");
  assert.equal(noted.status, "retracted");
  assert.equal(noted.amendments[0].date, "2026-12-11");
  const published = await store.listPublic();
  assert.equal(published[0].was, "Office was wrong.");
  assert.equal(published[0].status, "retracted");
});

test("reject and delete do not add a public entry", async () => {
  const store = createMemoryReplyStore();
  await send(readyEnv, input, store);
  await confirmReply({ store, token: "token-token-token-token-token-token", now: 1_000_000 });
  const id = store.submissions[0].id;
  assert.equal((await rejectReply({ env: readyEnv, reviewerEmail: "editor@politidex.icu", id, store })).ok, true);
  assert.equal((await store.listPublic()).length, 0);
  assert.equal((await deleteReply({ env: readyEnv, reviewerEmail: "editor@politidex.icu", id, store })).ok, true);
  assert.equal(store.submissions.length, 0);
  assert.equal((await store.listPublic()).length, 0);
});

test("siteverify and mail use the injected fetch and fail closed", async () => {
  const calls = [];
  const ok = await verifyTurnstileToken({
    secret: "turnstile-secret",
    token: "widget-token",
    remoteip: "203.0.113.10",
    hostname: "www.politidex.icu",
    env: {},
    fetchImpl: async (url, init) => {
      calls.push({ url, body: String(init.body) });
      return { ok: true, json: async () => ({ success: true, action: "reply", hostname: "www.politidex.icu" }) };
    },
  });
  assert.equal(ok, true);
  assert.equal(calls[0].url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  assert.match(calls[0].body, /secret=turnstile-secret/);
  const wrongHost = await verifyTurnstileToken({
    secret: "turnstile-secret",
    token: "widget-token",
    hostname: "evil.example",
    env: { NODE_ENV: "production" },
    fetchImpl: async () => { throw new Error("should not fetch"); },
  });
  assert.equal(wrongHost, false);
  const mailed = [];
  const mail = await sendReplyMail({
    env: readyEnv,
    to: "ada@example.com",
    url: "https://www.politidex.icu/reply/verify?token=abc",
    fetchImpl: async (url, init) => {
      mailed.push({ url, init });
      return { ok: true };
    },
  });
  assert.equal(mail.ok, true);
  assert.equal(mailed[0].url, "https://api.resend.com/emails");
  assert.equal(mailed[0].init.headers.Authorization, "Bearer resend-key");
  assert.equal(String(mailed[0].init.body).includes("turnstile-secret"), false);
});
