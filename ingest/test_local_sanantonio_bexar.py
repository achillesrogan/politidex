"""Offline tests for San Antonio / Bexar County local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_houston_harris as H
import local_registry as R
import local_sanantonio_bexar as L
import local_texas as T
from test_local_austin_travis import austin_travis_build
from test_local_dallas import dallas_build
from test_local_fortworth_tarrant import fortworth_tarrant_build
from test_local_houston_harris import CONTROLLER_HTML, COUNCIL_HTML, HARRIS_HTML, MAYOR_HTML

failures = []


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _sa_row(number, name):
    return (
        f'<tr><td><a href="https://www.sa.gov/Directory/Departments/Mayor-Council/City-Council/D{number}">District {number}</a></td>'
        f"<td>{name}</td></tr>"
    )


SANANTONIO_ELECTED_HTML = """
<h2>Current</h2>
<h3>June 1, 2025 - May 31, 2027</h3>
<h4>Mayor</h4>
<p><a href="https://www.sa.gov/Directory/Departments/Mayor-Council/Mayor/Biography">Mayor Example</a></p>
<h4>Councilmembers</h4>
<table>
<thead><tr><th>District</th><th>Name</th></tr></thead>
<tbody>
""" + "".join(_sa_row(n, f"District {n} Example") for n in range(1, 11)) + """
</tbody>
</table>
<h2>2025 - 2011</h2>
<h4>Mayor</h4>
<p><a href="https://www.sa.gov/Directory/Departments/Mayor-Council/Mayor/Biography">Former Mayor Example</a></p>
<p>Phone 210-555-0100 email hidden.person@example.invalid City Hall 100 Military Plaza San Antonio TX 78205</p>
"""

SANANTONIO_COUNCIL_HTML = """
<p>Learn more about District 1's councilmember, District 1 Example. Find helpful resources in your district.</p>
<p>Learn more about District 2's councilmember, District 2 Example. Find helpful resources in your district.</p>
"""

BEXAR_GOV_HTML = """
<h1 class="headline nodashes" style="text-align: center;">County Judge Example</h1>
<p style="text-align: center; margin-bottom: 0;"><a href="/countyjudge">Bexar County Judge</a></p>
<h1 class="headline nodashes" style="text-align: center;">Precinct One Example</h1>
<p style="text-align: center;  margin-bottom: 0;"><a href="/commissionerpct1">Precinct 1 Commissioner</a></p>
<h1 class="headline nodashes" style="text-align: center;">Precinct Two Example</h1>
<p style="text-align: center; margin-bottom: 0;"><a href="/commissionerpct2">Precinct 2 Commissioner</a></p>
<h1 class="headline nodashes" style="text-align: center;">Precinct Three Example</h1>
<p style="text-align: center; margin-bottom: 0;"><a href="/commissionerpct3">Precinct 3 Commissioner</a></p>
<h1 class="headline nodashes" style="text-align: center;">Precinct Four Example</h1>
<p style="text-align: center; margin-bottom: 0;"><a href="/commissionerpct4">Precinct 4 Commissioner</a></p>
<p>Phone 210-335-2011 100 Dolorosa San Antonio TX 78205</p>
"""

BEXAR_CLERK_HTML = """
<meta name="description" content="Clerk Example is the first Latina and first woman elected as Bexar County Clerk. Learn more.">
<p>Clerk Example is the first Latina and first woman elected as Bexar County Clerk.</p>
<p>Phone 210-335-2216</p>
"""

BEXAR_SHERIFF_HTML = """
<title>Bexar County Sheriff Sheriff Example | Bexar County, TX - Official Website</title>
<h1>Bexar County Sheriff Sheriff Example</h1>
<p>Phone 210-335-6010 207 N. Comal San Antonio TX 78207</p>
"""

BEXAR_TAX_HTML = """
<title>Bexar County Tax Assessor-Collector, Tax Example | Bexar County, TX - Official Website</title>
<h1>Bexar County Tax Assessor-Collector, Tax Example</h1>
<p>P.O. Box 839950 Phone 210-335-2251</p>
"""

BEXAR_DA_HTML = """
<meta name="description" content="Learn about District Attorney District Attorney Example.">
<p>District Attorney Example, a lifelong San Antonio resident, has served as District Attorney since January 2019.</p>
"""


def sanantonio_bexar_build():
    return L.build(
        SANANTONIO_ELECTED_HTML,
        BEXAR_GOV_HTML,
        SANANTONIO_COUNCIL_HTML,
        BEXAR_CLERK_HTML,
        BEXAR_SHERIFF_HTML,
        BEXAR_TAX_HTML,
        BEXAR_DA_HTML,
        {},
        retrieved_at="2026-12-28T00:00:00+00:00",
    )


def test_hosts_and_pii():
    print("hosts")
    check("San Antonio sa.gov host is allowlisted over https", E.official_local_host("https://www.sa.gov/Directory/Departments/Mayor-Council/City-Council"))
    check("San Antonio sanantonio.gov host is allowlisted over https", E.official_local_host("https://www.sanantonio.gov/Council/Find-My-Council-Member"))
    check("Bexar County host is allowlisted over https", E.official_local_host("https://www.bexar.org/27/Government"))
    check("Bexar maps subdomain is allowlisted", E.official_local_host("https://maps.bexar.org/PrecinctFinder/"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.sa.gov/") and not E.official_local_host("https://sa.com/") and not E.official_local_host("https://sanantonio.com/") and not E.official_local_host("https://bexar.com/") and not E.official_local_host("https://elections.bexar.gov/"))
    check("slug convention is collision-free", L.bexar_slug("county-judge") == "tx-bexar-county-judge" and L.sanantonio_slug("district-3") == "tx-san-antonio-district-3")


def test_rosters_and_build():
    print("rosters")
    city = L.parse_sanantonio_elected(SANANTONIO_ELECTED_HTML)
    county = L.parse_bexar_government(BEXAR_GOV_HTML)
    check("San Antonio elected listing keeps the mayor and districts 1-10", len(city) == 11)
    check("San Antonio parser ignores former officeholders", all(row["name"] != "Former Mayor Example" for row in city))
    check("Bexar government lists the county judge and precincts 1-4", {row["slug"] for row in county} == {
        "tx-bexar-county-judge", "tx-bexar-commissioner-1", "tx-bexar-commissioner-2",
        "tx-bexar-commissioner-3", "tx-bexar-commissioner-4",
    })
    clerk = L.parse_bexar_clerk(BEXAR_CLERK_HTML)
    check("Bexar clerk parser keeps the listed name", clerk and clerk["name"] == "Clerk Example")
    snapshot, profiles, claims = sanantonio_bexar_build()
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include San Antonio and Bexar offices", "tx-san-antonio-mayor" in published and "tx-san-antonio-district-10" in published and "tx-bexar-county-judge" in published and "tx-bexar-sheriff" in published)
    check("San Antonio / Bexar publishes the expected 20 local officials", snapshot["official_count"] == 20 and not snapshot["skipped"])
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "@" not in blob)
    check("published snapshot has no street address", "Military Plaza" not in blob and "Dolorosa" not in blob and "P.O. Box" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "335-2011" not in blob and "335-6010" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-san-antonio-") or profiles[0]["person"]["slug"].startswith("tx-bexar-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48029", "4865000"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48029"]["kind"] == "county" and jurisdictions["48029"]["lookup_url"].startswith("https://maps.bexar.org/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4865000"]["kind"] == "place" and jurisdictions["4865000"]["offices"][0]["url"] == "https://www.sa.gov/Directory/Departments/OCC/Government/Elections-Campaign-Finance/Elections")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))
    city_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-san-antonio-mayor")
    county_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-bexar-county-judge")
    check("San Antonio official links stay on San Antonio hosts", "bexar.org" not in json.dumps(city_row.get("offices") or []) and "bexar.org" not in (city_row.get("lookup_url") or ""))
    check("Bexar official lookup stays on Bexar hosts", (county_row.get("lookup_url") or "").startswith("https://maps.bexar.org/"))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = sanantonio_bexar_build()
    houston, houston_profiles, houston_claims = H.build(
        HARRIS_HTML, MAYOR_HTML, CONTROLLER_HTML, COUNCIL_HTML, {},
        retrieved_at="2026-12-26T00:00:00+00:00",
    )
    austin, austin_profiles, austin_claims = austin_travis_build()
    fortworth, fortworth_profiles, fortworth_claims = fortworth_tarrant_build()
    dallas, dallas_profiles, dallas_claims = dallas_build()
    merged, merged_profiles, merged_claims = T.merge_texas_snapshots(
        (houston, houston_profiles, houston_claims),
        (austin, austin_profiles, austin_claims),
        (fortworth, fortworth_profiles, fortworth_claims),
        (dallas, dallas_profiles, dallas_claims),
        (snapshot, profiles, claims),
    )
    check("merge keeps all ten jurisdiction FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000", "48029", "4865000"})
    check("merge keeps officials from all five Texas metros", merged["official_count"] == houston["official_count"] + austin["official_count"] + fortworth["official_count"] + dallas["official_count"] + snapshot["official_count"])
    check("combined snapshot has no single-metro pilot label", "pilot" not in merged)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "210-555-0100"}))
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
    poisoned_http = dict(claims)
    poisoned_http["c_http"] = {
        "id": "c_http",
        "source_url": "http://www.bexar.org/27/Government",
        "excerpt": "County Judge Example",
    }
    try:
        R.assert_publishable(snapshot, profiles, poisoned_http)
        http_rejected = False
    except SystemExit:
        http_rejected = True
    check("http official host is rejected by the publishable guard", http_rejected is True)


if __name__ == "__main__":
    test_hosts_and_pii()
    test_rosters_and_build()
    test_registry_merge_and_guards()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("local_sanantonio_bexar tests passed")
