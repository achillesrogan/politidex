import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { HIDDEN_ROUTES, MORE_LINKS, PRIMARY_TABS, activeTab } from "./device-menu.mjs";

test("one navigation has five tabs and hides placeholder routes", () => {
  assert.deepEqual(PRIMARY_TABS.map((item) => item.label), ["Browse", "Search", "Compare", "Money", "More"]);
  assert.deepEqual(PRIMARY_TABS.map((item) => item.href), ["/people", "/search", "/compare", "/money-flow", "/more"]);
  const linked = PRIMARY_TABS.map((item) => item.href).concat(MORE_LINKS.map((item) => item.href));
  for (const href of HIDDEN_ROUTES) assert.equal(linked.includes(href), false);
  assert.equal(MORE_LINKS.some((item) => item.href === "/corrections"), true);
  assert.equal(activeTab("/people"), "browse");
  assert.equal(activeTab("/p/ada-example"), "browse");
  assert.equal(activeTab("/search"), "search");
  assert.equal(activeTab("/compare"), "compare");
  assert.equal(activeTab("/money-flow"), "money");
  assert.equal(activeTab("/privacy"), "more");
  assert.equal(activeTab("/"), null);
  const shell = readFileSync(new URL("../components/handheld/Shell.tsx", import.meta.url), "utf8");
  const frame = readFileSync(new URL("../components/SiteFrame.tsx", import.meta.url), "utf8");
  assert.equal(shell.includes("dpad"), false);
  assert.equal(frame.includes("doc-nav"), false);
  assert.equal(shell.includes("site-menu"), false);
  assert.equal(frame.includes("site-menu"), false);
  assert.equal(/<audio|navigator\.vibrate/.test(shell + frame), false);
});
