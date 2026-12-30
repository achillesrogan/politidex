"""Collin County / Plano local officials from official records.

Published names and offices are taken only from official Collin County and
City of Plano pages:
  - https://www.collincountytx.gov/government/commissioners-court
  - https://www.collincountytx.gov/contact/county-officials
  - https://www.plano.gov/contact-mayor-and-city-council
  - https://www.plano.gov/mayor-and-city-council

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-collin-<office-or-precinct> and /p/tx-plano-<office-or-place>.

  python3 ingest/local_collin_plano.py --download
  python3 ingest/local_collin_plano.py --collin-court-html PATH --collin-officials-html PATH --plano-council-html PATH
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

register_local_hosts("collincountytx.gov", "plano.gov")

SITE = BUILD / "site"
COLLIN_COURT = "https://www.collincountytx.gov/government/commissioners-court"
COLLIN_OFFICIALS = "https://www.collincountytx.gov/contact/county-officials"
COLLIN_JUDGE = "https://www.collincountytx.gov/government/commissioners-court/county-judge"
COLLIN_LOOKUP = "https://www.collincountytx.gov/government/commissioners-court/precincts"
COLLIN_ELECTIONS = "https://www.collincountytx.gov/elections"
PLANO_COUNCIL = "https://www.plano.gov/contact-mayor-and-city-council"
PLANO_MAYOR_COUNCIL = "https://www.plano.gov/mayor-and-city-council"
PLANO_ELECTIONS = "https://www.plano.gov/elections"
PLANO_LOOKUP = "https://www.plano.gov/asset/cc9999c9-3306-450d-92d0-8bbc03356b89"

COLLIN_PRECINCTS = list(range(1, 5))
# Plano elects eight council seats. Official pages label the mayor separately;
# Places 1-5, 7, and 8 are the remaining council seats as published.
PLANO_PLACES = [1, 2, 3, 4, 5, 7, 8]
COLLIN_COUNTYWIDE = {
    "County Judge": ("county-judge", "Collin County Judge"),
    "Sheriff": ("sheriff", "Collin County Sheriff"),
    "County Clerk": ("county-clerk", "Collin County Clerk"),
    "District Clerk": ("district-clerk", "Collin County District Clerk"),
    "Tax Assessor-Collector": ("tax-assessor-collector", "Collin County Tax Assessor-Collector"),
    "District Attorney": ("district-attorney", "Collin County District Attorney"),
}
PLANO_MEMBER_PAGES = {
    "mayor": "https://www.plano.gov/1349/Mayor-John-B-Muns",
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


def collin_slug(office_key):
    return f"tx-collin-{office_key}"


def plano_slug(office_key):
    return f"tx-plano-{office_key}"


def _abs_collin_url(path, fallback):
    if not path:
        return fallback
    if path.startswith("https://"):
        return path if official_local_host(path) else fallback
    if path.startswith("/"):
        url = "https://www.collincountytx.gov" + path
        return url if official_local_host(url) else fallback
    return fallback


def parse_collin_court(html):
    """Read the County Judge and precinct commissioners from the official Commissioners Court page."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    judge = re.search(
        r"<h3>\s*Elected County Judge\s*</h3>\s*<p>\s*<a href=\"([^\"]+)\">\s*([^<]+?)\s*</a>",
        text,
        re.I,
    )
    if judge:
        name = official_name(judge.group(2))
        if name:
            seen.add("county-judge")
            officials.append({
                "slug": collin_slug("county-judge"),
                "name": name,
                "office": "Collin County Judge",
                "office_key": "county-judge",
                "jurisdiction": "collin",
                "county_fips": "48085",
                "scope": "countywide",
                "source_url": _abs_collin_url(judge.group(1), COLLIN_COURT),
                "roster_url": COLLIN_COURT,
                "source_name": "Collin County Commissioners Court",
            })
    for match in re.finditer(
        r"<li>\s*Precinct\s+([1-4])\s*[–-]\s*<a href=\"([^\"]+)\">\s*([^<]+?)\s*</a>\s*</li>",
        text,
        re.I,
    ):
        number = int(match.group(1))
        name = official_name(match.group(3))
        if not name or number not in COLLIN_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append({
            "slug": collin_slug(f"commissioner-{number}"),
            "name": name,
            "office": f"Collin County Commissioner, Precinct {number}",
            "office_key": f"commissioner-{number}",
            "jurisdiction": "collin",
            "county_fips": "48085",
            "precinct": number,
            "scope": "precinct",
            "source_url": _abs_collin_url(match.group(2), COLLIN_COURT),
            "roster_url": COLLIN_COURT,
            "source_name": "Collin County Commissioners Court",
        })
    return officials


def parse_collin_officials(html):
    """Read Commissioners Court and core countywide elected officials from the official directory."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'<div class="officialCell">\s*<div class="rowHead">Name</div>\s*([^<]+?)\s*</div>\s*'
        r'<div class="officialCell">\s*<div class="rowHead">Title</div>\s*([^<]+?)\s*</div>',
        text,
        re.I,
    ):
        name = official_name(match.group(1))
        title = strip_html(match.group(2))
        if not name:
            continue
        commissioner = re.fullmatch(r"Commissioner,\s*Precinct\s*([1-4])", title, re.I)
        if commissioner:
            number = int(commissioner.group(1))
            if number in seen:
                continue
            seen.add(number)
            officials.append({
                "slug": collin_slug(f"commissioner-{number}"),
                "name": name,
                "office": f"Collin County Commissioner, Precinct {number}",
                "office_key": f"commissioner-{number}",
                "jurisdiction": "collin",
                "county_fips": "48085",
                "precinct": number,
                "scope": "precinct",
                "source_url": COLLIN_OFFICIALS,
                "source_name": "Collin County Officials",
            })
            continue
        mapped = COLLIN_COUNTYWIDE.get(title)
        if not mapped:
            continue
        key, office = mapped
        if key in seen:
            continue
        seen.add(key)
        officials.append({
            "slug": collin_slug(key),
            "name": name,
            "office": office,
            "office_key": key,
            "jurisdiction": "collin",
            "county_fips": "48085",
            "scope": "countywide",
            "source_url": COLLIN_OFFICIALS,
            "source_name": "Collin County Officials",
        })
    return officials


def _plano_place_from_title(title):
    text = strip_html(title)
    place = re.search(r"Place\s+([1-8])", text, re.I)
    if place:
        return int(place.group(1))
    return None


def parse_plano_place_from_bio(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(r"serves in Place\s+([1-8])", text, re.I)
    if not match:
        match = re.search(r"Council Member,\s*Place\s+([1-8])", page_text(text), re.I)
    if not match:
        match = re.search(r"Place\s+([1-8])", text)
    if not match:
        return None
    return int(match.group(1))


def parse_plano_council(html, bios=None):
    """Read the mayor and council places from the official contact listing."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    bios = bios or {}
    officials = []
    seen = set()
    for match in re.finditer(
        r'widgetTitle--link[^>]*>\s*<div class="cp-fieldWrapper">([^<]+)</div>\s*'
        r'<div class="cp-fieldWrapper">([^<]+)</div>\s*</a></h2>\s*'
        r'<div class="widgetMeta contentItem-secondary"><div class="cp-fieldWrapper">([^<]+)</div>'
        r'[\s\S]*?Learn more about[\s\S]*?<a href="([^"]+)"',
        text,
        re.I,
    ):
        name = official_name(f"{match.group(1)} {match.group(2)}")
        title = strip_html(match.group(3))
        href = match.group(4)
        if not name or not title:
            continue
        source_url = href if href.startswith("https://") else "https://www.plano.gov" + href
        if not official_local_host(source_url):
            source_url = PLANO_COUNCIL
        if re.fullmatch(r"Mayor", title, re.I):
            if "mayor" in seen:
                continue
            seen.add("mayor")
            officials.append({
                "slug": plano_slug("mayor"),
                "name": name,
                "office": "Mayor of Plano",
                "office_key": "mayor",
                "jurisdiction": "plano",
                "place_fips": "4858016",
                "scope": "citywide",
                "source_url": source_url,
                "roster_url": PLANO_COUNCIL,
                "source_name": "City of Plano Mayor and City Council",
            })
            continue
        place = _plano_place_from_title(title)
        if place is None:
            bio_html = bios.get(source_url) or bios.get(href) or ""
            if not bio_html:
                for key, value in bios.items():
                    if href and (href in str(key) or str(key) in href or source_url in str(key)):
                        bio_html = value
                        break
            place = parse_plano_place_from_bio(bio_html)
        if place not in PLANO_PLACES or place in seen:
            continue
        seen.add(place)
        office = f"Plano City Council, Place {place}"
        if re.search(r"Mayor Pro Tem", title, re.I) and not re.search(r"Deputy", title, re.I):
            office = f"Plano City Council, Mayor Pro Tem, Place {place}"
        elif re.search(r"Deputy Mayor Pro Tem", title, re.I):
            office = f"Plano City Council, Deputy Mayor Pro Tem, Place {place}"
        officials.append({
            "slug": plano_slug(f"place-{place}"),
            "name": name,
            "office": office,
            "office_key": f"place-{place}",
            "jurisdiction": "plano",
            "place_fips": "4858016",
            "position": place,
            "scope": "place",
            "source_url": source_url,
            "roster_url": PLANO_COUNCIL,
            "source_name": "City of Plano Mayor and City Council",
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
        [plano_slug("mayor")]
        + [plano_slug(f"place-{n}") for n in PLANO_PLACES]
        + [collin_slug("county-judge")]
        + [collin_slug(f"commissioner-{n}") for n in COLLIN_PRECINCTS]
        + [collin_slug(key) for key, _office in COLLIN_COUNTYWIDE.values() if key != "county-judge"]
    )


def build(
    collin_court_html,
    collin_officials_html,
    plano_council_html,
    plano_bios=None,
    member_pages=None,
    retrieved_at=None,
):
    retrieved_at = retrieved_at or now_iso()
    rows = []
    court = parse_collin_court(collin_court_html)
    directory = parse_collin_officials(collin_officials_html)
    by_slug = {}
    for row in directory + court:
        by_slug[row["slug"]] = row
    rows.extend(by_slug.values())
    rows.extend(parse_plano_council(plano_council_html, plano_bios))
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
        jurisdictions_map(["48085", "4858016"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "collin_court_url": COLLIN_COURT,
            "collin_officials_url": COLLIN_OFFICIALS,
            "collin_elections_url": COLLIN_ELECTIONS,
            "collin_lookup_url": COLLIN_LOOKUP,
            "plano_council_url": PLANO_COUNCIL,
            "plano_elections_url": PLANO_ELECTIONS,
            "plano_lookup_url": PLANO_LOOKUP,
            "note": "Published facts are confirmed against official Collin County and City of Plano pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or council places.",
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
        "collin-court.html": COLLIN_COURT,
        "collin-officials.html": COLLIN_OFFICIALS,
        "plano-council.html": PLANO_COUNCIL,
        "plano-mayor-council.html": PLANO_MAYOR_COUNCIL,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    council = html["plano-council.html"]
    bios = {}
    for href in re.findall(r'Learn more about[\s\S]*?<a href="([^"]+)"', council, re.I):
        url = href if href.startswith("https://") else "https://www.plano.gov" + href
        if not official_local_host(url):
            continue
        try:
            bios[url] = fetch_text(url)
            bios[href] = bios[url]
        except RuntimeError:
            bios[url] = ""
            bios[href] = ""
        bios[href] = bios.get(url) or bios.get(href) or ""
    html["plano-bios"] = bios
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Collin County and Plano local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--collin-court-html")
    parser.add_argument("--collin-officials-html")
    parser.add_argument("--plano-council-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    plano_bios = {}
    if args.download:
        html = download_pages()
        collin_court_html = html["collin-court.html"]
        collin_officials_html = html["collin-officials.html"]
        plano_council_html = html["plano-council.html"]
        plano_bios = html.get("plano-bios") or {}
    else:
        if not args.collin_court_html or not args.collin_officials_html or not args.plano_council_html:
            parser.error("provide --download or official HTML paths")
        collin_court_html = read_html(args.collin_court_html)
        collin_officials_html = read_html(args.collin_officials_html)
        plano_council_html = read_html(args.plano_council_html)

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[collin_slug("county-judge")] = fetch_text(COLLIN_JUDGE)
        except RuntimeError:
            member_pages[collin_slug("county-judge")] = ""
        try:
            member_pages[plano_slug("mayor")] = fetch_text(PLANO_MEMBER_PAGES["mayor"])
        except RuntimeError:
            member_pages[plano_slug("mayor")] = ""
    snapshot, profiles, claims = build(
        collin_court_html,
        collin_officials_html,
        plano_council_html,
        plano_bios,
        member_pages,
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
