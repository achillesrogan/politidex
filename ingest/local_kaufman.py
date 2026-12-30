"""Kaufman County local officials from official records.

Published names and offices are taken only from official Kaufman County pages:
  - https://www.kaufmancounty.net/directory.aspx?did=99
  - https://www.kaufmancounty.net/directory.aspx?did=94
  - https://www.kaufmancounty.net/directory.aspx?did=96
  - https://www.kaufmancounty.net/directory.aspx?did=97
  - https://www.kaufmancounty.net/directory.aspx?did=98

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-kaufman-<office-or-precinct>.

  python3 ingest/local_kaufman.py --download
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, fetch, now_iso
from election_offices import official_local_host, register_local_hosts
from local_registry import contains_pii, jurisdictions_map, normalize_official, snapshot_document, write_local_outputs
from local_wave4c_parse import directory_name

register_local_hosts("kaufmancounty.net")

SITE = BUILD / "site"
KAUFMAN_JUDGE = "https://www.kaufmancounty.net/directory.aspx?did=99"
KAUFMAN_PRECINCT_URLS = {
    1: "https://www.kaufmancounty.net/directory.aspx?did=94",
    2: "https://www.kaufmancounty.net/directory.aspx?did=96",
    3: "https://www.kaufmancounty.net/directory.aspx?did=97",
    4: "https://www.kaufmancounty.net/directory.aspx?did=98",
}
KAUFMAN_LOOKUP = "https://www.kaufmancounty.net/159/Commissioners-Court"
KAUFMAN_ELECTIONS = "https://www.kaufmancounty.net/237/Elections"
KAUFMAN_PRECINCTS = list(range(1, 5))


def kaufman_slug(office_key):
    return f"tx-kaufman-{office_key}"


def _row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": kaufman_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "kaufman",
        "county_fips": "48257",
        "source_url": source_url,
        "roster_url": source_url,
        "source_name": "Kaufman County Directory",
    }
    if extra:
        row.update(extra)
    return row


def parse_kaufman_pages(pages):
    officials = []
    judge = directory_name(pages.get("county-judge") or "", lambda title: re.search(r"County Judge", title, re.I))
    if judge:
        officials.append(_row(judge, "county-judge", "Kaufman County Judge", KAUFMAN_JUDGE, {"scope": "countywide"}))
    for number in KAUFMAN_PRECINCTS:
        name = directory_name(
            pages.get(f"commissioner-{number}") or "",
            lambda title, n=number: re.search(rf"Commissioner(?:\s*,)?(?:\s*-)?\s*(?:Pct\.?|Precinct)?\s*{n}\b", title, re.I)
            or re.fullmatch(r"Commissioner", title, re.I),
        )
        if name:
            officials.append(_row(
                name,
                f"commissioner-{number}",
                f"Kaufman County Commissioner, Precinct {number}",
                KAUFMAN_PRECINCT_URLS[number],
                {"precinct": number, "scope": "precinct"},
            ))
    return officials


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def expected_slugs():
    return [kaufman_slug("county-judge")] + [kaufman_slug(f"commissioner-{n}") for n in KAUFMAN_PRECINCTS]


def build(pages, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_kaufman_pages(pages or {})
    officials, profiles, claims, skipped = [], [], {}, []
    mapped = {row["slug"]: row for row in rows}
    for slug in expected_slugs():
        row = mapped.get(slug)
        if not row:
            skipped.append({"slug": slug, "reason": "official roster listing missing"})
            continue
        built = normalize_official(row, (member_pages or {}).get(slug), retrieved_at, extra={"fips": "48257"})
        if not built:
            skipped.append({"slug": slug, "reason": "official confirmation failed"})
            continue
        record, profile, new_claims = built
        officials.append(record)
        profiles.append(profile)
        claims.update(new_claims)
    snapshot = snapshot_document(
        officials,
        jurisdictions_map(["48257"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "kaufman_lookup_url": KAUFMAN_LOOKUP,
            "kaufman_elections_url": KAUFMAN_ELECTIONS,
            "note": "Published facts are confirmed against official Kaufman County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
    pages = {"county-judge": fetch_text(KAUFMAN_JUDGE)}
    html = {"kaufman-judge.html": pages["county-judge"]}
    (raw / "kaufman-judge.html").write_text(pages["county-judge"], encoding="utf-8")
    for number, url in KAUFMAN_PRECINCT_URLS.items():
        text = fetch_text(url)
        filename = f"kaufman-precinct-{number}.html"
        (raw / filename).write_text(text, encoding="utf-8")
        html[filename] = text
        pages[f"commissioner-{number}"] = text
    html["pages"] = pages
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Kaufman County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--kaufman-judge-html")
    parser.add_argument("--kaufman-precinct-1-html")
    parser.add_argument("--kaufman-precinct-2-html")
    parser.add_argument("--kaufman-precinct-3-html")
    parser.add_argument("--kaufman-precinct-4-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        pages = download_pages()["pages"]
    else:
        required = [args.kaufman_judge_html, args.kaufman_precinct_1_html, args.kaufman_precinct_2_html, args.kaufman_precinct_3_html, args.kaufman_precinct_4_html]
        if not all(required):
            parser.error("provide --download or official HTML paths")
        pages = {
            "county-judge": read_html(args.kaufman_judge_html),
            "commissioner-1": read_html(args.kaufman_precinct_1_html),
            "commissioner-2": read_html(args.kaufman_precinct_2_html),
            "commissioner-3": read_html(args.kaufman_precinct_3_html),
            "commissioner-4": read_html(args.kaufman_precinct_4_html),
        }
    snapshot, profiles, claims = build(pages, {})
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
