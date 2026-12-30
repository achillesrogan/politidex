"""Austin / Travis County local officials from official records.

Published names and offices are taken only from official City of Austin and
Travis County pages:
  - https://www.austintexas.gov/council
  - https://www.austintexas.gov/mayor
  - https://www.traviscountytx.gov/commissioners-court
  - https://countyclerk.traviscountytx.gov/about-the-county-clerk/
  - https://tax-office.traviscountytx.gov/about-us
  - https://districtattorney.traviscountytx.gov/
  - https://www.traviscountytx.gov/county-attorney
  - https://www.traviscountytx.gov/district-clerk
  - https://www.traviscountytx.gov/treasurer

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-travis-<office-or-precinct> and /p/tx-austin-<office-or-district>.

  python3 ingest/local_austin_travis.py --download
  python3 ingest/local_austin_travis.py --austin-council-html PATH ...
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

register_local_hosts("austintexas.gov", "traviscountytx.gov", "votetravis.gov")

SITE = BUILD / "site"
AUSTIN_COUNCIL = "https://www.austintexas.gov/council"
AUSTIN_MAYOR = "https://www.austintexas.gov/mayor"
AUSTIN_ELECTIONS = "https://www.austintexas.gov/clerk/programs/elections"
AUSTIN_LOOKUP = "https://www.austintexas.gov/council/district-map"
TRAVIS_COURT = "https://www.traviscountytx.gov/commissioners-court"
TRAVIS_LOOKUP = "https://www.traviscountytx.gov/commissioners-court/gis-comm-pct"
TRAVIS_CLERK = "https://countyclerk.traviscountytx.gov/about-the-county-clerk/"
TRAVIS_TAX = "https://tax-office.traviscountytx.gov/about-us"
TRAVIS_DA = "https://districtattorney.traviscountytx.gov/"
TRAVIS_CA = "https://www.traviscountytx.gov/county-attorney"
TRAVIS_DC = "https://www.traviscountytx.gov/district-clerk"
TRAVIS_TREASURER = "https://www.traviscountytx.gov/treasurer"
TRAVIS_VOTES = "https://votetravis.gov/"
TRAVIS_VOTER_LOOKUP = "https://votetravis.gov/voter-lookup/"

AUSTIN_DISTRICTS = list(range(1, 11))
TRAVIS_PRECINCTS = {
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
}
TRAVIS_COUNTYWIDE = {
    "county-clerk": ("Travis County Clerk", TRAVIS_CLERK, "Travis County Clerk"),
    "tax-assessor-collector": ("Travis County Tax Assessor-Collector", TRAVIS_TAX, "Travis County Tax Office"),
    "district-attorney": ("Travis County District Attorney", TRAVIS_DA, "Travis County District Attorney"),
    "county-attorney": ("Travis County Attorney", TRAVIS_CA, "Travis County Attorney"),
    "district-clerk": ("Travis County District Clerk", TRAVIS_DC, "Travis County District Clerk"),
    "treasurer": ("Travis County Treasurer", TRAVIS_TREASURER, "Travis County Treasurer"),
}


def page_text(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    text = re.sub(r"<script[\s\S]*?</script>", " ", text, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    return strip_html(text)


def austin_slug(office_key):
    return f"tx-austin-{office_key}"


def travis_slug(office_key):
    return f"tx-travis-{office_key}"


def parse_austin_council(html):
    """Read the mayor and council districts from the official Austin council cards."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'class="coh-link member-name"[^>]*>\s*<p[^>]*>\s*([^<]+)\s*</p>\s*</a>\s*'
        r'<p class="coh-paragraph member-position"[^>]*>\s*(Mayor|District\s+(\d+))\s*</p>',
        text,
        re.S | re.I,
    ):
        name = display_name(match.group(1))
        if not name:
            continue
        if match.group(3):
            number = int(match.group(3))
            if number not in AUSTIN_DISTRICTS or number in seen:
                continue
            seen.add(number)
            officials.append({
                "slug": austin_slug(f"district-{number}"),
                "name": name,
                "office": f"Austin City Council, District {number}",
                "office_key": f"district-{number}",
                "jurisdiction": "austin",
                "place_fips": "4805000",
                "district": number,
                "scope": "district",
                "source_url": f"https://www.austintexas.gov/district-{number}",
                "roster_url": AUSTIN_COUNCIL,
                "source_name": "Austin City Council",
            })
        elif "mayor" not in seen:
            seen.add("mayor")
            officials.append({
                "slug": austin_slug("mayor"),
                "name": name,
                "office": "Mayor of Austin",
                "office_key": "mayor",
                "jurisdiction": "austin",
                "place_fips": "4805000",
                "scope": "citywide",
                "source_url": AUSTIN_MAYOR,
                "roster_url": AUSTIN_COUNCIL,
                "source_name": "City of Austin Mayor",
            })
    return officials


def parse_austin_mayor(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r'<h2[^>]*class="[^"]*bio-name[^"]*"[^>]*>\s*([^<]+)\s*</h2>\s*'
        r'<h3[^>]*class="[^"]*bio-position[^"]*"[^>]*>\s*Mayor\s*</h3>',
        text,
        re.S | re.I,
    )
    if not match:
        match = re.search(r"Mayor\s+([A-ZÁÉÍÓÚÑ][^.<]{1,80}?)\s+is dedicated", strip_html(text))
    if not match:
        return None
    name = display_name(match.group(1))
    if not name:
        return None
    return {
        "slug": austin_slug("mayor"),
        "name": name,
        "office": "Mayor of Austin",
        "office_key": "mayor",
        "jurisdiction": "austin",
        "place_fips": "4805000",
        "scope": "citywide",
        "source_url": AUSTIN_MAYOR,
        "source_name": "City of Austin Mayor",
    }


def parse_travis_court(html):
    """Read the County Judge and commissioners from the official Commissioners Court nav."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'href="(/commissioners-court/(?:county-judge|precinct-(?:one|two|three|four)))"[^>]*>\s*'
        r'(County Judge|Precinct (One|Two|Three|Four))\s*-\s*([^<]+)',
        text,
        re.I,
    ):
        name = display_name(match.group(4))
        if not name:
            continue
        path = match.group(1)
        source_url = "https://www.traviscountytx.gov" + path
        if match.group(2).lower().startswith("county judge"):
            if "county-judge" in seen:
                continue
            seen.add("county-judge")
            officials.append({
                "slug": travis_slug("county-judge"),
                "name": name,
                "office": "Travis County Judge",
                "office_key": "county-judge",
                "jurisdiction": "travis",
                "county_fips": "48453",
                "scope": "countywide",
                "source_url": source_url,
                "roster_url": TRAVIS_COURT,
                "source_name": "Travis County Commissioners Court",
            })
            continue
        word = (match.group(3) or "").lower()
        number = TRAVIS_PRECINCTS.get(word)
        if not number or number in seen:
            continue
        seen.add(number)
        officials.append({
            "slug": travis_slug(f"commissioner-{number}"),
            "name": name,
            "office": f"Travis County Commissioner, Precinct {number}",
            "office_key": f"commissioner-{number}",
            "jurisdiction": "travis",
            "county_fips": "48453",
            "precinct": number,
            "scope": "precinct",
            "source_url": source_url,
            "roster_url": TRAVIS_COURT,
            "source_name": "Travis County Commissioners Court",
        })
    return officials


def _travis_countywide(office_key, name, source_url=None, source_name=None):
    office, default_url, default_source = TRAVIS_COUNTYWIDE[office_key]
    cleaned = display_name(name)
    if not cleaned:
        return None
    return {
        "slug": travis_slug(office_key),
        "name": cleaned,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "travis",
        "county_fips": "48453",
        "scope": "countywide",
        "source_url": source_url or default_url,
        "source_name": source_name or default_source,
    }


def parse_travis_clerk(html):
    text = page_text(html)
    match = re.search(
        r"About the County Clerk\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+)\s+is the newly elected County Clerk",
        text,
    )
    if not match:
        match = re.search(
            r"\b([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+)\s+is the newly elected County Clerk",
            text,
        )
    if not match:
        return None
    return _travis_countywide("county-clerk", match.group(1))


def parse_travis_tax(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r'<h3 class="mdl-card__title-text">\s*([^<]+)\s*</h3>.*?Tax Assessor-Collector',
        text,
        re.S | re.I,
    )
    if not match:
        match = re.search(
            r"([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+)\s+Tax Assessor-Collector",
            strip_html(text),
        )
    if not match:
        return None
    return _travis_countywide("tax-assessor-collector", match.group(1))


def parse_travis_da(html):
    text = page_text(html)
    match = re.search(
        r"District Attorney\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+){1,3})(?=\s+About|\s+Office|$)",
        text,
    )
    if not match:
        return None
    return _travis_countywide("district-attorney", match.group(1))


def parse_travis_county_attorney(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(r"<h2[^>]*>\s*([^,<]+),\s*County Attorney\s*</h2>", text, re.I)
    if not match:
        match = re.search(r"([A-ZÁÉÍÓÚÑ][^,<]{1,80}?),\s*County Attorney", strip_html(text))
    if not match:
        return None
    return _travis_countywide("county-attorney", match.group(1))


def parse_travis_district_clerk(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r"<h4[^>]*>\s*([^,<]+),\s*(?:<br\s*/?>)?\s*District Clerk\s*</h4>",
        text,
        re.I | re.S,
    )
    if not match:
        match = re.search(r"([A-ZÁÉÍÓÚÑ][^,<]{1,80}?),\s*District Clerk", strip_html(text))
    if not match:
        return None
    return _travis_countywide("district-clerk", match.group(1))


def parse_travis_treasurer(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(r"<h4[^>]*>\s*([^,<]+),\s*Treasurer\s*</h4>", text, re.I)
    if not match:
        match = re.search(r"([A-ZÁÉÍÓÚÑ][^,<]{1,80}?),\s*Treasurer", strip_html(text))
    if not match:
        return None
    return _travis_countywide("treasurer", match.group(1))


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
        [austin_slug("mayor")]
        + [austin_slug(f"district-{n}") for n in AUSTIN_DISTRICTS]
        + [travis_slug("county-judge")]
        + [travis_slug(f"commissioner-{n}") for n in (1, 2, 3, 4)]
        + [travis_slug(key) for key in TRAVIS_COUNTYWIDE]
    )


def build(
    austin_council_html,
    travis_court_html,
    austin_mayor_html="",
    travis_clerk_html="",
    travis_tax_html="",
    travis_da_html="",
    travis_ca_html="",
    travis_dc_html="",
    travis_treasurer_html="",
    member_pages=None,
    retrieved_at=None,
):
    retrieved_at = retrieved_at or now_iso()
    rows = []
    council = parse_austin_council(austin_council_html)
    rows.extend(council)
    if not any(row["slug"] == austin_slug("mayor") for row in council):
        mayor = parse_austin_mayor(austin_mayor_html)
        if mayor:
            rows.append(mayor)
    rows.extend(parse_travis_court(travis_court_html))
    for parser, html in (
        (parse_travis_clerk, travis_clerk_html),
        (parse_travis_tax, travis_tax_html),
        (parse_travis_da, travis_da_html),
        (parse_travis_county_attorney, travis_ca_html),
        (parse_travis_district_clerk, travis_dc_html),
        (parse_travis_treasurer, travis_treasurer_html),
    ):
        parsed = parser(html)
        if parsed:
            rows.append(parsed)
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
        jurisdictions_map(["48453", "4805000"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "austin_council_url": AUSTIN_COUNCIL,
            "austin_mayor_url": AUSTIN_MAYOR,
            "austin_elections_url": AUSTIN_ELECTIONS,
            "austin_lookup_url": AUSTIN_LOOKUP,
            "travis_court_url": TRAVIS_COURT,
            "travis_lookup_url": TRAVIS_LOOKUP,
            "travis_votes_url": TRAVIS_VOTES,
            "travis_voter_lookup_url": TRAVIS_VOTER_LOOKUP,
            "note": "Published facts are confirmed against official City of Austin and Travis County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or council districts.",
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
        "austin-council.html": AUSTIN_COUNCIL,
        "austin-mayor.html": AUSTIN_MAYOR,
        "travis-court.html": TRAVIS_COURT,
        "travis-clerk.html": TRAVIS_CLERK,
        "travis-tax.html": TRAVIS_TAX,
        "travis-da.html": TRAVIS_DA,
        "travis-ca.html": TRAVIS_CA,
        "travis-dc.html": TRAVIS_DC,
        "travis-treasurer.html": TRAVIS_TREASURER,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Austin and Travis County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--austin-council-html")
    parser.add_argument("--austin-mayor-html")
    parser.add_argument("--travis-court-html")
    parser.add_argument("--travis-clerk-html")
    parser.add_argument("--travis-tax-html")
    parser.add_argument("--travis-da-html")
    parser.add_argument("--travis-ca-html")
    parser.add_argument("--travis-dc-html")
    parser.add_argument("--travis-treasurer-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        austin_council_html = html["austin-council.html"]
        austin_mayor_html = html["austin-mayor.html"]
        travis_court_html = html["travis-court.html"]
        travis_clerk_html = html["travis-clerk.html"]
        travis_tax_html = html["travis-tax.html"]
        travis_da_html = html["travis-da.html"]
        travis_ca_html = html["travis-ca.html"]
        travis_dc_html = html["travis-dc.html"]
        travis_treasurer_html = html["travis-treasurer.html"]
    else:
        if not args.austin_council_html or not args.travis_court_html:
            parser.error("provide --download or official HTML paths")
        austin_council_html = read_html(args.austin_council_html)
        austin_mayor_html = read_html(args.austin_mayor_html) if args.austin_mayor_html else ""
        travis_court_html = read_html(args.travis_court_html)
        travis_clerk_html = read_html(args.travis_clerk_html) if args.travis_clerk_html else ""
        travis_tax_html = read_html(args.travis_tax_html) if args.travis_tax_html else ""
        travis_da_html = read_html(args.travis_da_html) if args.travis_da_html else ""
        travis_ca_html = read_html(args.travis_ca_html) if args.travis_ca_html else ""
        travis_dc_html = read_html(args.travis_dc_html) if args.travis_dc_html else ""
        travis_treasurer_html = read_html(args.travis_treasurer_html) if args.travis_treasurer_html else ""

    member_pages = {}
    if not args.skip_member_pages:
        try:
            member_pages[austin_slug("mayor")] = fetch_text(AUSTIN_MAYOR)
        except RuntimeError:
            member_pages[austin_slug("mayor")] = ""
        for number in AUSTIN_DISTRICTS:
            slug = austin_slug(f"district-{number}")
            try:
                member_pages[slug] = fetch_text(f"https://www.austintexas.gov/district-{number}")
            except RuntimeError:
                member_pages[slug] = ""
        for path, slug in (
            ("county-judge", travis_slug("county-judge")),
            ("precinct-one", travis_slug("commissioner-1")),
            ("precinct-two", travis_slug("commissioner-2")),
            ("precinct-three", travis_slug("commissioner-3")),
            ("precinct-four", travis_slug("commissioner-4")),
        ):
            try:
                member_pages[slug] = fetch_text(f"https://www.traviscountytx.gov/commissioners-court/{path}")
            except RuntimeError:
                member_pages[slug] = ""
    snapshot, profiles, claims = build(
        austin_council_html,
        travis_court_html,
        austin_mayor_html,
        travis_clerk_html,
        travis_tax_html,
        travis_da_html,
        travis_ca_html,
        travis_dc_html,
        travis_treasurer_html,
        member_pages,
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
