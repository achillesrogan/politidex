"""Bell County local officials from official records.

Published names and offices are taken only from official Bell County pages:
  - https://www.bellcountytx.com/about_us/elected_officials/index.php
  - https://www.bellcountytx.com/county_government/commissioners_court/index.php

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-bell-<office-or-precinct>.

  python3 ingest/local_bell.py --download
  python3 ingest/local_bell.py --bell-elected-html PATH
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

register_local_hosts("bellcountytx.com")

SITE = BUILD / "site"
BELL_ELECTED = "https://www.bellcountytx.com/about_us/elected_officials/index.php"
BELL_COURT = "https://www.bellcountytx.com/county_government/commissioners_court/index.php"
BELL_JUDGE = "https://www.bellcountytx.com/county_government/commissioners_court/county_judge.php"
BELL_LOOKUP = "https://www.bellcountytx.com/county_government/commissioners_court/index.php"
BELL_ELECTIONS = "https://www.bellcountytx.com/departments/elections/index.php"

BELL_PRECINCTS = list(range(1, 5))
BELL_COUNTYWIDE = {
    "County Judge": ("county-judge", "Bell County Judge"),
    "County Clerk": ("county-clerk", "Bell County Clerk"),
    "County Attorney": ("county-attorney", "Bell County Attorney"),
    "District Attorney": ("district-attorney", "Bell County District Attorney"),
    "District Clerk": ("district-clerk", "Bell County District Clerk"),
    "Sheriff": ("sheriff", "Bell County Sheriff"),
    "Tax Assessor Collector": ("tax-assessor-collector", "Bell County Tax Assessor-Collector"),
    "Tax Assessor-Collector": ("tax-assessor-collector", "Bell County Tax Assessor-Collector"),
    "Treasurer": ("treasurer", "Bell County Treasurer"),
}


def official_name(value):
    text = html_lib.unescape(strip_html(value)).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip(" ,")
    text = re.sub(r"\([^)]*@[^)]*\)", "", text).strip()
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


def bell_slug(office_key):
    return f"tx-bell-{office_key}"


def _bell_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": bell_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "bell",
        "county_fips": "48027",
        "source_url": source_url,
        "roster_url": BELL_ELECTED,
        "source_name": "Bell County Elected Officials",
    }
    if extra:
        row.update(extra)
    return row


def parse_bell_elected(html):
    """Read Commissioners Court and core countywide elected officials from the official table."""
    officials = []
    seen = set()
    for block in re.findall(r"<tr\b[^>]*>([\s\S]*?)</tr>", re.sub(r"<!--[\s\S]*?-->", " ", str(html or "")), re.I):
        cells = re.findall(r"<td\b[^>]*>([\s\S]*?)</td>", block, re.I)
        if len(cells) < 2:
            continue
        title = html_lib.unescape(strip_html(cells[0])).replace("\xa0", " ")
        title = re.sub(r"\s+", " ", title).strip()
        name = official_name(cells[1])
        if not name or len(name.split()) < 2:
            continue
        commissioner = re.fullmatch(r"Commissioner,\s*Pct\.\s*([1-4])", title, re.I)
        if commissioner:
            number = int(commissioner.group(1))
            if number not in BELL_PRECINCTS or number in seen:
                continue
            seen.add(number)
            officials.append(_bell_row(
                name,
                f"commissioner-{number}",
                f"Bell County Commissioner, Precinct {number}",
                BELL_ELECTED,
                {"precinct": number, "scope": "precinct"},
            ))
            continue
        mapped = BELL_COUNTYWIDE.get(title)
        if not mapped:
            continue
        key, office = mapped
        if key in seen:
            continue
        seen.add(key)
        officials.append(_bell_row(name, key, office, BELL_ELECTED, {"scope": "countywide"}))
    return officials


def parse_bell_court(html):
    """Read current Commissioners Court members and ignore commissioner-elect listings."""
    text = html_lib.unescape(strip_html(re.sub(r"<script[\s\S]*?</script>", " ", re.sub(r"<!--[\s\S]*?-->", " ", str(html or "")), flags=re.I)))
    text = re.sub(r"\s+", " ", text)
    officials = []
    seen = set()
    judge = re.search(
        r"([A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)+),\s*County Judge",
        text,
    )
    if judge:
        name = official_name(judge.group(1))
        if name:
            seen.add("county-judge")
            officials.append(_bell_row(
                name,
                "county-judge",
                "Bell County Judge",
                BELL_COURT,
                {"scope": "countywide", "roster_url": BELL_COURT, "source_name": "Bell County Commissioners Court"},
            ))
    for match in re.finditer(
        r"([A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)+),\s*County Commissioner,\s*Precinct\s*([1-4])(?!\s*-Elect)",
        text,
    ):
        name = official_name(match.group(1))
        number = int(match.group(2))
        window = text[match.end():match.end() + 40]
        if "Elect" in window or not name or number not in BELL_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append(_bell_row(
            name,
            f"commissioner-{number}",
            f"Bell County Commissioner, Precinct {number}",
            BELL_COURT,
            {
                "precinct": number,
                "scope": "precinct",
                "roster_url": BELL_COURT,
                "source_name": "Bell County Commissioners Court",
            },
        ))
    return officials


def build_official(row, member_html, retrieved_at):
    extra = {"fips": row["county_fips"]} if row.get("county_fips") else {}
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def expected_slugs():
    countywide = []
    seen = set()
    for key, _office in BELL_COUNTYWIDE.values():
        if key == "county-judge" or key in seen:
            continue
        seen.add(key)
        countywide.append(bell_slug(key))
    return (
        [bell_slug("county-judge")]
        + [bell_slug(f"commissioner-{n}") for n in BELL_PRECINCTS]
        + countywide
    )


def build(bell_elected_html, bell_court_html="", member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    by_slug = {}
    for row in parse_bell_court(bell_court_html) + parse_bell_elected(bell_elected_html):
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
        jurisdictions_map(["48027"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "bell_elected_url": BELL_ELECTED,
            "bell_court_url": BELL_COURT,
            "bell_elections_url": BELL_ELECTIONS,
            "bell_lookup_url": BELL_LOOKUP,
            "note": "Published facts are confirmed against official Bell County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
        "bell-elected.html": BELL_ELECTED,
        "bell-court.html": BELL_COURT,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Bell County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--bell-elected-html")
    parser.add_argument("--bell-court-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        elected_html = html["bell-elected.html"]
        court_html = html["bell-court.html"]
    else:
        if not args.bell_elected_html:
            parser.error("provide --download or official HTML paths")
        elected_html = read_html(args.bell_elected_html)
        court_html = read_html(args.bell_court_html) if args.bell_court_html else ""

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[bell_slug("county-judge")] = fetch_text(BELL_JUDGE)
        except RuntimeError:
            member_pages[bell_slug("county-judge")] = ""
    snapshot, profiles, claims = build(elected_html, court_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
