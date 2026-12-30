"""Guadalupe County local officials from official records.

Published names and offices are taken only from official Guadalupe County pages:
  - https://www.guadalupetx.gov/page/cojudge.home
  - https://www.guadalupetx.gov/page/commcourt.comm1
  - https://www.guadalupetx.gov/page/commcourt.comm2
  - https://www.guadalupetx.gov/page/commcourt.comm3
  - https://www.guadalupetx.gov/page/commcourt.comm4

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-guadalupe-<office-or-precinct>.

  python3 ingest/local_guadalupe.py --download
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, fetch, now_iso
from election_offices import official_local_host, register_local_hosts
from local_registry import contains_pii, jurisdictions_map, normalize_official, snapshot_document, write_local_outputs
from local_wave4c_parse import heading_name

register_local_hosts("guadalupetx.gov")

SITE = BUILD / "site"
GUADALUPE_JUDGE = "https://www.guadalupetx.gov/page/cojudge.home"
GUADALUPE_PRECINCT_URLS = {n: f"https://www.guadalupetx.gov/page/commcourt.comm{n}" for n in range(1, 5)}
GUADALUPE_LOOKUP = "https://www.guadalupetx.gov/page/commcourt.home"
GUADALUPE_ELECTIONS = "https://www.guadalupetx.gov/page/elections.home"
GUADALUPE_PRECINCTS = list(range(1, 5))


def guadalupe_slug(office_key):
    return f"tx-guadalupe-{office_key}"


def _row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": guadalupe_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "guadalupe",
        "county_fips": "48187",
        "source_url": source_url,
        "roster_url": source_url,
        "source_name": "Guadalupe County",
    }
    if extra:
        row.update(extra)
    return row


def parse_guadalupe_pages(pages):
    officials = []
    judge = heading_name(pages.get("county-judge") or "", r",?\s*Presiding$")
    if judge:
        officials.append(_row(judge, "county-judge", "Guadalupe County Judge", GUADALUPE_JUDGE, {"scope": "countywide"}))
    for number in GUADALUPE_PRECINCTS:
        name = heading_name(pages.get(f"commissioner-{number}") or "", r",?\s*Presiding$")
        if name:
            officials.append(_row(
                name,
                f"commissioner-{number}",
                f"Guadalupe County Commissioner, Precinct {number}",
                GUADALUPE_PRECINCT_URLS[number],
                {"precinct": number, "scope": "precinct"},
            ))
    return officials


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def expected_slugs():
    return [guadalupe_slug("county-judge")] + [guadalupe_slug(f"commissioner-{n}") for n in GUADALUPE_PRECINCTS]


def build(pages, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_guadalupe_pages(pages or {})
    officials, profiles, claims, skipped = [], [], {}, []
    mapped = {row["slug"]: row for row in rows}
    for slug in expected_slugs():
        row = mapped.get(slug)
        if not row:
            skipped.append({"slug": slug, "reason": "official roster listing missing"})
            continue
        built = normalize_official(row, (member_pages or {}).get(slug), retrieved_at, extra={"fips": "48187"})
        if not built:
            skipped.append({"slug": slug, "reason": "official confirmation failed"})
            continue
        record, profile, new_claims = built
        officials.append(record)
        profiles.append(profile)
        claims.update(new_claims)
    snapshot = snapshot_document(
        officials,
        jurisdictions_map(["48187"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "guadalupe_lookup_url": GUADALUPE_LOOKUP,
            "guadalupe_elections_url": GUADALUPE_ELECTIONS,
            "note": "Published facts are confirmed against official Guadalupe County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
    pages = {"county-judge": fetch_text(GUADALUPE_JUDGE)}
    html = {"guadalupe-judge.html": pages["county-judge"]}
    (raw / "guadalupe-judge.html").write_text(pages["county-judge"], encoding="utf-8")
    for number, url in GUADALUPE_PRECINCT_URLS.items():
        text = fetch_text(url)
        filename = f"guadalupe-precinct-{number}.html"
        (raw / filename).write_text(text, encoding="utf-8")
        html[filename] = text
        pages[f"commissioner-{number}"] = text
    html["pages"] = pages
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Guadalupe County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--guadalupe-judge-html")
    parser.add_argument("--guadalupe-precinct-1-html")
    parser.add_argument("--guadalupe-precinct-2-html")
    parser.add_argument("--guadalupe-precinct-3-html")
    parser.add_argument("--guadalupe-precinct-4-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        pages = download_pages()["pages"]
    else:
        required = [args.guadalupe_judge_html, args.guadalupe_precinct_1_html, args.guadalupe_precinct_2_html, args.guadalupe_precinct_3_html, args.guadalupe_precinct_4_html]
        if not all(required):
            parser.error("provide --download or official HTML paths")
        pages = {
            "county-judge": read_html(args.guadalupe_judge_html),
            "commissioner-1": read_html(args.guadalupe_precinct_1_html),
            "commissioner-2": read_html(args.guadalupe_precinct_2_html),
            "commissioner-3": read_html(args.guadalupe_precinct_3_html),
            "commissioner-4": read_html(args.guadalupe_precinct_4_html),
        }
    snapshot, profiles, claims = build(pages, {})
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
