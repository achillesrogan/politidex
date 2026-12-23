import assert from "node:assert/strict";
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
  "https://legislature.ohio.us/",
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
