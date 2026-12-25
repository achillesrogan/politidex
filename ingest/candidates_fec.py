"""FEC bulk candidate master for 2027 special and 2028 federal filings.

Reads cn.txt from the official FEC candidate master (cn26.zip / cn28.zip).
Mailing-address and personal contact fields are dropped. Output rows are
labeled as FEC filings, not certified ballot access.

  python3 ingest/candidates_fec.py --cn PATH [--cn PATH ...]
  python3 ingest/candidates_fec.py --download
"""
from __future__ import annotations

import argparse
import hashlib
import io
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, fetch, now_iso, write_json

SITE = BUILD / "site"
YEARS = {2027, 2028}
OFFICES = {"H": "House", "S": "Senate", "P": "President"}
ADDRESS_FIELDS = ("CAND_ST1", "CAND_ST2", "CAND_CITY", "CAND_ST", "CAND_ZIP")
ADDRESS_KEYS = {
    "street", "street1", "street2", "address", "mailing_address", "mailing",
    "city", "zip", "zipcode", "cand_st1", "cand_st2", "cand_city", "cand_st",
    "cand_zip", "phone", "email", "contact",
}
BULK = {
    2026: "https://www.fec.gov/files/bulk-downloads/2026/cn26.zip",
    2028: "https://www.fec.gov/files/bulk-downloads/2028/cn28.zip",
}
FILE_DESC = "https://www.fec.gov/campaign-finance-data/candidate-master-file-description/"


def slug_for(candidate_id):
    return "fec-" + str(candidate_id or "").strip().lower()


def parse_cn_text(text):
    rows = []
    for line in str(text or "").splitlines():
        if not line.strip():
            continue
        parts = line.split("|")
        if len(parts) < 10:
            continue
        rows.append({
            "CAND_ID": parts[0].strip(),
            "CAND_NAME": parts[1].strip(),
            "CAND_PTY_AFFILIATION": parts[2].strip(),
            "CAND_ELECTION_YR": parts[3].strip(),
            "CAND_OFFICE_ST": parts[4].strip(),
            "CAND_OFFICE": parts[5].strip(),
            "CAND_OFFICE_DISTRICT": parts[6].strip(),
            "CAND_ICI": parts[7].strip(),
            "CAND_STATUS": parts[8].strip(),
            "CAND_PCC": parts[9].strip(),
            # Address columns 11-15 are read only so they can be dropped.
            "CAND_ST1": parts[10].strip() if len(parts) > 10 else "",
            "CAND_ST2": parts[11].strip() if len(parts) > 11 else "",
            "CAND_CITY": parts[12].strip() if len(parts) > 12 else "",
            "CAND_ST": parts[13].strip() if len(parts) > 13 else "",
            "CAND_ZIP": parts[14].strip() if len(parts) > 14 else "",
        })
    return rows


def public_candidate(row, *, retrieved_at, source_url):
    year = int(row["CAND_ELECTION_YR"]) if str(row.get("CAND_ELECTION_YR") or "").isdigit() else None
    office = OFFICES.get(row.get("CAND_OFFICE") or "")
    if year not in YEARS or not office or not row.get("CAND_ID"):
        return None
    district_raw = row.get("CAND_OFFICE_DISTRICT") or ""
    district = int(district_raw) if district_raw.isdigit() else None
    if office != "House":
        district = None
    cand_id = row["CAND_ID"]
    fec_url = f"https://www.fec.gov/data/candidate/{cand_id}/"
    return {
        "fec_id": cand_id,
        "slug": slug_for(cand_id),
        "name": row.get("CAND_NAME") or cand_id,
        "party": row.get("CAND_PTY_AFFILIATION") or None,
        "election_year": year,
        "state": row.get("CAND_OFFICE_ST") or None,
        "office": office,
        "office_code": row.get("CAND_OFFICE"),
        "district": district,
        "incumbent_challenger": row.get("CAND_ICI") or None,
        "status": row.get("CAND_STATUS") or None,
        "principal_committee": row.get("CAND_PCC") or None,
        "kind": "candidate",
        "filing_label": "FEC filing, not certified ballot access",
        "source_name": "Federal Election Commission candidate master",
        "source_url": fec_url,
        "bulk_source_url": source_url,
        "file_description_url": FILE_DESC,
        "retrieved_at": retrieved_at,
    }


def contains_address(obj):
    if isinstance(obj, dict):
        for key, value in obj.items():
            if str(key).lower() in ADDRESS_KEYS:
                return True
            if contains_address(value):
                return True
        return False
    if isinstance(obj, list):
        return any(contains_address(item) for item in obj)
    return False


def claim_id(*parts):
    return "c_" + hashlib.sha1("|".join(map(str, parts)).encode()).hexdigest()[:14]


def candidate_claim(candidate):
    excerpt = (
        f'CAND_ID="{candidate["fec_id"]}", CAND_NAME="{candidate["name"]}", '
        f'CAND_ELECTION_YR={candidate["election_year"]}, CAND_OFFICE="{candidate["office_code"]}", '
        f'CAND_OFFICE_ST="{candidate["state"] or ""}", CAND_OFFICE_DISTRICT="{candidate["district"] if candidate["district"] is not None else ""}"'
    )
    cid = claim_id("fec-candidate", candidate["fec_id"], candidate["election_year"], candidate["office"], candidate["state"], candidate["district"])
    return cid, {
        "id": cid,
        "text": (
            f'{candidate["name"]} appears in the FEC candidate master as a {candidate["election_year"]} '
            f'{candidate["office"]} filing'
            + (f' for {candidate["state"]}' if candidate["state"] else "")
            + (f'-{candidate["district"]}' if candidate["district"] not in (None, 0) else "")
            + ". This is an FEC filing, not certified ballot access."
        ),
        "value": candidate["fec_id"],
        "excerpt": excerpt,
        "source_name": "Federal Election Commission candidate master",
        "source_url": candidate["source_url"],
        "retrieved_at": candidate["retrieved_at"],
        "status": "verified",
        "verified_at": candidate["retrieved_at"],
        "check": {
            "kind": "fec-candidate-master",
            "url": candidate["bulk_source_url"],
            "candidate_id": candidate["fec_id"],
            "expected": candidate["fec_id"],
        },
    }


def load_cn(path):
    path = Path(path)
    data = path.read_bytes()
    if data[:2] == b"PK":
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            name = next(item for item in archive.namelist() if item.lower().endswith("cn.txt") or item.lower().endswith(".txt"))
            return archive.read(name).decode("utf-8", "replace")
    return data.decode("utf-8", "replace")


def download_cycle(cycle):
    url = BULK[cycle]
    dest = RAW / "fec" / f"cn{str(cycle)[2:]}.zip"
    dest.parent.mkdir(parents=True, exist_ok=True)
    status, body = fetch(url, timeout=120)
    if status != 200 or not body:
        raise SystemExit(f"download failed ({status}): {url}")
    dest.write_bytes(body)
    return dest


def incumbent_index():
    people_path = SITE / "people.json"
    profiles = SITE / "profiles"
    index = {}
    if not people_path.exists():
        return index
    import json
    people = json.loads(people_path.read_text()).get("people") or []
    by_slug = {person.get("slug"): person for person in people}
    if profiles.exists():
        for path in profiles.glob("*.json"):
            try:
                profile = json.loads(path.read_text())
            except Exception:
                continue
            cand = ((profile.get("money_meta") or {}).get("candidate_id"))
            person = profile.get("person") or by_slug.get(path.stem)
            if cand and person:
                index[cand] = person.get("slug")
    return index


def build(paths, retrieved_at=None):
    retrieved_at = retrieved_at or now_iso()
    seen = {}
    sources = []
    for path in paths:
        text = load_cn(path)
        source_url = BULK[2028] if "28" in Path(path).name else BULK[2026]
        sources.append(source_url)
        for row in parse_cn_text(text):
            item = public_candidate(row, retrieved_at=retrieved_at, source_url=source_url)
            if not item:
                continue
            key = (item["fec_id"], item["election_year"], item["office"], item["state"], item["district"])
            seen[key] = item
    incumbents = incumbent_index()
    candidates = []
    claims = {}
    for item in sorted(seen.values(), key=lambda row: (row["election_year"], row["state"] or "", row["office"], row["district"] or 0, row["name"])):
        item["incumbent_slug"] = incumbents.get(item["fec_id"])
        cid, claim = candidate_claim(item)
        item["claim"] = cid
        claims[cid] = claim
        candidates.append(item)
    snapshot = {
        "generated_at": retrieved_at,
        "source_name": "Federal Election Commission candidate master",
        "source_url": FILE_DESC,
        "bulk_urls": sources,
        "note": "These rows are FEC Statement of Candidacy / candidate-master filings for 2027 or 2028. A filing is not certified ballot access. Mailing addresses and personal contact fields are omitted.",
        "candidate_count": len(candidates),
        "candidates": candidates,
    }
    if contains_address(snapshot):
        raise SystemExit("candidate snapshot still contains an address field")
    return snapshot, claims


def merge_claims(claims):
    import json
    path = SITE / "claims.json"
    doc = json.loads(path.read_text()) if path.exists() else {"claims": {}}
    doc.setdefault("claims", {}).update(claims)
    write_json(path, doc)


def write_profiles(snapshot):
    for item in snapshot["candidates"]:
        if item.get("incumbent_slug"):
            continue
        profile = {
            "person": {
                "slug": item["slug"],
                "bioguide": None,
                "name": item["name"],
                "kind": "candidate",
                "chamber": "house" if item["office"] == "House" else "senate" if item["office"] == "Senate" else "executive",
                "role": f'{item["election_year"]} {item["office"]} FEC filing',
                "party": item["party"],
                "state": item["state"],
                "stateName": item["state"],
                "district": item["district"],
            },
            "candidate": item,
            "facts": [{"label": "FEC candidate filing", "value": item["fec_id"], "claim": item["claim"]}],
        }
        write_json(SITE / "profiles" / f"{item['slug']}.json", profile)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build candidates.json from the FEC candidate master, dropping mailing addresses.")
    parser.add_argument("--cn", action="append", default=[], help="Path to cn.txt or cnYY.zip")
    parser.add_argument("--download", action="store_true", help="Download official cn26.zip and cn28.zip")
    args = parser.parse_args(argv)
    paths = [Path(item) for item in args.cn]
    if args.download:
        for cycle in (2026, 2028):
            paths.append(download_cycle(cycle))
    if not paths:
        parser.error("provide --cn PATH or --download")
    snapshot, claims = build(paths)
    write_json(SITE / "candidates.json", snapshot)
    merge_claims(claims)
    write_profiles(snapshot)
    print("wrote", SITE / "candidates.json", "candidates", snapshot["candidate_count"])
    return snapshot


if __name__ == "__main__":
    main()
