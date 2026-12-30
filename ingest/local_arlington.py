"""City of Arlington local officials from official records.

Published names and offices are taken only from official City of Arlington pages:
  - https://www.arlingtontx.gov/Government/City-Government/City-Council/City-Council-Members

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-arlington-<office-or-district>.

  python3 ingest/local_arlington.py --download
  python3 ingest/local_arlington.py --arlington-council-html PATH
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
    strip_html,
    write_local_outputs,
)

register_local_hosts("arlingtontx.gov")

SITE = BUILD / "site"
ARLINGTON_COUNCIL = "https://www.arlingtontx.gov/Government/City-Government/City-Council/City-Council-Members"
ARLINGTON_MAYOR = "https://www.arlingtontx.gov/Government/City-Government/City-Council/City-Council-Members"
ARLINGTON_LOOKUP = "https://www.arlingtontx.gov/Government/City-Government/City-Council/City-Council-District-Map"
ARLINGTON_ELECTIONS = "https://www.arlingtontx.gov/Government/City-Government/City-Secretary"

ARLINGTON_DISTRICTS = list(range(1, 9))


def official_name(value):
    text = html_lib.unescape(strip_html(value)).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip(" ,")
    text = re.sub(r"^(?:Honorable|Hon\.)\s+", "", text, flags=re.I)
    text = re.sub(r"^(?:Mayor|Dr\.)\s+", "", text, flags=re.I)
    if text.isupper() or text.islower():
        parts = []
        for token in text.split():
            if re.fullmatch(r"[A-Za-z]\.", token):
                parts.append(token.upper())
            else:
                parts.append("-".join(piece[:1].upper() + piece[1:].lower() for piece in token.split("-") if piece))
        text = " ".join(parts)
    return text.strip(" ,")


def arlington_slug(office_key):
    return f"tx-arlington-{office_key}"


def _arlington_row(name, office_key, office, extra=None):
    row = {
        "slug": arlington_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "arlington",
        "place_fips": "4804000",
        "source_url": ARLINGTON_COUNCIL,
        "roster_url": ARLINGTON_COUNCIL,
        "source_name": "City of Arlington City Council",
    }
    if extra:
        row.update(extra)
    return row


def parse_arlington_council(html):
    """Read the mayor and council districts from the official City Council Members page."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r"<h2\b[^>]*list-item-title[^>]*>\s*([\s\S]*?)\s*</h2>\s*([\s\S]*?)(?=<h2\b|City Council Committee|$)",
        text,
        re.I,
    ):
        heading = html_lib.unescape(strip_html(match.group(1))).replace("\xa0", " ")
        heading = re.sub(r"\s+", " ", heading).strip()
        title = html_lib.unescape(strip_html(match.group(2))).replace("\xa0", " ")
        title = re.sub(r"\s+", " ", title).strip()
        mayor = re.fullmatch(r"Mayor\s+(.+)", heading, re.I)
        if mayor or re.match(r"Mayor\b", title, re.I):
            name = official_name(mayor.group(1) if mayor else heading)
            if not name or "mayor" in seen:
                continue
            seen.add("mayor")
            officials.append(_arlington_row(name, "mayor", "Mayor of Arlington", {"scope": "citywide"}))
            continue
        district = re.search(r"District\s+([1-8])", title, re.I)
        if not district:
            continue
        number = int(district.group(1))
        name = official_name(heading)
        if not name or number not in ARLINGTON_DISTRICTS or number in seen:
            continue
        seen.add(number)
        scope = "at-large" if re.search(r"At-Large", title, re.I) or number >= 6 else "district"
        office = f"Arlington City Council, District {number}"
        if scope == "at-large":
            office = f"Arlington City Council, At-Large District {number}"
        officials.append(_arlington_row(
            name,
            f"district-{number}",
            office,
            {"district": number, "scope": scope},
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
    return [arlington_slug("mayor")] + [arlington_slug(f"district-{n}") for n in ARLINGTON_DISTRICTS]


def build(arlington_council_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_arlington_council(arlington_council_html)
    officials = []
    profiles = []
    claims = {}
    skipped = []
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
        jurisdictions_map(["4804000"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "arlington_council_url": ARLINGTON_COUNCIL,
            "arlington_elections_url": ARLINGTON_ELECTIONS,
            "arlington_lookup_url": ARLINGTON_LOOKUP,
            "note": "Published facts are confirmed against official City of Arlington pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to council districts.",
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
    pages = {"arlington-council.html": ARLINGTON_COUNCIL}
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build City of Arlington local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--arlington-council-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        council_html = html["arlington-council.html"]
    else:
        if not args.arlington_council_html:
            parser.error("provide --download or official HTML paths")
        council_html = read_html(args.arlington_council_html)

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[arlington_slug("mayor")] = fetch_text(ARLINGTON_MAYOR)
        except RuntimeError:
            member_pages[arlington_slug("mayor")] = ""
    snapshot, profiles, claims = build(council_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
