"""Offline tests for Denton County / City of Denton local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_denton as L
import local_houston_harris as H
import local_registry as R
import local_texas as T
from test_local_austin_travis import austin_travis_build
from test_local_collin_plano import collin_plano_build
from test_local_dallas import dallas_build
from test_local_elpaso import elpaso_build
from test_local_fortworth_tarrant import fortworth_tarrant_build
from test_local_houston_harris import CONTROLLER_HTML, COUNCIL_HTML, HARRIS_HTML, MAYOR_HTML
from test_local_sanantonio_bexar import sanantonio_bexar_build

failures = []
FIXTURES = Path(__file__).resolve().parent / "fixtures" / "local_denton"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _read(name):
    return (FIXTURES / name).read_text(encoding="utf-8")


DENTON_COURT_HTML = _read("denton-court.html")
DENTON_ELECTED_HTML = _read("denton-elected.html")
DENTON_CITY_COUNCIL_HTML = _read("denton-city-council.html")
DENTON_CITY_DIRECTORY_HTML = _read("denton-city-directory.html")


def denton_build():
    return L.build(
        DENTON_COURT_HTML,
        DENTON_ELECTED_HTML,
        DENTON_CITY_COUNCIL_HTML,
        DENTON_CITY_DIRECTORY_HTML,
        {},
        retrieved_at="2026-12-28T00:00:00+00:00",
    )


def test_hosts_and_pii():
    print("hosts")
    check("Denton County host is allowlisted over https", E.official_local_host("https://www.dentoncounty.gov/1144/Elected-Officials"))
    check("Denton County Elections host is allowlisted over https", E.official_local_host("https://www.votedenton.gov/"))
    check("City of Denton host is allowlisted over https", E.official_local_host("https://www.cityofdenton.com/413/City-Council"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.dentoncounty.gov/") and not E.official_local_host("https://dentoncounty.com/") and not E.official_local_host("https://cityofdenton.org/") and not E.official_local_host("https://votedenton.com/"))
    check("slug convention is collision-free", L.denton_county_slug("county-judge") == "tx-denton-county-county-judge" and L.denton_slug("district-3") == "tx-denton-district-3")


def test_rosters_and_build():
    print("rosters")
    court = L.parse_denton_court(DENTON_COURT_HTML)
    directory = L.parse_denton_elected(DENTON_ELECTED_HTML)
    city = L.parse_denton_city_council(DENTON_CITY_COUNCIL_HTML)
    check("Denton Commissioners Court lists the county judge and precincts 1-4", {row["slug"] for row in court} == {
        "tx-denton-county-county-judge", "tx-denton-county-commissioner-1", "tx-denton-county-commissioner-2",
        "tx-denton-county-commissioner-3", "tx-denton-county-commissioner-4",
    })
    check("Denton elected directory keeps core countywide offices", {row["slug"] for row in directory} >= {
        "tx-denton-county-county-judge", "tx-denton-county-sheriff", "tx-denton-county-county-clerk",
        "tx-denton-county-district-clerk", "tx-denton-county-tax-assessor-collector",
        "tx-denton-county-treasurer", "tx-denton-county-district-attorney",
    })
    check("Denton court and constable rows are not treated as commissioners", all(row["name"] != "Judge Example" and row["name"] != "Constable Example" for row in directory))
    check("Denton council lists the mayor, districts 1-4, and places 5-6", len(city) == 7)
    check("Denton parser keeps published District 2 and Place 6 seats", {row["slug"] for row in city} >= {"tx-denton-district-2", "tx-denton-place-6"})
    snapshot, profiles, claims = denton_build()
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include Denton and Denton County offices", "tx-denton-mayor" in published and "tx-denton-place-6" in published and "tx-denton-county-county-judge" in published and "tx-denton-county-sheriff" in published)
    check("Denton County / Denton publishes the expected 18 local officials", snapshot["official_count"] == 18 and not snapshot["skipped"])
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "@" not in blob)
    check("published snapshot has no street address", "Courthouse Drive" not in blob and "McKinney" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "349-2820" not in blob and "349-7311" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-denton-") or profiles[0]["person"]["slug"].startswith("tx-denton-county-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48121", "4819972"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48121"]["kind"] == "county" and jurisdictions["48121"]["lookup_url"].startswith("https://www.dentoncounty.gov/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4819972"]["kind"] == "place" and jurisdictions["4819972"]["offices"][0]["url"] == "https://www.cityofdenton.com/421/Elections")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))
    city_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-denton-mayor")
    county_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-denton-county-county-judge")
    check("Denton official links stay on Denton hosts", "dentoncounty.gov" not in json.dumps(city_row.get("offices") or []) and "votedenton.gov" not in (city_row.get("lookup_url") or ""))
    check("Denton County official lookup stays on Denton County hosts", (county_row.get("lookup_url") or "").startswith("https://www.dentoncounty.gov/"))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = denton_build()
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
    merged, merged_profiles, merged_claims = T.merge_texas_snapshots(
        (houston, houston_profiles, houston_claims),
        (austin, austin_profiles, austin_claims),
        (fortworth, fortworth_profiles, fortworth_claims),
        (dallas, dallas_profiles, dallas_claims),
        (sanantonio, sanantonio_profiles, sanantonio_claims),
        (elpaso, elpaso_profiles, elpaso_claims),
        (collin, collin_profiles, collin_claims),
        (snapshot, profiles, claims),
    )
    check("merge keeps sixteen jurisdiction FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000", "48029", "4865000", "48141", "4824000", "48085", "4858016", "48121", "4819972"})
    check("combined runner drops a single-metro pilot label", "pilot" not in merged)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "940-555-0100"}))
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
        "source_url": "http://www.dentoncounty.gov/1144/Elected-Officials",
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
            "--denton-court-html", str(FIXTURES / "denton-court.html"),
            "--denton-elected-html", str(FIXTURES / "denton-elected.html"),
            "--denton-city-council-html", str(FIXTURES / "denton-city-council.html"),
            "--denton-city-directory-html", str(FIXTURES / "denton-city-directory.html"),
        ])
        check("offline Denton main does not call fetch_text", calls == [])
        check("offline Denton main still builds from local HTML", snapshot and snapshot.get("official_count") == 18)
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
    print("local_denton tests passed")
