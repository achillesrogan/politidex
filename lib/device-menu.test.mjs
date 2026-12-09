import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { LEGAL_LINKS, MENU_LINKS } from "./device-menu.mjs";

test("the device menu is a short list of real pages and has no sample routes", () => {
  const hrefs = MENU_LINKS.map((item) => item.href);
  for (const href of ["/people", "/money-flow", "/connections", "/about", "/methodology", "/privacy", "/terms"]) {
    assert.equal(hrefs.includes(href), true);
  }
  assert.equal(hrefs.some((href) => /forecasts|trending|analytics/.test(href)), false);
  assert.deepEqual(LEGAL_LINKS.map((item) => item.label), ["Privacy", "Terms", "Methodology", "About"]);
  const shell = readFileSync(new URL("../components/handheld/Shell.tsx", import.meta.url), "utf8");
  const frame = readFileSync(new URL("../components/SiteFrame.tsx", import.meta.url), "utf8");
  assert.equal(shell.includes("dpad"), false);
  assert.equal(frame.includes("doc-nav"), false);
  assert.equal(/<audio|navigator\.vibrate/.test(shell + frame), false);
});
