"""San Antonio / Bexar County local officials from official records.

Published names and offices are taken only from official City of San Antonio
and Bexar County pages:
  - https://www.sa.gov/Directory/Departments/OCC/Archives-Records/History/Elected-Officials
  - https://www.sa.gov/Directory/Departments/Mayor-Council/City-Council
  - https://www.bexar.org/27/Government
  - https://www.bexar.org/2948/About-the-County-Clerk
  - https://www.bexar.org/2557/Sheriff-Javier-Salazar-Command-Staff
  - https://www.bexar.org/1515/Tax-Assessor-Collector
  - https://www.bexar.org/3439/Meet-the-District-Attorney

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-bexar-<office-or-precinct> and /p/tx-san-antonio-<office-or-district>.

  python3 ingest/local_sanantonio_bexar.py --download
  python3 ingest/local_sanantonio_bexar.py --sanantonio-elected-html PATH --bexar-gov-html PATH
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

register_local_hosts("sa.gov", "sanantonio.gov", "bexar.org")

SITE = BUILD / "site"
SANANTONIO_ELECTED = "https://www.sa.gov/Directory/Departments/OCC/Archives-Records/History/Elected-Officials"
SANANTONIO_COUNCIL = "https://www.sa.gov/Directory/Departments/Mayor-Council/City-Council"
SANANTONIO_MAYOR = "https://www.sa.gov/Directory/Departments/Mayor-Council/Mayor"
SANANTONIO_ELECTIONS = "https://www.sa.gov/Directory/Departments/OCC/Government/Elections-Campaign-Finance/Elections"
SANANTONIO_LOOKUP = "https://www.sanantonio.gov/Council/Find-My-Council-Member"
BEXAR_GOVERNMENT = "https://www.bexar.org/27/Government"
BEXAR_CLERK = "https://www.bexar.org/2948/About-the-County-Clerk"
BEXAR_SHERIFF = "https://www.bexar.org/2557/Sheriff-Javier-Salazar-Command-Staff"
BEXAR_TAX = "https://www.bexar.org/1515/Tax-Assessor-Collector"
BEXAR_DA = "https://www.bexar.org/3439/Meet-the-District-Attorney"
BEXAR_ELECTIONS = "https://www.bexar.org/m/directory/department?did=40"
BEXAR_LOOKUP = "https://maps.bexar.org/PrecinctFinder/"

SANANTONIO_DISTRICTS = list(range(1, 11))
BEXAR_PRECINCTS = list(range(1, 5))
BEXAR_COUNTYWIDE = {
    "county-clerk": ("Bexar County Clerk", BEXAR_CLERK, "Bexar County Clerk"),
    "sheriff": ("Bexar County Sheriff", BEXAR_SHERIFF, "Bexar County Sheriff"),
    "tax-assessor-collector": ("Bexar County Tax Assessor-Collector", BEXAR_TAX, "Bexar County Tax Assessor-Collector"),
    "district-attorney": ("Bexar County District Attorney", BEXAR_DA, "Bexar County District Attorney"),
}


def page_text(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    text = re.sub(r"<script[\s\S]*?</script>", " ", text, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    return strip_html(text)


def official_name(value):
    text = display_name(value)
    text = re.sub(r"^(?:Honorable|Hon\.)\s+", "", text, flags=re.I)
    text = re.sub(r",\s*(?:MPA|PCAC|PCC)\b.*$", "", text, flags=re.I)
    return text.strip(" ,")


def sanantonio_slug(office_key):
    return f"tx-san-antonio-{office_key}"


def bexar_slug(office_key):
    return f"tx-bexar-{office_key}"


def parse_sanantonio_elected(html):
    """Read the current mayor and council districts from the official elected-officials table."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    current = re.search(
        r'<h2[^>]*>\s*Current\s*</h2>([\s\S]*?)(?:<h2\b|$)',
        text,
        re.I,
    )
    block = current.group(1) if current else text
    officials = []
    mayor = re.search(
        r"<h4>\s*Mayor\s*</h4>\s*<p>\s*<a[^>]*>\s*([^<]+)\s*</a>",
        block,
        re.I,
    )
    if mayor:
        name = official_name(mayor.group(1))
        if name:
            officials.append({
                "slug": sanantonio_slug("mayor"),
                "name": name,
                "office": "Mayor of San Antonio",
                "office_key": "mayor",
                "jurisdiction": "san-antonio",
                "place_fips": "4865000",
                "scope": "citywide",
                "source_url": SANANTONIO_ELECTED,
                "source_name": "City of San Antonio elected officials",
            })
    seen = set()
    table = re.search(
        r"<h4>\s*Councilmembers\s*</h4>\s*<table[\s\S]*?</table>",
        block,
        re.I,
    )
    rows = table.group(0) if table else block
    for match in re.finditer(
        r"District\s+(\d+)\s*</a>\s*</td>\s*<td>\s*([^<]+)\s*</td>",
        rows,
        re.I,
    ):
        number = int(match.group(1))
        name = official_name(match.group(2))
        if not name or number not in SANANTONIO_DISTRICTS or number in seen:
            continue
        seen.add(number)
        officials.append({
            "slug": sanantonio_slug(f"district-{number}"),
            "name": name,
            "office": f"San Antonio City Council, District {number}",
            "office_key": f"district-{number}",
            "jurisdiction": "san-antonio",
            "place_fips": "4865000",
            "district": number,
            "scope": "district",
            "source_url": f"https://www.sa.gov/Directory/Departments/Mayor-Council/City-Council/D{number}",
            "roster_url": SANANTONIO_ELECTED,
            "source_name": "City of San Antonio elected officials",
        })
    return officials


def parse_sanantonio_council(html):
    """Fallback reader for the official council district cards."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r"Learn more about District\s+(\d+)'s councilmember,\s*([^.<]+)",
        page_text(text),
        re.I,
    ):
        number = int(match.group(1))
        name = official_name(match.group(2))
        if not name or number not in SANANTONIO_DISTRICTS or number in seen:
            continue
        seen.add(number)
        officials.append({
            "slug": sanantonio_slug(f"district-{number}"),
            "name": name,
            "office": f"San Antonio City Council, District {number}",
            "office_key": f"district-{number}",
            "jurisdiction": "san-antonio",
            "place_fips": "4865000",
            "district": number,
            "scope": "district",
            "source_url": SANANTONIO_COUNCIL,
            "source_name": "San Antonio City Council",
        })
    return officials


def parse_bexar_government(html):
    """Read the County Judge and precinct commissioners from the official Government page."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'<h1 class="headline nodashes"[^>]*>\s*([^<]+)\s*</h1>\s*'
        r'<p[^>]*>\s*<a href="([^"]+)">\s*(Bexar County Judge|Precinct\s+([1-4])\s+Commissioner)\s*</a>',
        text,
        re.I,
    ):
        name = official_name(match.group(1))
        path = match.group(2)
        if not name:
            continue
        source_url = path if path.startswith("https://") else "https://www.bexar.org" + path
        if not official_local_host(source_url):
            source_url = BEXAR_GOVERNMENT
        if match.group(4):
            number = int(match.group(4))
            if number in seen:
                continue
            seen.add(number)
            officials.append({
                "slug": bexar_slug(f"commissioner-{number}"),
                "name": name,
                "office": f"Bexar County Commissioner, Precinct {number}",
                "office_key": f"commissioner-{number}",
                "jurisdiction": "bexar",
                "county_fips": "48029",
                "precinct": number,
                "scope": "precinct",
                "source_url": source_url,
                "roster_url": BEXAR_GOVERNMENT,
                "source_name": "Bexar County Government",
            })
            continue
        if "county-judge" in seen:
            continue
        seen.add("county-judge")
        officials.append({
            "slug": bexar_slug("county-judge"),
            "name": name,
            "office": "Bexar County Judge",
            "office_key": "county-judge",
            "jurisdiction": "bexar",
            "county_fips": "48029",
            "scope": "countywide",
            "source_url": source_url,
            "roster_url": BEXAR_GOVERNMENT,
            "source_name": "Bexar County Government",
        })
    return officials


def _bexar_countywide(office_key, name, source_url=None, source_name=None):
    office, default_url, default_source = BEXAR_COUNTYWIDE[office_key]
    cleaned = official_name(name)
    if not cleaned:
        return None
    return {
        "slug": bexar_slug(office_key),
        "name": cleaned,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "bexar",
        "county_fips": "48029",
        "scope": "countywide",
        "source_url": source_url or default_url,
        "source_name": source_name or default_source,
    }


def parse_bexar_clerk(html):
    text = page_text(html)
    match = re.search(
        r"\b([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+)\s+is the first .+ elected as Bexar County Clerk",
        text,
    )
    if not match:
        match = re.search(
            r'<meta name="description" content="([^"]+?) is the first .+ elected as Bexar County Clerk',
            re.sub(r"<!--[\s\S]*?-->", " ", str(html or "")),
            re.I,
        )
    if not match:
        match = re.search(r"Honorable\s+([^<'\"]+?)(?:'s| is the)", re.sub(r"<!--[\s\S]*?-->", " ", str(html or "")), re.I)
    if not match:
        return None
    return _bexar_countywide("county-clerk", match.group(1))


def parse_bexar_sheriff(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r"<h1[^>]*>\s*Bexar County Sheriff\s+([^<]+)\s*</h1>",
        text,
        re.I,
    )
    if not match:
        match = re.search(
            r"<title>\s*Bexar County Sheriff\s+([^|<]+)",
            text,
            re.I,
        )
    if not match:
        return None
    return _bexar_countywide("sheriff", match.group(1))


def parse_bexar_tax(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r"<h1[^>]*>\s*Bexar County Tax Assessor-Collector,\s*([^<]+)\s*</h1>",
        text,
        re.I,
    )
    if not match:
        match = re.search(
            r"<title>\s*Bexar County Tax Assessor-Collector,\s*([^|<]+)",
            text,
            re.I,
        )
    if not match:
        return None
    return _bexar_countywide("tax-assessor-collector", match.group(1))


def parse_bexar_da(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r'<meta name="description" content="Learn about District Attorney ([^"]+?)\.?"',
        text,
        re.I,
    )
    if not match:
        match = re.search(
            r"District Attorney\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ]\.?)?(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+)",
            page_text(text),
        )
    if not match:
        match = re.search(
            r"\b([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ]\.)?(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+)\s*, a lifelong .+ served as District Attorney",
            page_text(text),
        )
    if not match:
        return None
    return _bexar_countywide("district-attorney", match.group(1))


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
        [sanantonio_slug("mayor")]
        + [sanantonio_slug(f"district-{n}") for n in SANANTONIO_DISTRICTS]
        + [bexar_slug("county-judge")]
        + [bexar_slug(f"commissioner-{n}") for n in BEXAR_PRECINCTS]
        + [bexar_slug(key) for key in BEXAR_COUNTYWIDE]
    )


def build(
    sanantonio_elected_html,
    bexar_gov_html,
    sanantonio_council_html="",
    bexar_clerk_html="",
    bexar_sheriff_html="",
    bexar_tax_html="",
    bexar_da_html="",
    member_pages=None,
    retrieved_at=None,
):
    retrieved_at = retrieved_at or now_iso()
    rows = []
    elected = parse_sanantonio_elected(sanantonio_elected_html)
    rows.extend(elected)
    if not any(row["slug"].startswith("tx-san-antonio-district-") for row in elected):
        rows.extend(parse_sanantonio_council(sanantonio_council_html))
    rows.extend(parse_bexar_government(bexar_gov_html))
    for parser, html in (
        (parse_bexar_clerk, bexar_clerk_html),
        (parse_bexar_sheriff, bexar_sheriff_html),
        (parse_bexar_tax, bexar_tax_html),
        (parse_bexar_da, bexar_da_html),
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
        jurisdictions_map(["48029", "4865000"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "sanantonio_elected_url": SANANTONIO_ELECTED,
            "sanantonio_council_url": SANANTONIO_COUNCIL,
            "sanantonio_elections_url": SANANTONIO_ELECTIONS,
            "sanantonio_lookup_url": SANANTONIO_LOOKUP,
            "bexar_government_url": BEXAR_GOVERNMENT,
            "bexar_elections_url": BEXAR_ELECTIONS,
            "bexar_lookup_url": BEXAR_LOOKUP,
            "note": "Published facts are confirmed against official City of San Antonio and Bexar County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or council districts.",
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
        "sanantonio-elected.html": SANANTONIO_ELECTED,
        "sanantonio-council.html": SANANTONIO_COUNCIL,
        "bexar-government.html": BEXAR_GOVERNMENT,
        "bexar-clerk.html": BEXAR_CLERK,
        "bexar-sheriff.html": BEXAR_SHERIFF,
        "bexar-tax.html": BEXAR_TAX,
        "bexar-da.html": BEXAR_DA,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build San Antonio and Bexar County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--sanantonio-elected-html")
    parser.add_argument("--sanantonio-council-html")
    parser.add_argument("--bexar-gov-html")
    parser.add_argument("--bexar-clerk-html")
    parser.add_argument("--bexar-sheriff-html")
    parser.add_argument("--bexar-tax-html")
    parser.add_argument("--bexar-da-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        sanantonio_elected_html = html["sanantonio-elected.html"]
        sanantonio_council_html = html["sanantonio-council.html"]
        bexar_gov_html = html["bexar-government.html"]
        bexar_clerk_html = html["bexar-clerk.html"]
        bexar_sheriff_html = html["bexar-sheriff.html"]
        bexar_tax_html = html["bexar-tax.html"]
        bexar_da_html = html["bexar-da.html"]
    else:
        if not args.sanantonio_elected_html or not args.bexar_gov_html:
            parser.error("provide --download or official HTML paths")
        sanantonio_elected_html = read_html(args.sanantonio_elected_html)
        sanantonio_council_html = read_html(args.sanantonio_council_html) if args.sanantonio_council_html else ""
        bexar_gov_html = read_html(args.bexar_gov_html)
        bexar_clerk_html = read_html(args.bexar_clerk_html) if args.bexar_clerk_html else ""
        bexar_sheriff_html = read_html(args.bexar_sheriff_html) if args.bexar_sheriff_html else ""
        bexar_tax_html = read_html(args.bexar_tax_html) if args.bexar_tax_html else ""
        bexar_da_html = read_html(args.bexar_da_html) if args.bexar_da_html else ""

    member_pages = {}
    if not args.skip_member_pages:
        try:
            member_pages[sanantonio_slug("mayor")] = fetch_text(SANANTONIO_MAYOR)
        except RuntimeError:
            member_pages[sanantonio_slug("mayor")] = ""
        try:
            member_pages[bexar_slug("county-judge")] = fetch_text("https://www.bexar.org/countyjudge")
        except RuntimeError:
            member_pages[bexar_slug("county-judge")] = ""
    snapshot, profiles, claims = build(
        sanantonio_elected_html,
        bexar_gov_html,
        sanantonio_council_html,
        bexar_clerk_html,
        bexar_sheriff_html,
        bexar_tax_html,
        bexar_da_html,
        member_pages,
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
