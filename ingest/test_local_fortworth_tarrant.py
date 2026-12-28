"""Offline tests for Fort Worth / Tarrant County local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_austin_travis as A
import local_fortworth_tarrant as L
import local_houston_harris as H
import local_registry as R
import local_texas as T
from test_local_austin_travis import austin_travis_build
from test_local_houston_harris import CONTROLLER_HTML, COUNCIL_HTML, HARRIS_HTML, MAYOR_HTML

failures = []


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


FORTWORTH_HTML = """
<div class="list-container elected-official-list-container">
<article><header>
  <a href="https://www.fortworthtexas.gov/government/elected-officials/mayor-example">
  <h2 class="list-item-title">Mayor Example</h2></a>
  Mayor of Fort Worth
</header>
<ul><li class="contact-phone"><span class="field-label">Telephone</span><span class="field-value">817-555-0100</span></li>
<li class="contact-email"><span class="field-value"><a href="mailto:mayor@example.invalid">mayor@example.invalid</a></span></li></ul>
</article>
<article><header>
  <a href="https://www.fortworthtexas.gov/government/elected-officials/district-2">
  <h2 class="list-item-title">District Two Example</h2></a>
  District 2 City Councilmember
</header></article>
<article><header>
  <a href="https://www.fortworthtexas.gov/government/elected-officials/district-3">
  <h2 class="list-item-title">District Three Example</h2></a>
  District 3 City Councilmember
</header></article>
<article><header>
  <a href="https://www.fortworthtexas.gov/government/elected-officials/district-4">
  <h2 class="list-item-title">District Four Example</h2></a>
  District 4 City Councilmember
</header></article>
<article><header>
  <a href="https://www.fortworthtexas.gov/government/elected-officials/district-5">
  <h2 class="list-item-title">District Five Example</h2></a>
  District 5 City Councilmember
</header></article>
<article><header>
  <a href="https://www.fortworthtexas.gov/government/elected-officials/district-6">
  <h2 class="list-item-title">District Six Example</h2></a>
  District 6 City Councilmember
</header></article>
<article><header>
  <a href="https://www.fortworthtexas.gov/government/elected-officials/district-7">
  <h2 class="list-item-title">District Seven Example</h2></a>
  District 7 City Councilmember
</header></article>
<article><header>
  <a href="https://www.fortworthtexas.gov/government/elected-officials/district-8">
  <h2 class="list-item-title">District Eight Example</h2></a>
  District 8 City Councilmember
</header></article>
<article><header>
  <a href="https://www.fortworthtexas.gov/government/elected-officials/district-9">
  <h2 class="list-item-title">District Nine Example</h2></a>
  District 9 City Councilmember
</header></article>
<article><header>
  <a href="https://www.fortworthtexas.gov/government/elected-officials/district-10">
  <h2 class="list-item-title">District Ten Example</h2></a>
  District 10 City Councilmember
</header></article>
<article><header>
  <a href="https://www.fortworthtexas.gov/government/elected-officials/district-11">
  <h2 class="list-item-title">District Eleven Example</h2></a>
  District 11 City Councilmember
</header></article>
</div>
<p>100 Example Trail Fort Worth TX 76102 P.O. Box 1</p>
"""

TARRANT_HTML = """
<table>
<tr><th>Name</th><th>Title</th><th>Office</th><th>Contact Number</th></tr>
<tr><td>County Judge Example</td><td>County Judge</td><td>County Judge</td><td>817-555-0141</td></tr>
<tr><td>Precinct One Example</td><td>Commissioner</td><td>Commissioner PCT 1<br /></td><td>817-555-0142</td></tr>
<tr><td>Precinct Two Example</td><td>Commissioner</td><td>Commissioner PCT 2</td><td>817-555-0143</td></tr>
<tr><td>Precinct Three Example</td><td>Commissioner</td><td>Commissioner PCT 3</td><td>817-555-0144</td></tr>
<tr><td>Precinct Four Example</td><td>Commissioner</td><td>Commissioner PCT 4</td><td>817-555-0145</td></tr>
</table>
<table>
<tr><th>Name</th><th>Title</th><th>Office</th><th>Contact Number</th></tr>
<tr><td>County Clerk Example</td><td>County Clerk</td><td>County Clerk</td><td>817-555-0195</td></tr>
<tr><td>District Clerk Example</td><td>District Clerk</td><td>District Clerk</td><td>817-555-0174</td></tr>
<tr><td>Sheriff Example</td><td>Sheriff</td><td>Sheriff</td><td>817-555-0199</td></tr>
<tr><td>Tax Assessor Example</td><td>Tax Assessor-Collector</td><td>Tax Assessor-Collector</td><td>817-555-0101</td></tr>
<tr><td>District Attorney Example</td><td>Criminal District Attorney</td><td>Criminal District Attorney</td><td>817-555-0140</td></tr>
</table>
<table>
<tr><td>Justice Example</td><td>Judge</td><td>Justice of the Peace PCT 1</td><td>817-555-0139</td></tr>
</table>
<p>email hidden.person@example.invalid 100 Example Street Fort Worth TX 76196</p>
"""


def fortworth_tarrant_build():
    return L.build(
        FORTWORTH_HTML,
        TARRANT_HTML,
        {},
        retrieved_at="2026-12-27T00:00:00+00:00",
    )


def test_hosts_and_pii():
    print("hosts")
    check("Fort Worth host is allowlisted over https", E.official_local_host("https://www.fortworthtexas.gov/government/elected-officials"))
    check("Tarrant County host is allowlisted over https", E.official_local_host("https://www.tarrantcountytx.gov/en/elections.html"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.fortworthtexas.gov/") and not E.official_local_host("https://tarrantcounty.com/"))
    check("slug convention is collision-free", L.tarrant_slug("county-judge") == "tx-tarrant-county-judge" and L.fortworth_slug("district-2") == "tx-fort-worth-district-2")


def test_rosters_and_build():
    print("rosters")
    city = L.parse_fortworth_officials(FORTWORTH_HTML)
    county = L.parse_tarrant_elected(TARRANT_HTML)
    check("Fort Worth listing keeps the mayor and districts 2-11", len(city) == 11)
    check("Tarrant roster keeps countywide offices and commissioners", {row["slug"] for row in county} == {
        "tx-tarrant-county-judge", "tx-tarrant-commissioner-1", "tx-tarrant-commissioner-2",
        "tx-tarrant-commissioner-3", "tx-tarrant-commissioner-4", "tx-tarrant-county-clerk",
        "tx-tarrant-district-clerk", "tx-tarrant-sheriff", "tx-tarrant-tax-assessor-collector",
        "tx-tarrant-criminal-district-attorney",
    })
    check("Tarrant justice of the peace rows are not treated as commissioners", all(row["name"] != "Justice Example" for row in county))
    snapshot, profiles, claims = fortworth_tarrant_build()
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include Fort Worth and Tarrant offices", "tx-fort-worth-mayor" in published and "tx-fort-worth-district-11" in published and "tx-tarrant-county-judge" in published and "tx-tarrant-sheriff" in published)
    check("Fort Worth / Tarrant publishes the expected 21 local officials", snapshot["official_count"] == 21 and not snapshot["skipped"])
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "mayor@example" not in blob and "@" not in blob)
    check("published snapshot has no street address", "P.O. Box" not in blob and "Example Trail" not in blob and "Example Street" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "555-0141" not in blob and "555-0199" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-fort-worth-") or profiles[0]["person"]["slug"].startswith("tx-tarrant-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48439", "4827000"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48439"]["kind"] == "county" and jurisdictions["48439"]["lookup_url"].startswith("https://www.tarrantcountytx.gov/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4827000"]["kind"] == "place" and jurisdictions["4827000"]["offices"][0]["url"] == "https://www.fortworthtexas.gov/departments/citysecretary/elections")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))
    city_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-fort-worth-mayor")
    county_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-tarrant-county-judge")
    check("Fort Worth official links stay on Fort Worth hosts", "tarrantcountytx.gov" not in json.dumps(city_row.get("offices") or []) and "tarrantcountytx.gov" not in (city_row.get("lookup_url") or ""))
    check("Tarrant official lookup stays on Tarrant hosts", (county_row.get("lookup_url") or "").startswith("https://www.tarrantcountytx.gov/"))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = fortworth_tarrant_build()
    houston, houston_profiles, houston_claims = H.build(
        HARRIS_HTML, MAYOR_HTML, CONTROLLER_HTML, COUNCIL_HTML, {},
        retrieved_at="2026-12-26T00:00:00+00:00",
    )
    austin, austin_profiles, austin_claims = austin_travis_build()
    merged, merged_profiles, merged_claims = T.merge_texas_snapshots(
        (houston, houston_profiles, houston_claims),
        (austin, austin_profiles, austin_claims),
        (snapshot, profiles, claims),
    )
    check("merge keeps all six jurisdiction FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453", "4805000", "48439", "4827000"})
    check("merge keeps officials from Houston, Austin, and Fort Worth snapshots", merged["official_count"] == houston["official_count"] + austin["official_count"] + snapshot["official_count"])
    check("combined snapshot has no single-metro pilot label", "pilot" not in merged)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "817-555-0100"}))
    try:
        R.assert_publishable(merged, merged_profiles, merged_claims)
        blocked = False
    except SystemExit:
        blocked = True
    check("merged publishable guard accepts registered official hosts", blocked is False)
    poisoned_claims = dict(claims)
    poisoned_claims["c_bad"] = {
        "id": "c_bad",
        "source_url": "https://ballotpedia.org/",
        "excerpt": "Unofficial Example",
    }
    try:
        R.assert_publishable(snapshot, profiles, poisoned_claims)
        rejected = False
    except SystemExit:
        rejected = True
    check("non-allowlisted host is rejected by the publishable guard", rejected is True)


if __name__ == "__main__":
    test_hosts_and_pii()
    test_rosters_and_build()
    test_registry_merge_and_guards()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("local_fortworth_tarrant tests passed")
