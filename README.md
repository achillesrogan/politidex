# Politidex

Politidex is a non-profit, open-source public record of who holds power in the
United States and how they are connected. It uses AI for the public good:
making official public records — votes, filings, disclosures, and campaign
finance totals that are already free to read, but hard to work through —
easier to explore, with every published fact tied to a source anyone can open
and check.

The current site covers **profiles of current federal officeholders** and the
**documented connections** between them. Each profile has a Connections panel
for committee contributions, lobbying-disclosure matches, independent
expenditures, and covered-position (revolving-door) records, and there are
pages for organizations that appear in those records. **Election results are
not part of the site.**

Politidex is in development. A pre-launch site is available at
[https://www.politidex.icu](https://www.politidex.icu), and search indexing is off
(`noindex`) until a public launch is approved.

## Verification standard

No unverified claim reaches the site. Every rendered fact is a claim object
with a source URL, a retrieval time, a supporting excerpt, and a machine check
that can re-confirm it. The build checks that each referenced claim has a
source URL, a retrieval time, an excerpt, a check spec, and a status, and it
fails if a rendered fact lacks a verified source. It does not re-fetch the
official source.

AI may help find, organize, and draft plain-language restatements, but it
never publishes on its own. A draft is meant only to restate stored claims.
`npm run build` does not re-fetch sources and does not run a second pass over
those sentences. It checks that each referenced claim has a source URL, a
retrieval time, an excerpt, a check spec, and a status, and that each rendered
fact uses a verified claim. Automated checks gate every fact. Humans
spot-check. They do not approve every AI-drafted summary. See `/methodology`.

CI gates:

- `ingest/test_match_validation.py` (prebuild): regression tests for lobbying
  name/bill match rules and independent-expenditure notice deduplication.
- `scripts/check-claims.mjs` (prebuild): every referenced claim exists and has
  a source URL, retrieval time, excerpt, check spec, and status.
- `scripts/check-rendered.mjs` (postbuild): every prerendered page is scanned;
  the build fails if a rendered fact lacks a verified claim, if a page is
  missing `noindex`, if a source map would ship, if a key pattern appears in
  client JavaScript, or if a banned or private denylist term appears. The
  official repository URL (`https://github.com/achillesrogan/politidex`) is
  ignored by the denylist scan so it can appear in the footer and About page.

Templates render a verified fact through `<Fact claim=…>`. An unverified claim
shows “Not yet verified” and does not show the claim’s value.

GitHub Actions runs a `checks` job on every pull request. The job uses Node.js 22 and Python 3.11. It runs
`npm ci`, then `npm run build` (the node tests, the Next.js build, and
`check-rendered`), then the OPSEC scan, then gitleaks. CI has no data snapshot,
so it builds about 20 pages. The OPSEC scan reads
`.opsec-denylist`. If the `OPSEC_DENYLIST` repository secret is set, the job
uses that comma-separated list and does not print it. Otherwise it uses
`.opsec-denylist.example`.

These are the checks to require before a merge. Turn them on in the
repository’s branch protection settings (the `checks` status). This file does
not change those settings.

## Setup

You need Node.js 20+ and Python 3.11+ (the ingest scripts use the Python
standard library only). Optional headless fetching uses `playwright-core`.

```bash
git clone <this-repository>
cd politidex
npm install
```

API keys are read **only** from environment variables. Use `DATA_GOV_API_KEY`
for a single [api.data.gov](https://api.data.gov/signup/) key (free), or set
`CONGRESS_API_KEY` / `FEC_API_KEY` if you keep them separate. Keys are never
written to files, logs, claim objects, or the client bundle; stored URLs have
`api_key` stripped. `.env*` is gitignored.

`scripts/unpack-data.mjs` runs only in a hosted build when the `VERCEL`
environment variable is set, so a local deploy bundle cannot overwrite files
on disk.

### Site without data pages

```bash
POLITIDEX_DATA=0 npm run build && npm start
```

### Regenerate federal data

Raw snapshots land in `data/raw/` and the verified site snapshot in
`data/build/`. Neither directory is in git; they are large and can be
rebuilt from official sources:

```bash
# export DATA_GOV_API_KEY=   # set in your environment; do not commit it
cd ingest
python3 votes.py            # House Clerk + Senate roll calls (no key needed)
python3 fec.py              # OpenFEC totals (needs DATA_GOV_API_KEY)
python3 congress.py         # Congress.gov members and bills (needs DATA_GOV_API_KEY)
# Committee rosters and the Cabinet page are fetched from clerk.house.gov,
# senate.gov, and whitehouse.gov (see PLAN.md).
python3 build.py            # claim objects
python3 connections_fec.py  # official FEC bulk 24K + independent expenditures
python3 connections_lda.py --crawl   # official LDA quarterly filings (resumable)
python3 connections_lda.py --match
python3 connections_build.py         # merge connection claims; does not wipe existing claims
python3 verify.py           # optional live re-check; not part of npm run build
python3 moneyflow.py fetch             # official FEC bulk files for the 2026 cycle (no API key)
python3 moneyflow.py build             # pilot money-flow shards; fails if a shard does not reconcile
python3 verify.py --stage connections
python3 summaries.py        # optional drafts; not part of npm run build
python3 ingest/geo_crosswalk.py --download --congress 120   # Census ZCTA-to-district snapshot; falls back if the 120th file is unpublished
python3 ingest/geo_crosswalk.py --relationship data/raw/geo/tab20_cd11920_zcta520_natl.txt --congress 119 --sld --sld-year 2024 --state TX --local-pilot
python3 ingest/election_offices.py                         # official state election-office links
python3 ingest/candidates_fec.py --download                # 2027/2028 FEC filings; mailing addresses dropped
python3 ingest/vote_patterns.py                            # neutral roll-call pattern counts
python3 ingest/bill_summaries.py --download                # official Congress.gov titles and CRS summaries for every unique voted bill; --limit N is a smoke-run cap only
python3 ingest/state_legislature_tx.py --download          # Texas legislators; Open States is an index only
python3 ingest/local_houston_harris.py --download          # Houston / Harris County local officials from official pages
python3 ingest/local_austin_travis.py --download           # Austin / Travis County local officials from official pages
python3 ingest/local_fortworth_tarrant.py --download       # Fort Worth / Tarrant County local officials from official pages
python3 ingest/local_dallas.py --download                  # Dallas / Dallas County local officials from official pages
python3 ingest/local_sanantonio_bexar.py --download        # San Antonio / Bexar County local officials from official pages
python3 ingest/local_elpaso.py --download                  # El Paso / El Paso County local officials from official pages
python3 ingest/local_collin_plano.py --download            # Collin County / Plano local officials from official pages
python3 ingest/local_denton.py --download                  # Denton County / City of Denton local officials from official pages
python3 ingest/local_hidalgo_mcallen.py --download         # Hidalgo County / McAllen local officials from official pages
python3 ingest/local_fort_bend_sugar_land.py --download    # Fort Bend County / Sugar Land local officials from official pages
python3 ingest/local_montgomery_conroe.py --download       # Montgomery County / Conroe local officials from official pages
python3 ingest/local_williamson_round_rock.py --download   # Williamson County / Round Rock local officials from official pages
python3 ingest/local_cameron_brownsville.py --download     # Cameron County / Brownsville local officials from official pages
python3 ingest/local_texas.py --download                   # merge Houston, Austin, Fort Worth, Dallas, San Antonio, El Paso, Collin/Plano, Denton, Hidalgo/McAllen, Fort Bend/Sugar Land, Montgomery/Conroe, Williamson/Round Rock, and Cameron/Brownsville local snapshots
cd ..
npm run build               # prebuild runs match tests; build fails if any rendered fact lacks a verified claim
```

`ingest/moneyflow.py` builds the campaign money-flow graph for the 2026 cycle from
FEC bulk files (committee master, committee-to-committee transactions,
contributions to candidates, operating expenditures, and the PAC and party
summary). It does not read an API key and does not download individual
contribution files. Pilot shards are written to `data/moneyflow/`. Official money-flow rows for a politician appear on that official’s `/p/[slug]` profile. The retired `/money-flow` route redirects to Browse.
The web app loads a shard through its API and does not import the files into
the client. Individual contributor names are not in those shards. A committee whose itemized disbursements do not fit
under the official summary total is not given a shard.

`ingest/people_index.py` is a separate donor index. It can read the FEC
individual-contributions file, which stays in `data/raw/` and is not committed.
A person is published only when matching itemized rows total at least
$10,000.00. Rows are not joined on a name alone. The 2026 file is about 2.42 GB
compressed, so this checkpoint does not download it and does not publish any
real person. `data/people/review.json` is the scope note for that decision.

The public corrections log is `data/corrections.json`.
Editor-approved summaries live in `data/review-queue/` (gitignored) and
render only when their status is `approved`.

Official election results data is not included. The `/elections-2026` and
`/elect/*` routes redirect to `/`.

## Contributing

Bug reports, source corrections, and code improvements are welcome.

- **Factual corrections** about something published on the site: email
  [corrections@politidex.icu](mailto:corrections@politidex.icu) with the page
  URL, what is wrong, and a link to the official record. The public log is
  at `/corrections`.
- **Code and documentation:** open an issue or pull request. Please do not
  commit API keys, `.env` files, `data/raw/`, `data/build/`, election results
  files, unpublished investigation notes, or a real `.opsec-denylist`. Copy
  `.opsec-denylist.example` to `.opsec-denylist` for local OPSEC checks, or
  set `OPSEC_DENYLIST`.
- Do not submit unsourced claims, scraped news text, or model output as a
  fact source. Official records only.

## Security

Please report vulnerabilities privately to
[editor@politidex.icu](mailto:editor@politidex.icu). See `SECURITY.md`.

## License

- **Code** in this repository is licensed under the GNU Affero General Public
  License v3.0 or later. See `LICENSE`.
- **Politidex-produced data** (verified claim objects, compilations, and
  derived analysis) is licensed under CC BY 4.0, with attribution to
  Politidex. Upstream sources keep their own terms: congress-legislators is
  CC0 1.0, and U.S. government works are generally public domain
  (17 U.S.C. § 105). See `DATA-LICENSE.md`.
