#!/usr/bin/env node
/**
 * Build data/portraits.json from local Congress.gov member records.
 * Only official https://*.congress.gov depiction URLs are kept in `portraits`.
 * Existing `executives` entries (White House or department .gov portraits) are preserved.
 * Run from the repo root: node scripts/build-portraits.mjs
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { cleanAttribution, congressImageUrl } from "../lib/handheld.mjs";

const ROOT = process.cwd();
const MEMBER_DIR = path.join(ROOT, "data", "raw", "congress", "member");
const OUT = path.join(ROOT, "data", "portraits.json");

const portraits = {};
for (const name of readdirSync(MEMBER_DIR).sort()) {
  if (!name.endsWith(".json")) continue;
  let doc;
  try {
    doc = JSON.parse(readFileSync(path.join(MEMBER_DIR, name), "utf8"));
  } catch {
    continue;
  }
  const member = doc && (doc.member || doc);
  if (!member) continue;
  const depiction = member.depiction || {};
  if (!congressImageUrl(depiction.imageUrl)) continue;
  const bioguide = member.bioguideId || path.basename(name, ".json");
  portraits[bioguide] = {
    imageUrl: depiction.imageUrl,
    attribution: cleanAttribution(depiction.attribution) || "Official congressional depiction",
    retrieved_at: doc._retrieved_at || null,
  };
}

let executives = {};
try {
  const existing = JSON.parse(readFileSync(OUT, "utf8"));
  if (existing && existing.executives && typeof existing.executives === "object") executives = existing.executives;
} catch {
  // no existing file
}
const payload = {
  source: "data/raw/congress/member",
  portraits,
  executives,
};
writeFileSync(OUT, JSON.stringify(payload, null, 2) + "\n");
process.stdout.write(Object.keys(portraits).length + " congressional and " + Object.keys(executives).length + " executive portraits written to data/portraits.json\n");
