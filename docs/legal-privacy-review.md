# Privacy and legal review brief

This note is not legal advice. It is a description of what the code and the published pages do, plus questions for a lawyer. The maintainer commissions that review. Nothing here changes `/privacy`, `/terms`, `/methodology`, or `/about`. Those pages keep the wording already published there.

Contacts used by the site are `editor@politidex.icu` and `corrections@politidex.icu`.

## Two different “people” lists

`/people` is the public catalog of officeholders. A card shows a current member of Congress or an executive officeholder: name, office, chamber, state, district when the record has one, party as a text label, current full-committee assignments, and an official portrait when the stored source is a `.gov` image. It is not a donor list. With no data snapshot in the checkout, the page says member profiles are not in that checkout.

`ingest/people_index.py` is a separate donor index. It is not a page on the site. It is written to publish a person only when itemized FEC rows that match on last name, first name, middle name, suffix, city, and state total at least $10,000.00. Name alone does not join two rows. A published record in that design would show name, city, state, employer, and occupation, and one row for each gift with its date, amount, committee id, and source. Street, ZIP, phone, and email are in a hidden-field list and are not stored for publication. The module states that the 2026 individual-contributions file was not downloaded for this checkpoint and that no real person is published from it. `data/people/review.json` is the scope note. The live site does not serve that index.

## What an account holds

The accounts database is described in `db/accounts.sql` and `lib/auth-account.mjs`.

- `users`: id, name, email, email verification time, image, newsletter opt-in (default off), the time the newsletter was turned on, and the consent wording version (`2026-11-30`). Email sign-in does not require a name or an image. The columns exist because the Auth.js adapter defines them.
- `verification_token`: the sign-in link token, the email it was sent to, and an expiry. The link is described on `/privacy` as working for 15 minutes.
- `sessions`: a session token and an expiry. `/privacy` says a session expires 30 days after it is created or refreshed.
- `accounts`: provider tokens if a sign-in provider stores them. Email magic-link sign-in uses the verification token and the session row.
- `sign_in_limits`: a kind, a hash of an IP address or of an email address, and a time. The table does not store the raw address or the raw email. Sign-in rows are for limiting how often a link is sent. A separate kind, `bot-deep`, is the deep-record request limit. The people-catalog limit is described as process memory, not this table.
- `taste_views`: a hash of a network address, a hash of an entry slug, and the time that entry was opened. The row is not tied to an account id.

The browser cookie `px_taste` is httpOnly, lasts 30 days, and holds short hashes of up to three entry slugs. It does not hold an email address or a raw IP address. `/privacy` says those hashes can be matched back to the public list of about 562 politicians.

`px_display` is localStorage in the browser for text size and density. `/privacy` says it is not a cookie and is not sent to the server.

`politidex.seen` is localStorage in the browser. It holds the slugs of entries opened on that device and a count of those slugs. It is not a cookie, it is not sent to the server, and it is not a score. The accounts database does not store it.

There is no saved-member list and no seen-entry list in the accounts database.

## Retention and deletion

From the SQL and the account-deletion statements:

- Deleting an account removes that email’s verification tokens, the email’s sign-in limit rows, the user’s sessions, the user’s provider-account rows, and the user row (including the newsletter preference).
- Account deletion does not delete `taste_views`. Those rows are keyed by a hash of the network address, not by the user id.
- Expired verification tokens and expired sessions are deleted when that cleanup runs.
- The cleanup statement for `sign_in_limits` deletes rows whose time is at least one hour old.
- `taste_views` rows older than 30 days are deleted when that cleanup runs, or when the deep-record gate reads the table. `/privacy` says each network row is removed 30 days after that entry was opened, and that opening another entry does not refresh the older row. The insert uses `on conflict do nothing`, which matches that sentence.
- `/privacy` says the deep-record request limit deletes its rows on the next request once they are at least 10 minutes old, and that the catalog limit keeps the same kind of hash in memory for 10 minutes.
- Resend is the mail sender named on `/privacy`. No newsletter is sent yet.

The accounts migration is a SQL file. This brief does not run it.

## Corrections

`/corrections` renders `data/manual/corrections-log.json`. That file’s `entries` array is empty and `updated` is `2026-11-11`. The page says no corrections have been logged yet. A reader reports an error to `corrections@politidex.icu`. The page says a report is checked against the cited source.

## Source terms already stated on the site

`/data-sources` lists the sources the site says it uses, and the terms it states for each:

- Congress.gov API, House Clerk roll calls and member XML, Senate roll calls and committee XML, Senate contact XML, and the White House Cabinet page: described as U.S. government work.
- OpenFEC and the 2026 FEC bulk files: public records, with the restriction that individual contributor information may not be sold or used to solicit contributions or for commercial purposes (52 U.S.C. § 30111(a)(4)). The page says Politidex shows committee-level data only.
- LDA.gov filings: the site says the retrieval date must be cited, the Senate Office of Public Records cannot vouch for accuracy after retrieval, and the Senate seal is not used.
- unitedstates/congress-legislators: CC0 1.0, used as an index. The page says facts are verified against official sources.

`/terms` says the code is AGPL-3.0-or-later and that original compilations may be reused under CC BY 4.0 where the underlying sources allow. It repeats the FEC statute sentence. Those sentences are the approved page, not a lawyer’s opinion. `/terms` says so.

The data-sources page also says unsourced social-media claims, leaked documents, paywalled opposition research, and scraped news text are not used, and that the OpenSecrets public API and the ProPublica Congress API are not used.

## Section 230, defamation, and a right of correction

These are questions, not conclusions.

- The site writes its own pages from official records. It is not a comment forum and it does not host reader posts. A lawyer should say whether 47 U.S.C. § 230 applies to those pages at all.
- Official records can be late or wrong. `/terms` tells the reader to check the linked source and says the maintainers are not responsible for decisions a reader makes, to the extent the law allows. A lawyer should review that sentence. It was not written as a contract.
- A compilation can still be defamatory if a stated fact is false, even when the project intended to copy an official record. The corrections log is the process the site describes. A lawyer should say whether that process is enough, and for whom.
- A right of correction for a private person is a different question from a correction about a public official. The donor index is not published. If it is turned on later, a lawyer should review it before any person is named. The $10,000 threshold and the match rule are engineering rules, not a legal standard.
- FEC individual-contributor data, even when unpublished, is still subject to 52 U.S.C. § 30111(a)(4) if the project holds the file. The code says this checkpoint does not download `indiv26.zip`. A lawyer should confirm what “holding” the file later would require.
- Account data (email, session, newsletter choice) is separate from the public record. A lawyer should say which privacy law applies to that database, including deletion of `taste_views`, which account deletion does not remove.
- `/privacy` and `/terms` are drafts in the sense that `/terms` says the words may change. A lawyer should say whether they are fit to leave up, and what to add. Do not treat this brief as that review.

## Open questions for the lawyer the maintainer hires

1. Does § 230 apply to pages Politidex writes from official records?
2. Is the liability sentence on `/terms` the sentence the project should use?
3. Is the corrections process enough for public officials, and what must be offered to a private person if the donor index is ever published?
4. Does the project need a records policy for `taste_views` and sign-in hashes beyond the retention already coded?
5. What notice is required before the donor index, or any list of private people, is published?
6. Are the FEC, LDA, Congress.gov, and CC BY statements on the site accurate for the way the files are stored and shown?
7. Who is the data controller for the accounts database, and is the current deletion path complete?

Until that review is done, this file does not authorize a new public claim, a new privacy sentence, or turning the donor index on.
