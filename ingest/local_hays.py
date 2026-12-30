"""Hays County local officials from official records.

Published names and offices are taken only from official Hays County pages:
  - https://www.hayscountytx.gov/269/Federal-State-County-Elected-Officials
  - https://www.hayscountytx.gov/188/Commissioners-Court-Members

The Hays County CivicPlus host is used only as a fetch fallback when the
canonical hayscountytx.gov pages are blocked. Published source URLs stay on
the canonical official host.

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-hays-<office-or-precinct>.

  python3 ingest/local_hays.py --download
  python3 ingest/local_hays.py --hays-elected-html PATH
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

register_local_hosts("hayscountytx.gov", "tx-hayscounty.civicplus.com")

SITE = BUILD / "site"
HAYS_ELECTED = "https://www.hayscountytx.gov/269/Federal-State-County-Elected-Officials"
HAYS_MEMBERS = "https://www.hayscountytx.gov/188/Commissioners-Court-Members"
HAYS_JUDGE = "https://www.hayscountytx.gov/168/County-Judge"
HAYS_LOOKUP = "https://www.hayscountytx.gov/164/Commissioners-Court"
HAYS_ELECTIONS = "https://www.hayscountytx.gov/27/Elections"
HAYS_CIVICPLUS = "https://tx-hayscounty.civicplus.com"

HAYS_PRECINCTS = list(range(1, 5))
HAYS_COUNTYWIDE = {
    "County Judge": ("county-judge", "Hays County Judge"),
    "District Clerk": ("district-clerk", "Hays County District Clerk"),
    "County Clerk": ("county-clerk", "Hays County Clerk"),
    "Sheriff": ("sheriff", "Hays County Sheriff"),
    "Tax Assessor-Collector": ("tax-assessor-collector", "Hays County Tax Assessor-Collector"),
    "Treasurer": ("treasurer", "Hays County Treasurer"),
    "Criminal District Attorney": ("district-attorney", "Hays County Criminal District Attorney"),
}


def page_text(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    text = re.sub(r"<script[\s\S]*?</script>", " ", text, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    return strip_html(text)


def official_name(value):
    text = html_lib.unescape(strip_html(value)).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip(" ,")
    text = re.sub(r"\s*\([DR]\)\s*-\s*\d{4}\s*\(\d+\)\s*$", "", text)
    text = re.sub(r"^(?:Honorable|Hon\.)\s+", "", text, flags=re.I)
    if text.isupper() or text.islower():
        parts = []
        for token in text.split():
            if re.fullmatch(r"[A-Za-z]\.", token):
                parts.append(token.upper())
            else:
                parts.append("-".join(piece[:1].upper() + piece[1:].lower() for piece in token.split("-") if piece))
        text = " ".join(parts)
    return text.strip(" ,")


def hays_slug(office_key):
    return f"tx-hays-{office_key}"


def _hays_row(name, office_key, office, extra=None):
    row = {
        "slug": hays_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "hays",
        "county_fips": "48209",
        "source_url": HAYS_ELECTED,
        "roster_url": HAYS_ELECTED,
        "source_name": "Hays County Elected Officials",
    }
    if extra:
        row.update(extra)
    return row


def parse_hays_elected(html):
    text = page_text(html)
    officials = []
    seen = set()
    for label, (key, office) in HAYS_COUNTYWIDE.items():
        match = re.search(
            re.escape(label) + r"\s+([A-ZÁÉÍÓÚÑ][^()]{2,80}?)\s*\([DR]\)",
            text,
        )
        if not match:
            continue
        name = official_name(match.group(1))
        if not name or len(name.split()) < 2 or key in seen:
            continue
        seen.add(key)
        officials.append(_hays_row(name, key, office, {"scope": "countywide"}))
    for match in re.finditer(
        r"County Commissioner, Precinct ([1-4])\s+([A-ZÁÉÍÓÚÑ][^()]{2,80}?)\s*\([DR]\)",
        text,
    ):
        number = int(match.group(1))
        name = official_name(match.group(2))
        if not name or number not in HAYS_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append(_hays_row(
            name,
            f"commissioner-{number}",
            f"Hays County Commissioner, Precinct {number}",
            {"precinct": number, "scope": "precinct"},
        ))
    return officials


def build_official(row, member_html, retrieved_at):
    extra = {"fips": row["county_fips"]} if row.get("county_fips") else {}
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def _civicplus_fallback(url):
    text = str(url or "")
    if "hayscountytx.gov" not in text:
        return ""
    return (
        text.replace("https://www.hayscountytx.gov", HAYS_CIVICPLUS)
        .replace("https://hayscountytx.gov", HAYS_CIVICPLUS)
    )


def fetch_text(url):
    candidates = [url]
    fallback = _civicplus_fallback(url)
    if fallback and fallback not in candidates:
        candidates.append(fallback)
    last_status = 0
    for candidate in candidates:
        status, body = fetch(candidate, timeout=60)
        last_status = status
        if status == 200 and body:
            return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({last_status}): {url}")


def expected_slugs():
    countywide = []
    seen = set()
    for key, _office in HAYS_COUNTYWIDE.values():
        if key == "county-judge" or key in seen:
            continue
        seen.add(key)
        countywide.append(hays_slug(key))
    return (
        [hays_slug("county-judge")]
        + [hays_slug(f"commissioner-{n}") for n in HAYS_PRECINCTS]
        + countywide
    )


def build(hays_elected_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_hays_elected(hays_elected_html)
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
        jurisdictions_map(["48209"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "hays_elected_url": HAYS_ELECTED,
            "hays_members_url": HAYS_MEMBERS,
            "hays_elections_url": HAYS_ELECTIONS,
            "hays_lookup_url": HAYS_LOOKUP,
            "note": "Published facts are confirmed against official Hays County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
    pages = {"hays-elected.html": HAYS_ELECTED}
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Hays County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--hays-elected-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        elected_html = html["hays-elected.html"]
    else:
        if not args.hays_elected_html:
            parser.error("provide --download or official HTML paths")
        elected_html = read_html(args.hays_elected_html)

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[hays_slug("county-judge")] = fetch_text(HAYS_JUDGE)
        except RuntimeError:
            member_pages[hays_slug("county-judge")] = ""
    snapshot, profiles, claims = build(elected_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
