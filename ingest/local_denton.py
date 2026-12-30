"""Denton County / City of Denton local officials from official records.

Published names and offices are taken only from official Denton County and
City of Denton pages:
  - https://www.dentoncounty.gov/165/Commissioners-Court
  - https://www.dentoncounty.gov/1144/Elected-Officials
  - https://www.cityofdenton.com/413/City-Council
  - https://www.cityofdenton.com/m/directory/department?did=49

The City of Denton CivicPlus host is used only as a fetch fallback when the
canonical cityofdenton.com pages are blocked. Published source URLs stay on
the canonical official hosts.

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-denton-county-<office-or-precinct> and /p/tx-denton-<office-or-district>.

  python3 ingest/local_denton.py --download
  python3 ingest/local_denton.py --denton-court-html PATH --denton-elected-html PATH --denton-city-council-html PATH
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
    display_name,
    jurisdictions_map,
    normalize_official,
    snapshot_document,
    strip_html,
    write_local_outputs,
)

register_local_hosts(
    "dentoncounty.gov",
    "votedenton.gov",
    "cityofdenton.com",
    "tx-denton.civicplus.com",
)

SITE = BUILD / "site"
DENTON_COURT = "https://www.dentoncounty.gov/165/Commissioners-Court"
DENTON_ELECTED = "https://www.dentoncounty.gov/1144/Elected-Officials"
DENTON_JUDGE = "https://www.dentoncounty.gov/166/County-Judge"
DENTON_LOOKUP = "https://www.dentoncounty.gov/216/Precinct-1-Map"
DENTON_ELECTIONS = "https://www.votedenton.gov/"
DENTON_CITY_COUNCIL = "https://www.cityofdenton.com/413/City-Council"
DENTON_CITY_DIRECTORY = "https://www.cityofdenton.com/m/directory/department?did=49"
DENTON_CITY_ELECTIONS = "https://www.cityofdenton.com/421/Elections"
DENTON_CITY_LOOKUP = "https://www.cityofdenton.com/DocumentCenter/View/4843/All-City-Council-Voter-Districts-PDF"
DENTON_CITY_CIVICPLUS = "https://tx-denton.civicplus.com"

DENTON_PRECINCTS = list(range(1, 5))
DENTON_CITY_DISTRICTS = list(range(1, 5))
DENTON_CITY_PLACES = [5, 6]
DENTON_COUNTYWIDE = {
    "County Judge": ("county-judge", "Denton County Judge"),
    "Sheriff": ("sheriff", "Denton County Sheriff"),
    "County Clerk": ("county-clerk", "Denton County Clerk"),
    "District Clerk": ("district-clerk", "Denton County District Clerk"),
    "Tax Assessor-Collector": ("tax-assessor-collector", "Denton County Tax Assessor-Collector"),
    "County Treasurer": ("treasurer", "Denton County Treasurer"),
    "District Attorney": ("district-attorney", "Denton County District Attorney"),
}


def page_text(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    text = re.sub(r"<script[\s\S]*?</script>", " ", text, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    return strip_html(text)


def official_name(value):
    text = html_lib.unescape(strip_html(value))
    text = re.sub(r"\s+", " ", text).strip(" ,")
    text = re.sub(r"^(?:Honorable|Hon\.)\s+", "", text, flags=re.I)
    text = re.sub(r"^Judge\s+", "", text, flags=re.I)
    if text.isupper() or text.islower():
        text = display_name(text)
    return text.strip(" ,")


def denton_county_slug(office_key):
    return f"tx-denton-county-{office_key}"


def denton_slug(office_key):
    return f"tx-denton-{office_key}"


def _canonical_city_url(path, fallback):
    if not path:
        return fallback
    if path.startswith("https://"):
        rewritten = path.replace("https://tx-denton.civicplus.com", "https://www.cityofdenton.com")
        return rewritten if official_local_host(rewritten) else fallback
    if path.startswith("/"):
        url = "https://www.cityofdenton.com" + path
        return url if official_local_host(url) else fallback
    return fallback


def _abs_county_url(path, fallback):
    if not path:
        return fallback
    if path.startswith("https://"):
        return path if official_local_host(path) else fallback
    if path.startswith("/"):
        url = "https://www.dentoncounty.gov" + path
        return url if official_local_host(url) else fallback
    return fallback


def parse_denton_court(html):
    """Read the County Judge and precinct commissioners from the official Commissioners Court page."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    judge = re.search(
        r"<h2[^>]*>\s*(?:The Honorable\s+)?([^<]+?)\s*<br\s*/?>\s*County Judge\s*</h2>",
        text,
        re.I,
    )
    if judge:
        name = official_name(judge.group(1))
        if name:
            seen.add("county-judge")
            officials.append({
                "slug": denton_county_slug("county-judge"),
                "name": name,
                "office": "Denton County Judge",
                "office_key": "county-judge",
                "jurisdiction": "denton-county",
                "county_fips": "48121",
                "scope": "countywide",
                "source_url": DENTON_COURT,
                "roster_url": DENTON_COURT,
                "source_name": "Denton County Commissioners Court",
            })
    for match in re.finditer(
        r"<h2[^>]*>\s*([^<]+?)\s*<br\s*/?>\s*Commissioner Precinct\s+([1-4])\s*</h2>",
        text,
        re.I,
    ):
        name = official_name(match.group(1))
        number = int(match.group(2))
        if not name or number not in DENTON_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append({
            "slug": denton_county_slug(f"commissioner-{number}"),
            "name": name,
            "office": f"Denton County Commissioner, Precinct {number}",
            "office_key": f"commissioner-{number}",
            "jurisdiction": "denton-county",
            "county_fips": "48121",
            "precinct": number,
            "scope": "precinct",
            "source_url": DENTON_COURT,
            "roster_url": DENTON_COURT,
            "source_name": "Denton County Commissioners Court",
        })
    return officials


def parse_denton_elected(html):
    """Read Commissioners Court and core countywide elected officials from the official directory."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'widgetQuickLinksLink" href="([^"]+)"[^>]*>\s*([^<]+?)\s*</a>',
        text,
        re.I,
    ):
        href = match.group(1)
        label = strip_html(match.group(2))
        commissioner = re.fullmatch(
            r"Commissioner Precinct\s+([1-4]),\s*Commissioner\s+(.+)",
            label,
            re.I,
        )
        if commissioner:
            number = int(commissioner.group(1))
            name = official_name(commissioner.group(2))
            if not name or number not in DENTON_PRECINCTS or number in seen:
                continue
            seen.add(number)
            officials.append({
                "slug": denton_county_slug(f"commissioner-{number}"),
                "name": name,
                "office": f"Denton County Commissioner, Precinct {number}",
                "office_key": f"commissioner-{number}",
                "jurisdiction": "denton-county",
                "county_fips": "48121",
                "precinct": number,
                "scope": "precinct",
                "source_url": _abs_county_url(href, DENTON_ELECTED),
                "roster_url": DENTON_ELECTED,
                "source_name": "Denton County Elected Officials",
            })
            continue
        countywide = re.fullmatch(
            r"(County Judge|Sheriff|County Clerk|District Clerk|Tax Assessor-Collector|County Treasurer|District Attorney),\s*(?:Judge\s+)?(.+)",
            label,
            re.I,
        )
        if not countywide:
            continue
        mapped = DENTON_COUNTYWIDE.get(countywide.group(1))
        name = official_name(countywide.group(2))
        if not mapped or not name:
            continue
        key, office = mapped
        if key in seen:
            continue
        seen.add(key)
        officials.append({
            "slug": denton_county_slug(key),
            "name": name,
            "office": office,
            "office_key": key,
            "jurisdiction": "denton-county",
            "county_fips": "48121",
            "scope": "countywide",
            "source_url": _abs_county_url(href, DENTON_ELECTED),
            "roster_url": DENTON_ELECTED,
            "source_name": "Denton County Elected Officials",
        })
    return officials


def _denton_city_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": denton_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "denton",
        "place_fips": "4819972",
        "source_url": source_url,
        "roster_url": DENTON_CITY_COUNCIL,
        "source_name": "City of Denton City Council",
    }
    if extra:
        row.update(extra)
    return row


def parse_denton_city_council(html):
    """Read the mayor, district members, and at-large places from the official City Council page."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r"<h3[^>]*>\s*([^<]+?)\s*(?:<br[^>]*>\s*)?(Mayor|District\s+[1-4]|At-Large Place\s+[56]|Mayor Pro Tem)?\s*</h3>"
        r"(?:\s*<h3[^>]*>\s*(Mayor Pro Tem)\s*</h3>)?"
        r"(?:\s*<h3[^>]*>\s*(District\s+[1-4]|At-Large Place\s+[56])\s*</h3>)?",
        text,
        re.I,
    ):
        name = official_name(match.group(1))
        title = strip_html(match.group(2) or "")
        extra_title = strip_html(match.group(4) or "")
        if extra_title:
            title = extra_title
        if not name or re.fullmatch(r"(?:Mayor|Mayor Pro Tem|District\s+[1-4]|At-Large Place\s+[56])", name, re.I):
            continue
        if re.fullmatch(r"Mayor", title, re.I):
            if "mayor" in seen:
                continue
            seen.add("mayor")
            officials.append(_denton_city_row(name, "mayor", "Mayor of Denton", DENTON_CITY_COUNCIL, {"scope": "citywide"}))
            continue
        district = re.fullmatch(r"District\s+([1-4])", title, re.I)
        if district:
            number = int(district.group(1))
            if number in seen:
                continue
            seen.add(number)
            office = f"Denton City Council, District {number}"
            if match.group(3) or re.search(r"Mayor Pro Tem", match.group(0), re.I):
                office = f"Denton City Council, Mayor Pro Tem, District {number}"
            officials.append(_denton_city_row(
                name,
                f"district-{number}",
                office,
                DENTON_CITY_COUNCIL,
                {"district": number, "scope": "district"},
            ))
            continue
        place = re.fullmatch(r"At-Large Place\s+([56])", title, re.I)
        if place:
            number = int(place.group(1))
            key = f"place-{number}"
            if key in seen:
                continue
            seen.add(key)
            officials.append(_denton_city_row(
                name,
                key,
                f"Denton City Council, At-Large Place {number}",
                DENTON_CITY_COUNCIL,
                {"position": number, "scope": "place"},
            ))
    return officials


def parse_denton_city_directory(html):
    """Read council seats from the official City Council staff directory."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'<a href="([^"]+)" class="fw-bold no-underline-link">\s*([^<]+?)\s*</a>\s*'
        r'<div class="d-sm-block d-none">\s*([^<]+?)\s*</div>',
        text,
        re.I,
    ):
        href = match.group(1)
        name = official_name(match.group(2))
        title = strip_html(match.group(3))
        source_url = _canonical_city_url(href, DENTON_CITY_DIRECTORY)
        if not name or not title:
            continue
        if re.fullmatch(r"Mayor", title, re.I):
            if "mayor" in seen:
                continue
            seen.add("mayor")
            officials.append(_denton_city_row(name, "mayor", "Mayor of Denton", source_url, {"scope": "citywide"}))
            continue
        district = re.search(r"District\s+([1-4])", title, re.I)
        if district:
            number = int(district.group(1))
            if number in seen:
                continue
            seen.add(number)
            office = f"Denton City Council, District {number}"
            if re.search(r"Mayor Pro Tem", title, re.I):
                office = f"Denton City Council, Mayor Pro Tem, District {number}"
            officials.append(_denton_city_row(
                name,
                f"district-{number}",
                office,
                source_url,
                {"district": number, "scope": "district"},
            ))
            continue
        place = re.search(r"Place\s+([56])", title, re.I)
        if place:
            number = int(place.group(1))
            key = f"place-{number}"
            if key in seen:
                continue
            seen.add(key)
            officials.append(_denton_city_row(
                name,
                key,
                f"Denton City Council, At-Large Place {number}",
                source_url,
                {"position": number, "scope": "place"},
            ))
    return officials


def build_official(row, member_html, retrieved_at):
    extra = {}
    if row.get("county_fips"):
        extra["fips"] = row["county_fips"]
    elif row.get("place_fips"):
        extra["fips"] = row["place_fips"]
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def _civicplus_fallback(url):
    text = str(url or "")
    if "cityofdenton.com" not in text:
        return ""
    return text.replace("https://www.cityofdenton.com", DENTON_CITY_CIVICPLUS).replace(
        "https://cityofdenton.com", DENTON_CITY_CIVICPLUS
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
    return (
        [denton_slug("mayor")]
        + [denton_slug(f"district-{n}") for n in DENTON_CITY_DISTRICTS]
        + [denton_slug(f"place-{n}") for n in DENTON_CITY_PLACES]
        + [denton_county_slug("county-judge")]
        + [denton_county_slug(f"commissioner-{n}") for n in DENTON_PRECINCTS]
        + [denton_county_slug(key) for key, _office in DENTON_COUNTYWIDE.values() if key != "county-judge"]
    )


def build(
    denton_court_html,
    denton_elected_html,
    denton_city_council_html,
    denton_city_directory_html="",
    member_pages=None,
    retrieved_at=None,
):
    retrieved_at = retrieved_at or now_iso()
    court = parse_denton_court(denton_court_html)
    directory = parse_denton_elected(denton_elected_html)
    by_slug = {}
    for row in court + directory:
        by_slug[row["slug"]] = row
    city = parse_denton_city_council(denton_city_council_html)
    if len(city) < 7:
        for row in parse_denton_city_directory(denton_city_directory_html):
            if row["slug"] not in {item["slug"] for item in city}:
                city.append(row)
    rows = list(by_slug.values()) + city
    officials = []
    profiles = []
    claims = {}
    skipped = []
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
        jurisdictions_map(["48121", "4819972"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "denton_court_url": DENTON_COURT,
            "denton_elected_url": DENTON_ELECTED,
            "denton_elections_url": DENTON_ELECTIONS,
            "denton_lookup_url": DENTON_LOOKUP,
            "denton_city_council_url": DENTON_CITY_COUNCIL,
            "denton_city_elections_url": DENTON_CITY_ELECTIONS,
            "denton_city_lookup_url": DENTON_CITY_LOOKUP,
            "note": "Published facts are confirmed against official Denton County and City of Denton pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or council districts.",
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
        "denton-court.html": DENTON_COURT,
        "denton-elected.html": DENTON_ELECTED,
        "denton-city-council.html": DENTON_CITY_COUNCIL,
        "denton-city-directory.html": DENTON_CITY_DIRECTORY,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Denton County and City of Denton local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--denton-court-html")
    parser.add_argument("--denton-elected-html")
    parser.add_argument("--denton-city-council-html")
    parser.add_argument("--denton-city-directory-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        denton_court_html = html["denton-court.html"]
        denton_elected_html = html["denton-elected.html"]
        denton_city_council_html = html["denton-city-council.html"]
        denton_city_directory_html = html["denton-city-directory.html"]
    else:
        if not args.denton_court_html or not args.denton_elected_html or not args.denton_city_council_html:
            parser.error("provide --download or official HTML paths")
        denton_court_html = read_html(args.denton_court_html)
        denton_elected_html = read_html(args.denton_elected_html)
        denton_city_council_html = read_html(args.denton_city_council_html)
        denton_city_directory_html = read_html(args.denton_city_directory_html) if args.denton_city_directory_html else ""

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[denton_county_slug("county-judge")] = fetch_text(DENTON_JUDGE)
        except RuntimeError:
            member_pages[denton_county_slug("county-judge")] = ""
    snapshot, profiles, claims = build(
        denton_court_html,
        denton_elected_html,
        denton_city_council_html,
        denton_city_directory_html,
        member_pages,
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
