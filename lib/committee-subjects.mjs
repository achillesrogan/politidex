/** Neutral subject-group colors for congressional committee pills. Party is never an input. */

export const COMMITTEE_SUBJECT_GROUPS = Object.freeze({
  finance: Object.freeze({
    id: "finance",
    label: "Appropriations, budget, and finance",
    bg: "#4a3d12",
    fg: "#f3e7b8",
  }),
  security: Object.freeze({
    id: "security",
    label: "Armed services, foreign affairs, and intelligence",
    bg: "#24343c",
    fg: "#d0dce4",
  }),
  justice: Object.freeze({
    id: "justice",
    label: "Judiciary, oversight, and ethics",
    bg: "#3d2a48",
    fg: "#ead4f0",
  }),
  land: Object.freeze({
    id: "land",
    label: "Energy, environment, and agriculture",
    bg: "#1f4520",
    fg: "#d4efb8",
  }),
  care: Object.freeze({
    id: "care",
    label: "Health, education, and veterans",
    bg: "#14503a",
    fg: "#c8f0d8",
  }),
  commerce: Object.freeze({
    id: "commerce",
    label: "Commerce, science, and transportation",
    bg: "#0e4048",
    fg: "#c0eef4",
  }),
  enterprise: Object.freeze({
    id: "enterprise",
    label: "Banking, financial services, and small business",
    bg: "#4a3218",
    fg: "#f0d4b0",
  }),
  chamber: Object.freeze({
    id: "chamber",
    label: "Rules, administration, and chamber operations",
    bg: "#3a3428",
    fg: "#e8e0d0",
  }),
});

const FALLBACK = Object.freeze({
  id: "other",
  label: "Other committee",
  bg: "#1f4a52",
  fg: "#c8eef0",
});

const KEY_TO_GROUP = Object.freeze({
  appropriations: "finance",
  budget: "finance",
  finance: "finance",
  "ways and means": "finance",
  taxation: "finance",
  "joint economic committee": "finance",
  "joint economic": "finance",

  "armed services": "security",
  "foreign affairs": "security",
  "foreign relations": "security",
  intelligence: "security",
  "homeland security": "security",
  "homeland security and governmental affairs": "security",
  "strategic competition between the united states and the chinese communist party": "security",
  "united states senate caucus on international narcotics control": "security",
  "international narcotics control": "security",

  judiciary: "justice",
  "oversight and government reform": "justice",
  ethics: "justice",
  "remaining questions surrounding january 6, 2021": "justice",

  agriculture: "land",
  "agriculture, nutrition, and forestry": "land",
  "energy and commerce": "land",
  "energy and natural resources": "land",
  "environment and public works": "land",
  "natural resources": "land",
  "indian affairs": "land",

  "education and workforce": "care",
  "health, education, labor, and pensions": "care",
  "veterans' affairs": "care",
  aging: "care",

  "commerce, science, and transportation": "commerce",
  "science, space, and technology": "commerce",
  "transportation and infrastructure": "commerce",

  "banking, housing, and urban affairs": "enterprise",
  "financial services": "enterprise",
  "small business": "enterprise",
  "small business and entrepreneurship": "enterprise",

  rules: "chamber",
  "rules and administration": "chamber",
  "house administration": "chamber",
  printing: "chamber",
  library: "chamber",
});

const PREFIXES = [
  /^u\.s\.\s+senate\s+/i,
  /^u\.s\.\s+house\s+/i,
  /^united states senate\s+/i,
  /^senate\s+/i,
  /^house\s+/i,
  /^permanent\s+select\s+committee\s+on\s+(the\s+)?/i,
  /^select\s+committee\s+on\s+(the\s+)?/i,
  /^special\s+committee\s+on\s+(the\s+)?/i,
  /^select\s+subcommittee\s+to\s+investigate\s+(the\s+)?/i,
  /^committee\s+on\s+(the\s+)?/i,
  /^joint\s+committee\s+on\s+(the\s+)?/i,
];

export function committeeKey(name) {
  let key = String(name || "")
    .replace(/&#x27;|&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
  for (const prefix of PREFIXES) key = key.replace(prefix, "");
  return key.replace(/\s+/g, " ").trim();
}

export function committeeSubjectGroup(name) {
  const raw = String(name || "").replace(/\s+/g, " ").trim();
  if (!raw) return FALLBACK;
  const stripped = committeeKey(raw);
  const groupId = KEY_TO_GROUP[stripped.toLowerCase()] || KEY_TO_GROUP[raw.toLowerCase()];
  return (groupId && COMMITTEE_SUBJECT_GROUPS[groupId]) || FALLBACK;
}

export function committeeColor(name) {
  const group = committeeSubjectGroup(name);
  return { bg: group.bg, fg: group.fg, group: group.id, label: group.label };
}

export function listedCommitteeSubjectNames() {
  return Object.keys(KEY_TO_GROUP);
}
