"""Jefferson County local officials from official records.

Published names and offices are taken only from official Jefferson County pages:
  - https://jeffersoncountytx.gov/comm_crt/CountyJudge.htm
  - https://jeffersoncountytx.gov/CommPrt1/main.html
  - https://jeffersoncountytx.gov/CommPrt2/main.html
  - https://jeffersoncountytx.gov/CommPrt3/main.html
  - https://jeffersoncountytx.gov/prct4/index.html

The Commissioners Court links page is used only as a lookup URL. Commissioner
names are read from the live precinct pages because the court links page keeps
an outdated roster inside an HTML comment.

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-jefferson-<office-or-precinct>.

  python3 ingest/local_jefferson.py --download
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
from local_wave4b_parse import PERSON_NAME, clean_person_name, page_text, usable_name

register_local_hosts("jeffersoncountytx.gov", "jeffcotx.us")

SITE = BUILD / "site"
JEFFERSON_COURT = "https://jeffersoncountytx.gov/comm_crt/commlink.htm"
JEFFERSON_JUDGE = "https://jeffersoncountytx.gov/comm_crt/CountyJudge.htm"
JEFFERSON_PRECINCT_URLS = {
    1: "https://jeffersoncountytx.gov/CommPrt1/main.html",
    2: "https://jeffersoncountytx.gov/CommPrt2/main.html",
    3: "https://jeffersoncountytx.gov/CommPrt3/main.html",
    4: "https://jeffersoncountytx.gov/prct4/index.html",
}
JEFFERSON_LOOKUP = JEFFERSON_COURT
JEFFERSON_HOME = "https://jeffersoncountytx.gov/"
JEFFERSON_PRECINCTS = list(range(1, 5))


def jefferson_slug(office_key):
    return f"tx-jefferson-{office_key}"


def _row(name, office_key, office, source_url, source_name, extra=None):
    row = {
        "slug": jefferson_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "jefferson",
        "county_fips": "48245",
        "source_url": source_url,
        "roster_url": source_url,
        "source_name": source_name,
    }
    if extra:
        row.update(extra)
    return row


def parse_jefferson_judge(html):
    text = page_text(html)
    for match in re.finditer(rf"({PERSON_NAME})\s*,\s*County Judge", text):
        name = clean_person_name(match.group(1))
        if usable_name(name):
            return name
    return ""


def parse_jefferson_precinct(html, number):
    text = page_text(html)
    patterns = [
        rf"JEFFERSON COUNTY\s+({PERSON_NAME})\s+\(",
        rf"Commissioner Precinct {number}\s+({PERSON_NAME})\b",
        rf"Precinct {number} Commissioner\s+({PERSON_NAME})\b",
        rf"Commissioner\s+({PERSON_NAME})\b",
    ]
    for pattern in patterns:
        match = re.search(pattern, text)
        if not match:
            continue
        name = clean_person_name(match.group(1))
        if usable_name(name):
            return name
    return ""


def parse_jefferson_pages(pages):
    officials = []
    judge = parse_jefferson_judge((pages or {}).get("county-judge") or "")
    if judge:
        officials.append(_row(
            judge,
            "county-judge",
            "Jefferson County Judge",
            JEFFERSON_JUDGE,
            "Jefferson County Judge",
            {"scope": "countywide"},
        ))
    for number in JEFFERSON_PRECINCTS:
        name = parse_jefferson_precinct((pages or {}).get(f"commissioner-{number}") or "", number)
        if not name:
            continue
        officials.append(_row(
            name,
            f"commissioner-{number}",
            f"Jefferson County Commissioner, Precinct {number}",
            JEFFERSON_PRECINCT_URLS[number],
            f"Jefferson County Commissioner Precinct {number}",
            {"precinct": number, "scope": "precinct"},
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
    return [jefferson_slug("county-judge")] + [jefferson_slug(f"commissioner-{n}") for n in JEFFERSON_PRECINCTS]


def build(pages, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_jefferson_pages(pages or {})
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
        jurisdictions_map(["48245"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "jefferson_court_url": JEFFERSON_COURT,
            "jefferson_judge_url": JEFFERSON_JUDGE,
            "jefferson_home_url": JEFFERSON_HOME,
            "jefferson_lookup_url": JEFFERSON_LOOKUP,
            "note": "Published facts are confirmed against official Jefferson County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
    pages = {}
    html = {}
    judge_html = fetch_text(JEFFERSON_JUDGE)
    (raw / "jefferson-judge.html").write_text(judge_html, encoding="utf-8")
    html["jefferson-judge.html"] = judge_html
    pages["county-judge"] = judge_html
    for number, url in JEFFERSON_PRECINCT_URLS.items():
        filename = f"jefferson-precinct-{number}.html"
        text = fetch_text(url)
        (raw / filename).write_text(text, encoding="utf-8")
        html[filename] = text
        pages[f"commissioner-{number}"] = text
    html["pages"] = pages
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Jefferson County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--jefferson-judge-html")
    parser.add_argument("--jefferson-precinct-1-html")
    parser.add_argument("--jefferson-precinct-2-html")
    parser.add_argument("--jefferson-precinct-3-html")
    parser.add_argument("--jefferson-precinct-4-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        pages = download_pages()["pages"]
    else:
        required = [
            args.jefferson_judge_html,
            args.jefferson_precinct_1_html,
            args.jefferson_precinct_2_html,
            args.jefferson_precinct_3_html,
            args.jefferson_precinct_4_html,
        ]
        if not all(required):
            parser.error("provide --download or official HTML paths")
        pages = {
            "county-judge": read_html(args.jefferson_judge_html),
            "commissioner-1": read_html(args.jefferson_precinct_1_html),
            "commissioner-2": read_html(args.jefferson_precinct_2_html),
            "commissioner-3": read_html(args.jefferson_precinct_3_html),
            "commissioner-4": read_html(args.jefferson_precinct_4_html),
        }
    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[jefferson_slug("county-judge")] = fetch_text(JEFFERSON_JUDGE)
        except RuntimeError:
            member_pages[jefferson_slug("county-judge")] = ""
        try:
            member_pages[jefferson_slug("commissioner-1")] = fetch_text(JEFFERSON_PRECINCT_URLS[1])
        except RuntimeError:
            member_pages[jefferson_slug("commissioner-1")] = ""
    snapshot, profiles, claims = build(pages, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
