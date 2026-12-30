"""Houston / Harris County local pilot: current local officials from official records.

Published names and offices are taken only from official City of Houston and
Harris County pages:
  - https://www.harriscountytx.gov/county-judge-and-commissioners/harris-county-elected-officials
  - https://www.houstontx.gov/mayor/
  - https://www.houstontx.gov/controller/
  - https://www.houstontx.gov/council/

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-harris-<office-or-precinct> and /p/tx-houston-<office-or-district>.

  python3 ingest/local_houston_harris.py --download
  python3 ingest/local_houston_harris.py --harris-html PATH --houston-council-html PATH ...
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, fetch, now_iso
from election_offices import official_local_host
from local_registry import (
    contains_pii,
    display_name,
    jurisdictions_map,
    normalize_official,
    snapshot_document,
    strip_html,
    write_local_outputs,
)

SITE = BUILD / "site"
HARRIS_ELECTED = "https://www.harriscountytx.gov/county-judge-and-commissioners/harris-county-elected-officials"
HARRIS_HOME = "https://www.harriscountytx.gov/"
HARRIS_PRECINCTS = "https://www.harriscountytx.gov/Harris-County-Commissioner-Court-Precincts"
HARRIS_VOTES = "https://www.harrisvotes.com/"
HOUSTON_MAYOR = "https://www.houstontx.gov/mayor/"
HOUSTON_CONTROLLER = "https://www.houstontx.gov/controller/"
HOUSTON_COUNCIL = "https://www.houstontx.gov/council/"
HOUSTON_CITYSEC = "https://www.houstontx.gov/citysec/"
HOUSTON_LOOKUP = "https://www.houstontx.gov/council/whoismycm.html"

HARRIS_COUNTYWIDE = {
    "County Judge": ("county-judge", "Harris County Judge"),
    "District Attorney": ("district-attorney", "Harris County District Attorney"),
    "County Clerk": ("county-clerk", "Harris County Clerk"),
    "Sheriff": ("sheriff", "Harris County Sheriff"),
    "Tax Assessor-Collector": ("tax-assessor-collector", "Harris County Tax Assessor-Collector"),
}
HOUSTON_DISTRICTS = list("ABCDEFGHIJK")
HOUSTON_AT_LARGE = [1, 2, 3, 4, 5]


def harris_slug(office_key):
    return f"tx-harris-{office_key}"


def houston_slug(office_key):
    return f"tx-houston-{office_key}"


def parse_harris_elected(html):
    """Read Harris County elected officials from the official HCEO listing."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    rows = []
    for match in re.finditer(
        r'<div class="HCEOTitle">\s*<span>(.*?)</span>\s*<span>(.*?)</span>',
        text,
        re.S,
    ):
        title = strip_html(match.group(1))
        name = display_name(match.group(2))
        if title and name:
            rows.append({"title": title, "name": name})
    officials = []
    seen_commissioners = set()
    for row in rows:
        title = row["title"]
        name = row["name"]
        if title in HARRIS_COUNTYWIDE:
            key, office = HARRIS_COUNTYWIDE[title]
            officials.append({
                "slug": harris_slug(key),
                "name": name,
                "office": office,
                "office_key": key,
                "jurisdiction": "harris",
                "county_fips": "48201",
                "scope": "countywide",
                "source_url": HARRIS_ELECTED,
                "source_name": "Harris County elected officials",
            })
            continue
        precinct = re.fullmatch(r"Precinct ([1-4])", title)
        if precinct and precinct.group(1) not in seen_commissioners and len(seen_commissioners) < 4:
            number = precinct.group(1)
            seen_commissioners.add(number)
            officials.append({
                "slug": harris_slug(f"commissioner-{number}"),
                "name": name,
                "office": f"Harris County Commissioner, Precinct {number}",
                "office_key": f"commissioner-{number}",
                "jurisdiction": "harris",
                "county_fips": "48201",
                "precinct": int(number),
                "scope": "precinct",
                "source_url": HARRIS_ELECTED,
                "source_name": "Harris County elected officials",
            })
    return officials


def parse_houston_mayor(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(r'<h3[^>]*class="[^"]*pageTitle[^"]*"[^>]*>\s*([^,<]+),\s*Mayor\s*</h3>', text, re.I)
    if not match:
        match = re.search(r"<h3[^>]*>\s*([^,<]+),\s*Mayor\s*</h3>", text, re.I)
    if not match:
        match = re.search(r"Mayor\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)+)\s+serves", strip_html(text))
    if not match:
        return None
    name = display_name(match.group(1))
    if not name:
        return None
    return {
        "slug": houston_slug("mayor"),
        "name": name,
        "office": "Mayor of Houston",
        "office_key": "mayor",
        "jurisdiction": "houston",
        "place_fips": "4835000",
        "scope": "citywide",
        "source_url": HOUSTON_MAYOR,
        "source_name": "City of Houston Mayor's Office",
    }


def parse_houston_controller(html):
    raw = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(r">\s*([A-Z][A-Z .'\-]+),\s*CONTROLLER\s*<", raw)
    if not match:
        match = re.search(r"\b([A-Z][A-Z.'\-]+(?:\s+[A-Z][A-Z.'\-]+)+),\s*CONTROLLER\b", strip_html(raw))
    if not match:
        match = re.search(r"\b([A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)+),\s*Controller\b", strip_html(raw))
    if not match:
        return None
    name = display_name(match.group(1))
    if not name:
        return None
    return {
        "slug": houston_slug("controller"),
        "name": name,
        "office": "City Controller of Houston",
        "office_key": "controller",
        "jurisdiction": "houston",
        "place_fips": "4835000",
        "scope": "citywide",
        "source_url": HOUSTON_CONTROLLER,
        "source_name": "City of Houston Controller's Office",
    }


def parse_houston_council(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    for match in re.finditer(
        r"<h2>\s*(District ([A-K])|At-Large Position ([1-5]))\s*</h2>.*?<strong>\s*([^<]+)\s*</strong>",
        text,
        re.S | re.I,
    ):
        name = display_name(match.group(4))
        if not name:
            continue
        if match.group(2):
            letter = match.group(2).upper()
            officials.append({
                "slug": houston_slug(f"district-{letter.lower()}"),
                "name": name,
                "office": f"Houston City Council, District {letter}",
                "office_key": f"district-{letter.lower()}",
                "jurisdiction": "houston",
                "place_fips": "4835000",
                "district": letter,
                "scope": "district",
                "source_url": f"https://www.houstontx.gov/council/{letter.lower()}/index.html",
                "roster_url": HOUSTON_COUNCIL,
                "source_name": "Houston City Council",
            })
        else:
            position = match.group(3)
            officials.append({
                "slug": houston_slug(f"at-large-{position}"),
                "name": name,
                "office": f"Houston City Council, At-Large Position {position}",
                "office_key": f"at-large-{position}",
                "jurisdiction": "houston",
                "place_fips": "4835000",
                "position": int(position),
                "scope": "at-large",
                "source_url": f"https://www.houstontx.gov/council/{position}/index.html",
                "roster_url": HOUSTON_COUNCIL,
                "source_name": "Houston City Council",
            })
    return officials


def build_official(row, member_html, retrieved_at):
    extra = {
        "harris_url": HARRIS_HOME,
        "harris_votes_url": HARRIS_VOTES,
        "houston_citysec_url": HOUSTON_CITYSEC,
        "houston_lookup_url": HOUSTON_LOOKUP,
        "harris_precinct_url": HARRIS_PRECINCTS,
    }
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


def build(harris_html, mayor_html, controller_html, council_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = []
    rows.extend(parse_harris_elected(harris_html))
    mayor = parse_houston_mayor(mayor_html)
    controller = parse_houston_controller(controller_html)
    if mayor:
        rows.append(mayor)
    if controller:
        rows.append(controller)
    rows.extend(parse_houston_council(council_html))
    officials = []
    profiles = []
    claims = {}
    skipped = []
    expected = (
        [harris_slug(key) for key, _office in HARRIS_COUNTYWIDE.values()]
        + [harris_slug(f"commissioner-{n}") for n in (1, 2, 3, 4)]
        + [houston_slug("mayor"), houston_slug("controller")]
        + [houston_slug(f"district-{letter.lower()}") for letter in HOUSTON_DISTRICTS]
        + [houston_slug(f"at-large-{n}") for n in HOUSTON_AT_LARGE]
    )
    by_slug = {row["slug"]: row for row in rows}
    for slug in expected:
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
        jurisdictions_map(["48201", "4835000"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "pilot": "Houston / Harris County",
            "county_fips": "48201",
            "place_fips": "4835000",
            "source_name": "Harris County and City of Houston official pages",
            "harris_elected_url": HARRIS_ELECTED,
            "harris_home_url": HARRIS_HOME,
            "harris_votes_url": HARRIS_VOTES,
            "harris_precinct_url": HARRIS_PRECINCTS,
            "houston_mayor_url": HOUSTON_MAYOR,
            "houston_controller_url": HOUSTON_CONTROLLER,
            "houston_council_url": HOUSTON_COUNCIL,
            "houston_citysec_url": HOUSTON_CITYSEC,
            "houston_lookup_url": HOUSTON_LOOKUP,
            "note": "Published facts are confirmed against official Harris County and City of Houston pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or council districts.",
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


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Houston and Harris County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--harris-html")
    parser.add_argument("--houston-mayor-html")
    parser.add_argument("--houston-controller-html")
    parser.add_argument("--houston-council-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    raw = RAW / "local"
    raw.mkdir(parents=True, exist_ok=True)
    if args.download:
        pages = {
            "harris-elected.html": HARRIS_ELECTED,
            "houston-mayor.html": HOUSTON_MAYOR,
            "houston-controller.html": HOUSTON_CONTROLLER,
            "houston-council.html": HOUSTON_COUNCIL,
        }
        html = {}
        for name, url in pages.items():
            text = fetch_text(url)
            (raw / name).write_text(text, encoding="utf-8")
            html[name] = text
        harris_html = html["harris-elected.html"]
        mayor_html = html["houston-mayor.html"]
        controller_html = html["houston-controller.html"]
        council_html = html["houston-council.html"]
    else:
        if not args.harris_html or not args.houston_council_html or not args.houston_mayor_html or not args.houston_controller_html:
            parser.error("provide --download or official HTML paths")
        harris_html = read_html(args.harris_html)
        mayor_html = read_html(args.houston_mayor_html)
        controller_html = read_html(args.houston_controller_html)
        council_html = read_html(args.houston_council_html)

    member_pages = {}
    if not args.skip_member_pages:
        for letter in HOUSTON_DISTRICTS:
            slug = houston_slug(f"district-{letter.lower()}")
            try:
                member_pages[slug] = fetch_text(f"https://www.houstontx.gov/council/{letter.lower()}/index.html")
            except RuntimeError:
                member_pages[slug] = ""
        for position in HOUSTON_AT_LARGE:
            slug = houston_slug(f"at-large-{position}")
            try:
                member_pages[slug] = fetch_text(f"https://www.houstontx.gov/council/{position}/index.html")
            except RuntimeError:
                member_pages[slug] = ""
    snapshot, profiles, claims = build(
        harris_html, mayor_html, controller_html, council_html, member_pages,
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
