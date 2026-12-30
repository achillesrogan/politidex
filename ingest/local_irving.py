"""City of Irving local officials from official records.

Published names and offices are taken only from official City of Irving pages:
  - https://www.irvingtx.gov/mayor-council

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-irving-<office-or-district>.

  python3 ingest/local_irving.py --download
  python3 ingest/local_irving.py --irving-council-html PATH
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

register_local_hosts("irvingtx.gov")

SITE = BUILD / "site"
IRVING_COUNCIL = "https://www.irvingtx.gov/mayor-council"
IRVING_LOOKUP = "https://www.irvingtx.gov/mayor-council"
IRVING_ELECTIONS = "https://www.irvingtx.gov/elections"

IRVING_DISTRICTS = list(range(1, 9))
IRVING_AT_LARGE = {2, 8}


def official_name(value):
    text = html_lib.unescape(strip_html(value)).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip(" ,")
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


def irving_slug(office_key):
    return f"tx-irving-{office_key}"


def _irving_row(name, office_key, office, extra=None):
    row = {
        "slug": irving_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "irving",
        "place_fips": "4837000",
        "source_url": IRVING_COUNCIL,
        "roster_url": IRVING_COUNCIL,
        "source_name": "City of Irving Mayor and City Council",
    }
    if extra:
        row.update(extra)
    return row


def parse_irving_council(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    text = re.sub(r"<script[\s\S]*?</script>", " ", text, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    officials = []
    seen = set()
    for match in re.finditer(
        r"<h3\b[^>]*>\s*([\s\S]*?)\s*</h3>\s*<h5\b[^>]*>\s*([\s\S]*?)\s*</h5>",
        text,
        re.I,
    ):
        raw_name = official_name(match.group(1))
        parts = raw_name.split()
        name = " ".join(parts[-2:]) if len(parts) > 4 else raw_name
        title = html_lib.unescape(strip_html(match.group(2))).replace("\xa0", " ")
        title = re.sub(r"\s+", " ", title).strip()
        if not name or "@" in name or re.search(r"\d{3}", name) or len(name.split()) > 4 or "{" in name:
            continue
        if re.fullmatch(r"Mayor \(at-large\)", title, re.I):
            if "mayor" not in seen:
                seen.add("mayor")
                officials.append(_irving_row(name, "mayor", "Mayor of Irving", {"scope": "citywide"}))
            continue
        district = re.search(r"District\s+([1-8])", title, re.I)
        if not district:
            continue
        number = int(district.group(1))
        if number not in IRVING_DISTRICTS or number in seen:
            continue
        seen.add(number)
        scope = "at-large" if number in IRVING_AT_LARGE or re.search(r"at-large", title, re.I) else "district"
        office = f"Irving City Council, District {number}"
        if scope == "at-large":
            office = f"Irving City Council, At-Large District {number}"
        officials.append(_irving_row(name, f"district-{number}", office, {"district": number, "scope": scope}))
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
    return [irving_slug("mayor")] + [irving_slug(f"district-{n}") for n in IRVING_DISTRICTS]


def build(irving_council_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_irving_council(irving_council_html)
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
        jurisdictions_map(["4837000"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "irving_council_url": IRVING_COUNCIL,
            "irving_elections_url": IRVING_ELECTIONS,
            "irving_lookup_url": IRVING_LOOKUP,
            "note": "Published facts are confirmed against official City of Irving pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to council districts.",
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
    pages = {"irving-council.html": IRVING_COUNCIL}
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build City of Irving local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--irving-council-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        council_html = html["irving-council.html"]
    else:
        if not args.irving_council_html:
            parser.error("provide --download or official HTML paths")
        council_html = read_html(args.irving_council_html)

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[irving_slug("mayor")] = fetch_text(IRVING_COUNCIL)
        except RuntimeError:
            member_pages[irving_slug("mayor")] = ""
    snapshot, profiles, claims = build(council_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
