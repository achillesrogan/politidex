"""Parker County local officials from official records.

Published names and offices are taken only from official Parker County pages:
  - https://www.parkercountytx.com/directory.aspx?did=37
  - https://www.parkercountytx.com/directory.aspx?did=8
  - https://www.parkercountytx.com/directory.aspx?did=7
  - https://www.parkercountytx.com/directory.aspx?did=4
  - https://www.parkercountytx.com/directory.aspx?did=5

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-parker-<office-or-precinct>.

  python3 ingest/local_parker.py --download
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
from local_wave4c_parse import directory_name

register_local_hosts('parkercountytx.com')

SITE = BUILD / "site"
JUDGE = "https://www.parkercountytx.com/directory.aspx?did=37"
PRECINCT_URLS = {
    1: "https://www.parkercountytx.com/directory.aspx?did=8",
    2: "https://www.parkercountytx.com/directory.aspx?did=7",
    3: "https://www.parkercountytx.com/directory.aspx?did=4",
    4: "https://www.parkercountytx.com/directory.aspx?did=5",
}
LOOKUP = "https://www.parkercountytx.com/directory.aspx?did=37"
ELECTIONS = "https://www.parkercountytx.com/165/Elections"
PRECINCTS = list(range(1, 5))
FIPS = "48367"
SLUG = "parker"
TITLE = "Parker County"


def county_slug(office_key):
    return f"tx-{SLUG}-{office_key}"


def _row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": county_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": SLUG,
        "county_fips": FIPS,
        "source_url": source_url,
        "roster_url": source_url,
        "source_name": f"{TITLE} Directory",
    }
    if extra:
        row.update(extra)
    return row


def parse_pages(pages):
    officials = []
    judge = directory_name(pages.get("county-judge") or "", lambda title: re.search(r"County Judge", title, re.I))
    if judge:
        officials.append(_row(judge, "county-judge", f"{TITLE} Judge", JUDGE, {"scope": "countywide"}))
    for number in PRECINCTS:
        name = directory_name(
            pages.get(f"commissioner-{number}") or "",
            lambda title, n=number: re.search(rf"Commissioner(?:,)?(?:\s*-)?\s*(?:Pct\.?|Precinct)?\s*{n}\b", title, re.I)
            or re.fullmatch(r"Commissioner", title, re.I),
        )
        if name:
            officials.append(_row(
                name,
                f"commissioner-{number}",
                f"{TITLE} Commissioner, Precinct {number}",
                PRECINCT_URLS[number],
                {"precinct": number, "scope": "precinct"},
            ))
    return officials


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def expected_slugs():
    return [county_slug("county-judge")] + [county_slug(f"commissioner-{n}") for n in PRECINCTS]


def build(pages, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_pages(pages or {})
    officials, profiles, claims, skipped = [], [], {}, []
    mapped = {row["slug"]: row for row in rows}
    for slug in expected_slugs():
        row = mapped.get(slug)
        if not row:
            skipped.append({"slug": slug, "reason": "official roster listing missing"})
            continue
        built = normalize_official(row, (member_pages or {}).get(slug), retrieved_at, extra={"fips": FIPS})
        if not built:
            skipped.append({"slug": slug, "reason": "official confirmation failed"})
            continue
        record, profile, new_claims = built
        officials.append(record)
        profiles.append(profile)
        claims.update(new_claims)
    snapshot = snapshot_document(
        officials,
        jurisdictions_map([FIPS]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            f"{SLUG}_lookup_url": LOOKUP,
            f"{SLUG}_elections_url": ELECTIONS,
            "note": f"Published facts are confirmed against official {TITLE} pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
    pages = {"county-judge": fetch_text(JUDGE)}
    html = {f"{SLUG}-judge.html": pages["county-judge"]}
    (raw / f"{SLUG}-judge.html").write_text(pages["county-judge"], encoding="utf-8")
    for number, url in PRECINCT_URLS.items():
        text = fetch_text(url)
        filename = f"{SLUG}-precinct-{number}.html"
        (raw / filename).write_text(text, encoding="utf-8")
        html[filename] = text
        pages[f"commissioner-{number}"] = text
    html["pages"] = pages
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description=f"Build {TITLE} local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument(f"--{SLUG}-judge-html")
    for number in PRECINCTS:
        parser.add_argument(f"--{SLUG}-precinct-{number}-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        pages = download_pages()["pages"]
    else:
        paths = [getattr(args, f"{SLUG.replace('-', '_')}_judge_html")] + [getattr(args, f"{SLUG.replace('-', '_')}_precinct_{n}_html") for n in PRECINCTS]
        if not all(paths):
            parser.error("provide --download or official HTML paths")
        pages = {
            "county-judge": read_html(paths[0]),
            "commissioner-1": read_html(paths[1]),
            "commissioner-2": read_html(paths[2]),
            "commissioner-3": read_html(paths[3]),
            "commissioner-4": read_html(paths[4]),
        }
    snapshot, profiles, claims = build(pages, {})
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
