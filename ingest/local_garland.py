"""City of Garland local officials from official records.

Published names and offices are taken only from official City of Garland pages:
  - https://www.garlandtx.gov/758/City-Council

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-garland-<office-or-district>.

  python3 ingest/local_garland.py --download
  python3 ingest/local_garland.py --garland-council-html PATH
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
from local_wave4b_parse import official_name, page_text, usable_name

register_local_hosts("garlandtx.gov")

SITE = BUILD / "site"
GARLAND_COUNCIL = "https://www.garlandtx.gov/758/City-Council"
GARLAND_LOOKUP = "https://www.garlandtx.gov/758/City-Council"
GARLAND_ELECTIONS = "https://www.garlandtx.gov/elections"
GARLAND_DISTRICTS = list(range(1, 9))


def garland_slug(office_key):
    return f"tx-garland-{office_key}"


def _row(name, office_key, office, extra=None):
    row = {
        "slug": garland_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "garland",
        "place_fips": "4829000",
        "source_url": GARLAND_COUNCIL,
        "roster_url": GARLAND_COUNCIL,
        "source_name": "City of Garland City Council",
    }
    if extra:
        row.update(extra)
    return row


def parse_garland_council(html):
    officials = []
    seen = set()
    headings = re.findall(r"<h3\b[^>]*>([\s\S]*?)</h3>", re.sub(r"<!--[\s\S]*?-->", " ", str(html or "")), re.I)
    pending_name = ""
    for raw in headings:
        text = page_text(raw)
        mayor = re.search(r"\bMayor\s+(.+)$", text, re.I)
        if mayor and "mayor" not in seen:
            name = official_name(mayor.group(1))
            if usable_name(name):
                seen.add("mayor")
                officials.append(_row(name, "mayor", "Mayor of Garland", {"scope": "citywide"}))
            continue
        district = re.search(r"District\s+([1-8])", text, re.I)
        name_part = re.sub(r"(?:Deputy\s+)?Mayor Pro Tem\s*-?\s*", " ", text, flags=re.I)
        name_part = re.sub(r"District\s+[1-8]", " ", name_part, flags=re.I)
        name = official_name(name_part)
        if usable_name(name):
            pending_name = name
        if not district:
            continue
        number = int(district.group(1))
        chosen = name if usable_name(name) else pending_name
        if not usable_name(chosen) or number not in GARLAND_DISTRICTS or number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            chosen,
            f"district-{number}",
            f"Garland City Council, District {number}",
            {"district": number, "scope": "district"},
        ))
        pending_name = ""
    return officials


def build_official(row, member_html, retrieved_at):
    extra = {"fips": row["place_fips"]} if row.get("place_fips") else {}
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def expected_slugs():
    return [garland_slug("mayor")] + [garland_slug(f"district-{n}") for n in GARLAND_DISTRICTS]


def build(garland_council_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_garland_council(garland_council_html)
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
        jurisdictions_map(["4829000"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "garland_council_url": GARLAND_COUNCIL,
            "garland_elections_url": GARLAND_ELECTIONS,
            "garland_lookup_url": GARLAND_LOOKUP,
            "note": "Published facts are confirmed against official City of Garland pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to council districts.",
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
    text = fetch_text(GARLAND_COUNCIL)
    (raw / "garland-council.html").write_text(text, encoding="utf-8")
    return {"garland-council.html": text}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build City of Garland local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--garland-council-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        council_html = download_pages()["garland-council.html"]
    else:
        if not args.garland_council_html:
            parser.error("provide --download or official HTML paths")
        council_html = read_html(args.garland_council_html)
    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[garland_slug("mayor")] = fetch_text(GARLAND_COUNCIL)
        except RuntimeError:
            member_pages[garland_slug("mayor")] = ""
    snapshot, profiles, claims = build(council_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
