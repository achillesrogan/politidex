"""Offline tests for Fort Bend County / Sugar Land local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_fort_bend_sugar_land as L
import local_houston_harris as H
import local_registry as R
import local_texas as T
from test_local_austin_travis import austin_travis_build
from test_local_collin_plano import collin_plano_build
from test_local_dallas import dallas_build
from test_local_denton import denton_build
from test_local_elpaso import elpaso_build
from test_local_fortworth_tarrant import fortworth_tarrant_build
from test_local_hidalgo_mcallen import hidalgo_mcallen_build
from test_local_houston_harris import CONTROLLER_HTML, COUNCIL_HTML, HARRIS_HTML, MAYOR_HTML
from test_local_sanantonio_bexar import sanantonio_bexar_build

failures = []
FIXTURES = Path(__file__).resolve().parent / "fixtures" / "local_fort_bend_sugar_land"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _read(name):
    return (FIXTURES / name).read_text(encoding="utf-8")


FORT_BEND_ELECTED_HTML = _read("fort-bend-elected.html")
FORT_BEND_COURT_HTML = _read("fort-bend-court.html")
SUGAR_LAND_COUNCIL_HTML = _read("sugar-land-council.html")
SUGAR_LAND_MAYOR_HTML = _read("sugar-land-mayor.html")


def fort_bend_sugar_land_build():
    return L.build(
        FORT_BEND_ELECTED_HTML,
        SUGAR_LAND_COUNCIL_HTML,
        FORT_BEND_COURT_HTML,
        SUGAR_LAND_MAYOR_HTML,
        {},
        retrieved_at="2026-12-28T00:00:00+00:00",
    )


def test_hosts_and_pii():
    print("hosts")
    check("Fort Bend County host is allowlisted over https", E.official_local_host("https://www.fortbendcountytx.gov/government/governing-body/elected-officials"))
    check("Fort Bend County Elections host is allowlisted over https", E.official_local_host("https://www.fortbendcountytx.gov/government/departments/elections-voter-registration"))
    check("Sugar Land host is allowlisted over https", E.official_local_host("https://www.sugarlandtx.gov/160/Mayor-City-Council"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.fortbendcountytx.gov/") and not E.official_local_host("https://fortbendcounty.com/") and not E.official_local_host("https://sugarland.com/") and not E.official_local_host("https://sugarlandtx.com/"))
    check("slug convention is collision-free", L.fort_bend_slug("county-judge") == "tx-fort-bend-county-judge" and L.sugar_land_slug("district-3") == "tx-sugar-land-district-3")


def test_rosters_and_build():
    print("rosters")
    directory = L.parse_fort_bend_elected(FORT_BEND_ELECTED_HTML)
    city = L.parse_sugar_land_council(SUGAR_LAND_COUNCIL_HTML)
    check("Fort Bend elected directory lists the county judge and precincts 1-4", {row["slug"] for row in directory} >= {
        "tx-fort-bend-county-judge", "tx-fort-bend-commissioner-1", "tx-fort-bend-commissioner-2",
        "tx-fort-bend-commissioner-3", "tx-fort-bend-commissioner-4",
    })
    check("Fort Bend elected directory keeps core countywide offices", {row["slug"] for row in directory} >= {
        "tx-fort-bend-county-judge", "tx-fort-bend-sheriff", "tx-fort-bend-county-clerk",
        "tx-fort-bend-district-clerk", "tx-fort-bend-tax-assessor-collector",
        "tx-fort-bend-treasurer", "tx-fort-bend-district-attorney", "tx-fort-bend-county-attorney",
    })
    check("Fort Bend court and constable rows are not treated as commissioners", all(row["name"] != "Judge Example" and row["name"] != "Constable Example" for row in directory))
    check("Sugar Land council lists the mayor, at-large positions, and districts 1-4", len(city) == 7)
    check("Sugar Land parser keeps published District 2 and At-Large Position 2 seats", {row["slug"] for row in city} >= {"tx-sugar-land-district-2", "tx-sugar-land-at-large-2"})
    snapshot, profiles, claims = fort_bend_sugar_land_build()
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include Sugar Land and Fort Bend offices", "tx-sugar-land-mayor" in published and "tx-sugar-land-district-4" in published and "tx-fort-bend-county-judge" in published and "tx-fort-bend-sheriff" in published)
    check("Fort Bend County / Sugar Land publishes the expected 19 local officials", snapshot["official_count"] == 19 and not snapshot["skipped"])
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "@" not in blob)
    check("published snapshot has no street address", "Jackson" not in blob and "Town Center" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "275-2730" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-sugar-land-") or profiles[0]["person"]["slug"].startswith("tx-fort-bend-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48157", "4870808"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48157"]["kind"] == "county" and jurisdictions["48157"]["lookup_url"].startswith("https://www.fortbendcountytx.gov/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4870808"]["kind"] == "place" and jurisdictions["4870808"]["offices"][0]["url"] == "https://www.sugarlandtx.gov/101/City-Clerk")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))
    city_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-sugar-land-mayor")
    county_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-fort-bend-county-judge")
    check("Sugar Land official links stay on Sugar Land hosts", "fortbendcountytx.gov" not in json.dumps(city_row.get("offices") or []) and "fortbendcountytx.gov" not in (city_row.get("lookup_url") or ""))
    check("Fort Bend official lookup stays on Fort Bend hosts", (county_row.get("lookup_url") or "").startswith("https://www.fortbendcountytx.gov/"))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = fort_bend_sugar_land_build()
    houston, houston_profiles, houston_claims = H.build(
        HARRIS_HTML, MAYOR_HTML, CONTROLLER_HTML, COUNCIL_HTML, {},
        retrieved_at="2026-12-26T00:00:00+00:00",
    )
    austin, austin_profiles, austin_claims = austin_travis_build()
    fortworth, fortworth_profiles, fortworth_claims = fortworth_tarrant_build()
    dallas, dallas_profiles, dallas_claims = dallas_build()
    sanantonio, sanantonio_profiles, sanantonio_claims = sanantonio_bexar_build()
    elpaso, elpaso_profiles, elpaso_claims = elpaso_build()
    collin, collin_profiles, collin_claims = collin_plano_build()
    denton, denton_profiles, denton_claims = denton_build()
    hidalgo, hidalgo_profiles, hidalgo_claims = hidalgo_mcallen_build()
    merged, merged_profiles, merged_claims = T.merge_texas_snapshots(
        (houston, houston_profiles, houston_claims),
        (austin, austin_profiles, austin_claims),
        (fortworth, fortworth_profiles, fortworth_claims),
        (dallas, dallas_profiles, dallas_claims),
        (sanantonio, sanantonio_profiles, sanantonio_claims),
        (elpaso, elpaso_profiles, elpaso_claims),
        (collin, collin_profiles, collin_claims),
        (denton, denton_profiles, denton_claims),
        (hidalgo, hidalgo_profiles, hidalgo_claims),
        (snapshot, profiles, claims),
    )
    check("merge keeps twenty jurisdiction FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000", "48029", "4865000", "48141", "4824000", "48085", "4858016", "48121", "4819972", "48215", "4845384", "48157", "4870808"})
    check("merge keeps officials from all ten Texas local snapshots", merged["official_count"] == houston["official_count"] + austin["official_count"] + fortworth["official_count"] + dallas["official_count"] + sanantonio["official_count"] + elpaso["official_count"] + collin["official_count"] + denton["official_count"] + hidalgo["official_count"] + snapshot["official_count"])
    check("combined snapshot has no single-metro pilot label", "pilot" not in merged)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "281-555-0100"}))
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
        "source_url": "http://www.fortbendcountytx.gov/government/departments/elections-voter-registration",
        "excerpt": "County Judge Example",
    }
    try:
        R.assert_publishable(snapshot, profiles, poisoned_http)
        http_rejected = False
    except SystemExit:
        http_rejected = True
    check("http official host is rejected by the publishable guard", http_rejected is True)


def test_offline_main_skips_member_page_fetches():
    print("offline main")
    calls = []

    def boom(url):
        calls.append(url)
        raise AssertionError(f"offline main fetched {url}")

    original_fetch = L.fetch_text
    original_write = L.write_local_outputs
    L.fetch_text = boom
    L.write_local_outputs = lambda snapshot, profiles, claims: snapshot
    try:
        snapshot = L.main([
            "--fort-bend-elected-html", str(FIXTURES / "fort-bend-elected.html"),
            "--fort-bend-court-html", str(FIXTURES / "fort-bend-court.html"),
            "--sugar-land-council-html", str(FIXTURES / "sugar-land-council.html"),
            "--sugar-land-mayor-html", str(FIXTURES / "sugar-land-mayor.html"),
        ])
        check("offline Fort Bend / Sugar Land main does not call fetch_text", calls == [])
        check("offline Fort Bend / Sugar Land main still builds from local HTML", snapshot and snapshot.get("official_count") == 19)
    finally:
        L.fetch_text = original_fetch
        L.write_local_outputs = original_write


if __name__ == "__main__":
    test_hosts_and_pii()
    test_rosters_and_build()
    test_registry_merge_and_guards()
    test_offline_main_skips_member_page_fetches()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("local_fort_bend_sugar_land tests passed")
