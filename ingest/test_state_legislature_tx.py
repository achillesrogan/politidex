"""Offline tests for Texas legislator ingest, official URL checks, and PII drops."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import state_legislature_tx as T

failures = []


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


YAML = """
id: ocd-person/45f3ddfb-5994-4f05-b2c8-e0e3b2a99c47
name: Ann Johnson
email: hidden.person@example.invalid
birth_date: 1974-08-13
party:
- name: Democratic
roles:
- type: lower
  district: '134'
offices:
- classification: district
  address: 100 Hidden Street, Houston, TX 77081
  voice: 713-555-0100
"""

HOUSE_HTML = """
members:[{&quot;member_name&quot;:&quot;Johnson, Ann&quot;,&quot;member_bill_code&quot;:3985,&quot;id&quot;:134,&quot;image&quot;:&quot;images\\/members\\/3985.jpg&quot;,&quot;link&quot;:&quot;https:\\/\\/house.texas.gov\\/members\\/3985&quot;,&quot;active&quot;:1},{&quot;member_name&quot;:&quot;District 1&quot;,&quot;member_bill_code&quot;:2540,&quot;id&quot;:1,&quot;image&quot;:&quot;images\\/members\\/0000.jpg&quot;,&quot;link&quot;:&quot;https:\\/\\/house.texas.gov\\/members\\/2540&quot;,&quot;active&quot;:0}]
"""

SENATE_HTML = """
<div class="mempicdiv"><a href="member.php?d=14"><img src="_assets/img/headshot_generic.jpg" alt="no photo"></a><br><a href="member.php?d=14">Constituent Services<span title="* indicates a currently vacant seat">*</span></a><br><span class="shrinkb">District 14</span></div>
<div class="mempicdiv"><a href="member.php?d=15"><img src="members/d15/img/Cook.jpg" alt="Molly Cook"></a><br><a href="member.php?d=15">Molly Cook</a><br><span class="shrinkb">District 15</span></div>
"""

LRL_HOUSE = """
<tr>
<th data-text="Johnson Ann" scope="row">
<a href="memberDisplay.cfm?memberID=5867&searchparams=chamber=H">&nbsp;&nbsp; Ann Johnson</a>
</th>
<td class="results" align="center">134</td>
<td class="results" align="center">H<br></td>
<td class="results" align="center">D<br></td>
</tr>
"""

LRL_SENATE = """
<tr>
<th data-text="Cook Molly" scope="row">
<a href="memberDisplay.cfm?memberID=5907&searchparams=chamber=S">&nbsp;&nbsp; Molly Cook</a>
</th>
<td class="results" align="center">15</td>
<td class="results" align="center">S<br></td>
<td class="results" align="center">D<br></td>
</tr>
"""

HOUSE_PAGE = "<h1>Rep. Johnson, Ann - District 134</h1><p>Capitol Address: Room E2.718 P.O. Box 12910 Austin, Texas 78711-2910 (512) 463-0389</p>"
SENATE_PAGE = "<h1>Senator Molly Cook: District 15</h1><p>Party: Democrat</p><p>Capitol Address P.O. Box 12068</p>"


def test_index_and_pii():
    print("index")
    row = T.parse_openstates_yaml(YAML)
    check("Open States YAML yields chamber and district", row["chamber"] == "lower" and row["district"] == 134)
    check("index parser does not keep email", "email" not in row and "hidden.person" not in json.dumps(row))
    check("official Texas hosts accepted", T.official_texas_host("https://house.texas.gov/members/134") and T.official_texas_host("https://lrl.texas.gov/legeLeaders/members/lrlhome.cfm"))
    check("non-government hosts rejected", not T.official_texas_host("https://open.pluralpolicy.com/data/") and not T.official_texas_host("https://ballotpedia.org/Ann_Johnson"))
    check("slug convention is collision-free", T.slug_for("upper", 15) == "tx-sen-15" and T.slug_for("lower", 134) == "tx-rep-134")
    check("nickname and accent variants match", T.names_match('Juan "Chuy" Hinojosa', "Chuy Hinojosa") and T.names_match("Ray Lopez", "Ray López") and T.names_match("John H. Bucy lll", "John H. Bucy III"))


def test_rosters_and_build():
    print("rosters")
    house, vacant_h = T.parse_house_roster(HOUSE_HTML)
    senate, vacant_s = T.parse_senate_roster(SENATE_HTML)
    check("House roster reads Ann Johnson district 134", house[134]["name"] == "Ann Johnson")
    check("House vacant district 1 is not given a legislator", 1 in vacant_h and 1 not in house)
    check("Senate roster reads Molly Cook district 15", senate[15]["name"] == "Molly Cook")
    check("Senate district 14 is vacant", 14 in vacant_s and 14 not in senate)
    lrl_h = T.parse_lrl_search(LRL_HOUSE, "lower")
    lrl_s = T.parse_lrl_search(LRL_SENATE, "upper")
    check("LRL House party is Democratic", lrl_h[134]["party"] == "Democratic")
    check("LRL Senate party is Democratic", lrl_s[15]["party"] == "Democratic")
    snapshot, profiles, claims = T.build(
        [T.parse_openstates_yaml(YAML)],
        HOUSE_HTML,
        SENATE_HTML,
        LRL_HOUSE,
        LRL_SENATE,
        {("lower", 134): HOUSE_PAGE, ("upper", 15): SENATE_PAGE},
        retrieved_at="2026-12-25T00:00:00+00:00",
    )
    slugs = {row["slug"] for row in snapshot["legislators"]}
    check("published slugs are tx-rep-134 and tx-sen-15", slugs == {"tx-rep-134", "tx-sen-15"})
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "@" not in blob)
    check("published snapshot has no street address", "Hidden Street" not in blob and "P.O. Box" not in blob)
    check("published snapshot has no phone", "463-0389" not in blob and "555-0100" not in blob)
    check("zero PII helper agrees", not T.contains_pii(snapshot) and not T.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official Texas host", T.official_texas_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
    check("vacant seats stay listed", snapshot["vacant"]["sldu"] == [14] and snapshot["vacant"]["sldl"] == [1])
    check("roll-call block is labeled official record", profiles[0]["vote_patterns"]["label"] == "Official roll-call record")


if __name__ == "__main__":
    test_index_and_pii()
    test_rosters_and_build()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("state_legislature_tx tests passed")
