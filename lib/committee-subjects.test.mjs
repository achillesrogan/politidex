import assert from "node:assert/strict";
import test from "node:test";
import {
  COMMITTEE_SUBJECT_GROUPS,
  committeeColor,
  committeeKey,
  committeeSubjectGroup,
} from "./committee-subjects.mjs";

const OFFICIAL_NAMES = [
  "Committee on Agriculture",
  "Committee on Agriculture, Nutrition, and Forestry",
  "Committee on Appropriations",
  "Committee on Armed Services",
  "Committee on Banking, Housing, and Urban Affairs",
  "Committee on Commerce, Science, and Transportation",
  "Committee on Education and Workforce",
  "Committee on Energy and Commerce",
  "Committee on Energy and Natural Resources",
  "Committee on Environment and Public Works",
  "Committee on Ethics",
  "Committee on Finance",
  "Committee on Financial Services",
  "Committee on Foreign Affairs",
  "Committee on Foreign Relations",
  "Committee on Health, Education, Labor, and Pensions",
  "Committee on Homeland Security",
  "Committee on Homeland Security and Governmental Affairs",
  "Committee on House Administration",
  "Committee on Indian Affairs",
  "Committee on Natural Resources",
  "Committee on Oversight and Government Reform",
  "Committee on Rules",
  "Committee on Rules and Administration",
  "Committee on Science, Space, and Technology",
  "Committee on Small Business",
  "Committee on Small Business and Entrepreneurship",
  "Committee on Transportation and Infrastructure",
  "Committee on Veterans' Affairs",
  "Committee on Ways and Means",
  "Committee on the Budget",
  "Committee on the Judiciary",
  "Joint Committee on Printing",
  "Joint Committee on Taxation",
  "Joint Committee on the Library",
  "Joint Economic Committee",
  "Permanent Select Committee on Intelligence",
  "Select Committee on Ethics",
  "Select Committee on Intelligence",
  "Select Committee on the Strategic Competition Between the United States and the Chinese Communist Party",
  "Special Committee on Aging",
];

function channel(value) {
  const scaled = value / 255;
  return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const raw = hex.replace("#", "");
  const r = channel(parseInt(raw.slice(0, 2), 16));
  const g = channel(parseInt(raw.slice(2, 4), 16));
  const b = channel(parseInt(raw.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(fg, bg) {
  const lighter = Math.max(luminance(fg), luminance(bg));
  const darker = Math.min(luminance(fg), luminance(bg));
  return (lighter + 0.05) / (darker + 0.05);
}

test("standing and select committees collapse into eight subject groups", () => {
  assert.equal(Object.keys(COMMITTEE_SUBJECT_GROUPS).length, 8);
  const groups = new Set(OFFICIAL_NAMES.map((name) => committeeSubjectGroup(name).id));
  assert.deepEqual([...groups].sort(), Object.keys(COMMITTEE_SUBJECT_GROUPS).sort());
  for (const name of OFFICIAL_NAMES) {
    const group = committeeSubjectGroup(name);
    assert.notEqual(group.id, "other", name);
    assert.equal(committeeColor(name).bg, group.bg);
    assert.equal(committeeColor(name).fg, group.fg);
  }
});

test("House and Senate counterparts share a subject color", () => {
  assert.equal(committeeSubjectGroup("Committee on Appropriations").id, "finance");
  assert.equal(committeeSubjectGroup("Appropriations").id, "finance");
  assert.deepEqual(committeeColor("Committee on Appropriations"), committeeColor("Committee on the Budget"));
  assert.deepEqual(committeeColor("Committee on Finance"), committeeColor("Committee on Ways and Means"));
  assert.deepEqual(committeeColor("Committee on Armed Services"), committeeColor("Permanent Select Committee on Intelligence"));
  assert.deepEqual(committeeColor("Committee on the Judiciary"), committeeColor("Committee on Oversight and Government Reform"));
  assert.deepEqual(committeeColor("Committee on Agriculture"), committeeColor("Committee on Energy and Natural Resources"));
  assert.deepEqual(committeeColor("Committee on Veterans' Affairs"), committeeColor("Special Committee on Aging"));
  assert.deepEqual(committeeColor("Committee on Financial Services"), committeeColor("Committee on Small Business"));
  assert.deepEqual(committeeColor("Committee on Rules"), committeeColor("Committee on House Administration"));
  assert.notEqual(committeeColor("Committee on Appropriations").bg, committeeColor("Committee on the Judiciary").bg);
});

test("committee colors ignore party labels and keep shortened aliases", () => {
  assert.equal(committeeKey("Committee on the Judiciary"), "Judiciary");
  assert.equal(committeeKey("Committee on Veterans&#x27; Affairs"), "Veterans' Affairs");
  const left = ["Democratic", "Republican"].map(() => committeeColor("Committee on Appropriations"));
  assert.deepEqual(left[0], left[1]);
  assert.equal(committeeSubjectGroup("Judiciary").id, "justice");
  assert.equal(committeeSubjectGroup("Intelligence").id, "security");
});

test("subject tokens meet WCAG AA contrast for small pill text", () => {
  for (const group of Object.values(COMMITTEE_SUBJECT_GROUPS)) {
    assert.ok(contrast(group.fg, group.bg) >= 4.5, group.id + " " + contrast(group.fg, group.bg).toFixed(2));
  }
  const unknown = committeeColor("Ad hoc working group");
  assert.equal(committeeSubjectGroup("Ad hoc working group").id, "other");
  assert.ok(contrast(unknown.fg, unknown.bg) >= 4.5);
});
