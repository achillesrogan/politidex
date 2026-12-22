# Correction pre-verification

This note describes a later automated check for a submitted correction. It is not part of `npm run build`. `POLITIDEX_RIGHT_OF_REPLY` stays off unless it is exactly `1`. Nothing in this design publishes a correction.

## Goal

A person still accepts or rejects every submission. Automation may only prepare a structured draft verdict for that review. The public log changes only after that person accepts the draft.

## Pipeline

1. **Allowlist the cited link.** The submitter source must be `https` and must pass the same official-primary-record check used at submit time (`lib/correction-source.mjs`). Allowed hosts are `.gov`, `.mil`, official state `.us` legislature, Secretary of State, and ethics sites, and public federal court dockets such as `courtlistener.com`, `pacer.gov`, and `uscourts.gov`. Shorteners, social sites, blogs, news pages, and wiki pages are refused. A refused link never reaches a fetch.

2. **Fetch the cited record safely.** Fetch only after the allowlist check. Reuse the SSRF rules already used by `scripts/check-links.mjs`:
   - `https` only, no credentials, default port 443
   - resolve DNS and refuse private, loopback, link-local, and mapped addresses
   - follow redirects only onto another allowlisted host, with a small hop limit
   - cap body size and total time
   - do not send cookies, API keys, or reviewer credentials
   A fetch that fails, times out, or lands off the allowlist produces a draft verdict of `unreadable`. It does not publish.

3. **Compare against the current claim.** Read the stored claim for the cited page. Compare the fetched excerpt or field value with the claim text and with the submitter statement. Record whether the official record supports the current claim, supports the requested change, or is inconclusive. Do not rewrite the claim in this step.

4. **Queue a structured draft verdict.** Store a private draft for review, for example:
   - submission id
   - cited URL and final URL after safe redirects
   - fetch time
   - allowlist result
   - excerpt or field value read from the record
   - comparison: `supports_claim`, `supports_correction`, `inconclusive`, or `unreadable`
   - suggested `was` / `now` text
   The draft is not a public log entry. The submitter email and statement stay on the private review row under the existing retention rules.

5. **Human approval gate.** A reviewer reads the draft, the cited record, and the current page. Accepting the submission is the only path that writes a public corrections entry. Declining leaves the public log unchanged. Automation cannot skip this gate, cannot publish on a timer, and cannot treat a passing comparison as acceptance.

## What this does not do

- It does not turn `POLITIDEX_RIGHT_OF_REPLY` on.
- It does not re-fetch sources during `npm run build`.
- It does not change `/methodology` or `/about`.
- It does not remove an accepted public entry except for a legal, privacy, or PII reason. Later changes to an accepted entry are dated follow-up notes.
