import assert from "node:assert/strict";
import test from "node:test";
import { assignNumbers, cleanAttribution, committeeColor, compareMembers, formatStatDisplay, officialImageUrl, officeLine, portraitFor, portraitFromDepiction, segmentsFilled, statMaxima } from "./handheld.mjs";

test("catalog numbers follow state, then chamber, then last name", () => {
  const members = [
    { slug: "b", name: "Ada Zee", kind: "congress", chamber: "house", stateName: "Wisconsin" },
    { slug: "a", name: "Bea Zee", kind: "congress", chamber: "senate", stateName: "Wisconsin" },
    { slug: "c", name: "Cy Adams", kind: "congress", chamber: "senate", stateName: "Alabama" },
  ];
  const numbers = assignNumbers(members);
  assert.equal(numbers.get("c").numberLabel, "001");
  assert.equal(numbers.get("a").numberLabel, "002");
  assert.equal(numbers.get("b").numberLabel, "003");
  assert.ok(compareMembers(members[2], members[1]) < 0);
});

test("committee colors follow the committee, not the party label", () => {
  const left = committeeColor("Appropriations");
  const right = committeeColor("Appropriations");
  assert.deepEqual(left, right);
  assert.notDeepEqual(committeeColor("Appropriations"), committeeColor("Judiciary"));
  const swapped = ["Democratic", "Republican"].map(() => committeeColor("Appropriations"));
  assert.deepEqual(swapped[0], swapped[1]);
});

test("maxima ignore missing figures and bars stay relative", () => {
  const max = statMaxima([
    { terms: 2, bills: null, committees: 1, receipts: 10, pac: null, cosponsored: null },
    { terms: 5, bills: 9, committees: null, receipts: null, pac: 4, cosponsored: null },
  ]);
  assert.equal(max.terms, 5);
  assert.equal(max.bills, 9);
  assert.equal(max.committees, 1);
  assert.equal(max.receipts, 10);
  assert.equal(max.pac, 4);
  assert.equal(max.cosponsored, 0);
  assert.equal(segmentsFilled(null, max.terms), 0);
  assert.equal(segmentsFilled(5, max.terms), 12);
  assert.equal(segmentsFilled(1, 12), 1);
});

test("office lines name the chamber and keep executives", () => {
  assert.equal(officeLine({ kind: "congress", chamber: "senate", role: "Senator" }), "Senate · Senator");
  assert.equal(officeLine({ kind: "congress", chamber: "house", role: "Representative" }), "House · Representative");
  assert.equal(officeLine({ kind: "executive", chamber: "executive", role: "Secretary of the Treasury" }), "Executive · Secretary of the Treasury");
});

test("official portraits stay on congress.gov and drop other images", () => {
  const official = portraitFromDepiction({
    imageUrl: "https://www.congress.gov/img/member/a000055_200.jpg",
    attribution: "<a href=\"https://www.congress.gov\">Image courtesy of the Member</a>",
  }, "2026-11-17T19:44:34+00:00");
  assert.equal(official.src, "https://www.congress.gov/img/member/a000055_200.jpg");
  assert.equal(official.attribution, "Image courtesy of the Member");
  assert.equal(official.retrieved, "2026-11-17T19:44:34+00:00");
  assert.equal(portraitFromDepiction({ imageUrl: "https://example.com/photo.jpg", attribution: "unofficial" }, "2026-11-17T00:00:00Z"), null);
  assert.equal(portraitFromDepiction({ imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/x.jpg", attribution: "wiki" }, null), null);
  assert.equal(portraitFromDepiction(null, null), null);
  assert.equal(formatStatDisplay(1, "terms"), "1 term");
  assert.equal(formatStatDisplay(15, "terms"), "15 terms");
  assert.equal(cleanAttribution("Collection of the U.S. House of Representatives About this object"), "Collection of the U.S. House of Representatives");
  assert.equal(officialImageUrl("https://www.whitehouse.gov/wp-content/uploads/2025/06/President-Donald-J.-Trump.png"), true);
  assert.equal(officialImageUrl("https://www.wikipedia.org/photo.jpg"), false);
});

test("portraitFor reads the committed congress.gov map and ignores unofficial urls", () => {
  const panetta = portraitFor("P000613", null);
  assert.ok(panetta);
  assert.equal(officialImageUrl(panetta.src), true);
  assert.equal(panetta.src, "https://www.congress.gov/img/member/116_rp_ca_20_panetta_jimmy_200.jpg");
  assert.equal(panetta.attribution, "Congressional Pictorial Directory");
  const override = portraitFor("P000613", { portrait: { imageUrl: "https://www.congress.gov/img/member/override_200.jpg", attribution: "Override", retrieved_at: "2026-11-29T00:00:00Z" } });
  assert.equal(override.src, "https://www.congress.gov/img/member/override_200.jpg");
  assert.equal(portraitFor("P000613", { portrait: { imageUrl: "https://example.com/photo.jpg" } }).src, panetta.src);
  assert.equal(portraitFor("MISSING000", null), null);
  assert.equal(portraitFor(null, null), null);
  assert.equal(portraitFor("A000383", null, "alan-armstrong"), null);
  const trump = portraitFor(null, null, "donald-j-trump");
  assert.ok(trump);
  assert.equal(officialImageUrl(trump.src), true);
  assert.equal(trump.src, "https://www.whitehouse.gov/wp-content/uploads/2025/06/President-Donald-J.-Trump.png");
  assert.equal(trump.attribution, "Official portrait, The White House");
  assert.equal(trump.sourceUrl, "https://www.whitehouse.gov/administration/");
});
