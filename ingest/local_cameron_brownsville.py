"""Cameron County / City of Brownsville local officials from official records.

Published names and offices are taken only from official Cameron County and
City of Brownsville pages:
  - https://www.cameroncountytx.gov/elections/index.php/candidate-information/
  - https://www.cameroncountytx.gov/directory/
  - https://www.cameroncountytx.gov/county-commissioners/
  - https://www.cameroncountytx.gov/districtattorney/meet-the-district-attorney/
  - https://www.brownsvilletx.gov/807/City-Commission
  - https://www.brownsvilletx.gov/2566/Mayor

The City of Brownsville CivicPlus host is used only as a fetch fallback when
the canonical brownsvilletx.gov pages are blocked. Published source URLs stay
on the canonical official hosts.

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-cameron-<office-or-precinct> and /p/tx-brownsville-<office-or-district>.

  python3 ingest/local_cameron_brownsville.py --download
  python3 ingest/local_cameron_brownsville.py --cameron-elected-html PATH --brownsville-commission-html PATH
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
    "cameroncountytx.gov",
    "brownsvilletx.gov",
    "tx-brownsville.civicplus.com",
)

SITE = BUILD / "site"
CAMERON_ELECTED = "https://www.cameroncountytx.gov/elections/index.php/candidate-information/"
CAMERON_DIRECTORY = "https://www.cameroncountytx.gov/directory/"
CAMERON_COURT = "https://www.cameroncountytx.gov/county-commissioners/"
CAMERON_JUDGE = "https://www.cameroncountytx.gov/county-judge/"
CAMERON_DA = "https://www.cameroncountytx.gov/districtattorney/meet-the-district-attorney/"
CAMERON_LOOKUP = "https://www.cameroncountytx.gov/elections/index.php/maps/"
CAMERON_ELECTIONS = "https://www.cameroncountytx.gov/elections/"
BROWNSVILLE_COMMISSION = "https://www.brownsvilletx.gov/807/City-Commission"
BROWNSVILLE_MAYOR = "https://www.brownsvilletx.gov/2566/Mayor"
BROWNSVILLE_ELECTIONS = "https://www.brownsvilletx.gov/2458/Elections-Resources"
BROWNSVILLE_LOOKUP = "https://www.brownsvilletx.gov/808/Electoral-District-Map"
BROWNSVILLE_CIVICPLUS = "https://tx-brownsville.civicplus.com"

CAMERON_PRECINCTS = list(range(1, 5))
BROWNSVILLE_DISTRICTS = list(range(1, 5))
BROWNSVILLE_AT_LARGE = ["a", "b"]
CAMERON_COUNTYWIDE = {
    "County Judge": ("county-judge", "Cameron County Judge"),
    "County Attorney": ("county-attorney", "Cameron County Attorney"),
    "District Attorney": ("district-attorney", "Cameron County District Attorney"),
    "District Clerk": ("district-clerk", "Cameron County District Clerk"),
    "County Clerk": ("county-clerk", "Cameron County Clerk"),
    "Sheriff": ("sheriff", "Cameron County Sheriff"),
    "Sheriff's Office": ("sheriff", "Cameron County Sheriff"),
    "Sheriff’s Office": ("sheriff", "Cameron County Sheriff"),
    "Tax Assessor-Collector": ("tax-assessor-collector", "Cameron County Tax Assessor-Collector"),
    "Tax Assessor": ("tax-assessor-collector", "Cameron County Tax Assessor-Collector"),
    "County Treasurer": ("treasurer", "Cameron County Treasurer"),
    "Treasurer": ("treasurer", "Cameron County Treasurer"),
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
    return text.strip(" ,")


def cameron_slug(office_key):
    return f"tx-cameron-{office_key}"


def brownsville_slug(office_key):
    return f"tx-brownsville-{office_key}"


def _canonical_cameron_url(path, fallback):
    if not path or path == "#":
        return fallback
    rewritten = str(path)
    rewritten = rewritten.replace("https://cameroncountytx.gov", "https://www.cameroncountytx.gov")
    rewritten = rewritten.replace("http://cameroncountytx.gov", "https://www.cameroncountytx.gov")
    rewritten = rewritten.replace("http://www.cameroncountytx.gov", "https://www.cameroncountytx.gov")
    if "cameroncountyda.com" in rewritten or "co.cameron.tx.us" in rewritten or "county-attorney" in rewritten:
        return fallback
    if rewritten.startswith("https://"):
        return rewritten if official_local_host(rewritten) else fallback
    if rewritten.startswith("/"):
        url = "https://www.cameroncountytx.gov" + rewritten
        return url if official_local_host(url) else fallback
    return fallback


def _canonical_brownsville_url(path, fallback):
    if not path:
        return fallback
    rewritten = str(path)
    rewritten = rewritten.replace("https://tx-brownsville.civicplus.com", "https://www.brownsvilletx.gov")
    rewritten = rewritten.replace("http://tx-brownsville.civicplus.com", "https://www.brownsvilletx.gov")
    rewritten = rewritten.replace("https://brownsvilletx.gov", "https://www.brownsvilletx.gov")
    if rewritten.startswith("https://"):
        return rewritten if official_local_host(rewritten) else fallback
    if rewritten.startswith("/"):
        url = "https://www.brownsvilletx.gov" + rewritten
        return url if official_local_host(url) else fallback
    return fallback


def _cameron_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": cameron_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "cameron",
        "county_fips": "48061",
        "source_url": source_url,
        "roster_url": CAMERON_ELECTED,
        "source_name": "Cameron County Elected Officials",
    }
    if extra:
        row.update(extra)
    return row


def _cameron_office_from_label(label):
    text = html_lib.unescape(strip_html(label)).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip()
    commissioner = re.fullmatch(r"(?:County )?Commissioner(?: Precinct| Pct\.?)?\s+([1-4])", text, re.I)
    if commissioner:
        return ("commissioner", int(commissioner.group(1)))
    mapped = CAMERON_COUNTYWIDE.get(text)
    if mapped:
        return ("countywide", mapped)
    if re.fullmatch(r"Precinct\s+#?([1-4])\s+Commissioner", text, re.I):
        return ("commissioner", int(re.search(r"([1-4])", text).group(1)))
    return None


def _cameron_table_rows(html):
    rows = []
    for block in re.findall(r"<tr\b[^>]*>([\s\S]*?)</tr>", re.sub(r"<!--[\s\S]*?-->", " ", str(html or "")), re.I):
        cells = re.findall(r"<td\b[^>]*>([\s\S]*?)</td>", block, re.I)
        if len(cells) < 2:
            continue
        href_match = re.search(r'href="([^"]+)"', cells[0], re.I)
        href = href_match.group(1) if href_match else ""
        english = re.search(r'<a\b[^>]*(?:id="en"|class="lang link")[^>]*>\s*([^<]+?)\s*</a>', cells[0], re.I)
        label = english.group(1) if english else cells[0]
        rows.append((href, label, cells[1]))
    return rows


def parse_cameron_elected(html, roster_url=None, source_name=None):
    """Read Commissioners Court and core countywide elected officials from an official county table."""
    officials = []
    seen = set()
    roster = roster_url or CAMERON_ELECTED
    source = source_name or "Cameron County Elected Officials"
    for href, label, name_cell in _cameron_table_rows(html):
        name = official_name(name_cell)
        parsed = _cameron_office_from_label(label)
        if not parsed or not name or len(name.split()) < 2:
            continue
        source_url = _canonical_cameron_url(href, roster)
        kind, payload = parsed
        extra = {"roster_url": roster, "source_name": source}
        if kind == "commissioner":
            number = payload
            if number not in CAMERON_PRECINCTS or number in seen:
                continue
            seen.add(number)
            officials.append(_cameron_row(
                name,
                f"commissioner-{number}",
                f"Cameron County Commissioner, Precinct {number}",
                source_url,
                {**extra, "precinct": number, "scope": "precinct"},
            ))
            continue
        key, office = payload
        if key in seen:
            continue
        seen.add(key)
        officials.append(_cameron_row(name, key, office, source_url, {**extra, "scope": "countywide"}))
    return officials


def parse_cameron_directory(html):
    """Read elected county offices from the official county directory table."""
    return parse_cameron_elected(html, CAMERON_DIRECTORY, "Cameron County Directory")


def parse_cameron_court(html):
    """Read Commissioners Court listings from the official commissioners page menu."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    judge = re.search(
        r"County Judge,\s*([^<]+)",
        text,
        re.I,
    )
    if judge:
        name = official_name(judge.group(1))
        if name:
            seen.add("county-judge")
            officials.append(_cameron_row(
                name,
                "county-judge",
                "Cameron County Judge",
                CAMERON_COURT,
                {"scope": "countywide", "roster_url": CAMERON_COURT, "source_name": "Cameron County Commissioners Court"},
            ))
    for match in re.finditer(
        r"Commissioner Pct\.\s*([1-4]),\s*([^<]+)",
        text,
        re.I,
    ):
        number = int(match.group(1))
        name = official_name(match.group(2))
        if not name or number not in CAMERON_PRECINCTS or number in seen:
            continue
        seen.add(number)
        officials.append(_cameron_row(
            name,
            f"commissioner-{number}",
            f"Cameron County Commissioner, Precinct {number}",
            CAMERON_COURT,
            {
                "precinct": number,
                "scope": "precinct",
                "roster_url": CAMERON_COURT,
                "source_name": "Cameron County Commissioners Court",
            },
        ))
    return officials


def parse_cameron_da(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(
        r"Cameron County District Attorney\s+([^<]+)",
        text,
        re.I,
    )
    if not match:
        match = re.search(
            r"([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ]\.)?(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+)+)\s+took office[\s\S]{0,80}District Attorney",
            page_text(text),
        )
    if not match:
        return None
    name = official_name(match.group(1))
    if not name or len(name.split()) < 2:
        return None
    return _cameron_row(
        name,
        "district-attorney",
        "Cameron County District Attorney",
        CAMERON_DA,
        {"scope": "countywide", "roster_url": CAMERON_DA, "source_name": "Cameron County District Attorney"},
    )


def _brownsville_row(name, office_key, office, source_url, extra=None):
    row = {
        "slug": brownsville_slug(office_key),
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": "brownsville",
        "place_fips": "4810768",
        "source_url": source_url,
        "roster_url": BROWNSVILLE_COMMISSION,
        "source_name": "City of Brownsville City Commission",
    }
    if extra:
        row.update(extra)
    return row


def parse_brownsville_commission(html):
    """Read the mayor and city commissioners from the official City Commission directory."""
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    officials = []
    seen = set()
    for match in re.finditer(
        r"<h3[^>]*p-name[^>]*>\s*([\s\S]*?)\s*</h3>\s*"
        r"<div[^>]*p-job-title[^>]*>\s*([\s\S]*?)\s*</div>",
        text,
        re.I,
    ):
        name = official_name(match.group(1))
        title = html_lib.unescape(strip_html(match.group(2))).replace("\xa0", " ")
        title = re.sub(r"\s+", " ", title).strip()
        if not name or not title or len(name.split()) < 2:
            continue
        if re.fullmatch(r"Mayor", title, re.I):
            if "mayor" in seen:
                continue
            seen.add("mayor")
            officials.append(_brownsville_row(name, "mayor", "Mayor of Brownsville", BROWNSVILLE_COMMISSION, {"scope": "citywide"}))
            continue
        at_large = re.search(r'At-Large\s+"?([AB])"?', title, re.I)
        if at_large:
            letter = at_large.group(1).lower()
            key = f"at-large-{letter}"
            if letter not in BROWNSVILLE_AT_LARGE or key in seen:
                continue
            seen.add(key)
            officials.append(_brownsville_row(
                name,
                key,
                f'Brownsville City Commissioner, At-Large "{letter.upper()}"',
                BROWNSVILLE_COMMISSION,
                {"position": letter.upper(), "scope": "at-large"},
            ))
            continue
        district = re.search(r"District\s+([1-4])", title, re.I)
        if district:
            number = int(district.group(1))
            if number not in BROWNSVILLE_DISTRICTS or number in seen:
                continue
            seen.add(number)
            officials.append(_brownsville_row(
                name,
                f"district-{number}",
                f"Brownsville City Commissioner, District {number}",
                BROWNSVILLE_COMMISSION,
                {"district": number, "scope": "district"},
            ))
    return officials


def parse_brownsville_mayor(html):
    text = re.sub(r"<!--[\s\S]*?-->", " ", str(html or ""))
    match = re.search(r"<h1[^>]*>\s*(?:Honorable\s+)?Mayor\s+([^<]+?)\s*</h1>", text, re.I)
    if not match:
        match = re.search(r"Honorable Mayor\s+([^|<]+)", page_text(text), re.I)
    if not match:
        return None
    name = official_name(match.group(1))
    if not name:
        return None
    return _brownsville_row(
        name,
        "mayor",
        "Mayor of Brownsville",
        BROWNSVILLE_MAYOR,
        {"scope": "citywide", "roster_url": BROWNSVILLE_MAYOR, "source_name": "City of Brownsville Mayor"},
    )


def build_official(row, member_html, retrieved_at):
    extra = {}
    if row.get("county_fips"):
        extra["fips"] = row["county_fips"]
    elif row.get("place_fips"):
        extra["fips"] = row["place_fips"]
    return normalize_official(row, member_html, retrieved_at, extra=extra)


def _civicplus_fallback(url):
    text = str(url or "")
    if "brownsvilletx.gov" not in text:
        return ""
    return (
        text.replace("https://www.brownsvilletx.gov", BROWNSVILLE_CIVICPLUS)
        .replace("https://brownsvilletx.gov", BROWNSVILLE_CIVICPLUS)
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
    for key, _office in CAMERON_COUNTYWIDE.values():
        if key == "county-judge" or key in seen:
            continue
        seen.add(key)
        countywide.append(cameron_slug(key))
    return (
        [brownsville_slug("mayor")]
        + [brownsville_slug(f"at-large-{letter}") for letter in BROWNSVILLE_AT_LARGE]
        + [brownsville_slug(f"district-{n}") for n in BROWNSVILLE_DISTRICTS]
        + [cameron_slug("county-judge")]
        + [cameron_slug(f"commissioner-{n}") for n in CAMERON_PRECINCTS]
        + countywide
    )


def build(
    cameron_elected_html,
    brownsville_commission_html,
    cameron_directory_html="",
    cameron_court_html="",
    cameron_da_html="",
    brownsville_mayor_html="",
    member_pages=None,
    retrieved_at=None,
):
    retrieved_at = retrieved_at or now_iso()
    elected = parse_cameron_elected(cameron_elected_html)
    directory = parse_cameron_directory(cameron_directory_html)
    court = parse_cameron_court(cameron_court_html)
    by_slug = {}
    for row in court + directory + elected:
        by_slug[row["slug"]] = row
    da = parse_cameron_da(cameron_da_html)
    if da:
        by_slug[da["slug"]] = da
    city = parse_brownsville_commission(brownsville_commission_html)
    if not any(row["slug"] == brownsville_slug("mayor") for row in city):
        mayor = parse_brownsville_mayor(brownsville_mayor_html)
        if mayor:
            city.append(mayor)
    rows = list(by_slug.values()) + city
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
        jurisdictions_map(["48061", "4810768"]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            "cameron_elected_url": CAMERON_ELECTED,
            "cameron_directory_url": CAMERON_DIRECTORY,
            "cameron_court_url": CAMERON_COURT,
            "cameron_elections_url": CAMERON_ELECTIONS,
            "cameron_lookup_url": CAMERON_LOOKUP,
            "brownsville_commission_url": BROWNSVILLE_COMMISSION,
            "brownsville_elections_url": BROWNSVILLE_ELECTIONS,
            "brownsville_lookup_url": BROWNSVILLE_LOOKUP,
            "note": "Published facts are confirmed against official Cameron County and City of Brownsville pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or commission districts.",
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
        "cameron-elected.html": CAMERON_ELECTED,
        "cameron-directory.html": CAMERON_DIRECTORY,
        "cameron-court.html": CAMERON_COURT,
        "cameron-da.html": CAMERON_DA,
        "brownsville-commission.html": BROWNSVILLE_COMMISSION,
        "brownsville-mayor.html": BROWNSVILLE_MAYOR,
    }
    html = {}
    for name, url in pages.items():
        text = fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Cameron County and Brownsville local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--cameron-elected-html")
    parser.add_argument("--cameron-directory-html")
    parser.add_argument("--cameron-court-html")
    parser.add_argument("--cameron-da-html")
    parser.add_argument("--brownsville-commission-html")
    parser.add_argument("--brownsville-mayor-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    if args.download:
        html = download_pages()
        cameron_elected_html = html["cameron-elected.html"]
        cameron_directory_html = html["cameron-directory.html"]
        cameron_court_html = html["cameron-court.html"]
        cameron_da_html = html["cameron-da.html"]
        brownsville_commission_html = html["brownsville-commission.html"]
        brownsville_mayor_html = html["brownsville-mayor.html"]
    else:
        if not args.cameron_elected_html or not args.brownsville_commission_html:
            parser.error("provide --download or official HTML paths")
        cameron_elected_html = read_html(args.cameron_elected_html)
        cameron_directory_html = read_html(args.cameron_directory_html) if args.cameron_directory_html else ""
        cameron_court_html = read_html(args.cameron_court_html) if args.cameron_court_html else ""
        cameron_da_html = read_html(args.cameron_da_html) if args.cameron_da_html else ""
        brownsville_commission_html = read_html(args.brownsville_commission_html)
        brownsville_mayor_html = read_html(args.brownsville_mayor_html) if args.brownsville_mayor_html else ""

    member_pages = {}
    if args.download and not args.skip_member_pages:
        try:
            member_pages[cameron_slug("county-judge")] = fetch_text(CAMERON_JUDGE)
        except RuntimeError:
            member_pages[cameron_slug("county-judge")] = ""
        try:
            member_pages[brownsville_slug("mayor")] = fetch_text(BROWNSVILLE_MAYOR)
        except RuntimeError:
            member_pages[brownsville_slug("mayor")] = ""
    snapshot, profiles, claims = build(
        cameron_elected_html,
        brownsville_commission_html,
        cameron_directory_html,
        cameron_court_html,
        cameron_da_html,
        brownsville_mayor_html,
        member_pages,
    )
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
