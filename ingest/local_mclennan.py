"""McLennan County local officials from official records.

Published names and offices are taken only from official McLennan County pages:
  - https://www.mclennan.gov/534/County-Judge
  - https://www.mclennan.gov/183/Precinct-1
  - https://www.mclennan.gov/196/Precinct-2
  - https://www.mclennan.gov/240/Precinct-3
  - https://www.mclennan.gov/259/Precinct-4
  - https://www.mclennan.gov/166/County-Clerk
  - https://www.mclennan.gov/185/Sheriffs-Office
  - https://www.mclennan.gov/241/Treasurer
  - https://www.mclennan.gov/357/District-Clerks-Office

The McLennan County CivicPlus host is used only as a fetch fallback when the
canonical mclennan.gov pages are blocked. Published source URLs stay on the
canonical official host.

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-mclennan-<office-or-precinct>.

  python3 ingest/local_mclennan.py --download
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
    jurisdictions_map,
    normalize_official,
    snapshot_document,
    write_local_outputs,
)
from local_wave4b_parse import PERSON_NAME, first_person_heading, official_name, page_text, usable_name

register_local_hosts("mclennan.gov", "co.mclennan.tx.us", "tx-mclennancounty.civicplus.com")

SITE = BUILD / "site"
MCLENNAN_JUDGE = "https://www.mclennan.gov/534/County-Judge"
MCLENNAN_PRECINCT_URLS = {
    1: "https://www.mclennan.gov/183/Precinct-1",
    2: "https://www.mclennan.gov/196/Precinct-2",
    3: "https://www.mclennan.gov/240/Precinct-3",
    4: "https://www.mclennan.gov/259/Precinct-4",
}
MCLENNAN_CLERK = "https://www.mclennan.gov/166/County-Clerk"
MCLENNAN_SHERIFF = "https://www.mclennan.gov/185/Sheriffs-Office"
MCLENNAN_TREASURER = "https://www.mclennan.gov/241/Treasurer"
MCLENNAN_DC = "https://www.mclennan.gov/357/District-Clerks-Office"
MCLENNAN_LOOKUP = "https://www.mclennan.gov/182/Commissioners-Court"
MCLENNAN_ELECTIONS = "https://www.mclennan.gov/337/Elections"
MCLENNAN_CIVICPLUS = "https://tx-mclennancounty.civicplus.com"
MCLENNAN_PRECINCTS = list(range(1, 5))
MCLENNAN_COUNTYWIDE = {
    "county-judge": ("McLennan County Judge", MCLENNAN_JUDGE, "McLennan County Judge"),
    "county-clerk": ("McLennan County Clerk", MCLENNAN_CLERK, "McLennan County Clerk"),
    "sheriff": ("McLennan County Sheriff", MCLENNAN_SHERIFF, "McLennan County Sheriff"),
    "treasurer": ("McLennan County Treasurer", MCLENNAN_TREASURER, "McLennan County Treasurer"),
    "district-clerk": ("McLennan County District Clerk", MCLENNAN_DC, "McLennan County District Clerk"),
}


def mclennan_slug(office_key):
    return f"tx-mclennan-{office_key}"


def _row(name, office_key, office, source_url, source_name, extra=None):
    row = {
        "slug": mclennan_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "mclennan",
        "county_fips": "48309",
        "source_url": source_url,
        "roster_url": source_url,
        "source_name": source_name,
    }
    if extra:
        row.update(extra)
    return row


def parse_mclennan_judge(html):
    text = page_text(html)
    for match in re.finditer(
        r"(?:About\s+)?County Judge\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z]\.)?\s+[A-Z][A-Za-z.'\-]+)",
        text,
    ):
        name = official_name(match.group(1))
        if usable_name(name):
            return name
    name = first_person_heading(html)
    return name if usable_name(name) else ""


def parse_mclennan_commissioner(html, number):
    text = page_text(html)
    match = re.search(
        rf"({PERSON_NAME}),\s*County Commissioner Precinct {number}",
        text,
    )
    if match:
        parts = official_name(match.group(1)).split()
        for index in range(len(parts) - 1, -1, -1):
            name = " ".join(parts[index:])
            if usable_name(name) and re.fullmatch(PERSON_NAME, name):
                return name
    name = first_person_heading(html)
    return name if usable_name(name) else ""


def parse_mclennan_pages(pages):
    officials = []
    judge = parse_mclennan_judge(pages.get("county-judge") or "")
    if judge:
        office, url, source_name = MCLENNAN_COUNTYWIDE["county-judge"]
        officials.append(_row(judge, "county-judge", office, url, source_name, {"scope": "countywide"}))
    for key in ("county-clerk", "sheriff", "treasurer", "district-clerk"):
        name = first_person_heading(pages.get(key) or "")
        if usable_name(name):
            office, url, source_name = MCLENNAN_COUNTYWIDE[key]
            officials.append(_row(name, key, office, url, source_name, {"scope": "countywide"}))
    for number in MCLENNAN_PRECINCTS:
        name = parse_mclennan_commissioner(pages.get(f"commissioner-{number}") or "", number)
        if name:
            officials.append(_row(
                name,
                f"commissioner-{number}",
                f"McLennan County Commissioner, Precinct {number}",
                MCLENNAN_PRECINCT_URLS[number],
                f"McLennan County Precinct {number}",
                {"precinct": number, "scope": "precinct"},
            ))
    return officials


def build_official(row, member_html, retrieved_at):
    extra = {"fips": row["county_fips"]} if row.get("county_fips") else {}
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def _civicplus_fallback(url):
    text = str(url or "")
    if "mclennan.gov" not in text and "co.mclennan.tx.us" not in text:
        return ""
    return (
        text.replace("https://www.mclennan.gov", MCLENNAN_CIVICPLUS)
        .replace("https://mclennan.gov", MCLENNAN_CIVICPLUS)
        .replace("https://www.co.mclennan.tx.us", MCLENNAN_CIVICPLUS)
        .replace("http://co.mclennan.tx.us", MCLENNAN_CIVICPLUS)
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
        [mclennan_slug("county-judge")]
        + [mclennan_slug(f"commissioner-{n}") for n in MCLENNAN_PRECINCTS]
        + [mclennan_slug(key) for key in ("county-clerk", "sheriff", "treasurer", "district-clerk")]
    )


def build(pages, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_mclennan_pages(pages or {})
    officials, profiles, claims, skipped = [], [], {}, []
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
        jurisdictions_map(["48309"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "mclennan_judge_url": MCLENNAN_JUDGE,
            "mclennan_elections_url": MCLENNAN_ELECTIONS,
            "mclennan_lookup_url": MCLENNAN_LOOKUP,
            "note": "Published facts are confirmed against official McLennan County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
    mapping = {
        "mclennan-judge.html": ("county-judge", MCLENNAN_JUDGE),
        "mclennan-clerk.html": ("county-clerk", MCLENNAN_CLERK),
        "mclennan-sheriff.html": ("sheriff", MCLENNAN_SHERIFF),
        "mclennan-treasurer.html": ("treasurer", MCLENNAN_TREASURER),
        "mclennan-dc.html": ("district-clerk", MCLENNAN_DC),
    }
    pages = {}
    html = {}
    for filename, (key, url) in mapping.items():
        text = fetch_text(url)
        (raw / filename).write_text(text, encoding="utf-8")
        html[filename] = text
        pages[key] = text
    for number, url in MCLENNAN_PRECINCT_URLS.items():
        filename = f"mclennan-precinct-{number}.html"
        text = fetch_text(url)
        (raw / filename).write_text(text, encoding="utf-8")
        html[filename] = text
        pages[f"commissioner-{number}"] = text
    html["pages"] = pages
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build McLennan County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--mclennan-judge-html")
    parser.add_argument("--mclennan-precinct-1-html")
    parser.add_argument("--mclennan-precinct-2-html")
    parser.add_argument("--mclennan-precinct-3-html")
    parser.add_argument("--mclennan-precinct-4-html")
    parser.add_argument("--mclennan-clerk-html")
    parser.add_argument("--mclennan-sheriff-html")
    parser.add_argument("--mclennan-treasurer-html")
    parser.add_argument("--mclennan-dc-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        pages = download_pages()["pages"]
    else:
        required = [
            args.mclennan_judge_html, args.mclennan_precinct_1_html, args.mclennan_precinct_2_html,
            args.mclennan_precinct_3_html, args.mclennan_precinct_4_html, args.mclennan_clerk_html,
            args.mclennan_sheriff_html, args.mclennan_treasurer_html, args.mclennan_dc_html,
        ]
        if not all(required):
            parser.error("provide --download or official HTML paths")
        pages = {
            "county-judge": read_html(args.mclennan_judge_html),
            "commissioner-1": read_html(args.mclennan_precinct_1_html),
            "commissioner-2": read_html(args.mclennan_precinct_2_html),
            "commissioner-3": read_html(args.mclennan_precinct_3_html),
            "commissioner-4": read_html(args.mclennan_precinct_4_html),
            "county-clerk": read_html(args.mclennan_clerk_html),
            "sheriff": read_html(args.mclennan_sheriff_html),
            "treasurer": read_html(args.mclennan_treasurer_html),
            "district-clerk": read_html(args.mclennan_dc_html),
        }
    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[mclennan_slug("county-judge")] = fetch_text(MCLENNAN_JUDGE)
        except RuntimeError:
            member_pages[mclennan_slug("county-judge")] = ""
    snapshot, profiles, claims = build(pages, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
