import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { followsEnabled } from "./follows.mjs";

test("follows stay off unless the flag is exactly 1", () => {
  assert.equal(followsEnabled({}), false);
  assert.equal(followsEnabled({ POLITIDEX_FOLLOWS: "true" }), false);
  assert.equal(followsEnabled({ POLITIDEX_FOLLOWS: "1" }), true);
  const privacy = readFileSync(new URL("../app/(site)/privacy/page.tsx", import.meta.url), "utf8");
  assert.equal(privacy.includes("follow list"), false);
  const sql = readFileSync(new URL("../db/follows.sql", import.meta.url), "utf8");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS follows/);
  const migrate = readFileSync(new URL("../scripts/db-migrate.mjs", import.meta.url), "utf8");
  assert.equal(migrate.includes("follows.sql"), false);
});

test("the digest refuses to send unless it is a dry run", () => {
  const sent = spawnSync(process.execPath, ["scripts/follow-digest.mjs"], { encoding: "utf8" });
  assert.equal(sent.status, 1);
  assert.match(sent.stderr, /dry-run/);
  const dry = spawnSync(process.execPath, ["scripts/follow-digest.mjs", "--dry-run"], { encoding: "utf8" });
  assert.equal(dry.status, 0);
  assert.match(dry.stdout, /no message sent/);
  assert.equal(/resend|AUTH_RESEND_KEY/i.test(dry.stdout + dry.stderr), false);
});
