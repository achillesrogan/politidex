"""Citation and truthfulness checks for optional profile enrichment records.

The canonical JSON contract is shared with lib/profile-enrichment.mjs so native
clients can consume the same fields. Invalid rows are rejected here; the web
reader filters them at display time.
"""
from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
OVERLAY = ROOT / "data" / "enrichment" / "profiles.json"

OFFICE_LEVELS = {"federal", "state", "local"}
MILESTONE_CATEGORIES = {"education", "career", "prior_office", "military_service", "community", "milestone"}
OFFICIAL_LINK_KINDS = {
    "official_profile",
    "contact",
    "biography",
    "campaign_finance",
    "legislative_record",
    "other",
}
COVERAGE_STATUSES = {"available", "partial", "not_published"}
SOCIAL_HOSTS = {
    "facebook.com",
    "x.com",
    "twitter.com",
    "instagram.com",
    "tiktok.com",
    "linkedin.com",
    "youtube.com",
    "youtu.be",
}
OFFICIAL_LINK_HOSTS = {
    "texas.gov",
    "house.texas.gov",
    "senate.texas.gov",
    "capitol.texas.gov",
    "lrl.texas.gov",
    "ethics.texas.gov",
    "journals.house.texas.gov",
    "journals.senate.texas.gov",
    "houstontx.gov",
    "harriscountytx.gov",
    "harrisvotes.com",
    "austintexas.gov",
    "traviscountytx.gov",
    "votetravis.gov",
    "fortworthtexas.gov",
    "tarrantcountytx.gov",
    "dallascityhall.com",
    "dallascounty.org",
    "dallascountyvotes.org",
    "sa.gov",
    "sanantonio.gov",
    "bexar.org",
    "elpasotexas.gov",
    "epcounty.com",
    "epcountytx.gov",
    "epcountyvotes.com",
    "epcountyvotestx.gov",
    "collincountytx.gov",
    "plano.gov",
    "dentoncounty.gov",
    "votedenton.gov",
    "cityofdenton.com",
    "hidalgocounty.us",
    "mcallen.net",
    "fortbendcountytx.gov",
    "sugarlandtx.gov",
    "mctx.org",
    "mctxsheriff.org",
    "mctotx.org",
    "mocotreasurer.org",
    "mctxdao.org",
    "cityofconroe.org",
    "wilcotx.gov",
    "roundrocktexas.gov",
    "cameroncountytx.gov",
    "brownsvilletx.gov",
    "smith-county.com",
    "gptx.org",
    "amarillo.gov",
    "killeentexas.gov",
    "kaufmancounty.net",
    "elliscountytx.gov",
    "rockwallcountytexas.com",
    "taylorcounty.texas.gov",
    "randallcounty.gov",
    "huntcounty.net",
    "co.gregg.tx.us",
    "waco-texas.com",
    "cityofmesquite.com",
    "midlandtexas.gov",
    "abilenetx.gov",
    "cstx.gov",
}
SHORTENER_HOSTS = {
    "bit.ly",
    "bitly.com",
    "t.co",
    "tinyurl.com",
    "goo.gl",
    "ow.ly",
    "buff.ly",
    "rb.gy",
    "is.gd",
    "tiny.cc",
    "cutt.ly",
    "rebrand.ly",
    "shorturl.at",
    "trib.al",
    "lnkd.in",
    "db.tt",
    "qr.ae",
    "v.gd",
    "soo.gd",
    "s.id",
    "t.ly",
}
OFFICIAL_IMAGE_HOSTS = {
    "congress.gov",
    "whitehouse.gov",
    "usda.gov",
    "energy.gov",
    "interior.gov",
    "doi.gov",
    "va.gov",
    "commerce.gov",
    "ustr.gov",
    "dni.gov",
    "odni.gov",
    "cia.gov",
    "dol.gov",
    "sba.gov",
    "epa.gov",
    "ed.gov",
    "state.gov",
    "dhs.gov",
    "defense.gov",
    "war.gov",
    "hhs.gov",
    "treasury.gov",
    "hud.gov",
    "transportation.gov",
    "dot.gov",
    "justice.gov",
    "omb.gov",
    "texas.gov",
    "house.texas.gov",
    "senate.texas.gov",
    "capitol.texas.gov",
    "lrl.texas.gov",
    "ethics.texas.gov",
    "houstontx.gov",
    "harriscountytx.gov",
    "austintexas.gov",
    "traviscountytx.gov",
    "fortworthtexas.gov",
    "tarrantcountytx.gov",
    "dallascityhall.com",
    "dallascounty.org",
    "sa.gov",
    "sanantonio.gov",
    "bexar.org",
    "elpasotexas.gov",
    "collincountytx.gov",
    "plano.gov",
    "dentoncounty.gov",
    "cityofdenton.com",
    "hidalgocounty.us",
    "mcallen.net",
    "fortbendcountytx.gov",
    "sugarlandtx.gov",
    "cityofconroe.org",
    "mctx.org",
    "mctxsheriff.org",
    "mctotx.org",
    "mocotreasurer.org",
    "mctxdao.org",
    "wilcotx.gov",
    "roundrocktexas.gov",
    "cameroncountytx.gov",
    "brownsvilletx.gov",
}
OFFICIAL_EMAIL_HOSTS = {
    "house.texas.gov",
    "senate.texas.gov",
    "capitol.texas.gov",
    "texas.gov",
    "houstontx.gov",
    "harriscountytx.gov",
    "austintexas.gov",
    "dallascityhall.com",
    "dallascounty.org",
    "sa.gov",
    "sanantonio.gov",
    "bexar.org",
    "hidalgocounty.us",
    "mcallen.net",
    "cityofdenton.com",
    "cityofconroe.org",
}

PHONE_RE = re.compile(r"(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4})")
EMAIL_RE = re.compile(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", re.I)
STREET_RE = re.compile(
    r"\b\d{1,6}\s+[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,4}\s+"
    r"(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Way|Court|Ct|"
    r"Circle|Cir|Place|Pl|Terrace|Ter|Parkway|Pkwy)\b\.?",
    re.I,
)
ISO_DATE_RE = re.compile(r"^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$")
HTML_RE = re.compile(r"</?[a-z][\s\S]*>", re.I)


def _text(value):
    return re.sub(r"\s+", " ", str(value or "")).strip()


def _host(url):
    parsed = urlparse(str(url or ""))
    return (parsed.hostname or "").lower().rstrip(".")


def _host_allowed(host, allowed):
    return any(host == item or host.endswith("." + item) for item in allowed)


def is_shortener_host(host):
    name = str(host or "").lower().rstrip(".")
    return _host_allowed(name, SHORTENER_HOSTS)


def is_social_host(host):
    name = str(host or "").lower().rstrip(".")
    return _host_allowed(name, SOCIAL_HOSTS)


def official_link_url(raw):
    href = cited_https_url(raw)
    if not href:
        return None
    host = _host(href)
    if not host or is_social_host(host):
        return None
    if host == "gov" or host.endswith(".gov") or host.endswith(".gov.mp") or host.endswith(".us"):
        return href
    if _host_allowed(host, OFFICIAL_LINK_HOSTS):
        return href
    return None


def office_mentions_place(body, value):
    needle = _text(value)
    if not needle:
        return False
    pattern = r"(?:^|[^A-Za-z0-9])" + re.escape(needle) + r"(?:$|[^A-Za-z0-9])"
    return re.search(pattern, _text(body), re.I) is not None


def format_district_or_place(value, body, label="District"):
    raw = _text(value)
    if not raw:
        return ""
    if office_mentions_place(body, raw):
        return ""
    if re.match(r"^(district|precinct|place|position)\b", raw, re.I):
        return raw
    prefix = _text(label) or "District"
    return prefix + " " + raw


def _unsafe_copy_errors(value, where):
    errors = []
    if value is None or value == "":
        return errors
    blob = str(value)
    if HTML_RE.search(blob):
        errors.append(f"{where} contains HTML")
    if contains_pii(blob):
        errors.append(f"{where} contains a personal contact field")
    return errors


def is_iso_date(value):
    raw = _text(value)
    match = ISO_DATE_RE.match(raw)
    if not match:
        return False
    year = int(match.group(1))
    if year < 1600 or year > 2200:
        return False
    if not match.group(2):
        return True
    month = int(match.group(2))
    if month < 1 or month > 12:
        return False
    if not match.group(3):
        return True
    day = int(match.group(3))
    try:
        datetime(year, month, day)
    except ValueError:
        return False
    return True


def _official_email_host(host):
    name = str(host or "").lower().rstrip(".")
    if not name:
        return False
    if name == "gov" or name.endswith(".gov") or name.endswith(".gov.mp"):
        return True
    if name.endswith(".us") or name.endswith(".tx.us"):
        return True
    return _host_allowed(name, OFFICIAL_EMAIL_HOSTS)


def contains_pii(value):
    blob = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)
    if not blob:
        return False
    if PHONE_RE.search(blob) or STREET_RE.search(blob):
        return True
    for email in EMAIL_RE.findall(blob):
        host = email.split("@")[-1]
        if not _official_email_host(host):
            return True
    return False


def cited_https_url(raw):
    if not isinstance(raw, str) or not raw.strip():
        return None
    parsed = urlparse(raw.strip())
    if parsed.scheme != "https" or not parsed.hostname:
        return None
    if parsed.username or parsed.password:
        return None
    host = parsed.hostname.lower().rstrip(".")
    if is_shortener_host(host):
        return None
    return raw.strip()


def official_portrait_url(raw):
    src = _text(raw)
    if src.startswith("/portraits/") and ".." not in src and "\\" not in src and "//" not in src and ":" not in src:
        return src
    href = cited_https_url(src)
    if not href:
        return None
    host = _host(href)
    if _host_allowed(host, OFFICIAL_IMAGE_HOSTS) or host.endswith(".congress.gov"):
        return href
    return None


def _cited_errors(entry, where, require_date=True, require_publisher=True, url_key="source_url"):
    errors = []
    if not isinstance(entry, dict):
        return [f"{where} is not an object"]
    url = entry.get(url_key) or entry.get("url") or entry.get("source_url")
    if not cited_https_url(url):
        errors.append(f"{where} needs a valid https:// source URL")
    if require_publisher and not _text(entry.get("source_publisher")):
        errors.append(f"{where} needs source_publisher")
    date = entry.get("source_date")
    if require_date and not is_iso_date(date):
        errors.append(f"{where} needs an ISO source_date")
    if date and not is_iso_date(date):
        errors.append(f"{where} has an invalid source_date")
    if contains_pii(entry):
        errors.append(f"{where} contains a personal contact field")
    if HTML_RE.search(json.dumps(entry, ensure_ascii=False)):
        errors.append(f"{where} contains HTML")
    return errors


def validate_enrichment_record(record, slug=None):
    errors = []
    where = slug or "profile"
    if record is None:
        return errors
    if not isinstance(record, dict):
        return [f"{where} enrichment record is not an object"]
    enrichment = record.get("enrichment")
    path = record.get("path_and_background")
    if enrichment is not None:
        if not isinstance(enrichment, dict):
            errors.append(f"{where} enrichment is not an object")
        else:
            context = enrichment.get("office_context") or {}
            if context.get("level") and context.get("level") not in OFFICE_LEVELS:
                errors.append(f"{where} office_context.level is invalid")
            if isinstance(context, dict):
                for key in ("body", "jurisdiction", "district_or_place"):
                    errors.extend(_unsafe_copy_errors(context.get(key), f"{where} office_context.{key}"))
            term = enrichment.get("term")
            if term:
                errors.extend(_cited_errors(term, f"{where} term"))
                for key in ("start_date", "end_date", "next_election_date"):
                    if term.get(key) and not is_iso_date(term.get(key)):
                        errors.append(f"{where} term.{key} is invalid")
                year = term.get("next_election_year")
                if year and not re.fullmatch(r"\d{4}", str(year)):
                    errors.append(f"{where} term.next_election_year is invalid")
            for index, committee in enumerate(enrichment.get("committees") or []):
                if not _text((committee or {}).get("name")):
                    errors.append(f"{where} committee {index} needs a name")
                errors.extend(_cited_errors(committee, f"{where} committee {index}", require_date=True))
            for index, link in enumerate(enrichment.get("official_links") or []):
                if not official_link_url((link or {}).get("url")):
                    errors.append(f"{where} official link {index} needs a valid official https:// URL")
                if not _text((link or {}).get("label")):
                    errors.append(f"{where} official link {index} needs a label")
                kind = (link or {}).get("kind")
                if kind and kind not in OFFICIAL_LINK_KINDS:
                    errors.append(f"{where} official link {index} has an invalid kind")
                if contains_pii(link):
                    errors.append(f"{where} official link {index} contains a personal contact field")
            portrait = enrichment.get("portrait")
            if portrait:
                src = portrait.get("url") or portrait.get("src") if isinstance(portrait, dict) else portrait
                if src and not official_portrait_url(src):
                    errors.append(f"{where} portrait URL is not an allowed official https:// image")
                if contains_pii(portrait):
                    errors.append(f"{where} portrait contains a personal contact field")
            coverage = enrichment.get("coverage")
            rows = coverage if isinstance(coverage, list) else (coverage.values() if isinstance(coverage, dict) else [])
            for index, row in enumerate(rows or []):
                status = row.get("status") if isinstance(row, dict) else row
                if isinstance(row, dict) and status and status not in COVERAGE_STATUSES:
                    errors.append(f"{where} coverage status is invalid")
                if isinstance(row, dict):
                    errors.extend(_unsafe_copy_errors(row.get("note"), f"{where} coverage {index}"))
    if path is not None:
        if not isinstance(path, dict):
            errors.append(f"{where} path_and_background is not an object")
        else:
            for index, milestone in enumerate(path.get("milestones") or []):
                if (milestone or {}).get("category") not in MILESTONE_CATEGORIES:
                    errors.append(f"{where} milestone {index} has an invalid category")
                if not _text((milestone or {}).get("text")):
                    errors.append(f"{where} milestone {index} needs text")
                errors.extend(_cited_errors(milestone, f"{where} milestone {index}"))
            for index, quote in enumerate(path.get("on_the_record") or []):
                if not _text((quote or {}).get("quote")):
                    errors.append(f"{where} on-the-record {index} needs a quote")
                if not _text((quote or {}).get("attribution")):
                    errors.append(f"{where} on-the-record {index} needs attribution")
                errors.extend(_cited_errors(quote, f"{where} on-the-record {index}"))
    return errors


def load_overlay(path=None):
    target = Path(path) if path else OVERLAY
    if not target.exists():
        return {"schema_version": 1, "profiles": {}}
    doc = json.loads(target.read_text())
    if not isinstance(doc, dict):
        raise SystemExit("enrichment overlay is not an object")
    profiles = doc.get("profiles")
    if profiles is None:
        doc["profiles"] = {}
    elif not isinstance(profiles, dict):
        raise SystemExit("enrichment overlay profiles must be an object keyed by slug")
    return doc


def available_profile_slugs(site_dir):
    profiles_dir = Path(site_dir) / "profiles"
    if not profiles_dir.exists():
        return None
    return {path.stem for path in profiles_dir.glob("*.json")}


def unmatched_overlay_slugs(doc, available_slugs):
    if available_slugs is None:
        return []
    available = set(available_slugs)
    return sorted(slug for slug in (doc.get("profiles") or {}) if slug not in available)


def validate_overlay(doc, available_slugs=None):
    errors = []
    for slug, record in (doc.get("profiles") or {}).items():
        errors.extend(validate_enrichment_record(record, slug=slug))
    for slug in unmatched_overlay_slugs(doc, available_slugs):
        errors.append(f"{slug} does not match an available profile slug")
    return errors


def merge_overlay_into_profiles(site_dir, doc):
    profiles_dir = Path(site_dir) / "profiles"
    if not profiles_dir.exists():
        return 0
    unmatched = unmatched_overlay_slugs(doc, available_profile_slugs(site_dir))
    if unmatched:
        raise ValueError("enrichment overlay has unmatched profile slugs: " + ", ".join(unmatched))
    written = 0
    for slug, record in (doc.get("profiles") or {}).items():
        path = profiles_dir / f"{slug}.json"
        if not path.exists():
            continue
        profile = json.loads(path.read_text())
        if record.get("enrichment"):
            profile["enrichment"] = record["enrichment"]
        if record.get("path_and_background"):
            profile["path_and_background"] = record["path_and_background"]
        path.write_text(json.dumps(profile, indent=1) + "\n")
        written += 1
    return written
