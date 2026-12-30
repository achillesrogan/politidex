"""Ellis County local officials from official records.

Published names and offices are taken only from official Ellis County pages:
  - https://www.elliscountytx.gov/128/County-Judge
  - https://www.elliscountytx.gov/Directory.aspx

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-ellis-<office-or-precinct>.

  python3 ingest/local_ellis.py --download
  python3 ingest/local_ellis.py --ellis-judge-html PATH --ellis-directory-html PATH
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
    write_local_outputs,
)
from local_wave4b_parse import PERSON_NAME, official_name, page_text, usable_name

register_local_hosts("elliscountytx.gov")

SITE = BUILD / "site"
ELLIS_JUDGE = "https://www.elliscountytx.gov/128/County-Judge"
ELLIS_DIRECTORY = "https://www.elliscountytx.gov/Directory.aspx"
ELLIS_LOOKUP = "https://www.elliscountytx.gov/450/Commissioners"
ELLIS_ELECTIONS = "https://www.elliscountytx.gov/312/Elections"
ELLIS_PRECINCTS = list(range(1, 5))
ELLIS_COUNTYWIDE = {
    "County Clerk": ("county-clerk", "Ellis County Clerk"),
    "County & District Attorney": ("district-attorney", "Ellis County and District Attorney"),
    "County &amp; District Attorney": ("district-attorney", "Ellis County and District Attorney"),
    "District Clerk": ("district-clerk", "Ellis County District Clerk"),
    "Sheriff": ("sheriff", "Ellis County Sheriff"),
    "Tax Assessor and Collector": ("tax-assessor-collector", "Ellis County Tax Assessor-Collector"),
    "Treasurer": ("treasurer", "Ellis County Treasurer"),
}


def ellis_slug(office_key):
    return f"tx-ellis-{office_key}"


def _row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": ellis_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "ellis",
        "county_fips": "48139",
        "source_url": source_url,
        "roster_url": source_url,
        "source_name": "Ellis County",
    }
    if extra:
        row.update(extra)
    return row


def parse_ellis_judge(html):
    text = page_text(html)
    match = re.search(r"Ellis County Judge\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+){1,2})\b", text)
    name = official_name(match.group(1)) if match else ""
    if name.endswith(" The"):
        name = name[: -4].strip()
    if not usable_name(name):
        match = re.search(r"\b([A-Z][A-Za-z.'\-]+\s+[A-Z][A-Za-z.'\-]+)\s+County Judge\b", text)
        name = official_name(match.group(1)) if match else ""
    return name if usable_name(name) else ""


def parse_ellis_directory(html):
    officials = []
    seen = set()
    for match in re.finditer(
        r'<a class="fw-bold no-underline-link"[^>]*>\s*([\s\S]*?)\s*</a>\s*<div class="d-sm-block d-none">\s*([\s\S]*?)\s*</div>',
        re.sub(r"<!--[\s\S]*?-->", " ", str(html or "")),
        re.I,
    ):
        name = official_name(match.group(1))
        title = html_lib.unescape(re.sub(r"<[^>]+>", " ", match.group(2)))
        title = re.sub(r"\s+", " ", title).strip()
        commissioner = re.fullmatch(r"Commissioner,\s*Precinct\s*([1-4])", title, re.I)
        if commissioner:
            number = int(commissioner.group(1))
            if not usable_name(name) or number not in ELLIS_PRECINCTS or number in seen:
                continue
            seen.add(number)
            officials.append(_row(
                name,
                f"commissioner-{number}",
                f"Ellis County Commissioner, Precinct {number}",
                ELLIS_DIRECTORY,
                {"precinct": number, "scope": "precinct"},
            ))
            continue
        mapped = ELLIS_COUNTYWIDE.get(title) or ELLIS_COUNTYWIDE.get(title.replace("&", "&amp;"))
        if not mapped:
            continue
        key, office = mapped
        if key in seen or not usable_name(name):
            continue
        seen.add(key)
        officials.append(_row(name, key, office, ELLIS_DIRECTORY, {"scope": "countywide"}))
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
    return (
        [ellis_slug("county-judge")]
        + [ellis_slug(f"commissioner-{n}") for n in ELLIS_PRECINCTS]
        + [ellis_slug(key) for key, _office in [
            ("county-clerk", ""),
            ("district-attorney", ""),
            ("district-clerk", ""),
            ("sheriff", ""),
            ("tax-assessor-collector", ""),
            ("treasurer", ""),
        ]]
    )


def build(ellis_judge_html, ellis_directory_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = []
    judge = parse_ellis_judge(ellis_judge_html)
    if judge:
        rows.append(_row(judge, "county-judge", "Ellis County Judge", ELLIS_JUDGE, {"scope": "countywide"}))
    rows.extend(parse_ellis_directory(ellis_directory_html))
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
        jurisdictions_map(["48139"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "ellis_judge_url": ELLIS_JUDGE,
            "ellis_directory_url": ELLIS_DIRECTORY,
            "ellis_elections_url": ELLIS_ELECTIONS,
            "ellis_lookup_url": ELLIS_LOOKUP,
            "note": "Published facts are confirmed against official Ellis County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
    pages = {"ellis-judge.html": ELLIS_JUDGE, "ellis-directory.html": ELLIS_DIRECTORY}
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Ellis County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--ellis-judge-html")
    parser.add_argument("--ellis-directory-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        html = download_pages()
        judge_html = html["ellis-judge.html"]
        directory_html = html["ellis-directory.html"]
    else:
        if not args.ellis_judge_html or not args.ellis_directory_html:
            parser.error("provide --download or official HTML paths")
        judge_html = read_html(args.ellis_judge_html)
        directory_html = read_html(args.ellis_directory_html)
    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[ellis_slug("county-judge")] = fetch_text(ELLIS_JUDGE)
        except RuntimeError:
            member_pages[ellis_slug("county-judge")] = ""
    snapshot, profiles, claims = build(judge_html, directory_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
