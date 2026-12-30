"""Grayson County local officials from official records.

Published names and offices are taken only from official Grayson County pages:
  - https://www.co.grayson.tx.us/page/co.officials

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-grayson-<office-or-precinct>.

  python3 ingest/local_grayson.py --download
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

register_local_hosts("co.grayson.tx.us")

SITE = BUILD / "site"
GRAYSON_OFFICIALS = "https://www.co.grayson.tx.us/page/co.officials"
GRAYSON_LOOKUP = GRAYSON_OFFICIALS
GRAYSON_ELECTIONS = "https://www.co.grayson.tx.us/page/elec.home"
GRAYSON_PRECINCTS = list(range(1, 5))


def grayson_slug(office_key):
    return f"tx-grayson-{office_key}"


def _row(name, office_key, office, extra=None):
    row = {
        "slug": grayson_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "grayson",
        "county_fips": "48181",
        "source_url": GRAYSON_OFFICIALS,
        "roster_url": GRAYSON_OFFICIALS,
        "source_name": "Grayson County Elected Officials",
    }
    if extra:
        row.update(extra)
    return row


def parse_grayson_officials(html):
    officials = []
    seen = set()
    for row_html in re.findall(r"<tr\b[^>]*>([\s\S]*?)</tr>", uncommented(html), re.I):
        cells = re.findall(r"<td\b[^>]*>([\s\S]*?)</td>", row_html, re.I)
        if len(cells) < 2:
            continue
        name = official_name(re.sub(r"\s*-\s*Appointed.*$", "", cells[0], flags=re.I))
        office = official_name(cells[1])
        if not usable_name(name):
            continue
        if re.fullmatch(r"County Judge", office, re.I) and "county-judge" not in seen:
            seen.add("county-judge")
            officials.append(_row(name, "county-judge", "Grayson County Judge", {"scope": "countywide"}))
            continue
        match = re.fullmatch(r"Commissioner Precinct\s*([1-4])", office, re.I)
        if not match:
            continue
        number = int(match.group(1))
        if number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            name,
            f"commissioner-{number}",
            f"Grayson County Commissioner, Precinct {number}",
            {"precinct": number, "scope": "precinct"},
        ))
    return officials


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def expected_slugs():
    return [grayson_slug("county-judge")] + [grayson_slug(f"commissioner-{n}") for n in GRAYSON_PRECINCTS]


def build(grayson_officials_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_grayson_officials(grayson_officials_html)
    officials, profiles, claims, skipped = [], [], {}, []
    mapped = {row["slug"]: row for row in rows}
    for slug in expected_slugs():
        row = mapped.get(slug)
        if not row:
            skipped.append({"slug": slug, "reason": "official roster listing missing"})
            continue
        built = normalize_official(row, (member_pages or {}).get(slug), retrieved_at, extra={"fips": "48181"})
        if not built:
            skipped.append({"slug": slug, "reason": "official confirmation failed"})
            continue
        record, profile, new_claims = built
        officials.append(record)
        profiles.append(profile)
        claims.update(new_claims)
    snapshot = snapshot_document(
        officials,
        jurisdictions_map(["48181"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "grayson_lookup_url": GRAYSON_LOOKUP,
            "grayson_elections_url": GRAYSON_ELECTIONS,
            "note": "Published facts are confirmed against official Grayson County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
    text = fetch_text(GRAYSON_OFFICIALS)
    (raw / "grayson-officials.html").write_text(text, encoding="utf-8")
    return {"grayson-officials.html": text}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Grayson County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--grayson-officials-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        html = download_pages()["grayson-officials.html"]
    else:
        if not args.grayson_officials_html:
            parser.error("provide --download or official HTML paths")
        html = read_html(args.grayson_officials_html)
    snapshot, profiles, claims = build(html, {})
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
