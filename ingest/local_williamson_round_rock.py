"""Williamson County / City of Round Rock local officials from official records.

Published names and offices are taken only from official Williamson County and
City of Round Rock pages:
  - https://www.wilcotx.gov/188/Elected-Officials
  - https://www.wilcotx.gov/331/Commissioners-Court
  - https://www.roundrocktexas.gov/city-about-round-rock/city-council/city-council-members/
  - https://www.roundrocktexas.gov/city-about-round-rock/city-council/

The Williamson County CivicPlus host is used only as a fetch fallback when the
canonical wilcotx.gov pages are blocked. Published source URLs stay on the
canonical official hosts.

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-williamson-<office-or-precinct> and /p/tx-round-rock-<office-or-place>.

  python3 ingest/local_williamson_round_rock.py --download
  python3 ingest/local_williamson_round_rock.py --williamson-elected-html PATH --round-rock-members-html PATH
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
    display_name,
    jurisdictions_map,
    normalize_official,
    snapshot_document,
    strip_html,
    write_local_outputs,
)

register_local_hosts(
    "wilcotx.gov",
    "tx-williamsoncounty.civicplus.com",
    "roundrocktexas.gov",
)

SITE = BUILD / "site"
WILLIAMSON_ELECTED = "https://www.wilcotx.gov/188/Elected-Officials"
WILLIAMSON_COURT = "https://www.wilcotx.gov/331/Commissioners-Court"
WILLIAMSON_JUDGE = "https://www.wilcotx.gov/334/County-Judge"
WILLIAMSON_LOOKUP = "https://www.wilcotx.gov/190/Maps"
WILLIAMSON_ELECTIONS = "https://www.wilcotx.gov/elections"
WILLIAMSON_CIVICPLUS = "https://tx-williamsoncounty.civicplus.com"
ROUND_ROCK_MEMBERS = "https://www.roundrocktexas.gov/city-about-round-rock/city-council/city-council-members/"
ROUND_ROCK_COUNCIL = "https://www.roundrocktexas.gov/city-about-round-rock/city-council/"
ROUND_ROCK_ELECTIONS = "https://www.roundrocktexas.gov/city-departments/administration/city-clerk/elections-elecciones/"
ROUND_ROCK_LOOKUP = "https://www.roundrocktexas.gov/city-about-round-rock/city-council/"

WILLIAMSON_PRECINCTS = list(range(1, 5))
ROUND_ROCK_PLACES = list(range(1, 7))
WILLIAMSON_COUNTYWIDE = {
    "County Judge": ("county-judge", "Williamson County Judge"),
    "District Attorney": ("district-attorney", "Williamson County District Attorney"),
    "County Attorney": ("county-attorney", "Williamson County Attorney"),
    "District Clerk": ("district-clerk", "Williamson County District Clerk"),
    "County Clerk": ("county-clerk", "Williamson County Clerk"),
    "Sheriff": ("sheriff", "Williamson County Sheriff"),
    "Tax Assessor-Collector": ("tax-assessor-collector", "Williamson County Tax Assessor-Collector"),
    "County Treasurer": ("treasurer", "Williamson County Treasurer"),
}


def page_text(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    text = re.sub(r"<script[\s\S]*?</script>", " ", text, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    return strip_html(text)


def official_name(value):
    text = html_lib.unescape(strip_html(value)).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip(" ,")
    text = re.sub(r"^(?:Honorable|Hon\.)\s+", "", text, flags=re.I)
    text = re.sub(r"^(?:Judge|Sheriff|Mayor)\s+", "", text, flags=re.I)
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
    elif text:
        text = display_name(text) if text.isupper() or text.islower() else text
    return text.strip(" ,")


def williamson_slug(office_key):
    return f"tx-williamson-{office_key}"


def round_rock_slug(office_key):
    return f"tx-round-rock-{office_key}"


def _canonical_williamson_url(path, fallback):
    if not path:
        return fallback
    rewritten = str(path)
    rewritten = rewritten.replace("https://tx-williamsoncounty.civicplus.com", "https://www.wilcotx.gov")
    rewritten = rewritten.replace("http://tx-williamsoncounty.civicplus.com", "https://www.wilcotx.gov")
    rewritten = rewritten.replace("https://wilcotx.gov", "https://www.wilcotx.gov")
    if rewritten.startswith("https://"):
        return rewritten if official_local_host(rewritten) else fallback
    if rewritten.startswith("/"):
        url = "https://www.wilcotx.gov" + rewritten
        return url if official_local_host(url) else fallback
    return fallback


def _canonical_round_rock_url(path, fallback):
    if not path:
        return fallback
    rewritten = str(path).replace("https://roundrocktexas.gov", "https://www.roundrocktexas.gov")
    if rewritten.startswith("https://"):
        return rewritten if official_local_host(rewritten) else fallback
    if rewritten.startswith("/"):
        url = "https://www.roundrocktexas.gov" + rewritten
        return url if official_local_host(url) else fallback
    return fallback


def _williamson_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": williamson_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "williamson",
        "county_fips": "48491",
        "source_url": source_url,
        "roster_url": WILLIAMSON_ELECTED,
        "source_name": "Williamson County Elected Officials",
    }
    if extra:
        row.update(extra)
    return row


def parse_williamson_elected(html):
    """Read Commissioners Court and core countywide elected officials from the official table."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r"<tr>\s*<td>\s*(?:<a\b[^>]*href=\"([^\"]+)\"[^>]*>)?\s*([^<]+?)\s*(?:</a>)?\s*</td>\s*"
        r"<td>\s*([^<]+?)\s*</td>",
        text,
        re.I,
    ):
        href = match.group(1) or ""
        office_cell = html_lib.unescape(strip_html(match.group(2))).replace("\xa0", " ")
        office_cell = re.sub(r"\s+", " ", office_cell).strip()
        name = official_name(match.group(3))
        if not name or len(name.split()) < 2:
            continue
        source_url = _canonical_williamson_url(href, WILLIAMSON_ELECTED)
        commissioner = re.fullmatch(r"Commissioner Precinct\s+([1-4])", office_cell, re.I)
        if commissioner:
            number = int(commissioner.group(1))
            if number not in WILLIAMSON_PRECINCTS or number in seen:
                continue
            seen.add(number)
            officials.append(_williamson_row(
                name,
                f"commissioner-{number}",
                f"Williamson County Commissioner, Precinct {number}",
                source_url,
                {"precinct": number, "scope": "precinct"},
            ))
            continue
        mapped = WILLIAMSON_COUNTYWIDE.get(office_cell)
        if not mapped:
            continue
        key, office = mapped
        if key in seen:
            continue
        seen.add(key)
        officials.append(_williamson_row(name, key, office, source_url, {"scope": "countywide"}))
    return officials


def parse_williamson_court(html):
    """Read the County Judge and precinct commissioners from the official Commissioners Court page."""
    text = page_text(html)
    officials = []
    seen = set()
    judge = re.search(
        r"County Judge\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\"\-]+(?:\s+[A-ZÁÉÍÓÚÑ]\.)?(?:\s+[A-ZÁÉÍÓÚÑ\"'][A-Za-zÁÉÍÓÚÑáéíóúñ.'\"\-]+)+?)(?=,| Bottom| Top| Phone| Commissioner| If|$)",
        text,
    )
    if judge:
        name = official_name(judge.group(1))
        if name and "county-judge" not in seen:
            seen.add("county-judge")
            officials.append(_williamson_row(
                name,
                "county-judge",
                "Williamson County Judge",
                WILLIAMSON_COURT,
                {"scope": "countywide", "roster_url": WILLIAMSON_COURT, "source_name": "Williamson County Commissioners Court"},
            ))
    for match in re.finditer(
        r"Commissioner Pct\.\s+([1-4])\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ]\.)?(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+?)(?=,| Bottom| Top| Phone| Commissioner| If|$)",
        text,
    ):
        number = int(match.group(1))
        name = official_name(match.group(2))
        if not name or number not in WILLIAMSON_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append(_williamson_row(
            name,
            f"commissioner-{number}",
            f"Williamson County Commissioner, Precinct {number}",
            WILLIAMSON_COURT,
            {
                "precinct": number,
                "scope": "precinct",
                "roster_url": WILLIAMSON_COURT,
                "source_name": "Williamson County Commissioners Court",
            },
        ))
    return officials


def _round_rock_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": round_rock_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "round-rock",
        "place_fips": "4863500",
        "source_url": source_url,
        "roster_url": ROUND_ROCK_MEMBERS,
        "source_name": "City of Round Rock City Council",
    }
    if extra:
        row.update(extra)
    return row


def parse_round_rock_council(html, roster_url=None):
    """Read the mayor and at-large council places from official City Council headings."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    roster = roster_url or ROUND_ROCK_MEMBERS
    for match in re.finditer(
        r"<h3[^>]*>\s*([\s\S]*?)\s*</h3>",
        text,
        re.I,
    ):
        heading = html_lib.unescape(strip_html(match.group(1))).replace("\xa0", " ")
        heading = re.sub(r"\s+", " ", heading).strip()
        mayor = re.fullmatch(r"Mayor\s+(.+)", heading, re.I)
        if mayor:
            name = official_name(mayor.group(1))
            if not name or "mayor" in seen:
                continue
            seen.add("mayor")
            officials.append(_round_rock_row(
                name,
                "mayor",
                "Mayor of Round Rock",
                roster,
                {"scope": "citywide", "roster_url": roster},
            ))
            continue
        place = re.fullmatch(
            r"(.+?),\s*Place\s+([1-6])(?:,\s*Mayor Pro Tem)?",
            heading,
            re.I,
        )
        if not place:
            continue
        name = official_name(place.group(1))
        number = int(place.group(2))
        if not name or number not in ROUND_ROCK_PLACES or number in seen:
            continue
        seen.add(number)
        office = f"Round Rock City Council, Place {number}"
        if re.search(r"Mayor Pro Tem", heading, re.I):
            office = f"Round Rock City Council, Mayor Pro Tem, Place {number}"
        officials.append(_round_rock_row(
            name,
            f"place-{number}",
            office,
            roster,
            {"position": number, "scope": "place", "roster_url": roster},
        ))
    return officials


def build_official(row, member_html, retrieved_at):
    extra = {}
    if row.get("county_fips"):
        extra["fips"] = row["county_fips"]
    elif row.get("place_fips"):
        extra["fips"] = row["place_fips"]
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def _civicplus_fallback(url):
    text = str(url or "")
    if "wilcotx.gov" not in text:
        return ""
    return (
        text.replace("https://www.wilcotx.gov", WILLIAMSON_CIVICPLUS)
        .replace("https://wilcotx.gov", WILLIAMSON_CIVICPLUS)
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
    for key, _office in WILLIAMSON_COUNTYWIDE.values():
        if key == "county-judge" or key in seen:
            continue
        seen.add(key)
        countywide.append(williamson_slug(key))
    return (
        [round_rock_slug("mayor")]
        + [round_rock_slug(f"place-{n}") for n in ROUND_ROCK_PLACES]
        + [williamson_slug("county-judge")]
        + [williamson_slug(f"commissioner-{n}") for n in WILLIAMSON_PRECINCTS]
        + countywide
    )


def build(
    williamson_elected_html,
    round_rock_members_html,
    williamson_court_html="",
    round_rock_council_html="",
    member_pages=None,
    retrieved_at=None,
):
    retrieved_at = retrieved_at or now_iso()
    directory = parse_williamson_elected(williamson_elected_html)
    court = parse_williamson_court(williamson_court_html)
    by_slug = {}
    for row in court + directory:
        by_slug[row["slug"]] = row
    city = parse_round_rock_council(round_rock_members_html, ROUND_ROCK_MEMBERS)
    city_by_slug = {row["slug"]: row for row in city}
    if len(city_by_slug) < 7:
        for row in parse_round_rock_council(round_rock_council_html, ROUND_ROCK_COUNCIL):
            city_by_slug.setdefault(row["slug"], row)
    rows = list(by_slug.values()) + list(city_by_slug.values())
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
        jurisdictions_map(["48491", "4863500"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "williamson_elected_url": WILLIAMSON_ELECTED,
            "williamson_court_url": WILLIAMSON_COURT,
            "williamson_elections_url": WILLIAMSON_ELECTIONS,
            "williamson_lookup_url": WILLIAMSON_LOOKUP,
            "round_rock_members_url": ROUND_ROCK_MEMBERS,
            "round_rock_council_url": ROUND_ROCK_COUNCIL,
            "round_rock_elections_url": ROUND_ROCK_ELECTIONS,
            "round_rock_lookup_url": ROUND_ROCK_LOOKUP,
            "note": "Published facts are confirmed against official Williamson County and City of Round Rock pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts. Round Rock City Council places are elected at large.",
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
        "williamson-elected.html": WILLIAMSON_ELECTED,
        "williamson-court.html": WILLIAMSON_COURT,
        "round-rock-members.html": ROUND_ROCK_MEMBERS,
        "round-rock-council.html": ROUND_ROCK_COUNCIL,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Williamson County and Round Rock local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--williamson-elected-html")
    parser.add_argument("--williamson-court-html")
    parser.add_argument("--round-rock-members-html")
    parser.add_argument("--round-rock-council-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        williamson_elected_html = html["williamson-elected.html"]
        williamson_court_html = html["williamson-court.html"]
        round_rock_members_html = html["round-rock-members.html"]
        round_rock_council_html = html["round-rock-council.html"]
    else:
        if not args.williamson_elected_html or not args.round_rock_members_html:
            parser.error("provide --download or official HTML paths")
        williamson_elected_html = read_html(args.williamson_elected_html)
        williamson_court_html = read_html(args.williamson_court_html) if args.williamson_court_html else ""
        round_rock_members_html = read_html(args.round_rock_members_html)
        round_rock_council_html = read_html(args.round_rock_council_html) if args.round_rock_council_html else ""

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[williamson_slug("county-judge")] = fetch_text(WILLIAMSON_JUDGE)
        except RuntimeError:
            member_pages[williamson_slug("county-judge")] = ""
        try:
            member_pages[round_rock_slug("mayor")] = fetch_text(ROUND_ROCK_MEMBERS)
        except RuntimeError:
            member_pages[round_rock_slug("mayor")] = ""
    snapshot, profiles, claims = build(
        williamson_elected_html,
        round_rock_members_html,
        williamson_court_html,
        round_rock_council_html,
        member_pages,
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
