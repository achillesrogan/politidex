"""Official Congress.gov titles and CRS summaries for bills named in snapshot votes.

Collects unique 119th-Congress bill and resolution references from profile vote
rows, then writes data/build/site/bill-summaries.json from Congress.gov API v3
bill, titles, and summaries endpoints. Text is official Congress.gov / CRS
wording only. Nothing is generated or paraphrased.

By default every unique voted bill in the snapshot is included. Pass --limit N
only for a local smoke run. Cached per-bill JSON is reused unless --refresh or
--refresh-missing-crs is set.

  python3 ingest/bill_summaries.py              # cache / fixture only; no network
  python3 ingest/bill_summaries.py --download   # fetch missing cache entries

The API key is read from CONGRESS_API_KEY, then DATA_GOV_API_KEY, and is sent
only as the X-Api-Key header. It is never placed in a URL, log line, or file.
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, UA, now_iso, write_json

BASE = "https://api.congress.gov/v3"
SITE = BUILD / "site"
CACHE = RAW / "congress" / "bill-summaries"
FIXTURES = Path(__file__).resolve().parent / "fixtures" / "bill_summaries" / "cache"
OUT = SITE / "bill-summaries.json"
DEFAULT_CONGRESS = 119
DEFAULT_LIMIT = 0  # 0 / None means every unique voted bill
THROTTLE_SECONDS = 0.35
MAX_RETRIES = 6
RETRY_STATUSES = {429, 500, 502, 503, 504}
CRS_LABEL = "CRS summary"
PURPOSE_LABEL = "Official bill purpose (CRS summary pending)"

TYPE_PATH = {
    "HR": "hr",
    "S": "s",
    "HJRES": "hjres",
    "SJRES": "sjres",
    "HCONRES": "hconres",
    "SCONRES": "sconres",
    "HRES": "hres",
    "SRES": "sres",
}
TYPE_LABEL = {
    "HR": "H.R.",
    "S": "S.",
    "HJRES": "H.J.Res.",
    "SJRES": "S.J.Res.",
    "HCONRES": "H.Con.Res.",
    "SCONRES": "S.Con.Res.",
    "HRES": "H.Res.",
    "SRES": "S.Res.",
}
PUBLIC_SLUG = {
    "HR": "house-bill",
    "S": "senate-bill",
    "HJRES": "house-joint-resolution",
    "SJRES": "senate-joint-resolution",
    "HCONRES": "house-concurrent-resolution",
    "SCONRES": "senate-concurrent-resolution",
    "HRES": "house-resolution",
    "SRES": "senate-resolution",
}

# Longer forms first so H.J.Res. is not read as H.Res. or H.R.
BILL_RE = re.compile(
    r"(?i)(?<![A-Za-z])("
    r"H\.?\s*J\.?\s*RES\.?"
    r"|S\.?\s*J\.?\s*RES\.?"
    r"|H\.?\s*CON\.?\s*RES\.?"
    r"|S\.?\s*CON\.?\s*RES\.?"
    r"|H\.?\s*RES\.?"
    r"|S\.?\s*RES\.?"
    r"|H\.?\s*R\.?"
    r"|S\."
    r"|S(?=\s+\d)"
    r")\s*(\d+)\b"
)

# Case-sensitive dotted abbreviations only. Bare tokens such as FY must never
# match inside ordinary words like "modify".
ABBREV = (
    "U.S.C.", "U.S.A.", "U.S.", "D.C.", "S.J.Res.", "H.J.Res.", "S.Con.Res.",
    "H.Con.Res.", "S.Res.", "H.Res.", "S.Amdt.", "H.Amdt.", "H.R.", "E.O.",
    "Amdt.", "Nos.", "No.", "Inc.", "Secs.", "Sec.", "Mr.", "Mrs.", "Ms.",
    "Dr.", "Jr.", "Sr.", "vs.", "etc.", "e.g.", "i.e.", "Fig.", "Art.",
    "Gen.", "Gov.", "Sen.", "Rep.", "St.", "Mt.", "a.m.", "p.m.",
)
DISCLAIMER_RE = re.compile(
    r"(?i)^(the following analysis is based on draft\b|"
    r"this summary is based on draft\b|"
    r"note:)"
)
SHORT_TITLE_LEAD_RE = re.compile(
    r"(?i)^(this|the) (bill|act|resolution|joint resolution|concurrent resolution)\b"
)
OFFICIAL_TITLE_RE = re.compile(
    r"(?i)^(a bill|an original bill|to |providing for|a joint resolution|"
    r"a concurrent resolution|a resolution|making |establishing )"
)


def api_key():
    """CONGRESS_API_KEY, falling back to DATA_GOV_API_KEY. Never DEMO_KEY."""
    return (os.environ.get("CONGRESS_API_KEY") or os.environ.get("DATA_GOV_API_KEY") or "").strip()


def kind_key(raw):
    key = re.sub(r"[^A-Za-z]", "", str(raw or "")).upper()
    return key if key in TYPE_PATH else None


def bill_key(congress, bill_type, number):
    return "%d-%s-%s" % (int(congress), TYPE_PATH[bill_type], int(number))


def public_bill_url(congress, bill_type, number):
    n = int(congress)
    suffix = "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return "https://www.congress.gov/bill/%d%s-congress/%s/%d" % (
        n, suffix, PUBLIC_SLUG[bill_type], int(number),
    )


def parse_bill_refs(text):
    """Return unique (type, number) pairs in document order."""
    found = []
    seen = set()
    for match in BILL_RE.finditer(str(text or "")):
        bill_type = kind_key(match.group(1))
        number = str(int(match.group(2)))
        if not bill_type:
            continue
        item = (bill_type, number)
        if item in seen:
            continue
        seen.add(item)
        found.append(item)
    return found


def refs_from_vote(vote, congress=DEFAULT_CONGRESS):
    vote = vote or {}
    blob = " ".join(str(vote.get(key) or "") for key in ("legis", "question", "desc", "title"))
    refs = []
    for bill_type, number in parse_bill_refs(vote.get("legis")) + parse_bill_refs(blob):
        item = (int(vote.get("congress") or congress), bill_type, number)
        if item not in refs:
            refs.append(item)
    return refs


def collect_vote_rows(profile):
    rows = []
    if not isinstance(profile, dict):
        return rows
    rows.extend(profile.get("recent_votes") or [])
    patterns = profile.get("vote_patterns") or {}
    for area in patterns.get("policy_areas") or []:
        rows.extend((area or {}).get("votes") or [])
    return rows


def collect_bills_from_profiles(profiles, congress=DEFAULT_CONGRESS):
    found = []
    seen = set()
    for profile in profiles:
        for vote in collect_vote_rows(profile):
            for item in refs_from_vote(vote, congress):
                if item in seen:
                    continue
                seen.add(item)
                found.append(item)
    found.sort(key=lambda row: (row[0], list(TYPE_PATH).index(row[1]), int(row[2])))
    return found


def load_profiles(profiles_dir):
    folder = Path(profiles_dir)
    if not folder.exists():
        return []
    profiles = []
    for path in sorted(folder.glob("*.json")):
        try:
            profiles.append(json.loads(path.read_text()))
        except Exception:
            continue
    return profiles


def normalize_crs_spacing(text):
    value = re.sub(r"\s+", " ", str(text or "")).strip()
    value = re.sub(r"\(\s+", "(", value)
    value = re.sub(r"\s+\)", ")", value)
    value = re.sub(r"\s+([,.;:!?])", r"\1", value)
    return value


def strip_html(value):
    text = str(value or "")
    text = re.sub(r"(?i)<br\s*/?>", "\n", text)
    text = re.sub(r"(?i)</p>", "\n", text)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text).replace("\xa0", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n+", "\n", text)
    return normalize_crs_spacing(text.replace("\n", " "))


def paragraphs(value):
    raw = str(value or "")
    raw = re.sub(r"(?i)<br\s*/?>", "\n", raw)
    raw = re.sub(r"(?i)</p>", "\n", raw)
    out = []
    for part in re.split(r"\n+", raw):
        text = strip_html(part)
        if text:
            out.append(text)
    if not out:
        text = strip_html(raw)
        if text:
            out.append(text)
    return out


def _protect_abbreviations(text):
    protected = text
    for abbr in sorted(ABBREV, key=len, reverse=True):
        pattern = r"(?<![A-Za-z])" + re.escape(abbr) + r"(?![A-Za-z])"
        protected = re.sub(pattern, lambda match: match.group(0).replace(".", "\u2024"), protected)
    protected = re.sub(r"(?<![A-Za-z])([A-Z])\.(?![A-Za-z])", lambda match: match.group(1) + "\u2024", protected)
    return protected


def first_sentence(text):
    value = re.sub(r"\s+", " ", str(text or "")).strip()
    if not value:
        return ""
    protected = _protect_abbreviations(value)
    match = re.search(r"(.+?[.!?])(?:\s+|$)", protected)
    sentence = match.group(1) if match else protected
    sentence = sentence.replace("\u2024", ".")
    return re.sub(r"\s+", " ", sentence).strip()


def _looks_like_short_title_line(lead, nxt=""):
    if not lead or len(lead) > 160:
        return False
    if SHORT_TITLE_LEAD_RE.match(lead) or DISCLAIMER_RE.match(lead):
        return False
    if lead.endswith((".", "!", "?")):
        return False
    if nxt and (SHORT_TITLE_LEAD_RE.match(nxt) or re.match(r"^[A-Z][a-z]+s\b", nxt)):
        return True
    return not nxt


def skip_crs_disclaimers(parts):
    out = [part for part in parts if part]
    while out:
        lead = out[0]
        if not DISCLAIMER_RE.match(lead):
            break
        first = first_sentence(lead)
        rest = lead[len(first):].strip() if first and lead.startswith(first) else ""
        if rest:
            out[0] = rest
        else:
            out = out[1:]
    return out


def crs_body_paragraphs(html_text):
    parts = skip_crs_disclaimers(paragraphs(html_text))
    if len(parts) >= 2 and _looks_like_short_title_line(parts[0], parts[1]):
        parts = parts[1:]
    elif len(parts) == 1:
        # A glued "Short Title The bill ..." line can survive if <br> was lost.
        glued = re.match(
            r"^(.{8,120}?)\s+((?:This|The) (?:bill|act|resolution|joint resolution|concurrent resolution)\b.*)$",
            parts[0],
        )
        if glued and not SHORT_TITLE_LEAD_RE.match(glued.group(1)):
            parts = [glued.group(2)]
    return skip_crs_disclaimers(parts)


def crs_first_sentence(html_text):
    parts = crs_body_paragraphs(html_text)
    if not parts:
        return ""
    body = normalize_crs_spacing(" ".join(parts))
    sentence = first_sentence(body)
    if sentence and not sentence.endswith((".", "!", "?")):
        sentence += "."
    return sentence


def select_crs_summary(summaries):
    rows = [row for row in (summaries or []) if isinstance(row, dict) and strip_html(row.get("text"))]
    if not rows:
        return None

    def sort_key(row):
        update = str(row.get("updateDate") or "")
        action = str(row.get("actionDate") or "")
        length = len(strip_html(row.get("text")))
        return (update, action, length)

    rows.sort(key=sort_key, reverse=True)
    latest = rows[0]
    # If the newest row is a stub, keep a longer official summary from the same bill.
    longest = max(rows, key=lambda row: len(strip_html(row.get("text"))))
    if len(strip_html(latest.get("text"))) < 80 and len(strip_html(longest.get("text"))) > len(strip_html(latest.get("text"))):
        return longest
    return latest


def clean_title(text):
    return re.sub(r"\s+", " ", str(text or "")).strip()


def pick_title(titles, *needles):
    items = [row for row in (titles or []) if isinstance(row, dict) and clean_title(row.get("title"))]
    for needle in needles:
        for row in items:
            kind = str(row.get("titleType") or row.get("type") or "")
            if needle.lower() in kind.lower():
                return clean_title(row.get("title"))
    return ""


def official_title_from(bill, titles):
    official = pick_title(
        titles,
        "Official Title as Introduced",
        "Official Title as Enacted",
        "Official Title from",
        "Official Title",
    )
    if official:
        return official
    bill_title = clean_title((bill or {}).get("title"))
    if bill_title and OFFICIAL_TITLE_RE.match(bill_title):
        return bill_title
    display = pick_title(titles, "Display Title")
    if display and OFFICIAL_TITLE_RE.match(display):
        return display
    return bill_title


def is_concise_short_title(text):
    value = str(text or "").strip()
    if not value or len(value) > 120:
        return False
    return not OFFICIAL_TITLE_RE.match(value)


def latest_stage_short_title(titles):
    items = [row for row in (titles or []) if isinstance(row, dict) and str(row.get("title") or "").strip()]
    stage_needles = (
        "Short Title(s) as Enacted",
        "Short Title(s) from ENR",
        "Short Title(s) as Passed Senate",
        "Short Title(s) as Passed House",
        "Short Title(s) as Introduced",
        "Short Title",
    )
    for needle in stage_needles:
        for row in items:
            kind = str(row.get("titleType") or row.get("type") or "")
            title = str(row.get("title") or "").strip()
            if needle.lower() in kind.lower() and is_concise_short_title(title):
                return title
    return ""


def short_title_from(bill, titles):
    display = display_title_from(bill, titles)
    bill_title = clean_title((bill or {}).get("title"))
    for candidate in (bill_title, display):
        if is_concise_short_title(candidate):
            return candidate
    if display and not is_concise_short_title(display):
        return ""
    staged = latest_stage_short_title(titles)
    if staged and bill_title and is_concise_short_title(bill_title) and staged != bill_title:
        return ""
    return staged if is_concise_short_title(staged) else ""


def display_title_from(bill, titles):
    return pick_title(titles, "Display Title") or clean_title((bill or {}).get("title"))


def cache_dir_for(congress, bill_type, number, cache_root):
    return Path(cache_root) / bill_key(congress, bill_type, number)


def cache_paths(congress, bill_type, number, cache_root):
    folder = cache_dir_for(congress, bill_type, number, cache_root)
    return {
        "bill": folder / "bill.json",
        "titles": folder / "titles.json",
        "summaries": folder / "summaries.json",
    }


def scrub_text(value):
    text = str(value or "")
    text = re.sub(r"(?i)([?&])api_key=[^&\s]*", r"\1", text)
    text = re.sub(r"(?i)\bapi_key=[^\s&]*", "api_key=", text)
    return text.rstrip("?&")


def scrub(value):
    if isinstance(value, dict):
        out = {}
        for key, item in value.items():
            if str(key).lower() in {"api_key", "apikey", "x-api-key"}:
                continue
            out[key] = scrub(item)
        return out
    if isinstance(value, list):
        return [scrub(item) for item in value]
    if isinstance(value, str) and ("api_key=" in value.lower() or "apikey=" in value.lower()):
        return scrub_text(value)
    return value


class RefuseRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise SystemExit("refusing an HTTP redirect so the API key is not forwarded")


def request_url(path):
    if path.startswith("http") or "api_key=" in path or "DATA_GOV_API_KEY" in path or "CONGRESS_API_KEY" in path:
        raise SystemExit("refusing a request path that is not a relative API path")
    return BASE + path


def retry_delay(attempt, retry_after=None):
    if retry_after:
        try:
            wait = float(retry_after)
            if wait > 0:
                return wait
        except (TypeError, ValueError):
            pass
    return min(60.0, THROTTLE_SECONDS * (2 ** max(0, int(attempt))))


def fetch_json(path, key, opener=None, sleep=None, retries=None):
    url = request_url(path)
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "application/json",
        "X-Api-Key": key,
    })
    header_names = {name.lower() for name, _value in req.header_items()}
    if "x-api-key" not in header_names:
        raise SystemExit("refusing to send the Congress.gov key without the X-Api-Key header")
    if "api_key" in header_names:
        raise SystemExit("refusing to send the key as a header other than X-Api-Key")
    if "api_key=" in url.lower():
        raise SystemExit("refusing a request URL that contains api_key=")
    open_fn = opener if opener is not None else urllib.request.build_opener(RefuseRedirect()).open
    pause = sleep if sleep is not None else time.sleep
    attempts = MAX_RETRIES if retries is None else max(1, int(retries))
    last_error = ""
    for attempt in range(attempts):
        try:
            with open_fn(req, timeout=40) as response:
                body = response.read()
            pause(THROTTLE_SECONDS)
            return scrub(json.loads(body))
        except urllib.error.HTTPError as exc:
            last_error = "HTTP %s %s" % (exc.code, path.split("?", 1)[0])
            retry_after = None
            try:
                retry_after = exc.headers.get("Retry-After") if exc.headers else None
            except Exception:
                retry_after = None
            if exc.code in RETRY_STATUSES and attempt < attempts - 1:
                pause(retry_delay(attempt, retry_after))
                continue
            print(scrub_text(last_error), flush=True)
            return None
        except Exception as exc:
            last_error = "fetch failed %s" % path.split("?", 1)[0]
            if attempt < attempts - 1:
                pause(retry_delay(attempt))
                continue
            print(scrub_text(last_error + " " + str(exc)), flush=True)
            return None
    if last_error:
        print(scrub_text(last_error), flush=True)
    return None


def read_cached(path):
    path = Path(path)
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text())
    except Exception:
        return None


def write_cached(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(scrub(data), indent=1, ensure_ascii=False) + "\n")
    tmp.replace(path)


def payload_has_crs(payload):
    for row in summaries_list(payload):
        if isinstance(row, dict) and strip_html(row.get("text")):
            return True
    return False


def apply_limit(bills, limit):
    rows = list(bills or [])
    if limit is None:
        return rows
    try:
        cap = int(limit)
    except (TypeError, ValueError):
        cap = 0
    if cap <= 0:
        return rows
    return rows[:cap]


def load_bill_payloads(congress, bill_type, number, cache_roots):
    for root in cache_roots:
        paths = cache_paths(congress, bill_type, number, root)
        bill = read_cached(paths["bill"])
        titles = read_cached(paths["titles"])
        summaries = read_cached(paths["summaries"])
        if bill or titles or summaries:
            return {"bill": bill, "titles": titles, "summaries": summaries, "root": str(root)}
    return None


def download_bill(congress, bill_type, number, key, cache_root, refresh=False, refresh_missing_crs=False, fetch=None, sleep=None):
    slug = TYPE_PATH[bill_type]
    prefix = "/bill/%d/%s/%s" % (int(congress), slug, int(number))
    paths = cache_paths(congress, bill_type, number, cache_root)
    fetch_fn = fetch if fetch is not None else fetch_json
    payloads = {}
    cached_summaries = read_cached(paths["summaries"]) if paths["summaries"].exists() else None
    refresh_summaries = bool(refresh) or (
        bool(refresh_missing_crs) and not payload_has_crs(cached_summaries)
    )
    for kind, suffix in (("bill", ""), ("titles", "/titles"), ("summaries", "/summaries")):
        reuse = paths[kind].exists() and not refresh and not (kind == "summaries" and refresh_summaries)
        if reuse:
            payloads[kind] = read_cached(paths[kind])
            continue
        query = "?format=json&limit=250"
        if kind == "summaries":
            query += "&fromDateTime=1990-01-01T00:00:00Z"
        data = fetch_fn(prefix + suffix + query, key, sleep=sleep) if fetch is None else fetch_fn(prefix + suffix + query, key)
        if data is None:
            payloads[kind] = read_cached(paths[kind]) if paths[kind].exists() else None
            continue
        data["_retrieved_at"] = now_iso()
        write_cached(paths[kind], data)
        payloads[kind] = data
    return payloads


def summaries_list(payload):
    if not payload:
        return []
    if isinstance(payload, list):
        return payload
    return payload.get("summaries") or []


def titles_list(payload):
    if not payload:
        return []
    if isinstance(payload, list):
        return payload
    return payload.get("titles") or []


def bill_obj(payload):
    if not payload:
        return {}
    if isinstance(payload, dict) and isinstance(payload.get("bill"), dict):
        return payload["bill"]
    return payload if isinstance(payload, dict) else {}


def build_record(congress, bill_type, number, payloads, retrieved_at=None):
    bill = bill_obj((payloads or {}).get("bill"))
    titles = titles_list((payloads or {}).get("titles"))
    summaries = summaries_list((payloads or {}).get("summaries"))
    official = clean_title(official_title_from(bill, titles))
    display = clean_title(display_title_from(bill, titles))
    short = clean_title(short_title_from(bill, titles))
    chosen = select_crs_summary(summaries)
    crs_html = (chosen or {}).get("text") or ""
    crs_text = normalize_crs_spacing(" ".join(crs_body_paragraphs(crs_html))) if crs_html else ""
    first = crs_first_sentence(crs_html) if crs_html else ""
    policy = ""
    area = bill.get("policyArea")
    if isinstance(area, dict):
        policy = str(area.get("name") or "").strip()
    elif area:
        policy = str(area).strip()
    retrieved = retrieved_at or (payloads or {}).get("bill", {}) or {}
    if isinstance(retrieved, dict):
        retrieved = retrieved.get("_retrieved_at") or now_iso()
    if not official and not display and not first:
        return None
    if crs_text or first:
        explanation_kind = "crs_summary"
        explanation_text = crs_text or first
        explanation_first_sentence = first or first_sentence(crs_text)
        explanation_label = CRS_LABEL
    elif official:
        explanation_kind = "official_purpose"
        explanation_text = official
        explanation_first_sentence = official
        explanation_label = PURPOSE_LABEL
    else:
        explanation_kind = ""
        explanation_text = ""
        explanation_first_sentence = ""
        explanation_label = ""
    return {
        "label": TYPE_LABEL[bill_type] + " " + str(int(number)),
        "short_title": short,
        "official_title": official,
        "display_title": display or short or official,
        "crs_summary_text": crs_text,
        "crs_first_sentence": first,
        "crs_action_desc": str((chosen or {}).get("actionDesc") or ""),
        "crs_update_date": str((chosen or {}).get("updateDate") or ""),
        "policy_area": policy,
        "source_url": public_bill_url(congress, bill_type, number),
        "retrieved_at": retrieved,
        "explanation_kind": explanation_kind,
        "explanation_text": explanation_text,
        "explanation_first_sentence": explanation_first_sentence,
        "explanation_label": explanation_label,
    }


def build_map(bills, cache_roots, download=False, key="", cache_root=None, refresh=False, refresh_missing_crs=False, fetch=None, sleep=None):
    cache_root = Path(cache_root or CACHE)
    out = {}
    missing = 0
    for congress, bill_type, number in bills:
        payloads = None
        if download:
            if not key:
                raise SystemExit("Set CONGRESS_API_KEY or DATA_GOV_API_KEY before --download.")
            payloads = download_bill(
                congress,
                bill_type,
                number,
                key,
                cache_root,
                refresh=refresh,
                refresh_missing_crs=refresh_missing_crs,
                fetch=fetch,
                sleep=sleep,
            )
        else:
            payloads = load_bill_payloads(congress, bill_type, number, cache_roots)
        if not payloads:
            missing += 1
            continue
        record = build_record(congress, bill_type, number, payloads)
        if not record:
            missing += 1
            continue
        out[bill_key(congress, bill_type, number)] = record
    return out, missing


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Build official Congress.gov bill summaries for snapshot votes.")
    parser.add_argument("--download", action="store_true", help="Fetch missing Congress.gov cache entries.")
    parser.add_argument("--refresh", action="store_true", help="Re-fetch cached Congress.gov bill, titles, and summaries.")
    parser.add_argument(
        "--refresh-missing-crs",
        action="store_true",
        help="Re-fetch summaries only for cached bills whose CRS summary is missing or empty.",
    )
    parser.add_argument("--profiles-dir", default=str(SITE / "profiles"))
    parser.add_argument("--out", default=str(OUT))
    parser.add_argument("--cache-dir", default=str(CACHE))
    parser.add_argument("--fixture-dir", default=str(FIXTURES))
    parser.add_argument("--congress", type=int, default=DEFAULT_CONGRESS)
    parser.add_argument("--bills-json", default="", help="Optional JSON list of [congress, type, number] refs.")
    parser.add_argument(
        "--limit",
        type=int,
        default=DEFAULT_LIMIT,
        help="Optional cap for local smoke runs. 0 (default) fetches every unique voted bill.",
    )
    return parser.parse_args(argv)


def main(argv=None):
    args = parse_args(argv)
    if args.bills_json:
        bills = [tuple(row) for row in json.loads(Path(args.bills_json).read_text())]
        bills = [(int(c), kind_key(t) or str(t).upper(), str(int(n))) for c, t, n in bills]
    else:
        bills = collect_bills_from_profiles(load_profiles(args.profiles_dir), args.congress)
    bills = apply_limit(bills, args.limit)
    cache_roots = [Path(args.cache_dir)]
    fixture_dir = Path(args.fixture_dir)
    if fixture_dir.exists():
        cache_roots.append(fixture_dir)
    download = bool(args.download or args.refresh or args.refresh_missing_crs)
    key = api_key() if download else ""
    records, missing = build_map(
        bills,
        cache_roots,
        download=download,
        key=key,
        cache_root=Path(args.cache_dir),
        refresh=args.refresh,
        refresh_missing_crs=args.refresh_missing_crs,
    )
    write_json(args.out, records)
    print("bill-summaries: %d bills, %d written, %d missing" % (len(bills), len(records), missing), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
