"""El Paso / El Paso County local officials from official records.

Published names and offices are taken only from official City of El Paso and
El Paso County pages:
  - https://www.elpasotexas.gov/government
  - https://www.elpasotexas.gov/government/mayor
  - https://epcountyvotestx.gov/elected-officials-and-candidate-information/elected-officials
  - https://www.epcounty.com/206/County-Judge
  - https://www.epcounty.com/194/Commissioner-Precinct-1
  - https://www.epcounty.com/195/Commissioner-Precinct-2
  - https://www.epcounty.com/196/Commissioner-Precinct-3
  - https://www.epcounty.com/197/Commissioner-Precinct-4

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-el-paso-county-<office-or-precinct> and /p/tx-el-paso-<office-or-district>.

  python3 ingest/local_elpaso.py --download
  python3 ingest/local_elpaso.py --elpaso-gov-html PATH --elpaso-county-elected-html PATH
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

register_local_hosts(
    "elpasotexas.gov",
    "epcounty.com",
    "epcountytx.gov",
    "epcountyvotes.com",
    "epcountyvotestx.gov",
)

SITE = BUILD / "site"
ELPASO_GOVERNMENT = "https://www.elpasotexas.gov/government"
ELPASO_MAYOR = "https://www.elpasotexas.gov/government/mayor"
ELPASO_ELECTIONS = "https://www2.elpasotexas.gov/municipal-clerk/CCElectionDocs/elections/"
ELPASO_LOOKUP = "https://gis.elpasotexas.gov/districting/"
ELPASO_COUNTY_ELECTED = "https://epcountyvotestx.gov/elected-officials-and-candidate-information/elected-officials"
ELPASO_COUNTY_JUDGE = "https://www.epcounty.com/206/County-Judge"
ELPASO_COUNTY_LOOKUP = "https://epcountyvotestx.gov/maps/county-commissioner-maps"
ELPASO_COUNTY_VOTES = "https://www.epcountyvotes.com/"
ELPASO_COUNTY_VOTES_CANONICAL = "https://epcountyvotestx.gov/"

ELPASO_DISTRICTS = list(range(1, 9))
ELPASO_COUNTY_PRECINCTS = list(range(1, 5))
ELPASO_COUNTY_PAGES = {
    1: "https://www.epcounty.com/194/Commissioner-Precinct-1",
    2: "https://www.epcounty.com/195/Commissioner-Precinct-2",
    3: "https://www.epcounty.com/196/Commissioner-Precinct-3",
    4: "https://www.epcounty.com/197/Commissioner-Precinct-4",
}
ELPASO_COUNTYWIDE = {
    "County Judge": ("county-judge", "El Paso County Judge"),
    "County Clerk": ("county-clerk", "El Paso County Clerk"),
    "County Attorney": ("county-attorney", "El Paso County Attorney"),
    "County Sheriff": ("sheriff", "El Paso County Sheriff"),
    "County Tax Assessor-Collector": ("tax-assessor-collector", "El Paso County Tax Assessor-Collector"),
    "District Clerk": ("district-clerk", "El Paso County District Clerk"),
    "District Attorney, 34th Judicial District": ("district-attorney", "El Paso County District Attorney"),
}


def page_text(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    text = re.sub(r"<script[\s\S]*?</script>", " ", text, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    return strip_html(text)


def official_name(value):
    text = display_name(value)
    text = re.sub(r"^(?:Honorable|Hon\.)\s+", "", text, flags=re.I)
    return text.strip(" ,")


def elpaso_slug(office_key):
    return f"tx-el-paso-{office_key}"


def elpaso_county_slug(office_key):
    return f"tx-el-paso-county-{office_key}"


def _abs_elpaso_url(path, fallback):
    if not path:
        return fallback
    if path.startswith("https://"):
        return path if official_local_host(path) else fallback
    if path.startswith("/"):
        url = "https://www.elpasotexas.gov" + path
        return url if official_local_host(url) else fallback
    return fallback


def parse_elpaso_government(html):
    """Read the mayor and district representatives from the official Government page."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    section = re.search(
        r"<h2>\s*Mayor\s*(?:&amp;|&)\s*Council\s*</h2>([\s\S]*?)(?:<h2\b|$)",
        text,
        re.I,
    )
    block = section.group(1) if section else text
    officials = []
    seen = set()
    for match in re.finditer(
        r'<div class="govInfo">[\s\S]*?<h3>\s*([^<]+?)\s*</h3>\s*'
        r'<p class="title">\s*(Mayor|District\s+(\d+))\s*</p>[\s\S]*?'
        r'<a href="([^"]+)" class="btn">(?:About|More)',
        block,
        re.I,
    ):
        name = official_name(match.group(1))
        if not name:
            continue
        source_url = _abs_elpaso_url(match.group(4), ELPASO_GOVERNMENT)
        if match.group(3):
            number = int(match.group(3))
            if number not in ELPASO_DISTRICTS or number in seen:
                continue
            seen.add(number)
            officials.append({
                "slug": elpaso_slug(f"district-{number}"),
                "name": name,
                "office": f"El Paso City Representative, District {number}",
                "office_key": f"district-{number}",
                "jurisdiction": "el-paso",
                "place_fips": "4824000",
                "district": number,
                "scope": "district",
                "source_url": source_url,
                "roster_url": ELPASO_GOVERNMENT,
                "source_name": "City of El Paso Government",
            })
            continue
        if "mayor" in seen:
            continue
        seen.add("mayor")
        officials.append({
            "slug": elpaso_slug("mayor"),
            "name": name,
            "office": "Mayor of El Paso",
            "office_key": "mayor",
            "jurisdiction": "el-paso",
            "place_fips": "4824000",
            "scope": "citywide",
            "source_url": source_url if source_url != ELPASO_GOVERNMENT else ELPASO_MAYOR,
            "roster_url": ELPASO_GOVERNMENT,
            "source_name": "City of El Paso Government",
        })
    return officials


def parse_elpaso_mayor(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r'<div class="content pageTitle">\s*<h1>\s*Mayor\s*</h1>[\s\S]*?<h2>\s*([^<]+?)\s*</h2>',
        text,
        re.I,
    )
    if not match:
        match = re.search(r"<h1>\s*Mayor\s*</h1>[\s\S]*?<h2>\s*([^<]+?)\s*</h2>", text, re.I)
    if not match:
        return None
    name = official_name(match.group(1))
    if not name:
        return None
    return {
        "slug": elpaso_slug("mayor"),
        "name": name,
        "office": "Mayor of El Paso",
        "office_key": "mayor",
        "jurisdiction": "el-paso",
        "place_fips": "4824000",
        "scope": "citywide",
        "source_url": ELPASO_MAYOR,
        "source_name": "City of El Paso Mayor",
    }


def parse_elpaso_district(html, number):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        rf'<div class="content pageTitle">\s*<h1>\s*District\s+{number}\s*</h1>[\s\S]*?<h2>\s*([^<]+?)\s*</h2>',
        text,
        re.I,
    )
    if not match:
        match = re.search(
            rf"<h1>\s*District\s+{number}\s*</h1>[\s\S]*?<h2>\s*([^<]+?)\s*</h2>",
            text,
            re.I,
        )
    if not match:
        return None
    name = official_name(match.group(1))
    if not name or number not in ELPASO_DISTRICTS:
        return None
    return {
        "slug": elpaso_slug(f"district-{number}"),
        "name": name,
        "office": f"El Paso City Representative, District {number}",
        "office_key": f"district-{number}",
        "jurisdiction": "el-paso",
        "place_fips": "4824000",
        "district": number,
        "scope": "district",
        "source_url": f"https://www.elpasotexas.gov/government/district-{number}",
        "source_name": "City of El Paso City Representative",
    }


def _county_source_url(path):
    if not path:
        return ELPASO_COUNTY_ELECTED
    if path.startswith("https://"):
        return path if official_local_host(path) else ELPASO_COUNTY_ELECTED
    if path.startswith("/"):
        url = "https://epcountyvotestx.gov" + path
        return url if official_local_host(url) else ELPASO_COUNTY_ELECTED
    return ELPASO_COUNTY_ELECTED


def parse_elpaso_county_elected(html):
    """Read countywide officials and precinct commissioners from the official elections directory."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'<a href="([^"]+)">\s*(County Judge|County Clerk|County Attorney|County Sheriff|County Tax Assessor-Collector|District Clerk|District Attorney, 34th Judicial District|County Commissioner\s*#\s*[1-4])\s+-\s+([^<]+?)\s*</a>',
        text,
        re.I,
    ):
        office_cell = strip_html(match.group(2))
        name = official_name(match.group(3))
        if not name:
            continue
        source_url = _county_source_url(match.group(1))
        commissioner = re.fullmatch(r"County Commissioner\s*#\s*([1-4])", office_cell, re.I)
        if commissioner:
            number = int(commissioner.group(1))
            if number in seen:
                continue
            seen.add(number)
            officials.append({
                "slug": elpaso_county_slug(f"commissioner-{number}"),
                "name": name,
                "office": f"El Paso County Commissioner, Precinct {number}",
                "office_key": f"commissioner-{number}",
                "jurisdiction": "el-paso-county",
                "county_fips": "48141",
                "precinct": number,
                "scope": "precinct",
                "source_url": source_url,
                "roster_url": ELPASO_COUNTY_ELECTED,
                "source_name": "El Paso County Elections elected officials",
            })
            continue
        mapped = ELPASO_COUNTYWIDE.get(office_cell)
        if not mapped:
            continue
        key, office = mapped
        if key in seen:
            continue
        seen.add(key)
        officials.append({
            "slug": elpaso_county_slug(key),
            "name": name,
            "office": office,
            "office_key": key,
            "jurisdiction": "el-paso-county",
            "county_fips": "48141",
            "scope": "countywide",
            "source_url": source_url,
            "roster_url": ELPASO_COUNTY_ELECTED,
            "source_name": "El Paso County Elections elected officials",
        })
    return officials


def parse_elpaso_county_judge(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r"<h3>\s*([^<]+?)\s*</h3>\s*(?:<[^>]+>\s*)*County Judge",
        text,
        re.I,
    )
    if not match:
        match = re.search(
            r"([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ]\.)?(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+)\s+El Paso County Judge",
            page_text(text),
        )
    if not match:
        return None
    name = official_name(match.group(1))
    if not name:
        return None
    return {
        "slug": elpaso_county_slug("county-judge"),
        "name": name,
        "office": "El Paso County Judge",
        "office_key": "county-judge",
        "jurisdiction": "el-paso-county",
        "county_fips": "48141",
        "scope": "countywide",
        "source_url": ELPASO_COUNTY_JUDGE,
        "source_name": "El Paso County Judge",
    }


def parse_elpaso_county_commissioner(html, number):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        rf"<h3>\s*([^<]+?)\s*</h3>\s*(?:<[^>]+>\s*)*(?:County Commissioner, Precinct {number}|Commissioner Pct\.?\s*{number})",
        text,
        re.I,
    )
    if not match:
        return None
    name = official_name(match.group(1))
    if not name or number not in ELPASO_COUNTY_PRECINCTS:
        return None
    return {
        "slug": elpaso_county_slug(f"commissioner-{number}"),
        "name": name,
        "office": f"El Paso County Commissioner, Precinct {number}",
        "office_key": f"commissioner-{number}",
        "jurisdiction": "el-paso-county",
        "county_fips": "48141",
        "precinct": number,
        "scope": "precinct",
        "source_url": ELPASO_COUNTY_PAGES[number],
        "source_name": "El Paso County Commissioner",
    }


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
        [elpaso_slug("mayor")]
        + [elpaso_slug(f"district-{n}") for n in ELPASO_DISTRICTS]
        + [elpaso_county_slug("county-judge")]
        + [elpaso_county_slug(f"commissioner-{n}") for n in ELPASO_COUNTY_PRECINCTS]
        + [elpaso_county_slug(key) for key, _office in ELPASO_COUNTYWIDE.values() if key != "county-judge"]
    )


def build(
    elpaso_gov_html,
    elpaso_county_elected_html,
    elpaso_mayor_html="",
    elpaso_district_html=None,
    elpaso_county_judge_html="",
    elpaso_county_commissioner_html=None,
    member_pages=None,
    retrieved_at=None,
):
    retrieved_at = retrieved_at or now_iso()
    rows = []
    city = parse_elpaso_government(elpaso_gov_html)
    rows.extend(city)
    if not any(row["slug"] == elpaso_slug("mayor") for row in city):
        mayor = parse_elpaso_mayor(elpaso_mayor_html)
        if mayor:
            rows.append(mayor)
    district_html = elpaso_district_html or {}
    for number in ELPASO_DISTRICTS:
        if any(row["slug"] == elpaso_slug(f"district-{number}") for row in rows):
            continue
        parsed = parse_elpaso_district(district_html.get(number) or "", number)
        if parsed:
            rows.append(parsed)
    county = parse_elpaso_county_elected(elpaso_county_elected_html)
    rows.extend(county)
    if not any(row["slug"] == elpaso_county_slug("county-judge") for row in county):
        judge = parse_elpaso_county_judge(elpaso_county_judge_html)
        if judge:
            rows.append(judge)
    commissioner_html = elpaso_county_commissioner_html or {}
    for number in ELPASO_COUNTY_PRECINCTS:
        if any(row["slug"] == elpaso_county_slug(f"commissioner-{number}") for row in rows):
            continue
        parsed = parse_elpaso_county_commissioner(commissioner_html.get(number) or "", number)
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
        jurisdictions_map(["48141", "4824000"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "elpaso_government_url": ELPASO_GOVERNMENT,
            "elpaso_mayor_url": ELPASO_MAYOR,
            "elpaso_elections_url": ELPASO_ELECTIONS,
            "elpaso_lookup_url": ELPASO_LOOKUP,
            "elpaso_county_elected_url": ELPASO_COUNTY_ELECTED,
            "elpaso_county_lookup_url": ELPASO_COUNTY_LOOKUP,
            "elpaso_county_votes_url": ELPASO_COUNTY_VOTES,
            "elpaso_county_votes_canonical_url": ELPASO_COUNTY_VOTES_CANONICAL,
            "note": "Published facts are confirmed against official City of El Paso and El Paso County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or council districts.",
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
        "elpaso-government.html": ELPASO_GOVERNMENT,
        "elpaso-mayor.html": ELPASO_MAYOR,
        "elpaso-county-elected.html": ELPASO_COUNTY_ELECTED,
        "elpaso-county-judge.html": ELPASO_COUNTY_JUDGE,
    }
    for number, url in ELPASO_COUNTY_PAGES.items():
        pages[f"elpaso-county-commissioner-{number}.html"] = url
    for number in ELPASO_DISTRICTS:
        pages[f"elpaso-district-{number}.html"] = f"https://www.elpasotexas.gov/government/district-{number}"
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build El Paso and El Paso County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--elpaso-gov-html")
    parser.add_argument("--elpaso-mayor-html")
    parser.add_argument("--elpaso-county-elected-html")
    parser.add_argument("--elpaso-county-judge-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    district_html = {}
    commissioner_html = {}
    if args.download:
        html = download_pages()
        elpaso_gov_html = html["elpaso-government.html"]
        elpaso_mayor_html = html["elpaso-mayor.html"]
        elpaso_county_elected_html = html["elpaso-county-elected.html"]
        elpaso_county_judge_html = html["elpaso-county-judge.html"]
        district_html = {n: html[f"elpaso-district-{n}.html"] for n in ELPASO_DISTRICTS}
        commissioner_html = {n: html[f"elpaso-county-commissioner-{n}.html"] for n in ELPASO_COUNTY_PRECINCTS}
    else:
        if not args.elpaso_gov_html or not args.elpaso_county_elected_html:
            parser.error("provide --download or official HTML paths")
        elpaso_gov_html = read_html(args.elpaso_gov_html)
        elpaso_mayor_html = read_html(args.elpaso_mayor_html) if args.elpaso_mayor_html else ""
        elpaso_county_elected_html = read_html(args.elpaso_county_elected_html)
        elpaso_county_judge_html = read_html(args.elpaso_county_judge_html) if args.elpaso_county_judge_html else ""

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[elpaso_slug("mayor")] = fetch_text(ELPASO_MAYOR)
        except RuntimeError:
            member_pages[elpaso_slug("mayor")] = ""
        for number in ELPASO_DISTRICTS:
            slug = elpaso_slug(f"district-{number}")
            try:
                member_pages[slug] = fetch_text(f"https://www.elpasotexas.gov/government/district-{number}")
            except RuntimeError:
                member_pages[slug] = ""
    snapshot, profiles, claims = build(
        elpaso_gov_html,
        elpaso_county_elected_html,
        elpaso_mayor_html,
        district_html,
        elpaso_county_judge_html,
        commissioner_html,
        member_pages,
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
