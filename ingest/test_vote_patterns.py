"""Neutral vote-pattern counts from fixture roll calls. No scores or ranks."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import vote_patterns as V

failures = []


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


VOTES = [
    {
        "id": "h2025-1", "chamber": "house", "roll": 1, "iso": "2025-01-03",
        "question": "On Passage", "legis": "H R 1", "source_url": "https://clerk.house.gov/evs/2025/roll001.xml",
        "positions": {"A": "Y", "B": "Y", "C": "N", "D": "N"},
        "party": {"A": "D", "B": "D", "C": "R", "D": "R"},
    },
    {
        "id": "h2025-2", "chamber": "house", "roll": 2, "iso": "2025-01-04",
        "question": "On Passage", "legis": "H R 2", "source_url": "https://clerk.house.gov/evs/2025/roll002.xml",
        "positions": {"A": "N", "B": "Y", "E": "Y", "C": "N", "D": "N"},
        "party": {"A": "D", "B": "D", "E": "D", "C": "R", "D": "R"},
    },
    {
        "id": "s119-1-1", "chamber": "senate", "roll": 1, "iso": "2025-01-20",
        "question": "On the Nomination", "legis": "PN12", "source_url": "https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00001.htm",
        "positions": {"S": "Y", "T": "N"},
        "party": {"S": "D", "T": "R"},
    },
]


def test_party_split_and_policy():
    print("vote patterns")
    split = V.party_split_counts("A", VOTES)
    check("party-split eligible votes counted", split["eligible"] == 2)
    check("member A voted with own party once", split["own_party"] == 1)
    check("member A voted with the other party once", split["other_party"] == 1)
    areas = {("HR", 1): "Health", ("HR", 2): "Armed Forces and National Security"}
    issues = V.issue_breakdown("A", VOTES, areas)
    check("healthcare Yea/Nay grouped", issues["groups"]["Healthcare"]["yea"] == 1)
    check("defense Nay grouped", issues["groups"]["Defense & Foreign Policy"]["nay"] == 1)
    senate = V.issue_breakdown("S", VOTES, areas)
    check("senate nominations stay separate", senate["nominations"]["yea"] == 1)
    check("nomination is not placed in a bill policy group", senate["groups"]["Other"]["yea"] == 0)


def test_bipartisan_and_profile_block():
    print("cosponsorship")
    profile = {
        "person": {"party": "Democratic", "name": "Ada Example", "bioguide": "A", "chamber": "house", "slug": "ada-example"},
        "cosponsors": [
            {"partner": "C", "count": 3},
            {"partner": "B", "count": 1},
        ],
    }
    people = {
        "A": {"party": "Democratic", "bioguide": "A"},
        "B": {"party": "Democratic", "bioguide": "B"},
        "C": {"party": "Republican", "bioguide": "C"},
    }
    share = V.bipartisan_share(profile, people)
    check("bipartisan share uses other-party sponsors", share["other_party"] == 3 and share["of"] == 4)
    block, claims = V.attach_patterns(profile, profile["person"], VOTES, {("HR", 1): "Health", ("HR", 2): "Energy"}, people, "2026-12-25T00:00:00+00:00")
    blob = str(block) + str(claims)
    check("profile block stores party-split counts", block["party_split"]["eligible"] == 2)
    check("claims exist for rendered counts", block["party_split"]["claim"] in claims)
    lowered = blob.lower().replace("not a score, rank, grade, or verdict", "")
    check("no score or rank wording", "score" not in lowered and "rank" not in lowered and "grade" not in lowered and "verdict" not in lowered)
    check("archetype flag stays off", block["archetypes_enabled"] is False)
    check("archetype flag name is reserved", block["archetypes_flag"] == "POLITIDEX_ARCHETYPES")


if __name__ == "__main__":
    test_party_split_and_policy()
    test_bipartisan_and_profile_block()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("vote_patterns tests passed")
