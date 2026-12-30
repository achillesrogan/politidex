"""Jefferson County local officials from official records.

Published names and offices are taken only from official Jefferson County pages:
  - https://jeffersoncountytx.gov/comm_crt/commlink.htm

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-jefferson-<office-or-precinct>.

  python3 ingest/local_jefferson.py --download
  python3 ingest/local_jefferson.py --jefferson-court-html PATH
"""
from __future__ import annotations

import argparse
import re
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
from local_wave4b_parse import PERSON_NAME, clean_person_name, page_text, usable_name

register_local_hosts("jeffersoncountytx.gov", "jeffcotx.us")

SITE = BUILD / "site"
JEFFERSON_COURT = "https://jeffersoncountytx.gov/comm_crt/commlink.htm"
JEFFERSON_LOOKUP = "https://jeffersoncountytx.gov/comm_crt/commlink.htm"
JEFFERSON_HOME = "https://jeffersoncountytx.gov/"
JEFFERSON_PRECINCTS = list(range(1, 5))


def jefferson_slug(office_key):
    return f"tx-jefferson-{office_key}"


def _row(name, office_key, office, extra=None):
    row = {
        "slug": jefferson_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "jefferson",
        "county_fips": "48245",
        "source_url": JEFFERSON_COURT,
        "roster_url": JEFFERSON_COURT,
        "source_name": "Jefferson County Commissioners Court",
    }
    if extra:
        row.update(extra)
    return row


def parse_jefferson_court(html):
    text = page_text(html)
    officials = []
    seen = set()
    judge = re.search(rf"({PERSON_NAME})\s*,\s*County Judge", text)
    if judge:
        name = clean_person_name(judge.group(1))
        if usable_name(name):
            seen.add("county-judge")
            officials.append(_row(name, "county-judge", "Jefferson County Judge", {"scope": "countywide"}))
    for match in re.finditer(
        rf"({PERSON_NAME})\s*,\s*Comm\.\s*Pct\.\s*([1-4])",
        text,
    ):
        name = clean_person_name(match.group(1))
        number = int(match.group(2))
        if not usable_name(name) or number not in JEFFERSON_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            name,
            f"commissioner-{number}",
            f"Jefferson County Commissioner, Precinct {number}",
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
    return [jefferson_slug("county-judge")] + [jefferson_slug(f"commissioner-{n}") for n in JEFFERSON_PRECINCTS]


def build(jefferson_court_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_jefferson_court(jefferson_court_html)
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
        jurisdictions_map(["48245"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "jefferson_court_url": JEFFERSON_COURT,
            "jefferson_home_url": JEFFERSON_HOME,
            "jefferson_lookup_url": JEFFERSON_LOOKUP,
            "note": "Published facts are confirmed against official Jefferson County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
    text = fetch_text(JEFFERSON_COURT)
    (raw / "jefferson-court.html").write_text(text, encoding="utf-8")
    return {"jefferson-court.html": text}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Jefferson County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--jefferson-court-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        court_html = download_pages()["jefferson-court.html"]
    else:
        if not args.jefferson_court_html:
            parser.error("provide --download or official HTML paths")
        court_html = read_html(args.jefferson_court_html)
    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[jefferson_slug("county-judge")] = fetch_text(JEFFERSON_COURT)
        except RuntimeError:
            member_pages[jefferson_slug("county-judge")] = ""
    snapshot, profiles, claims = build(court_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
