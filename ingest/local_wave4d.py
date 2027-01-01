"""Texas Wave 4D local officials from official city and county pages.

Each jurisdiction publishes only names and offices confirmed on its official
roster pages. Personal contact fields are omitted.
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
from local_wave4d_parse import heading_texts, named, uncommented, visible_text

SITE = BUILD / "site"

JURISDICTIONS = {}


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status == 200 and body:
        return body.decode("utf-8", "replace")
    raise RuntimeError(f"fetch failed ({status}): {url}")


def read_html(path):
    return Path(path).read_text(encoding="utf-8", errors="replace")


def _row(spec, name, office_key, office, source_url, extra=None):
    row = {
        "slug": f"tx-{spec['slug']}-{office_key}",
        "name": name,
        "office": office,
        "office_key": office_key,
        "jurisdiction": spec["slug"],
        "source_url": source_url,
        "roster_url": source_url,
        "source_name": spec["source_name"],
    }
    if spec["kind"] == "county":
        row["county_fips"] = spec["fips"]
    else:
        row["place_fips"] = spec["fips"]
    if extra:
        row.update(extra)
    return row


def _build(spec, rows, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    officials, profiles, claims, skipped = [], [], {}, []
    mapped = {row["slug"]: row for row in rows}
    for office_key in spec["office_keys"]:
        slug = f"tx-{spec['slug']}-{office_key}"
        row = mapped.get(slug)
        if not row:
            skipped.append({"slug": slug, "reason": "official roster listing missing"})
            continue
        built = normalize_official(row, None, retrieved_at, extra={"fips": spec["fips"]})
        if not built:
            skipped.append({"slug": slug, "reason": "official confirmation failed"})
            continue
        record, profile, new_claims = built
        officials.append(record)
        profiles.append(profile)
        claims.update(new_claims)
    snapshot = snapshot_document(
        officials,
        jurisdictions_map([spec["fips"]]),
        retrieved_at=retrieved_at,
        skipped=skipped,
        extra={
            "state": "TX",
            f"{spec['slug'].replace('-', '_')}_lookup_url": spec["lookup_url"],
            f"{spec['slug'].replace('-', '_')}_elections_url": spec["elections_url"],
            "note": spec["note"],
        },
    )
    if contains_pii(snapshot) or contains_pii(profiles) or contains_pii(claims):
        raise SystemExit("local official snapshot still contains a personal contact field")
    for claim in claims.values():
        if not official_local_host(claim["source_url"]):
            raise SystemExit(f"claim source is not an official local host: {claim['source_url']}")
    return snapshot, profiles, claims


def _download(spec, raw=None):
    raw = Path(raw or (RAW / "local"))
    raw.mkdir(parents=True, exist_ok=True)
    pages = {}
    for filename, url in spec["pages"]:
        text = fetch_text(url)
        (raw / filename).write_text(text, encoding="utf-8")
        pages[filename] = text
    return pages


def _main(spec, argv=None):
    parser = argparse.ArgumentParser(description=spec["description"])
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--skip-member-pages", action="store_true")
    for filename, _url in spec["pages"]:
        parser.add_argument("--" + filename.replace(".html", "").replace("_", "-") + "-html")
    args = parser.parse_args(argv)
    if args.download:
        pages = _download(spec)
    else:
        pages = {}
        for filename, _url in spec["pages"]:
            flag = filename.replace(".html", "").replace("-", "_") + "_html"
            path = getattr(args, flag)
            if not path:
                parser.error("provide --download or official HTML paths")
            pages[filename] = read_html(path)
    snapshot, profiles, claims = spec["build"](pages, {}, retrieved_at=None)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


def parse_randall(html):
    spec = JURISDICTIONS["randall"]
    officials = []
    html = uncommented(html)
    for raw_name, raw_role in re.findall(r"<a\b[^>]*>\s*([^<]+?)\s*</a>\s*,\s*(County Judge|Precinct\s*[1-4])", html, re.I):
        name = named(raw_name)
        role = official_name(raw_role)
        if not name:
            continue
        if re.fullmatch(r"County Judge", role, re.I):
            officials.append(_row(spec, name, "county-judge", "Randall County Judge", spec["lookup_url"], {"scope": "countywide"}))
            continue
        match = re.fullmatch(r"Precinct\s*([1-4])", role, re.I)
        if not match:
            continue
        number = int(match.group(1))
        officials.append(_row(
            spec,
            name,
            f"commissioner-{number}",
            f"Randall County Commissioner, Precinct {number}",
            spec["lookup_url"],
            {"precinct": number, "scope": "precinct"},
        ))
    return officials


def parse_mesquite(html):
    spec = JURISDICTIONS["mesquite"]
    officials = []
    seen = set()
    for raw in re.findall(r"<a\b[^>]*>([\s\S]*?)</a>", uncommented(html), re.I):
        text = official_name(raw)
        mayor = re.fullmatch(r"(.+?),\s*Mayor", text)
        if mayor and "mayor" not in seen and named(mayor.group(1)):
            seen.add("mayor")
            officials.append(_row(spec, named(mayor.group(1)), "mayor", "Mayor of Mesquite", spec["lookup_url"], {"scope": "citywide"}))
            continue
        district = re.fullmatch(r"(.+?),\s*District\s*([1-6])", text)
        if not district:
            continue
        number = int(district.group(2))
        name = named(district.group(1))
        if not name or number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            spec,
            name,
            f"district-{number}",
            f"Mesquite City Council, District {number}",
            spec["lookup_url"],
            {"district": number, "scope": "district"},
        ))
    return officials


def parse_taylor(html):
    spec = JURISDICTIONS["taylor"]
    text = visible_text(html)
    officials = []
    judge = re.search(r"Taylor County Judge-([A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)+?)(?=\s+(?:Commissioner|[a-z0-9._%+-]+@)|\s*$)", text)
    if judge and named(judge.group(1)):
        officials.append(_row(spec, named(judge.group(1)), "county-judge", "Taylor County Judge", spec["lookup_url"], {"scope": "countywide"}))
    for number in range(1, 5):
        match = re.search(rf"Commissioner\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][A-Za-z.'\-]+){{1,3}})-Precinct {number}", text)
        if match and named(match.group(1)):
            officials.append(_row(
                spec,
                named(match.group(1)),
                f"commissioner-{number}",
                f"Taylor County Commissioner, Precinct {number}",
                spec["lookup_url"],
                {"precinct": number, "scope": "precinct"},
            ))
    return officials


def parse_waco(html):
    spec = JURISDICTIONS["waco"]
    officials = []
    html = uncommented(html)
    blocks = re.findall(
        r'<h2 class="list-item-title">\s*([\s\S]*?)\s*</h2>\s*</a>\s*([^<]+)',
        html,
        re.I,
    )
    seen = set()
    words = {"One": 1, "Two": 2, "Three": 3, "Four": 4, "Five": 5}
    for raw_office, raw_name in blocks:
        office = official_name(raw_office)
        name = named(raw_name)
        if not name:
            continue
        if office == "Mayor" and "mayor" not in seen:
            seen.add("mayor")
            officials.append(_row(spec, name, "mayor", "Mayor of Waco", spec["lookup_url"], {"scope": "citywide"}))
            continue
        match = re.fullmatch(r"District\s+(One|Two|Three|Four|Five)(?:,\s*Mayor Pro Tem)?", office)
        if not match:
            continue
        number = words[match.group(1)]
        if number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            spec,
            name,
            f"district-{number}",
            f"Waco City Council, District {number}",
            spec["lookup_url"],
            {"district": number, "scope": "district"},
        ))
    return officials


def parse_midland_city(html):
    spec = JURISDICTIONS["midland-city"]
    officials = []
    html = uncommented(html)
    mayor = re.search(r'<h2 class="subhead1">\s*([^<]+?)\s*</h2>\s*<h3 class="subhead2">\s*Mayor of Midland\s*</h3>', html, re.I)
    if mayor and named(mayor.group(1)):
        officials.append(_row(spec, named(mayor.group(1)), "mayor", "Mayor of Midland", spec["lookup_url"], {"scope": "citywide"}))
    at_large = []
    for raw in re.findall(r">\s*([^<>]+?)\s*\|\s*At-Large\s*<", html, re.I):
        name = named(raw)
        if name and name not in at_large:
            at_large.append(name)
    for index, name in enumerate(at_large, start=1):
        officials.append(_row(
            spec,
            name,
            f"at-large-{index}",
            "Midland City Council, At Large",
            spec["lookup_url"],
            {"position": index, "scope": "at-large"},
        ))
    words = {"One": 1, "Two": 2, "Three": 3, "Four": 4}
    seen = set()
    for raw_name, raw_district in re.findall(r">\s*([^<>]+?)\s*\|\s*District\s+(One|Two|Three|Four)(?:\s*-\s*Mayor Pro Tem)?\s*<", html, re.I):
        number = words[raw_district]
        name = named(raw_name)
        if not name or number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            spec,
            name,
            f"district-{number}",
            f"Midland City Council, District {number}",
            spec["lookup_url"],
            {"district": number, "scope": "district"},
        ))
    return officials


def parse_rockwall(pages):
    spec = JURISDICTIONS["rockwall"]
    officials = []
    judge_html = pages.get("rockwall-judge.html") or ""
    for heading in heading_texts(judge_html, ("h2",)):
        match = re.fullmatch(r"Meet County Judge\s+(.+)", heading)
        if match and named(match.group(1)):
            officials.append(_row(spec, named(match.group(1)), "county-judge", "Rockwall County Judge", spec["judge_url"], {"scope": "countywide"}))
            break
    for number in range(1, 5):
        html = pages.get(f"rockwall-precinct-{number}.html") or ""
        name = ""
        for heading in heading_texts(html, ("h3",)):
            if heading in {"Commissioner's Court", "Helpful Links", "Using This Site", "Contact Us"}:
                continue
            if named(heading):
                name = named(heading)
                break
        if name:
            officials.append(_row(
                spec,
                name,
                f"commissioner-{number}",
                f"Rockwall County Commissioner, Precinct {number}",
                spec["precinct_urls"][number],
                {"precinct": number, "scope": "precinct"},
            ))
    return officials


def parse_abilene(html):
    spec = JURISDICTIONS["abilene"]
    officials = []
    html = uncommented(html)
    pairs = re.findall(
        r'<h3 class="widgetTitle field p-name">\s*([\s\S]*?)\s*</h3>\s*<div class="field p-job-title">\s*([\s\S]*?)\s*</div>',
        html,
        re.I,
    )
    seen = set()
    for raw_name, raw_office in pairs:
        name = named(raw_name)
        office = official_name(raw_office)
        if not name:
            continue
        if office == "Mayor" and "mayor" not in seen:
            seen.add("mayor")
            officials.append(_row(spec, name, "mayor", "Mayor of Abilene", spec["lookup_url"], {"scope": "citywide"}))
            continue
        match = re.fullmatch(r"Council Member - Place\s*([1-6])", office)
        if not match:
            continue
        number = int(match.group(1))
        if number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            spec,
            name,
            f"place-{number}",
            f"Abilene City Council, Place {number}",
            spec["lookup_url"],
            {"position": number, "scope": "at-large"},
        ))
    return officials


def parse_college_station(html):
    spec = JURISDICTIONS["college-station"]
    text = visible_text(html)
    officials = []
    mayor = re.search(r"Mayor\s+([A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)?)", text)
    if mayor and named(mayor.group(1)):
        officials.append(_row(spec, named(mayor.group(1)), "mayor", "Mayor of College Station", spec["lookup_url"], {"scope": "citywide"}))
    seen = set()
    for number, raw_name in re.findall(r"City Council Place\s*([1-6])-\s*([A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)?)", text):
        number = int(number)
        name = named(raw_name)
        if not name or number in seen:
            continue
        seen.add(number)
        officials.append(_row(
            spec,
            name,
            f"place-{number}",
            f"College Station City Council, Place {number}",
            spec["lookup_url"],
            {"position": number, "scope": "place"},
        ))
    return officials


def parse_gregg(pages):
    spec = JURISDICTIONS["gregg"]
    officials = []
    judge_html = pages.get("gregg-judge.html") or ""
    for heading in heading_texts(judge_html, ("h2",)):
        match = re.fullmatch(r"(.+),\s*County Judge", heading)
        if match and named(match.group(1)):
            officials.append(_row(spec, named(match.group(1)), "county-judge", "Gregg County Judge", spec["judge_url"], {"scope": "countywide"}))
            break
    for number in range(1, 5):
        html = pages.get(f"gregg-precinct-{number}.html") or ""
        for heading in heading_texts(html, ("h2",)):
            match = re.fullmatch(r"(.+),\s*Commissioner", heading)
            if match and named(match.group(1)):
                officials.append(_row(
                    spec,
                    named(match.group(1)),
                    f"commissioner-{number}",
                    f"Gregg County Commissioner, Precinct {number}",
                    spec["precinct_urls"][number],
                    {"precinct": number, "scope": "precinct"},
                ))
                break
    return officials


def parse_hunt(pages):
    spec = JURISDICTIONS["hunt"]
    officials = []
    judge_html = pages.get("hunt-judge.html") or ""
    for heading in heading_texts(judge_html, ("h2",)):
        match = re.fullmatch(r"Hunt County Judge\s+(.+)", heading)
        if match and named(match.group(1)):
            officials.append(_row(spec, named(match.group(1)), "county-judge", "Hunt County Judge", spec["judge_url"], {"scope": "countywide"}))
            break
    for number in range(1, 5):
        html = pages.get(f"hunt-precinct-{number}.html") or ""
        name = ""
        headings = heading_texts(html, ("h1", "h2"))
        if any(re.fullmatch(rf"Hunt County Commissioner - Precinct {number}", heading) for heading in headings):
            for heading in heading_texts(html, ("h2",)):
                if heading in {"Contact Information", "Address", "Contact", "Useful Links", "Web Accessibility"}:
                    continue
                if heading.startswith("Contact "):
                    continue
                candidate = named(heading)
                if candidate:
                    name = candidate
                    break
        if name:
            officials.append(_row(
                spec,
                name,
                f"commissioner-{number}",
                f"Hunt County Commissioner, Precinct {number}",
                spec["precinct_urls"][number],
                {"precinct": number, "scope": "precinct"},
            ))
    return officials


def _county_keys():
    return ["county-judge"] + [f"commissioner-{n}" for n in range(1, 5)]


def _register(spec):
    register_local_hosts(*spec["hosts"])
    JURISDICTIONS[spec["slug"]] = spec
    return spec


RANDALL = _register({
    "slug": "randall",
    "kind": "county",
    "fips": "48381",
    "hosts": ("randallcounty.gov", "randallcounty.com"),
    "lookup_url": "https://www.randallcounty.gov/222/Commissioners-Court",
    "elections_url": "https://www.randallcounty.gov/171/Voter-Registration",
    "source_name": "Randall County Commissioners Court",
    "office_keys": _county_keys(),
    "pages": [("randall-court.html", "https://www.randallcounty.gov/222/Commissioners-Court")],
    "note": "Published facts are confirmed against official Randall County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
    "description": "Build Randall County local official profiles from official pages.",
})
MESQUITE = _register({
    "slug": "mesquite",
    "kind": "place",
    "fips": "4847892",
    "hosts": ("cityofmesquite.com",),
    "lookup_url": "https://www.cityofmesquite.com/131/City-Council",
    "elections_url": "https://www.cityofmesquite.com/152/Elections",
    "source_name": "City of Mesquite City Council",
    "office_keys": ["mayor"] + [f"district-{n}" for n in range(1, 7)],
    "pages": [("mesquite-council.html", "https://www.cityofmesquite.com/131/City-Council")],
    "note": "Published facts are confirmed against official City of Mesquite pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to council districts.",
    "description": "Build City of Mesquite local official profiles from official pages.",
})
TAYLOR = _register({
    "slug": "taylor",
    "kind": "county",
    "fips": "48441",
    "hosts": ("taylorcounty.texas.gov", "taylorcountytexas.org"),
    "lookup_url": "https://taylorcounty.texas.gov/617/Taylor-County-Commissioners-Court",
    "elections_url": "https://taylorcounty.texas.gov/212/Elections",
    "source_name": "Taylor County Commissioners Court",
    "office_keys": _county_keys(),
    "pages": [("taylor-court.html", "https://taylorcounty.texas.gov/617/Taylor-County-Commissioners-Court")],
    "note": "Published facts are confirmed against official Taylor County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
    "description": "Build Taylor County local official profiles from official pages.",
})
WACO = _register({
    "slug": "waco",
    "kind": "place",
    "fips": "4876000",
    "hosts": ("waco-texas.com",),
    "lookup_url": "https://www.waco-texas.com/Government/City-Council",
    "elections_url": "https://www.waco-texas.com/Government/Elections",
    "source_name": "City of Waco City Council",
    "office_keys": ["mayor"] + [f"district-{n}" for n in range(1, 6)],
    "pages": [("waco-council.html", "https://www.waco-texas.com/Government/City-Council")],
    "note": "Published facts are confirmed against official City of Waco pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to council districts.",
    "description": "Build City of Waco local official profiles from official pages.",
})
MIDLAND_CITY = _register({
    "slug": "midland-city",
    "kind": "place",
    "fips": "4848072",
    "hosts": ("midlandtexas.gov",),
    "lookup_url": "https://www.midlandtexas.gov/238/Mayor-City-Council",
    "elections_url": "https://www.midlandtexas.gov/148/City-Secretary",
    "source_name": "City of Midland Mayor and City Council",
    "office_keys": ["mayor", "at-large-1", "at-large-2"] + [f"district-{n}" for n in range(1, 5)],
    "pages": [("midland-city-council.html", "https://www.midlandtexas.gov/238/Mayor-City-Council")],
    "note": "Published facts are confirmed against official City of Midland pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to council districts.",
    "description": "Build City of Midland local official profiles from official pages.",
})
ROCKWALL = _register({
    "slug": "rockwall",
    "kind": "county",
    "fips": "48397",
    "hosts": ("rockwallcountytexas.com", "rockwallvotes.com"),
    "lookup_url": "https://www.rockwallcountytexas.com/100/County-Judge",
    "elections_url": "https://www.rockwallvotes.com/",
    "judge_url": "https://www.rockwallcountytexas.com/100/County-Judge",
    "precinct_urls": {
        1: "https://www.rockwallcountytexas.com/102/Precinct-1",
        2: "https://www.rockwallcountytexas.com/103/Precinct-2",
        3: "https://www.rockwallcountytexas.com/250/Precinct-3",
        4: "https://www.rockwallcountytexas.com/251/Precinct-4",
    },
    "source_name": "Rockwall County Commissioners Court",
    "office_keys": _county_keys(),
    "pages": [
        ("rockwall-judge.html", "https://www.rockwallcountytexas.com/100/County-Judge"),
        ("rockwall-precinct-1.html", "https://www.rockwallcountytexas.com/102/Precinct-1"),
        ("rockwall-precinct-2.html", "https://www.rockwallcountytexas.com/103/Precinct-2"),
        ("rockwall-precinct-3.html", "https://www.rockwallcountytexas.com/250/Precinct-3"),
        ("rockwall-precinct-4.html", "https://www.rockwallcountytexas.com/251/Precinct-4"),
    ],
    "note": "Published facts are confirmed against official Rockwall County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
    "description": "Build Rockwall County local official profiles from official pages.",
})
ABILENE = _register({
    "slug": "abilene",
    "kind": "place",
    "fips": "4801000",
    "hosts": ("abilenetx.gov",),
    "lookup_url": "https://www.abilenetx.gov/CityCouncil",
    "elections_url": "https://www.abilenetx.gov/Elections",
    "source_name": "City of Abilene City Council",
    "office_keys": ["mayor"] + [f"place-{n}" for n in range(1, 7)],
    "pages": [("abilene-council.html", "https://www.abilenetx.gov/CityCouncil")],
    "note": "Published facts are confirmed against official City of Abilene pages. Personal contact fields are omitted.",
    "description": "Build City of Abilene local official profiles from official pages.",
})
COLLEGE_STATION = _register({
    "slug": "college-station",
    "kind": "place",
    "fips": "4815976",
    "hosts": ("cstx.gov",),
    "lookup_url": "https://www.cstx.gov/your-government/city-council/",
    "elections_url": "https://www.cstx.gov/your-government/elections/",
    "source_name": "City of College Station City Council",
    "office_keys": ["mayor"] + [f"place-{n}" for n in range(1, 7)],
    "pages": [("college-station-council.html", "https://www.cstx.gov/your-government/city-council/")],
    "note": "Published facts are confirmed against official City of College Station pages. Personal contact fields are omitted.",
    "description": "Build City of College Station local official profiles from official pages.",
})
GREGG = _register({
    "slug": "gregg",
    "kind": "county",
    "fips": "48183",
    "hosts": ("co.gregg.tx.us",),
    "lookup_url": "https://www.co.gregg.tx.us/government/county-judge",
    "elections_url": "https://www.co.gregg.tx.us/departments/elections",
    "judge_url": "https://www.co.gregg.tx.us/government/county-judge",
    "precinct_urls": {
        1: "https://www.co.gregg.tx.us/government/precinct-1/commissioner-precinct-1",
        2: "https://www.co.gregg.tx.us/government/precinct-2/commissioner-precinct-2",
        3: "https://www.co.gregg.tx.us/government/precinct-3/commissioner-precinct-3",
        4: "https://www.co.gregg.tx.us/government/precinct-4/commissioner-precinct-4",
    },
    "source_name": "Gregg County Commissioners Court",
    "office_keys": _county_keys(),
    "pages": [
        ("gregg-judge.html", "https://www.co.gregg.tx.us/government/county-judge"),
        ("gregg-precinct-1.html", "https://www.co.gregg.tx.us/government/precinct-1/commissioner-precinct-1"),
        ("gregg-precinct-2.html", "https://www.co.gregg.tx.us/government/precinct-2/commissioner-precinct-2"),
        ("gregg-precinct-3.html", "https://www.co.gregg.tx.us/government/precinct-3/commissioner-precinct-3"),
        ("gregg-precinct-4.html", "https://www.co.gregg.tx.us/government/precinct-4/commissioner-precinct-4"),
    ],
    "note": "Published facts are confirmed against official Gregg County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
    "description": "Build Gregg County local official profiles from official pages.",
})
HUNT = _register({
    "slug": "hunt",
    "kind": "county",
    "fips": "48231",
    "hosts": ("huntcounty.net",),
    "lookup_url": "https://www.huntcounty.net/page/countyjudge",
    "elections_url": "https://www.huntcounty.net/page/electionscommission",
    "judge_url": "https://www.huntcounty.net/page/countyjudge",
    "precinct_urls": {
        1: "https://www.huntcounty.net/page/commissioner1",
        2: "https://www.huntcounty.net/page/commissioner2",
        3: "https://www.huntcounty.net/page/commissioner3",
        4: "https://www.huntcounty.net/page/commissioner4",
    },
    "source_name": "Hunt County Commissioners Court",
    "office_keys": _county_keys(),
    "pages": [
        ("hunt-judge.html", "https://www.huntcounty.net/page/countyjudge"),
        ("hunt-precinct-1.html", "https://www.huntcounty.net/page/commissioner1"),
        ("hunt-precinct-2.html", "https://www.huntcounty.net/page/commissioner2"),
        ("hunt-precinct-3.html", "https://www.huntcounty.net/page/commissioner3"),
        ("hunt-precinct-4.html", "https://www.huntcounty.net/page/commissioner4"),
    ],
    "note": "Published facts are confirmed against official Hunt County pages. Personal contact fields are omitted. ZIP codes do not map 1:1 to commissioner precincts.",
    "description": "Build Hunt County local official profiles from official pages.",
})

PARSERS = {
    "randall": lambda pages: parse_randall(pages["randall-court.html"]),
    "mesquite": lambda pages: parse_mesquite(pages["mesquite-council.html"]),
    "taylor": lambda pages: parse_taylor(pages["taylor-court.html"]),
    "waco": lambda pages: parse_waco(pages["waco-council.html"]),
    "midland-city": lambda pages: parse_midland_city(pages["midland-city-council.html"]),
    "rockwall": parse_rockwall,
    "abilene": lambda pages: parse_abilene(pages["abilene-council.html"]),
    "college-station": lambda pages: parse_college_station(pages["college-station-council.html"]),
    "gregg": parse_gregg,
    "hunt": parse_hunt,
}


def build_jurisdiction(slug, pages, member_pages=None, retrieved_at=None):
    spec = JURISDICTIONS[slug]
    rows = PARSERS[slug](pages or {})
    return _build(spec, rows, retrieved_at)


def download_jurisdiction(slug, raw=None):
    return _download(JURISDICTIONS[slug], raw)


def main_jurisdiction(slug, argv=None):
    spec = dict(JURISDICTIONS[slug])
    spec["build"] = lambda pages, member_pages=None, retrieved_at=None: build_jurisdiction(slug, pages, member_pages, retrieved_at)
    return _main(spec, argv)
