import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("rendered facts show a source link and a retrieval date", () => {
  const files = [
    "components/Fact.tsx",
    "components/handheld/DeepRecord.tsx",
    "components/handheld/EntryView.tsx",
  ];
  for (const file of files) {
    const source = readFileSync(new URL("../" + file, import.meta.url), "utf8");
    assert.match(source, /retrieved/);
    assert.match(source, /className="cite"/);
    assert.match(source, /rel="noopener noreferrer"/);
  }
});
