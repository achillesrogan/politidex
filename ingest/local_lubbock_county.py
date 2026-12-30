"""Lubbock County local officials from official records.

Published names and offices are taken only from official Lubbock County pages:
  - https://www.lubbockcounty.gov/government/commissioners_court/index.php
  - https://www.lubbockcounty.gov/government/county_clerk/index.php
  - https://www.lubbockcounty.gov/government/district_clerk/index.php
  - https://www.lubbockcounty.gov/government/district_attorney/index.php
  - https://www.lubbockcounty.gov/government/sheriff/index.php
  - https://www.lubbockcounty.gov/government/tax_assessor_collector/index.php
  - https://www.lubbockcounty.gov/government/treasurer.php

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-lubbock-county-<office-or-precinct>.

  python3 ingest/local_lubbock_county.py --download
  python3 ingest/local_lubbock_county.py --lubbock-court-html PATH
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
    jurisdictions_map,
    normalize_official,
    snapshot_document,
    strip_html,
    write_local_outputs,
)

register_local_hosts("lubbockcounty.gov")

SITE = BUILD / "site"
LUBBOCK_COURT = "https://www.lubbockcounty.gov/government/commissioners_court/index.php"
LUBBOCK_JUDGE = "https://www.lubbockcounty.gov/government/commissioners_court/county_judge/index.php"
LUBBOCK_CLERK = "https://www.lubbockcounty.gov/government/county_clerk/index.php"
LUBBOCK_DC = "https://www.lubbockcounty.gov/government/district_clerk/index.php"
LUBBOCK_DA = "https://www.lubbockcounty.gov/government/district_attorney/index.php"
LUBBOCK_SHERIFF = "https://www.lubbockcounty.gov/government/sheriff/index.php"
LUBBOCK_TAX = "https://www.lubbockcounty.gov/government/tax_assessor_collector/index.php"
LUBBOCK_TREASURER = "https://www.lubbockcounty.gov/government/treasurer.php"
LUBBOCK_LOOKUP = "https://www.lubbockcounty.gov/government/commissioners_court/index.php"
LUBBOCK_ELECTIONS = "https://www.lubbockcounty.gov/i_want_to/register_to_vote.php"

LUBBOCK_PRECINCTS = list(range(1, 5))
LUBBOCK_COUNTYWIDE = {
    "county-clerk": "Lubbock County Clerk",
    "district-clerk": "Lubbock County District Clerk",
    "district-attorney": "Lubbock County Criminal District Attorney",
    "sheriff": "Lubbock County Sheriff",
    "tax-assessor-collector": "Lubbock County Tax Assessor-Collector",
    "treasurer": "Lubbock County Treasurer",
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
            if re.fullmatch(r"[A-Za-z]\.", token):
                parts.append(token.upper())
            else:
                parts.append("-".join(piece[:1].upper() + piece[1:].lower() for piece in token.split("-") if piece))
        text = " ".join(parts)
    return text.strip(" ,")


def lubbock_slug(office_key):
    return f"tx-lubbock-county-{office_key}"


def _lubbock_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": lubbock_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "lubbock-county",
        "county_fips": "48303",
        "source_url": source_url,
        "roster_url": LUBBOCK_COURT,
        "source_name": "Lubbock County Commissioners Court",
    }
    if extra:
        row.update(extra)
    return row


def parse_lubbock_court(html):
    text = page_text(html)
    officials = []
    seen = set()
    judge = re.search(
        r"County Judge\s+Honorable\s+([A-Z][A-Za-z.'\-]+\s+[A-Z][A-Za-z.'\-]+)",
        text,
    )
    if judge:
        name = official_name(judge.group(1))
        if name and "county-judge" not in seen:
            seen.add("county-judge")
            officials.append(_lubbock_row(name, "county-judge", "Lubbock County Judge", LUBBOCK_COURT, {"scope": "countywide"}))
    for match in re.finditer(
        r"County Commissioner Precinct #([1-4])\s+([A-Z][A-Za-z.'\-]+\s+[A-Z][A-Za-z.'\-]+)",
        text,
    ):
        number = int(match.group(1))
        name = official_name(match.group(2))
        if not name or number not in LUBBOCK_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append(_lubbock_row(
            name,
            f"commissioner-{number}",
            f"Lubbock County Commissioner, Precinct {number}",
            LUBBOCK_COURT,
            {"precinct": number, "scope": "precinct"},
        ))
    return officials


def parse_lubbock_office(html, office_key, pattern, source_url, source_name):
    text = page_text(html)
    match = re.search(pattern, text)
    if not match:
        return None
    name = official_name(match.group(1))
    if not name or len(name.split()) < 2:
        return None
    return _lubbock_row(
        name,
        office_key,
        LUBBOCK_COUNTYWIDE[office_key],
        source_url,
        {"scope": "countywide", "roster_url": source_url, "source_name": source_name},
    )


def parse_lubbock_clerk(html):
    return parse_lubbock_office(
        html,
        "county-clerk",
        r"Lubbock County Clerk\s+([A-Z][A-Za-z.'\-]+\s+[A-Z][A-Za-z.'\-]+)",
        LUBBOCK_CLERK,
        "Lubbock County Clerk",
    )


def parse_lubbock_district_clerk(html):
    return parse_lubbock_office(
        html,
        "district-clerk",
        r"District Clerk\s+([A-Z][A-Za-z.'\-]+\s+[A-Z]\.\s+[A-Z][A-Za-z.'\-]+)",
        LUBBOCK_DC,
        "Lubbock County District Clerk",
    )


def parse_lubbock_da(html):
    return parse_lubbock_office(
        html,
        "district-attorney",
        r"District Attorney\s+([A-Z]\.\s+[A-Z][A-Za-z.'\-]+\s+[A-Z][A-Za-z.'\-]+)",
        LUBBOCK_DA,
        "Lubbock County Criminal District Attorney",
    )


def parse_lubbock_sheriff(html):
    return parse_lubbock_office(
        html,
        "sheriff",
        r"([A-Z][A-Za-z.'\-]+\s+[A-Z]\.\s+[A-Z][A-Za-z.'\-]+),\s*Sheriff,\s*Lubbock County",
        LUBBOCK_SHERIFF,
        "Lubbock County Sheriff",
    )


def parse_lubbock_tax(html):
    text = page_text(html)
    match = re.search(r"Property Tax Collections\s+([A-Z][A-Za-z.'\-]+\s+[A-Z][A-Za-z.'\-]+)", text)
    if not match:
        match = re.search(r"Tax Assessor-Collector[\s\S]{0,200}?([A-Z][a-z]+\s+[A-Z][a-z]+)\s+Slaton Office", text)
    if not match:
        return None
    name = official_name(match.group(1))
    if not name or len(name.split()) < 2:
        return None
    return _lubbock_row(
        name,
        "tax-assessor-collector",
        LUBBOCK_COUNTYWIDE["tax-assessor-collector"],
        LUBBOCK_TAX,
        {"scope": "countywide", "roster_url": LUBBOCK_TAX, "source_name": "Lubbock County Tax Assessor-Collector"},
    )


def parse_lubbock_treasurer(html):
    return parse_lubbock_office(
        html,
        "treasurer",
        r"Treasurer\s+([A-Z][A-Za-z.'\-]+\s+[A-Z][A-Za-z.'\-]+)\s+Treasurer",
        LUBBOCK_TREASURER,
        "Lubbock County Treasurer",
    )


def build_official(row, member_html, retrieved_at):
    extra = {"fips": row["county_fips"]} if row.get("county_fips") else {}
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def expected_slugs():
    return (
        [lubbock_slug("county-judge")]
        + [lubbock_slug(f"commissioner-{n}") for n in LUBBOCK_PRECINCTS]
        + [lubbock_slug(key) for key in LUBBOCK_COUNTYWIDE]
    )


def build(
    lubbock_court_html,
    lubbock_clerk_html="",
    lubbock_dc_html="",
    lubbock_da_html="",
    lubbock_sheriff_html="",
    lubbock_tax_html="",
    lubbock_treasurer_html="",
    member_pages=None,
    retrieved_at=None,
):
    retrieved_at = retrieved_at or now_iso()
    by_slug = {row["slug"]: row for row in parse_lubbock_court(lubbock_court_html)}
    for parser, html in (
        (parse_lubbock_clerk, lubbock_clerk_html),
        (parse_lubbock_district_clerk, lubbock_dc_html),
        (parse_lubbock_da, lubbock_da_html),
        (parse_lubbock_sheriff, lubbock_sheriff_html),
        (parse_lubbock_tax, lubbock_tax_html),
        (parse_lubbock_treasurer, lubbock_treasurer_html),
    ):
        row = parser(html)
        if row:
            by_slug[row["slug"]] = row
    officials = []
    profiles = []
    claims = {}
    skipped = []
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
        jurisdictions_map(["48303"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "lubbock_court_url": LUBBOCK_COURT,
            "lubbock_elections_url": LUBBOCK_ELECTIONS,
            "lubbock_lookup_url": LUBBOCK_LOOKUP,
            "note": "Published facts are confirmed against official Lubbock County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
        "lubbock-court.html": LUBBOCK_COURT,
        "lubbock-clerk.html": LUBBOCK_CLERK,
        "lubbock-dc.html": LUBBOCK_DC,
        "lubbock-da.html": LUBBOCK_DA,
        "lubbock-sheriff.html": LUBBOCK_SHERIFF,
        "lubbock-tax.html": LUBBOCK_TAX,
        "lubbock-treasurer.html": LUBBOCK_TREASURER,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Lubbock County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--lubbock-court-html")
    parser.add_argument("--lubbock-clerk-html")
    parser.add_argument("--lubbock-dc-html")
    parser.add_argument("--lubbock-da-html")
    parser.add_argument("--lubbock-sheriff-html")
    parser.add_argument("--lubbock-tax-html")
    parser.add_argument("--lubbock-treasurer-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        court_html = html["lubbock-court.html"]
        clerk_html = html["lubbock-clerk.html"]
        dc_html = html["lubbock-dc.html"]
        da_html = html["lubbock-da.html"]
        sheriff_html = html["lubbock-sheriff.html"]
        tax_html = html["lubbock-tax.html"]
        treasurer_html = html["lubbock-treasurer.html"]
    else:
        if not args.lubbock_court_html:
            parser.error("provide --download or official HTML paths")
        court_html = read_html(args.lubbock_court_html)
        clerk_html = read_html(args.lubbock_clerk_html) if args.lubbock_clerk_html else ""
        dc_html = read_html(args.lubbock_dc_html) if args.lubbock_dc_html else ""
        da_html = read_html(args.lubbock_da_html) if args.lubbock_da_html else ""
        sheriff_html = read_html(args.lubbock_sheriff_html) if args.lubbock_sheriff_html else ""
        tax_html = read_html(args.lubbock_tax_html) if args.lubbock_tax_html else ""
        treasurer_html = read_html(args.lubbock_treasurer_html) if args.lubbock_treasurer_html else ""

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[lubbock_slug("county-judge")] = fetch_text(LUBBOCK_JUDGE)
        except RuntimeError:
            member_pages[lubbock_slug("county-judge")] = ""
    snapshot, profiles, claims = build(
        court_html, clerk_html, dc_html, da_html, sheriff_html, tax_html, treasurer_html, member_pages
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
