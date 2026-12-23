import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the public corrections file is a dated list and does not invent entries", () => {
  const log = JSON.parse(readFileSync(new URL("../data/corrections.json", import.meta.url), "utf8"));
  assert.ok(Array.isArray(log.entries));
  for (const entry of log.entries) {
    assert.equal(typeof entry.date, "string");
    assert.match(entry.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(typeof entry.page, "string");
    assert.equal(typeof entry.was, "string");
    assert.equal(typeof entry.now, "string");
    assert.equal(typeof entry.source, "string");
    assert.equal(entry.source.startsWith("https://"), true);
    if (entry.status) assert.equal(["accepted", "amended", "retracted"].includes(entry.status), true);
    if (entry.amendments) {
      assert.equal(Array.isArray(entry.amendments), true);
      for (const note of entry.amendments) {
        assert.match(note.date, /^\d{4}-\d{2}-\d{2}$/);
        assert.equal(["amended", "retracted"].includes(note.kind), true);
        assert.equal(typeof note.note, "string");
      }
    }
  }
  const page = readFileSync(new URL("../app/(site)/corrections/page.tsx", import.meta.url), "utf8");
  const menu = readFileSync(new URL("../lib/device-menu.mjs", import.meta.url), "utf8");
  const shell = readFileSync(new URL("../components/handheld/Shell.tsx", import.meta.url), "utf8");
  const footer = readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
  assert.match(page, /data\/corrections\.json/);
  assert.match(page, /No corrections have been logged/);
  assert.match(page, /correctionLogLines/);
  assert.match(page, /This entry is marked/);
  assert.match(menu, /href: "\/corrections"/);
  assert.equal(footer.includes("/analytics"), false);
  assert.equal(footer.includes("/politi-matrix"), false);
  assert.match(shell, /href="\/corrections"/);
});
