"""City of Frisco local officials from official records.

Published names and offices are taken only from official City of Frisco pages:
  - https://www.friscotexas.gov/585/City-Council

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-frisco-<office-or-place>.

  python3 ingest/local_frisco.py --download
  python3 ingest/local_frisco.py --frisco-council-html PATH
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

register_local_hosts("friscotexas.gov")

SITE = BUILD / "site"
FRISCO_COUNCIL = "https://www.friscotexas.gov/585/City-Council"
FRISCO_MAYOR = FRISCO_COUNCIL
FRISCO_LOOKUP = "https://www.friscotexas.gov/585/City-Council"
FRISCO_ELECTIONS = "https://www.friscotexas.gov/elections"
FRISCO_PLACES = list(range(1, 7))


def frisco_slug(office_key):
    return f"tx-frisco-{office_key}"


def _row(name, office_key, office, extra=None):
    row = {
        "slug": frisco_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "frisco",
        "place_fips": "4827684",
        "source_url": FRISCO_COUNCIL,
        "roster_url": FRISCO_COUNCIL,
        "source_name": "City of Frisco City Council",
    }
    if extra:
        row.update(extra)
    return row


def parse_frisco_council(html):
    text = page_text(html)
    officials = []
    seen = set()
    mayor = re.search(
        rf"City Council Member Directory\s+({PERSON_NAME})\s+Mayor\b",
        text,
    )
    if mayor:
        name = clean_person_name(mayor.group(1))
        if usable_name(name):
            seen.add("mayor")
            officials.append(_row(name, "mayor", "Mayor of Frisco", {"scope": "citywide"}))
    for match in re.finditer(
        rf"({PERSON_NAME})\s+(?:Mayor Pro Tem,\s+|Deputy Mayor Pro Tem,\s+|Council Member,\s+)?Place\s+([1-6])",
        text,
    ):
        name = clean_person_name(match.group(1))
        number = int(match.group(2))
        if not usable_name(name) or number not in FRISCO_PLACES or number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            name,
            f"place-{number}",
            f"Frisco City Council, Place {number}",
            {"position": number, "scope": "at-large"},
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
    return [frisco_slug("mayor")] + [frisco_slug(f"place-{n}") for n in FRISCO_PLACES]


def build(frisco_council_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_frisco_council(frisco_council_html)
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
        jurisdictions_map(["4827684"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "frisco_council_url": FRISCO_COUNCIL,
            "frisco_elections_url": FRISCO_ELECTIONS,
            "frisco_lookup_url": FRISCO_LOOKUP,
            "note": "Published facts are confirmed against official City of Frisco pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to council places.",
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
    text = fetch_text(FRISCO_COUNCIL)
    (raw / "frisco-council.html").write_text(text, encoding="utf-8")
    return {"frisco-council.html": text}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build City of Frisco local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--frisco-council-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        council_html = download_pages()["frisco-council.html"]
    else:
        if not args.frisco_council_html:
            parser.error("provide --download or official HTML paths")
        council_html = read_html(args.frisco_council_html)
    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[frisco_slug("mayor")] = fetch_text(FRISCO_MAYOR)
        except RuntimeError:
            member_pages[frisco_slug("mayor")] = ""
    snapshot, profiles, claims = build(council_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
