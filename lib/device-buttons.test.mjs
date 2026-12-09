import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("sign-in, pager, and account links are labeled buttons, and hints do not name A, B, or arrow keys", () => {
  const deep = read("../components/handheld/DeepRecord.tsx");
  const entry = read("../components/handheld/EntryView.tsx");
  const index = read("../components/handheld/IndexView.tsx");
  const login = read("../app/(field)/login/page.tsx");
  const account = read("../app/(field)/account/page.tsx");
  assert.match(deep, /className="console-btn" href="\/login">Sign in</);
  assert.match(entry, /className="console-btn"/);
  assert.equal(entry.includes("ControlsBar"), false);
  for (const source of [entry, index, login, account]) {
    assert.equal(/Arrow keys|letter a|\bA or Enter\b|\bA opens\b/.test(source), false);
  }
  assert.match(login, /className="console-btn" href="\/people">Back to the catalog</);
  assert.match(account, /className="console-btn" href="\/account\?delete=confirm">Delete my account</);
});
