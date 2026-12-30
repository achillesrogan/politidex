"""Dallas / Dallas County local officials from official records.

Published names and offices are taken only from official City of Dallas and
Dallas County pages:
  - https://dallascityhall.com/government/Pages/city-council.aspx
  - https://dallascityhall.com/government/citymayor/Pages/default.aspx
  - https://www.dallascounty.org/government/elected-officials/

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-dallas-county-<office-or-district> and /p/tx-dallas-<office-or-district>.

  python3 ingest/local_dallas.py --download
  python3 ingest/local_dallas.py --dallas-council-html PATH --dallas-mayor-html PATH --dallas-county-html PATH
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

register_local_hosts("dallascityhall.com", "dallascounty.org", "dallascountyvotes.org")

SITE = BUILD / "site"
DALLAS_COUNCIL = "https://dallascityhall.com/government/Pages/city-council.aspx"
DALLAS_MAYOR = "https://dallascityhall.com/government/citymayor/Pages/default.aspx"
DALLAS_ELECTIONS = "https://dallascityhall.com/government/citysecretary/elections/Pages/elections.aspx"
DALLAS_LOOKUP = "https://dallascityhall.com/government/citysecretary/elections/Pages/MAPS.aspx"
DALLAS_COUNTY_ELECTED = "https://www.dallascounty.org/government/elected-officials/"
DALLAS_COUNTY_LOOKUP = "https://www.dallascounty.org/government/comcrt/whois.php"
DALLAS_COUNTY_VOTES = "https://www.dallascountyvotes.org/"
DALLAS_COUNTY_VOTER_LOOKUP = "https://www.dallascountyvotes.org/voters/registration/lookup/"

DALLAS_DISTRICTS = list(range(1, 15))
DALLAS_COUNTY_DISTRICTS = list(range(1, 5))
DALLAS_COUNTYWIDE = {
    "County Judge": ("county-judge", "Dallas County Judge"),
    "County Clerk": ("county-clerk", "Dallas County Clerk"),
    "District Clerk": ("district-clerk", "Dallas County District Clerk"),
    "County Treasurer": ("treasurer", "Dallas County Treasurer"),
    "Tax Assessor/Collector": ("tax-assessor-collector", "Dallas County Tax Assessor-Collector"),
    "Sheriff": ("sheriff", "Dallas County Sheriff"),
    "District Attorney": ("district-attorney", "Dallas County District Attorney"),
}


def page_text(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    text = re.sub(r"<script[\s\S]*?</script>", " ", text, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    text = strip_html(text)
    return re.sub(r"[\u200b\u200c\u200d\ufeff]", "", text)


def official_name(value):
    text = display_name(re.sub(r"[\u200b\u200c\u200d\ufeff]", "", str(value or "")))
    text = re.sub(r"^(?:Honorable|Hon\.)\s+", "", text, flags=re.I)
    text = re.sub(r",\s*(?:CTA|DDS)\b.*$", "", text, flags=re.I)
    return text.strip(" ,")


def dallas_slug(office_key):
    return f"tx-dallas-{office_key}"


def dallas_county_slug(office_key):
    return f"tx-dallas-county-{office_key}"


def parse_dallas_council(html):
    """Read council districts 1-14 from the official Dallas council cards."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'<a class="member-card" href="([^"]+)"[^>]*>[\s\S]*?'
        r'<h3 class="member-name">\s*([^<]+)\s*</h3>\s*'
        r'<p class="member-district">\s*District\s+(\d+)\s*</p>',
        text,
        re.I,
    ):
        name = official_name(match.group(2))
        number = int(match.group(3))
        source_url = match.group(1)
        if not name or number not in DALLAS_DISTRICTS or number in seen:
            continue
        if not official_local_host(source_url):
            source_url = DALLAS_COUNCIL
        seen.add(number)
        officials.append({
            "slug": dallas_slug(f"district-{number}"),
            "name": name,
            "office": f"Dallas City Council, District {number}",
            "office_key": f"district-{number}",
            "jurisdiction": "dallas",
            "place_fips": "4819000",
            "district": number,
            "scope": "district",
            "source_url": source_url,
            "roster_url": DALLAS_COUNCIL,
            "source_name": "Dallas City Council",
        })
    return officials


def parse_dallas_mayor(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    cleaned = page_text(text)
    match = re.search(
        r"MainTitleHeader\s+(.+?)\s+SubTitleHeader\s+\d+\w+\s+Mayor of Dallas",
        cleaned,
        re.I,
    )
    if not match:
        match = re.search(
            r"<h2>\s*([^<]+)\s*</h2>\s*<p>[^<]*Mayor of Dallas",
            text,
            re.I,
        )
    if not match:
        match = re.search(
            r"\b([A-Z][A-Za-z.'\-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][A-Za-z.'\-]+)+)\s+is the \d+\w+ Mayor of Dallas",
            cleaned,
        )
    if not match:
        return None
    name = official_name(match.group(1).replace("\xa0", " "))
    if not name:
        return None
    return {
        "slug": dallas_slug("mayor"),
        "name": name,
        "office": "Mayor of Dallas",
        "office_key": "mayor",
        "jurisdiction": "dallas",
        "place_fips": "4819000",
        "scope": "citywide",
        "source_url": DALLAS_MAYOR,
        "source_name": "City of Dallas Mayor",
    }


def parse_dallas_county_elected(html):
    """Read Commissioners Court and core countywide officials from the official listing."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'<div class="col-lg-6">\s*([^<]+?)\s*</div>\s*<div class="col-lg-6">\s*'
        r'(?:<div class="col-lg-6">\s*)?<a href="([^"]+)"[^>]*>\s*([^<]+?)\s*</a>',
        text,
        re.I,
    ):
        name = official_name(match.group(1))
        path = match.group(2)
        office_cell = strip_html(match.group(3))
        if not name:
            continue
        source_url = path if path.startswith("https://") else "https://www.dallascounty.org" + path
        if not official_local_host(source_url):
            source_url = DALLAS_COUNTY_ELECTED
        district = re.fullmatch(r"District No\.\s*([1-4])", office_cell, re.I)
        if district:
            number = int(district.group(1))
            if number in seen:
                continue
            seen.add(number)
            officials.append({
                "slug": dallas_county_slug(f"commissioner-{number}"),
                "name": name,
                "office": f"Dallas County Commissioner, District {number}",
                "office_key": f"commissioner-{number}",
                "jurisdiction": "dallas-county",
                "county_fips": "48113",
                "district": number,
                "scope": "district",
                "source_url": source_url,
                "roster_url": DALLAS_COUNTY_ELECTED,
                "source_name": "Dallas County elected officials",
            })
            continue
        mapped = DALLAS_COUNTYWIDE.get(office_cell)
        if not mapped:
            continue
        key, office = mapped
        if key in seen:
            continue
        seen.add(key)
        officials.append({
            "slug": dallas_county_slug(key),
            "name": name,
            "office": office,
            "office_key": key,
            "jurisdiction": "dallas-county",
            "county_fips": "48113",
            "scope": "countywide",
            "source_url": source_url,
            "roster_url": DALLAS_COUNTY_ELECTED,
            "source_name": "Dallas County elected officials",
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
        [dallas_slug("mayor")]
        + [dallas_slug(f"district-{n}") for n in DALLAS_DISTRICTS]
        + [dallas_county_slug("county-judge")]
        + [dallas_county_slug(f"commissioner-{n}") for n in DALLAS_COUNTY_DISTRICTS]
        + [dallas_county_slug(key) for key, _office in DALLAS_COUNTYWIDE.values() if key != "county-judge"]
    )


def build(dallas_council_html, dallas_mayor_html, dallas_county_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = []
    rows.extend(parse_dallas_council(dallas_council_html))
    mayor = parse_dallas_mayor(dallas_mayor_html)
    if mayor:
        rows.append(mayor)
    rows.extend(parse_dallas_county_elected(dallas_county_html))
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
        jurisdictions_map(["48113", "4819000"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "dallas_council_url": DALLAS_COUNCIL,
            "dallas_mayor_url": DALLAS_MAYOR,
            "dallas_elections_url": DALLAS_ELECTIONS,
            "dallas_lookup_url": DALLAS_LOOKUP,
            "dallas_county_elected_url": DALLAS_COUNTY_ELECTED,
            "dallas_county_lookup_url": DALLAS_COUNTY_LOOKUP,
            "dallas_county_votes_url": DALLAS_COUNTY_VOTES,
            "dallas_county_voter_lookup_url": DALLAS_COUNTY_VOTER_LOOKUP,
            "note": "Published facts are confirmed against official City of Dallas and Dallas County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner districts or council districts.",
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
        "dallas-council.html": DALLAS_COUNCIL,
        "dallas-mayor.html": DALLAS_MAYOR,
        "dallas-county-elected.html": DALLAS_COUNTY_ELECTED,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Dallas and Dallas County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--dallas-council-html")
    parser.add_argument("--dallas-mayor-html")
    parser.add_argument("--dallas-county-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        dallas_council_html = html["dallas-council.html"]
        dallas_mayor_html = html["dallas-mayor.html"]
        dallas_county_html = html["dallas-county-elected.html"]
    else:
        if not args.dallas_council_html or not args.dallas_mayor_html or not args.dallas_county_html:
            parser.error("provide --download or official HTML paths")
        dallas_council_html = read_html(args.dallas_council_html)
        dallas_mayor_html = read_html(args.dallas_mayor_html)
        dallas_county_html = read_html(args.dallas_county_html)

    member_pages = {}
    if not args.skip_member_pages:
        try:
            member_pages[dallas_slug("mayor")] = fetch_text(DALLAS_MAYOR)
        except RuntimeError:
            member_pages[dallas_slug("mayor")] = ""
        for number in DALLAS_DISTRICTS:
            slug = dallas_slug(f"district-{number}")
            try:
                member_pages[slug] = fetch_text(
                    f"https://dallascityhall.com/government/citycouncil/district{number}/Pages/default.aspx"
                )
            except RuntimeError:
                member_pages[slug] = ""
    snapshot, profiles, claims = build(dallas_council_html, dallas_mayor_html, dallas_county_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
