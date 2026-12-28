"""Offline tests for El Paso / El Paso County local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_elpaso as L
import local_houston_harris as H
import local_registry as R
import local_texas as T
from test_local_austin_travis import austin_travis_build
from test_local_dallas import dallas_build
from test_local_fortworth_tarrant import fortworth_tarrant_build
from test_local_houston_harris import CONTROLLER_HTML, COUNCIL_HTML, HARRIS_HTML, MAYOR_HTML
from test_local_sanantonio_bexar import sanantonio_bexar_build

failures = []
FIXTURES = Path(__file__).resolve().parent / "fixtures" / "local_elpaso"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _read(name):
    return (FIXTURES / name).read_text(encoding="utf-8")


ELPASO_GOV_HTML = _read("elpaso-government.html")
ELPASO_MAYOR_HTML = _read("elpaso-mayor.html")
ELPASO_COUNTY_HTML = _read("elpaso-county-elected.html")


def elpaso_build():
    return L.build(
        ELPASO_GOV_HTML,
        ELPASO_COUNTY_HTML,
        ELPASO_MAYOR_HTML,
        {},
        "",
        {},
        {},
        retrieved_at="2026-12-28T00:00:00+00:00",
    )


def test_hosts_and_pii():
    print("hosts")
    check("El Paso host is allowlisted over https", E.official_local_host("https://www.elpasotexas.gov/government"))
    check("El Paso districting host is allowlisted over https", E.official_local_host("https://gis.elpasotexas.gov/districting/"))
    check("El Paso County host is allowlisted over https", E.official_local_host("https://www.epcounty.com/206/County-Judge"))
    check("El Paso County Elections host is allowlisted over https", E.official_local_host("https://www.epcountyvotes.com/"))
    check("El Paso County Elections canonical host is allowlisted over https", E.official_local_host("https://epcountyvotestx.gov/elected-officials-and-candidate-information/elected-officials"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.elpasotexas.gov/") and not E.official_local_host("https://elpaso.com/") and not E.official_local_host("https://epcounty.org/") and not E.official_local_host("https://epcountyvotes.org/"))
    check("slug convention is collision-free", L.elpaso_county_slug("county-judge") == "tx-el-paso-county-county-judge" and L.elpaso_slug("district-3") == "tx-el-paso-district-3")


def test_rosters_and_build():
    print("rosters")
    city = L.parse_elpaso_government(ELPASO_GOV_HTML)
    county = L.parse_elpaso_county_elected(ELPASO_COUNTY_HTML)
    check("El Paso government lists the mayor and districts 1-8", len(city) == 9)
    check("El Paso parser ignores the city manager card", all(row["name"] != "City Manager Example" for row in city))
    check("El Paso County roster keeps countywide offices and commissioners", {row["slug"] for row in county} == {
        "tx-el-paso-county-county-judge", "tx-el-paso-county-commissioner-1", "tx-el-paso-county-commissioner-2",
        "tx-el-paso-county-commissioner-3", "tx-el-paso-county-commissioner-4", "tx-el-paso-county-county-clerk",
        "tx-el-paso-county-county-attorney", "tx-el-paso-county-sheriff", "tx-el-paso-county-tax-assessor-collector",
        "tx-el-paso-county-district-clerk", "tx-el-paso-county-district-attorney",
    }, str(sorted({row["slug"] for row in county})))
    check("El Paso County justice rows are not treated as commissioners", all(row["name"] != "Justice Example" for row in county))
    snapshot, profiles, claims = elpaso_build()
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include El Paso and El Paso County offices", "tx-el-paso-mayor" in published and "tx-el-paso-district-8" in published and "tx-el-paso-county-county-judge" in published and "tx-el-paso-county-sheriff" in published)
    check("El Paso / El Paso County publishes the expected 20 local officials", snapshot["official_count"] == 20 and not snapshot["skipped"])
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "@" not in blob)
    check("published snapshot has no street address", "Campbell" not in blob and "San Antonio" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "273-3591" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-el-paso-") or profiles[0]["person"]["slug"].startswith("tx-el-paso-county-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48141", "4824000"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48141"]["kind"] == "county" and jurisdictions["48141"]["lookup_url"].startswith("https://epcountyvotestx.gov/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4824000"]["kind"] == "place" and jurisdictions["4824000"]["offices"][0]["url"] == "https://www2.elpasotexas.gov/municipal-clerk/CCElectionDocs/elections/")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))
    city_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-el-paso-mayor")
    county_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-el-paso-county-county-judge")
    check("El Paso official links stay on El Paso hosts", "epcounty.com" not in json.dumps(city_row.get("offices") or []) and "epcountyvotes.com" not in json.dumps(city_row))
    check("El Paso County official lookup stays on El Paso County hosts", (county_row.get("lookup_url") or "").startswith("https://epcountyvotestx.gov/"))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = elpaso_build()
    houston, houston_profiles, houston_claims = H.build(
        HARRIS_HTML, MAYOR_HTML, CONTROLLER_HTML, COUNCIL_HTML, {},
        retrieved_at="2026-12-26T00:00:00+00:00",
    )
    austin, austin_profiles, austin_claims = austin_travis_build()
    fortworth, fortworth_profiles, fortworth_claims = fortworth_tarrant_build()
    dallas, dallas_profiles, dallas_claims = dallas_build()
    sanantonio, sanantonio_profiles, sanantonio_claims = sanantonio_bexar_build()
    merged, merged_profiles, merged_claims = T.merge_texas_snapshots(
        (houston, houston_profiles, houston_claims),
        (austin, austin_profiles, austin_claims),
        (fortworth, fortworth_profiles, fortworth_claims),
        (dallas, dallas_profiles, dallas_claims),
        (sanantonio, sanantonio_profiles, sanantonio_claims),
        (snapshot, profiles, claims),
        ({"officials": [], "jurisdictions": {}, "skipped": []}, [], {}),
    )
    check("merge keeps twelve jurisdiction FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000", "48029", "4865000", "48141", "4824000"})
    check("combined runner drops a single-metro pilot label", "pilot" not in merged)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "915-555-0100"}))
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
        "source_url": "http://www.elpasotexas.gov/government",
        "excerpt": "Mayor Example",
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
            "--elpaso-gov-html", str(FIXTURES / "elpaso-government.html"),
            "--elpaso-mayor-html", str(FIXTURES / "elpaso-mayor.html"),
            "--elpaso-county-elected-html", str(FIXTURES / "elpaso-county-elected.html"),
        ])
        check("offline El Paso main does not call fetch_text", calls == [])
        check("offline El Paso main still builds from local HTML", snapshot and snapshot.get("official_count") == 20)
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
    print("local_elpaso tests passed")
