import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { MONEY_READING } from "./money-reading.mjs";

test("the money note describes bars, the unpublished $10,000 line, and committee color", () => {
  const text = MONEY_READING.join(" ");
  assert.match(text, /not a score and not a rank/);
  assert.match(text, /committee area, not a party/);
  assert.match(text, /\$10,000\.00/);
  assert.match(text, /not published/);
  assert.equal(/winner|rank #|XP|battle/i.test(text), false);
  const page = readFileSync(new URL("../app/(site)/money-flow/page.tsx", import.meta.url), "utf8");
  const record = readFileSync(new URL("../components/handheld/DeepRecord.tsx", import.meta.url), "utf8");
  assert.match(page, /MoneyReading/);
  assert.match(record, /MONEY_READING/);
});
