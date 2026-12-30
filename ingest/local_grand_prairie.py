"""City of Grand Prairie local officials from official records.

Published names and offices are taken only from official City of Grand Prairie pages:
  - https://www.gptx.org/Government/Mayor-and-City-Council

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-grand-prairie-<office-or-district>.

  python3 ingest/local_grand_prairie.py --download
  python3 ingest/local_grand_prairie.py --grand-prairie-council-html PATH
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

register_local_hosts("gptx.org")

SITE = BUILD / "site"
GP_COUNCIL = "https://www.gptx.org/Government/Mayor-and-City-Council"
GP_MAYOR = GP_COUNCIL
GP_LOOKUP = "https://www.gptx.org/Government/Mayor-and-City-Council/Council-District-Map"
GP_ELECTIONS = "https://www.gptx.org/Government/Mayor-and-City-Council/Elections"
GP_DISTRICTS = list(range(1, 7))


def grand_prairie_slug(office_key):
    return f"tx-grand-prairie-{office_key}"


def _row(name, office_key, office, extra=None):
    row = {
        "slug": grand_prairie_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "grand-prairie",
        "place_fips": "4830464",
        "source_url": GP_COUNCIL,
        "roster_url": GP_COUNCIL,
        "source_name": "City of Grand Prairie Mayor and City Council",
    }
    if extra:
        row.update(extra)
    return row


def parse_grand_prairie_council(html):
    text = page_text(html)
    marker = text.find("Mayor and City Council Members")
    section = text[marker:] if marker >= 0 else text
    end = section.find("Committees")
    if end > 0:
        section = section[:end]
    officials = []
    seen = set()
    mayor = re.search(rf"Mayor and City Council Members\s+({PERSON_NAME})\s+Mayor\b", section)
    if mayor:
        name = clean_person_name(mayor.group(1))
        if usable_name(name):
            seen.add("mayor")
            officials.append(_row(name, "mayor", "Mayor of Grand Prairie", {"scope": "citywide"}))
    for match in re.finditer(rf"({PERSON_NAME})\s+District\s+([1-6])", section):
        name = clean_person_name(match.group(1))
        number = int(match.group(2))
        if not usable_name(name) or number not in GP_DISTRICTS or number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            name,
            f"district-{number}",
            f"Grand Prairie City Council, District {number}",
            {"district": number, "scope": "district"},
        ))
    at_large = []
    for match in re.finditer(rf"({PERSON_NAME})\s+At Large", section):
        name = clean_person_name(match.group(1))
        if usable_name(name) and name not in at_large:
            at_large.append(name)
    for index, name in enumerate(at_large[:2], start=1):
        officials.append(_row(
            name,
            f"at-large-{index}",
            f"Grand Prairie City Council, At-Large Place {index}",
            {"position": index, "scope": "at-large"},
        ))
    return officials


def build_official(row, member_html, retrieved_at):
    extra = {"fips": row["place_fips"]} if row.get("place_fips") else {}
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def expected_slugs():
    return (
        [grand_prairie_slug("mayor")]
        + [grand_prairie_slug(f"district-{n}") for n in GP_DISTRICTS]
        + [grand_prairie_slug("at-large-1"), grand_prairie_slug("at-large-2")]
    )


def build(grand_prairie_council_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_grand_prairie_council(grand_prairie_council_html)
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
        jurisdictions_map(["4830464"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "grand_prairie_council_url": GP_COUNCIL,
            "grand_prairie_elections_url": GP_ELECTIONS,
            "grand_prairie_lookup_url": GP_LOOKUP,
            "note": "Published facts are confirmed against official City of Grand Prairie pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to council districts.",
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
    text = fetch_text(GP_COUNCIL)
    (raw / "grand-prairie-council.html").write_text(text, encoding="utf-8")
    return {"grand-prairie-council.html": text}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build City of Grand Prairie local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--grand-prairie-council-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        council_html = download_pages()["grand-prairie-council.html"]
    else:
        if not args.grand_prairie_council_html:
            parser.error("provide --download or official HTML paths")
        council_html = read_html(args.grand_prairie_council_html)
    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[grand_prairie_slug("mayor")] = fetch_text(GP_MAYOR)
        except RuntimeError:
            member_pages[grand_prairie_slug("mayor")] = ""
    snapshot, profiles, claims = build(council_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
