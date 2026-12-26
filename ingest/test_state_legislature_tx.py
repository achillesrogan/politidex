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

HOUSE_ACCENT_HTML = """
members:[{&quot;member_name&quot;:&quot;Mu\\u00f1oz Jr., Sergio&quot;,&quot;member_bill_code&quot;:2060,&quot;id&quot;:36,&quot;image&quot;:&quot;images\\/members\\/2060.jpg&quot;,&quot;link&quot;:&quot;https:\\/\\/house.texas.gov\\/members\\/2060&quot;,&quot;active&quot;:1},{&quot;member_name&quot;:&quot;G\\u00e1mez, Erin&quot;,&quot;member_bill_code&quot;:2200,&quot;id&quot;:38,&quot;image&quot;:&quot;images\\/members\\/2200.jpg&quot;,&quot;link&quot;:&quot;https:\\/\\/house.texas.gov\\/members\\/2200&quot;,&quot;active&quot;:1},{&quot;member_name&quot;:&quot;Gonz\\u00e1lez, Mary E.&quot;,&quot;member_bill_code&quot;:2300,&quot;id&quot;:75,&quot;image&quot;:&quot;images\\/members\\/2300.jpg&quot;,&quot;link&quot;:&quot;https:\\/\\/house.texas.gov\\/members\\/2300&quot;,&quot;active&quot;:1},{&quot;member_name&quot;:&quot;Gonz\\u00e1lez, Jessica&quot;,&quot;member_bill_code&quot;:2400,&quot;id&quot;:104,&quot;image&quot;:&quot;images\\/members\\/2400.jpg&quot;,&quot;link&quot;:&quot;https:\\/\\/house.texas.gov\\/members\\/2400&quot;,&quot;active&quot;:1}]
"""

LRL_ACCENT_HOUSE = """
<tr>
<th data-text="Muñoz Sergio" scope="row">
<a href="memberDisplay.cfm?memberID=5691&searchparams=chamber=H">&nbsp;&nbsp; Sergio Muñoz, Jr.</a>
</th>
<td class="results" align="center">36</td>
<td class="results" align="center">H<br></td>
<td class="results" align="center">D<br></td>
</tr>
<tr>
<th data-text="Gámez Erin" scope="row">
<a href="memberDisplay.cfm?memberID=5876&searchparams=chamber=H">&nbsp;&nbsp; Erin Elizabeth Gámez</a>
</th>
<td class="results" align="center">38</td>
<td class="results" align="center">H<br></td>
<td class="results" align="center">D<br></td>
</tr>
<tr>
<th data-text="González Mary" scope="row">
<a href="memberDisplay.cfm?memberID=5742&searchparams=chamber=H">&nbsp;&nbsp; Mary E. González</a>
</th>
<td class="results" align="center">75</td>
<td class="results" align="center">H<br></td>
<td class="results" align="center">D<br></td>
</tr>
<tr>
<th data-text="González Jessica" scope="row">
<a href="memberDisplay.cfm?memberID=5837&searchparams=chamber=H">&nbsp;&nbsp; Jessica González</a>
</th>
<td class="results" align="center">104</td>
<td class="results" align="center">H<br></td>
<td class="results" align="center">D<br></td>
</tr>
<tr>
<th data-text="Cook David" scope="row">
<a href="memberDisplay.cfm?memberID=5865&searchparams=chamber=H">&nbsp;&nbsp; David Cook</a>
</th>
<td class="results" align="center">96</td>
<td class="results" align="center">H<br></td>
<td class="results" align="center">R<br></td>
</tr>
"""

SENATE_SD22_HTML = """
<div class="mempicdiv"><a href="member.php?d=22"><img src="members/d22/img/headshot.jpg" alt="David Cook"></a><br><a href="member.php?d=22">David Cook</a><br><span class="shrinkb">District 22</span></div>
"""

LRL_SD22_SENATE = """
<tr>
<th data-text="Birdwell Brian" scope="row">
<a href="memberDisplay.cfm?memberID=5678&searchparams=chamber=S">&nbsp;&nbsp; Brian Birdwell</a>
</th>
<td class="results" align="center">22</td>
<td class="results" align="center">S<br></td>
<td class="results" align="center">R<br></td>
</tr>
"""

SENATE_SD22_PAGE = "<h1>Senator David Cook: District 22</h1><p>Party: Republican</p>"
HOUSE_HD36_PAGE = "<h1>Rep. Muñoz Jr., Sergio - District 36</h1>"
HOUSE_HD38_PAGE = "<h1>Rep. Gámez, Erin - District 38</h1>"
HOUSE_HD75_PAGE = "<h1>Rep. González, Mary E. - District 75</h1>"
HOUSE_HD104_PAGE = "<h1>Rep. González, Jessica - District 104</h1>"


def test_index_and_pii():
    print("index")
    row = T.parse_openstates_yaml(YAML)
    check("Open States YAML yields chamber and district", row["chamber"] == "lower" and row["district"] == 134)
    check("index parser does not keep email", "email" not in row and "hidden.person" not in json.dumps(row))
    check("official Texas hosts accepted", T.official_texas_host("https://house.texas.gov/members/134") and T.official_texas_host("https://lrl.texas.gov/legeLeaders/members/lrlhome.cfm"))
    check("non-government hosts rejected", not T.official_texas_host("https://open.pluralpolicy.com/data/") and not T.official_texas_host("https://ballotpedia.org/Ann_Johnson"))
    check("slug convention is collision-free", T.slug_for("upper", 15) == "tx-sen-15" and T.slug_for("lower", 134) == "tx-rep-134")
    check("nickname and accent variants match", T.names_match('Juan "Chuy" Hinojosa', "Chuy Hinojosa") and T.names_match("Ray Lopez", "Ray López") and T.names_match("John H. Bucy lll", "John H. Bucy III"))
    check("HD-36 escaped roster name matches LRL suffix form", T.names_match("Sergio Mu\\u00f1oz Jr.", "Sergio Muñoz, Jr."))
    check("HD-38 escaped roster name matches LRL middle name", T.names_match("Erin G\\u00e1mez", "Erin Elizabeth Gámez"))
    check("HD-75 escaped roster name matches LRL accented surname", T.names_match("Mary E. Gonz\\u00e1lez", "Mary E. González"))
    check("HD-104 escaped roster name matches LRL accented surname", T.names_match("Jessica Gonz\\u00e1lez", "Jessica González"))
    check("last-first roster form matches display name", T.names_match("Mu\\u00f1oz Jr., Sergio", "Sergio Muñoz Jr."))
    check("SD-22 middle initial matches chamber name", T.names_match("David L. Cook", "David Cook"))
    check("distinct Cook surnames do not match", not T.names_match("David Cook", "Molly Cook"))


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


def test_accented_names_and_sd22():
    print("accented names and SD-22")
    house, _vacant = T.parse_house_roster(HOUSE_ACCENT_HTML)
    check("HD-36 roster decodes escaped surname", house[36]["name"] == "Sergio Muñoz Jr.")
    check("HD-38 roster decodes escaped surname", house[38]["name"] == "Erin Gámez")
    check("HD-75 roster decodes escaped surname", house[75]["name"] == "Mary E. González")
    check("HD-104 roster decodes escaped surname", house[104]["name"] == "Jessica González")
    snapshot, profiles, claims = T.build(
        [],
        HOUSE_ACCENT_HTML,
        SENATE_SD22_HTML,
        LRL_ACCENT_HOUSE,
        LRL_SD22_SENATE,
        {
            ("lower", 36): HOUSE_HD36_PAGE,
            ("lower", 38): HOUSE_HD38_PAGE,
            ("lower", 75): HOUSE_HD75_PAGE,
            ("lower", 104): HOUSE_HD104_PAGE,
            ("upper", 22): SENATE_SD22_PAGE,
        },
        retrieved_at="2026-12-26T00:00:00+00:00",
    )
    by_slug = {row["slug"]: row for row in snapshot["legislators"]}
    check("four accented House seats and SD-22 are published", set(by_slug) == {"tx-rep-36", "tx-rep-38", "tx-rep-75", "tx-rep-104", "tx-sen-22"})
    for slug, member_id, party in (
        ("tx-rep-36", "5691", "Democratic"),
        ("tx-rep-38", "5876", "Democratic"),
        ("tx-rep-75", "5742", "Democratic"),
        ("tx-rep-104", "5837", "Democratic"),
    ):
        row = by_slug[slug]
        check(f"{slug} keeps LRL party claim", row["party"] == party and row["party_claim"] and row["lrl_url"].endswith(f"memberID={member_id}"))
        claim = claims[row["party_claim"]]
        check(f"{slug} party claim cites LRL", claim["source_url"] == row["lrl_url"] and claim["check"]["kind"] == "tx-legislator-party")
    sd22 = by_slug["tx-sen-22"]
    check("SD-22 does not inherit the stale district LRL occupant", sd22["lrl_url"] != "https://lrl.texas.gov/legeLeaders/members/memberDisplay.cfm?memberID=5678")
    check("SD-22 keeps the unique House-to-Senate LRL match", sd22["lrl_url"] == "https://lrl.texas.gov/legeLeaders/members/memberDisplay.cfm?memberID=5865")
    check("SD-22 publishes a chamber party claim", sd22["party"] == "Republican" and bool(sd22["party_claim"]))
    sd22_claim = claims[sd22["party_claim"]]
    check("SD-22 party claim cites the official Senate member page", sd22_claim["source_url"] == "https://senate.texas.gov/member.php?d=22")
    check("SD-22 party claim records Republican", sd22_claim["value"] == "Republican" and sd22_claim["check"]["district"] == 22)
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("accented snapshot has no contact PII", not T.contains_pii(snapshot) and "@" not in blob and "P.O. Box" not in blob)


if __name__ == "__main__":
    test_index_and_pii()
    test_rosters_and_build()
    test_accented_names_and_sd22()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("state_legislature_tx tests passed")
