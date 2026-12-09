# Weekly source re-check

`.github/workflows/reverify.yml` runs every Monday at 14:00 UTC, and when someone starts it by hand. It runs `ingest/reverify_report.py`.

The script reads `data/build/site/claims.json` when that file is already on disk. It re-fetches the official source for each stored claim and writes `reverify-report.json`. The workflow uploads that file as an artifact. If the report lists a changed status or a dead link, it opens a GitHub issue for a person to review.

It does not write `claims.json`, it does not commit, and it does not publish a page. `ingest/verify.py` is a different command: that one updates claim status on disk and is not used here.

`data/build/` is not in git. On a normal GitHub checkout the claims file is absent, so the report says so and does not download a snapshot. A hand run on a machine that already has the snapshot can pass `--claims`.

`DATA_GOV_API_KEY` is read from the repository secret of that name when a Congress.gov or OpenFEC request needs it. The workflow does not print the secret. `CONGRESS_API_KEY` and `FEC_API_KEY` are used the same way when they are set.

The job starts only after this workflow is on the default branch.
