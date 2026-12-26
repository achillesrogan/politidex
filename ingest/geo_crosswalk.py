"""Build a ZIP/ZCTA-to-district snapshot from official Census files.

Reads the Census Bureau 119th or 120th Congressional District to 2020 ZCTA
relationship file (pipe-delimited). An optional HUD USPS ZIP-ZCTA crosswalk
maps a 5-digit USPS ZIP to one or more ZCTAs. When a 120th CD-ZCTA file is
not published, a 120th Block Equivalency File can be joined to the Census
ZCTA-to-block relationship file.

State legislative districts use the Census SLDU (upper chamber) and SLDL
(lower chamber) to 2020 ZCTA relationship files. The 2026 national ZCTA
relationship files were not published at the 2024 path as of this writing;
Texas legislative boundaries for 2026 are unchanged from 2024, so the 2024
files are the current official ZCTA crosswalk for the Texas pilot.

County and place overlap uses the Census 2020 ZCTA-to-County and
ZCTA-to-Place relationship files. Those fields are attached when --state TX
or --local-pilot is set, without changing cd120 or sldu/sldl rows.

The output is data/build/site/geo/zip-districts.json. Lookup of a ZIP happens
in the browser; this script never receives a visitor ZIP.

CLI:
  python3 ingest/geo_crosswalk.py --relationship PATH [--congress 119|120]
      [--hud PATH] [--bef PATH] [--zcta-block PATH] [--out PATH]
      [--sldu PATH] [--sldl PATH] [--sld-year 2024] [--state TX]
      [--county PATH] [--place PATH] [--local-pilot]
  python3 ingest/geo_crosswalk.py --download [--congress 119|120] [--sld]
      [--sld-year 2024] [--state TX] [--local-pilot]
"""
from __future__ import annotations

import argparse
import csv
import io
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, fetch, now_iso, write_json

SITE = BUILD / "site"
DEFAULT_OUT = SITE / "geo" / "zip-districts.json"

FIPS_TO_STATE = {
    "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO",
    "09": "CT", "10": "DE", "11": "DC", "12": "FL", "13": "GA", "15": "HI",
    "16": "ID", "17": "IL", "18": "IN", "19": "IA", "20": "KS", "21": "KY",
    "22": "LA", "23": "ME", "24": "MD", "25": "MA", "26": "MI", "27": "MN",
    "28": "MS", "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH",
    "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND", "39": "OH",
    "40": "OK", "41": "OR", "42": "PA", "44": "RI", "45": "SC", "46": "SD",
    "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA",
    "54": "WV", "55": "WI", "56": "WY", "60": "AS", "66": "GU", "69": "MP",
    "72": "PR", "78": "VI",
}

RELATIONSHIP_URLS = {
    119: "https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd11920_zcta520_natl.txt",
    120: "https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd12020_zcta520_natl.txt",
}
ZCTA_BLOCK_URL = "https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_tabblock20_natl.txt"
BEF_PAGE = "https://www.census.gov/geographies/mapping-files/2027/dec/rdo/120-congressional-district-bef.html"
HUD_PAGE = "https://www.huduser.gov/portal/datasets/usps_crosswalk.html"
LAYOUT_URL = "https://www.census.gov/programs-surveys/geography/technical-documentation/records-layout/2020-CD-SLD-record-layout.html"
SLD_LAYOUT_URL = LAYOUT_URL
SLD_RELATIONSHIP_URLS = {
    ("sldu", 2024): "https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_sldu202420_zcta520_natl.txt",
    ("sldl", 2024): "https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_sldl202420_zcta520_natl.txt",
    ("sldu", 2026): "https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_sldu202620_zcta520_natl.txt",
    ("sldl", 2026): "https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_sldl202620_zcta520_natl.txt",
}
SLD_PAGE_2026 = "https://www.census.gov/programs-surveys/decennial-census/about/rdo/state-legislative-district.2026.html"
COUNTY_RELATIONSHIP_URL = "https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_county20_natl.txt"
PLACE_RELATIONSHIP_URL = "https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_place20_natl.txt"
ZCTA_LAYOUT_URL = "https://www.census.gov/programs-surveys/geography/technical-documentation/records-layout/2020-zcta-record-layout.html"


def digits(value, width):
    text = "".join(ch for ch in str(value or "") if ch.isdigit())
    if not text:
        return ""
    return text.zfill(width)[-width:]


def parse_cd_geoid(geoid):
    code = digits(geoid, 4)
    if len(code) != 4:
        return None
    state = FIPS_TO_STATE.get(code[:2])
    if not state:
        return None
    district = int(code[2:])
    # Census uses 00 for at-large and 98 for some non-voting delegates.
    if district in (0, 98):
        district = 0
    return {"state": state, "district": district, "geoid": code}


def parse_sld_geoid(geoid, chamber):
    """Parse a Census SLDU/SLDL GEOID: 2-digit state FIPS + 3-digit district."""
    code = digits(geoid, 5)
    if len(code) != 5:
        return None
    state = FIPS_TO_STATE.get(code[:2])
    if not state:
        return None
    district = int(code[2:])
    if district <= 0:
        return None
    chamber_key = "sldu" if chamber == "sldu" else "sldl"
    prefix = "SD" if chamber_key == "sldu" else "HD"
    return {
        "state": state,
        "district": district,
        "geoid": code,
        "chamber": chamber_key,
        "label": f"{state}-{prefix}-{district}",
    }


def _header_map(line):
    cols = [part.strip().lstrip("\ufeff") for part in line.split("|")]
    return {name: index for index, name in enumerate(cols)}


def _col(header, *needles):
    for name, index in header.items():
        upper = name.upper()
        if all(needle.upper() in upper for needle in needles):
            return index
    return None


def parse_relationship_text(text):
    """Parse a Census CD-to-ZCTA relationship file. Skip rows with no ZCTA."""
    lines = [line for line in str(text or "").splitlines() if line.strip()]
    if not lines:
        return []
    header = _header_map(lines[0])
    cd_i = _col(header, "GEOID_CD")
    zcta_i = _col(header, "GEOID_ZCTA")
    land_part_i = _col(header, "AREALAND_PART")
    land_zcta_i = _col(header, "AREALAND_ZCTA")
    if cd_i is None or zcta_i is None:
        raise ValueError("relationship file is missing GEOID_CD or GEOID_ZCTA columns")
    rows = []
    for line in lines[1:]:
        parts = line.split("|")
        if max(cd_i, zcta_i) >= len(parts):
            continue
        zcta = digits(parts[zcta_i], 5)
        parsed = parse_cd_geoid(parts[cd_i])
        if not zcta or not parsed:
            continue
        land_part = _int(parts[land_part_i]) if land_part_i is not None and land_part_i < len(parts) else 0
        land_zcta = _int(parts[land_zcta_i]) if land_zcta_i is not None and land_zcta_i < len(parts) else 0
        if land_part <= 0:
            continue
        rows.append({
            "zcta": zcta,
            "state": parsed["state"],
            "district": parsed["district"],
            "geoid": parsed["geoid"],
            "land_part": land_part,
            "land_zcta": land_zcta,
        })
    return rows


def parse_sld_relationship_text(text, chamber, state=None):
    """Parse a Census SLDU- or SLDL-to-ZCTA relationship file. Skip rows with no ZCTA."""
    chamber_key = "sldu" if str(chamber).lower() == "sldu" else "sldl"
    geoid_needle = "GEOID_SLDU" if chamber_key == "sldu" else "GEOID_SLDL"
    lines = [line for line in str(text or "").splitlines() if line.strip()]
    if not lines:
        return []
    header = _header_map(lines[0])
    dist_i = _col(header, geoid_needle)
    zcta_i = _col(header, "GEOID_ZCTA")
    land_part_i = _col(header, "AREALAND_PART")
    land_zcta_i = _col(header, "AREALAND_ZCTA")
    if dist_i is None or zcta_i is None:
        raise ValueError(f"relationship file is missing {geoid_needle} or GEOID_ZCTA columns")
    wanted = str(state or "").upper() or None
    rows = []
    for line in lines[1:]:
        parts = line.split("|")
        if max(dist_i, zcta_i) >= len(parts):
            continue
        zcta = digits(parts[zcta_i], 5)
        parsed = parse_sld_geoid(parts[dist_i], chamber_key)
        if not zcta or not parsed:
            continue
        if wanted and parsed["state"] != wanted:
            continue
        land_part = _int(parts[land_part_i]) if land_part_i is not None and land_part_i < len(parts) else 0
        land_zcta = _int(parts[land_zcta_i]) if land_zcta_i is not None and land_zcta_i < len(parts) else 0
        if land_part <= 0:
            continue
        rows.append({
            "zcta": zcta,
            "state": parsed["state"],
            "district": parsed["district"],
            "geoid": parsed["geoid"],
            "chamber": parsed["chamber"],
            "label": parsed["label"],
            "land_part": land_part,
            "land_zcta": land_zcta,
        })
    return rows


def parse_county_geoid(geoid):
    """Parse a Census county GEOID: 2-digit state FIPS + 3-digit county."""
    code = digits(geoid, 5)
    if len(code) != 5:
        return None
    state = FIPS_TO_STATE.get(code[:2])
    if not state:
        return None
    return {"state": state, "fips": code, "geoid": code}


def parse_place_geoid(geoid):
    """Parse a Census place GEOID: 2-digit state FIPS + 5-digit place."""
    code = digits(geoid, 7)
    if len(code) != 7:
        return None
    state = FIPS_TO_STATE.get(code[:2])
    if not state:
        return None
    return {"state": state, "fips": code, "geoid": code}


def parse_geo_relationship_text(text, kind, state=None):
    """Parse a Census ZCTA-to-County or ZCTA-to-Place relationship file."""
    kind_key = "county" if str(kind).lower() == "county" else "place"
    geoid_needle = "GEOID_COUNTY" if kind_key == "county" else "GEOID_PLACE"
    name_needle = "NAMELSAD_COUNTY" if kind_key == "county" else "NAMELSAD_PLACE"
    lines = [line for line in str(text or "").splitlines() if line.strip()]
    if not lines:
        return []
    header = _header_map(lines[0])
    zcta_i = _col(header, "GEOID_ZCTA")
    geo_i = _col(header, geoid_needle)
    name_i = _col(header, name_needle)
    land_part_i = _col(header, "AREALAND_PART")
    land_zcta_i = _col(header, "AREALAND_ZCTA")
    if zcta_i is None or geo_i is None:
        raise ValueError(f"relationship file is missing GEOID_ZCTA or {geoid_needle} columns")
    wanted = str(state or "").upper() or None
    rows = []
    for line in lines[1:]:
        parts = line.split("|")
        if max(zcta_i, geo_i) >= len(parts):
            continue
        zcta = digits(parts[zcta_i], 5)
        parsed = parse_county_geoid(parts[geo_i]) if kind_key == "county" else parse_place_geoid(parts[geo_i])
        if not zcta or not parsed:
            continue
        if wanted and parsed["state"] != wanted:
            continue
        land_part = _int(parts[land_part_i]) if land_part_i is not None and land_part_i < len(parts) else 0
        land_zcta = _int(parts[land_zcta_i]) if land_zcta_i is not None and land_zcta_i < len(parts) else 0
        if land_part <= 0:
            continue
        name = parts[name_i].strip() if name_i is not None and name_i < len(parts) else ""
        rows.append({
            "zcta": zcta,
            "state": parsed["state"],
            "fips": parsed["fips"],
            "geoid": parsed["geoid"],
            "name": name,
            "kind": kind_key,
            "land_part": land_part,
            "land_zcta": land_zcta,
        })
    return rows


def parse_county_relationship_text(text, state=None):
    return parse_geo_relationship_text(text, "county", state=state)


def parse_place_relationship_text(text, state=None):
    return parse_geo_relationship_text(text, "place", state=state)


def _int(value):
    try:
        return int(str(value).strip() or 0)
    except ValueError:
        return 0


def parse_hud_text(text):
    """Parse a HUD USPS ZIP-ZCTA crosswalk (CSV or pipe). Returns zip -> [zcta]."""
    sample = str(text or "").lstrip("\ufeff")
    if not sample.strip():
        return {}
    dialect = csv.Sniffer().sniff(sample.splitlines()[0] + "\n" + (sample.splitlines()[1] if len(sample.splitlines()) > 1 else ""), delimiters=",|\t")
    reader = csv.DictReader(io.StringIO(sample), dialect=dialect)
    mapping = defaultdict(list)
    if not reader.fieldnames:
        return {}
    fields = {name.upper().strip(): name for name in reader.fieldnames if name}
    zip_key = next((fields[name] for name in fields if name in ("ZIP", "ZIP_CODE", "ZIPCODE", "USPS_ZIP")), None)
    zcta_key = next((fields[name] for name in fields if "ZCTA" in name), None)
    if not zip_key or not zcta_key:
        raise ValueError("HUD crosswalk is missing ZIP or ZCTA columns")
    for row in reader:
        zip_code = digits(row.get(zip_key), 5)
        zcta = digits(row.get(zcta_key), 5)
        if zip_code and zcta and zcta not in mapping[zip_code]:
            mapping[zip_code].append(zcta)
    return dict(mapping)


def parse_bef_text(text):
    """Parse a Census Block Equivalency File: block GEOID -> district GEOID."""
    lines = [line for line in str(text or "").splitlines() if line.strip()]
    if not lines:
        return {}
    first = lines[0]
    delim = "|" if "|" in first else "," if "," in first else None
    start = 0
    block_i, dist_i, state_i = 0, 1, None
    if delim and any(token.isalpha() for token in first):
        header = [part.strip().upper() for part in first.split(delim)]
        start = 1
        block_i = next((i for i, name in enumerate(header) if "BLOCK" in name or name in ("GEOID", "GEOID20")), 0)
        dist_i = next((i for i, name in enumerate(header) if "DISTRICT" in name or name in ("CD", "CDFP", "DISTRICT")), 1)
        state_i = next((i for i, name in enumerate(header) if name in ("STATEFP", "STATE", "STATEFP20")), None)
    mapping = {}
    for line in lines[start:]:
        parts = line.split(delim) if delim else line.split()
        if len(parts) <= max(block_i, dist_i):
            continue
        block = digits(parts[block_i], 15)
        if state_i is not None and state_i < len(parts):
            geoid = digits(parts[state_i], 2) + digits(parts[dist_i], 2)
        else:
            raw = digits(parts[dist_i], 4) if len(digits(parts[dist_i], 4)) == 4 else digits(parts[block_i][:2] + parts[dist_i], 4)
            geoid = raw if len(raw) == 4 else digits(block[:2] + parts[dist_i], 4)
        if block and parse_cd_geoid(geoid):
            mapping[block] = geoid
    return mapping


def parse_zcta_block_text(text):
    """Parse Census ZCTA-to-block relationship rows with land overlap."""
    lines = [line for line in str(text or "").splitlines() if line.strip()]
    if not lines:
        return []
    header = _header_map(lines[0]) if "|" in lines[0] else None
    rows = []
    if header:
        zcta_i = _col(header, "GEOID_ZCTA")
        block_i = _col(header, "GEOID_TABBLOCK") or _col(header, "GEOID_BLOCK")
        land_i = _col(header, "AREALAND_PART")
        if zcta_i is None or block_i is None:
            raise ValueError("ZCTA-block file is missing GEOID columns")
        for line in lines[1:]:
            parts = line.split("|")
            if max(zcta_i, block_i) >= len(parts):
                continue
            zcta = digits(parts[zcta_i], 5)
            block = digits(parts[block_i], 15)
            land = _int(parts[land_i]) if land_i is not None and land_i < len(parts) else 1
            if zcta and block and land > 0:
                rows.append({"zcta": zcta, "block": block, "land_part": land})
        return rows
    raise ValueError("ZCTA-block file must be the official pipe-delimited Census relationship file")


def relationship_from_bef(zcta_block_rows, bef_map):
    """Join ZCTA-block overlap to a congressional Block Equivalency File."""
    land = defaultdict(lambda: defaultdict(int))
    zcta_land = defaultdict(int)
    for row in zcta_block_rows:
        geoid = bef_map.get(row["block"])
        if not geoid:
            continue
        land[row["zcta"]][geoid] += row["land_part"]
        zcta_land[row["zcta"]] += row["land_part"]
    out = []
    for zcta, districts in land.items():
        for geoid, part in districts.items():
            parsed = parse_cd_geoid(geoid)
            if not parsed:
                continue
            out.append({
                "zcta": zcta,
                "state": parsed["state"],
                "district": parsed["district"],
                "geoid": parsed["geoid"],
                "land_part": part,
                "land_zcta": zcta_land[zcta],
            })
    return out


def index_zctas(rows):
    grouped = defaultdict(list)
    for row in rows:
        grouped[row["zcta"]].append(row)
    zips = {}
    for zcta, items in grouped.items():
        total = sum(item["land_part"] for item in items) or 1
        districts = []
        seen = set()
        for item in sorted(items, key=lambda row: (-row["land_part"], row["state"], row["district"])):
            key = (item["state"], item["district"])
            if key in seen:
                continue
            seen.add(key)
            share = round(item["land_part"] / total, 4)
            districts.append({
                "state": item["state"],
                "district": item["district"],
                "geoid": item["geoid"],
                "share": share,
                "land_part": item["land_part"],
            })
        zips[zcta] = {
            "zcta": zcta,
            "split": len(districts) > 1,
            "districts": districts,
        }
    return zips


def index_sld_zctas(rows):
    grouped = defaultdict(list)
    for row in rows:
        grouped[row["zcta"]].append(row)
    zips = {}
    for zcta, items in grouped.items():
        total = sum(item["land_part"] for item in items) or 1
        districts = []
        seen = set()
        for item in sorted(items, key=lambda row: (-row["land_part"], row["state"], row["district"])):
            key = (item["state"], item["district"])
            if key in seen:
                continue
            seen.add(key)
            share = round(item["land_part"] / total, 4)
            districts.append({
                "state": item["state"],
                "district": item["district"],
                "geoid": item["geoid"],
                "chamber": item["chamber"],
                "label": item["label"],
                "share": share,
            })
        zips[zcta] = districts
    return zips


def apply_hud_sld(zcta_index, hud_map):
    """Index USPS ZIPs through the HUD ZIP-ZCTA crosswalk for SLDU/SLDL rows."""
    if not hud_map:
        return zcta_index
    out = dict(zcta_index)
    for zip_code, zctas in hud_map.items():
        collected = []
        land_total = 0
        for zcta in zctas:
            for district in zcta_index.get(zcta) or []:
                collected.append(district)
                land_total += district.get("land_part") or 0
        if not collected:
            continue
        # Compact SLD rows omit land_part; fall back to equal weights via share.
        if land_total <= 0:
            land_total = sum(max(row.get("share") or 0, 0) for row in collected) or 1
            weight = lambda row: row.get("share") or 0
        else:
            weight = lambda row: row.get("land_part") or 0
        districts = []
        seen = set()
        for district in sorted(collected, key=lambda row: (-weight(row), row["state"], row["district"])):
            key = (district["state"], district["district"])
            if key in seen:
                continue
            seen.add(key)
            districts.append({
                **{k: district[k] for k in ("state", "district", "geoid", "chamber", "label") if k in district},
                "share": round(weight(district) / land_total, 4),
            })
        if districts:
            out[zip_code] = districts
    return out


def index_geo_zctas(rows):
    grouped = defaultdict(list)
    for row in rows:
        grouped[row["zcta"]].append(row)
    zips = {}
    for zcta, items in grouped.items():
        total = sum(item["land_part"] for item in items) or 1
        entries = []
        seen = set()
        for item in sorted(items, key=lambda row: (-row["land_part"], row["fips"])):
            if item["fips"] in seen:
                continue
            seen.add(item["fips"])
            entries.append({
                "fips": item["fips"],
                "name": item["name"],
                "land_share": round(item["land_part"] / total, 4),
                "land_part": item["land_part"],
            })
        zips[zcta] = entries
    return zips


def apply_hud_geo(zcta_index, hud_map):
    """Index USPS ZIPs through the HUD ZIP-ZCTA crosswalk for county/place rows."""
    if not hud_map:
        return zcta_index
    out = dict(zcta_index)
    for zip_code, zctas in hud_map.items():
        collected = []
        land_total = 0
        for zcta in zctas:
            for row in zcta_index.get(zcta) or []:
                collected.append(row)
                land_total += row.get("land_part") or 0
        if not collected:
            continue
        if land_total <= 0:
            land_total = sum(max(row.get("land_share") or 0, 0) for row in collected) or 1
            weight = lambda row: row.get("land_share") or 0
        else:
            weight = lambda row: row.get("land_part") or 0
        entries = []
        seen = set()
        for row in sorted(collected, key=lambda item: (-weight(item), item["fips"])):
            if row["fips"] in seen:
                continue
            seen.add(row["fips"])
            entries.append({
                "fips": row["fips"],
                "name": row["name"],
                "land_share": round(weight(row) / land_total, 4),
            })
        if entries:
            out[zip_code] = entries
    return out


def compact_geo_rows(rows):
    return [{k: row[k] for k in ("fips", "name", "land_share") if k in row} for row in rows]


def attach_local_geo(zips, county_rows=None, place_rows=None, hud_map=None):
    """Attach compact counties/places arrays without changing cd or sld fields."""
    county_index = apply_hud_geo(index_geo_zctas(county_rows or []), hud_map or {})
    place_index = apply_hud_geo(index_geo_zctas(place_rows or []), hud_map or {})
    keys = set(zips) | set(county_index) | set(place_index)
    for zip_code in keys:
        entry = zips.get(zip_code) or {
            "zcta": zip_code,
            "split": False,
            "districts": [],
        }
        counties = compact_geo_rows(county_index.get(zip_code) or [])
        places = compact_geo_rows(place_index.get(zip_code) or [])
        if counties:
            entry["counties"] = counties
            entry["county_split"] = len(counties) > 1
        if places:
            entry["places"] = places
            entry["place_split"] = len(places) > 1
        zips[zip_code] = entry
    return zips


def attach_sld(zips, sldu_rows=None, sldl_rows=None, hud_map=None):
    """Attach compact sldu/sldl arrays to ZIP entries without changing cd districts."""
    sldu_index = apply_hud_sld(index_sld_zctas(sldu_rows or []), hud_map or {})
    sldl_index = apply_hud_sld(index_sld_zctas(sldl_rows or []), hud_map or {})
    keys = set(zips) | set(sldu_index) | set(sldl_index)
    for zip_code in keys:
        entry = zips.get(zip_code) or {
            "zcta": zip_code,
            "split": False,
            "districts": [],
        }
        sldu = sldu_index.get(zip_code) or []
        sldl = sldl_index.get(zip_code) or []
        if sldu:
            entry["sldu"] = sldu
            entry["sldu_split"] = len(sldu) > 1
        if sldl:
            entry["sldl"] = sldl
            entry["sldl_split"] = len(sldl) > 1
        zips[zip_code] = entry
    return zips


def apply_hud(zcta_index, hud_map):
    """Index USPS ZIPs through the HUD ZIP-ZCTA crosswalk when provided."""
    if not hud_map:
        return zcta_index
    out = dict(zcta_index)
    for zip_code, zctas in hud_map.items():
        districts = []
        seen = set()
        land_total = 0
        collected = []
        for zcta in zctas:
            entry = zcta_index.get(zcta)
            if not entry:
                continue
            for district in entry["districts"]:
                collected.append(district)
                land_total += district.get("land_part") or 0
        land_total = land_total or 1
        for district in sorted(collected, key=lambda row: (-(row.get("land_part") or 0), row["state"], row["district"])):
            key = (district["state"], district["district"])
            if key in seen:
                continue
            seen.add(key)
            districts.append({
                **district,
                "share": round((district.get("land_part") or 0) / land_total, 4),
            })
        if districts:
            out[zip_code] = {
                "zcta": zctas[0] if len(zctas) == 1 else None,
                "zctas": zctas,
                "split": len(districts) > 1,
                "districts": districts,
            }
    return out


def build_snapshot(relationship_rows, *, congress, hud_map=None, source_url=None, retrieved_at=None,
                   sldu_rows=None, sldl_rows=None, sld_year=None, sld_state=None,
                   sldu_source_url=None, sldl_source_url=None,
                   county_rows=None, place_rows=None,
                   county_source_url=None, place_source_url=None):
    zips = apply_hud(index_zctas(relationship_rows), hud_map or {})
    if sldu_rows or sldl_rows:
        attach_sld(zips, sldu_rows or [], sldl_rows or [], hud_map or {})
    if county_rows or place_rows:
        attach_local_geo(zips, county_rows or [], place_rows or [], hud_map or {})
    snapshot = {
        "generated_at": retrieved_at or now_iso(),
        "congress": int(congress),
        "source_name": "U.S. Census Bureau Congressional District to 2020 ZCTA relationship file",
        "source_url": source_url or RELATIONSHIP_URLS.get(int(congress), LAYOUT_URL),
        "layout_url": LAYOUT_URL,
        "hud_crosswalk": bool(hud_map),
        "hud_source_url": HUD_PAGE if hud_map else None,
        "note": "A 5-digit ZIP is matched to a 2020 Census ZCTA. ZCTA boundaries are not USPS delivery routes. Split ZIPs list every overlapping congressional district. Street addresses are not collected.",
        "zip_count": len(zips),
        "zips": zips,
    }
    if sldu_rows or sldl_rows:
        year = int(sld_year or 2024)
        snapshot["sld_year"] = year
        snapshot["sld_state"] = str(sld_state).upper() if sld_state else None
        snapshot["sld_source_name"] = "U.S. Census Bureau State Legislative District to 2020 ZCTA relationship files"
        snapshot["sldu_source_url"] = sldu_source_url or SLD_RELATIONSHIP_URLS.get(("sldu", year), SLD_LAYOUT_URL)
        snapshot["sldl_source_url"] = sldl_source_url or SLD_RELATIONSHIP_URLS.get(("sldl", year), SLD_LAYOUT_URL)
        snapshot["sld_layout_url"] = SLD_LAYOUT_URL
        snapshot["sld_note"] = (
            "sldu is the state senate / upper chamber. sldl is the state house / lower chamber. "
            "Split ZIPs list every overlapping state legislative district with land-area share. "
            "Street addresses are not collected."
        )
    if county_rows or place_rows:
        snapshot["county_source_name"] = "U.S. Census Bureau 2020 ZCTA to County relationship file"
        snapshot["place_source_name"] = "U.S. Census Bureau 2020 ZCTA to Place relationship file"
        snapshot["county_source_url"] = county_source_url or COUNTY_RELATIONSHIP_URL
        snapshot["place_source_url"] = place_source_url or PLACE_RELATIONSHIP_URL
        snapshot["zcta_layout_url"] = ZCTA_LAYOUT_URL
        snapshot["local_note"] = (
            "counties and places come from the Census 2020 ZCTA relationship files. "
            "A ZIP can overlap more than one county or place. Land-area share is listed. "
            "Street addresses are not collected."
        )
    return snapshot


def download(url, dest):
    dest = Path(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    status, body = fetch(url, timeout=120)
    if status != 200 or not body:
        raise SystemExit(f"download failed ({status}): {url}")
    dest.write_bytes(body)
    return dest


def maybe_unzip_text(path):
    path = Path(path)
    data = path.read_bytes()
    if data[:2] == b"PK":
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            names = [name for name in archive.namelist() if name.lower().endswith((".txt", ".csv"))]
            if not names:
                raise ValueError(f"no text file in {path}")
            return archive.read(names[0]).decode("utf-8", "replace")
    return data.decode("utf-8", "replace")


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build zip-districts.json from official Census relationship files.")
    parser.add_argument("--relationship", help="Census CD-to-ZCTA relationship file (txt or zip)")
    parser.add_argument("--congress", type=int, default=120, choices=(119, 120))
    parser.add_argument("--hud", help="Optional HUD USPS ZIP-ZCTA crosswalk (csv/txt/zip)")
    parser.add_argument("--bef", help="Optional 120th Congressional District Block Equivalency File")
    parser.add_argument("--zcta-block", help="Census ZCTA-to-block relationship file, used with --bef")
    parser.add_argument("--download", action="store_true", help="Download the official Census relationship file for --congress")
    parser.add_argument("--sld", action="store_true", help="Also attach SLDU/SLDL ZCTA relationship rows")
    parser.add_argument("--sldu", help="Census SLDU-to-ZCTA relationship file (txt or zip)")
    parser.add_argument("--sldl", help="Census SLDL-to-ZCTA relationship file (txt or zip)")
    parser.add_argument("--sld-year", type=int, default=2024, choices=(2024, 2026))
    parser.add_argument("--state", help="Optional state postal code filter for SLDU/SLDL rows, e.g. TX")
    parser.add_argument("--county", help="Census ZCTA-to-County relationship file (txt or zip)")
    parser.add_argument("--place", help="Census ZCTA-to-Place relationship file (txt or zip)")
    parser.add_argument("--local-pilot", action="store_true", help="Attach Census county and place ZCTA rows for the local pilot")
    parser.add_argument("--out", default=str(DEFAULT_OUT))
    args = parser.parse_args(argv)

    source_url = RELATIONSHIP_URLS.get(args.congress)
    rows = []
    if args.download:
        dest = RAW / "geo" / f"tab20_cd{args.congress}20_zcta520_natl.txt"
        try:
            download(source_url, dest)
            args.relationship = str(dest)
        except SystemExit:
            if args.congress != 120:
                raise
            print("120th CD-ZCTA relationship file is not published at the expected Census URL.", file=sys.stderr)
            print("Join --bef and --zcta-block, or pass --relationship if Census later posts the file.", file=sys.stderr)
            print("BEF documentation:", BEF_PAGE, file=sys.stderr)
            if not (args.bef and args.zcta_block):
                raise
        args.sld = True

    if args.relationship:
        rows = parse_relationship_text(maybe_unzip_text(args.relationship))
    elif args.bef and args.zcta_block:
        rows = relationship_from_bef(
            parse_zcta_block_text(maybe_unzip_text(args.zcta_block)),
            parse_bef_text(maybe_unzip_text(args.bef)),
        )
        source_url = BEF_PAGE
    else:
        parser.error("provide --relationship, or --bef with --zcta-block, or --download")

    sld_year = args.sld_year
    sldu_url = SLD_RELATIONSHIP_URLS.get(("sldu", sld_year))
    sldl_url = SLD_RELATIONSHIP_URLS.get(("sldl", sld_year))
    if args.sld or args.download:
        if not args.sldu:
            dest = RAW / "geo" / f"tab20_sldu{sld_year}20_zcta520_natl.txt"
            try:
                download(sldu_url, dest)
                args.sldu = str(dest)
            except SystemExit:
                if sld_year == 2026:
                    print("2026 SLDU-ZCTA relationship file is not published; falling back to 2024.", file=sys.stderr)
                    sld_year = 2024
                    sldu_url = SLD_RELATIONSHIP_URLS[("sldu", 2024)]
                    dest = RAW / "geo" / "tab20_sldu202420_zcta520_natl.txt"
                    download(sldu_url, dest)
                    args.sldu = str(dest)
                else:
                    raise
        if not args.sldl:
            dest = RAW / "geo" / f"tab20_sldl{sld_year}20_zcta520_natl.txt"
            try:
                download(sldl_url if sld_year == args.sld_year else SLD_RELATIONSHIP_URLS[("sldl", 2024)], dest)
                args.sldl = str(dest)
            except SystemExit:
                if args.sld_year == 2026:
                    print("2026 SLDL-ZCTA relationship file is not published; falling back to 2024.", file=sys.stderr)
                    sld_year = 2024
                    sldl_url = SLD_RELATIONSHIP_URLS[("sldl", 2024)]
                    dest = RAW / "geo" / "tab20_sldl202420_zcta520_natl.txt"
                    download(sldl_url, dest)
                    args.sldl = str(dest)
                else:
                    raise

    state = str(args.state).upper() if args.state else None
    sldu_rows = parse_sld_relationship_text(maybe_unzip_text(args.sldu), "sldu", state=state) if args.sldu else []
    sldl_rows = parse_sld_relationship_text(maybe_unzip_text(args.sldl), "sldl", state=state) if args.sldl else []

    local_pilot = bool(args.local_pilot or state == "TX")
    if local_pilot:
        if not args.county:
            dest = RAW / "geo" / "tab20_zcta520_county20_natl.txt"
            if not dest.exists():
                download(COUNTY_RELATIONSHIP_URL, dest)
            args.county = str(dest)
        if not args.place:
            dest = RAW / "geo" / "tab20_zcta520_place20_natl.txt"
            if not dest.exists():
                download(PLACE_RELATIONSHIP_URL, dest)
            args.place = str(dest)
    county_rows = parse_county_relationship_text(maybe_unzip_text(args.county), state=state or ("TX" if args.local_pilot else None)) if args.county else []
    place_rows = parse_place_relationship_text(maybe_unzip_text(args.place), state=state or ("TX" if args.local_pilot else None)) if args.place else []

    hud_map = parse_hud_text(maybe_unzip_text(args.hud)) if args.hud else {}
    snapshot = build_snapshot(
        rows,
        congress=args.congress,
        hud_map=hud_map,
        source_url=source_url,
        sldu_rows=sldu_rows,
        sldl_rows=sldl_rows,
        sld_year=sld_year if (sldu_rows or sldl_rows) else None,
        sld_state=state,
        sldu_source_url=sldu_url,
        sldl_source_url=sldl_url if sld_year == args.sld_year else SLD_RELATIONSHIP_URLS.get(("sldl", sld_year)),
        county_rows=county_rows,
        place_rows=place_rows,
        county_source_url=COUNTY_RELATIONSHIP_URL,
        place_source_url=PLACE_RELATIONSHIP_URL,
    )
    write_json(args.out, snapshot)
    print("wrote", args.out, "zips", snapshot["zip_count"], "congress", snapshot["congress"],
          "sldu", bool(sldu_rows), "sldl", bool(sldl_rows), "state", state or "all",
          "counties", bool(county_rows), "places", bool(place_rows))
    return snapshot


if __name__ == "__main__":
    main()
