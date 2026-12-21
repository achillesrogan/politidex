export const PEOPLE_INDEX_FLAG = "POLITIDEX_PEOPLE_INDEX";
export const COMPARE_FIELDS = ["name", "office", "party", "state", "region", "receipts"];

export function peopleIndexOpen(env) {
  return env != null && env[PEOPLE_INDEX_FLAG] === "1";
}

export function requestedSlugs(raw) {
  const seen = new Set();
  const slugs = [];
  for (const part of String(raw || "").split(",")) {
    const slug = part.trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    slugs.push(slug);
  }
  return slugs;
}

export function compareRows(slugs, cards) {
  return slugs.map((slug) => {
    const card = (cards || []).find((item) => item.slug === slug);
    if (!card) return { slug, missing: true };
    return {
      slug,
      missing: false,
      name: card.name || "",
      office: card.office || "",
      party: card.party || "",
      state: card.state || "",
      region: card.region || "",
      receipts: card.receipts || "",
    };
  });
}
