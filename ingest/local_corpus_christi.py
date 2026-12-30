"""City of Corpus Christi local officials from official records.

Published names and offices are taken only from official City of Corpus Christi pages:
  - https://www.corpuschristitx.gov/our-government/mayor-and-council/council-members/
  - https://www.corpuschristitx.gov/our-government/mayor-and-council/mayor-s-office/

The former cctexas.com host redirects to corpuschristitx.gov. Published source
URLs stay on the canonical official host.

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-corpus-christi-<office-or-district>.

  python3 ingest/local_corpus_christi.py --download
  python3 ingest/local_corpus_christi.py --corpus-council-html PATH --corpus-mayor-html PATH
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

register_local_hosts("corpuschristitx.gov", "cctexas.com")

SITE = BUILD / "site"
CORPUS_COUNCIL = "https://www.corpuschristitx.gov/our-government/mayor-and-council/council-members/"
CORPUS_MAYOR = "https://www.corpuschristitx.gov/our-government/mayor-and-council/mayor-s-office/"
CORPUS_LOOKUP = "https://www.corpuschristitx.gov/our-government/mayor-and-council/"
CORPUS_ELECTIONS = "https://www.corpuschristitx.gov/department-directory/city-secretary/elections/"

CORPUS_DISTRICTS = list(range(1, 6))
CORPUS_AT_LARGE = 3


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


def corpus_slug(office_key):
    return f"tx-corpus-christi-{office_key}"


def _corpus_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": corpus_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "corpus-christi",
        "place_fips": "4817000",
        "source_url": source_url,
        "roster_url": CORPUS_COUNCIL,
        "source_name": "City of Corpus Christi City Council",
    }
    if extra:
        row.update(extra)
    return row


def parse_corpus_council(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen_districts = set()
    at_large = []
    for match in re.finditer(
        r'<p class="heading sm c1-heading " >\s*([\s\S]*?)\s*</p>\s*<p class="secondary-heading c1-secondary-heading " >\s*([\s\S]*?)\s*</p>',
        text,
        re.I,
    ):
        name = official_name(match.group(1))
        title = html_lib.unescape(strip_html(match.group(2))).replace("\xa0", " ")
        title = re.sub(r"\s+", " ", title).strip()
        if not name or len(name.split()) < 2:
            continue
        district = re.fullmatch(r"District\s+([1-5])", title, re.I)
        if district:
            number = int(district.group(1))
            if number not in CORPUS_DISTRICTS or number in seen_districts:
                continue
            seen_districts.add(number)
            officials.append(_corpus_row(
                name,
                f"district-{number}",
                f"Corpus Christi City Council, District {number}",
                CORPUS_COUNCIL,
                {"district": number, "scope": "district"},
            ))
            continue
        if re.fullmatch(r"At-Large", title, re.I):
            at_large.append(name)
    for index, name in enumerate(at_large[:CORPUS_AT_LARGE], 1):
        officials.append(_corpus_row(
            name,
            f"at-large-{index}",
            f"Corpus Christi City Council, At-Large Place {index}",
            CORPUS_COUNCIL,
            {"position": index, "scope": "at-large"},
        ))
    return officials


def parse_corpus_mayor(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(r"<h1\b[^>]*>\s*([\s\S]*?)\s*</h1>", text, re.I)
    if not match:
        return None
    name = official_name(match.group(1))
    if not name or name.lower() in {"mayor's office", "mayor’s office"}:
        return None
    return _corpus_row(
        name,
        "mayor",
        "Mayor of Corpus Christi",
        CORPUS_MAYOR,
        {"scope": "citywide", "roster_url": CORPUS_MAYOR, "source_name": "City of Corpus Christi Mayor"},
    )


def build_official(row, member_html, retrieved_at):
    extra = {"fips": row["place_fips"]} if row.get("place_fips") else {}
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def fetch_text(url):
    candidates = [url]
    if "cctexas.com" in url:
        candidates.append(url.replace("https://www.cctexas.com", "https://www.corpuschristitx.gov").replace("https://cctexas.com", "https://www.corpuschristitx.gov"))
    last_status = 0
    for candidate in candidates:
        status, body = fetch(candidate, timeout=60)
        last_status = status
        if status == 200 and body:
            return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({last_status}): {url}")


def expected_slugs():
    return (
        [corpus_slug("mayor")]
        + [corpus_slug(f"district-{n}") for n in CORPUS_DISTRICTS]
        + [corpus_slug(f"at-large-{n}") for n in range(1, CORPUS_AT_LARGE + 1)]
    )


def build(corpus_council_html, corpus_mayor_html="", member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_corpus_council(corpus_council_html)
    mayor = parse_corpus_mayor(corpus_mayor_html)
    if mayor:
        rows.append(mayor)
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
        jurisdictions_map(["4817000"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "corpus_council_url": CORPUS_COUNCIL,
            "corpus_mayor_url": CORPUS_MAYOR,
            "corpus_elections_url": CORPUS_ELECTIONS,
            "corpus_lookup_url": CORPUS_LOOKUP,
            "note": "Published facts are confirmed against official City of Corpus Christi pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to council districts.",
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
    pages = {
        "corpus-council.html": CORPUS_COUNCIL,
        "corpus-mayor.html": CORPUS_MAYOR,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build City of Corpus Christi local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--corpus-council-html")
    parser.add_argument("--corpus-mayor-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        council_html = html["corpus-council.html"]
        mayor_html = html["corpus-mayor.html"]
    else:
        if not args.corpus_council_html or not args.corpus_mayor_html:
            parser.error("provide --download or official HTML paths")
        council_html = read_html(args.corpus_council_html)
        mayor_html = read_html(args.corpus_mayor_html)

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[corpus_slug("mayor")] = fetch_text(CORPUS_MAYOR)
        except RuntimeError:
            member_pages[corpus_slug("mayor")] = ""
    snapshot, profiles, claims = build(council_html, mayor_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
