"""Hidalgo County / City of McAllen local officials from official records.

Published names and offices are taken only from official Hidalgo County and
City of McAllen pages:
  - https://www.hidalgocounty.us/79/Commissioners-Court
  - https://www.hidalgocounty.us/937/County-Officials
  - https://mcallen.net/departments/commission

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-hidalgo-<office-or-precinct> and /p/tx-mcallen-<office-or-district>.

  python3 ingest/local_hidalgo_mcallen.py --download
  python3 ingest/local_hidalgo_mcallen.py --hidalgo-court-html PATH --hidalgo-officials-html PATH --mcallen-commission-html PATH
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

register_local_hosts("hidalgocounty.us", "mcallen.net")

SITE = BUILD / "site"
HIDALGO_COURT = "https://www.hidalgocounty.us/79/Commissioners-Court"
HIDALGO_OFFICIALS = "https://www.hidalgocounty.us/937/County-Officials"
HIDALGO_JUDGE = "https://www.hidalgocounty.us/2121/County-Judge"
HIDALGO_LOOKUP = "https://www.hidalgocounty.us/487/Maps"
HIDALGO_ELECTIONS = "https://www.hidalgocounty.us/105/Elections-Department"
MCALLEN_COMMISSION = "https://mcallen.net/departments/commission"
MCALLEN_ELECTIONS = "https://mcallen.net/departments/secretary/city-elections"
MCALLEN_LOOKUP = "https://www.mcallen.net/images/default-source/city-commission/electiondistrictsall.png?sfvrsn=2"

HIDALGO_PRECINCTS = list(range(1, 5))
MCALLEN_DISTRICTS = list(range(1, 7))
HIDALGO_COUNTYWIDE = {
    "County Judge": ("county-judge", "Hidalgo County Judge"),
    "County Clerk": ("county-clerk", "Hidalgo County Clerk"),
    "County Treasurer": ("treasurer", "Hidalgo County Treasurer"),
    "County Sheriff": ("sheriff", "Hidalgo County Sheriff"),
    "County Tax Assessor/Collector": ("tax-assessor-collector", "Hidalgo County Tax Assessor-Collector"),
    "Criminal District Attorney": ("district-attorney", "Hidalgo County Criminal District Attorney"),
    "District Clerk": ("district-clerk", "Hidalgo County District Clerk"),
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
        parts = []
        for token in text.split():
            quote = ""
            core = token
            if len(token) >= 2 and token[0] in "\"'" and token[-1] in "\"'":
                quote = token[0]
                core = token[1:-1]
            if re.fullmatch(r"[A-Za-z]\.", core):
                capped = core.upper()
            else:
                capped = "-".join(piece[:1].upper() + piece[1:].lower() for piece in core.split("-") if piece)
            parts.append(f"{quote}{capped}{quote}" if quote else capped)
        text = " ".join(parts)
    return text.strip(" ,")


def hidalgo_slug(office_key):
    return f"tx-hidalgo-{office_key}"


def mcallen_slug(office_key):
    return f"tx-mcallen-{office_key}"


def _abs_hidalgo_url(path, fallback):
    if not path:
        return fallback
    if path.startswith("https://"):
        return path if official_local_host(path) else fallback
    if path.startswith("/"):
        url = "https://www.hidalgocounty.us" + path
        return url if official_local_host(url) else fallback
    return fallback


def parse_hidalgo_court(html):
    """Read the County Judge and precinct commissioners from the official Commissioners Court page."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    judge = re.search(
        r"JUDGE\s+([^<]+?)\s*</strong>",
        text,
        re.I,
    )
    if judge:
        name = official_name(judge.group(1))
        if name:
            seen.add("county-judge")
            officials.append({
                "slug": hidalgo_slug("county-judge"),
                "name": name,
                "office": "Hidalgo County Judge",
                "office_key": "county-judge",
                "jurisdiction": "hidalgo",
                "county_fips": "48215",
                "scope": "countywide",
                "source_url": HIDALGO_COURT,
                "roster_url": HIDALGO_COURT,
                "source_name": "Hidalgo County Commissioners Court",
            })
    for match in re.finditer(
        r"PRECINCT\s+([1-4])\s+COMMISSIONER[\s\S]{0,400}?<strong>\s*([^<]+?)\s*</strong>",
        text,
        re.I,
    ):
        number = int(match.group(1))
        name = official_name(match.group(2))
        if not name or number not in HIDALGO_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append({
            "slug": hidalgo_slug(f"commissioner-{number}"),
            "name": name,
            "office": f"Hidalgo County Commissioner, Precinct {number}",
            "office_key": f"commissioner-{number}",
            "jurisdiction": "hidalgo",
            "county_fips": "48215",
            "precinct": number,
            "scope": "precinct",
            "source_url": HIDALGO_COURT,
            "roster_url": HIDALGO_COURT,
            "source_name": "Hidalgo County Commissioners Court",
        })
    return officials


def parse_hidalgo_officials(html):
    """Read Commissioners Court and core countywide elected officials from the official directory."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r'<a[^>]+href="([^"]+)"[^>]*>\s*([^<]+?)\s*</a>',
        text,
        re.I,
    ):
        href = match.group(1)
        label = html_lib.unescape(strip_html(match.group(2)))
        commissioner = re.fullmatch(
            r"County Commissioner Precinct\s+([1-4])\s+(.+)",
            label,
            re.I,
        )
        if commissioner:
            number = int(commissioner.group(1))
            name = official_name(commissioner.group(2))
            if not name or number not in HIDALGO_PRECINCTS or number in seen:
                continue
            seen.add(number)
            officials.append({
                "slug": hidalgo_slug(f"commissioner-{number}"),
                "name": name,
                "office": f"Hidalgo County Commissioner, Precinct {number}",
                "office_key": f"commissioner-{number}",
                "jurisdiction": "hidalgo",
                "county_fips": "48215",
                "precinct": number,
                "scope": "precinct",
                "source_url": _abs_hidalgo_url(href, HIDALGO_OFFICIALS),
                "roster_url": HIDALGO_OFFICIALS,
                "source_name": "Hidalgo County Officials",
            })
            continue
        countywide = re.fullmatch(
            r"(County Judge|County Clerk|County Treasurer|County Sheriff|County Tax Assessor/Collector|Criminal District Attorney|District Clerk)\s+(.+)",
            label,
            re.I,
        )
        if not countywide:
            continue
        mapped = HIDALGO_COUNTYWIDE.get(countywide.group(1))
        name = official_name(countywide.group(2))
        if not mapped or not name:
            continue
        key, office = mapped
        if key in seen:
            continue
        seen.add(key)
        officials.append({
            "slug": hidalgo_slug(key),
            "name": name,
            "office": office,
            "office_key": key,
            "jurisdiction": "hidalgo",
            "county_fips": "48215",
            "scope": "countywide",
            "source_url": _abs_hidalgo_url(href, HIDALGO_OFFICIALS),
            "roster_url": HIDALGO_OFFICIALS,
            "source_name": "Hidalgo County Officials",
        })
    return officials


def parse_mcallen_commission(html):
    """Read the mayor and district commissioners from the official City Commission page."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    mayor = re.search(
        r"<h2[^>]*>\s*(?:<strong>)?\s*<center>\s*([^<]+?)\s*</center>\s*(?:</strong>)?\s*</h2>\s*"
        r"<h2[^>]*>\s*<center>\s*Mayor\s*</center>\s*</h2>",
        text,
        re.I,
    )
    if mayor:
        name = official_name(mayor.group(1))
        if name:
            seen.add("mayor")
            officials.append({
                "slug": mcallen_slug("mayor"),
                "name": name,
                "office": "Mayor of McAllen",
                "office_key": "mayor",
                "jurisdiction": "mcallen",
                "place_fips": "4845384",
                "scope": "citywide",
                "source_url": MCALLEN_COMMISSION,
                "roster_url": MCALLEN_COMMISSION,
                "source_name": "City of McAllen City Commission",
            })
    for match in re.finditer(
        r"<h5[^>]*>\s*<center>\s*<strong>\s*([^<]+?)\s*</strong>\s*</center>\s*</h5>\s*"
        r"<h5[^>]*>[\s\S]*?District\s+([1-6])",
        text,
        re.I,
    ):
        name = official_name(match.group(1))
        number = int(match.group(2))
        if not name or number not in MCALLEN_DISTRICTS or number in seen:
            continue
        seen.add(number)
        office = f"McAllen City Commissioner, District {number}"
        if re.search(r"Mayor-Pro-Tem", match.group(0), re.I):
            office = f"McAllen City Commissioner, Mayor Pro Tem, District {number}"
        officials.append({
            "slug": mcallen_slug(f"district-{number}"),
            "name": name,
            "office": office,
            "office_key": f"district-{number}",
            "jurisdiction": "mcallen",
            "place_fips": "4845384",
            "district": number,
            "scope": "district",
            "source_url": MCALLEN_COMMISSION,
            "roster_url": MCALLEN_COMMISSION,
            "source_name": "City of McAllen City Commission",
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
        [mcallen_slug("mayor")]
        + [mcallen_slug(f"district-{n}") for n in MCALLEN_DISTRICTS]
        + [hidalgo_slug("county-judge")]
        + [hidalgo_slug(f"commissioner-{n}") for n in HIDALGO_PRECINCTS]
        + [hidalgo_slug(key) for key, _office in HIDALGO_COUNTYWIDE.values() if key != "county-judge"]
    )


def build(
    hidalgo_court_html,
    hidalgo_officials_html,
    mcallen_commission_html,
    member_pages=None,
    retrieved_at=None,
):
    retrieved_at = retrieved_at or now_iso()
    court = parse_hidalgo_court(hidalgo_court_html)
    directory = parse_hidalgo_officials(hidalgo_officials_html)
    by_slug = {}
    for row in court + directory:
        by_slug[row["slug"]] = row
    rows = list(by_slug.values()) + parse_mcallen_commission(mcallen_commission_html)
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
        jurisdictions_map(["48215", "4845384"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "hidalgo_court_url": HIDALGO_COURT,
            "hidalgo_officials_url": HIDALGO_OFFICIALS,
            "hidalgo_elections_url": HIDALGO_ELECTIONS,
            "hidalgo_lookup_url": HIDALGO_LOOKUP,
            "mcallen_commission_url": MCALLEN_COMMISSION,
            "mcallen_elections_url": MCALLEN_ELECTIONS,
            "mcallen_lookup_url": MCALLEN_LOOKUP,
            "note": "Published facts are confirmed against official Hidalgo County and City of McAllen pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or commission districts.",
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
        "hidalgo-court.html": HIDALGO_COURT,
        "hidalgo-officials.html": HIDALGO_OFFICIALS,
        "mcallen-commission.html": MCALLEN_COMMISSION,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Hidalgo County and McAllen local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--hidalgo-court-html")
    parser.add_argument("--hidalgo-officials-html")
    parser.add_argument("--mcallen-commission-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        hidalgo_court_html = html["hidalgo-court.html"]
        hidalgo_officials_html = html["hidalgo-officials.html"]
        mcallen_commission_html = html["mcallen-commission.html"]
    else:
        if not args.hidalgo_court_html or not args.hidalgo_officials_html or not args.mcallen_commission_html:
            parser.error("provide --download or official HTML paths")
        hidalgo_court_html = read_html(args.hidalgo_court_html)
        hidalgo_officials_html = read_html(args.hidalgo_officials_html)
        mcallen_commission_html = read_html(args.mcallen_commission_html)

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[hidalgo_slug("county-judge")] = fetch_text(HIDALGO_JUDGE)
        except RuntimeError:
            member_pages[hidalgo_slug("county-judge")] = ""
    snapshot, profiles, claims = build(
        hidalgo_court_html,
        hidalgo_officials_html,
        mcallen_commission_html,
        member_pages,
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
