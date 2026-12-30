"""Montgomery County / City of Conroe local officials from official records.

Published names and offices are taken only from official Montgomery County and
City of Conroe pages:
  - https://www.mctx.org/departments/departments_a_-_c/commissioner_s_court/
  - https://www.mctx.org/for_government/index.php
  - https://www.mctx.org/index_clerk.php
  - https://www.mctxsheriff.org/
  - https://www.mctotx.org/about_us/index.php
  - https://mocotreasurer.org/about/
  - https://www.mctxdao.org/
  - https://www.mctx.org/departments/departments_a_-_c/county_attorney/index.php
  - https://www.mctx.org/departments/departments_d_-_f/district_clerk/index.php
  - https://www.cityofconroe.org/government/city_council/index.php
  - https://www.cityofconroe.org/government/index.php
  - https://www.cityofconroe.org/government/mayor.php

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-montgomery-<office-or-precinct> and /p/tx-conroe-<office-or-place>.

  python3 ingest/local_montgomery_conroe.py --download
  python3 ingest/local_montgomery_conroe.py --montgomery-court-html PATH --conroe-council-html PATH --conroe-gov-html PATH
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
    "mctx.org",
    "elections.mctx.org",
    "mctxsheriff.org",
    "mctotx.org",
    "mocotreasurer.org",
    "mctxdao.org",
    "cityofconroe.org",
)

SITE = BUILD / "site"
MONTGOMERY_COURT = "https://www.mctx.org/departments/departments_a_-_c/commissioner_s_court/"
MONTGOMERY_GOV = "https://www.mctx.org/for_government/index.php"
MONTGOMERY_JUDGE = "https://www.mctx.org/departments/departments_a_-_c/county_judge/index.php"
MONTGOMERY_CLERK = "https://www.mctx.org/index_clerk.php"
MONTGOMERY_SHERIFF = "https://www.mctxsheriff.org/"
MONTGOMERY_TAX = "https://www.mctotx.org/about_us/index.php"
MONTGOMERY_TREASURER = "https://mocotreasurer.org/about/"
MONTGOMERY_DA = "https://www.mctxdao.org/"
MONTGOMERY_CA = "https://www.mctx.org/departments/departments_a_-_c/county_attorney/index.php"
MONTGOMERY_DC = "https://www.mctx.org/departments/departments_d_-_f/district_clerk/index.php"
MONTGOMERY_LOOKUP = "https://gis.mctx.org/"
MONTGOMERY_ELECTIONS = "https://elections.mctx.org/"
CONROE_COUNCIL = "https://www.cityofconroe.org/government/city_council/index.php"
CONROE_GOV = "https://www.cityofconroe.org/government/index.php"
CONROE_MAYOR = "https://www.cityofconroe.org/government/mayor.php"
CONROE_ELECTIONS = "https://www.cityofconroe.org/government/elections.php"
CONROE_LOOKUP = "https://www.cityofconroe.org/services/geographic_information_system/interactive_maps/index.php"

MONTGOMERY_PRECINCTS = list(range(1, 5))
CONROE_PLACES = list(range(1, 6))
MONTGOMERY_COUNTYWIDE = {
    "county-clerk": ("county-clerk", "Montgomery County Clerk"),
    "sheriff": ("sheriff", "Montgomery County Sheriff"),
    "tax-assessor-collector": ("tax-assessor-collector", "Montgomery County Tax Assessor-Collector"),
    "treasurer": ("treasurer", "Montgomery County Treasurer"),
    "district-attorney": ("district-attorney", "Montgomery County District Attorney"),
    "county-attorney": ("county-attorney", "Montgomery County Attorney"),
    "district-clerk": ("district-clerk", "Montgomery County District Clerk"),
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
    text = re.sub(r"^(?:Judge|Sheriff|Mayor)\s+", "", text, flags=re.I)
    if text.isupper() or text.islower():
        text = display_name(text)
    return text.strip(" ,")


def montgomery_slug(office_key):
    return f"tx-montgomery-{office_key}"


def conroe_slug(office_key):
    return f"tx-conroe-{office_key}"


def _canonical_conroe_url(path, fallback):
    if not path:
        return fallback
    if path.startswith("https://"):
        rewritten = path.replace("https://cityofconroe.org", "https://www.cityofconroe.org")
        return rewritten if official_local_host(rewritten) else fallback
    if path.startswith("http://"):
        rewritten = "https://" + path[len("http://"):]
        rewritten = rewritten.replace("https://cityofconroe.org", "https://www.cityofconroe.org")
        return rewritten if official_local_host(rewritten) else fallback
    if path.startswith("/"):
        url = "https://www.cityofconroe.org" + path
        return url if official_local_host(url) else fallback
    return fallback


def _montgomery_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": montgomery_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "montgomery",
        "county_fips": "48339",
        "source_url": source_url,
        "roster_url": source_url,
        "source_name": "Montgomery County official pages",
    }
    if extra:
        row.update(extra)
    return row


def parse_montgomery_court(html):
    """Read the County Judge and precinct commissioners from the official Commissioners Court page."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    judge = re.search(
        r"County Judge[\s\S]{0,400}?<strong>\s*([^<]+?)\s*</strong>",
        text,
        re.I,
    )
    if judge:
        name = official_name(judge.group(1))
        if name:
            seen.add("county-judge")
            officials.append(_montgomery_row(
                name,
                "county-judge",
                "Montgomery County Judge",
                MONTGOMERY_COURT,
                {"scope": "countywide", "source_name": "Montgomery County Commissioners Court"},
            ))
    for match in re.finditer(
        r"Commissioner Precinct\s+([1-4])[\s\S]{0,400}?<strong>\s*([^<]+?)\s*</strong>",
        text,
        re.I,
    ):
        number = int(match.group(1))
        name = official_name(match.group(2))
        if not name or number not in MONTGOMERY_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append(_montgomery_row(
            name,
            f"commissioner-{number}",
            f"Montgomery County Commissioner, Precinct {number}",
            MONTGOMERY_COURT,
            {"precinct": number, "scope": "precinct", "source_name": "Montgomery County Commissioners Court"},
        ))
    if "county-judge" not in seen or len([key for key in seen if key != "county-judge"]) < 4:
        plain = page_text(text)
        if "county-judge" not in seen:
            fallback = re.search(r"County Judge\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][A-Za-z.'\-]+)+)", plain)
            if fallback:
                name = official_name(fallback.group(1))
                if name:
                    officials.append(_montgomery_row(
                        name,
                        "county-judge",
                        "Montgomery County Judge",
                        MONTGOMERY_COURT,
                        {"scope": "countywide", "source_name": "Montgomery County Commissioners Court"},
                    ))
        for number in MONTGOMERY_PRECINCTS:
            if number in seen:
                continue
            fallback = re.search(
                rf"Commissioner Precinct\s+{number}\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][A-Za-z.'\-]+)+)",
                plain,
            )
            if not fallback:
                continue
            name = official_name(fallback.group(1))
            if not name:
                continue
            officials.append(_montgomery_row(
                name,
                f"commissioner-{number}",
                f"Montgomery County Commissioner, Precinct {number}",
                MONTGOMERY_COURT,
                {"precinct": number, "scope": "precinct", "source_name": "Montgomery County Commissioners Court"},
            ))
    return officials


def parse_montgomery_government(html):
    """Read Commissioners Court listings from the official county government page."""
    text = html_lib.unescape(re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))).replace("\xa0", " ").replace("&nbsp;", " ")
    officials = []
    seen = set()
    judge = re.search(r"County Judge\s*-\s*([^<]+)", text, re.I)
    if judge:
        name = official_name(judge.group(1))
        if name:
            seen.add("county-judge")
            officials.append(_montgomery_row(
                name,
                "county-judge",
                "Montgomery County Judge",
                MONTGOMERY_GOV,
                {"scope": "countywide", "source_name": "Montgomery County Government"},
            ))
    for match in re.finditer(r"Commissioner Precinct\s+([1-4])\s*-\s*([^<]+)", text, re.I):
        number = int(match.group(1))
        name = official_name(match.group(2))
        if not name or number not in MONTGOMERY_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append(_montgomery_row(
            name,
            f"commissioner-{number}",
            f"Montgomery County Commissioner, Precinct {number}",
            MONTGOMERY_GOV,
            {"precinct": number, "scope": "precinct", "source_name": "Montgomery County Government"},
        ))
    return officials


def parse_montgomery_clerk(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r'class="h-link">\s*([^<]+)\s*</a>\s*<a href="tel:',
        text,
        re.I,
    )
    if not match:
        match = re.search(r"Montgomery County Clerk[\s\S]{0,200}?([A-Z]\.\s+[A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)+)", page_text(text))
    if not match:
        return None
    name = official_name(match.group(1))
    if not name or re.fullmatch(r"(?:Montgomery )?County Clerk", name, re.I):
        return None
    return _montgomery_row(
        name,
        "county-clerk",
        "Montgomery County Clerk",
        MONTGOMERY_CLERK,
        {"scope": "countywide", "source_name": "Montgomery County Clerk"},
    )


def sheriff_admin_url(home_html):
    text = str(home_html or "")
    for href in re.findall(r'href="([^"]+)"', text, re.I):
        url = href
        if url.startswith("/"):
            url = "https://www.mctxsheriff.org" + url
        if url.startswith("http://"):
            url = "https://" + url[len("http://"):]
        if not official_local_host(url):
            continue
        if re.search(r"/administration/[^/]+\.php$", url, re.I) and not url.lower().endswith("/index.php"):
            return url
    return ""


def parse_montgomery_sheriff(html, source_url=None):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    candidates = []
    for pattern in (
        r">\s*Sheriff(?:&nbsp;|\s)+([^<]+?)\s*<",
        r"<h[1-3][^>]*>\s*Sheriff\s+([^<]+?)\s*</h[1-3]>",
        r"Sheriff(?:&nbsp;|\s)+([A-Z][A-Za-z.'\-]+(?:(?:&nbsp;|\s)+[A-Z][A-Za-z.'\-]+){1,3})",
    ):
        for match in re.finditer(pattern, text, re.I):
            candidates.append(match.group(1))
    name = ""
    for candidate in candidates:
        parsed = official_name(html_lib.unescape(candidate).replace("\xa0", " "))
        if parsed and len(parsed.split()) >= 2:
            name = parsed
            break
    if not name:
        return None
    url = source_url if source_url and official_local_host(source_url) else MONTGOMERY_SHERIFF
    return _montgomery_row(
        name,
        "sheriff",
        "Montgomery County Sheriff",
        url,
        {"scope": "countywide", "source_name": "Montgomery County Sheriff"},
    )


def parse_montgomery_tax(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r"-\s*([^<-]+?)\s*-\s*Tax Assessor-Collector",
        html_lib.unescape(text),
        re.I,
    )
    if not match:
        match = re.search(
            r"([A-Z][A-Za-z.'\-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][A-Za-z.'\-]+)+)\s*-\s*Tax Assessor-Collector",
            page_text(text),
        )
    if not match:
        return None
    name = official_name(match.group(1).lstrip("- "))
    if not name:
        return None
    return _montgomery_row(
        name,
        "tax-assessor-collector",
        "Montgomery County Tax Assessor-Collector",
        MONTGOMERY_TAX,
        {"scope": "countywide", "source_name": "Montgomery County Tax Assessor-Collector"},
    )


def parse_montgomery_treasurer(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r"<h5[^>]*>\s*County Treasurer\s*(?:<br\s*/?>)+\s*([^<]+)\s*</h5>",
        text,
        re.I,
    )
    if not match:
        match = re.search(
            r"County Treasurer\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][A-Za-z.'\-]+)+)",
            page_text(text),
        )
    if not match:
        return None
    name = official_name(match.group(1))
    if not name or len(name.split()) < 2:
        return None
    return _montgomery_row(
        name,
        "treasurer",
        "Montgomery County Treasurer",
        MONTGOMERY_TREASURER,
        {"scope": "countywide", "source_name": "Montgomery County Treasurer"},
    )


def parse_montgomery_da(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r"<strong>\s*District Attorney\s+([^<]+?)\s*</strong>",
        text,
        re.I,
    )
    if not match:
        match = re.search(
            r"District Attorney\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][A-Za-z.'\-]+)+)",
            page_text(text),
        )
    if not match:
        return None
    name = official_name(match.group(1))
    if not name or len(name.split()) < 2:
        return None
    return _montgomery_row(
        name,
        "district-attorney",
        "Montgomery County District Attorney",
        MONTGOMERY_DA,
        {"scope": "countywide", "source_name": "Montgomery County District Attorney"},
    )


def parse_montgomery_office_header(html, office_key, office, source_url, source_name, heading):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        rf"{re.escape(heading)}</h1>[\s\S]{{0,400}}?<p class=\"sub-header[^\"]*\"[^>]*>\s*([^<]+?)\s*</p>",
        text,
        re.I,
    )
    if not match:
        match = re.search(
            rf"{re.escape(heading)}\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][A-Za-z.'\-]+)+)",
            page_text(text),
        )
    if not match:
        return None
    name = official_name(match.group(1))
    if not name:
        return None
    return _montgomery_row(
        name,
        office_key,
        office,
        source_url,
        {"scope": "countywide", "source_name": source_name},
    )


def _conroe_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": conroe_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "conroe",
        "place_fips": "4816432",
        "source_url": source_url,
        "roster_url": CONROE_COUNCIL,
        "source_name": "City of Conroe City Council",
    }
    if extra:
        row.update(extra)
    return row


def parse_conroe_council(html):
    """Read council places from the official City Council directory."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r"<h2>\s*([^,<]+?),\s*(?:Mayor Pro Tem,\s*)?(?:Council\s+)?Place\s+([1-5])\s*</h2>",
        text,
        re.I,
    ):
        name = official_name(match.group(1))
        number = int(match.group(2))
        if not name or number not in CONROE_PLACES or number in seen:
            continue
        seen.add(number)
        office = f"Conroe City Council, Place {number}"
        if re.search(r"Mayor Pro Tem", match.group(0), re.I):
            office = f"Conroe City Council, Mayor Pro Tem, Place {number}"
        officials.append(_conroe_row(
            name,
            f"place-{number}",
            office,
            CONROE_COUNCIL,
            {"position": number, "scope": "place"},
        ))
    return officials


def parse_conroe_government(html):
    """Read the mayor and council places from the official City government page."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    mayor = re.search(r"<p>\s*Mayor\s+([^<]+?)\s*</p>", text, re.I)
    if mayor:
        name = official_name(mayor.group(1))
        if name:
            seen.add("mayor")
            officials.append(_conroe_row(
                name,
                "mayor",
                "Mayor of Conroe",
                CONROE_GOV,
                {"scope": "citywide", "roster_url": CONROE_GOV, "source_name": "City of Conroe Government"},
            ))
    for match in re.finditer(
        r"<p>\s*(?:Council(?:man|woman|member)|Mayor Pro Tem)\s+([^<]+?)\s*</p>[\s\S]{0,400}?Place\s+([1-5])",
        text,
        re.I,
    ):
        name = official_name(match.group(1))
        number = int(match.group(2))
        if not name or number not in CONROE_PLACES or number in seen:
            continue
        seen.add(number)
        office = f"Conroe City Council, Place {number}"
        if re.search(r"Mayor Pro Tem", match.group(0), re.I):
            office = f"Conroe City Council, Mayor Pro Tem, Place {number}"
        officials.append(_conroe_row(
            name,
            f"place-{number}",
            office,
            CONROE_GOV,
            {"position": number, "scope": "place", "roster_url": CONROE_GOV, "source_name": "City of Conroe Government"},
        ))
    return officials


def parse_conroe_mayor(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(r"<title>\s*Mayor\s+([^<]+?)\s*</title>", text, re.I)
    if not match:
        match = re.search(r"Mayor\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][A-Za-z.'\-]+)+)", page_text(text))
    if not match:
        return None
    name = official_name(match.group(1))
    if not name:
        return None
    return _conroe_row(
        name,
        "mayor",
        "Mayor of Conroe",
        CONROE_MAYOR,
        {"scope": "citywide", "roster_url": CONROE_MAYOR, "source_name": "City of Conroe Mayor"},
    )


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
        [conroe_slug("mayor")]
        + [conroe_slug(f"place-{n}") for n in CONROE_PLACES]
        + [montgomery_slug("county-judge")]
        + [montgomery_slug(f"commissioner-{n}") for n in MONTGOMERY_PRECINCTS]
        + [montgomery_slug(key) for key, _office in MONTGOMERY_COUNTYWIDE.values()]
    )


def build(
    montgomery_court_html,
    conroe_council_html,
    conroe_gov_html="",
    montgomery_gov_html="",
    montgomery_clerk_html="",
    montgomery_sheriff_html="",
    montgomery_sheriff_url="",
    montgomery_tax_html="",
    montgomery_treasurer_html="",
    montgomery_da_html="",
    montgomery_ca_html="",
    montgomery_dc_html="",
    conroe_mayor_html="",
    member_pages=None,
    retrieved_at=None,
):
    retrieved_at = retrieved_at or now_iso()
    court = parse_montgomery_court(montgomery_court_html)
    government = parse_montgomery_government(montgomery_gov_html)
    by_slug = {}
    for row in government + court:
        by_slug[row["slug"]] = row
    extras = [
        parse_montgomery_clerk(montgomery_clerk_html),
        parse_montgomery_sheriff(montgomery_sheriff_html, montgomery_sheriff_url),
        parse_montgomery_tax(montgomery_tax_html),
        parse_montgomery_treasurer(montgomery_treasurer_html),
        parse_montgomery_da(montgomery_da_html),
        parse_montgomery_office_header(
            montgomery_ca_html,
            "county-attorney",
            "Montgomery County Attorney",
            MONTGOMERY_CA,
            "Montgomery County Attorney",
            "County Attorney",
        ),
        parse_montgomery_office_header(
            montgomery_dc_html,
            "district-clerk",
            "Montgomery County District Clerk",
            MONTGOMERY_DC,
            "Montgomery County District Clerk",
            "District Clerk",
        ),
    ]
    for row in extras:
        if row:
            by_slug[row["slug"]] = row
    city = parse_conroe_government(conroe_gov_html)
    council = parse_conroe_council(conroe_council_html)
    city_by_slug = {row["slug"]: row for row in city}
    for row in council:
        city_by_slug[row["slug"]] = row
    if conroe_slug("mayor") not in city_by_slug:
        mayor = parse_conroe_mayor(conroe_mayor_html)
        if mayor:
            city_by_slug[mayor["slug"]] = mayor
    rows = list(by_slug.values()) + list(city_by_slug.values())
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
        jurisdictions_map(["48339", "4816432"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "montgomery_court_url": MONTGOMERY_COURT,
            "montgomery_gov_url": MONTGOMERY_GOV,
            "montgomery_elections_url": MONTGOMERY_ELECTIONS,
            "montgomery_lookup_url": MONTGOMERY_LOOKUP,
            "conroe_council_url": CONROE_COUNCIL,
            "conroe_gov_url": CONROE_GOV,
            "conroe_elections_url": CONROE_ELECTIONS,
            "conroe_lookup_url": CONROE_LOOKUP,
            "note": "Published facts are confirmed against official Montgomery County and City of Conroe pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or council places.",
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
        "montgomery-court.html": MONTGOMERY_COURT,
        "montgomery-gov.html": MONTGOMERY_GOV,
        "montgomery-clerk.html": MONTGOMERY_CLERK,
        "montgomery-sheriff.html": MONTGOMERY_SHERIFF,
        "montgomery-tax.html": MONTGOMERY_TAX,
        "montgomery-treasurer.html": MONTGOMERY_TREASURER,
        "montgomery-da.html": MONTGOMERY_DA,
        "montgomery-ca.html": MONTGOMERY_CA,
        "montgomery-dc.html": MONTGOMERY_DC,
        "conroe-council.html": CONROE_COUNCIL,
        "conroe-gov.html": CONROE_GOV,
        "conroe-mayor.html": CONROE_MAYOR,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    sheriff_url = sheriff_admin_url(html["montgomery-sheriff.html"])
    html["montgomery-sheriff-url"] = sheriff_url
    if sheriff_url:
        try:
            bio = fetch_text(sheriff_url)
        except RuntimeError:
            bio = ""
        (raw / "montgomery-sheriff-admin.html").write_text(bio, encoding="utf-8")
        html["montgomery-sheriff-admin.html"] = bio
    else:
        html["montgomery-sheriff-admin.html"] = ""
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Montgomery County and Conroe local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--montgomery-court-html")
    parser.add_argument("--montgomery-gov-html")
    parser.add_argument("--montgomery-clerk-html")
    parser.add_argument("--montgomery-sheriff-html")
    parser.add_argument("--montgomery-tax-html")
    parser.add_argument("--montgomery-treasurer-html")
    parser.add_argument("--montgomery-da-html")
    parser.add_argument("--montgomery-ca-html")
    parser.add_argument("--montgomery-dc-html")
    parser.add_argument("--conroe-council-html")
    parser.add_argument("--conroe-gov-html")
    parser.add_argument("--conroe-mayor-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    sheriff_url = ""
    if args.download:
        html = download_pages()
        montgomery_court_html = html["montgomery-court.html"]
        montgomery_gov_html = html["montgomery-gov.html"]
        montgomery_clerk_html = html["montgomery-clerk.html"]
        montgomery_sheriff_html = html.get("montgomery-sheriff-admin.html") or html["montgomery-sheriff.html"]
        sheriff_url = html.get("montgomery-sheriff-url") or MONTGOMERY_SHERIFF
        montgomery_tax_html = html["montgomery-tax.html"]
        montgomery_treasurer_html = html["montgomery-treasurer.html"]
        montgomery_da_html = html["montgomery-da.html"]
        montgomery_ca_html = html["montgomery-ca.html"]
        montgomery_dc_html = html["montgomery-dc.html"]
        conroe_council_html = html["conroe-council.html"]
        conroe_gov_html = html["conroe-gov.html"]
        conroe_mayor_html = html["conroe-mayor.html"]
    else:
        if not args.montgomery_court_html or not args.conroe_council_html:
            parser.error("provide --download or official HTML paths")
        montgomery_court_html = read_html(args.montgomery_court_html)
        montgomery_gov_html = read_html(args.montgomery_gov_html) if args.montgomery_gov_html else ""
        montgomery_clerk_html = read_html(args.montgomery_clerk_html) if args.montgomery_clerk_html else ""
        montgomery_sheriff_html = read_html(args.montgomery_sheriff_html) if args.montgomery_sheriff_html else ""
        sheriff_url = sheriff_admin_url(montgomery_sheriff_html)
        montgomery_tax_html = read_html(args.montgomery_tax_html) if args.montgomery_tax_html else ""
        montgomery_treasurer_html = read_html(args.montgomery_treasurer_html) if args.montgomery_treasurer_html else ""
        montgomery_da_html = read_html(args.montgomery_da_html) if args.montgomery_da_html else ""
        montgomery_ca_html = read_html(args.montgomery_ca_html) if args.montgomery_ca_html else ""
        montgomery_dc_html = read_html(args.montgomery_dc_html) if args.montgomery_dc_html else ""
        conroe_council_html = read_html(args.conroe_council_html)
        conroe_gov_html = read_html(args.conroe_gov_html) if args.conroe_gov_html else ""
        conroe_mayor_html = read_html(args.conroe_mayor_html) if args.conroe_mayor_html else ""

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[montgomery_slug("county-judge")] = fetch_text(MONTGOMERY_JUDGE)
        except RuntimeError:
            member_pages[montgomery_slug("county-judge")] = ""
        try:
            member_pages[conroe_slug("mayor")] = fetch_text(CONROE_MAYOR)
        except RuntimeError:
            member_pages[conroe_slug("mayor")] = ""
    snapshot, profiles, claims = build(
        montgomery_court_html,
        conroe_council_html,
        conroe_gov_html,
        montgomery_gov_html,
        montgomery_clerk_html,
        montgomery_sheriff_html,
        sheriff_url,
        montgomery_tax_html,
        montgomery_treasurer_html,
        montgomery_da_html,
        montgomery_ca_html,
        montgomery_dc_html,
        conroe_mayor_html,
        member_pages,
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
