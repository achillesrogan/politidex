import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const terms = readFileSync(new URL("../app/(site)/terms/page.tsx", import.meta.url), "utf8");
const method = readFileSync(new URL("../app/(site)/methodology/page.tsx", import.meta.url), "utf8");
const footer = readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
const login = readFileSync(new URL("../components/handheld/HeaderSignIn.tsx", import.meta.url), "utf8");
const site = readFileSync(new URL("../lib/site.ts", import.meta.url), "utf8");

test("the terms page states only the rules the site can support", () => {
  assert.match(terms, /free to read/);
  assert.match(terms, /not a paid product/);
  assert.match(terms, /is legal, financial, medical, or voting advice/);
  assert.match(terms, /not an endorsement/);
  assert.match(terms, /not affiliated with any campaign, political party, or government body/);
  assert.match(site, /editor@politidex\.icu/);
  assert.match(site, /corrections@politidex\.icu/);
  assert.match(terms, /SITE\.correctionsEmail/);
  assert.match(terms, /SITE\.editorEmail/);
  assert.match(terms, /Do not scrape the site/);
  assert.match(terms, /too many requests/);
  assert.match(terms, /href="\/privacy"/);
  assert.match(terms, /until the network allowance is used/);
  assert.equal(terms.includes("asked to slow down"), false);
  assert.match(terms, /15 minutes/);
  assert.match(terms, /offered as it is/);
  assert.match(terms, /Correction and right-of-reply submissions are reviewed by a person/);
  assert.match(terms, /Nothing is published automatically/);
  assert.match(terms, /Politidex may decline a submission or edit it before it is logged/);
  assert.equal(/donation-funded|we accept donations|Donate/i.test(terms), false);
  assert.equal(/saved members|seen entries/i.test(terms), false);
});

test("the methodology page drops a public data API and describes the real check", () => {
  assert.match(method, /There is no public open-data API/);
  assert.match(method, /source URL/);
  assert.match(method, /retrieval time/);
  assert.match(method, /Automated checks gate every fact/);
  assert.match(method, /does not re-fetch those sources/);
  assert.match(method, /does not run a second pass/);
  assert.match(method, /Automated checks gate every fact/);
  assert.match(method, /Humans spot-check/);
  assert.equal(method.includes("reviews matches that were held back"), false);
  const about = readFileSync(new URL("../app/(site)/about/page.tsx", import.meta.url), "utf8");
  const home = readFileSync(new URL("../components/HomeOverview.tsx", import.meta.url), "utf8");
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  for (const copy of [about, method, home, readme]) {
    assert.equal(copy.includes("approves every"), false);
  }
  assert.match(method, /SITE\.correctionsEmail/);
  assert.match(method, /SITE\.editorEmail/);
  assert.match(method, /href="\/corrections"/);
});

test("the footer and the login page link terms and privacy", () => {
  assert.match(footer, /href="\/terms"/);
  assert.match(footer, /href="\/privacy"/);
  assert.match(login, /href="\/terms"/);
  assert.match(login, /href="\/privacy"/);
});
