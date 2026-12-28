"""Official CPF/CDS earmark disclosures for bills named in snapshot votes.

Reads a curated 119th-Congress manifest of official .gov Community Project
Funding (House) and Congressionally Directed Spending (Senate) tables, then
writes data/build/site/bill-earmarks.json. Counts and dollar totals are
included only when they can be parsed from the official table or statutory
bill text. Nothing is estimated.

  python3 ingest/bill_earmarks.py              # cache / fixture only; no network
  python3 ingest/bill_earmarks.py --download   # fetch missing official sources
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, UA, now_iso, write_json

SITE = BUILD / "site"
CACHE = RAW / "earmarks"
FIXTURES = Path(__file__).resolve().parent / "fixtures" / "bill_earmarks"
OUT = SITE / "bill-earmarks.json"
DEFAULT_CONGRESS = 119
BADGE = "Earmarks Disclosed"
DISCLOSURE_TYPE = "CPF/CDS"

ALLOWED_HOSTS = frozenset({
    "appropriations.senate.gov",
    "www.appropriations.senate.gov",
    "appropriations.house.gov",
    "www.appropriations.house.gov",
    "www.congress.gov",
    "congress.gov",
    "www.govinfo.gov",
    "govinfo.gov",
})

BANNED_SOURCE_MARKERS = (
    "fy26-house-cpf-consolidated.xlsx",
)

EDITORIAL = re.compile(
    r"\b(pork(?:\s+alert)?|wasteful|boondoggle|corrupt|kickback|kickbacks)\b",
    re.I,
)

COMMA_AMOUNT = re.compile(r"(?<![\d,])\$?(\d{1,3}(?:,\d{3})+)(?![\d,])")
# fy26_fsgg_cds_public_law.pdf pp. 3-4: pdftotext reads two SBA amount cells as
# 770,00/J and 633,00D; the rendered table shows $770,000 and $633,000.
FSGG_OCR_AMOUNT = re.compile(r"(?<![\d,])(\d{1,3},00)(?:/J|D)(?![\w,])")
THOUSANDS_AMOUNT = re.compile(r"(?<![\d,.$])(\d{1,3}(?:,\d{3})+|\d{3,6})(?![\d,])")
STATUTE_AMOUNT = re.compile(
    r"\$(\d{1,3}(?:,\d{3})+)\s+for Community Project Funding and Congressionally Directed Spending",
    re.I,
)

MANIFEST = [
    {
        "key": "119-hr-5371",
        "label": "H.R. 5371",
        "fiscal_year": "FY2026",
        "public_law": "P.L. 119-37",
        "min_date": "2025-11-01",
        "divisions": ["Agriculture", "Military Construction and Veterans Affairs"],
        "note": (
            "Official Congressional disclosures list member-requested Community Project Funding "
            "(House) and Congressionally Directed Spending (Senate) projects, commonly called "
            "earmarks, in the Agriculture and Military Construction-VA divisions of this enacted law."
        ),
        "sources": [
            {
                "id": "fy26_ag_cds_public_law",
                "label": "Senate Appropriations (Ag CDS/CPF)",
                "url": "https://www.appropriations.senate.gov/wp-content/uploads/media/doc/fy26_ag_cds_public_law.pdf",
                "kind": "pdf",
                "fixture": "tables/fy26_ag_cds_public_law.txt",
            },
            {
                "id": "fy26_mcva_cds_public_law",
                "label": "Senate Appropriations (MilCon-VA CDS/CPF)",
                "url": "https://www.appropriations.senate.gov/wp-content/uploads/media/doc/fy26_mcva_cds_public_law.pdf",
                "kind": "pdf",
                "fixture": "tables/fy26_mcva_cds_public_law.txt",
            },
        ],
    },
    {
        "key": "119-hr-7148",
        "label": "H.R. 7148",
        "fiscal_year": "FY2026",
        "public_law": "P.L. 119-75",
        "divisions": [
            "Financial Services and General Government",
            "Labor, Health and Human Services, Education",
            "Transportation, Housing and Urban Development",
        ],
        "note": (
            "Official Congressional disclosures list member-requested Community Project Funding "
            "(House) and Congressionally Directed Spending (Senate) projects, commonly called "
            "earmarks, in the Financial Services, Labor-HHS-Education, and Transportation-HUD "
            "divisions of this enacted law."
        ),
        "sources": [
            {
                "id": "fy26_fsgg_cds_public_law",
                "label": "Senate Appropriations (FSGG CDS/CPF)",
                "url": "https://www.appropriations.senate.gov/wp-content/uploads/media/doc/fy26_fsgg_cds_public_law.pdf",
                "kind": "pdf",
                "fixture": "tables/fy26_fsgg_cds_public_law.txt",
            },
            {
                "id": "fy26_lhhs_cds_public_law",
                "label": "Senate Appropriations (LHHS CDS/CPF)",
                "url": "https://www.appropriations.senate.gov/wp-content/uploads/media/doc/fy26_lhhs_cds_public_law.pdf",
                "kind": "pdf",
                "fixture": "tables/fy26_lhhs_cds_public_law.txt",
            },
            {
                "id": "fy26_thud_cds_public_law",
                "label": "Senate Appropriations (THUD CDS/CPF)",
                "url": "https://www.appropriations.senate.gov/wp-content/uploads/media/doc/fy26_thud_cds_public_law.pdf",
                "kind": "pdf",
                "fixture": "tables/fy26_thud_cds_public_law.txt",
            },
        ],
    },
    {
        "key": "119-hr-1520",
        "label": "H.R. 1520",
        "fiscal_year": "FY2027",
        "public_law": "P.L. 119-163",
        "min_date": "2026-12-01",
        "divisions": ["Military Construction and Veterans Affairs"],
        "note": (
            "Official Congressional disclosures list member-requested Community Project Funding "
            "(House) and Congressionally Directed Spending (Senate) projects, commonly called "
            "earmarks, in the Military Construction-VA division of this FY2027 appropriations vehicle."
        ),
        "sources": [
            {
                "id": "fy27_mcva_cds",
                "label": "Senate Appropriations (FY27 MilCon-VA CDS/CPF)",
                "url": "https://www.appropriations.senate.gov/wp-content/uploads/2026/12/MCVACDSFY27.pdf",
                "kind": "pdf",
                "fixture": "tables/fy27_mcva_cds.txt",
            },
        ],
    },
    {
        "key": "119-hr-3944",
        "label": "H.R. 3944",
        "fiscal_year": "FY2026",
        "divisions": ["Military Construction and Veterans Affairs"],
        "note": (
            "The House Appropriations Committee published an official Community Project Funding "
            "table, commonly called earmarks, for Military Construction and Veterans Affairs "
            "projects in this bill."
        ),
        "sources": [
            {
                "id": "fy26_house_mcva_cpf",
                "label": "House Appropriations (MilCon-VA CPF)",
                "url": "https://appropriations.house.gov/sites/evo-subsites/republicans-appropriations.house.gov/files/evo-media-document/fy26-military-construction%2C-veterans-affairs-cpf-table.pdf",
                "kind": "pdf",
                "fixture": "tables/fy26_house_mcva_cpf.txt",
            },
        ],
    },
    {
        "key": "119-hr-4553",
        "label": "H.R. 4553",
        "fiscal_year": "FY2026",
        "divisions": ["Energy and Water Development"],
        "note": (
            "The House Appropriations Committee published an official Community Project Funding "
            "table, commonly called earmarks, for Energy and Water Development projects in this "
            "bill. Only the Additional Amount column is treated as Community Project Funding."
        ),
        "sources": [
            {
                "id": "fy26_house_ew_cpf",
                "label": "House Appropriations (Energy & Water CPF)",
                "url": "https://appropriations.house.gov/sites/evo-subsites/republicans-appropriations.house.gov/files/evo-media-document/fy26-energy-and-water-development-cpf-table-updated.pdf",
                "kind": "pdf",
                "fixture": "tables/fy26_house_ew_cpf.txt",
            },
        ],
    },
    {
        "key": "119-hr-7744",
        "label": "H.R. 7744",
        "fiscal_year": "FY2026",
        "divisions": ["Homeland Security"],
        "note": (
            "The statutory text appropriates funds for Community Project Funding and "
            "Congressionally Directed Spending grants, commonly called earmarks, for the purposes "
            "and amounts specified in the official Homeland Security disclosure table adopted with "
            "this measure."
        ),
        "sources": [
            {
                "id": "hr7744_congress",
                "label": "Congress.gov (H.R. 7744)",
                "url": "https://www.congress.gov/bill/119th-congress/house-bill/7744",
                "kind": "html",
                "fixture": "bills/hr7744.txt",
            },
            {
                "id": "hr7744_govinfo",
                "label": "GovInfo statutory text (H.R. 7744)",
                "url": "https://www.govinfo.gov/content/pkg/BILLS-119hr7744ih/xml/BILLS-119hr7744ih.xml",
                "kind": "xml",
                "fixture": "bills/hr7744.txt",
                "cite": False,
            },
        ],
    },
    {
        "key": "119-hr-8029",
        "label": "H.R. 8029",
        "fiscal_year": "FY2026",
        "divisions": ["Homeland Security"],
        "note": (
            "The statutory text appropriates funds for Community Project Funding and "
            "Congressionally Directed Spending grants, commonly called earmarks, for the purposes "
            "and amounts specified in the official Homeland Security disclosure table adopted with "
            "this measure."
        ),
        "sources": [
            {
                "id": "hr8029_congress",
                "label": "Congress.gov (H.R. 8029)",
                "url": "https://www.congress.gov/bill/119th-congress/house-bill/8029",
                "kind": "html",
                "fixture": "bills/hr8029.txt",
            },
            {
                "id": "hr8029_govinfo",
                "label": "GovInfo statutory text (H.R. 8029)",
                "url": "https://www.govinfo.gov/content/pkg/BILLS-119hr8029ih/xml/BILLS-119hr8029ih.xml",
                "kind": "xml",
                "fixture": "bills/hr8029.txt",
                "cite": False,
            },
        ],
    },
]


def copy_is_clean(text):
    return not EDITORIAL.search(str(text or ""))


def host_allowed(url):
    parsed = urlparse(str(url or ""))
    if parsed.scheme != "https":
        return False
    try:
        port = parsed.port
    except ValueError:
        return False
    if port not in (None, 443):
        return False
    host = (parsed.hostname or "").lower()
    return host in ALLOWED_HOSTS


def assert_official_url(url):
    value = str(url or "")
    lowered = value.lower()
    if any(marker in lowered for marker in BANNED_SOURCE_MARKERS if marker.endswith(".xlsx")):
        raise SystemExit("refusing a non-disclosure spreadsheet source: %s" % value)
    if not host_allowed(value):
        raise SystemExit("refusing a non-allowlisted source URL: %s" % value)
    return value


class AllowlistRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not host_allowed(newurl):
            raise SystemExit("refusing a redirect off the official .gov allowlist: %s" % newurl)
        return urllib.request.HTTPRedirectHandler.redirect_request(
            self, req, fp, code, msg, headers, newurl
        )


def cache_paths(source, cache_root):
    folder = Path(cache_root)
    source_id = source["id"]
    kind = source.get("kind") or "pdf"
    suffix = {"pdf": ".pdf", "xml": ".xml", "html": ".html"}.get(kind, ".bin")
    return {
        "raw": folder / (source_id + suffix),
        "text": folder / (source_id + ".txt"),
    }


def read_text(path):
    path = Path(path)
    if not path.exists():
        return ""
    try:
        return path.read_text(errors="replace")
    except Exception:
        return ""


def extract_pdf_text(pdf_path, text_path=None):
    pdf_path = Path(pdf_path)
    if not pdf_path.exists():
        return ""
    tool = shutil.which("pdftotext")
    if not tool:
        return read_text(text_path) if text_path else ""
    try:
        result = subprocess.run(
            [tool, "-layout", str(pdf_path), "-"],
            check=False,
            capture_output=True,
            timeout=60,
        )
    except Exception:
        return read_text(text_path) if text_path else ""
    text = (result.stdout or b"").decode("utf-8", "replace")
    if text_path and text.strip():
        Path(text_path).parent.mkdir(parents=True, exist_ok=True)
        Path(text_path).write_text(text)
    return text


def download_source(source, cache_root, opener=None):
    url = assert_official_url(source["url"])
    paths = cache_paths(source, cache_root)
    paths["raw"].parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    open_fn = opener if opener is not None else urllib.request.build_opener(AllowlistRedirect()).open
    try:
        with open_fn(req, timeout=60) as response:
            final_url = response.geturl() if hasattr(response, "geturl") else url
            if not host_allowed(final_url):
                raise SystemExit("refusing a download that left the official .gov allowlist")
            body = response.read()
    except SystemExit:
        raise
    except urllib.error.HTTPError as exc:
        print("HTTP %s %s" % (exc.code, url), flush=True)
        return None
    except Exception:
        print("fetch failed %s" % url, flush=True)
        return None
    paths["raw"].write_bytes(body)
    if source.get("kind") == "pdf":
        extract_pdf_text(paths["raw"], paths["text"])
    else:
        text = body.decode("utf-8", "replace")
        paths["text"].write_text(text)
    meta = {"url": url, "retrieved_at": now_iso(), "bytes": len(body)}
    (paths["raw"].parent / (source["id"] + ".meta.json")).write_text(json.dumps(meta, indent=1) + "\n")
    return paths


def load_source_text(source, cache_roots, fixture_root=None):
    for root in cache_roots:
        paths = cache_paths(source, root)
        cached = read_text(paths["text"])
        if cached.strip():
            return cached
        if source.get("kind") == "pdf" and paths["raw"].exists():
            extracted = extract_pdf_text(paths["raw"], paths["text"])
            if extracted.strip():
                return extracted
        raw = read_text(paths["raw"])
        if raw.strip() and source.get("kind") != "pdf":
            return raw
    if fixture_root:
        fixture = Path(fixture_root) / source.get("fixture", "")
        text = read_text(fixture)
        if text.strip() or fixture.exists():
            return text
    return ""


def _is_header_line(line):
    if COMMA_AMOUNT.search(line):
        return False
    return bool(re.search(
        r"(?i)requestors?|origination|amount\s*\(\$\)|dollars in thousands|"
        r"additional amount|budget request|total amount|project name|"
        r"community project funding|^\s*agency\b|^\s*account\b|^\s*state\b",
        line,
    ))


def _comma_amounts(line):
    return [int(match.group(1).replace(",", "")) for match in COMMA_AMOUNT.finditer(line)]


def normalize_fsgg_ocr_amounts(text):
    """Repair the two verified FSGG pdftotext amount glyphs before parsing."""
    return FSGG_OCR_AMOUNT.sub(r"\g<1>0", str(text or ""))


def parse_disclosure_table(text):
    """Return verified project_count and disclosed_amount_usd, or empty dict."""
    blob = normalize_fsgg_ocr_amounts(text)
    if not blob.strip():
        return {}
    thousands = bool(re.search(r"(?i)dollars in thousands", blob))
    additional_only = "Additional Amount" in blob
    count = 0
    total = 0
    for line in blob.splitlines():
        stripped = line.strip()
        if not stripped or re.fullmatch(r"\d{1,4}", stripped):
            continue
        if re.search(r"(?i)\b(?:a\.m\.|p\.m\.)\b", stripped):
            continue
        if _is_header_line(line):
            continue
        if additional_only:
            amounts = _comma_amounts(line)
            if not amounts:
                continue
            if len(amounts) >= 3:
                amount = amounts[-2]
            elif len(amounts) == 2:
                amount = amounts[0]
            else:
                amount = amounts[0]
        elif thousands:
            if not re.search(r"[A-Za-z]{3}", line):
                continue
            matches = list(THOUSANDS_AMOUNT.finditer(line))
            if not matches:
                continue
            raw = None
            amount = 0
            for match in reversed(matches):
                candidate = match.group(1)
                value = int(candidate.replace(",", ""))
                if value <= 0:
                    continue
                # Ignore form-feed leftovers and parenthetical counts such as "2 (INC)".
                if value < 100 and "," not in candidate:
                    continue
                if 1900 <= value <= 2100 and "," not in candidate:
                    continue
                raw = candidate
                amount = value
                break
            if not raw:
                continue
            amount *= 1000
        else:
            amounts = _comma_amounts(line)
            if not amounts:
                continue
            if not re.search(r"[A-Za-z]{2}", line):
                continue
            amount = amounts[0]
        count += 1
        total += amount
    if count <= 0:
        return {}
    return {"project_count": count, "disclosed_amount_usd": total}


def parse_statutory_amount(text):
    blob = re.sub(r"<[^>]+>", " ", str(text or ""))
    blob = re.sub(r"\s+", " ", blob)
    match = STATUTE_AMOUNT.search(blob)
    if not match:
        return {}
    amount = int(match.group(1).replace(",", ""))
    if amount <= 0:
        return {}
    return {"disclosed_amount_usd": amount}


def cited_sources(entry):
    out = []
    for source in entry.get("sources") or []:
        if source.get("cite") is False:
            continue
        out.append({"label": source["label"], "url": assert_official_url(source["url"])})
    return out


def build_record(entry, cache_roots, fixture_root=None):
    texts = []
    parsed_tables = []
    statute = {}
    for source in entry.get("sources") or []:
        assert_official_url(source["url"])
        text = load_source_text(source, cache_roots, fixture_root)
        texts.append(text)
        if source.get("kind") == "pdf":
            parsed = parse_disclosure_table(text)
            if parsed:
                parsed_tables.append(parsed)
        else:
            found = parse_statutory_amount(text)
            if found:
                statute = found
    record = {
        "label": entry["label"],
        "badge": BADGE,
        "disclosure_type": DISCLOSURE_TYPE,
        "fiscal_year": entry.get("fiscal_year") or "",
        "note": entry["note"],
        "sources": cited_sources(entry),
        "divisions": list(entry.get("divisions") or []),
    }
    if entry.get("public_law"):
        record["public_law"] = entry["public_law"]
    if entry.get("min_date"):
        record["min_date"] = entry["min_date"]
    if entry.get("max_date"):
        record["max_date"] = entry["max_date"]
    if entry.get("roll_calls"):
        record["roll_calls"] = list(entry["roll_calls"])
    if parsed_tables:
        record["project_count"] = sum(item["project_count"] for item in parsed_tables)
        record["disclosed_amount_usd"] = sum(item["disclosed_amount_usd"] for item in parsed_tables)
    elif statute:
        record["project_count"] = None
        record["disclosed_amount_usd"] = statute["disclosed_amount_usd"]
    else:
        record["project_count"] = None
        record["disclosed_amount_usd"] = None
    blob = json.dumps(record, ensure_ascii=False)
    if not copy_is_clean(blob):
        raise SystemExit("refusing editorial earmark copy for %s" % entry["key"])
    for source in record["sources"]:
        assert_official_url(source["url"])
    return record


def build_map(manifest, cache_roots, fixture_root=None, download=False, cache_root=None):
    cache_root = Path(cache_root or CACHE)
    out = {}
    for entry in manifest:
        if download:
            for source in entry.get("sources") or []:
                download_source(source, cache_root)
        record = build_record(entry, cache_roots, fixture_root=fixture_root)
        out[entry["key"]] = record
    return out


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Build official CPF/CDS earmark disclosures for snapshot votes.")
    parser.add_argument("--download", action="store_true", help="Fetch missing official .gov disclosure sources.")
    parser.add_argument("--out", default=str(OUT))
    parser.add_argument("--cache-dir", default=str(CACHE))
    parser.add_argument("--fixture-dir", default="")
    parser.add_argument("--manifest-json", default="", help="Optional JSON manifest override for tests.")
    return parser.parse_args(argv)


def main(argv=None):
    args = parse_args(argv)
    manifest = MANIFEST
    if args.manifest_json:
        manifest = json.loads(Path(args.manifest_json).read_text())
    cache_roots = [Path(args.cache_dir)]
    fixture_root = Path(args.fixture_dir) if args.fixture_dir else None
    records = build_map(
        manifest,
        cache_roots,
        fixture_root=fixture_root,
        download=args.download,
        cache_root=Path(args.cache_dir),
    )
    write_json(args.out, records)
    print("bill-earmarks: %d bills written" % len(records), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
