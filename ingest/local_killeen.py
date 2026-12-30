"""City of Killeen local officials from official records.

Published names and offices are taken only from official City of Killeen pages:
  - https://www.killeentexas.gov/

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-killeen-<office-or-district>.

  python3 ingest/local_killeen.py --download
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

register_local_hosts("killeentexas.gov")

SITE = BUILD / "site"
KILLEEN_COUNCIL = "https://www.killeentexas.gov/"
KILLEEN_LOOKUP = KILLEEN_COUNCIL
KILLEEN_ELECTIONS = "https://www.killeentexas.gov/27/Elections"
KILLEEN_DISTRICTS = list(range(1, 5))
KILLEEN_AT_LARGE = 3


def killeen_slug(office_key):
    return f"tx-killeen-{office_key}"


def _row(name, office_key, office, extra=None):
    row = {
        "slug": killeen_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "killeen",
        "place_fips": "4839148",
        "source_url": KILLEEN_COUNCIL,
        "roster_url": KILLEEN_COUNCIL,
        "source_name": "City of Killeen City Council",
    }
    if extra:
        row.update(extra)
    return row


def parse_killeen_council(html):
    officials = []
    seen = set()
    at_large = []
    pattern = re.compile(
        r'<h3 class="subhead2"[^>]*>\s*([\s\S]*?)\s*</h3>\s*<p>([\s\S]*?)</p>',
        re.I,
    )
    for raw_name, raw_title in pattern.findall(uncommented(html)):
        name = official_name(raw_name)
        title = official_name(raw_title)
        title = re.sub(r"\s+", " ", title).strip()
        if not usable_name(name):
            continue
        if re.fullmatch(r"Mayor", title, re.I) and "mayor" not in seen:
            seen.add("mayor")
            officials.append(_row(name, "mayor", "Mayor of Killeen", {"scope": "citywide"}))
            continue
        district = re.search(r"District\s*#?\s*([1-4])", title, re.I)
        if district:
            number = int(district.group(1))
            if number in seen:
                continue
            seen.add(number)
            officials.append(_row(
                name,
                f"district-{number}",
                f"Killeen City Council, District {number}",
                {"district": number, "scope": "district"},
            ))
            continue
        if re.search(r"At-Large", title, re.I) and name not in at_large:
            at_large.append(name)
    for index, name in enumerate(at_large[:KILLEEN_AT_LARGE], start=1):
        officials.append(_row(
            name,
            f"at-large-{index}",
            "Killeen City Council, At Large",
            {"position": index, "scope": "at-large"},
        ))
    return officials


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def expected_slugs():
    return (
        [killeen_slug("mayor")]
        + [killeen_slug(f"district-{n}") for n in KILLEEN_DISTRICTS]
        + [killeen_slug(f"at-large-{n}") for n in range(1, KILLEEN_AT_LARGE + 1)]
    )


def build(killeen_council_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_killeen_council(killeen_council_html)
    officials, profiles, claims, skipped = [], [], {}, []
    mapped = {row["slug"]: row for row in rows}
    for slug in expected_slugs():
        row = mapped.get(slug)
        if not row:
            skipped.append({"slug": slug, "reason": "official roster listing missing"})
            continue
        built = normalize_official(row, (member_pages or {}).get(slug), retrieved_at, extra={"fips": "4839148"})
        if not built:
            skipped.append({"slug": slug, "reason": "official confirmation failed"})
            continue
        record, profile, new_claims = built
        officials.append(record)
        profiles.append(profile)
        claims.update(new_claims)
    snapshot = snapshot_document(
        officials,
        jurisdictions_map(["4839148"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "killeen_council_url": KILLEEN_COUNCIL,
            "killeen_elections_url": KILLEEN_ELECTIONS,
            "killeen_lookup_url": KILLEEN_LOOKUP,
            "note": "Published facts are confirmed against official City of Killeen pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to council districts.",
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
    text = fetch_text(KILLEEN_COUNCIL)
    (raw / "killeen-council.html").write_text(text, encoding="utf-8")
    return {"killeen-council.html": text}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build City of Killeen local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--killeen-council-html")
    parser.add_argument("--skip-member-pages", action="store_true")
    args = parser.parse_args(argv)
    if args.download:
        html = download_pages()["killeen-council.html"]
    else:
        if not args.killeen_council_html:
            parser.error("provide --download or official HTML paths")
        html = read_html(args.killeen_council_html)
    snapshot, profiles, claims = build(html, {})
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
