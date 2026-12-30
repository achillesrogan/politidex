"""Smith County local officials from official records.

Published names and offices are taken only from official Smith County pages:
  - https://www.smith-county.com/284/County-Judge
  - https://www.smith-county.com/281/Precinct-1
  - https://www.smith-county.com/280/Precinct-2
  - https://www.smith-county.com/279/Precinct-3
  - https://www.smith-county.com/278/Precinct-4
  - https://www.smith-county.com/272/County-Clerk
  - https://www.smith-county.com/269/District-Clerk
  - https://www.smith-county.com/270/District-Attorney
  - https://www.smith-county.com/265/Tax-Assessor
  - https://www.smith-county.com/264/Treasurer

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-smith-<office-or-precinct>.

  python3 ingest/local_smith.py --download
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, fetch, now_iso
from election_offices import official_local_host, register_local_hosts
from local_registry import (
    contains_pii,
    jurisdictions_map,
    normalize_official,
    snapshot_document,
    write_local_outputs,
)
from local_wave4b_parse import first_person_heading, usable_name

register_local_hosts("smith-county.com")

SITE = BUILD / "site"
SMITH_JUDGE = "https://www.smith-county.com/284/County-Judge"
SMITH_PRECINCTS_URLS = {
    1: "https://www.smith-county.com/281/Precinct-1",
    2: "https://www.smith-county.com/280/Precinct-2",
    3: "https://www.smith-county.com/279/Precinct-3",
    4: "https://www.smith-county.com/278/Precinct-4",
}
SMITH_CLERK = "https://www.smith-county.com/272/County-Clerk"
SMITH_DC = "https://www.smith-county.com/269/District-Clerk"
SMITH_DA = "https://www.smith-county.com/270/District-Attorney"
SMITH_TAX = "https://www.smith-county.com/265/Tax-Assessor"
SMITH_TREASURER = "https://www.smith-county.com/264/Treasurer"
SMITH_LOOKUP = "https://www.smith-county.com/275/Commissioners-Court"
SMITH_ELECTIONS = "https://www.smith-county.com/213/Elections"
SMITH_PRECINCTS = list(range(1, 5))
SMITH_COUNTYWIDE = {
    "county-judge": ("Smith County Judge", SMITH_JUDGE, "Smith County Judge"),
    "county-clerk": ("Smith County Clerk", SMITH_CLERK, "Smith County Clerk"),
    "district-clerk": ("Smith County District Clerk", SMITH_DC, "Smith County District Clerk"),
    "district-attorney": ("Smith County District Attorney", SMITH_DA, "Smith County District Attorney"),
    "tax-assessor-collector": ("Smith County Tax Assessor-Collector", SMITH_TAX, "Smith County Tax Assessor"),
    "treasurer": ("Smith County Treasurer", SMITH_TREASURER, "Smith County Treasurer"),
}


def smith_slug(office_key):
    return f"tx-smith-{office_key}"


def _row(name, office_key, office, source_url, source_name, extra=None):
    row = {
        "slug": smith_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "smith",
        "county_fips": "48423",
        "source_url": source_url,
        "roster_url": source_url,
        "source_name": source_name,
    }
    if extra:
        row.update(extra)
    return row


def parse_smith_pages(pages):
    officials = []
    for key, (office, url, source_name) in SMITH_COUNTYWIDE.items():
        name = first_person_heading(pages.get(key) or "")
        if usable_name(name):
            officials.append(_row(name, key, office, url, source_name, {"scope": "countywide"}))
    for number in SMITH_PRECINCTS:
        html = pages.get(f"commissioner-{number}") or ""
        name = first_person_heading(html)
        if usable_name(name):
            officials.append(_row(
                name,
                f"commissioner-{number}",
                f"Smith County Commissioner, Precinct {number}",
                SMITH_PRECINCTS_URLS[number],
                f"Smith County Precinct {number}",
                {"precinct": number, "scope": "precinct"},
            ))
    return officials


def build_official(row, member_html, retrieved_at):
    extra = {"fips": row["county_fips"]} if row.get("county_fips") else {}
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def expected_slugs():
    return (
        [smith_slug("county-judge")]
        + [smith_slug(f"commissioner-{n}") for n in SMITH_PRECINCTS]
        + [smith_slug(key) for key in SMITH_COUNTYWIDE if key != "county-judge"]
    )


def build(pages, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_smith_pages(pages or {})
    officials, profiles, claims, skipped = [], [], {}, []
    mapped = {row["slug"]: row for row in rows}
    for slug in expected_slugs():
        row = mapped.get(slug)
        if not row:
            skipped.append({"slug": slug, "reason": "official roster listing missing"})
            continue
        built = build_official(row, (member_pages or {}).get(slug), retrieved_at)
        if not built:
            skipped.append({"slug": slug, "reason": "official confirmation failed"})
            continue
        record, profile, new_claims = built
        officials.append(record)
        profiles.append(profile)
        claims.update(new_claims)
    snapshot = snapshot_document(
        officials,
        jurisdictions_map(["48423"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "smith_judge_url": SMITH_JUDGE,
            "smith_elections_url": SMITH_ELECTIONS,
            "smith_lookup_url": SMITH_LOOKUP,
            "note": "Published facts are confirmed against official Smith County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
        },
    )
    if contains_pii(snapshot) or contains_pii(profiles) or contains_pii(claims):
        raise SystemExit("local official snapshot still contains a personal contact field")
    for claim in claims.values():
        if not official_local_host(claim["source_url"]):
            raise SystemExit(f"claim source is not an official local host: {claim['source_url']}")
    return snapshot, profiles, claims


def read_html(path):
    return Path(path).read_text(encoding="utf-8", errors="replace")


def download_pages(raw=None):
    raw = Path(raw or (RAW / "local"))
    raw.mkdir(parents=True, exist_ok=True)
    mapping = {
        "smith-judge.html": ("county-judge", SMITH_JUDGE),
        "smith-clerk.html": ("county-clerk", SMITH_CLERK),
        "smith-dc.html": ("district-clerk", SMITH_DC),
        "smith-da.html": ("district-attorney", SMITH_DA),
        "smith-tax.html": ("tax-assessor-collector", SMITH_TAX),
        "smith-treasurer.html": ("treasurer", SMITH_TREASURER),
    }
    pages = {}
    html = {}
    for filename, (key, url) in mapping.items():
        text = fetch_text(url)
        (raw / filename).write_text(text, encoding="utf-8")
        html[filename] = text
        pages[key] = text
    for number, url in SMITH_PRECINCTS_URLS.items():
        filename = f"smith-precinct-{number}.html"
        text = fetch_text(url)
        (raw / filename).write_text(text, encoding="utf-8")
        html[filename] = text
        pages[f"commissioner-{number}"] = text
    html["pages"] = pages
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Smith County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--smith-judge-html")
    parser.add_argument("--smith-precinct-1-html")
    parser.add_argument("--smith-precinct-2-html")
    parser.add_argument("--smith-precinct-3-html")
    parser.add_argument("--smith-precinct-4-html")
    parser.add_argument("--smith-clerk-html")
    parser.add_argument("--smith-dc-html")
    parser.add_argument("--smith-da-html")
    parser.add_argument("--smith-tax-html")
    parser.add_argument("--smith-treasurer-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        pages = download_pages()["pages"]
    else:
        required = [
            args.smith_judge_html, args.smith_precinct_1_html, args.smith_precinct_2_html,
            args.smith_precinct_3_html, args.smith_precinct_4_html, args.smith_clerk_html,
            args.smith_dc_html, args.smith_da_html, args.smith_tax_html, args.smith_treasurer_html,
        ]
        if not all(required):
            parser.error("provide --download or official HTML paths")
        pages = {
            "county-judge": read_html(args.smith_judge_html),
            "commissioner-1": read_html(args.smith_precinct_1_html),
            "commissioner-2": read_html(args.smith_precinct_2_html),
            "commissioner-3": read_html(args.smith_precinct_3_html),
            "commissioner-4": read_html(args.smith_precinct_4_html),
            "county-clerk": read_html(args.smith_clerk_html),
            "district-clerk": read_html(args.smith_dc_html),
            "district-attorney": read_html(args.smith_da_html),
            "tax-assessor-collector": read_html(args.smith_tax_html),
            "treasurer": read_html(args.smith_treasurer_html),
        }
    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[smith_slug("county-judge")] = fetch_text(SMITH_JUDGE)
        except RuntimeError:
            member_pages[smith_slug("county-judge")] = ""
    snapshot, profiles, claims = build(pages, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
