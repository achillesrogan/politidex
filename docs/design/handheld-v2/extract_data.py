#!/usr/bin/env python3
"""Build the handheld mockup catalog from official source files.

This script is part of the design reference. It is not site runtime code.
It does not invent values. Missing fields are left null so the HTML can show
"not available". When data/build/site is not present, it reads the same
raw/career files the production ingest uses.

Set POLITIDEX_DATA_ROOT (directory that contains data/raw and data/career)
and POLITIDEX_MOCKUP_OUT (output folder). Do not pass secrets; this script
does not read environment API keys.
"""
from __future__ import annotations

import json
import re
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.request import Request, urlopen
import os

def _env_path(name: str, default: str = ".") -> Path:
    return Path(os.environ.get(name, default)).expanduser().resolve()

# Point these at a local checkout of the official source tree used by ingest.
# POLITIDEX_DATA_ROOT should contain data/raw and data/career.
# POLITIDEX_MOCKUP_OUT is the folder that receives members.json / data.js / photos/.
ROOT = _env_path("POLITIDEX_DATA_ROOT", ".")
RAW = ROOT / "data" / "raw"
CAREER = ROOT / "data" / "career"
OUT = _env_path("POLITIDEX_MOCKUP_OUT", ".")
PHOTOS = OUT / "photos"
TZ = ZoneInfo("America/Chicago")

ORG_TP = {
    "C": "Corporation",
    "L": "Labor organization",
    "M": "Membership organization",
    "T": "Trade association",
    "V": "Cooperative",
    "W": "Corporation without capital stock",
}

# Curated seeds for a balanced 12 D / 12 R, 8 Senate / 16 House, geographic spread.
# The script keeps a seed only when the member is current and the member file exists.
SEEDS = [
    # Senate D (4)
    "B001230",  # Tammy Baldwin, WI (House→Senate, leadership) — featured entry
    "C000127",  # Maria Cantwell, WA (House→Senate)
    "H001042",  # Mazie Hirono, HI (House→Senate)
    "H001046",  # Martin Heinrich, NM (House→Senate)
    # Senate R (4)
    "B001243",  # Marsha Blackburn, TN (House→Senate)
    "C001047",  # Shelley Moore Capito, WV (House→Senate)
    "M001153",  # Lisa Murkowski, AK
    "B001236",  # John Boozman, AR (House→Senate)
    # House D (8), unique states
    "P000613",  # Jimmy Panetta, CA
    "C001069",  # Joe Courtney, CT
    "M001143",  # Betty McCollum, MN
    "S001185",  # Terri A. Sewell, AL
    "T000481",  # Rashida Tlaib, MI
    "S001145",  # Janice D. Schakowsky, IL
    "B001278",  # Suzanne Bonamici, OR
    "D000631",  # Madeleine Dean, PA
    # House R (8), unique states; CA pairs with Panetta
    "T000478",  # Claudia Tenney, NY
    "D000628",  # Neal P. Dunn, FL
    "H001067",  # Richard Hudson, NC
    "K000397",  # Young Kim, CA
    "J000289",  # Jim Jordan, OH
    "M001215",  # Mariannette Miller-Meeks, IA
    "P000048",  # August Pfluger, TX
    "S001148",  # Michael K. Simpson, ID
]
FEATURED_BIOGUIDE = "B001230"

# Extra fill pools if seeds fail or we need state diversity (party, chamber)
FILL_BIOGUIDES = []  # filled at runtime from all current members


def slugify(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def load_json(p: Path):
    return json.loads(p.read_text())


def iso_to_central(iso: str | None) -> dict | None:
    if not iso:
        return None
    raw = iso.strip()
    if raw.endswith("Z"):
        raw = raw[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(raw)
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    local = dt.astimezone(TZ)
    label = local.strftime("%b %-d, %Y, %-I:%M %p %Z")
    # %-d may not work on all; fallback
    if "%-" in label or " %- " in local.strftime("%b %-d, %Y"):
        label = local.strftime("%b %d, %Y, %I:%M %p %Z").replace(" 0", " ").replace(" 0", " ")
        # simpler:
        label = f"{local.strftime('%b')} {local.day}, {local.year}, {local.strftime('%-I:%M %p %Z')}" if False else (
            f"{local.strftime('%b')} {local.day}, {local.year}, {local.strftime('%I:%M %p').lstrip('0')} {local.tzname()}"
        )
    return {"iso": dt.astimezone(timezone.utc).isoformat(), "display": label, "zone": "America/Chicago"}


def money(n) -> str | None:
    if n is None:
        return None
    try:
        v = float(n)
    except (TypeError, ValueError):
        return None
    # FEC cents sometimes already dollars with decimals
    sign = "-" if v < 0 else ""
    v = abs(v)
    return f"{sign}${v:,.2f}"


def short_committee(name: str) -> str:
    n = name.strip()
    n = re.sub(r"^U\.S\. Senate Committee on the ", "", n, flags=re.I)
    n = re.sub(r"^U\.S\. Senate Committee on ", "", n, flags=re.I)
    n = re.sub(r"^Senate Committee on the ", "", n, flags=re.I)
    n = re.sub(r"^Senate Committee on ", "", n, flags=re.I)
    n = re.sub(r"^Committee on the ", "", n, flags=re.I)
    n = re.sub(r"^Committee on ", "", n, flags=re.I)
    n = re.sub(r"^House Committee on the ", "", n, flags=re.I)
    n = re.sub(r"^House Committee on ", "", n, flags=re.I)
    n = re.sub(r"^House Permanent Select Committee on ", "", n, flags=re.I)
    n = re.sub(r"^Permanent Select Committee on ", "", n, flags=re.I)
    n = re.sub(r"^Select Committee on the ", "", n, flags=re.I)
    n = re.sub(r"^Select Committee on ", "", n, flags=re.I)
    n = re.sub(r"^Joint Committee on the ", "", n, flags=re.I)
    n = re.sub(r"^Joint Committee on ", "", n, flags=re.I)
    n = re.sub(r"^Joint Economic Committee$", "Joint Economic", n, flags=re.I)
    n = re.sub(r"^Joint Committee of Congress on the Library$", "Library (Joint)", n, flags=re.I)
    return n


def parse_weball() -> dict[str, dict]:
    zpath = RAW / "fec" / "moneyflow" / "weball26.zip"
    out = {}
    with zipfile.ZipFile(zpath) as z:
        with z.open("weball26.txt") as f:
            for raw in f:
                line = raw.decode("latin-1").rstrip("\n")
                p = line.split("|")
                if len(p) < 29:
                    continue
                cand = p[0]
                def num(i):
                    try:
                        return float(p[i]) if p[i] not in ("", None) else None
                    except ValueError:
                        return None
                row = {
                    "candidate_id": cand,
                    "name": p[1],
                    "receipts": num(5),
                    "disbursements": num(7),
                    "cash_on_hand_end": num(10),
                    "individual_contributions": num(17),
                    "other_pol_cmte_contrib": num(25),
                    "party_contrib": num(26),
                    "coverage_end": p[27] or None,
                }
                out[cand] = row
    return out


def parse_cm() -> dict[str, dict]:
    # 15 fields, see FEC committee-master description (party then filing freq)
    out = {}
    with open(RAW / "fec" / "unpacked" / "cm.txt", encoding="latin-1") as f:
        for line in f:
            p = line.rstrip("\n").split("|")
            if len(p) < 14:
                continue
            cid = p[0]
            out[cid] = {
                "committee_id": cid,
                "name": p[1],
                "designation": p[8],
                "type": p[9],
                "org_tp": p[12] or None,
                "org_label": ORG_TP.get(p[12]) if p[12] else None,
                "connected_org": p[13] or None,
            }
    return out


def pas2_totals(cand_ids: set[str]) -> dict[str, dict[str, float]]:
    """Net 24K committee contributions to a candidate, excluding memo rows."""
    # cand_id -> giver_cmte_id -> amount
    out = defaultdict(lambda: defaultdict(float))
    path = RAW / "fec" / "unpacked" / "itpas2.txt"
    with open(path, encoding="latin-1") as f:
        for line in f:
            p = line.rstrip("\n").split("|")
            if len(p) < 20:
                continue
            if p[5] != "24K":
                continue
            if p[19] == "X":
                continue
            cand = p[16]
            if cand not in cand_ids:
                continue
            giver = p[0]
            try:
                amt = float(p[14]) if p[14] else 0.0
            except ValueError:
                continue
            out[cand][giver] += amt
    return out


def load_committees():
    hd_path = RAW / "committees" / "house-MemberData.xml"
    hd = ET.parse(hd_path).getroot()
    publish = hd.get("publish-date")
    hcom = {}
    for c in hd.iter("committee"):
        code = c.get("comcode")
        name = c.findtext("committee-fullname")
        if code and name:
            hcom[code] = name
    hassign = {}
    for m in hd.iter("member"):
        b = m.findtext("member-info/bioguideID")
        if not b:
            continue
        rows = []
        for c in m.findall("committee-assignments/committee"):
            rows.append({"code": c.get("comcode"), "leadership": c.get("leadership") or None, "chamber": "house"})
        hassign[b] = rows

    # Senate XML, full committee only
    legs = load_json(RAW / "legislators-current.json")
    lastname_state = {}
    for p in legs:
        t = p["terms"][-1]
        if t["type"] == "sen":
            lastname_state[(p["name"]["last"].lower(), t["state"])] = p["id"]["bioguide"]
    sassign = defaultdict(list)
    senate_names = {}
    senate_dates = []
    for f in sorted((RAW / "committees").glob("senate-*.xml")):
        r = ET.parse(f).getroot()
        code = re.search(r"senate-(\w+)\.xml", f.name).group(1)
        cname = r.findtext(".//committee_name")
        if cname:
            senate_names[code] = cname
        # date if present
        for attr in ("publish-date", "date", "updated"):
            if r.get(attr):
                senate_dates.append(r.get(attr))
        # also text dates
        cdt = r.findtext(".//date") or r.findtext(".//convened") or r.findtext(".//updated")
        if cdt:
            senate_dates.append(cdt)
        for mem in r.findall("committees/members/member"):
            last = (mem.findtext("name/last") or "").strip()
            st = (mem.findtext("state") or "").strip()
            b = lastname_state.get((last.lower(), st))
            if b:
                sassign[b].append({
                    "code": code,
                    "name": cname,
                    "role": (mem.findtext("position") or "").strip() or "Member",
                    "chamber": "senate",
                })
    return {
        "house_names": hcom,
        "house_assign": hassign,
        "senate_names": senate_names,
        "senate_assign": sassign,
        "house_publish_date": publish,
        "senate_dates": senate_dates,
    }


def official_photo_url(depiction: dict | None, bioguide: str) -> tuple[str | None, str | None]:
    if depiction and depiction.get("imageUrl"):
        attr = depiction.get("attribution") or "Official congressional depiction"
        # strip HTML tags from attribution for display
        attr_txt = re.sub(r"<[^>]+>", "", attr).strip() or "Official congressional depiction"
        return depiction["imageUrl"], attr_txt
    # official bioguide pattern as fallback (may 404)
    return f"https://bioguide.congress.gov/bioguide/photo/{bioguide[0]}/{bioguide}.jpg", "Biographical Directory of the United States Congress"


def download_photo(url: str, bioguide: str) -> str | None:
    dest = PHOTOS / f"{bioguide}.jpg"
    if dest.exists() and dest.stat().st_size > 1000:
        return f"photos/{bioguide}.jpg"
    try:
        req = Request(url, headers={"User-Agent": "PolitidexMockup/1.0 (public official photo; local visual mockup)"})
        with urlopen(req, timeout=20) as r:
            data = r.read()
        if not data or len(data) < 500:
            return None
        dest.write_bytes(data)
        return f"photos/{bioguide}.jpg"
    except Exception as e:
        print(f"photo fail {bioguide} {url}: {type(e).__name__}: {e}")
        return None


def term_count(terms: list) -> int:
    return len(terms)


def career_stages(terms: list) -> list[dict]:
    """Collapse consecutive terms in the same chamber+state+district into stages."""
    stages = []
    for t in terms:
        chamber = t.get("chamber") or ("Senate" if t.get("type") == "sen" else "House of Representatives" if t.get("type") == "rep" else t.get("type"))
        state = t.get("state") or t.get("stateCode") or t.get("stateName")
        district = t.get("district")
        start = t.get("startYear") or (t.get("start") or "")[:4]
        end = t.get("endYear") if "endYear" in t else ((t.get("end") or "")[:4] or None)
        if end in ("", None):
            end = None
        try:
            start_i = int(start) if start else None
        except ValueError:
            start_i = None
        try:
            end_i = int(end) if end else None
        except ValueError:
            end_i = None
        key = (chamber, state, None if district is None else str(district))
        prev = (stages[-1]["chamber"], stages[-1]["state"], None if stages[-1]["district"] is None else str(stages[-1]["district"])) if stages else None
        if stages and prev == key:
            stages[-1]["end_year"] = end_i
            stages[-1]["congress_end"] = t.get("congress") or stages[-1].get("congress_end")
        else:
            stages.append({
                "chamber": chamber,
                "state": state,
                "district": district,
                "start_year": start_i,
                "end_year": end_i,
                "congress_start": t.get("congress"),
                "congress_end": t.get("congress"),
            })
    return stages


def flavor_from_stages(name: str, chamber_now: str, state_name: str, district, stages: list) -> str:
    if chamber_now == "senate":
        office = f"a United States Senator from {state_name}"
    else:
        if district in (None, 0, "At Large", "At-Large"):
            seat = f"{state_name}'s at-large seat" if state_name else "an at-large House seat"
        else:
            seat = f"{state_name}'s {district}{'th' if not str(district).endswith(('11','12','13')) and str(district)[-1]=='3' else 'st' if str(district).endswith('1') and not str(district).endswith('11') else 'nd' if str(district).endswith('2') and not str(district).endswith('12') else 'rd' if str(district).endswith('3') and not str(district).endswith('13') else 'th'} congressional district"
            # fix ordinal properly below
            seat = None
        if seat is None:
            seat = f"{state_name}'s {ordinal(district)} congressional district"
        office = f"a United States Representative from {seat}"
    # first stage start
    start = None
    current_stage = stages[-1] if stages else None
    if current_stage:
        start = current_stage.get("start_year")
    sentence = f"{name} is {office}"
    if start:
        sentence += f", serving in the current chamber since {start}"
    sentence += "."
    # previous congressional chamber
    prior = [s for s in stages[:-1]]
    if prior:
        bits = []
        for s in prior:
            ch = "the U.S. Senate" if "Senate" in str(s["chamber"]) else "the U.S. House of Representatives"
            years = f"{s['start_year']}–{s['end_year'] or 'present'}"
            place = s["state"]
            if s["district"] not in (None,):
                if s["district"] not in (0, "At Large", "At-Large"):
                    place = f"{s['state']}-{s['district']}"
                else:
                    place = f"{s['state']} at-large"
            bits.append(f"{ch} ({place}, {years})")
        sentence += " Previously served in " + "; then ".join(bits) + "."
    return sentence


def ordinal(n) -> str:
    try:
        n = int(n)
    except (TypeError, ValueError):
        return str(n)
    if 10 <= n % 100 <= 20:
        suf = "th"
    else:
        suf = {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suf}"


def coverage_end_display(mmddyyyy: str | None) -> dict | None:
    if not mmddyyyy:
        return None
    try:
        dt = datetime.strptime(mmddyyyy, "%m/%d/%Y").replace(tzinfo=TZ)
    except ValueError:
        try:
            dt = datetime.strptime(mmddyyyy, "%m/%d/%Y")
            return {"iso": None, "display": mmddyyyy, "zone": None, "raw": mmddyyyy}
        except ValueError:
            return {"iso": None, "display": mmddyyyy, "zone": None, "raw": mmddyyyy}
    return {"iso": dt.isoformat(), "display": f"{dt.strftime('%b')} {dt.day}, {dt.year}", "zone": "America/Chicago", "raw": mmddyyyy}


def party_group(party: str) -> str | None:
    p = (party or "").lower()
    if p.startswith("dem"):
        return "D"
    if p.startswith("rep"):
        return "R"
    if p.startswith("ind"):
        return "I"
    return None


def main():
    legs = load_json(RAW / "legislators-current.json")
    legs_by = {p["id"]["bioguide"]: p for p in legs}
    career = load_json(CAREER / "congress.json")
    career_ret = iso_to_central(career.get("retrieved_at"))
    fec_members = load_json(CAREER / "fec-members.json")
    fec_ret = iso_to_central(fec_members.get("retrieved_at"))
    sources = load_json(RAW / "fec" / "moneyflow" / "sources.json")
    fec_bulk_ret = iso_to_central(sources.get("retrieved_at"))
    weball_mod = sources["files"]["weball"].get("last_modified")
    pas2_mod = sources["files"]["pas2"].get("last_modified")
    cm_mod = sources["files"]["cm"].get("last_modified")

    weball = parse_weball()
    cm = parse_cm()
    comm = load_committees()

    # Build a record for every current member we have a Congress.gov member file for
    all_rows = []
    member_dir = RAW / "congress" / "member"
    for bio, leg in legs_by.items():
        mp = member_dir / f"{bio}.json"
        if not mp.exists():
            continue
        rawm = load_json(mp)
        mem = rawm.get("member") or {}
        if mem.get("currentMember") is False:
            continue
        last_term = (mem.get("terms") or [{}])[-1]
        chamber = "senate" if "Senate" in str(last_term.get("chamber") or "") else "house"
        party_hist = mem.get("partyHistory") or []
        party_name = party_hist[-1]["partyName"] if party_hist else None
        party_abbr = party_hist[-1]["partyAbbreviation"] if party_hist else None
        if not party_name:
            lp = (leg["terms"][-1].get("party") or "")
            party_name = lp
            party_abbr = party_group(lp)
        state_name = mem.get("state") or last_term.get("stateName")
        state_code = last_term.get("stateCode") or leg["terms"][-1].get("state")
        district = mem.get("district") if chamber == "house" else None
        if district is None and chamber == "house":
            district = last_term.get("district") or leg["terms"][-1].get("district")
        name = mem.get("directOrderName") or leg["name"].get("official_full")
        depiction = mem.get("depiction") or {}
        photo_url, photo_attr = official_photo_url(depiction, bio)
        cdata = career.get("members", {}).get(bio) or {}
        terms = cdata.get("terms") or mem.get("terms") or []
        stages = career_stages(terms if cdata.get("terms") else terms)
        # leadership current
        leads = []
        for r in leg.get("leadership_roles") or []:
            if r.get("end"):
                continue
            leads.append({"title": r.get("title"), "chamber": r.get("chamber"), "start": r.get("start")})
        # committees
        committees = []
        if chamber == "house":
            for row in comm["house_assign"].get(bio, []):
                nm = comm["house_names"].get(row["code"])
                if not nm:
                    continue
                role = row["leadership"] or "Member"
                committees.append({
                    "name": nm,
                    "short": short_committee(nm),
                    "code": row["code"],
                    "role": role,
                    "source_name": "Office of the Clerk, U.S. House (MemberData.xml)",
                    "source_url": "https://clerk.house.gov/xml/lists/MemberData.xml",
                    "as_of_label": comm["house_publish_date"],
                })
        else:
            for row in comm["senate_assign"].get(bio, []):
                nm = row["name"] or comm["senate_names"].get(row["code"])
                if not nm:
                    continue
                committees.append({
                    "name": nm,
                    "short": short_committee(nm),
                    "code": row["code"],
                    "role": row["role"] or "Member",
                    "source_name": "U.S. Senate committee roster XML",
                    "source_url": "https://www.senate.gov/committees/membership.htm",
                    "as_of_label": None,
                })
        # FEC totals
        fec_ids = list(leg.get("id", {}).get("fec") or [])
        fec_row = None
        chosen_fec = None
        for fid in fec_ids:
            wr = weball.get(fid)
            if not wr:
                continue
            if not fec_row or (wr.get("receipts") or 0) > (fec_row.get("receipts") or 0):
                fec_row = wr
                chosen_fec = fid
        # bills window: most recent 119th from career file, titles from sponsored raw
        sponsored_count = cdata.get("sponsored_bill_count")
        if sponsored_count is None:
            sponsored_count = (mem.get("sponsoredLegislation") or {}).get("count")
        bills = []
        sp_path = RAW / "congress" / "sponsored" / f"{bio}.json"
        sp_ret = None
        if sp_path.exists():
            sp = load_json(sp_path)
            sp_ret = iso_to_central(sp.get("_retrieved_at"))
            for it in sp.get("sponsoredLegislation") or []:
                if it.get("congress") != 119:
                    continue
                # Amendments appear on this list without a bill type/number; the career
                # compilation already excludes them from sponsored_bill_count.
                typ = it.get("type") or ""
                num = it.get("number") or ""
                if not typ or not num or it.get("amendmentNumber"):
                    continue
                title = it.get("title") or None
                policy = (it.get("policyArea") or {}).get("name") or None
                public_url = None
                # public congress.gov URL
                type_slug = {
                    "HR": "house-bill", "S": "senate-bill", "HRES": "house-resolution",
                    "SRES": "senate-resolution", "HJRES": "house-joint-resolution",
                    "SJRES": "senate-joint-resolution", "HCONRES": "house-concurrent-resolution",
                    "SCONRES": "senate-concurrent-resolution",
                }.get(typ.upper())
                if type_slug and num:
                    public_url = f"https://www.congress.gov/bill/119th-congress/{type_slug}/{num}"
                bills.append({
                    "congress": 119,
                    "type": typ,
                    "number": num,
                    "label": f"{typ} {num}",
                    "title": title,
                    "introduced": it.get("introducedDate"),
                    "policy_area": policy,
                    "url": public_url,
                })
                if len(bills) >= 8:
                    break
        member_ret = iso_to_central(rawm.get("_retrieved_at"))
        cosponsor_count = (mem.get("cosponsoredLegislation") or {}).get("count")
        senate_class = None
        if chamber == "senate":
            senate_class = leg["terms"][-1].get("class")
        region = state_name or state_code
        if chamber == "house":
            if district in (0, "0", None, "At Large", "At-Large"):
                region_detail = f"{state_name} at-large" if state_name else f"{state_code} at-large"
            else:
                region_detail = f"{state_name}'s {ordinal(district)} district"
        else:
            region_detail = f"{state_name}" + (f", Class {senate_class}" if senate_class else "")

        category = "U.S. Senator" if chamber == "senate" else "U.S. Representative"
        flavor = flavor_from_stages(name, chamber, state_name, district, stages)

        all_rows.append({
            "bioguide": bio,
            "slug": slugify(name) + (f"-{state_code.lower()}" if False else ""),
            "name": name,
            "last": mem.get("lastName") or leg["name"]["last"],
            "party": party_name,
            "party_abbr": party_abbr if party_abbr in ("D", "R", "I") else party_group(party_name or "") or party_abbr,
            "state": state_code,
            "state_name": state_name,
            "chamber": chamber,
            "chamber_label": "Senate" if chamber == "senate" else "House",
            "district": district,
            "senate_class": senate_class,
            "region": region_detail,
            "category": category,
            "photo_url": photo_url,
            "photo_attribution": photo_attr,
            "photo_local": None,
            "terms_count": len(terms) if terms else None,
            "first_year": cdata.get("first_year"),
            "stages": stages,
            "committees": committees,
            "leadership": leads,
            "sponsored_bill_count": sponsored_count,
            "cosponsored_count": cosponsor_count,
            "bills_119": bills,
            "flavor": flavor,
            "fec_candidate_id": chosen_fec,
            "fec_ids": fec_ids,
            "receipts": fec_row["receipts"] if fec_row else None,
            "receipts_display": money(fec_row["receipts"]) if fec_row else None,
            "pac_total": fec_row["other_pol_cmte_contrib"] if fec_row else None,
            "pac_total_display": money(fec_row["other_pol_cmte_contrib"]) if fec_row else None,
            "fec_coverage_end": coverage_end_display(fec_row["coverage_end"]) if fec_row else None,
            "pacs": [],  # filled for selected set
            "sources": {
                "member_retrieved": member_ret,
                "career_retrieved": career_ret,
                "sponsored_retrieved": sp_ret,
                "fec_bulk_retrieved": fec_bulk_ret,
                "congress_member_url": f"https://www.congress.gov/member/{slugify(name)}/{bio}",
                "bioguide_url": f"https://bioguide.congress.gov/search/bio/{bio}",
                "fec_candidate_url": f"https://www.fec.gov/data/candidate/{chosen_fec}/" if chosen_fec else None,
            },
            "has_photo_url": bool(depiction.get("imageUrl")),
            "has_committees": bool(committees),
            "has_receipts": fec_row is not None and fec_row.get("receipts") is not None,
            "house_and_senate": any("House" in str(s["chamber"]) for s in stages) and any("Senate" in str(s["chamber"]) for s in stages),
        })

    # unique slugs
    used = set()
    for r in all_rows:
        s = slugify(r["name"])
        if s in used:
            s = f"{s}-{r['state'].lower()}"
        used.add(s)
        r["slug"] = s

    def completeness(r):
        return sum([
            3 if r["has_photo_url"] else 0,
            2 if r["has_committees"] else 0,
            2 if r["has_receipts"] else 0,
            1 if r["sponsored_bill_count"] else 0,
            2 if r["house_and_senate"] else 0,
            1 if r["leadership"] else 0,
            1 if r["bills_119"] else 0,
        ])

    by_bio = {r["bioguide"]: r for r in all_rows}

    # Select 24: locked, previously validated roster (12 D / 12 R, 8 Senate / 16 House).
    selected = []
    missing = []
    for b in SEEDS:
        if b in by_bio:
            selected.append(by_bio[b])
        else:
            missing.append(b)
    if missing or len(selected) != 24:
        raise SystemExit(f"locked roster incomplete: have {len(selected)}, missing {missing}")
    d = sum(1 for r in selected if r["party_abbr"] == "D")
    r_ = sum(1 for r in selected if r["party_abbr"] == "R")
    if d != 12 or r_ != 12:
        raise SystemExit(f"party balance failed: D={d} R={r_}")
    print("locked roster", len(selected), "D/R", d, r_)


    # Number: state name, Senate first, then last name
    selected.sort(key=lambda r: (r["state_name"] or r["state"] or "", 0 if r["chamber"]=="senate" else 1, r["last"], r["name"]))
    for i, r in enumerate(selected, 1):
        r["number"] = i
        r["number_label"] = f"{i:03d}"

    # PAC aggregates for selected FEC ids only
    cand_ids = set()
    for r in selected:
        cand_ids.update(r["fec_ids"] or [])
    print("aggregating pas2 for", len(cand_ids), "candidate ids")
    pac_map = pas2_totals(cand_ids)
    for r in selected:
        # merge all fec ids for this member, but prefer chosen, still include others for completeness of this cycle
        totals = defaultdict(float)
        for fid in r["fec_ids"] or []:
            for giver, amt in pac_map.get(fid, {}).items():
                totals[giver] += amt
        rows = []
        for giver, amt in sorted(totals.items(), key=lambda kv: -kv[1]):
            if amt <= 0:
                continue
            info = cm.get(giver) or {}
            rows.append({
                "committee_id": giver,
                "name": info.get("name") or giver,
                "amount": amt,
                "amount_display": money(amt),
                "org_tp": info.get("org_tp"),
                "org_label": info.get("org_label"),
                "connected_org": info.get("connected_org"),
                "source_name": "Federal Election Commission (pas2 committee-to-candidate contributions, type 24K, memo rows excluded)",
                "source_url": f"https://www.fec.gov/data/receipts/pac-party/?recipient_committee_id=&candidate_id={r['fec_candidate_id']}&two_year_transaction_period=2026" if r["fec_candidate_id"] else "https://www.fec.gov/data/receipts/pac-party/",
                "fec_committee_url": f"https://www.fec.gov/data/committee/{giver}/",
            })
            if len(rows) == 5:
                break
        r["pacs"] = rows

    # Download photos
    for r in selected:
        if r["photo_url"]:
            local = download_photo(r["photo_url"], r["bioguide"])
            r["photo_local"] = local

    featured = next(r for r in selected if r["bioguide"] == FEATURED_BIOGUIDE)

    # prev/next around featured in catalog order
    idx = selected.index(featured)
    prev_m = selected[idx - 1] if idx > 0 else None
    next_m = selected[idx + 1] if idx < len(selected) - 1 else None

    # slim output
    def slim(r, full=False):
        out = {
            "number": r["number"],
            "number_label": r["number_label"],
            "bioguide": r["bioguide"],
            "slug": r["slug"],
            "name": r["name"],
            "party": r["party"],
            "party_abbr": r["party_abbr"],
            "state": r["state"],
            "state_name": r["state_name"],
            "chamber": r["chamber"],
            "chamber_label": r["chamber_label"],
            "district": r["district"],
            "senate_class": r["senate_class"],
            "region": r["region"],
            "category": r["category"],
            "photo": r["photo_local"],
            "photo_url": r["photo_url"] if not r["photo_local"] else None,
            "photo_attribution": r["photo_attribution"],
            "committees": [{"short": c["short"], "name": c["name"], "role": c["role"], "code": c["code"]} for c in r["committees"]],
        }
        if full:
            out.update({
                "terms_count": r["terms_count"],
                "first_year": r["first_year"],
                "stages": r["stages"],
                "leadership": r["leadership"],
                "committees_full": r["committees"],
                "sponsored_bill_count": r["sponsored_bill_count"],
                "cosponsored_count": r["cosponsored_count"],
                "bills_119": r["bills_119"],
                "flavor": r["flavor"],
                "fec_candidate_id": r["fec_candidate_id"],
                "receipts": r["receipts"],
                "receipts_display": r["receipts_display"],
                "pac_total": r["pac_total"],
                "pac_total_display": r["pac_total_display"],
                "fec_coverage_end": r["fec_coverage_end"],
                "pacs": r["pacs"],
                "sources": r["sources"],
            })
        return out

    payload = {
        "mockup": True,
        "title": "Politidex field guide mockup",
        "note": "Visual mockup only. Not the live site and not a production deploy. Values are taken from official source files in the Politidex working copy. data/build/site was not present, so OpenFEC profile aggregates were not used; FEC figures come from the official 2025–26 weball and pas2 bulk files. The live people index remains off pending legal and privacy review.",
        "disclaimer": "A reported contribution or committee assignment is a fact in the public record. It is not, by itself, evidence of coordination, influence, or wrongdoing.",
        "contacts": {
            "editor": "editor@politidex.icu",
            "corrections": "corrections@politidex.icu",
        },
        "cycle": "2025–26",
        "sources_meta": {
            "career_congress": {
                "file": "data/career/congress.json",
                "retrieved": career_ret,
                "source_name": career.get("source_name"),
                "source_url": career.get("source_url"),
                "notes": [career.get("sponsored_bills_note"), career.get("committee_note")],
            },
            "congress_member_api": {
                "file": "data/raw/congress/member/{bioguide}.json",
                "source_name": "Congress.gov",
            },
            "house_committees": {
                "file": "data/raw/committees/house-MemberData.xml",
                "publish_date": comm["house_publish_date"],
                "source_name": "Office of the Clerk, U.S. House",
                "source_url": "https://clerk.house.gov/xml/lists/MemberData.xml",
            },
            "senate_committees": {
                "file": "data/raw/committees/senate-*.xml",
                "source_name": "U.S. Senate committee roster XML",
                "dates_found_in_xml": comm["senate_dates"],
            },
            "legislators": {
                "file": "data/raw/legislators-current.json",
                "source_name": "unitedstates/congress-legislators",
                "source_url": "https://unitedstates.github.io/congress-legislators/legislators-current.json",
                "retrieved": None,
                "note": "Retrieval date is not stored in this working copy. Used for current chamber leadership titles and Senate class.",
            },
            "fec_weball": {
                "file": "data/raw/fec/moneyflow/weball26.zip",
                "retrieved": fec_bulk_ret,
                "last_modified": weball_mod,
                "source_url": "https://www.fec.gov/files/bulk-downloads/2026/weball26.zip",
                "description_url": "https://www.fec.gov/campaign-finance-data/all-candidates-file-description/",
                "note": "When a member has more than one FEC candidate ID, the 2025–26 row with the larger total receipts is shown, matching the production ingest rule.",
            },
            "fec_pas2": {
                "file": "data/raw/fec/unpacked/itpas2.txt",
                "retrieved": fec_bulk_ret,
                "last_modified": pas2_mod,
                "source_url": "https://www.fec.gov/files/bulk-downloads/2026/pas226.zip",
                "note": "Top PAC committees are net transaction type 24K amounts in the 2025–26 pas2 file, memo-coded rows excluded. This is a bulk-file reconstruction; production profiles use OpenFEC Schedule B-by-recipient aggregates, which were not in this working copy (data/build/fec-pac.json is missing).",
            },
            "fec_cm": {
                "file": "data/raw/fec/unpacked/cm.txt",
                "last_modified": cm_mod,
                "source_url": "https://www.fec.gov/files/bulk-downloads/2026/cm26.zip",
            },
        },
        "featured_slug": featured["slug"],
        "featured_bioguide": featured["bioguide"],
        "prev_slug": prev_m["slug"] if prev_m else None,
        "next_slug": next_m["slug"] if next_m else None,
        "members": [slim(r, full=True) for r in selected],
    }
    outp = OUT / "members.json"
    outp.write_text(json.dumps(payload, indent=2, ensure_ascii=False))
    print("wrote", outp, "members", len(selected))
    print("featured", featured["number_label"], featured["name"], featured["party"], featured["state"], "photo", featured["photo_local"])
    print("D/R", sum(1 for r in selected if r["party_abbr"]=="D"), sum(1 for r in selected if r["party_abbr"]=="R"))
    print("S/H", sum(1 for r in selected if r["chamber"]=="senate"), sum(1 for r in selected if r["chamber"]=="house"))
    print("states", sorted({r["state"] for r in selected}))
    for r in selected:
        gaps = []
        if not r["photo_local"]:
            gaps.append("photo")
        if not r["committees"]:
            gaps.append("committees")
        if r["receipts"] is None:
            gaps.append("receipts")
        if not r["pacs"]:
            gaps.append("pacs")
        print(f"  {r['number_label']} {r['party_abbr']} {r['chamber_label'][0]} {r['state']:2} {r['name']}  receipts={r['receipts_display']} committees={len(r['committees'])} bills={r['sponsored_bill_count']} pacs={len(r['pacs'])} gaps={gaps or '-'}")

if __name__ == "__main__":
    main()
