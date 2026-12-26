"""Houston / Harris County local pilot: current local officials from official records.

Published names and offices are taken only from official City of Houston and
Harris County pages:
  - https://www.harriscountytx.gov/county-judge-and-commissioners/harris-county-elected-officials
  - https://www.houstontx.gov/mayor/
  - https://www.houstontx.gov/controller/
  - https://www.houstontx.gov/council/

Personal emails, phones, residential or mailing street addresses, and other
PII from those pages are dropped. Output profiles use
/p/tx-harris-<office-or-precinct> and /p/tx-houston-<office-or-district>.

  python3 ingest/local_houston_harris.py --download
  python3 ingest/local_houston_harris.py --harris-html PATH --houston-council-html PATH ...
"""
from __future__ import annotations

import argparse
import hashlib
import html as html_lib
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, fetch, now_iso, write_json
from election_offices import official_local_host

SITE = BUILD / "site"
HARRIS_ELECTED = "https://www.harriscountytx.gov/county-judge-and-commissioners/harris-county-elected-officials"
HARRIS_HOME = "https://www.harriscountytx.gov/"
HARRIS_PRECINCTS = "https://www.harriscountytx.gov/Harris-County-Commissioner-Court-Precincts"
HARRIS_VOTES = "https://www.harrisvotes.com/"
HOUSTON_MAYOR = "https://www.houstontx.gov/mayor/"
HOUSTON_CONTROLLER = "https://www.houstontx.gov/controller/"
HOUSTON_COUNCIL = "https://www.houstontx.gov/council/"
HOUSTON_CITYSEC = "https://www.houstontx.gov/citysec/"
HOUSTON_LOOKUP = "https://www.houstontx.gov/council/whoismycm.html"

PII_KEYS = {
    "email", "phone", "voice", "fax", "address", "mailing_address", "street",
    "city", "zip", "home_address", "residential_address",
}
PHONE_RE = re.compile(r"\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}")
EMAIL_RE = re.compile(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", re.I)

HARRIS_COUNTYWIDE = {
    "County Judge": ("county-judge", "Harris County Judge"),
    "District Attorney": ("district-attorney", "Harris County District Attorney"),
    "County Clerk": ("county-clerk", "Harris County Clerk"),
    "Sheriff": ("sheriff", "Harris County Sheriff"),
    "Tax Assessor-Collector": ("tax-assessor-collector", "Harris County Tax Assessor-Collector"),
}
HOUSTON_DISTRICTS = list("ABCDEFGHIJK")
HOUSTON_AT_LARGE = [1, 2, 3, 4, 5]


def claim_id(*parts):
    return "c_" + hashlib.sha1("|".join(map(str, parts)).encode()).hexdigest()[:14]


def strip_html(value):
    text = html_lib.unescape(re.sub(r"<[^>]+>", " ", str(value or "")))
    return re.sub(r"\s+", " ", text).strip()


def contains_pii(obj):
    blob = json.dumps(obj, ensure_ascii=False) if not isinstance(obj, str) else obj
    if EMAIL_RE.search(blob) or PHONE_RE.search(blob):
        return True
    if isinstance(obj, dict):
        for key, value in obj.items():
            if str(key).lower() in PII_KEYS:
                return True
            if contains_pii(value):
                return True
        return False
    if isinstance(obj, list):
        return any(contains_pii(item) for item in obj)
    lowered = blob.lower()
    for needle in ("p.o. box", "city hall annex", "mailing address", "home address"):
        if needle in lowered:
            return True
    return False


def display_name(value):
    text = strip_html(value)
    if not text:
        return ""
    if text.isupper() or text.islower():
        parts = []
        for token in text.split():
            if re.fullmatch(r"[A-Za-z]\.", token):
                parts.append(token.upper())
            else:
                parts.append("-".join(piece[:1].upper() + piece[1:].lower() for piece in token.split("-")))
        return " ".join(parts)
    return text


def harris_slug(office_key):
    return f"tx-harris-{office_key}"


def houston_slug(office_key):
    return f"tx-houston-{office_key}"


def parse_harris_elected(html):
    """Read Harris County elected officials from the official HCEO listing."""
    text = str(html or "")
    rows = []
    for match in re.finditer(
        r'<div class="HCEOTitle">\s*<span>(.*?)</span>\s*<span>(.*?)</span>',
        text,
        re.S,
    ):
        title = strip_html(match.group(1))
        name = display_name(match.group(2))
        if title and name:
            rows.append({"title": title, "name": name})
    officials = []
    seen_commissioners = set()
    for row in rows:
        title = row["title"]
        name = row["name"]
        if title in HARRIS_COUNTYWIDE:
            key, office = HARRIS_COUNTYWIDE[title]
            officials.append({
                "slug": harris_slug(key),
                "name": name,
                "office": office,
                "office_key": key,
                "jurisdiction": "harris",
                "county_fips": "48201",
                "scope": "countywide",
                "source_url": HARRIS_ELECTED,
                "source_name": "Harris County elected officials",
            })
            continue
        precinct = re.fullmatch(r"Precinct ([1-4])", title)
        if precinct and precinct.group(1) not in seen_commissioners and len(seen_commissioners) < 4:
            number = precinct.group(1)
            seen_commissioners.add(number)
            officials.append({
                "slug": harris_slug(f"commissioner-{number}"),
                "name": name,
                "office": f"Harris County Commissioner, Precinct {number}",
                "office_key": f"commissioner-{number}",
                "jurisdiction": "harris",
                "county_fips": "48201",
                "precinct": int(number),
                "scope": "precinct",
                "source_url": HARRIS_ELECTED,
                "source_name": "Harris County elected officials",
            })
    return officials


def parse_houston_mayor(html):
    text = str(html or "")
    match = re.search(r'<h3[^>]*class="[^"]*pageTitle[^"]*"[^>]*>\s*([^,<]+),\s*Mayor\s*</h3>', text, re.I)
    if not match:
        match = re.search(r"<h3[^>]*>\s*([^,<]+),\s*Mayor\s*</h3>", text, re.I)
    if not match:
        match = re.search(r"Mayor\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)+)\s+serves", strip_html(text))
    if not match:
        return None
    name = display_name(match.group(1))
    if not name:
        return None
    return {
        "slug": houston_slug("mayor"),
        "name": name,
        "office": "Mayor of Houston",
        "office_key": "mayor",
        "jurisdiction": "houston",
        "place_fips": "4835000",
        "scope": "citywide",
        "source_url": HOUSTON_MAYOR,
        "source_name": "City of Houston Mayor's Office",
    }


def parse_houston_controller(html):
    raw = str(html or "")
    match = re.search(r">\s*([A-Z][A-Z .'\-]+),\s*CONTROLLER\s*<", raw)
    if not match:
        match = re.search(r"\b([A-Z][A-Z.'\-]+(?:\s+[A-Z][A-Z.'\-]+)+),\s*CONTROLLER\b", strip_html(raw))
    if not match:
        match = re.search(r"\b([A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)+),\s*Controller\b", strip_html(raw))
    if not match:
        return None
    name = display_name(match.group(1))
    if not name:
        return None
    return {
        "slug": houston_slug("controller"),
        "name": name,
        "office": "City Controller of Houston",
        "office_key": "controller",
        "jurisdiction": "houston",
        "place_fips": "4835000",
        "scope": "citywide",
        "source_url": HOUSTON_CONTROLLER,
        "source_name": "City of Houston Controller's Office",
    }


def parse_houston_council(html):
    text = str(html or "")
    officials = []
    for match in re.finditer(
        r"<h2>\s*(District ([A-K])|At-Large Position ([1-5]))\s*</h2>.*?<strong>\s*([^<]+)\s*</strong>",
        text,
        re.S | re.I,
    ):
        name = display_name(match.group(4))
        if not name:
            continue
        if match.group(2):
            letter = match.group(2).upper()
            officials.append({
                "slug": houston_slug(f"district-{letter.lower()}"),
                "name": name,
                "office": f"Houston City Council, District {letter}",
                "office_key": f"district-{letter.lower()}",
                "jurisdiction": "houston",
                "place_fips": "4835000",
                "district": letter,
                "scope": "district",
                "source_url": f"https://www.houstontx.gov/council/{letter.lower()}/index.html",
                "roster_url": HOUSTON_COUNCIL,
                "source_name": "Houston City Council",
            })
        else:
            position = match.group(3)
            officials.append({
                "slug": houston_slug(f"at-large-{position}"),
                "name": name,
                "office": f"Houston City Council, At-Large Position {position}",
                "office_key": f"at-large-{position}",
                "jurisdiction": "houston",
                "place_fips": "4835000",
                "position": int(position),
                "scope": "at-large",
                "source_url": f"https://www.houstontx.gov/council/{position}/index.html",
                "roster_url": HOUSTON_COUNCIL,
                "source_name": "Houston City Council",
            })
    return officials


def page_confirms(html, name):
    text = strip_html(html).lower()
    last = re.sub(r"[^a-z\s]", " ", str(name or "").lower()).split()
    last = last[-1] if last else ""
    return bool(last) and last in text


def excerpt_for(row):
    return f"{row['name']}; {row['office']}"


def make_claim(text, value, excerpt, source_name, source_url, check, retrieved_at):
    cid = claim_id(text, source_url, json.dumps(check, sort_keys=True))
    return cid, {
        "id": cid,
        "text": text,
        "value": value,
        "excerpt": excerpt,
        "source_name": source_name,
        "source_url": source_url,
        "retrieved_at": retrieved_at,
        "status": "verified",
        "verified_at": retrieved_at,
        "check": check,
    }


def build_official(row, member_html, retrieved_at):
    source_url = row["source_url"]
    if not official_local_host(source_url):
        return None
    if member_html and not page_confirms(member_html, row["name"]):
        source_url = row.get("roster_url") or source_url
        if not official_local_host(source_url):
            return None
    excerpt = excerpt_for(row)
    claims = {}
    cid, claim = make_claim(
        f"{row['name']} is listed as {row['office']} on the official {row['source_name']} page.",
        row["name"],
        excerpt,
        row["source_name"],
        source_url,
        {"kind": "local-official-roster", "slug": row["slug"], "expected": row["name"]},
        retrieved_at,
    )
    claims[cid] = claim
    record = {
        **{k: row[k] for k in row if k not in ("source_name",)},
        "kind": "local-official",
        "state": "TX",
        "claim": cid,
        "retrieved_at": retrieved_at,
        "source_url": source_url,
        "harris_url": HARRIS_HOME,
        "harris_votes_url": HARRIS_VOTES,
        "houston_citysec_url": HOUSTON_CITYSEC,
        "houston_lookup_url": HOUSTON_LOOKUP,
        "harris_precinct_url": HARRIS_PRECINCTS,
    }
    profile = {
        "person": {
            "slug": row["slug"],
            "bioguide": None,
            "name": row["name"],
            "kind": "local-official",
            "chamber": "local",
            "role": row["office"],
            "party": None,
            "state": "TX",
            "stateName": "Texas",
            "district": row.get("district") or row.get("precinct") or row.get("position"),
        },
        "local": record,
        "facts": [
            {"label": "Office", "value": row["office"], "claim": cid},
            {"label": "Name", "value": row["name"], "claim": cid},
        ],
    }
    return record, profile, claims


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status != 200 or not body:
        raise RuntimeError(f"fetch failed ({status}): {url}")
    return body.decode("utf-8", "replace")


def build(harris_html, mayor_html, controller_html, council_html, member_pages=None, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    rows = []
    rows.extend(parse_harris_elected(harris_html))
    mayor = parse_houston_mayor(mayor_html)
    controller = parse_houston_controller(controller_html)
    if mayor:
        rows.append(mayor)
    if controller:
        rows.append(controller)
    rows.extend(parse_houston_council(council_html))
    officials = []
    profiles = []
    claims = {}
    skipped = []
    expected = (
        [harris_slug(key) for key, _office in HARRIS_COUNTYWIDE.values()]
        + [harris_slug(f"commissioner-{n}") for n in (1, 2, 3, 4)]
        + [houston_slug("mayor"), houston_slug("controller")]
        + [houston_slug(f"district-{letter.lower()}") for letter in HOUSTON_DISTRICTS]
        + [houston_slug(f"at-large-{n}") for n in HOUSTON_AT_LARGE]
    )
    by_slug = {row["slug"]: row for row in rows}
    for slug in expected:
        row = by_slug.get(slug)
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
    snapshot = {
        "generated_at": retrieved_at,
        "state": "TX",
        "pilot": "Houston / Harris County",
        "county_fips": "48201",
        "place_fips": "4835000",
        "source_name": "Harris County and City of Houston official pages",
        "harris_elected_url": HARRIS_ELECTED,
        "harris_home_url": HARRIS_HOME,
        "harris_votes_url": HARRIS_VOTES,
        "harris_precinct_url": HARRIS_PRECINCTS,
        "houston_mayor_url": HOUSTON_MAYOR,
        "houston_controller_url": HOUSTON_CONTROLLER,
        "houston_council_url": HOUSTON_COUNCIL,
        "houston_citysec_url": HOUSTON_CITYSEC,
        "houston_lookup_url": HOUSTON_LOOKUP,
        "note": "Published facts are confirmed against official Harris County and City of Houston pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts or council districts.",
        "official_count": len(officials),
        "officials": officials,
        "skipped": skipped,
    }
    if contains_pii(snapshot) or contains_pii(profiles) or contains_pii(claims):
        raise SystemExit("local official snapshot still contains a personal contact field")
    for claim in claims.values():
        if not official_local_host(claim["source_url"]):
            raise SystemExit(f"claim source is not an official local host: {claim['source_url']}")
    return snapshot, profiles, claims


def merge_claims(claims):
    path = SITE / "claims.json"
    doc = json.loads(path.read_text()) if path.exists() else {"claims": {}}
    doc.setdefault("claims", {}).update(claims)
    write_json(path, doc)


def write_profiles(profiles):
    for profile in profiles:
        write_json(SITE / "profiles" / f"{profile['person']['slug']}.json", profile)


def read_html(path):
    return Path(path).read_text(encoding="utf-8", errors="replace")


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Houston and Harris County local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--harris-html")
    parser.add_argument("--houston-mayor-html")
    parser.add_argument("--houston-controller-html")
    parser.add_argument("--houston-council-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster pages only; used by offline tests")
    args = parser.parse_args(argv)

    raw = RAW / "local"
    raw.mkdir(parents=True, exist_ok=True)
    if args.download:
        pages = {
            "harris-elected.html": HARRIS_ELECTED,
            "houston-mayor.html": HOUSTON_MAYOR,
            "houston-controller.html": HOUSTON_CONTROLLER,
            "houston-council.html": HOUSTON_COUNCIL,
        }
        html = {}
        for name, url in pages.items():
            text = fetch_text(url)
            (raw / name).write_text(text, encoding="utf-8")
            html[name] = text
        harris_html = html["harris-elected.html"]
        mayor_html = html["houston-mayor.html"]
        controller_html = html["houston-controller.html"]
        council_html = html["houston-council.html"]
    else:
        if not args.harris_html or not args.houston_council_html or not args.houston_mayor_html or not args.houston_controller_html:
            parser.error("provide --download or official HTML paths")
        harris_html = read_html(args.harris_html)
        mayor_html = read_html(args.houston_mayor_html)
        controller_html = read_html(args.houston_controller_html)
        council_html = read_html(args.houston_council_html)

    member_pages = {}
    if not args.skip_member_pages:
        for letter in HOUSTON_DISTRICTS:
            slug = houston_slug(f"district-{letter.lower()}")
            try:
                member_pages[slug] = fetch_text(f"https://www.houstontx.gov/council/{letter.lower()}/index.html")
            except RuntimeError:
                member_pages[slug] = ""
        for position in HOUSTON_AT_LARGE:
            slug = houston_slug(f"at-large-{position}")
            try:
                member_pages[slug] = fetch_text(f"https://www.houstontx.gov/council/{position}/index.html")
            except RuntimeError:
                member_pages[slug] = ""
    snapshot, profiles, claims = build(
        harris_html, mayor_html, controller_html, council_html, member_pages,
    )
    write_json(SITE / "local-officials.json", snapshot)
    merge_claims(claims)
    write_profiles(profiles)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
