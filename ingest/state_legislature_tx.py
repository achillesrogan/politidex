"""Texas Legislature pilot: current state legislators from official records.

Open States / Plural Policy bulk YAML is used only as an index. Every published
name, district, chamber, and party is confirmed against official Texas sources:
  - https://house.texas.gov/members/
  - https://senate.texas.gov/members.php
  - official member pages
  - https://lrl.texas.gov/legeLeaders/members/membersearch.cfm (party)

Personal emails, phones, residential or district street addresses, and other
PII from the index or member pages are dropped. Output profiles use
/p/tx-sen-<district> and /p/tx-rep-<district>.

  python3 ingest/state_legislature_tx.py --download
  python3 ingest/state_legislature_tx.py --people-dir PATH --house-html PATH ...
"""
from __future__ import annotations

import argparse
import hashlib
import html as html_lib
import io
import json
import re
import sys
import unicodedata
import zipfile
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, fetch, now_iso, write_json

SITE = BUILD / "site"
OPENSTATES_ZIP = "https://codeload.github.com/openstates/people/zip/refs/heads/main"
OPENSTATES_PAGE = "https://open.pluralpolicy.com/data/"
HOUSE_ROSTER = "https://house.texas.gov/members/"
SENATE_ROSTER = "https://senate.texas.gov/members.php"
LRL_HOUSE = "https://lrl.texas.gov/legeLeaders/members/membersearch.cfm?leg=89&chamber=H"
LRL_SENATE = "https://lrl.texas.gov/legeLeaders/members/membersearch.cfm?leg=89&chamber=S"
HOUSE_JOURNAL = "https://journals.house.texas.gov/"
SENATE_JOURNAL = "https://journals.senate.texas.gov/"
CAPITOL = "https://capitol.texas.gov/"
WRM = "https://wrm.capitol.texas.gov/"

PII_KEYS = {
    "email", "phone", "voice", "fax", "address", "capitol_address", "district_address",
    "capitol_voice", "district_voice", "birth_date", "street", "city", "zip",
}
PHONE_RE = re.compile(r"\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}")
EMAIL_RE = re.compile(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", re.I)
PARTY_MAP = {
    "D": "Democratic",
    "R": "Republican",
    "DEMOCRAT": "Democratic",
    "DEMOCRATIC": "Democratic",
    "REPUBLICAN": "Republican",
}
NAME_SUFFIXES = {"jr", "sr", "ii", "iii", "iv", "2nd", "3rd"}
JS_UNICODE_ESCAPE = re.compile(r"\\u([0-9a-fA-F]{4})")


def claim_id(*parts):
    return "c_" + hashlib.sha1("|".join(map(str, parts)).encode()).hexdigest()[:14]


def official_texas_host(url):
    parsed = urlparse(str(url or ""))
    host = (parsed.hostname or "").lower().rstrip(".")
    if parsed.scheme != "https" or not host:
        return False
    allowed = (
        host == "house.texas.gov" or host.endswith(".house.texas.gov")
        or host == "senate.texas.gov" or host.endswith(".senate.texas.gov")
        or host == "capitol.texas.gov" or host.endswith(".capitol.texas.gov")
        or host == "lrl.texas.gov" or host.endswith(".lrl.texas.gov")
        or host == "journals.house.texas.gov"
        or host == "journals.senate.texas.gov"
        or host.endswith(".state.tx.us")
        or host == "www.sos.texas.gov" or host == "sos.texas.gov"
    )
    return allowed


def slug_for(chamber, district):
    prefix = "tx-sen" if chamber in ("upper", "senate", "sldu") else "tx-rep"
    return f"{prefix}-{int(district)}"


def party_name(value):
    text = str(value or "").strip()
    return PARTY_MAP.get(text.upper(), text or None)


def strip_html(value):
    text = html_lib.unescape(re.sub(r"<[^>]+>", " ", str(value or "")))
    return re.sub(r"\s+", " ", text).strip()


def decode_official_text(value):
    """Decode HTML entities and JavaScript \\uXXXX escapes used on official rosters."""
    text = html_lib.unescape(str(value or ""))
    return JS_UNICODE_ESCAPE.sub(lambda match: chr(int(match.group(1), 16)), text)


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
    for needle in ("p.o. box", "capitol address", "district address"):
        if needle in lowered:
            return True
    return False


def parse_openstates_yaml(text):
    """Minimal YAML reader for Open States person files. Index fields only."""
    name = None
    party = None
    chamber = None
    district = None
    person_id = None
    in_party = False
    in_roles = False
    current_role = {}
    roles = []
    for raw in str(text or "").splitlines():
        line = raw.rstrip()
        if line.startswith("id:"):
            person_id = line.split(":", 1)[1].strip()
        elif line.startswith("name:") and name is None:
            name = line.split(":", 1)[1].strip().strip("'\"")
        elif line.startswith("party:"):
            in_party = True
            in_roles = False
        elif line.startswith("roles:"):
            in_roles = True
            in_party = False
        elif line.startswith("offices:") or line.startswith("links:") or line.startswith("sources:"):
            if current_role:
                roles.append(current_role)
                current_role = {}
            in_roles = False
            in_party = False
        elif in_party and "name:" in line:
            party = line.split(":", 1)[1].strip().strip("'\"")
            in_party = False
        elif in_roles:
            if line.strip().startswith("- "):
                if current_role:
                    roles.append(current_role)
                current_role = {}
                rest = line.strip()[2:]
                if ":" in rest:
                    key, value = rest.split(":", 1)
                    current_role[key.strip()] = value.strip().strip("'\"")
            elif ":" in line:
                key, value = line.split(":", 1)
                current_role[key.strip()] = value.strip().strip("'\"")
    if current_role:
        roles.append(current_role)
    for role in roles:
        if role.get("type") in ("upper", "lower") and role.get("district"):
            chamber = role["type"]
            district = int(str(role["district"]).strip())
            break
    if not name or not chamber or not district:
        return None
    return {
        "openstates_id": person_id,
        "name": name,
        "index_party": party_name(party),
        "chamber": chamber,
        "district": district,
    }


def parse_house_roster(html):
    text = html_lib.unescape(str(html or ""))
    members = {}
    vacant = []
    for match in re.finditer(
        r'\{"member_name":"(.*?)","member_bill_code":(\d+),"id":(\d+),"image":"(.*?)","link":"(.*?)","active":(\d+)\}',
        text,
    ):
        name = decode_official_text(match.group(1).replace('\\"', '"')).strip()
        district = int(match.group(3))
        active = int(match.group(6))
        url = f"https://house.texas.gov/members/{district}"
        if not active or name.lower().startswith("district "):
            vacant.append(district)
            continue
        members[district] = {
            "name": display_house_name(name),
            "roster_name": name,
            "district": district,
            "chamber": "lower",
            "url": url,
            "roster_url": HOUSE_ROSTER,
        }
    return members, sorted(set(vacant))


def display_house_name(roster_name):
    text = str(roster_name or "").strip()
    if "," in text:
        last, first = [part.strip() for part in text.split(",", 1)]
        return f"{first} {last}".strip()
    return text


def parse_senate_roster(html):
    text = str(html or "")
    members = {}
    vacant = []
    for match in re.finditer(
        r'href="member\.php\?d=(\d+)"[^>]*>(.*?)</a><br><span class="shrinkb">District \1</span>',
        text,
        re.S,
    ):
        district = int(match.group(1))
        name = decode_official_text(strip_html(match.group(2))).replace("*", "").strip()
        url = f"https://senate.texas.gov/member.php?d={district}"
        if not name or "constituent services" in name.lower() or "vacant" in name.lower():
            vacant.append(district)
            continue
        members[district] = {
            "name": name,
            "roster_name": name,
            "district": district,
            "chamber": "upper",
            "url": url,
            "roster_url": SENATE_ROSTER,
        }
    return members, sorted(set(vacant))


def parse_lrl_rows(html, chamber):
    text = str(html or "")
    rows = []
    for match in re.finditer(r'<th data-text="([^"]+)"[^>]*>.*?</tr>', text, re.S):
        block = match.group(0)
        name_match = re.search(r'memberDisplay\.cfm\?memberID=(\d+)[^>]*>.*?&nbsp;&nbsp;\s*([^<]+)</a>', block, re.S)
        if not name_match:
            name_match = re.search(r'memberDisplay\.cfm\?memberID=(\d+)[^>]*>\s*([^<]+)</a>', block, re.S)
        cells = re.findall(r'<td class="results"[^>]*>\s*([^<]+)', block)
        district = None
        party = None
        for cell in cells:
            value = strip_html(cell)
            if value.isdigit() and district is None:
                district = int(value)
            elif value in ("D", "R"):
                party = party_name(value)
        if not name_match or not district:
            continue
        member_id = name_match.group(1)
        name = decode_official_text(strip_html(name_match.group(2)))
        rows.append({
            "name": name,
            "district": district,
            "chamber": chamber,
            "party": party,
            "member_id": member_id,
            "url": f"https://lrl.texas.gov/legeLeaders/members/memberDisplay.cfm?memberID={member_id}",
            "search_url": LRL_SENATE if chamber == "upper" else LRL_HOUSE,
        })
    return rows


def parse_lrl_search(html, chamber):
    rows = {}
    for row in parse_lrl_rows(html, chamber):
        rows[row["district"]] = row
    return rows


def fold_name(value):
    text = unicodedata.normalize("NFKD", decode_official_text(value))
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.lower().replace("lll", "iii")
    return text


def name_tokens(value):
    text = fold_name(value)
    nicknames = re.findall(r"[\"']([^\"']+)[\"']", text)
    text = re.sub(r"[\"'].*?[\"']", " ", text)
    text = re.sub(r"[^a-z\s]", " ", text)
    parts = [part for part in text.split() if part not in NAME_SUFFIXES]
    nicks = []
    for nick in nicknames:
        nicks.extend(part for part in re.sub(r"[^a-z\s]", " ", fold_name(nick)).split() if part not in NAME_SUFFIXES)
    return parts, nicks


def comma_swapped_name(value):
    text = decode_official_text(value).strip()
    if "," not in text:
        return None
    last, first = [part.strip() for part in text.split(",", 1)]
    if not last or not first:
        return None
    return f"{first} {last}"


def names_match_tokens(left, right):
    a, a_nicks = name_tokens(left)
    b, b_nicks = name_tokens(right)
    if not a or not b:
        return False
    if a[-1] != b[-1]:
        return False
    given_a = set(a[:-1] + a_nicks)
    given_b = set(b[:-1] + b_nicks)
    if given_a & given_b:
        return True
    initials_a = {part[0] for part in given_a if part}
    initials_b = {part[0] for part in given_b if part}
    if given_a and given_b and (a[0] == b[0] or a[0][0] == b[0][0]):
        return True
    if initials_a and initials_b and initials_a & initials_b and (
        any(len(part) == 1 for part in given_a) or any(len(part) == 1 for part in given_b)
    ):
        return True
    return False


def names_match(left, right):
    left_forms = [left]
    right_forms = [right]
    swapped_left = comma_swapped_name(left)
    swapped_right = comma_swapped_name(right)
    if swapped_left:
        left_forms.append(swapped_left)
    if swapped_right:
        right_forms.append(swapped_right)
    return any(names_match_tokens(a, b) for a in left_forms for b in right_forms)


def lrl_name_matches(lrl_row, roster_row):
    return names_match(lrl_row.get("name"), roster_row.get("name")) or names_match(
        lrl_row.get("name"), roster_row.get("roster_name")
    )


def resolve_lrl_row(roster_row, same_chamber_rows, other_chamber_rows):
    """Match an official LRL row by district and name, then by unique name.

    District-only fallback is used only when that seat has one LRL row and the
    names already match after folding. A stale district occupant is never kept.
    Chamber-transition matches require a unique name hit on the other chamber.
    """
    same_chamber_rows = list(same_chamber_rows or [])
    other_chamber_rows = list(other_chamber_rows or [])
    district = int(roster_row["district"])
    district_hits = [row for row in same_chamber_rows if int(row["district"]) == district]
    named_district = [row for row in district_hits if lrl_name_matches(row, roster_row)]
    if len(named_district) == 1:
        return named_district[0]
    if len(district_hits) == 1 and lrl_name_matches(district_hits[0], roster_row):
        return district_hits[0]
    same_name = [row for row in same_chamber_rows if lrl_name_matches(row, roster_row)]
    if len(same_name) == 1:
        return same_name[0]
    other_name = [row for row in other_chamber_rows if lrl_name_matches(row, roster_row)]
    if len(other_name) == 1:
        return other_name[0]
    return None


def last_name_token(name):
    parts, _nicks = name_tokens(name)
    if parts:
        return parts[-1]
    swapped = comma_swapped_name(name)
    if swapped:
        parts, _nicks = name_tokens(swapped)
        if parts:
            return parts[-1]
    return ""


def page_confirms(html, name, district, chamber):
    text = fold_name(strip_html(html))
    last = last_name_token(name)
    if last and last not in text:
        return False
    blob = fold_name(html)
    return f"district {int(district)}" in text or f"district: {int(district)}" in text or f"d={int(district)}" in blob


def excerpt_from_page(html, name, district):
    text = strip_html(html)
    title = ""
    for needle in (f"District {int(district)}", str(name or "")):
        if needle and needle.lower() in text.lower():
            title = needle
            break
    return f"{name}; District {int(district)}" + (f"; {title}" if title and title != name else "")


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


def official_member_url(chamber, district):
    if chamber == "upper":
        return f"https://senate.texas.gov/member.php?d={int(district)}"
    return f"https://house.texas.gov/members/{int(district)}"


def roll_call_url(chamber):
    return SENATE_JOURNAL if chamber == "upper" else HOUSE_JOURNAL


def build_legislator(index_row, roster_row, lrl_row, member_html, retrieved_at):
    chamber = roster_row["chamber"]
    district = roster_row["district"]
    name = roster_row["name"]
    # Open States is an index only. A nickname mismatch does not block an official roster match.
    if lrl_row and not lrl_name_matches(lrl_row, roster_row):
        lrl_row = None
    if member_html and not page_confirms(member_html, name, district, chamber):
        return None
    lrl_same_seat = bool(
        lrl_row
        and lrl_row.get("chamber") == chamber
        and int(lrl_row.get("district") or 0) == int(district)
    )
    senate_party = None
    party = (lrl_row or {}).get("party")
    if chamber == "upper" and member_html:
        found = re.search(r"Party:\s*(Democrat|Republican|Democratic|Independent)", strip_html(member_html), re.I)
        if found:
            senate_party = party_name(found.group(1))
            party = senate_party
    if index_row and not (
        names_match(index_row["name"], name) or names_match(index_row["name"], roster_row.get("roster_name"))
    ):
        index_row = None
    source_url = roster_row["url"]
    if not official_texas_host(source_url):
        return None
    excerpt = excerpt_from_page(member_html or name, name, district)
    office = "Texas State Senator" if chamber == "upper" else "Texas State Representative"
    slug = slug_for(chamber, district)
    claims = {}
    facts = []
    cid, claim = make_claim(
        f"{name} is listed as {office} for District {district} on the official Texas Legislature roster.",
        name,
        excerpt,
        "Texas Senate" if chamber == "upper" else "Texas House of Representatives",
        source_url,
        {"kind": "tx-legislator-roster", "chamber": chamber, "district": district, "expected": name},
        retrieved_at,
    )
    claims[cid] = claim
    facts.append({"label": "Office", "value": f"{office}, District {district}", "claim": cid})
    party_claim = None
    if party and lrl_row and lrl_same_seat:
        pid, pclaim = make_claim(
            f"{name} is listed as {party} for District {district} by the Texas Legislative Reference Library.",
            party,
            f"{lrl_row['name']}; district {district}; party {party}",
            "Texas Legislative Reference Library",
            lrl_row["url"],
            {"kind": "tx-legislator-party", "chamber": chamber, "district": district, "expected": party},
            retrieved_at,
        )
        claims[pid] = pclaim
        facts.append({"label": "Party", "value": party, "claim": pid})
        party_claim = pid
    elif party and senate_party:
        pid, pclaim = make_claim(
            f"{name} is listed as {party} for District {district} on the official Texas Senate member page.",
            party,
            f"{excerpt}; Party: {party}",
            "Texas Senate",
            source_url,
            {"kind": "tx-legislator-party", "chamber": chamber, "district": district, "expected": party},
            retrieved_at,
        )
        claims[pid] = pclaim
        facts.append({"label": "Party", "value": party, "claim": pid})
        party_claim = pid
    elif party and lrl_row:
        pid, pclaim = make_claim(
            f"{name} is listed as {party} by the Texas Legislative Reference Library.",
            party,
            f"{lrl_row['name']}; party {party}",
            "Texas Legislative Reference Library",
            lrl_row["url"],
            {"kind": "tx-legislator-party", "chamber": chamber, "district": district, "expected": party},
            retrieved_at,
        )
        claims[pid] = pclaim
        facts.append({"label": "Party", "value": party, "claim": pid})
        party_claim = pid
    roll_url = roll_call_url(chamber)
    rid, rclaim = make_claim(
        f"Official roll-call record for the Texas {'Senate' if chamber == 'upper' else 'House'} is published in the chamber journal.",
        roll_url,
        "Official chamber journal and roll-call record",
        "Texas Legislature journals",
        roll_url,
        {"kind": "tx-roll-call-index", "chamber": chamber, "expected": roll_url},
        retrieved_at,
    )
    claims[rid] = rclaim
    record = {
        "slug": slug,
        "name": name,
        "kind": "state-legislator",
        "state": "TX",
        "chamber": "senate" if chamber == "upper" else "house",
        "sld": "sldu" if chamber == "upper" else "sldl",
        "district": district,
        "label": f"TX-{'SD' if chamber == 'upper' else 'HD'}-{district}",
        "party": party,
        "office": office,
        "source_url": source_url,
        "roster_url": roster_row["roster_url"],
        "lrl_url": (lrl_row or {}).get("url"),
        "roll_call_url": roll_url,
        "roll_call_label": "Official roll-call record",
        "capitol_url": CAPITOL,
        "who_represents_me_url": WRM,
        "claim": cid,
        "party_claim": party_claim,
        "roll_call_claim": rid,
        "retrieved_at": retrieved_at,
        "openstates_id": (index_row or {}).get("openstates_id"),
    }
    profile = {
        "person": {
            "slug": slug,
            "bioguide": None,
            "name": name,
            "kind": "state-legislator",
            "chamber": record["chamber"],
            "role": f"{office}, District {district}",
            "party": party,
            "state": "TX",
            "stateName": "Texas",
            "district": district,
        },
        "legislator": record,
        "facts": facts + [{"label": "Official roll-call record", "value": roll_url, "claim": rid}],
        "vote_patterns": {
            "note": "Official roll-call record links are listed from Texas Legislature journals. Vote-position counts are omitted unless a primary journal file is parsed. These figures are not a score, rank, grade, or verdict.",
            "roll_call_url": roll_url,
            "roll_call_claim": rid,
            "label": "Official roll-call record",
        },
    }
    return record, profile, claims


def load_openstates_dir(path):
    rows = []
    folder = Path(path)
    for file in sorted(folder.glob("*.yml")) + sorted(folder.glob("*.yaml")):
        parsed = parse_openstates_yaml(file.read_text(encoding="utf-8", errors="replace"))
        if parsed:
            rows.append(parsed)
    return rows


def extract_openstates_zip(blob, dest):
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        prefix = None
        for name in archive.namelist():
            if name.endswith("/data/tx/legislature/") or "/data/tx/legislature/" in name:
                prefix = name.split("/data/tx/legislature/")[0] + "/data/tx/legislature/"
                break
        if not prefix:
            raise ValueError("Open States archive is missing data/tx/legislature")
        for name in archive.namelist():
            if not name.startswith(prefix) or name.endswith("/"):
                continue
            target = dest / Path(name).name
            target.write_bytes(archive.read(name))
    return dest


def fetch_text(url):
    status, body = fetch(url, timeout=60)
    if status != 200 or not body:
        raise RuntimeError(f"fetch failed ({status}): {url}")
    return body.decode("utf-8", "replace")


def download_index(dest_dir):
    dest_dir = Path(dest_dir)
    dest_dir.mkdir(parents=True, exist_ok=True)
    status, body = fetch(OPENSTATES_ZIP, timeout=120)
    if status != 200 or not body:
        raise SystemExit(f"Open States download failed ({status})")
    zip_path = RAW / "openstates" / "people-main.zip"
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    zip_path.write_bytes(body)
    return extract_openstates_zip(body, dest_dir)


def build(index_rows, house_html, senate_html, lrl_house_html, lrl_senate_html, member_pages, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    house, house_vacant = parse_house_roster(house_html)
    senate, senate_vacant = parse_senate_roster(senate_html)
    lrl_house_rows = parse_lrl_rows(lrl_house_html, "lower")
    lrl_senate_rows = parse_lrl_rows(lrl_senate_html, "upper")
    index_by_seat = {(row["chamber"], row["district"]): row for row in index_rows}
    legislators = []
    profiles = []
    claims = {}
    skipped = []
    for chamber, roster, vacant, same_rows, other_rows in (
        ("upper", senate, senate_vacant, lrl_senate_rows, lrl_house_rows),
        ("lower", house, house_vacant, lrl_house_rows, lrl_senate_rows),
    ):
        for district, roster_row in sorted(roster.items()):
            index_row = index_by_seat.get((chamber, district))
            built = build_legislator(
                index_row,
                roster_row,
                resolve_lrl_row(roster_row, same_rows, other_rows),
                (member_pages or {}).get((chamber, district)),
                retrieved_at,
            )
            if not built:
                skipped.append({"chamber": chamber, "district": district, "reason": "official confirmation failed"})
                continue
            record, profile, new_claims = built
            legislators.append(record)
            profiles.append(profile)
            claims.update(new_claims)
    snapshot = {
        "generated_at": retrieved_at,
        "state": "TX",
        "pilot": "Texas",
        "source_name": "Texas House of Representatives, Texas Senate, and Texas Legislative Reference Library",
        "house_roster_url": HOUSE_ROSTER,
        "senate_roster_url": SENATE_ROSTER,
        "lrl_house_url": LRL_HOUSE,
        "lrl_senate_url": LRL_SENATE,
        "index_name": "Open States / Plural Policy people data (index only)",
        "index_url": OPENSTATES_PAGE,
        "who_represents_me_url": WRM,
        "note": "Open States is an index only. Published facts are confirmed against official Texas Legislature pages. Personal contact fields are omitted. A vacant seat is listed without a legislator profile.",
        "legislator_count": len(legislators),
        "vacant": {"sldu": senate_vacant, "sldl": house_vacant},
        "legislators": legislators,
        "skipped": skipped,
    }
    if contains_pii(snapshot) or contains_pii(profiles) or contains_pii(claims):
        raise SystemExit("state legislator snapshot still contains a personal contact field")
    for claim in claims.values():
        if not official_texas_host(claim["source_url"]):
            raise SystemExit(f"claim source is not an official Texas host: {claim['source_url']}")
    return snapshot, profiles, claims


def merge_claims(claims):
    path = SITE / "claims.json"
    doc = json.loads(path.read_text()) if path.exists() else {"claims": {}}
    doc.setdefault("claims", {}).update(claims)
    write_json(path, doc)


def write_profiles(profiles):
    for profile in profiles:
        write_json(SITE / "profiles" / f"{profile['person']['slug']}.json", profile)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build Texas state legislator profiles from official rosters.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--people-dir", help="Directory of Open States TX legislature YAML files")
    parser.add_argument("--house-html")
    parser.add_argument("--senate-html")
    parser.add_argument("--lrl-house-html")
    parser.add_argument("--lrl-senate-html")
    parser.add_argument("--skip-member-pages", action="store_true", help="Confirm from roster/LRL only; used by offline tests")
    args = parser.parse_args(argv)

    people_dir = Path(args.people_dir) if args.people_dir else RAW / "openstates" / "tx-legislature"
    if args.download:
        download_index(people_dir)
        house_html = fetch_text(HOUSE_ROSTER)
        senate_html = fetch_text(SENATE_ROSTER)
        lrl_house_html = fetch_text(LRL_HOUSE)
        lrl_senate_html = fetch_text(LRL_SENATE)
    else:
        if not args.house_html or not args.senate_html:
            parser.error("provide --download or roster HTML paths")
        house_html = Path(args.house_html).read_text(encoding="utf-8", errors="replace")
        senate_html = Path(args.senate_html).read_text(encoding="utf-8", errors="replace")
        lrl_house_html = Path(args.lrl_house_html).read_text(encoding="utf-8", errors="replace") if args.lrl_house_html else ""
        lrl_senate_html = Path(args.lrl_senate_html).read_text(encoding="utf-8", errors="replace") if args.lrl_senate_html else ""

    index_rows = load_openstates_dir(people_dir) if people_dir.exists() else []
    house, _ = parse_house_roster(house_html)
    senate, _ = parse_senate_roster(senate_html)
    member_pages = {}
    if not args.skip_member_pages:
        for chamber, roster in (("upper", senate), ("lower", house)):
            for district, row in roster.items():
                try:
                    member_pages[(chamber, district)] = fetch_text(row["url"])
                except RuntimeError:
                    member_pages[(chamber, district)] = ""
    snapshot, profiles, claims = build(
        index_rows, house_html, senate_html, lrl_house_html, lrl_senate_html, member_pages,
    )
    write_json(SITE / "state-legislators.json", snapshot)
    merge_claims(claims)
    write_profiles(profiles)
    print("wrote", SITE / "state-legislators.json", "legislators", snapshot["legislator_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
