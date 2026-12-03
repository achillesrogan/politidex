// Headline feed. Items are title and teaser link only. No deep record is emitted.
// An empty list stays empty. This module does not invent headlines.

// No invented headlines. The footer link stays hidden while this list is empty.
export const HEADLINE_ITEMS = [];

export function hasHeadlineItems() {
  return HEADLINE_ITEMS.length > 0;
}

export const FEED_DEEP_MARKERS = [
  'id="panel-bills"',
  'id="panel-givers"',
  'id="panel-path"',
  'id="panel-note"',
  "Top political-committee givers",
  "data-career-section",
  'class="segbar"',
  'class="pac"',
  'class="bills"',
];

export function headlinesFeed({ siteUrl, items }) {
  const base = String(siteUrl || "").replace(/\/$/, "");
  const rows = [];
  for (const item of items || []) {
    const title = text(item && item.title);
    const link = text(item && item.link);
    if (!title || !link.startsWith(base + "/p/")) continue;
    rows.push({ title, link });
  }
  const body = rows.map((item) => "    <item>\n      <title>" + escapeXml(item.title) + "</title>\n      <link>" + escapeXml(item.link) + "</link>\n    </item>").join("\n");
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    "  <channel>",
    "    <title>Politidex headlines</title>",
    "    <link>" + escapeXml(base + "/") + "</link>",
    "    <description>Headline links to public teaser pages. No deep record is included.</description>",
    body,
    "  </channel>",
    "</rss>",
    "",
  ].filter((line) => line !== "").join("\n");
}

export function feedHasDeepMarker(xml) {
  return FEED_DEEP_MARKERS.some((marker) => String(xml || "").includes(marker));
}

function text(value) {
  if (value == null) return "";
  return String(value).replace(/\s+/g, " ").trim();
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
