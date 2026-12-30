"""Webb County local officials from official records.

Published names and offices are taken only from official Webb County pages:
  - https://www.webbcountytx.gov/

The Webb County CivicPlus host is used only as a fetch fallback when the
canonical webbcountytx.gov pages are blocked. Published source URLs stay on
the canonical official host.

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-webb-<office-or-precinct>.

  python3 ingest/local_webb.py --download
  python3 ingest/local_webb.py --webb-home-html PATH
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

register_local_hosts("webbcountytx.gov", "tx-webbcounty.civicplus.com")

SITE = BUILD / "site"
WEBB_HOME = "https://www.webbcountytx.gov/"
WEBB_JUDGE = "https://www.webbcountytx.gov/179/Webb-County-Judge"
WEBB_LOOKUP = "https://www.webbcountytx.gov/"
WEBB_ELECTIONS = "https://www.webbcountytx.gov/291/Elections"
WEBB_CIVICPLUS = "https://tx-webbcounty.civicplus.com"

WEBB_PRECINCTS = list(range(1, 5))


def official_name(value):
    text = html_lib.unescape(strip_html(value)).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip(" ,")
    text = re.sub(r"^(?:Honorable|Hon\.)\s+", "", text, flags=re.I)
    if text.isupper() or text.islower():
        parts = []
        for token in text.split():
            quote = ""
            core = token
            if len(token) >= 2 and token[0] in "\"'" and token[-1] in "\"'":
                quote = token[0]
                core = token[1:-1]
            if re.fullmatch(r"[A-Za-z]\.", core):
                capped = core.upper()
            else:
                capped = "-".join(piece[:1].upper() + piece[1:].lower() for piece in core.split("-") if piece)
            parts.append(f"{quote}{capped}{quote}" if quote else capped)
        text = " ".join(parts)
    return text.strip(" ,")


def webb_slug(office_key):
    return f"tx-webb-{office_key}"


def _webb_row(name, office_key, office, extra=None):
    row = {
        "slug": webb_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "webb",
        "county_fips": "48479",
        "source_url": WEBB_HOME,
        "roster_url": WEBB_HOME,
        "source_name": "Webb County",
    }
    if extra:
        row.update(extra)
    return row


def parse_webb_home(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    text = re.sub(r"<script[\s\S]*?</script>", " ", text, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    text = html_lib.unescape(strip_html(text)).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text)
    officials = []
    seen = set()
    judge = re.search(
        r"Court Members\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][A-Za-z.'\-]+)+)\s+Webb County Judge",
        text,
    )
    if judge:
        name = official_name(judge.group(1))
        if name:
            seen.add("county-judge")
            officials.append(_webb_row(name, "county-judge", "Webb County Judge", {"scope": "countywide"}))
    court_text = text
    marker = re.search(r"Webb County Judge", text)
    if marker:
        court_text = text[marker.end():]
    for match in re.finditer(
        r"((?:[A-Z][A-Za-z.'\-]+|\"[^\"]+\")(?:\s+(?:[A-Z][A-Za-z.'\-]+|\"[^\"]+\"))+)\s+Commissioner Precinct ([1-4])",
        court_text,
    ):
        name = official_name(match.group(1))
        number = int(match.group(2))
        if not name or "Judge" in name or number not in WEBB_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append(_webb_row(
            name,
            f"commissioner-{number}",
            f"Webb County Commissioner, Precinct {number}",
            {"precinct": number, "scope": "precinct"},
        ))
    return officials


def build_official(row, member_html, retrieved_at):
    extra = {"fips": row["county_fips"]} if row.get("county_fips") else {}
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def _civicplus_fallback(url):
    text = str(url or "")
    if "webbcountytx.gov" not in text:
        return ""
    return (
        text.replace("https://www.webbcountytx.gov", WEBB_CIVICPLUS)
        .replace("https://webbcountytx.gov", WEBB_CIVICPLUS)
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
    return [webb_slug("county-judge")] + [webb_slug(f"commissioner-{n}") for n in WEBB_PRECINCTS]


def build(webb_home_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = parse_webb_home(webb_home_html)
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
        jurisdictions_map(["48479"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "webb_home_url": WEBB_HOME,
            "webb_elections_url": WEBB_ELECTIONS,
            "webb_lookup_url": WEBB_LOOKUP,
            "note": "Published facts are confirmed against official Webb County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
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
    pages = {"webb-home.html": WEBB_HOME}
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Webb County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--webb-home-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        home_html = html["webb-home.html"]
    else:
        if not args.webb_home_html:
            parser.error("provide --download or official HTML paths")
        home_html = read_html(args.webb_home_html)

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[webb_slug("county-judge")] = fetch_text(WEBB_JUDGE)
        except RuntimeError:
            member_pages[webb_slug("county-judge")] = ""
    snapshot, profiles, claims = build(home_html, member_pages)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
