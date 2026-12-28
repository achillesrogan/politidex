"""Offline tests for Williamson County / Round Rock local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_houston_harris as H
import local_registry as R
import local_texas as T
import local_williamson_round_rock as L
from test_local_austin_travis import austin_travis_build
from test_local_collin_plano import collin_plano_build
from test_local_dallas import dallas_build
from test_local_denton import denton_build
from test_local_elpaso import elpaso_build
from test_local_fort_bend_sugar_land import fort_bend_sugar_land_build
from test_local_fortworth_tarrant import fortworth_tarrant_build
from test_local_hidalgo_mcallen import hidalgo_mcallen_build
from test_local_houston_harris import CONTROLLER_HTML, COUNCIL_HTML, HARRIS_HTML, MAYOR_HTML
from test_local_montgomery_conroe import montgomery_conroe_build
from test_local_sanantonio_bexar import sanantonio_bexar_build

failures = []
FIXTURES = Path(__file__).resolve().parent / "fixtures" / "local_williamson_round_rock"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _read(name):
    return (FIXTURES / name).read_text(encoding="utf-8")


WILLIAMSON_ELECTED_HTML = _read("williamson-elected.html")
WILLIAMSON_COURT_HTML = _read("williamson-court.html")
ROUND_ROCK_MEMBERS_HTML = _read("round-rock-members.html")
ROUND_ROCK_COUNCIL_HTML = _read("round-rock-council.html")


def williamson_round_rock_build():
    return L.build(
        WILLIAMSON_ELECTED_HTML,
        ROUND_ROCK_MEMBERS_HTML,
        WILLIAMSON_COURT_HTML,
        ROUND_ROCK_COUNCIL_HTML,
        {},
        retrieved_at="2026-12-28T00:00:00+00:00",
    )


def test_hosts_and_pii():
    print("hosts")
    check("Williamson County host is allowlisted over https", E.official_local_host("https://www.wilcotx.gov/188/Elected-Officials"))
    check("Williamson County Elections host is allowlisted over https", E.official_local_host("https://www.wilcotx.gov/elections"))
    check("Williamson CivicPlus fallback host is allowlisted over https", E.official_local_host("https://tx-williamsoncounty.civicplus.com/188/Elected-Officials"))
    check("Round Rock host is allowlisted over https", E.official_local_host("https://www.roundrocktexas.gov/city-about-round-rock/city-council/"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.wilcotx.gov/") and not E.official_local_host("https://wilco.org/") and not E.official_local_host("https://roundrocktexas.com/") and not E.official_local_host("https://williamsoncounty.com/"))
    check("slug convention is collision-free", L.williamson_slug("county-judge") == "tx-williamson-county-judge" and L.round_rock_slug("place-3") == "tx-round-rock-place-3")
    check("CivicPlus Williamson URLs canonicalize to wilcotx.gov", L._canonical_williamson_url("https://tx-williamsoncounty.civicplus.com/334/County-Judge", L.WILLIAMSON_ELECTED) == "https://www.wilcotx.gov/334/County-Judge")


def test_rosters_and_build():
    print("rosters")
    directory = L.parse_williamson_elected(WILLIAMSON_ELECTED_HTML)
    court = L.parse_williamson_court(WILLIAMSON_COURT_HTML)
    city = L.parse_round_rock_council(ROUND_ROCK_MEMBERS_HTML)
    stale = L.parse_round_rock_council(ROUND_ROCK_COUNCIL_HTML, L.ROUND_ROCK_COUNCIL)
    check("Williamson elected directory lists the county judge and precincts 1-4", {row["slug"] for row in directory} >= {
        "tx-williamson-county-judge", "tx-williamson-commissioner-1", "tx-williamson-commissioner-2",
        "tx-williamson-commissioner-3", "tx-williamson-commissioner-4",
    })
    check("Williamson elected directory keeps core countywide offices", {row["slug"] for row in directory} >= {
        "tx-williamson-county-judge", "tx-williamson-sheriff", "tx-williamson-county-clerk",
        "tx-williamson-district-clerk", "tx-williamson-tax-assessor-collector",
        "tx-williamson-treasurer", "tx-williamson-district-attorney", "tx-williamson-county-attorney",
    })
    check("Williamson court and constable rows are not treated as commissioners", all(row["name"] != "Judge Example" and row["name"] != "Constable Example" for row in directory))
    check("Williamson Commissioners Court lists the county judge and precincts 1-4", {row["slug"] for row in court} == {
        "tx-williamson-county-judge", "tx-williamson-commissioner-1", "tx-williamson-commissioner-2",
        "tx-williamson-commissioner-3", "tx-williamson-commissioner-4",
    })
    check("Round Rock council lists the mayor and places 1-6", len(city) == 7)
    check("Round Rock parser keeps the first published Place 3 seat", {row["slug"] for row in stale} >= {"tx-round-rock-place-3", "tx-round-rock-place-6"} and next(row["name"] for row in stale if row["slug"] == "tx-round-rock-place-3") == "Place Three Example")
    snapshot, profiles, claims = williamson_round_rock_build()
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include Round Rock and Williamson offices", "tx-round-rock-mayor" in published and "tx-round-rock-place-6" in published and "tx-williamson-county-judge" in published and "tx-williamson-sheriff" in published)
    check("Williamson County / Round Rock publishes the expected 19 local officials", snapshot["official_count"] == 19 and not snapshot["skipped"], str(snapshot.get("skipped")))
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "@" not in blob)
    check("published snapshot has no street address", "Texas Trail" not in blob and "Main Street" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "943-1100" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
        check("published Williamson claims stay on the canonical county host", "civicplus.com" not in claim["source_url"])
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-round-rock-") or profiles[0]["person"]["slug"].startswith("tx-williamson-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48491", "4863500"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48491"]["kind"] == "county" and jurisdictions["48491"]["lookup_url"].startswith("https://www.wilcotx.gov/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4863500"]["kind"] == "place" and jurisdictions["4863500"]["offices"][0]["url"] == "https://www.roundrocktexas.gov/city-departments/administration/city-clerk/elections-elecciones/")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))
    city_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-round-rock-mayor")
    county_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-williamson-county-judge")
    check("Round Rock official links stay on Round Rock hosts", "wilcotx.gov" not in json.dumps(city_row.get("offices") or []) and "wilcotx.gov" not in (city_row.get("lookup_url") or ""))
    check("Williamson official lookup stays on Williamson hosts", (county_row.get("lookup_url") or "").startswith("https://www.wilcotx.gov/"))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = williamson_round_rock_build()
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
    fortbend, fortbend_profiles, fortbend_claims = fort_bend_sugar_land_build()
    montgomery, montgomery_profiles, montgomery_claims = montgomery_conroe_build()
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
        (fortbend, fortbend_profiles, fortbend_claims),
        (montgomery, montgomery_profiles, montgomery_claims),
        (snapshot, profiles, claims),
    )
    check("merge keeps all twenty-four jurisdiction FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000", "48029", "4865000", "48141", "4824000", "48085", "4858016", "48121", "4819972", "48215", "4845384", "48157", "4870808", "48339", "4816432", "48491", "4863500"})
    check("merge keeps officials from all twelve Texas local snapshots", merged["official_count"] == houston["official_count"] + austin["official_count"] + fortworth["official_count"] + dallas["official_count"] + sanantonio["official_count"] + elpaso["official_count"] + collin["official_count"] + denton["official_count"] + hidalgo["official_count"] + fortbend["official_count"] + montgomery["official_count"] + snapshot["official_count"])
    check("combined snapshot has no single-metro pilot label", "pilot" not in merged)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "512-555-0100"}))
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
        "source_url": "http://www.wilcotx.gov/elections",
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
            "--williamson-elected-html", str(FIXTURES / "williamson-elected.html"),
            "--williamson-court-html", str(FIXTURES / "williamson-court.html"),
            "--round-rock-members-html", str(FIXTURES / "round-rock-members.html"),
            "--round-rock-council-html", str(FIXTURES / "round-rock-council.html"),
        ])
        check("offline Williamson / Round Rock main does not call fetch_text", calls == [])
        check("offline Williamson / Round Rock main still builds from local HTML", snapshot and snapshot.get("official_count") == 19)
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
    print("local_williamson_round_rock tests passed")
