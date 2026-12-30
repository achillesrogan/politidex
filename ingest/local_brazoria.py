"""Brazoria County local officials from official records.

Published names and offices are taken only from official Brazoria County pages:
  - https://www.brazoriacountytx.gov/
  - https://www.brazoriacountytx.gov/government/commissioners_court/index.php
  - https://www.brazoriacountytx.gov/departments/sheriffs_office/index.php
  - https://www.brazoriacountytx.gov/departments/district_clerk/index.php
  - https://www.brazoriacountytx.gov/departments/tax_office/index.php
  - https://www.brazoriacountytx.gov/departments/treasurer/index.php

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-brazoria-<office-or-precinct>.

  python3 ingest/local_brazoria.py --download
  python3 ingest/local_brazoria.py --brazoria-home-html PATH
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

register_local_hosts("brazoriacountytx.gov")

SITE = BUILD / "site"
BRAZORIA_HOME = "https://www.brazoriacountytx.gov/"
BRAZORIA_COURT = "https://www.brazoriacountytx.gov/government/commissioners_court/index.php"
BRAZORIA_JUDGE = "https://www.brazoriacountytx.gov/government/commissioners_court/county_judge/index.php"
BRAZORIA_SHERIFF = "https://www.brazoriacountytx.gov/departments/sheriffs_office/index.php"
BRAZORIA_DC = "https://www.brazoriacountytx.gov/departments/district_clerk/index.php"
BRAZORIA_TAX = "https://www.brazoriacountytx.gov/departments/tax_office/index.php"
BRAZORIA_TREASURER = "https://www.brazoriacountytx.gov/departments/treasurer/index.php"
BRAZORIA_LOOKUP = "https://www.brazoriacountytx.gov/government/commissioners_court/index.php"
BRAZORIA_ELECTIONS = "https://www.brazoriacountytx.gov/"

BRAZORIA_PRECINCTS = list(range(1, 5))
BRAZORIA_COUNTYWIDE = {
    "sheriff": "Brazoria County Sheriff",
    "district-clerk": "Brazoria County District Clerk",
    "tax-assessor-collector": "Brazoria County Tax Assessor-Collector",
    "treasurer": "Brazoria County Treasurer",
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
    text = re.sub(r",?\s*(?:CIO|CIA|PCC|PCAC|CTOP)\b.*$", "", text, flags=re.I)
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


def brazoria_slug(office_key):
    return f"tx-brazoria-{office_key}"


def _brazoria_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": brazoria_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "brazoria",
        "county_fips": "48039",
        "source_url": source_url,
        "roster_url": BRAZORIA_HOME,
        "source_name": "Brazoria County",
    }
    if extra:
        row.update(extra)
    return row


def parse_brazoria_court(html, roster_url=None):
    """Read the County Judge and precinct commissioners from official county pages."""
    text = page_text(html)
    officials = []
    seen = set()
    roster = roster_url or BRAZORIA_HOME
    judge = re.search(
        r"((?:[A-Z]\.)+\s+)?(?:\"[^\"]+\"\s+)?[A-Z][A-Za-z.'\-]+,\s*(?:Jr\.|Sr\.)\s+County Judge",
        text,
    )
    if not judge:
        judge = re.search(
            r"((?:[A-Z]\.)+\s+)?(?:\"[^\"]+\"\s+)?[A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)+\s+County Judge",
            text,
        )
    if judge:
        name = official_name(judge.group(0).replace("County Judge", ""))
        if name and len(name.split()) >= 2 and "county-judge" not in seen and "Menu" not in name and "Government" not in name:
            seen.add("county-judge")
            officials.append(_brazoria_row(
                name,
                "county-judge",
                "Brazoria County Judge",
                roster,
                {"scope": "countywide", "roster_url": roster, "source_name": "Brazoria County Commissioners Court"},
            ))
    court_text = text
    markers = list(re.finditer(r"County Judge", text))
    if markers:
        court_text = text[markers[-1].end():]
    for match in re.finditer(
        r"([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\"\-]+(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\"\-]+)+)\s+Commissioner,\s*Precinct\s+([1-4])",
        court_text,
    ):
        name = official_name(match.group(1))
        number = int(match.group(2))
        if not name or "Judge" in name or "Menu" in name or number not in BRAZORIA_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append(_brazoria_row(
            name,
            f"commissioner-{number}",
            f"Brazoria County Commissioner, Precinct {number}",
            roster,
            {
                "precinct": number,
                "scope": "precinct",
                "roster_url": roster,
                "source_name": "Brazoria County Commissioners Court",
            },
        ))
    return officials


def parse_brazoria_office(html, office_key, pattern, source_url, source_name):
    text = page_text(html)
    match = re.search(pattern, text, re.I)
    if not match:
        return None
    name = official_name(match.group(1))
    if not name or len(name.split()) < 2:
        return None
    return _brazoria_row(
        name,
        office_key,
        BRAZORIA_COUNTYWIDE[office_key],
        source_url,
        {"scope": "countywide", "roster_url": source_url, "source_name": source_name},
    )


def parse_brazoria_sheriff(html):
    return parse_brazoria_office(
        html,
        "sheriff",
        r"Sheriff\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)(?=\s+Chief|\s+Meet|\s+Sub Menu|$)",
        BRAZORIA_SHERIFF,
        "Brazoria County Sheriff's Office",
    )


def parse_brazoria_district_clerk(html):
    return parse_brazoria_office(
        html,
        "district-clerk",
        r"Brazoria County District Clerk\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)",
        BRAZORIA_DC,
        "Brazoria County District Clerk",
    )


def parse_brazoria_tax(html):
    return parse_brazoria_office(
        html,
        "tax-assessor-collector",
        r"Tax Assessor(?:-|\s+)Collector\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ]\.)?(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+)",
        BRAZORIA_TAX,
        "Brazoria County Tax Assessor-Collector",
    )


def parse_brazoria_treasurer(html):
    return parse_brazoria_office(
        html,
        "treasurer",
        r"County Treasurer\s+(?:Hon\.\s+)?([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+)",
        BRAZORIA_TREASURER,
        "Brazoria County Treasurer",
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
        [brazoria_slug("county-judge")]
        + [brazoria_slug(f"commissioner-{n}") for n in BRAZORIA_PRECINCTS]
        + [brazoria_slug(key) for key in BRAZORIA_COUNTYWIDE]
    )


def build(
    brazoria_home_html,
    brazoria_court_html="",
    brazoria_sheriff_html="",
    brazoria_dc_html="",
    brazoria_tax_html="",
    brazoria_treasurer_html="",
    member_pages=None,
    retrieved_at=None,
):
    retrieved_at = retrieved_at or now_iso()
    by_slug = {}
    for row in parse_brazoria_court(brazoria_court_html, BRAZORIA_COURT) + parse_brazoria_court(brazoria_home_html, BRAZORIA_HOME):
        by_slug[row["slug"]] = row
    for parser, html in (
        (parse_brazoria_sheriff, brazoria_sheriff_html),
        (parse_brazoria_district_clerk, brazoria_dc_html),
        (parse_brazoria_tax, brazoria_tax_html),
        (parse_brazoria_treasurer, brazoria_treasurer_html),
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
        jurisdictions_map(["48039"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "brazoria_home_url": BRAZORIA_HOME,
            "brazoria_court_url": BRAZORIA_COURT,
            "brazoria_elections_url": BRAZORIA_ELECTIONS,
            "brazoria_lookup_url": BRAZORIA_LOOKUP,
            "note": "Published facts are confirmed against official Brazoria County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
        "brazoria-home.html": BRAZORIA_HOME,
        "brazoria-court.html": BRAZORIA_COURT,
        "brazoria-sheriff.html": BRAZORIA_SHERIFF,
        "brazoria-dc.html": BRAZORIA_DC,
        "brazoria-tax.html": BRAZORIA_TAX,
        "brazoria-treasurer.html": BRAZORIA_TREASURER,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Brazoria County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--brazoria-home-html")
    parser.add_argument("--brazoria-court-html")
    parser.add_argument("--brazoria-sheriff-html")
    parser.add_argument("--brazoria-dc-html")
    parser.add_argument("--brazoria-tax-html")
    parser.add_argument("--brazoria-treasurer-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        home_html = html["brazoria-home.html"]
        court_html = html["brazoria-court.html"]
        sheriff_html = html["brazoria-sheriff.html"]
        dc_html = html["brazoria-dc.html"]
        tax_html = html["brazoria-tax.html"]
        treasurer_html = html["brazoria-treasurer.html"]
    else:
        if not args.brazoria_home_html:
            parser.error("provide --download or official HTML paths")
        home_html = read_html(args.brazoria_home_html)
        court_html = read_html(args.brazoria_court_html) if args.brazoria_court_html else ""
        sheriff_html = read_html(args.brazoria_sheriff_html) if args.brazoria_sheriff_html else ""
        dc_html = read_html(args.brazoria_dc_html) if args.brazoria_dc_html else ""
        tax_html = read_html(args.brazoria_tax_html) if args.brazoria_tax_html else ""
        treasurer_html = read_html(args.brazoria_treasurer_html) if args.brazoria_treasurer_html else ""

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[brazoria_slug("county-judge")] = fetch_text(BRAZORIA_JUDGE)
        except RuntimeError:
            member_pages[brazoria_slug("county-judge")] = ""
    snapshot, profiles, claims = build(
        home_html,
        court_html,
        sheriff_html,
        dc_html,
        tax_html,
        treasurer_html,
        member_pages,
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
