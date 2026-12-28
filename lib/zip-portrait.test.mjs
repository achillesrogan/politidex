import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { officialInitials, verifiedPortraitSrc } from "./official-image.mjs";
import { portraitFor, portraitThumbFor } from "./handheld.mjs";
import { withVerifiedPortrait } from "./geo-files.mjs";

test("verified portrait thumbnails keep official .gov sources and same-origin cache paths", () => {
  assert.equal(verifiedPortraitSrc("https://www.congress.gov/img/member/116_rp_ca_20_panetta_jimmy_200.jpg"), "https://www.congress.gov/img/member/116_rp_ca_20_panetta_jimmy_200.jpg");
  assert.equal(verifiedPortraitSrc({ src: "https://www.whitehouse.gov/wp-content/uploads/2025/06/President-Donald-J.-Trump.png" }), "https://www.whitehouse.gov/wp-content/uploads/2025/06/President-Donald-J.-Trump.png");
  assert.equal(verifiedPortraitSrc("/portraits/jimmy-panetta.jpg"), "/portraits/jimmy-panetta.jpg");
  assert.equal(verifiedPortraitSrc("https://upload.wikimedia.org/wikipedia/commons/a.jpg"), null);
  assert.equal(verifiedPortraitSrc("https://example.com/photo.jpg"), null);
  assert.equal(verifiedPortraitSrc("https://house.texas.gov/images/members/3985.jpg"), "https://house.texas.gov/images/members/3985.jpg");
  assert.equal(verifiedPortraitSrc({ url: "https://www.houstontx.gov/mayor/photo.jpg" }), "https://www.houstontx.gov/mayor/photo.jpg");
  assert.equal(verifiedPortraitSrc("http://www.congress.gov/img/member/a000055_200.jpg"), null);
  assert.equal(verifiedPortraitSrc("/etc/passwd"), null);
  assert.equal(verifiedPortraitSrc("/portraits/../secret.jpg"), null);
  assert.equal(verifiedPortraitSrc(null), null);
});

test("officials without a verified portrait use a uniform initials monogram", () => {
  assert.equal(officialInitials("Jimmy Panetta"), "JP");
  assert.equal(officialInitials("Lina Hidalgo"), "LH");
  assert.equal(officialInitials("John Whitmire"), "JW");
  assert.equal(officialInitials("Madonna"), "M");
  assert.equal(officialInitials(""), "?");
});

test("portraitThumbFor reuses the verified portrait pipeline", () => {
  const panetta = portraitFor("P000613", null);
  const thumb = portraitThumbFor("P000613", null);
  assert.ok(panetta);
  assert.ok(thumb);
  assert.equal(thumb.src, panetta.src);
  assert.equal(verifiedPortraitSrc(thumb), panetta.src);
  assert.equal(portraitThumbFor("MISSING000", null), null);
  assert.equal(portraitThumbFor(null, null, "alan-armstrong"), null);
  const trump = portraitThumbFor(null, null, "donald-j-trump");
  assert.ok(trump);
  assert.equal(verifiedPortraitSrc(trump.src), trump.src);
});

test("ZIP roster rows emit only verified portrait URLs", () => {
  const federal = withVerifiedPortrait({ slug: "jimmy-panetta", name: "Jimmy Panetta", bioguide: "P000613" });
  assert.ok(federal.portrait);
  assert.equal(verifiedPortraitSrc(federal.portrait), federal.portrait.src);
  assert.match(federal.portrait.src, /^https:\/\/www\.congress\.gov\//);

  const local = withVerifiedPortrait({ slug: "tx-houston-mayor", name: "John Whitmire", portrait: { src: "https://example.com/mayor.jpg" } });
  assert.equal(local.portrait, undefined);

  const wiki = withVerifiedPortrait({ slug: "tx-harris-county-judge", name: "Lina Hidalgo", portrait: { src: "https://upload.wikimedia.org/wikipedia/commons/x.jpg" } });
  assert.equal(wiki.portrait, undefined);

  const kept = withVerifiedPortrait({ slug: "cached-official", name: "Cached Official", portrait: { src: "/portraits/cached-official.jpg" } });
  assert.equal(kept.portrait.src, "/portraits/cached-official.jpg");
});

test("ZIP cards render verified thumbnails or an aria-hidden monogram and never leak a ZIP", () => {
  const lookup = readFileSync(new URL("../components/handheld/ZipLookup.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../app/handheld.css", import.meta.url), "utf8");
  assert.match(lookup, /verifiedPortraitSrc/);
  assert.match(lookup, /officialInitials/);
  assert.match(lookup, /zip-card-thumb/);
  assert.match(lookup, /zip-card-monogram/);
  assert.match(lookup, /loading="lazy"/);
  assert.match(lookup, /decoding="async"/);
  assert.match(lookup, /alt=""/);
  assert.match(lookup, /aria-hidden="true"/);
  assert.match(lookup, /object-cover object-top/);
  assert.match(css, /\.zip-card-thumb/);
  assert.match(css, /object-fit: cover/);
  assert.match(css, /object-position: top/);
  assert.doesNotMatch(lookup, /wikipedia|wikimedia|example\.com\/photo/i);
  assert.doesNotMatch(lookup, /[?&]zip=/);
});
