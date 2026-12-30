"""Fort Worth / Tarrant County local officials from official records.

Published names and offices are taken only from official City of Fort Worth
and Tarrant County pages:
  - https://www.fortworthtexas.gov/government/elected-officials
  - https://www.tarrantcountytx.gov/en/county/about-tarrant/elected-county-officials.html

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-tarrant-<office-or-precinct> and /p/tx-fort-worth-<office-or-district>.

  python3 ingest/local_fortworth_tarrant.py --download
  python3 ingest/local_fortworth_tarrant.py --fortworth-html PATH --tarrant-html PATH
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
    display_name,
    jurisdictions_map,
    normalize_official,
    snapshot_document,
    strip_html,
    write_local_outputs,
)

register_local_hosts("fortworthtexas.gov", "tarrantcountytx.gov")

SITE = BUILD / "site"
FORTWORTH_OFFICIALS = "https://www.fortworthtexas.gov/government/elected-officials"
FORTWORTH_MAYOR = "https://www.fortworthtexas.gov/government/mayor"
FORTWORTH_ELECTIONS = "https://www.fortworthtexas.gov/departments/citysecretary/elections"
FORTWORTH_LOOKUP = "https://www.fortworthtexas.gov/my-area"
TARRANT_ELECTED = "https://www.tarrantcountytx.gov/en/county/about-tarrant/elected-county-officials.html"
TARRANT_COURT = "https://www.tarrantcountytx.gov/en/commissioners-court.html"
TARRANT_ELECTIONS = "https://www.tarrantcountytx.gov/en/elections.html"
TARRANT_LOOKUP = "https://www.tarrantcountytx.gov/en/elections/interactive-maps/voting-precinct-maps.html"

FORTWORTH_DISTRICTS = list(range(2, 12))
TARRANT_COUNTYWIDE = {
    "County Clerk": ("county-clerk", "Tarrant County Clerk"),
    "District Clerk": ("district-clerk", "Tarrant County District Clerk"),
    "Sheriff": ("sheriff", "Tarrant County Sheriff"),
    "Tax Assessor-Collector": ("tax-assessor-collector", "Tarrant County Tax Assessor-Collector"),
    "Criminal District Attorney": ("criminal-district-attorney", "Tarrant County Criminal District Attorney"),
}


def fortworth_slug(office_key):
    return f"tx-fort-worth-{office_key}"


def tarrant_slug(office_key):
    return f"tx-tarrant-{office_key}"


def parse_fortworth_officials(html):
    """Read the mayor and council districts from the official Fort Worth listing."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'<h2 class="list-item-title">\s*([^<]+)\s*</h2>\s*</a>\s*'
        r'(Mayor of Fort Worth|District\s+(\d+)\s+City Councilmember)',
        text,
        re.S | re.I,
    ):
        name = display_name(match.group(1))
        if not name:
            continue
        if match.group(3):
            number = int(match.group(3))
            if number not in FORTWORTH_DISTRICTS or number in seen:
                continue
            seen.add(number)
            officials.append({
                "slug": fortworth_slug(f"district-{number}"),
                "name": name,
                "office": f"Fort Worth City Council, District {number}",
                "office_key": f"district-{number}",
                "jurisdiction": "fort-worth",
                "place_fips": "4827000",
                "district": number,
                "scope": "district",
                "source_url": FORTWORTH_OFFICIALS,
                "source_name": "City of Fort Worth elected officials",
            })
        elif "mayor" not in seen:
            seen.add("mayor")
            officials.append({
                "slug": fortworth_slug("mayor"),
                "name": name,
                "office": "Mayor of Fort Worth",
                "office_key": "mayor",
                "jurisdiction": "fort-worth",
                "place_fips": "4827000",
                "scope": "citywide",
                "source_url": FORTWORTH_OFFICIALS,
                "source_name": "City of Fort Worth elected officials",
            })
    return officials


def parse_tarrant_elected(html):
    """Read Commissioners Court and core countywide officials from the official table."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r"<tr>\s*<td[^>]*>\s*(.*?)\s*</td>\s*<td[^>]*>\s*(.*?)\s*</td>\s*<td[^>]*>\s*(.*?)\s*</td>",
        text,
        re.S | re.I,
    ):
        name = display_name(match.group(1))
        title = strip_html(match.group(2))
        office_cell = strip_html(match.group(3))
        if not name or name.lower() == "name":
            continue
        if title == "County Judge" or office_cell == "County Judge":
            if "county-judge" in seen:
                continue
            seen.add("county-judge")
            officials.append({
                "slug": tarrant_slug("county-judge"),
                "name": name,
                "office": "Tarrant County Judge",
                "office_key": "county-judge",
                "jurisdiction": "tarrant",
                "county_fips": "48439",
                "scope": "countywide",
                "source_url": TARRANT_ELECTED,
                "source_name": "Tarrant County elected officials",
            })
            continue
        precinct = re.search(r"Commissioner PCT\s*([1-4])", office_cell, re.I)
        if precinct and title.lower() == "commissioner":
            number = precinct.group(1)
            if number in seen:
                continue
            seen.add(number)
            officials.append({
                "slug": tarrant_slug(f"commissioner-{number}"),
                "name": name,
                "office": f"Tarrant County Commissioner, Precinct {number}",
                "office_key": f"commissioner-{number}",
                "jurisdiction": "tarrant",
                "county_fips": "48439",
                "precinct": int(number),
                "scope": "precinct",
                "source_url": TARRANT_ELECTED,
                "source_name": "Tarrant County elected officials",
            })
            continue
        mapped = TARRANT_COUNTYWIDE.get(office_cell) or TARRANT_COUNTYWIDE.get(title)
        if not mapped:
            continue
        key, office = mapped
        if key in seen:
            continue
        seen.add(key)
        officials.append({
            "slug": tarrant_slug(key),
            "name": name,
            "office": office,
            "office_key": key,
            "jurisdiction": "tarrant",
            "county_fips": "48439",
            "scope": "countywide",
            "source_url": TARRANT_ELECTED,
            "source_name": "Tarrant County elected officials",
        })
    return officials


def build_official(row, member_html, retrieved_at):
    extra = {}
    if row.get("county_fips"):
        extra["fips"] = row["county_fips"]
    elif row.get("place_fips"):
        extra["fips"] = row["place_fips"]
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status != 200 or not body:
        raise RuntimeError(f"fetch failed ({status}): {url}")
    return body.decode("utf-8", "replace")


def expected_slugs():
    return (
        [fortworth_slug("mayor")]
        + [fortworth_slug(f"district-{n}") for n in FORTWORTH_DISTRICTS]
        + [tarrant_slug("county-judge")]
        + [tarrant_slug(f"commissioner-{n}") for n in (1, 2, 3, 4)]
        + [tarrant_slug(key) for key, _office in TARRANT_COUNTYWIDE.values()]
    )


def build(fortworth_html, tarrant_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = []
    rows.extend(parse_fortworth_officials(fortworth_html))
    rows.extend(parse_tarrant_elected(tarrant_html))
    officials = []
    profiles = []
    claims = {}
    skipped = []
    by_slug = {row["slug"]: row for row in rows}
    for slug in expected_slugs():
        row = by_slug.get(slug)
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
        jurisdictions_map(["48439", "4827000"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "fortworth_officials_url": FORTWORTH_OFFICIALS,
            "fortworth_elections_url": FORTWORTH_ELECTIONS,
            "fortworth_lookup_url": FORTWORTH_LOOKUP,
            "tarrant_elected_url": TARRANT_ELECTED,
            "tarrant_elections_url": TARRANT_ELECTIONS,
            "tarrant_lookup_url": TARRANT_LOOKUP,
            "note": "Published facts are confirmed against official City of Fort Worth and Tarrant County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or council districts.",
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
    pages = {
        "fortworth-officials.html": FORTWORTH_OFFICIALS,
        "tarrant-elected.html": TARRANT_ELECTED,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Fort Worth and Tarrant County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--fortworth-html")
    parser.add_argument("--tarrant-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        fortworth_html = html["fortworth-officials.html"]
        tarrant_html = html["tarrant-elected.html"]
    else:
        if not args.fortworth_html or not args.tarrant_html:
            parser.error("provide --download or official HTML paths")
        fortworth_html = read_html(args.fortworth_html)
        tarrant_html = read_html(args.tarrant_html)

    member_pages = {}
    if not args.skip_member_pages:
        try:
            member_pages[fortworth_slug("mayor")] = fetch_text(FORTWORTH_MAYOR)
        except RuntimeError:
            member_pages[fortworth_slug("mayor")] = ""
        try:
            member_pages[tarrant_slug("county-judge")] = fetch_text(
                "https://www.tarrantcountytx.gov/en/county-judge.html"
            )
        except RuntimeError:
            member_pages[tarrant_slug("county-judge")] = ""
    snapshot, profiles, claims = build(fortworth_html, tarrant_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
