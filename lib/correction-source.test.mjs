import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SOURCE_LINK_ERROR, correctionSourceUrl, officialPrimarySourceHost } from "./correction-source.mjs";
import { correctionSource } from "./reply.mjs";

const allowed = [
  "https://www.congress.gov/member/ada-example",
  "https://www.fec.gov/data/candidate/H0XX00000/",
  "https://lda.gov/filings/public/filing/search/",
  "https://www.army.mil/article/example",
  "https://www.leg.state.mn.us/leg/legis",
  "https://www.sos.state.tx.us/",
  "https://www.ethics.state.tx.us/",
  "https://sos.mn.us/",
  "https://www.sos.mn.us/",
  "https://legislature.ohio.us/",
  "https://www.legislature.ohio.us/",
  "https://www.palegis.us/",
  "https://dccouncil.us/",
  "https://www.sos.state.co.us/pubs/elections/main.html",
  "https://www.sec.state.ma.us/divisions/elections/elections-and-voting.htm",
  "https://www.legis.state.ak.us/",
  "https://www.courtlistener.com/docket/123/example-v-example/",
  "https://courtlistener.com/docket/123/example-v-example/",
  "https://pacer.uscourts.gov/",
  "https://www.uscourts.gov/",
  "https://pacer.gov/",
];

const rejected = [
  "http://www.congress.gov/member/ada-example",
  "javascript:alert(1)",
  "data:text/html,hello",
  "https://bit.ly/abcd1234",
  "https://t.co/abcd1234",
  "https://tinyurl.com/abcd1234",
  "https://ow.ly/abcd1234",
  "https://goo.gl/abcd1234",
  "https://rb.gy/abcd1234",
  "https://is.gd/abcd1234",
  "https://x.com/example/status/1",
  "https://twitter.com/example/status/1",
  "https://facebook.com/example",
  "https://instagram.com/example",
  "https://tiktok.com/@example",
  "https://reddit.com/r/politics",
  "https://youtube.com/watch?v=abcdefghijk",
  "https://linkedin.com/in/example",
  "https://threads.net/@example",
  "https://bsky.app/profile/example",
  "https://medium.com/@example/post",
  "https://example.substack.com/p/post",
  "https://example.wordpress.com/post",
  "https://example.blogspot.com/post",
  "https://en.wikipedia.org/wiki/Example",
  "https://www.nytimes.com/example",
  "https://www.washingtonpost.com/example",
  "https://example.com/record",
  "https://user:pass@www.congress.gov/member/ada-example",
  "https://localhost/record",
  "https://127.0.0.1/record",
  "https://congress.gov.evil.example/member",
  "https://www.congress.gov:8443/member/ada-example",
  "https://k12.tx.us/record",
];

test("submitter source links accept official primary government records", () => {
  for (const href of allowed) {
    assert.equal(correctionSourceUrl(href), new URL(href).toString(), href);
    assert.equal(correctionSource(href), new URL(href).toString(), href);
  }
  assert.equal(officialPrimarySourceHost("www.congress.gov"), true);
  assert.equal(officialPrimarySourceHost("www.army.mil"), true);
  assert.equal(officialPrimarySourceHost("www.courtlistener.com"), true);
  assert.equal(officialPrimarySourceHost("www.leg.state.mn.us"), true);
});

test("submitter source links reject shorteners, social, blogs, news, and non-https", () => {
  for (const href of rejected) {
    assert.equal(correctionSourceUrl(href), null, href);
    assert.equal(correctionSource(href), null, href);
  }
  assert.equal(officialPrimarySourceHost("bit.ly"), false);
  assert.equal(officialPrimarySourceHost("x.com"), false);
  assert.equal(officialPrimarySourceHost("en.wikipedia.org"), false);
  assert.match(SOURCE_LINK_ERROR, /https/);
  assert.match(SOURCE_LINK_ERROR, /official primary government record/);
});

const spoofedStateUs = [
  "https://leg.example.us/record",
  "https://www.leg.example.us/record",
  "https://sos.notgovernment.us/",
  "https://ethics.evil.us/",
  "https://ethicscommission.phish.us/",
  "https://legislature.attacker.us/",
  "https://legis.private.us/bill",
  "https://statehouse.fake.us/",
  "https://sos.mn.us.evil.us/",
  "https://legislature.ohio.us.attacker.us/",
  "https://palegis.us.evil.us/",
  "https://not-sos.mn.us/",
  "https://fakesos.mn.us/",
  "https://example.us/record",
  "https://mn.us/record",
  "https://ohio.us/record",
];

test("submitter source links reject privately registered .us hosts that only look official", () => {
  for (const href of spoofedStateUs) {
    assert.equal(correctionSourceUrl(href), null, href);
    assert.equal(correctionSource(href), null, href);
    assert.equal(officialPrimarySourceHost(new URL(href).hostname), false, href);
  }
  assert.equal(officialPrimarySourceHost("leg.example.us"), false);
  assert.equal(officialPrimarySourceHost("sos.notgovernment.us"), false);
  assert.equal(officialPrimarySourceHost("ethics.evil.us"), false);
  assert.equal(officialPrimarySourceHost("sos.mn.us"), true);
  assert.equal(officialPrimarySourceHost("www.sos.mn.us"), true);
  assert.equal(officialPrimarySourceHost("legislature.ohio.us"), true);
  assert.equal(officialPrimarySourceHost("www.palegis.us"), true);
  assert.equal(officialPrimarySourceHost("dccouncil.us"), true);
  assert.equal(officialPrimarySourceHost("www.leg.state.mn.us"), true);
  assert.equal(officialPrimarySourceHost("www.sos.state.co.us"), true);
  assert.equal(officialPrimarySourceHost("www.sec.state.ma.us"), true);
  assert.equal(officialPrimarySourceHost("k12.tx.us"), false);
});

test("election-office .us links used by the repo stay on the official allowlist", () => {
  const offices = JSON.parse(readFileSync(new URL("../data/geo/election-offices.json", import.meta.url), "utf8"));
  const usHrefs = Object.values(offices.offices)
    .flatMap((office) => [office.election_url, office.address_lookup_url])
    .filter((href) => {
      try {
        return new URL(href).hostname.toLowerCase().endsWith(".us");
      } catch {
        return false;
      }
    });
  assert.ok(usHrefs.length >= 2);
  for (const href of usHrefs) {
    assert.equal(correctionSourceUrl(href), new URL(href).toString(), href);
    assert.equal(officialPrimarySourceHost(new URL(href).hostname), true, href);
  }
});
