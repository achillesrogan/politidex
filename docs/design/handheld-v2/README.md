# Handheld v2 design reference

This folder is a **static visual mockup**, not shipped site code. It records the approved handheld direction (teal/slate device shell, split LCD screens, labeled record bars) so a later implementation can match it, including a phone-sized field reference for voters. Do not deploy these files; `.vercelignore` excludes `docs/design/` from the Vercel upload.

To preview locally, serve this folder over HTTP (for example, `python3 -m http.server`) and open `index.html`. Opening the HTML as a `file://` page will not load `sample-data.json`.

`sample-data.json` is a 3-member slice (Terri A. Sewell, Shelley Moore Capito, Tammy Baldwin) so the pages can render without bundling the full 24-member catalog, `members.json`, `data.js`, or portrait files. Official Congress.gov portrait URLs are used at runtime. The three above-the-fold screenshots (`index-fold-1280x800.png`, `entry-fold-1280x800.png`, `entry-mobile-390.png`) show the original 24-member mockup.

`extract_data.py` is the script that built the mockup catalog from official source files. It is reference material, not runtime. If you rerun it, set `POLITIDEX_DATA_ROOT` and `POLITIDEX_MOCKUP_OUT`. It does not read API keys.

## Data sources used

Every figure in the mockup is taken from an official public record. No values were invented. The working copy used for extraction did not include `data/build/site`.

- **Congress.gov** career compilation and member records: terms, first year, career path, sponsored and cosponsored counts, 119th-Congress sponsored items, official portraits and attributions.
- **Office of the Clerk, U.S. House**, MemberData.xml: current House full-committee assignments (publish date November 3, 2026).
- **U.S. Senate committee roster XML**: current Senate full-committee assignments.
- **unitedstates/congress-legislators**: current chamber leadership titles and Senate class.
- **Federal Election Commission** 2025–26 all-candidates summary (weball) for total receipts and the official aggregate from other political committees; pas2 (type 24K, memo rows excluded) and the committee master for the top committee-level givers and FEC interest group category.

A reported contribution or committee assignment is a fact in the public record. It is not, by itself, evidence of coordination, influence, or wrongdoing.

Contacts for this mockup, as on the live site, are editor@politidex.icu and corrections@politidex.icu.

## Known gaps

- This is design reference HTML, not the production Next.js UI.
- The sample catalog has 3 members, so the grid and the Seen counter (`n/3`) do not match the original 24-member catalog. Segmented bar *lengths* still use the largest value among those 24 members, which is stored as `stat_maxima` in `sample-data.json`. The Record tab states that bar length is not a score or rank.
- FEC figures come from the official weball and pas2 bulk files, not OpenFEC profile aggregates. The five committee givers on the Givers tab are net type-24K totals from pas2 and may not match the official weball aggregate shown on Record, or production’s OpenFEC Schedule B-by-recipient file.
- When a member has more than one FEC candidate ID, the 2025–26 weball row with the larger receipts is shown, matching the production ingest rule.
- Detailed commercial “industry” codes are not in the current build; giver labels use the FEC interest group category and connected organization when listed.
- Senate committee roster copies and `legislators-current.json` in the working copy did not store a retrieval date. House committee as-of dates use the Clerk publish date.
- Subcommittees are omitted, as in the production build. Sponsored “learnset” items skip amendments.
- Individual donors are not shown. The live people index remains off pending legal and privacy review.
- Narrative biographical sketches and offices held before Congress are not in the current build. The Note tab restates official congressional terms only.
- Compare is a disabled Phase 2 placeholder. This reference is not a score, rank, battle, or “power” meter.
