"""Offline tests for Dallas / Dallas County local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_dallas as L
import local_registry as R
import local_texas as T
from test_local_austin_travis import austin_travis_build
from test_local_fortworth_tarrant import fortworth_tarrant_build
from test_local_houston_harris import CONTROLLER_HTML, COUNCIL_HTML, HARRIS_HTML, MAYOR_HTML
import local_houston_harris as H

failures = []


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _dallas_card(number, name):
    return f"""
   <a class="member-card" href="https://dallascityhall.com/government/citycouncil/district{number}/Pages/default.aspx">
      <div class="member-photo" style="background-image: url('https://dallascityhall.com/government/PublishingImages/example.jpg');"></div>
      <h3 class="member-name">{name}</h3>
      <p class="member-district">District {number}</p>
   </a>
"""


DALLAS_COUNCIL_HTML = (
    '<div class="council-grid">'
    + "".join(_dallas_card(n, f"District {n} Example") for n in range(1, 15))
    + "</div>\n<p>Phone 214-555-0100 email hidden.person@example.invalid 1500 Marilla St Dallas TX 75201</p>\n"
)

DALLAS_MAYOR_HTML = """
<H1><div>MainTitleHeader</div><div class="ms-rtestate-field"><p>&#8203;&#8203;Mayor Example</p></div></H1>
<H2><div>SubTitleHeader</div><div class="ms-rtestate-field"><p>&#8203;60th Mayor of Dallas</p></div></H2>
<p>Phone 214-670-3301 1500 Marilla St Suite 5EN</p>
"""

DALLAS_COUNTY_HTML = """
<div class="rowHeaderBlue">Administrators</div>
<div class="row"><div class="col-lg-6">Honorable County Judge Example</div><div class="col-lg-6"><a href="/government/comcrt/jenkins/">County Judge</a></div></div>
<div class="row"><div class="col-lg-6">Honorable County Clerk Example</div><div class="col-lg-6"><a href="/government/county-clerk/">County Clerk</a></div></div>
<div class="row"><div class="col-lg-6">Honorable District Clerk Example</div><div class="col-lg-6"><a href="/government/district-clerk/">District Clerk</a></div></div>
<div class="row"><div class="col-lg-6">Honorable Treasurer Example</div><div class="col-lg-6"><a href="/departments/treasurer/">County Treasurer</a></div></div>
<div class="row"><div class="col-lg-6">Honorable Tax Assessor Example, CTA</div><div class="col-lg-6"><a href="/departments/tax/">Tax Assessor/Collector</a></div></div>
<div class="rowHeaderBlue">Commissioners Court</div>
<div class="row"><div class="col-lg-6">District One Example</div><div class="col-lg-6"><a href="/government/comcrt/district1/">District No. 1</a></div></div>
<div class="row"><div class="col-lg-6">District Two Example</div><div class="col-lg-6"><a href="/government/comcrt/district2/">District No. 2</a></div></div>
<div class="row"><div class="col-lg-6">District Three Example</div><div class="col-lg-6"><a href="/government/comcrt/district3/">District No. 3</a></div></div>
<div class="row"><div class="col-lg-6">District Four Example</div><div class="col-lg-6"><a href="/government/comcrt/district4/">District No. 4</a></div></div>
<div class="rowHeaderBlue">Civil District Court</div>
<div class="row"><div class="col-lg-6">Hon. Judge Example</div><div class="col-lg-6"><a href="/government/courts/civil_district/14th/">14th District Court</a></div></div>
<div class="rowHeaderBlue">Sheriff</div>
<div class="row"><div class="col-lg-6">Sheriff Example</div><div class="col-lg-6"><a href="/departments/sheriff/">Sheriff</a></div></div>
<div class="rowHeaderBlue">District Attorney</div>
<div class="row"><div class="col-lg-6">District Attorney Example</div><div class="col-lg-6"><div class="col-lg-6"><a href="/government/district-attorney/">District Attorney</a></div></div></div>
<p>email hidden.person@example.invalid 500 Elm Street Dallas TX 75202 Phone (214) 653-7361</p>
"""


def dallas_build():
    return L.build(
        DALLAS_COUNCIL_HTML,
        DALLAS_MAYOR_HTML,
        DALLAS_COUNTY_HTML,
        {},
        retrieved_at="2026-12-28T00:00:00+00:00",
    )


def test_hosts_and_pii():
    print("hosts")
    check("Dallas host is allowlisted over https", E.official_local_host("https://dallascityhall.com/government/Pages/city-council.aspx"))
    check("Dallas County host is allowlisted over https", E.official_local_host("https://www.dallascounty.org/government/elected-officials/"))
    check("Dallas County Elections host is allowlisted over https", E.official_local_host("https://www.dallascountyvotes.org/voters/registration/lookup/"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://dallascityhall.com/") and not E.official_local_host("https://dallascounty.com/") and not E.official_local_host("https://dallascityhall.org/") and not E.official_local_host("https://dallascountyvotes.com/"))
    check("slug convention is collision-free", L.dallas_county_slug("county-judge") == "tx-dallas-county-county-judge" and L.dallas_slug("district-3") == "tx-dallas-district-3")


def test_rosters_and_build():
    print("rosters")
    council = L.parse_dallas_council(DALLAS_COUNCIL_HTML)
    mayor = L.parse_dallas_mayor(DALLAS_MAYOR_HTML)
    county = L.parse_dallas_county_elected(DALLAS_COUNTY_HTML)
    check("Dallas council lists districts 1-14", len(council) == 14)
    check("Dallas mayor is parsed from the official mayor page", mayor and mayor["name"] == "Mayor Example")
    check("Dallas County roster keeps countywide offices and commissioners", {row["slug"] for row in county} == {
        "tx-dallas-county-county-judge", "tx-dallas-county-commissioner-1", "tx-dallas-county-commissioner-2",
        "tx-dallas-county-commissioner-3", "tx-dallas-county-commissioner-4", "tx-dallas-county-county-clerk",
        "tx-dallas-county-district-clerk", "tx-dallas-county-treasurer", "tx-dallas-county-tax-assessor-collector",
        "tx-dallas-county-sheriff", "tx-dallas-county-district-attorney",
    })
    check("Dallas County court rows are not treated as commissioners", all(row["name"] != "Judge Example" for row in county))
    snapshot, profiles, claims = dallas_build()
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include Dallas and Dallas County offices", "tx-dallas-mayor" in published and "tx-dallas-district-14" in published and "tx-dallas-county-county-judge" in published and "tx-dallas-county-sheriff" in published)
    check("Dallas / Dallas County publishes the expected 26 local officials", snapshot["official_count"] == 26 and not snapshot["skipped"])
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "@" not in blob)
    check("published snapshot has no street address", "Marilla" not in blob and "Elm Street" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "670-3301" not in blob and "653-7361" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-dallas-") or profiles[0]["person"]["slug"].startswith("tx-dallas-county-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48113", "4819000"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48113"]["kind"] == "county" and jurisdictions["48113"]["lookup_url"].startswith("https://www.dallascounty.org/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4819000"]["kind"] == "place" and jurisdictions["4819000"]["offices"][0]["url"] == "https://dallascityhall.com/government/citysecretary/elections/Pages/elections.aspx")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))
    city = next(row for row in snapshot["officials"] if row["slug"] == "tx-dallas-mayor")
    county_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-dallas-county-county-judge")
    check("Dallas official links stay on Dallas hosts", "dallascounty.org" not in json.dumps(city.get("offices") or []) and "dallascountyvotes.org" not in json.dumps(city))
    check("Dallas County official lookup stays on Dallas County hosts", (county_row.get("lookup_url") or "").startswith("https://www.dallascounty.org/"))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = dallas_build()
    houston, houston_profiles, houston_claims = H.build(
        HARRIS_HTML, MAYOR_HTML, CONTROLLER_HTML, COUNCIL_HTML, {},
        retrieved_at="2026-12-26T00:00:00+00:00",
    )
    austin, austin_profiles, austin_claims = austin_travis_build()
    fortworth, fortworth_profiles, fortworth_claims = fortworth_tarrant_build()
    merged, merged_profiles, merged_claims = T.merge_texas_snapshots(
        (houston, houston_profiles, houston_claims),
        (austin, austin_profiles, austin_claims),
        (fortworth, fortworth_profiles, fortworth_claims),
        (snapshot, profiles, claims),
        ({"officials": [], "jurisdictions": {}, "skipped": []}, [], {}),
    )
    check("merge keeps eight jurisdiction FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000"})
    check("combined runner drops a single-metro pilot label", "pilot" not in merged)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "214-555-0100"}))
    try:
        R.assert_publishable(merged, houston_profiles + austin_profiles + fortworth_profiles + profiles, {**houston_claims, **austin_claims, **fortworth_claims, **claims})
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
        "source_url": "http://dallascityhall.com/government/Pages/city-council.aspx",
        "excerpt": "Mayor Example",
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
    print("local_dallas tests passed")
