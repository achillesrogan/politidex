"""City of Amarillo local officials from official records.

Published names and offices are taken only from official City of Amarillo pages:
  - https://www.amarillo.gov/mayor-council-members/

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-amarillo-<office-or-place>.

  python3 ingest/local_amarillo.py --download
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, fetch, now_iso
from election_offices import official_local_host, register_local_hosts
from local_registry import contains_pii, jurisdictions_map, normalize_official, snapshot_document, write_local_outputs
from local_wave4b_parse import official_name, usable_name
from local_wave4c_parse import uncommented

register_local_hosts("amarillo.gov")

SITE = BUILD / "site"
AMARILLO_COUNCIL = "https://www.amarillo.gov/mayor-council-members/"
AMARILLO_LOOKUP = AMARILLO_COUNCIL
AMARILLO_ELECTIONS = "https://www.amarillo.gov/city-elections/"
AMARILLO_PLACES = list(range(1, 5))


def amarillo_slug(office_key):
    return f"tx-amarillo-{office_key}"


def _row(name, office_key, office, extra=None):
    row = {
        "slug": amarillo_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "amarillo",
        "place_fips": "4803000",
        "source_url": AMARILLO_COUNCIL,
        "roster_url": AMARILLO_COUNCIL,
        "source_name": "City of Amarillo Mayor and Council Members",
    }
    if extra:
        row.update(extra)
    return row


def parse_amarillo_council(html):
    officials = []
    seen = set()
    for raw in re.findall(r"<h2\b[^>]*>([\s\S]*?)</h2>", uncommented(html), re.I):
        text = official_name(raw)
        mayor = re.fullmatch(r"(.+?)\s+[–-]\s+Mayor", text)
        if mayor and "mayor" not in seen:
            name = official_name(mayor.group(1))
            if usable_name(name):
                seen.add("mayor")
                officials.append(_row(name, "mayor", "Mayor of Amarillo", {"scope": "citywide"}))
            continue
        place = re.fullmatch(r"(.+?)\s+[–-]\s+Councilmember Place\s+([1-4])", text)
        if not place:
            continue
        name = official_name(place.group(1))
        number = int(place.group(2))
        if not usable_name(name) or number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            name,
            f"place-{number}",
            f"Amarillo City Council, Place {number}",
            {"position": number, "scope": "at-large"},
        ))
    return officials


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def expected_slugs():
    return [amarillo_slug("mayor")] + [amarillo_slug(f"place-{n}") for n in AMARILLO_PLACES]


def build(amarillo_council_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_amarillo_council(amarillo_council_html)
    officials, profiles, claims, skipped = [], [], {}, []
    mapped = {row["slug"]: row for row in rows}
    for slug in expected_slugs():
        row = mapped.get(slug)
        if not row:
            skipped.append({"slug": slug, "reason": "official roster listing missing"})
            continue
        built = normalize_official(row, (member_pages or {}).get(slug), retrieved_at, extra={"fips": "4803000"})
        if not built:
            skipped.append({"slug": slug, "reason": "official confirmation failed"})
            continue
        record, profile, new_claims = built
        officials.append(record)
        profiles.append(profile)
        claims.update(new_claims)
    snapshot = snapshot_document(
        officials,
        jurisdictions_map(["4803000"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "amarillo_council_url": AMARILLO_COUNCIL,
            "amarillo_elections_url": AMARILLO_ELECTIONS,
            "amarillo_lookup_url": AMARILLO_LOOKUP,
            "note": "Published facts are confirmed against official City of Amarillo pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to council places.",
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
    text = fetch_text(AMARILLO_COUNCIL)
    (raw / "amarillo-council.html").write_text(text, encoding="utf-8")
    return {"amarillo-council.html": text}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build City of Amarillo local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--amarillo-council-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        html = download_pages()["amarillo-council.html"]
    else:
        if not args.amarillo_council_html:
            parser.error("provide --download or official HTML paths")
        html = read_html(args.amarillo_council_html)
    snapshot, profiles, claims = build(html, {})
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
