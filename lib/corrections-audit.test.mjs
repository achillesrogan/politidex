import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  appendFollowUp,
  canHardRemove,
  correctionLogLines,
  hardRemoveEntry,
  normalizeCorrectionEntry,
  publicCorrectionView,
  silentRewrite,
} from "./corrections.mjs";

const original = {
  id: "corr-1",
  date: "2026-12-01",
  page: "/p/ada-example",
  was: "Office listed as Suite 1.",
  now: "Office listed as Suite 2.",
  source: "https://www.congress.gov/member/ada-example",
};

test("an accepted correction keeps its original fields when a dated amendment is appended", () => {
  const accepted = normalizeCorrectionEntry(original);
  assert.equal(accepted.status, "accepted");
  assert.deepEqual(accepted.amendments, []);
  const amended = appendFollowUp(accepted, {
    date: "2026-12-10",
    kind: "amended",
    note: "The official page now lists Suite 3.",
    now: "Office listed as Suite 3.",
    source: "https://www.congress.gov/member/ada-example",
  });
  assert.equal(amended.date, original.date);
  assert.equal(amended.was, original.was);
  assert.equal(amended.now, original.now);
  assert.equal(amended.source, original.source);
  assert.equal(amended.status, "amended");
  assert.equal(amended.amendments.length, 1);
  assert.equal(amended.amendments[0].date, "2026-12-10");
  assert.equal(amended.amendments[0].kind, "amended");
  const lines = correctionLogLines(amended);
  assert.equal(lines.length, 2);
  assert.match(lines[0].text, /Suite 1/);
  assert.match(lines[0].text, /Suite 2/);
  assert.match(lines[1].text, /^Amended 2026-12-10:/);
  assert.equal(silentRewrite(amended, { now: "silently changed" }).reason, "append-only");
});

test("a retraction is a dated follow-up and does not erase the accepted entry", () => {
  const retracted = appendFollowUp(original, {
    date: "2026-12-12",
    kind: "retracted",
    note: "The cited record was withdrawn.",
  });
  assert.equal(retracted.was, original.was);
  assert.equal(retracted.now, original.now);
  assert.equal(retracted.status, "retracted");
  const view = publicCorrectionView(retracted);
  assert.equal(view.amendments[0].kind, "retracted");
  const lines = correctionLogLines(retracted);
  assert.match(lines[1].text, /^Retracted 2026-12-12:/);
});

test("hard removal is reserved for legal, privacy, or PII reasons", () => {
  assert.equal(canHardRemove("legal"), true);
  assert.equal(canHardRemove("privacy"), true);
  assert.equal(canHardRemove("pii"), true);
  assert.equal(canHardRemove("cleanup"), false);
  const kept = hardRemoveEntry([original], "corr-1", "cleanup");
  assert.equal(kept.ok, false);
  assert.equal(kept.reason, "reserved");
  assert.equal(kept.entries.length, 1);
  const removed = hardRemoveEntry([original], "corr-1", "pii");
  assert.equal(removed.ok, true);
  assert.equal(removed.entries.length, 0);
});

test("the corrections page renders follow-up notes and the public file stays append-only", () => {
  const page = readFileSync(new URL("../app/(site)/corrections/page.tsx", import.meta.url), "utf8");
  const log = JSON.parse(readFileSync(new URL("../data/corrections.json", import.meta.url), "utf8"));
  assert.match(page, /correctionLogLines/);
  assert.match(page, /amendments/);
  assert.ok(Array.isArray(log.entries));
  for (const entry of log.entries) {
    const view = publicCorrectionView(entry);
    assert.ok(view);
    assert.equal(Array.isArray(view.amendments), true);
  }
});
