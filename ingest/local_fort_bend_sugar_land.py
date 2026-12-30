"""Fort Bend County / City of Sugar Land local officials from official records.

Published names and offices are taken only from official Fort Bend County and
City of Sugar Land pages:
  - https://www.fortbendcountytx.gov/government/governing-body/elected-officials
  - https://www.fortbendcountytx.gov/government/departments/commissioners-court
  - https://www.sugarlandtx.gov/160/Mayor-City-Council
  - https://www.sugarlandtx.gov/172/Mayor

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-fort-bend-<office-or-precinct> and /p/tx-sugar-land-<office-or-district>.

  python3 ingest/local_fort_bend_sugar_land.py --download
  python3 ingest/local_fort_bend_sugar_land.py --fort-bend-elected-html PATH --sugar-land-council-html PATH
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

register_local_hosts("fortbendcountytx.gov", "sugarlandtx.gov")

SITE = BUILD / "site"
FORT_BEND_ELECTED = "https://www.fortbendcountytx.gov/government/governing-body/elected-officials"
FORT_BEND_COURT = "https://www.fortbendcountytx.gov/government/departments/commissioners-court"
FORT_BEND_JUDGE = "https://www.fortbendcountytx.gov/government/departments/commissioners-court/county-judge"
FORT_BEND_LOOKUP = "https://www.fortbendcountytx.gov/government/departments/commissioners-court/current-redistricting-boundaries-adopted-jan-1-2026"
FORT_BEND_ELECTIONS = "https://www.fortbendcountytx.gov/government/departments/elections-voter-registration"
SUGAR_LAND_COUNCIL = "https://www.sugarlandtx.gov/160/Mayor-City-Council"
SUGAR_LAND_MAYOR = "https://www.sugarlandtx.gov/172/Mayor"
SUGAR_LAND_ELECTIONS = "https://www.sugarlandtx.gov/101/City-Clerk"
SUGAR_LAND_LOOKUP = "https://www.sugarlandtx.gov/1714/Know-Your-District"

FORT_BEND_PRECINCTS = list(range(1, 5))
SUGAR_LAND_DISTRICTS = list(range(1, 5))
SUGAR_LAND_AT_LARGE = [1, 2]
FORT_BEND_COUNTYWIDE = {
    "County Judge": ("county-judge", "Fort Bend County Judge"),
    "County Attorney": ("county-attorney", "Fort Bend County Attorney"),
    "County Clerk": ("county-clerk", "Fort Bend County Clerk"),
    "District Attorney": ("district-attorney", "Fort Bend County District Attorney"),
    "District Clerk": ("district-clerk", "Fort Bend County District Clerk"),
    "Sheriff's Office": ("sheriff", "Fort Bend County Sheriff"),
    "Sheriff": ("sheriff", "Fort Bend County Sheriff"),
    "Tax Assessor-Collector": ("tax-assessor-collector", "Fort Bend County Tax Assessor-Collector"),
    "Treasurer": ("treasurer", "Fort Bend County Treasurer"),
    "County Treasurer": ("treasurer", "Fort Bend County Treasurer"),
}


def page_text(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    text = re.sub(r"<script[\s\S]*?</script>", " ", text, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    return strip_html(text)


def official_name(value):
    text = html_lib.unescape(strip_html(value)).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip(" ,")
    text = re.sub(r"^(?:Honorable|Hon\.)\s+", "", text, flags=re.I)
    if text.isupper() or text.islower():
        text = display_name(text)
    return text.strip(" ,")


def fort_bend_slug(office_key):
    return f"tx-fort-bend-{office_key}"


def sugar_land_slug(office_key):
    return f"tx-sugar-land-{office_key}"


def _abs_fort_bend_url(path, fallback):
    if not path:
        return fallback
    if path.startswith("https://"):
        return path if official_local_host(path) else fallback
    if path.startswith("/"):
        url = "https://www.fortbendcountytx.gov" + path
        return url if official_local_host(url) else fallback
    return fallback


SUGAR_LAND_NIDS = {
    "172": "https://www.sugarlandtx.gov/172/Mayor",
    "161": "https://www.sugarlandtx.gov/161/At-Large-1",
    "162": "https://www.sugarlandtx.gov/162/At-Large-2",
    "164": "https://www.sugarlandtx.gov/164/District-1",
    "165": "https://www.sugarlandtx.gov/165/District-2",
    "166": "https://www.sugarlandtx.gov/166/District-3",
    "167": "https://www.sugarlandtx.gov/167/District-4",
}


def _abs_sugar_land_url(path, fallback):
    if not path:
        return fallback
    nid = re.search(r"[?&]NID=(\d+)", path, re.I)
    if nid and nid.group(1) in SUGAR_LAND_NIDS:
        return SUGAR_LAND_NIDS[nid.group(1)]
    if path.startswith("https://"):
        rewritten = path.replace("https://sugarlandtx.gov", "https://www.sugarlandtx.gov")
        nid = re.search(r"[?&]NID=(\d+)", rewritten, re.I)
        if nid and nid.group(1) in SUGAR_LAND_NIDS:
            return SUGAR_LAND_NIDS[nid.group(1)]
        return rewritten if official_local_host(rewritten) else fallback
    if path.startswith("/"):
        url = "https://www.sugarlandtx.gov" + path
        return url if official_local_host(url) else fallback
    return fallback


def _fort_bend_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": fort_bend_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "fort-bend",
        "county_fips": "48157",
        "source_url": source_url,
        "roster_url": FORT_BEND_ELECTED,
        "source_name": "Fort Bend County Elected Officials",
    }
    if extra:
        row.update(extra)
    return row


def parse_fort_bend_elected(html):
    """Read Commissioners Court and core countywide elected officials from the official directory."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'<li>\s*<a href="([^"]+)"[^>]*>\s*([^<]+)\s*</a>\s*-\s*(?:<small>\s*)*<small>\s*([^<]+)\s*</small>',
        text,
        re.I,
    ):
        href = match.group(1)
        office_cell = strip_html(match.group(2))
        name = official_name(match.group(3))
        if not name or len(name.split()) < 2:
            continue
        source_url = _abs_fort_bend_url(href, FORT_BEND_ELECTED)
        commissioner = re.fullmatch(r"Commissioner Precinct\s+([1-4])", office_cell, re.I)
        if commissioner:
            number = int(commissioner.group(1))
            if number not in FORT_BEND_PRECINCTS or number in seen:
                continue
            seen.add(number)
            officials.append(_fort_bend_row(
                name,
                f"commissioner-{number}",
                f"Fort Bend County Commissioner, Precinct {number}",
                source_url,
                {"precinct": number, "scope": "precinct"},
            ))
            continue
        mapped = FORT_BEND_COUNTYWIDE.get(office_cell)
        if not mapped:
            continue
        key, office = mapped
        if key in seen:
            continue
        seen.add(key)
        officials.append(_fort_bend_row(name, key, office, source_url, {"scope": "countywide"}))
    return officials


def parse_fort_bend_court(html):
    """Read the County Judge and precinct commissioners from Commissioners Court pages when listed."""
    text = page_text(html)
    officials = []
    seen = set()
    judge = re.search(
        r"County Judge\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ]\.)?(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+)",
        text,
    )
    if judge:
        name = official_name(judge.group(1))
        if name and "county-judge" not in seen:
            seen.add("county-judge")
            officials.append(_fort_bend_row(
                name,
                "county-judge",
                "Fort Bend County Judge",
                FORT_BEND_COURT,
                {"scope": "countywide", "roster_url": FORT_BEND_COURT, "source_name": "Fort Bend County Commissioners Court"},
            ))
    for match in re.finditer(
        r"Commissioner Precinct\s+([1-4])\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ]\.)?(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+)",
        text,
    ):
        number = int(match.group(1))
        name = official_name(match.group(2))
        if not name or number not in FORT_BEND_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append(_fort_bend_row(
            name,
            f"commissioner-{number}",
            f"Fort Bend County Commissioner, Precinct {number}",
            FORT_BEND_COURT,
            {
                "precinct": number,
                "scope": "precinct",
                "roster_url": FORT_BEND_COURT,
                "source_name": "Fort Bend County Commissioners Court",
            },
        ))
    return officials


def _sugar_land_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": sugar_land_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "sugar-land",
        "place_fips": "4870808",
        "source_url": source_url,
        "roster_url": SUGAR_LAND_COUNCIL,
        "source_name": "City of Sugar Land Mayor and City Council",
    }
    if extra:
        row.update(extra)
    return row


def parse_sugar_land_council(html):
    """Read the mayor, at-large members, and district members from the official council table."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'<td[^>]*data-th="Mayor[^"]*"[^>]*>\s*([^<]+)\s*(?:<br\s*/?>)?\s*</td>\s*'
        r'<td[^>]*data-th="Title"[^>]*>\s*(?:<a\b[^>]*href="([^"]+)"[^>]*>)?\s*([^<]+)\s*(?:</a>)?',
        text,
        re.I,
    ):
        name = official_name(match.group(1))
        href = match.group(2) or ""
        title = html_lib.unescape(strip_html(match.group(3))).replace("\xa0", " ")
        title = re.sub(r"\s+", " ", title).strip()
        if not name or not title or len(name.split()) < 2:
            continue
        source_url = _abs_sugar_land_url(href, SUGAR_LAND_COUNCIL)
        if re.fullmatch(r"Mayor", title, re.I):
            if "mayor" in seen:
                continue
            seen.add("mayor")
            officials.append(_sugar_land_row(name, "mayor", "Mayor of Sugar Land", source_url, {"scope": "citywide"}))
            continue
        at_large = re.search(r"At Large Position\s+([12])", title, re.I)
        if at_large:
            number = int(at_large.group(1))
            key = f"at-large-{number}"
            if number not in SUGAR_LAND_AT_LARGE or key in seen:
                continue
            seen.add(key)
            office = f"Sugar Land City Council, At-Large Position {number}"
            if re.search(r"Mayor Pro Tem", title, re.I):
                office = f"Sugar Land City Council, Mayor Pro Tem, At-Large Position {number}"
            officials.append(_sugar_land_row(
                name,
                key,
                office,
                source_url,
                {"position": number, "scope": "at-large"},
            ))
            continue
        district = re.fullmatch(r"District\s+([1-4])", title, re.I)
        if district:
            number = int(district.group(1))
            if number not in SUGAR_LAND_DISTRICTS or number in seen:
                continue
            seen.add(number)
            officials.append(_sugar_land_row(
                name,
                f"district-{number}",
                f"Sugar Land City Council, District {number}",
                source_url,
                {"district": number, "scope": "district"},
            ))
    return officials


def parse_sugar_land_mayor(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(r"<h2[^>]*>\s*([^<]+?)\s*</h2>", text, re.I)
    if not match:
        match = re.search(r"Mayor\s*</h1>[\s\S]{0,200}?<h2[^>]*>\s*([^<]+?)\s*</h2>", text, re.I)
    if not match:
        return None
    name = official_name(match.group(1))
    if not name or re.fullmatch(r"Mayor", name, re.I):
        return None
    return _sugar_land_row(name, "mayor", "Mayor of Sugar Land", SUGAR_LAND_MAYOR, {"scope": "citywide"})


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
    countywide = []
    seen = set()
    for key, _office in FORT_BEND_COUNTYWIDE.values():
        if key == "county-judge" or key in seen:
            continue
        seen.add(key)
        countywide.append(fort_bend_slug(key))
    return (
        [sugar_land_slug("mayor")]
        + [sugar_land_slug(f"at-large-{n}") for n in SUGAR_LAND_AT_LARGE]
        + [sugar_land_slug(f"district-{n}") for n in SUGAR_LAND_DISTRICTS]
        + [fort_bend_slug("county-judge")]
        + [fort_bend_slug(f"commissioner-{n}") for n in FORT_BEND_PRECINCTS]
        + countywide
    )


def build(
    fort_bend_elected_html,
    sugar_land_council_html,
    fort_bend_court_html="",
    sugar_land_mayor_html="",
    member_pages=None,
    retrieved_at=None,
):
    retrieved_at = retrieved_at or now_iso()
    directory = parse_fort_bend_elected(fort_bend_elected_html)
    court = parse_fort_bend_court(fort_bend_court_html)
    by_slug = {}
    for row in court + directory:
        by_slug[row["slug"]] = row
    city = parse_sugar_land_council(sugar_land_council_html)
    if not any(row["slug"] == sugar_land_slug("mayor") for row in city):
        mayor = parse_sugar_land_mayor(sugar_land_mayor_html)
        if mayor:
            city.append(mayor)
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
        jurisdictions_map(["48157", "4870808"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "fort_bend_elected_url": FORT_BEND_ELECTED,
            "fort_bend_court_url": FORT_BEND_COURT,
            "fort_bend_elections_url": FORT_BEND_ELECTIONS,
            "fort_bend_lookup_url": FORT_BEND_LOOKUP,
            "sugar_land_council_url": SUGAR_LAND_COUNCIL,
            "sugar_land_elections_url": SUGAR_LAND_ELECTIONS,
            "sugar_land_lookup_url": SUGAR_LAND_LOOKUP,
            "note": "Published facts are confirmed against official Fort Bend County and City of Sugar Land pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or council districts.",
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
        "fort-bend-elected.html": FORT_BEND_ELECTED,
        "fort-bend-court.html": FORT_BEND_COURT,
        "sugar-land-council.html": SUGAR_LAND_COUNCIL,
        "sugar-land-mayor.html": SUGAR_LAND_MAYOR,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Fort Bend County and Sugar Land local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--fort-bend-elected-html")
    parser.add_argument("--fort-bend-court-html")
    parser.add_argument("--sugar-land-council-html")
    parser.add_argument("--sugar-land-mayor-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        fort_bend_elected_html = html["fort-bend-elected.html"]
        fort_bend_court_html = html["fort-bend-court.html"]
        sugar_land_council_html = html["sugar-land-council.html"]
        sugar_land_mayor_html = html["sugar-land-mayor.html"]
    else:
        if not args.fort_bend_elected_html or not args.sugar_land_council_html:
            parser.error("provide --download or official HTML paths")
        fort_bend_elected_html = read_html(args.fort_bend_elected_html)
        fort_bend_court_html = read_html(args.fort_bend_court_html) if args.fort_bend_court_html else ""
        sugar_land_council_html = read_html(args.sugar_land_council_html)
        sugar_land_mayor_html = read_html(args.sugar_land_mayor_html) if args.sugar_land_mayor_html else ""

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[fort_bend_slug("county-judge")] = fetch_text(FORT_BEND_JUDGE)
        except RuntimeError:
            member_pages[fort_bend_slug("county-judge")] = ""
        try:
            member_pages[sugar_land_slug("mayor")] = fetch_text(SUGAR_LAND_MAYOR)
        except RuntimeError:
            member_pages[sugar_land_slug("mayor")] = ""
    snapshot, profiles, claims = build(
        fort_bend_elected_html,
        sugar_land_council_html,
        fort_bend_court_html,
        sugar_land_mayor_html,
        member_pages,
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
