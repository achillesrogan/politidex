"""Ector County local officials from official records.

Published names and offices are taken only from official Ector County pages:
  - https://www.co.ector.tx.us/directory.aspx?did=16

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-ector-<office-or-precinct>.

  python3 ingest/local_ector.py --download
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
from local_wave4c_parse import directory_entries
from local_wave4b_parse import usable_name

register_local_hosts("co.ector.tx.us", "ectorcountytx.gov")

SITE = BUILD / "site"
ECTOR_COURT = "https://www.co.ector.tx.us/directory.aspx?did=16"
ECTOR_LOOKUP = ECTOR_COURT
ECTOR_ELECTIONS = "https://www.co.ector.tx.us/271/Elections"
ECTOR_PRECINCTS = list(range(1, 5))


def ector_slug(office_key):
    return f"tx-ector-{office_key}"


def _row(name, office_key, office, extra=None):
    row = {
        "slug": ector_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "ector",
        "county_fips": "48135",
        "source_url": ECTOR_COURT,
        "roster_url": ECTOR_COURT,
        "source_name": "Ector County Commissioners Court Directory",
    }
    if extra:
        row.update(extra)
    return row


def parse_ector_court(html):
    officials = []
    seen = set()
    for name, title in directory_entries(html):
        if not usable_name(name):
            continue
        if re.search(r"County Judge", title, re.I) and "county-judge" not in seen:
            seen.add("county-judge")
            officials.append(_row(name, "county-judge", "Ector County Judge", {"scope": "countywide"}))
            continue
        match = re.search(r"Precinct\s*([1-4])\s*Commissioner|Commissioner,?\s*Precinct\s*([1-4])", title, re.I)
        if not match:
            continue
        number = int(match.group(1) or match.group(2))
        if number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            name,
            f"commissioner-{number}",
            f"Ector County Commissioner, Precinct {number}",
            {"precinct": number, "scope": "precinct"},
        ))
    return officials


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def expected_slugs():
    return [ector_slug("county-judge")] + [ector_slug(f"commissioner-{n}") for n in ECTOR_PRECINCTS]


def build(ector_court_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_ector_court(ector_court_html)
    officials, profiles, claims, skipped = [], [], {}, []
    mapped = {row["slug"]: row for row in rows}
    for slug in expected_slugs():
        row = mapped.get(slug)
        if not row:
            skipped.append({"slug": slug, "reason": "official roster listing missing"})
            continue
        built = normalize_official(row, (member_pages or {}).get(slug), retrieved_at, extra={"fips": "48135"})
        if not built:
            skipped.append({"slug": slug, "reason": "official confirmation failed"})
            continue
        record, profile, new_claims = built
        officials.append(record)
        profiles.append(profile)
        claims.update(new_claims)
    snapshot = snapshot_document(
        officials,
        jurisdictions_map(["48135"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "ector_lookup_url": ECTOR_LOOKUP,
            "ector_elections_url": ECTOR_ELECTIONS,
            "note": "Published facts are confirmed against official Ector County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
    text = fetch_text(ECTOR_COURT)
    (raw / "ector-court.html").write_text(text, encoding="utf-8")
    return {"ector-court.html": text}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Ector County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--ector-court-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        court_html = download_pages()["ector-court.html"]
    else:
        if not args.ector_court_html:
            parser.error("provide --download or official HTML paths")
        court_html = read_html(args.ector_court_html)
    snapshot, profiles, claims = build(court_html, {})
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
