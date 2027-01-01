"""Shared local-jurisdiction ingest helpers.

Upcoming city and county modules reuse this registry for:
  - PII guards
  - official-host allowlist checks
  - official / profile / claim normalization
  - merging multiple jurisdiction snapshots into local-officials.json

Jurisdiction metadata is keyed by Census county FIPS (5 digits) or place
FIPS (7 digits). UI lookup reads the same FIPS keys from zip-districts.json.
"""
from __future__ import annotations

import hashlib
import html as html_lib
import json
import re
from pathlib import Path

from common import BUILD, now_iso, write_json
from election_offices import LOCAL_OFFICES, official_local_host

SITE = BUILD / "site"

PII_KEYS = {
    "email", "phone", "voice", "fax", "address", "mailing_address", "street",
    "city", "zip", "home_address", "residential_address",
}
PHONE_RE = re.compile(r"\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}")
EMAIL_RE = re.compile(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", re.I)
HREF_CONTACT_RE = re.compile(r"""(?:mailto|tel):([^"'>\s]+)""", re.I)


def collapsed_page_text(html):
    text = re.sub(r"<[^>]+>", "", str(html or ""))
    return re.sub(r"\s+", " ", text).strip()


def fixture_contact_hits(html):
    """Return contact hits in raw HTML, collapsed page text, and mailto/tel hrefs."""
    raw = str(html or "")
    hits = []
    if EMAIL_RE.search(raw) or PHONE_RE.search(raw):
        hits.append("raw")
    collapsed = collapsed_page_text(raw)
    if EMAIL_RE.search(collapsed) or PHONE_RE.search(collapsed):
        hits.append("collapsed")
    for value in HREF_CONTACT_RE.findall(raw):
        decoded = html_lib.unescape(value)
        if EMAIL_RE.search(decoded) or PHONE_RE.search(decoded) or "@" in decoded or re.search(r"\d{7,}", decoded):
            hits.append("href")
            break
    return hits


def claim_id(*parts):
    return "c_" + hashlib.sha1("|".join(map(str, parts)).encode()).hexdigest()[:14]


def strip_comments(value):
    return re.sub(r"<!--[\s\S]*?-->", " ", str(value or ""))


def strip_html(value):
    text = strip_comments(value)
    text = html_lib.unescape(re.sub(r"<[^>]+>", " ", text))
    return re.sub(r"\s+", " ", text).strip()


PLACEHOLDER_NAME_RE = re.compile(
    r"(?:\b(?:Example|Placeholder|Lorem|John Doe|Jane Doe|TBD|Comm One)\b|Council\d)",
    re.I,
)
TEST_NAME_RE = re.compile(r"\bTest\b")


def placeholder_name(name):
    text = str(name or "")
    return bool(PLACEHOLDER_NAME_RE.search(text) or TEST_NAME_RE.search(text))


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


def official_fips(row):
    if not row:
        return ""
    for key in ("fips", "county_fips", "place_fips"):
        value = row.get(key)
        if value:
            return str(value)
    return ""


def jurisdiction_record(fips, row=None):
    source = dict(row or LOCAL_OFFICES.get(str(fips)) or {})
    fips = str(source.get("fips") or fips)
    record = {
        "fips": fips,
        "kind": source.get("kind") or ("place" if len(fips) == 7 else "county"),
        "name": source.get("name") or fips,
        "state": source.get("state"),
        "slug": source.get("slug"),
        "lookup_url": source.get("lookup_url"),
        "lookup_label": source.get("lookup_label"),
        "lookup_heading": source.get("lookup_heading"),
        "split_note": source.get("split_note"),
        "offices": list(source.get("offices") or []),
    }
    return {key: value for key, value in record.items() if value not in (None, "", [])}


def jurisdictions_map(fips_list=None, offices=None):
    offices = offices if offices is not None else LOCAL_OFFICES
    keys = [str(fips) for fips in (fips_list if fips_list is not None else offices)]
    return {fips: jurisdiction_record(fips, offices.get(fips)) for fips in keys if fips in offices}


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


def normalize_official(row, member_html, retrieved_at, extra=None):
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
    fips = official_fips(row)
    jurisdiction = jurisdictions_map([fips]).get(fips) if fips else {}
    record = {
        **{k: row[k] for k in row if k not in ("source_name",)},
        "kind": "local-official",
        "state": row.get("state") or (jurisdiction or {}).get("state") or "TX",
        "claim": cid,
        "retrieved_at": retrieved_at,
        "source_url": source_url,
    }
    if fips:
        record["fips"] = fips
    if jurisdiction:
        record["jurisdiction_name"] = jurisdiction.get("name")
        record["jurisdiction_kind"] = jurisdiction.get("kind")
        if jurisdiction.get("slug") and not record.get("jurisdiction"):
            record["jurisdiction"] = jurisdiction["slug"]
        if jurisdiction.get("lookup_url"):
            record["lookup_url"] = jurisdiction["lookup_url"]
        if jurisdiction.get("offices"):
            record["offices"] = jurisdiction["offices"]
    if extra:
        record.update(extra)
    district = row.get("district") or row.get("precinct") or row.get("position")
    profile = {
        "person": {
            "slug": row["slug"],
            "bioguide": None,
            "name": row["name"],
            "kind": "local-official",
            "chamber": "local",
            "role": row["office"],
            "party": None,
            "state": record["state"],
            "stateName": "Texas" if record["state"] == "TX" else record["state"],
            "district": district,
        },
        "local": record,
        "facts": [
            {"label": "Office", "value": row["office"], "claim": cid},
            {"label": "Name", "value": row["name"], "claim": cid},
        ],
    }
    return record, profile, claims


def snapshot_document(officials, jurisdictions, retrieved_at=None, skipped=None, extra=None):
    retrieved_at = retrieved_at or now_iso()
    snapshot = {
        "generated_at": retrieved_at,
        "official_count": len(officials),
        "officials": officials,
        "jurisdictions": jurisdictions or {},
        "skipped": skipped or [],
    }
    if extra:
        snapshot.update(extra)
    return snapshot


def merge_local_snapshots(*snapshots):
    officials = []
    seen = set()
    jurisdictions = {}
    skipped = []
    extra = {}
    retrieved_at = None
    for snapshot in snapshots:
        if not snapshot:
            continue
        retrieved_at = snapshot.get("generated_at") or retrieved_at
        for key, row in (snapshot.get("jurisdictions") or {}).items():
            fips = str((row or {}).get("fips") or key)
            jurisdictions[fips] = {**(jurisdictions.get(fips) or {}), **(row or {}), "fips": fips}
        for row in snapshot.get("officials") or []:
            slug = row.get("slug")
            if not slug or slug in seen:
                continue
            seen.add(slug)
            officials.append(row)
        skipped.extend(snapshot.get("skipped") or [])
        for key, value in snapshot.items():
            if key in {"generated_at", "officials", "jurisdictions", "skipped", "official_count"}:
                continue
            if key not in extra and value not in (None, "", [], {}):
                extra[key] = value
    return snapshot_document(officials, jurisdictions, retrieved_at=retrieved_at, skipped=skipped, extra=extra)


def assert_publishable(snapshot, profiles, claims):
    if contains_pii(snapshot) or contains_pii(profiles) or contains_pii(claims):
        raise SystemExit("local official snapshot still contains a personal contact field")
    for row in (snapshot or {}).get("officials") or []:
        if placeholder_name(row.get("name")):
            raise SystemExit(f"local official snapshot contains a placeholder name: {row.get('name')}")
    for profile in profiles or []:
        person = (profile or {}).get("person") or {}
        if placeholder_name(person.get("name")):
            raise SystemExit(f"local official profile contains a placeholder name: {person.get('name')}")
    for claim in (claims or {}).values():
        if not official_local_host(claim["source_url"]):
            raise SystemExit(f"claim source is not an official local host: {claim['source_url']}")
    for row in (snapshot or {}).get("jurisdictions", {}).values():
        urls = [row.get("lookup_url")] + [item.get("url") for item in row.get("offices") or []]
        for url in urls:
            if url and not official_local_host(url):
                raise SystemExit(f"jurisdiction URL is not an official local host: {url}")


def merge_claims(claims):
    path = SITE / "claims.json"
    doc = json.loads(path.read_text()) if path.exists() else {"claims": {}}
    doc.setdefault("claims", {}).update(claims)
    write_json(path, doc)


def write_profiles(profiles):
    for profile in profiles:
        write_json(SITE / "profiles" / f"{profile['person']['slug']}.json", profile)


def write_local_outputs(snapshot, profiles, claims):
    assert_publishable(snapshot, profiles, claims)
    write_json(SITE / "local-officials.json", snapshot)
    merge_claims(claims)
    write_profiles(profiles)
    return snapshot
