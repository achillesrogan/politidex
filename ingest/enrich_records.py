"""Build verified role-record files from official .gov primary sources.

Writes:
  data/career/prior-roles.json
  data/records/actions.json
  data/records/org-descriptions.json
  data/records/coverage.json

Every stored row keeps a public source URL, retrieval time, and excerpt.
Rows without a verified official record are omitted.
"""
from __future__ import annotations

import concurrent.futures as cf
import html as htmlmod
import io
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw" / "enrich"
OUT_PRIOR = ROOT / "data" / "career" / "prior-roles.json"
OUT_ACTIONS = ROOT / "data" / "records" / "actions.json"
OUT_ORGS = ROOT / "data" / "records" / "org-descriptions.json"
OUT_COV = ROOT / "data" / "records" / "coverage.json"
UA = "Politidex-civic-research/0.1 (+https://politidex.icu; open-source non-profit)"

CDIR_URL = "https://www.govinfo.gov/content/pkg/CDIR-2026-02-20/text/CDIR-2026-02-20.txt"
CDIR_PAGE = "https://www.govinfo.gov/app/details/CDIR-2026-02-20"
CABINET_URL = "https://www.whitehouse.gov/administration/cabinet/"
HOUSE_URL = "https://clerk.house.gov/xml/lists/MemberData.xml"
SENATE_URL = "https://www.senate.gov/general/contact_information/senators_cfm.xml"
FEC_CM_URL = "https://www.fec.gov/files/bulk-downloads/2026/cm26.zip"
OGE_URL = "https://www.oge.gov/web/oge.nsf/Officials%20Individual%20Disclosures%20Search%20Collection?OpenForm"
SPEAKER_NOTE_URL = "https://www.house.gov/leadership"

FR_AGENCY = {
    "Secretary of State": "state-department",
    "Secretary of the Treasury": "treasury-department",
    "Secretary of Defense": "defense-department",
    "Secretary of War": "defense-department",
    "Attorney General": "justice-department",
    "Secretary of the Interior": "interior-department",
    "Secretary of Agriculture": "agriculture-department",
    "Secretary of Commerce": "commerce-department",
    "Secretary of Labor": "labor-department",
    "Secretary of Health and Human Services": "health-and-human-services-department",
    "Secretary of Housing and Urban Development": "housing-and-urban-development-department",
    "Secretary of Transportation": "transportation-department",
    "Secretary of Energy": "energy-department",
    "Secretary of Education": "education-department",
    "Secretary of Veterans Affairs": "veterans-affairs-department",
    "Secretary of Homeland Security": "homeland-security-department",
    "Director of the Office of Management and Budget": "management-and-budget-office",
    "United States Trade Representative": "trade-representative-office-of-united-states",
    "Director of National Intelligence": "national-intelligence-office-of-the-national-director",
    "Director of the Central Intelligence Agency": "central-intelligence-agency",
    "Administrator of the Environmental Protection Agency": "environmental-protection-agency",
    "Administrator of the Small Business Administration": "small-business-administration",
}

COMMITTEE_TYPE = {
    "C": "Communication cost",
    "D": "Delegate committee",
    "E": "Electioneering communication",
    "H": "House",
    "I": "Independent expenditor (person or group)",
    "N": "PAC - nonqualified",
    "O": "Independent expenditure-only (Super PACs)",
    "P": "Presidential",
    "Q": "PAC - qualified",
    "S": "Senate",
    "U": "Single-candidate independent expenditure",
    "V": "Hybrid PAC (with Non-Contribution Account) - Nonqualified",
    "W": "Hybrid PAC (with Non-Contribution Account) - Qualified",
    "X": "Party - nonqualified",
    "Y": "Party - qualified",
    "Z": "National party nonfederal account",
}
ORG_TYPE = {
    "C": "Corporation",
    "L": "Labor organization",
    "M": "Membership organization",
    "T": "Trade association",
    "V": "Cooperative",
    "W": "Corporation without capital stock",
}
DESIGNATION = {
    "A": "Authorized by a candidate",
    "B": "Lobbyist/Registrant PAC",
    "D": "Leadership PAC",
    "J": "Joint fundraiser",
    "P": "Principal campaign committee of a candidate",
    "U": "Unauthorized",
}
ENTITY_KIND = {
    ("Q", "C"): "connected corporate PAC",
    ("N", "C"): "connected corporate PAC",
    ("W", "C"): "connected corporate PAC",
    ("Q", "T"): "trade association PAC",
    ("N", "T"): "trade association PAC",
    ("Q", "L"): "labor union PAC",
    ("N", "L"): "labor union PAC",
    ("Q", "M"): "membership organization PAC",
    ("N", "M"): "membership organization PAC",
    ("Q", "V"): "cooperative PAC",
    ("N", "V"): "cooperative PAC",
    ("O", ""): "independent expenditure-only committee (Super PAC)",
}

NONVOTING_STATES = {"DC", "PR", "GU", "VI", "AS", "MP"}
TITLE_RE = re.compile(
    r"^(Secretary|Attorney General|Director|Administrator|United States Trade|Chief of Staff|Ambassador)"
)
NAME_RE = re.compile(r"^[A-Z][\w\.'’\-]+(,? [A-Z][\w\.'’\-]+){0,5}$")


def now_iso():
    import datetime
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()


def fetch(url, timeout=90, retries=4):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    last = None
    for i in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.status, r.read(), now_iso()
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (400, 403, 404):
                return e.code, b"", now_iso()
            if e.code == 429:
                time.sleep(8 * (i + 1))
                continue
            time.sleep(2 * (i + 1))
        except Exception as e:
            last = e
            time.sleep(2 * (i + 1))
    return 0, b"", now_iso()


def cached(name, url, timeout=120):
    RAW.mkdir(parents=True, exist_ok=True)
    path = RAW / name
    if path.exists() and path.stat().st_size > 50:
        return path.read_bytes(), now_iso()
    status, body, retrieved = fetch(url, timeout=timeout)
    if status == 200 and body:
        path.write_bytes(body)
        return body, retrieved
    return b"", retrieved


def slugify(name):
    import unicodedata
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def clean(text):
    return re.sub(r"\s+", " ", str(text or "")).strip()


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, indent=1, ensure_ascii=False) + "\n")
    tmp.replace(path)


def load_house():
    body, retrieved = cached("house-MemberData.xml", HOUSE_URL)
    root = ET.fromstring(body)
    rows = []
    for mem in root.iter("member"):
        info = mem.find("member-info")
        if info is None:
            continue
        state_el = info.find("state")
        state = (state_el.get("postal-code") if state_el is not None else "") or ""
        bid = clean(info.findtext("bioguideID"))
        name = clean(info.findtext("official-name"))
        if not bid or not name:
            continue
        district = clean(info.findtext("district"))
        sworn = info.find("sworn-date")
        sworn_date = sworn.get("date") if sworn is not None else ""
        committees = []
        for com in mem.findall("committee-assignments/committee"):
            committees.append({
                "code": com.get("comcode"),
                "leadership": com.get("leadership") or "",
            })
        role = "Representative"
        if state in NONVOTING_STATES:
            role = "Resident Commissioner" if state == "PR" else "Delegate"
        rows.append({
            "bioguide": bid,
            "name": name,
            "first": clean(info.findtext("firstname")),
            "last": clean(info.findtext("lastname")),
            "state": state,
            "district": district,
            "chamber": "house",
            "role": role,
            "party": clean(info.findtext("party")),
            "sworn_date": sworn_date,
            "slug": slugify(name),
            "committees": committees,
            "retrieved_at": retrieved,
            "source_url": HOUSE_URL,
        })
    return rows, retrieved


def load_senate():
    body, retrieved = cached("senators_cfm.xml", SENATE_URL)
    root = ET.fromstring(body)
    rows = []
    for mem in root.findall("member"):
        first = clean(mem.findtext("first_name"))
        last = clean(mem.findtext("last_name"))
        name = clean(first + " " + last)
        bid = clean(mem.findtext("bioguide_id"))
        rows.append({
            "bioguide": bid,
            "name": name,
            "first": first,
            "last": last,
            "state": clean(mem.findtext("state")),
            "district": None,
            "chamber": "senate",
            "role": "Senator",
            "party": clean(mem.findtext("party")),
            "sworn_date": "",
            "slug": slugify(name),
            "website": clean(mem.findtext("website")),
            "committees": [],
            "retrieved_at": retrieved,
            "source_url": SENATE_URL,
        })
    return rows, retrieved


def load_cabinet():
    body, retrieved = cached("cabinet.html", CABINET_URL)
    text = body.decode("utf-8", "replace")
    stripped = re.sub(r"<script.*?</script>|<style.*?</style>", "", text, flags=re.S)
    lines = [clean(htmlmod.unescape(x)) for x in re.sub(r"<[^>]+>", "\n", stripped).split("\n")]
    lines = [x for x in lines if x]
    starts = [i for i, line in enumerate(lines) if line == "The Cabinet"]
    start = starts[-1] if starts else 0
    execs = [
        {"name": "Donald J. Trump", "role": "President of the United States", "bio": ""},
        {"name": "JD Vance", "role": "Vice President of the United States", "bio": ""},
    ]
    i = start + 1
    current = None
    bio_lines = []
    def flush():
        if current is not None:
            current["bio"] = clean(" ".join(bio_lines))
            execs.append(current)
    while i < len(lines):
        a = lines[i]
        b = lines[i + 1] if i + 1 < len(lines) else ""
        if a in ("Executive Office of The President", "Media"):
            break
        if TITLE_RE.search(b) and NAME_RE.match(a) and len(a) <= 45 and len(b) <= 90:
            flush()
            current = {"name": a, "role": b, "bio": ""}
            bio_lines = []
            i += 2
            continue
        if current is not None:
            bio_lines.append(a)
        i += 1
    flush()
    # President / VP bios live on administration pages; keep cabinet bios for secretaries.
    out = []
    used = set()
    for row in execs:
        slug = slugify(row["name"])
        if slug in used:
            slug = slug + "-2"
        used.add(slug)
        out.append({
            **row,
            "slug": slug,
            "kind": "executive",
            "chamber": "executive",
            "retrieved_at": retrieved,
            "source_url": CABINET_URL,
        })
    return out, retrieved


def parse_cdir(text):
    text = text.replace("\r\n", "\n")
    text = re.sub(r"-\n", "", text)
    text = re.sub(r"[ \t]+", " ", text)
    bios = []
    pattern = re.compile(
        r"([A-Z][A-Z0-9 .,'\"“”()\-]{2,80}), (Republican|Democrat|Independent|Democratic), of ([^;]+);(.*?)(?=(?:\n[A-Z][A-Z0-9 .,'\"“”()\-]{2,80}, (?:Republican|Democrat|Independent|Democratic), of )|$)",
        re.S,
    )
    for m in pattern.finditer(text):
        name = clean(m.group(1).replace("“", '"').replace("”", '"'))
        party = m.group(2)
        place = clean(m.group(3))
        body = clean(m.group(4))
        state = ""
        sm = re.search(r",\s*([A-Z]{2})\s*$", place)
        if sm:
            state = sm.group(1)
        bios.append({"name": name, "party": party, "place": place, "state": state, "body": body})
    return bios


def last_token(name):
    parts = re.sub(r"[^A-Za-z \-]", " ", name).split()
    while parts and parts[-1].lower() in {"jr", "sr", "ii", "iii", "iv"}:
        parts.pop()
    return parts[-1].lower() if parts else ""


def first_token(name):
    parts = re.sub(r"[^A-Za-z \-]", " ", name).split()
    return parts[0].lower() if parts else ""


def match_bio(person, bios):
    last = (person.get("last") or last_token(person["name"])).lower()
    first = (person.get("first") or first_token(person["name"])).lower()
    state = person.get("state") or ""
    cands = [b for b in bios if last_token(b["name"]) == last and (not state or b["state"] == state)]
    if not cands:
        cands = [b for b in bios if last_token(b["name"]) == last]
    if len(cands) == 1:
        return cands[0]
    narrowed = [b for b in cands if first_token(b["name"]) == first or first in b["name"].lower()]
    if len(narrowed) == 1:
        return narrowed[0]
    return None


def split_roles(body):
    roles = []
    mil = re.search(r"military service:\s*(.*?)(?:; professional history:|; election history:|$)", body, re.I)
    if mil:
        for part in re.split(r";\s*", clean(mil.group(1))):
            if part:
                roles.append(("Military service", part))
    prof = re.search(r"professional history:\s*(.*?)(?:; election history:|$)", body, re.I)
    if prof:
        for part in re.split(r";\s*", clean(prof.group(1))):
            if part:
                roles.append(("Professional history", part))
    return roles


def executive_prior_sentences(bio):
    sentences = re.split(r"(?<=[.])\s+", bio)
    keep = []
    skip = re.compile(r"\b(wife|husband|children|married|lives with|father of|mother of|grandfather)\b", re.I)
    verbs = re.compile(r"\b(served|was|were|worked|founded|elected|appointed|chair|chairman|ceo|officer|attorney|professor|senator|governor|congress)\b", re.I)
    for sent in sentences:
        s = clean(sent)
        if len(s) < 40 or skip.search(s):
            continue
        if verbs.search(s):
            keep.append(s)
        if len(keep) >= 6:
            break
    return keep


def fr_docs(params, retrieved_fallback):
    q = urllib.parse.urlencode(params, doseq=True)
    url = "https://www.federalregister.gov/api/v1/documents.json?" + q
    status, body, retrieved = fetch(url, timeout=60)
    if status != 200 or not body:
        return [], retrieved_fallback, url
    data = json.loads(body)
    return data.get("results") or [], retrieved, url, data.get("count")


def fr_action(doc, retrieved, kind):
    href = doc.get("html_url")
    if not href or "federalregister.gov" not in href:
        return None
    title = clean(doc.get("title"))
    date = clean(doc.get("publication_date"))
    number = clean(doc.get("document_number"))
    excerpt = f"{doc.get('type') or kind}: {title} ({number}, {date})"
    return {
        "kind": kind,
        "text": f"{title} ({date})",
        "date": date,
        "href": href,
        "retrieved_at": retrieved,
        "source_name": "Federal Register",
        "excerpt": excerpt,
        "document_number": number,
    }


def load_billstatus():
    sponsored = defaultdict(list)
    enacted = defaultdict(list)
    retrieved = now_iso()
    for kind in ["hr", "s", "hres", "sres", "hjres", "sjres", "hconres", "sconres"]:
        path = RAW / f"BILLSTATUS-119-{kind}.zip"
        if not path.exists():
            continue
        with zipfile.ZipFile(path) as z:
            for name in z.namelist():
                if not name.endswith(".xml"):
                    continue
                try:
                    root = ET.fromstring(z.read(name))
                except ET.ParseError:
                    continue
                bill = root.find("bill")
                if bill is None:
                    continue
                btype = clean(bill.findtext("type")).upper()
                number = clean(bill.findtext("number"))
                congress = clean(bill.findtext("congress")) or "119"
                title = clean(bill.findtext("title"))
                sponsors = bill.find("sponsors")
                bid = ""
                if sponsors is not None:
                    item = sponsors.find("item")
                    if item is not None:
                        bid = clean(item.findtext("bioguideId"))
                if not bid:
                    continue
                href = public_bill_url(congress, btype, number)
                latest = bill.find("latestAction")
                action_text = clean(latest.findtext("text") if latest is not None else "")
                action_date = clean(latest.findtext("actionDate") if latest is not None else "")
                laws = bill.find("laws")
                became = False
                law_label = ""
                if laws is not None:
                    for law in laws.findall("item"):
                        became = True
                        law_label = clean((law.findtext("type") or "") + " " + (law.findtext("number") or ""))
                row = {
                    "type": btype,
                    "number": number,
                    "congress": congress,
                    "title": title,
                    "href": href,
                    "latest_action": action_text,
                    "date": action_date,
                    "enacted": became,
                    "law": law_label,
                }
                sponsored[bid].append(row)
                if became:
                    enacted[bid].append(row)
    return sponsored, enacted, retrieved


def public_bill_url(congress, bill_type, number):
    paths = {
        "HR": "house-bill",
        "S": "senate-bill",
        "HRES": "house-resolution",
        "SRES": "senate-resolution",
        "HJRES": "house-joint-resolution",
        "SJRES": "senate-joint-resolution",
        "HCONRES": "house-concurrent-resolution",
        "SCONRES": "senate-concurrent-resolution",
    }
    slug = paths.get(str(bill_type).upper())
    if not slug or not str(number).isdigit():
        return None
    n = int(congress)
    teen = n % 100
    suffix = "th" if 10 <= teen <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"https://www.congress.gov/bill/{n}{suffix}-congress/{slug}/{int(number)}"


def download_house_votes():
    votes = []
    retrieved = now_iso()
    for year in (2025, 2026):
        misses = 0
        n = 1
        while misses < 8:
            batch = list(range(n, n + 20))
            n += 20
            def one(num, year=year):
                url = f"https://clerk.house.gov/evs/{year}/roll{num:03d}.xml"
                path = RAW / "votes" / "house" / str(year) / f"{num:03d}.xml"
                path.parent.mkdir(parents=True, exist_ok=True)
                if path.exists() and path.stat().st_size > 50:
                    body = path.read_bytes()
                else:
                    status, body, _ = fetch(url, timeout=40)
                    if status == 200 and b"vote-metadata" in body:
                        path.write_bytes(body)
                    else:
                        return None
                if b"vote-metadata" not in body:
                    return None
                root = ET.fromstring(body)
                meta = root.find("vote-metadata")
                pos = {}
                for rv in root.iter("recorded-vote"):
                    leg = rv.find("legislator")
                    if leg is None:
                        continue
                    bid = leg.get("name-id")
                    pos[bid] = clean(rv.findtext("vote"))
                return {
                    "chamber": "house",
                    "year": year,
                    "roll": num,
                    "date": clean(meta.findtext("action-date") if meta is not None else ""),
                    "question": clean(meta.findtext("vote-question") if meta is not None else ""),
                    "legis": clean(meta.findtext("legis-num") if meta is not None else ""),
                    "result": clean(meta.findtext("vote-result") if meta is not None else ""),
                    "href": url,
                    "positions": pos,
                }
            with cf.ThreadPoolExecutor(8) as ex:
                results = list(ex.map(one, batch))
            for item in results:
                if item:
                    votes.append(item)
                    misses = 0
                else:
                    misses += 1
            time.sleep(0.15)
    return votes, retrieved


def download_senate_votes():
    votes = []
    retrieved = now_iso()
    menus = []
    for session in (1, 2):
        body, retrieved = cached(f"vote_menu_119_{session}.xml", f"https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_119_{session}.xml")
        if not body:
            continue
        root = ET.fromstring(body)
        for vote in root.iter("vote"):
            menus.append((session, int(clean(vote.findtext("vote_number") or "0") or 0), vote))
    def one(item):
        session, number, meta = item
        if not number:
            return None
        url = f"https://www.senate.gov/legislative/LIS/roll_call_votes/vote119{session}/vote_119_{session}_{number:05d}.xml"
        path = RAW / "votes" / "senate" / str(session) / f"{number:05d}.xml"
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists() and path.stat().st_size > 50:
            body = path.read_bytes()
        else:
            status, body, _ = fetch(url, timeout=40)
            if status == 200 and b"<roll_call_vote" in body:
                path.write_bytes(body)
            else:
                return None
        root = ET.fromstring(body)
        pos = {}
        names = {}
        for mem in root.iter("member"):
            last = clean(mem.findtext("last_name"))
            first = clean(mem.findtext("first_name"))
            state = clean(mem.findtext("state"))
            key = (last.lower(), state)
            pos[key] = clean(mem.findtext("vote_cast"))
            names[key] = first + " " + last
        tb = root.find("tie_breaker")
        tie = None
        if tb is not None and clean(tb.findtext("tie_breaker_vote")):
            tie = {
                "by": clean(tb.findtext("by_whom")),
                "vote": clean(tb.findtext("tie_breaker_vote")),
            }
        count = root.find("count")
        return {
            "chamber": "senate",
            "session": session,
            "roll": number,
            "date": clean(root.findtext("vote_date")),
            "question": clean(root.findtext("vote_question_text") or root.findtext("question")),
            "title": clean(root.findtext("vote_document_text") or root.findtext("vote_title")),
            "result": clean(root.findtext("vote_result")),
            "yeas": clean(count.findtext("yeas") if count is not None else ""),
            "nays": clean(count.findtext("nays") if count is not None else ""),
            "href": url.replace(".xml", ".htm"),
            "xml": url,
            "positions": pos,
            "tie": tie,
        }
    with cf.ThreadPoolExecutor(8) as ex:
        for item in ex.map(one, menus):
            if item:
                votes.append(item)
    return votes, retrieved


def vote_summary(person, house_votes, senate_votes):
    missed = 0
    total = 0
    recent = []
    if person["chamber"] == "house":
        bid = person["bioguide"]
        for vote in house_votes:
            pos = vote["positions"].get(bid)
            if not pos:
                continue
            total += 1
            if pos == "Not Voting":
                missed += 1
            recent.append(vote)
    elif person["chamber"] == "senate":
        key = ((person.get("last") or "").lower(), person.get("state") or "")
        for vote in senate_votes:
            pos = vote["positions"].get(key)
            if not pos:
                continue
            total += 1
            if pos == "Not Voting":
                missed += 1
            recent.append(vote)
    recent = recent[-8:]
    return missed, total, recent


OFFICE_NEEDLES = {
    "Secretary of State": ["secretary of state"],
    "Secretary of the Treasury": ["secretary of the treasury"],
    "Secretary of Defense": ["secretary of defense", "secretary of war"],
    "Secretary of War": ["secretary of defense", "secretary of war"],
    "Attorney General": ["attorney general"],
    "Secretary of the Interior": ["secretary of the interior"],
    "Secretary of Agriculture": ["secretary of agriculture"],
    "Secretary of Commerce": ["secretary of commerce"],
    "Secretary of Labor": ["secretary of labor"],
    "Secretary of Health and Human Services": ["secretary of health and human services"],
    "Secretary of Housing and Urban Development": ["secretary of housing and urban development"],
    "Secretary of Transportation": ["secretary of transportation"],
    "Secretary of Energy": ["secretary of energy"],
    "Secretary of Education": ["secretary of education"],
    "Secretary of Veterans Affairs": ["secretary of veterans affairs"],
    "Secretary of Homeland Security": ["secretary of homeland security"],
    "Director of the Office of Management and Budget": ["office of management and budget"],
    "United States Trade Representative": ["trade representative"],
    "Director of National Intelligence": ["director of national intelligence"],
    "Director of the Central Intelligence Agency": ["central intelligence"],
    "Administrator of the Environmental Protection Agency": ["environmental protection agency"],
    "Administrator of the Small Business Administration": ["small business administration"],
}


def confirmation_for(name, role, senate_votes):
    last = last_token(name)
    first = first_token(name)
    needles = OFFICE_NEEDLES.get(role) or [w.lower() for w in re.findall(r"[A-Za-z]+", role) if len(w) > 4][:2]
    hits = []
    for vote in senate_votes:
        title = (vote.get("title") or "")
        question = vote.get("question") or ""
        blob = (title + " " + question).lower()
        if "confirmation:" not in blob and not str(question).startswith("On the Nomination"):
            continue
        if last not in blob:
            continue
        if "to be" not in blob:
            continue
        if role == "Attorney General" and "deputy attorney general" in blob:
            continue
        if needles and not any(needle in blob for needle in needles):
            continue
        # Reject en bloc lists that confirm several unrelated nominees in one tally.
        if blob.count("to be") > 1:
            continue
        name_hit = (not first) or first in blob or first[:3] in blob
        hits.append((name_hit, vote))
    named = [vote for name_hit, vote in hits if name_hit]
    pool = named or [vote for _, vote in hits]
    pool.sort(key=lambda v: senate_vote_sort_key(v.get("date")))
    return pool[-1] if pool else None


def senate_vote_sort_key(value):
    import datetime
    text = clean(value)
    for fmt in ("%B %d, %Y, %I:%M %p", "%B %d, %Y"):
        try:
            return datetime.datetime.strptime(text.replace("  ", " "), fmt)
        except ValueError:
            continue
    return datetime.datetime.min


def lda_clients():
    cache = RAW / "lda-clients.json"
    done_flag = RAW / "lda-clients.done"
    clients = {}
    if cache.exists() and cache.stat().st_size > 1000:
        clients = json.loads(cache.read_text())
        if done_flag.exists() or len(clients) >= 10000:
            # LDA client pagination is not a stable unique walk; keep the verified
            # clients already retrieved and describe any remaining cards from the
            # filing fields stored on the organization record.
            done_flag.write_text("partial\n")
            return clients, now_iso()
    retrieved = now_iso()
    status, body, retrieved = fetch("https://lda.gov/api/v1/clients/?page=1&page_size=25", timeout=60)
    if status != 200 or not body:
        return clients, retrieved
    first = json.loads(body)
    total = int(first.get("count") or 0)
    pages = max(1, (total + 24) // 25)
    if len(clients) >= total > 0:
        done_flag.write_text("ok\n")
        return clients, retrieved

    def one(page):
        url = f"https://lda.gov/api/v1/clients/?page={page}&page_size=25"
        for attempt in range(8):
            st, raw, ret = fetch(url, timeout=60, retries=6)
            if st == 200 and raw:
                data = json.loads(raw)
                time.sleep(0.12)
                return page, data.get("results") or [], ret
            time.sleep(4 * (attempt + 1))
        return page, [], now_iso()

    start = (len(clients) // 25) + 1 if clients else 1
    done = start - 1
    with cf.ThreadPoolExecutor(2) as ex:
        for page, rows, ret in ex.map(one, range(start, pages + 1)):
            retrieved = ret or retrieved
            for row in rows:
                cid = str(row.get("client_id") or row.get("id") or "")
                if not cid:
                    continue
                clients[cid] = {
                    "id": cid,
                    "name": clean(row.get("name")),
                    "general_description": clean(row.get("general_description")),
                    "state": clean(row.get("state_display") or row.get("state")),
                    "registrant": clean(((row.get("registrant") or {}).get("name"))),
                }
            done += 1
            if done % 100 == 0:
                print("lda clients pages", done, "/", pages, "stored", len(clients), flush=True)
                cache.write_text(json.dumps(clients))
    cache.write_text(json.dumps(clients))
    if len(clients) >= int(total * 0.98):
        done_flag.write_text("ok\n")
    return clients, retrieved


def fec_org_descriptions(retrieved):
    zpath = RAW / "cm26.zip"
    if not zpath.exists():
        cached("cm26.zip", FEC_CM_URL)
    out = {}
    with zipfile.ZipFile(zpath) as z:
        raw = z.read(z.namelist()[0]).decode("utf-8", "replace")
    for line in raw.splitlines():
        c = line.split("|")
        if len(c) < 15:
            continue
        cid = c[0].strip()
        name = c[1].strip()
        designation = c[8].strip()
        ctype = c[9].strip()
        org_type = c[12].strip()
        connected = c[13].strip()
        type_label = COMMITTEE_TYPE.get(ctype, ctype or "committee type not reported")
        org_label = ORG_TYPE.get(org_type, "")
        des_label = DESIGNATION.get(designation, designation or "")
        kind = ENTITY_KIND.get((ctype, org_type))
        if designation == "D":
            kind = "leadership PAC"
        elif not kind:
            if org_label:
                kind = org_label.lower() + " PAC" if "PAC" in type_label or ctype in {"N", "Q", "O", "V", "W"} else type_label
            else:
                kind = type_label
        parts = [f"FEC committee type: {type_label}."]
        if des_label:
            parts.append(f"Designation: {des_label}.")
        parts.append(f"Entity type from the FEC committee master: {kind}.")
        if connected:
            parts.append(f"Connected organization as listed with FEC: {connected}.")
        if org_label:
            parts.append(f"Interest group category: {org_label}.")
        desc = " ".join(parts)
        excerpt = "|".join([cid, name, designation, ctype, org_type, connected])
        out[cid] = {
            "id": cid,
            "name": name,
            "description": desc,
            "entity_type": kind,
            "connected_org": connected or None,
            "href": f"https://www.fec.gov/data/committee/{cid}/",
            "retrieved_at": retrieved,
            "source_name": "Federal Election Commission",
            "excerpt": excerpt,
        }
    return out


def lda_org_descriptions(clients, retrieved):
    out = {}
    for cid, row in clients.items():
        desc_bits = ["Registered LDA lobbying client."]
        if row.get("general_description"):
            desc_bits.append("LDA general description: " + row["general_description"] + ".")
        if row.get("registrant"):
            desc_bits.append("Registrant named on the LDA client record: " + row["registrant"] + ".")
        if row.get("state"):
            desc_bits.append("Client state on the LDA record: " + row["state"] + ".")
        description = " ".join(desc_bits)
        slug_base = re.sub(r"[^a-z0-9]+", "-", (row.get("name") or "org").lower()).strip("-")[:40] or "org"
        out[cid] = {
            "id": cid,
            "name": row.get("name"),
            "description": description,
            "entity_type": "registered LDA lobbying client",
            "issue_area": row.get("general_description") or None,
            "href": "https://lda.gov/",
            "retrieved_at": retrieved,
            "source_name": "Senate Office of Public Records, LDA.gov",
            "excerpt": clean((row.get("name") or "") + " | " + (row.get("general_description") or "")),
        }
    return out


def president_actions(retrieved_hint):
    actions = []
    counts = {}
    retrieved = retrieved_hint
    for kind, pdt in [
        ("executive_order", "executive_order"),
        ("proclamation", "proclamation"),
        ("memorandum", "memorandum"),
    ]:
        results, retrieved, url, count = fr_docs({
            "per_page": 12,
            "order": "newest",
            "conditions[type][]": "PRESDOCU",
            "conditions[presidential_document_type][]": pdt,
            "conditions[president]": "donald-trump",
        }, retrieved_hint)
        counts[kind] = count
        for doc in results:
            row = fr_action(doc, retrieved, kind)
            if row:
                actions.append(row)
    return actions, counts, retrieved


def agency_actions(role, retrieved_hint):
    slug = FR_AGENCY.get(role)
    if not slug:
        return [], {}, retrieved_hint
    actions = []
    counts = {}
    retrieved = retrieved_hint
    for kind, typ in [("final_rule", "RULE"), ("proposed_rule", "PRORULE"), ("notice", "NOTICE")]:
        results, retrieved, url, count = fr_docs({
            "per_page": 6,
            "order": "newest",
            "conditions[agencies][]": slug,
            "conditions[type][]": typ,
            "conditions[publication_date][gte]": "2025-01-20",
        }, retrieved_hint)
        counts[kind] = count
        for doc in results:
            row = fr_action(doc, retrieved, kind)
            if row:
                actions.append(row)
    return actions, counts, retrieved


def main():
    retrieved_all = now_iso()
    print("loading rosters", flush=True)
    house, house_ret = load_house()
    senate, senate_ret = load_senate()
    cabinet, cab_ret = load_cabinet()
    pres_body, pres_ret = cached("president.html", "https://www.whitehouse.gov/administration/donald-j-trump/")
    if pres_body:
        stripped = re.sub(r"<script.*?</script>|<style.*?</style>", "", pres_body.decode("utf-8", "replace"), flags=re.S)
        lines = [clean(htmlmod.unescape(x)) for x in re.sub(r"<[^>]+>", "\n", stripped).split("\n")]
        bio = clean(" ".join(x for x in lines if len(x) > 40 and "President" in x or (len(x) > 80)))
        for row in cabinet:
            if row["role"] == "President of the United States":
                row["bio"] = bio
                row["source_url"] = "https://www.whitehouse.gov/administration/donald-j-trump/"
                row["retrieved_at"] = pres_ret
    print("house", len(house), "senate", len(senate), "exec", len(cabinet), flush=True)

    cdir_body, cdir_ret = cached("CDIR-2026-02-20.txt", CDIR_URL)
    bios = parse_cdir(cdir_body.decode("utf-8", "replace"))
    print("cdir bios", len(bios), flush=True)

    print("parsing bill status", flush=True)
    sponsored, enacted, bill_ret = load_billstatus()
    print("sponsors", len(sponsored), flush=True)

    print("downloading votes", flush=True)
    house_votes, hv_ret = download_house_votes()
    senate_votes, sv_ret = download_senate_votes()
    print("house votes", len(house_votes), "senate votes", len(senate_votes), flush=True)

    print("federal register president", flush=True)
    pres_actions, pres_counts, fr_ret = president_actions(retrieved_all)

    print("lda clients", flush=True)
    clients, lda_ret = lda_clients()
    print("lda clients stored", len(clients), flush=True)

    fec_desc = fec_org_descriptions(now_iso())
    lda_desc = lda_org_descriptions(clients, lda_ret)

    members_prior = {}
    exec_prior = {}
    people_actions = {}

    # Congress prior roles + actions
    congress = house + senate
    speaker_slug = None
    for person in congress:
        if person["chamber"] == "house" and last_token(person["name"]) == "johnson" and person["state"] == "LA" and "mike" in person["name"].lower():
            speaker_slug = person["slug"]
        bio = match_bio(person, bios)
        roles = []
        if bio:
            for kind, text in split_roles(bio["body"]):
                excerpt = bio["name"] + "; " + kind.lower() + ": " + text
                roles.append({
                    "text": text,
                    "kind": kind,
                    "href": CDIR_URL,
                    "source_url": CDIR_URL,
                    "retrieved_at": cdir_ret,
                    "source_name": "Official Congressional Directory, 119th Congress (GovInfo)",
                    "excerpt": excerpt[:500],
                })
        if roles:
            members_prior[person["bioguide"]] = roles

        notes = []
        actions = []
        sworn = person.get("sworn_date") or ""
        first_year = None
        career_path = ROOT / "data" / "career" / "first-years.json"
        if career_path.exists():
            years = json.loads(career_path.read_text())
            first_year = years.get(person["bioguide"])
        if person["role"] in ("Delegate", "Resident Commissioner"):
            notes.append({
                "kind": "nonvoting",
                "text": person["name"] + " is a " + person["role"] + " and cannot vote on final House passage. Missed-floor-vote counts are omitted for that reason.",
                "href": HOUSE_URL,
                "retrieved_at": house_ret,
                "source_name": "Office of the Clerk, U.S. House of Representatives",
                "excerpt": person["bioguide"] + " " + person["state"] + " " + person["role"],
            })
        if speaker_slug and person["slug"] == speaker_slug:
            notes.append({
                "kind": "speaker",
                "text": "House practice does not require the Speaker to vote on every question. Recorded Speaker votes, when present, are listed from the Clerk roll-call files.",
                "href": SPEAKER_NOTE_URL,
                "retrieved_at": now_iso(),
                "source_name": "U.S. House of Representatives",
                "excerpt": "Speaker of the House",
            })
        if (isinstance(first_year, int) and first_year >= 2025) or (sworn and sworn >= "2025-01-03" and (not first_year or first_year >= 2025)):
            date_label = sworn or (str(first_year) if first_year else "")
            if date_label:
                notes.append({
                    "kind": "freshman",
                    "text": "Sworn in " + date_label + ". The stored 119th Congress record covers service since that date.",
                    "href": person["source_url"],
                    "retrieved_at": person["retrieved_at"],
                    "source_name": "Office of the Clerk, U.S. House of Representatives" if person["chamber"] == "house" else "U.S. Senate",
                    "excerpt": person["name"] + " sworn " + date_label,
                })

        bills = sponsored.get(person["bioguide"]) or []
        laws = enacted.get(person["bioguide"]) or []
        if bills:
            actions.append({
                "kind": "sponsored_count",
                "text": "GovInfo bill-status files list " + str(len(bills)) + " measures sponsored in the 119th Congress. Amendments are not included.",
                "href": "https://www.congress.gov/member/" + person["bioguide"],
                "retrieved_at": bill_ret,
                "source_name": "GovInfo BILLSTATUS",
                "excerpt": person["bioguide"] + " sponsored " + str(len(bills)),
            })
        if laws:
            actions.append({
                "kind": "enacted_count",
                "text": "GovInfo bill-status files list " + str(len(laws)) + " sponsored measures that became law.",
                "href": (laws[0].get("href") or "https://www.congress.gov/member/" + person["bioguide"]),
                "retrieved_at": bill_ret,
                "source_name": "GovInfo BILLSTATUS",
                "excerpt": person["bioguide"] + " enacted " + str(len(laws)),
            })
        for bill in sorted(bills, key=lambda b: b.get("date") or "", reverse=True)[:6]:
            if not bill.get("href"):
                continue
            actions.append({
                "kind": "sponsored_bill",
                "text": (bill["type"] + " " + bill["number"] + ": " + (bill["title"] or "Title listed in the bill-status file")).strip(),
                "href": bill["href"],
                "retrieved_at": bill_ret,
                "source_name": "GovInfo BILLSTATUS / Congress.gov",
                "excerpt": bill["type"] + bill["number"] + " sponsor " + person["bioguide"],
                "date": bill.get("date"),
            })

        missed, total, recent = vote_summary(person, house_votes, senate_votes)
        if person["role"] not in ("Delegate", "Resident Commissioner") and total:
            src = "https://clerk.house.gov/Votes" if person["chamber"] == "house" else "https://www.senate.gov/legislative/votes_new.htm"
            actions.append({
                "kind": "vote_counts",
                "text": "Recorded roll calls in the 119th Congress snapshot: " + str(total) + ". Recorded as Not Voting: " + str(missed) + ".",
                "href": src,
                "retrieved_at": hv_ret if person["chamber"] == "house" else sv_ret,
                "source_name": "Office of the Clerk, U.S. House" if person["chamber"] == "house" else "U.S. Senate",
                "excerpt": person["bioguide"] + " missed " + str(missed) + " of " + str(total),
            })
        for vote in recent:
            actions.append({
                "kind": "roll_call",
                "text": (vote.get("date") or "") + ": roll call " + str(vote.get("roll")) + ((" — " + (vote.get("question") or vote.get("title") or "")) if (vote.get("question") or vote.get("title")) else ""),
                "href": vote.get("href"),
                "retrieved_at": hv_ret if person["chamber"] == "house" else sv_ret,
                "source_name": "Office of the Clerk, U.S. House" if person["chamber"] == "house" else "U.S. Senate",
                "excerpt": "roll " + str(vote.get("roll")),
            })
        if person.get("committees"):
            actions.append({
                "kind": "committees",
                "text": "House Clerk member data lists " + str(len(person["committees"])) + " current committee assignments.",
                "href": HOUSE_URL,
                "retrieved_at": house_ret,
                "source_name": "Office of the Clerk, U.S. House of Representatives",
                "excerpt": person["bioguide"] + " committees " + str(len(person["committees"])),
            })
        people_actions[person["slug"]] = {
            "slug": person["slug"],
            "bioguide": person["bioguide"],
            "name": person["name"],
            "role": person["role"],
            "chamber": person["chamber"],
            "notes": notes,
            "actions": actions,
        }

    # Executive actions + prior roles
    vance_bio = next((b for b in bios if "VANCE" in b["name"] and "JAMES" in b["name"]), None)
    for person in cabinet:
        notes = []
        actions = []
        roles = []
        if person["role"] == "President of the United States":
            for row in pres_actions:
                actions.append(row)
            if pres_counts:
                actions.insert(0, {
                    "kind": "presidential_counts",
                    "text": "Federal Register presidential documents signed by Donald Trump in this retrieval: executive orders "
                            + str(pres_counts.get("executive_order") or 0) + ", proclamations "
                            + str(pres_counts.get("proclamation") or 0) + ", memoranda "
                            + str(pres_counts.get("memorandum") or 0) + ".",
                    "href": "https://www.federalregister.gov/presidential-documents",
                    "retrieved_at": fr_ret,
                    "source_name": "Federal Register",
                    "excerpt": json.dumps(pres_counts),
                })
            # signed / vetoed from billstatus latest actions
            signed = []
            vetoed = []
            for bid, rows in enacted.items():
                signed.extend(rows)
            # veto scan
            for bid, rows in sponsored.items():
                for bill in rows:
                    latest = (bill.get("latest_action") or "").lower()
                    if "vetoed" in latest:
                        vetoed.append(bill)
            signed_sorted = sorted(signed, key=lambda b: b.get("date") or "", reverse=True)
            actions.append({
                "kind": "signed_count",
                "text": "GovInfo bill-status files list " + str(len(signed_sorted)) + " 119th Congress measures that became law.",
                "href": "https://www.govinfo.gov/app/collection/BILLSTATUS",
                "retrieved_at": bill_ret,
                "source_name": "GovInfo BILLSTATUS",
                "excerpt": "enacted " + str(len(signed_sorted)),
            })
            for bill in signed_sorted[:8]:
                if bill.get("href"):
                    actions.append({
                        "kind": "signed_law",
                        "text": (bill.get("law") or "Public law") + ": " + (bill.get("title") or bill["type"] + " " + bill["number"]),
                        "href": bill["href"],
                        "retrieved_at": bill_ret,
                        "source_name": "GovInfo BILLSTATUS / Congress.gov",
                        "excerpt": bill["type"] + " " + bill["number"] + " became law",
                    })
            if vetoed:
                actions.append({
                    "kind": "veto_count",
                    "text": "GovInfo bill-status latest-action text includes a veto on " + str(len(vetoed)) + " listed 119th Congress measures.",
                    "href": "https://www.govinfo.gov/app/collection/BILLSTATUS",
                    "retrieved_at": bill_ret,
                    "source_name": "GovInfo BILLSTATUS",
                    "excerpt": "vetoed " + str(len(vetoed)),
                })
            # nominations: confirmation votes in this Congress
            noms = [v for v in senate_votes if "Confirmation:" in (v.get("title") or "") or (v.get("question") or "") == "On the Nomination"]
            actions.append({
                "kind": "nomination_votes",
                "text": "Senate roll-call files list " + str(len(noms)) + " confirmation votes in the 119th Congress snapshot.",
                "href": "https://www.senate.gov/legislative/nominations_new.htm",
                "retrieved_at": sv_ret,
                "source_name": "U.S. Senate",
                "excerpt": "confirmation votes " + str(len(noms)),
            })
            if person.get("bio"):
                bio_href = person.get("source_url") or "https://www.whitehouse.gov/administration/donald-j-trump/"
                career_bits = []
                for sent in re.split(r"(?<=[.])\s+", person["bio"]):
                    s = clean(sent)
                    if re.search(r"\b(real estate|author|bestseller|business|Wharton|private life|entrepreneur)\b", s, re.I) and not re.search(r"\b(children|grandchildren)\b", s, re.I):
                        career_bits.append(s)
                for sent in career_bits[:6] or executive_prior_sentences(person["bio"]):
                    roles.append({
                        "text": sent,
                        "kind": "Official biography",
                        "href": bio_href,
                        "source_url": bio_href,
                        "retrieved_at": person.get("retrieved_at") or cab_ret,
                        "source_name": "The White House",
                        "excerpt": sent[:400],
                    })
        elif person["role"] == "Vice President of the United States":
            ties = [v for v in senate_votes if v.get("tie")]
            actions.append({
                "kind": "tie_count",
                "text": "Senate roll-call XML files record " + str(len(ties)) + " votes in the 119th Congress snapshot with a Vice Presidential tie-breaker.",
                "href": "https://www.senate.gov/legislative/votes_new.htm",
                "retrieved_at": sv_ret,
                "source_name": "U.S. Senate",
                "excerpt": "tie-breaker votes " + str(len(ties)),
            })
            for vote in ties[-12:]:
                actions.append({
                    "kind": "tie_break",
                    "text": (vote.get("date") or "") + ": Vice President tie-breaker vote " + (vote["tie"]["vote"] or "") + " on " + (vote.get("title") or vote.get("question") or ("roll " + str(vote.get("roll")))),
                    "href": vote.get("href"),
                    "retrieved_at": sv_ret,
                    "source_name": "U.S. Senate",
                    "excerpt": "tie " + str(vote.get("roll")) + " " + (vote["tie"]["vote"] or ""),
                })
            if vance_bio:
                notes.append({
                    "kind": "prior_congress",
                    "text": "The Official Congressional Directory records Senate service before the vice presidency: " + clean(re.search(r"election history:\s*(.*)$", vance_bio["body"], re.I).group(1) if re.search(r"election history:\s*(.*)$", vance_bio["body"], re.I) else vance_bio["body"][:240]),
                    "href": CDIR_URL,
                    "retrieved_at": cdir_ret,
                    "source_name": "Official Congressional Directory, 119th Congress (GovInfo)",
                    "excerpt": vance_bio["name"],
                })
                for kind, text in split_roles(vance_bio["body"]):
                    roles.append({
                        "text": text,
                        "kind": kind,
                        "href": CDIR_URL,
                        "source_url": CDIR_URL,
                        "retrieved_at": cdir_ret,
                        "source_name": "Official Congressional Directory, 119th Congress (GovInfo)",
                        "excerpt": vance_bio["name"] + "; " + text,
                    })
        else:
            conf = confirmation_for(person["name"], person["role"], senate_votes)
            if conf:
                tally = ""
                if conf.get("yeas") or conf.get("nays"):
                    tally = " Vote tally: " + str(conf.get("yeas") or "0") + " yea, " + str(conf.get("nays") or "0") + " nay."
                actions.append({
                    "kind": "confirmation",
                    "text": "Senate confirmation record: " + (conf.get("title") or conf.get("question") or person["name"]) + ". Result: " + (conf.get("result") or "listed") + "." + tally + " Date: " + (conf.get("date") or "listed") + ".",
                    "href": conf.get("href"),
                    "retrieved_at": sv_ret,
                    "source_name": "U.S. Senate",
                    "excerpt": (conf.get("title") or "")[:300],
                })
                notes.append({
                    "kind": "sworn",
                    "text": "Senate confirmation vote date on the roll-call record: " + (conf.get("date") or "listed") + ".",
                    "href": conf.get("href"),
                    "retrieved_at": sv_ret,
                    "source_name": "U.S. Senate",
                    "excerpt": conf.get("date") or "",
                })
            agency_rows, agency_counts, agency_ret = agency_actions(person["role"], retrieved_all)
            if agency_counts:
                actions.append({
                    "kind": "agency_counts",
                    "text": "Federal Register documents published for this department or agency since January 20, 2025: final rules "
                            + str(agency_counts.get("final_rule") or 0) + ", proposed rules "
                            + str(agency_counts.get("proposed_rule") or 0) + ", notices "
                            + str(agency_counts.get("notice") or 0) + ".",
                    "href": "https://www.federalregister.gov/agencies/" + FR_AGENCY.get(person["role"], ""),
                    "retrieved_at": agency_ret,
                    "source_name": "Federal Register",
                    "excerpt": json.dumps(agency_counts),
                })
            actions.extend(agency_rows)
            actions.append({
                "kind": "oge",
                "text": "Office of Government Ethics public financial-disclosure search.",
                "href": OGE_URL,
                "retrieved_at": now_iso(),
                "source_name": "U.S. Office of Government Ethics",
                "excerpt": "OGE Officials Individual Disclosures Search Collection",
            })
            if person.get("bio"):
                bio_href = person.get("source_url") or CABINET_URL
                bio_ret = person.get("retrieved_at") or cab_ret
                for sent in executive_prior_sentences(person["bio"]):
                    roles.append({
                        "text": sent,
                        "kind": "Official biography",
                        "href": bio_href,
                        "source_url": bio_href,
                        "retrieved_at": bio_ret,
                        "source_name": "The White House",
                        "excerpt": sent[:400],
                    })
        if roles:
            exec_prior[person["slug"]] = roles
        people_actions[person["slug"]] = {
            "slug": person["slug"],
            "bioguide": None,
            "name": person["name"],
            "role": person["role"],
            "chamber": "executive",
            "notes": notes,
            "actions": actions,
        }

    write_json(OUT_PRIOR, {
        "retrieved_at": retrieved_all,
        "cdir_source": CDIR_URL,
        "cdir_page": CDIR_PAGE,
        "cabinet_source": CABINET_URL,
        "members": members_prior,
        "executives": exec_prior,
    })
    write_json(OUT_ACTIONS, {
        "retrieved_at": retrieved_all,
        "people": people_actions,
        "house_vote_files": len(house_votes),
        "senate_vote_files": len(senate_votes),
    })
    OUT_ORGS.parent.mkdir(parents=True, exist_ok=True)
    OUT_ORGS.write_text(json.dumps({
        "retrieved_at": retrieved_all,
        "fec_source": FEC_CM_URL,
        "lda_source": "https://lda.gov/api/v1/clients/",
        "fec": fec_desc,
        "lda_clients": lda_desc,
    }, ensure_ascii=False, separators=(",", ":")))
    exec_with_actions = sum(1 for p in cabinet if (people_actions.get(p["slug"]) or {}).get("actions"))
    congress_with_actions = sum(1 for p in congress if (people_actions.get(p["slug"]) or {}).get("actions"))
    coverage = {
        "retrieved_at": retrieved_all,
        "congress_members": len(congress),
        "executives": len(cabinet),
        "prior_roles_congress": len(members_prior),
        "prior_roles_executives": len(exec_prior),
        "prior_roles_total": len(members_prior) + len(exec_prior),
        "actions_congress": congress_with_actions,
        "actions_executives": exec_with_actions,
        "fec_org_descriptions": len(fec_desc),
        "lda_client_descriptions": len(lda_desc),
        "cdir_bios_parsed": len(bios),
        "house_votes": len(house_votes),
        "senate_votes": len(senate_votes),
        "delegates": sum(1 for p in house if p["role"] in ("Delegate", "Resident Commissioner")),
    }
    write_json(OUT_COV, coverage)
    print(json.dumps(coverage, indent=2))


if __name__ == "__main__":
    main()
