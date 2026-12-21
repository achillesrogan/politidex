"""Write a gitignored local snapshot so profile pages can be rendered for verification.

Uses official House Clerk, Senate, and White House listings already cached by
ingest/enrich_records.py. This is not a production claims rebuild.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from enrich_records import load_cabinet, load_house, load_senate, now_iso, slugify

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "data" / "build" / "site"


def claim(cid, text, value, excerpt, source_name, source_url, retrieved):
    return {
        "id": cid,
        "text": text,
        "value": value,
        "excerpt": excerpt,
        "source_name": source_name,
        "source_url": source_url,
        "check": {"kind": "local-snapshot"},
        "retrieved_at": retrieved,
        "status": "verified",
        "verified_at": retrieved,
    }


def main():
    house, _ = load_house()
    senate, _ = load_senate()
    cabinet, _ = load_cabinet()
    claims = {}
    people = []
    SITE.mkdir(parents=True, exist_ok=True)
    (SITE / "profiles").mkdir(parents=True, exist_ok=True)
    used = set()

    def add_person(person, source_name, source_url, retrieved, excerpt):
        slug = person["slug"]
        if not slug or not person.get("name"):
            return
        if slug in used:
            slug = slug + "-" + (person.get("state") or "x").lower()
        used.add(slug)
        cid = "c_" + slug.replace("-", "")[:14].ljust(14, "0")
        claims[cid] = claim(cid, person["name"] + " holds the office of " + person["role"] + ".", person["role"], excerpt, source_name, source_url, retrieved)
        facts = [{"label": "Office", "value": person["role"], "claim": cid}]
        if person.get("state"):
            sid = "c_s" + slug.replace("-", "")[:13].ljust(13, "0")
            claims[sid] = claim(sid, person["name"] + " is listed for " + person["state"] + ".", person["state"], excerpt, source_name, source_url, retrieved)
            facts.append({"label": "State", "value": person["state"], "claim": sid})
        if person.get("party"):
            pid = "c_p" + slug.replace("-", "")[:13].ljust(13, "0")
            party_label = {"D": "Democratic", "R": "Republican", "I": "Independent"}.get(person.get("party"), person.get("party"))
            claims[pid] = claim(pid, person["name"] + " is listed as " + party_label + ".", party_label, excerpt, source_name, source_url, retrieved)
            facts.append({"label": "Party", "value": party_label, "claim": pid})
        row = {
            "slug": slug,
            "bioguide": person.get("bioguide"),
            "name": person["name"],
            "kind": "executive" if person.get("chamber") == "executive" else "congress",
            "chamber": person["chamber"] if person.get("chamber") != "executive" else "executive",
            "role": person["role"],
            "party": person.get("party"),
            "state": person.get("state"),
            "stateName": person.get("state"),
            "district": None,
        }
        people.append(row)
        profile = {
            "person": row,
            "facts": facts,
            "committees": [],
            "bills": [],
            "cosponsors": [],
            "money": [],
            "money_meta": None,
            "pacs": [],
            "recent_votes": [],
            "analysis": None,
        }
        (SITE / "profiles" / f"{slug}.json").write_text(json.dumps(profile, indent=1))

    for person in senate + house:
        add_person(person, "Office of the Clerk, U.S. House of Representatives" if person["chamber"] == "house" else "U.S. Senate", person["source_url"], person["retrieved_at"], person["name"])
    for person in cabinet:
        add_person({**person, "chamber": "executive"}, "The White House", person["source_url"], person["retrieved_at"], person["name"] + "\n" + person["role"])

    (SITE / "people.json").write_text(json.dumps({"generated_at": now_iso(), "people": people}, indent=1))
    (SITE / "claims.json").write_text(json.dumps({"generated_at": now_iso(), "claims": claims}, indent=1))
    (SITE / "stats.json").write_text(json.dumps({
        "people": len(people),
        "congress": sum(1 for p in people if p["kind"] == "congress"),
        "executive": sum(1 for p in people if p["kind"] == "executive"),
        "votes": 0,
        "claims": len(claims),
        "retrieved": now_iso()[:10],
    }, indent=1))
    (SITE / "connections.json").write_text(json.dumps({"cosponsor_pairs": [], "pacs": []}))
    (SITE / "orgs-index.json").write_text(json.dumps({"orgs": []}))
    print("snapshot people", len(people), "claims", len(claims))


if __name__ == "__main__":
    main()
