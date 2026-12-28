/** Optional enrichment overlays. Filesystem access stays in this Node helper. */

import fs from "node:fs";
import path from "node:path";
import { mergeEnrichmentOverlay } from "./profile-enrichment.mjs";

const OVERLAY = path.join(process.cwd(), "data", "enrichment", "profiles.json");

let cache = null;

export function loadEnrichmentDocument() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(OVERLAY, "utf8"));
  } catch {
    cache = { schema_version: 1, profiles: {} };
  }
  if (!cache || typeof cache !== "object") cache = { schema_version: 1, profiles: {} };
  if (!cache.profiles || typeof cache.profiles !== "object") cache.profiles = {};
  return cache;
}

export function enrichmentOverlayFor(slug) {
  if (!slug) return null;
  const doc = loadEnrichmentDocument();
  return doc.profiles[slug] || null;
}

export function profileWithEnrichment(slug, profile) {
  return mergeEnrichmentOverlay(profile, enrichmentOverlayFor(slug));
}
