"""Neutral roll-call pattern counts from official House Clerk and Senate votes.

Figures:
  - party-split votes with the member's party majority vs the other party majority
  - bipartisan cosponsorship share (cosponsored bills whose sponsor is another party)
  - Yea/Nay counts grouped by Congress.gov policy area
  - Senate nomination votes, listed separately

No scores, ranks, grades, or archetype labels are computed.
POLITIDEX_ARCHETYPES is reserved for later attorney-reviewed work and stays off.

  python3 ingest/vote_patterns.py
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, now_iso, write_json

SITE = BUILD / "site"

# POLITIDEX_ARCHETYPES is reserved for future attorney-reviewed Phase 3 work.
# Default is off. This module does not emit ideological archetype labels.
ARCHETYPE_FLAG = "POLITIDEX_ARCHETYPES"

POLICY_GROUPS = (
    ("Defense & Foreign Policy", {
        "Armed Forces and National Security", "International Affairs",
    }),
    ("Trade", {"Foreign Trade and International Finance"}),
    ("Fiscal & Spending", {
        "Economics and Public Finance", "Taxation", "Finance and Financial Sector",
    }),
    ("Healthcare", {"Health"}),
    ("Energy & Environment", {
        "Energy", "Environmental Protection", "Public Lands and Natural Resources",
        "Water Resources Development",
    }),
)

NOMINATION = re.compile(r"nomination|\bPN\s*\d+", re.I)
BILL = re.compile(r"\b(H\.?\s*R\.?|S\.?|H\.?\s*J\.?\s*RES\.?|S\.?\s*J\.?\s*RES\.?|H\.?\s*CON\.?\s*RES\.?|S\.?\s*CON\.?\s*RES\.?|H\.?\s*RES\.?|S\.?\s*RES\.?)\s*(\d+)", re.I)


def claim_id(*parts):
    return "c_" + hashlib.sha1("|".join(map(str, parts)).encode()).hexdigest()[:14]


def party_code(value):
    text = str(value or "").strip().upper()
    if text in ("D", "DEM", "DEMOCRAT", "DEMOCRATIC"):
        return "D"
    if text in ("R", "REP", "REPUBLICAN"):
        return "R"
    return text or None


def majority_position(vote, party):
    tally = collections.Counter()
    for bid, pos in (vote.get("positions") or {}).items():
        if party_code((vote.get("party") or {}).get(bid)) != party:
            continue
        if pos in ("Y", "N"):
            tally[pos] += 1
    if tally["Y"] == tally["N"]:
        return None
    if not tally:
        return None
    return "Y" if tally["Y"] > tally["N"] else "N"


def is_nomination(vote):
    blob = " ".join(str(vote.get(key) or "") for key in ("question", "legis", "desc", "type"))
    return bool(NOMINATION.search(blob))


def parse_bill(legis):
    match = BILL.search(str(legis or ""))
    if not match:
        return None
    kind = re.sub(r"[^A-Z]", "", match.group(1).upper())
    kind = {
        "HR": "HR", "S": "S", "HJRES": "HJRES", "SJRES": "SJRES",
        "HCONRES": "HCONRES", "SCONRES": "SCONRES", "HRES": "HRES", "SRES": "SRES",
    }.get(kind)
    if not kind:
        return None
    return kind, int(match.group(2))


def policy_group(area):
    name = str(area or "").strip()
    if not name:
        return "Other"
    for label, members in POLICY_GROUPS:
        if name in members:
            return label
    return "Other"


def load_policy_areas():
    areas = {}
    roots = [RAW / "congress" / "sponsored", RAW / "congress" / "cosponsored"]
    for folder in roots:
        if not folder.exists():
            continue
        for path in folder.glob("*.json"):
            try:
                doc = json.loads(path.read_text())
            except Exception:
                continue
            for key in ("sponsoredLegislation", "cosponsoredLegislation"):
                for item in doc.get(key) or []:
                    kind = str(item.get("type") or "").upper()
                    number = item.get("number")
                    area = ((item.get("policyArea") or {}) if isinstance(item.get("policyArea"), dict) else {}).get("name") or item.get("policy_area")
                    if kind and number and area:
                        areas[(kind, int(number))] = area
    extra = RAW / "congress" / "bills"
    if extra.exists():
        for path in extra.glob("*.json"):
            try:
                doc = json.loads(path.read_text())
            except Exception:
                continue
            bill = doc.get("bill") or doc
            kind = str(bill.get("type") or "").upper()
            number = bill.get("number")
            area = ((bill.get("policyArea") or {}) if isinstance(bill.get("policyArea"), dict) else {}).get("name")
            if kind and number and area:
                areas[(kind, int(number))] = area
    return areas


def party_split_counts(bid, votes):
    own = other = eligible = 0
    sources = []
    for vote in votes:
        pos = (vote.get("positions") or {}).get(bid)
        party = party_code((vote.get("party") or {}).get(bid))
        if pos not in ("Y", "N") or party not in ("D", "R"):
            continue
        dem = majority_position(vote, "D")
        rep = majority_position(vote, "R")
        if not dem or not rep or dem == rep:
            continue
        eligible += 1
        own_maj = dem if party == "D" else rep
        other_maj = rep if party == "D" else dem
        if pos == own_maj:
            own += 1
        elif pos == other_maj:
            other += 1
        sources.append(vote.get("source_url"))
    return {"own_party": own, "other_party": other, "eligible": eligible, "sources": [url for url in sources if url][:8]}


def issue_breakdown(bid, votes, areas):
    groups = collections.OrderedDict((label, {"yea": 0, "nay": 0, "votes": []}) for label, _ in POLICY_GROUPS)
    groups["Other"] = {"yea": 0, "nay": 0, "votes": []}
    nominations = {"yea": 0, "nay": 0, "present": 0, "not_voting": 0, "votes": []}
    for vote in votes:
        pos = (vote.get("positions") or {}).get(bid)
        if pos not in ("Y", "N", "P", "NV"):
            continue
        record = {
            "id": vote.get("id"),
            "chamber": vote.get("chamber"),
            "roll": vote.get("roll"),
            "date": vote.get("iso") or vote.get("date"),
            "question": vote.get("question"),
            "legis": vote.get("legis"),
            "position": pos,
            "source_url": vote.get("source_url"),
        }
        if vote.get("chamber") == "senate" and is_nomination(vote):
            if pos == "Y":
                nominations["yea"] += 1
            elif pos == "N":
                nominations["nay"] += 1
            elif pos == "P":
                nominations["present"] += 1
            else:
                nominations["not_voting"] += 1
            if len(nominations["votes"]) < 12:
                nominations["votes"].append(record)
            continue
        parsed = parse_bill(vote.get("legis"))
        area = areas.get(parsed) if parsed else None
        label = policy_group(area)
        if pos == "Y":
            groups[label]["yea"] += 1
        elif pos == "N":
            groups[label]["nay"] += 1
        if pos in ("Y", "N") and len(groups[label]["votes"]) < 8:
            groups[label]["votes"].append({**record, "policy_area": area})
    return {"groups": groups, "nominations": nominations}


def bipartisan_share(profile, people_by_bio):
    rows = (profile or {}).get("cosponsors") or []
    total = 0
    other = 0
    own_party = party_code(((profile or {}).get("person") or {}).get("party"))
    for row in rows:
        partner = people_by_bio.get(row.get("partner"))
        if not partner:
            continue
        count = int(row.get("count") or 0)
        total += count
        if own_party in ("D", "R") and party_code(partner.get("party")) in ("D", "R") and party_code(partner.get("party")) != own_party:
            other += count
    share = round(other / total, 4) if total else None
    return {"other_party": other, "of": total, "share": share}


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


def load_votes():
    votes = []
    retrieved = now_iso()
    for chamber in ("house", "senate"):
        path = BUILD / f"votes-{chamber}.json"
        if not path.exists():
            continue
        doc = json.loads(path.read_text())
        retrieved = doc.get("retrieved_at") or retrieved
        votes.extend(doc.get("votes") or [])
    return votes, retrieved


def attach_patterns(profile, person, votes, areas, people_by_bio, retrieved_at):
    bid = person.get("bioguide")
    if not bid:
        return None, {}
    chamber = person.get("chamber")
    src_name = "Office of the Clerk, U.S. House" if chamber == "house" else "U.S. Senate"
    src_url = "https://clerk.house.gov/Votes" if chamber == "house" else "https://www.senate.gov/legislative/votes_new.htm"
    split = party_split_counts(bid, votes)
    issues = issue_breakdown(bid, votes, areas)
    bipartisan = bipartisan_share({**profile, "person": person}, people_by_bio)
    claims = {}
    block = {
        "note": "Counts from official roll-call records and Congress.gov policy areas. These figures are not a score, rank, grade, or verdict.",
        "archetypes_flag": ARCHETYPE_FLAG,
        "archetypes_enabled": False,
    }
    if split["eligible"]:
        cid, claim = make_claim(
            f'{person["name"]} voted with their party majority on {split["own_party"]} of {split["eligible"]} party-split Yea/Nay votes, and with the other party majority on {split["other_party"]} of those votes.',
            [split["own_party"], split["other_party"], split["eligible"]],
            f'own party majority = {split["own_party"]}; other party majority = {split["other_party"]}; party-split votes = {split["eligible"]}',
            src_name, src_url,
            {"kind": "derived-votes", "metric": "party_split", "bioguide": bid, "expected": [split["own_party"], split["other_party"], split["eligible"]]},
            retrieved_at,
        )
        claims[cid] = claim
        block["party_split"] = {**{k: split[k] for k in ("own_party", "other_party", "eligible")}, "claim": cid, "source_urls": split["sources"]}
    if bipartisan["of"]:
        cid, claim = make_claim(
            f'{person["name"]} cosponsored {bipartisan["other_party"]} of {bipartisan["of"]} listed bills whose sponsor was from another major party.',
            [bipartisan["other_party"], bipartisan["of"]],
            f'other-party sponsored cosponsorships = {bipartisan["other_party"]}; listed cosponsorships with a known sponsor party = {bipartisan["of"]}',
            "Congress.gov (Library of Congress)",
            person.get("congress_url") or "https://www.congress.gov/",
            {"kind": "cosponsor-bipartisan", "bioguide": bid, "expected": [bipartisan["other_party"], bipartisan["of"]]},
            retrieved_at,
        )
        claims[cid] = claim
        block["bipartisan_cosponsorship"] = {**bipartisan, "claim": cid}
    issue_rows = []
    for label, counts in issues["groups"].items():
        if not (counts["yea"] or counts["nay"]):
            continue
        cid, claim = make_claim(
            f'{person["name"]} was recorded as Yea on {counts["yea"]} and Nay on {counts["nay"]} roll calls grouped as {label}.',
            [counts["yea"], counts["nay"]],
            f'{label}: Yea = {counts["yea"]}; Nay = {counts["nay"]}',
            src_name, src_url,
            {"kind": "derived-votes", "metric": "policy_yea_nay", "bioguide": bid, "group": label, "expected": [counts["yea"], counts["nay"]]},
            retrieved_at,
        )
        claims[cid] = claim
        issue_rows.append({
            "group": label,
            "yea": counts["yea"],
            "nay": counts["nay"],
            "claim": cid,
            "votes": counts["votes"],
        })
    if issue_rows:
        block["policy_areas"] = issue_rows
    noms = issues["nominations"]
    if chamber == "senate" and (noms["yea"] or noms["nay"] or noms["present"] or noms["not_voting"]):
        cid, claim = make_claim(
            f'{person["name"]} was recorded as Yea on {noms["yea"]} and Nay on {noms["nay"]} Senate nomination votes.',
            [noms["yea"], noms["nay"], noms["present"], noms["not_voting"]],
            f'nomination Yea = {noms["yea"]}; Nay = {noms["nay"]}; Present = {noms["present"]}; Not Voting = {noms["not_voting"]}',
            "U.S. Senate", "https://www.senate.gov/legislative/votes_new.htm",
            {"kind": "derived-votes", "metric": "nominations", "bioguide": bid, "expected": [noms["yea"], noms["nay"]]},
            retrieved_at,
        )
        claims[cid] = claim
        block["nominations"] = {k: noms[k] for k in ("yea", "nay", "present", "not_voting", "votes")}
        block["nominations"]["claim"] = cid
    return block, claims


def main(argv=None):
    parser = argparse.ArgumentParser(description="Attach neutral vote_patterns blocks to member profiles.")
    parser.parse_args(argv)
    votes, retrieved_at = load_votes()
    if not votes:
        print("vote_patterns: no votes-house.json or votes-senate.json; nothing to write")
        return None
    people_path = SITE / "people.json"
    if not people_path.exists():
        print("vote_patterns: people.json absent; nothing to write")
        return None
    people = json.loads(people_path.read_text()).get("people") or []
    people_by_bio = {person.get("bioguide"): person for person in people if person.get("bioguide")}
    areas = load_policy_areas()
    claims_path = SITE / "claims.json"
    claims_doc = json.loads(claims_path.read_text()) if claims_path.exists() else {"claims": {}}
    written = 0
    for person in people:
        if person.get("kind") != "congress" or not person.get("bioguide"):
            continue
        path = SITE / "profiles" / f"{person['slug']}.json"
        if not path.exists():
            continue
        profile = json.loads(path.read_text())
        block, claims = attach_patterns(profile, person, votes, areas, people_by_bio, retrieved_at)
        if not block:
            continue
        profile["vote_patterns"] = block
        claims_doc.setdefault("claims", {}).update(claims)
        write_json(path, profile)
        written += 1
    write_json(claims_path, claims_doc)
    print("vote_patterns: updated", written, "profiles")
    return written


if __name__ == "__main__":
    main()
