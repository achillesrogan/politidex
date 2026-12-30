"""City of Lubbock local officials from official records.

Published names and offices are taken only from official City of Lubbock pages:
  - https://ci.lubbock.tx.us/832/Mayor
  - https://ci.lubbock.tx.us/835/City-Council

The City of Lubbock CivicPlus host is used only as a fetch fallback when the
canonical ci.lubbock.tx.us pages are blocked. Published source URLs stay on
the canonical official host.

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-lubbock-<office-or-district>.

  python3 ingest/local_lubbock_city.py --download
  python3 ingest/local_lubbock_city.py --lubbock-mayor-html PATH --lubbock-council-html PATH
"""
from __future__ import annotations

import argparse
import html as html_lib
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
    strip_html,
    write_local_outputs,
)
from local_wave4b_parse import first_person_heading, official_name, page_text, usable_name

register_local_hosts("ci.lubbock.tx.us", "lubbock.tx.us", "tx-lubbock.civicplus.com")

SITE = BUILD / "site"
LUBBOCK_MAYOR = "https://ci.lubbock.tx.us/832/Mayor"
LUBBOCK_COUNCIL = "https://ci.lubbock.tx.us/835/City-Council"
LUBBOCK_LOOKUP = "https://ci.lubbock.tx.us/835/City-Council"
LUBBOCK_ELECTIONS = "https://ci.lubbock.tx.us/251/Elections-Elecciones"
LUBBOCK_CIVICPLUS = "https://tx-lubbock.civicplus.com"
LUBBOCK_DISTRICTS = list(range(1, 7))


def lubbock_slug(office_key):
    return f"tx-lubbock-{office_key}"


def _row(name, office_key, office, extra=None):
    row = {
        "slug": lubbock_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "lubbock",
        "place_fips": "4845000",
        "source_url": LUBBOCK_COUNCIL,
        "roster_url": LUBBOCK_COUNCIL,
        "source_name": "City of Lubbock City Council",
    }
    if extra:
        row.update(extra)
    return row


def parse_lubbock_mayor(html):
    name = first_person_heading(html)
    if not name:
        match = re.search(r"Mayor\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)+)", page_text(html))
        name = official_name(match.group(1)) if match else ""
    if not usable_name(name):
        return []
    return [_row(name, "mayor", "Mayor of Lubbock", {
        "scope": "citywide",
        "source_url": LUBBOCK_MAYOR,
        "roster_url": LUBBOCK_MAYOR,
        "source_name": "City of Lubbock Mayor",
    })]


def parse_lubbock_council(html):
    officials = []
    seen = set()
    for match in re.finditer(
        r'<h3\b[^>]*p-name[^>]*>\s*([\s\S]*?)\s*</h3>\s*<div\b[^>]*p-job-title[^>]*>\s*([\s\S]*?)\s*</div>',
        re.sub(r"<!--[\s\S]*?-->", " ", str(html or "")),
        re.I,
    ):
        name = official_name(match.group(1))
        title = html_lib.unescape(strip_html(match.group(2)))
        district = re.search(r"District\s+([1-6])", title, re.I)
        if not usable_name(name) or not district:
            continue
        number = int(district.group(1))
        if number not in LUBBOCK_DISTRICTS or number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            name,
            f"district-{number}",
            f"Lubbock City Council, District {number}",
            {"district": number, "scope": "district"},
        ))
    return officials


def build_official(row, member_html, retrieved_at):
    extra = {"fips": row["place_fips"]} if row.get("place_fips") else {}
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def _civicplus_fallback(url):
    text = str(url or "")
    if "lubbock.tx.us" not in text:
        return ""
    return (
        text.replace("https://ci.lubbock.tx.us", LUBBOCK_CIVICPLUS)
        .replace("https://www.ci.lubbock.tx.us", LUBBOCK_CIVICPLUS)
    )


def fetch_text(url):
    candidates = [url]
    fallback = _civicplus_fallback(url)
    if fallback and fallback not in candidates:
        candidates.append(fallback)
    last_status = 0
    for candidate in candidates:
        status, body = fetch(candidate, timeout=60)
        last_status = status
        if status == 200 and body:
            return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({last_status}): {url}")


def expected_slugs():
    return [lubbock_slug("mayor")] + [lubbock_slug(f"district-{n}") for n in LUBBOCK_DISTRICTS]


def build(lubbock_mayor_html, lubbock_council_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_lubbock_mayor(lubbock_mayor_html) + parse_lubbock_council(lubbock_council_html)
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
        jurisdictions_map(["4845000"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "lubbock_mayor_url": LUBBOCK_MAYOR,
            "lubbock_council_url": LUBBOCK_COUNCIL,
            "lubbock_elections_url": LUBBOCK_ELECTIONS,
            "lubbock_lookup_url": LUBBOCK_LOOKUP,
            "note": "Published facts are confirmed against official City of Lubbock pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to council districts.",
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
    pages = {"lubbock-city-mayor.html": LUBBOCK_MAYOR, "lubbock-city-council.html": LUBBOCK_COUNCIL}
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build City of Lubbock local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--lubbock-mayor-html")
    parser.add_argument("--lubbock-council-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        html = download_pages()
        mayor_html = html["lubbock-city-mayor.html"]
        council_html = html["lubbock-city-council.html"]
    else:
        if not args.lubbock_mayor_html or not args.lubbock_council_html:
            parser.error("provide --download or official HTML paths")
        mayor_html = read_html(args.lubbock_mayor_html)
        council_html = read_html(args.lubbock_council_html)
    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[lubbock_slug("mayor")] = fetch_text(LUBBOCK_MAYOR)
        except RuntimeError:
            member_pages[lubbock_slug("mayor")] = ""
    snapshot, profiles, claims = build(mayor_html, council_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
