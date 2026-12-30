"""Offline tests for Montgomery County / Conroe local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_houston_harris as H
import local_montgomery_conroe as L
import local_registry as R
import local_texas as T
from test_local_austin_travis import austin_travis_build
from test_local_collin_plano import collin_plano_build
from test_local_dallas import dallas_build
from test_local_denton import denton_build
from test_local_elpaso import elpaso_build
from test_local_fort_bend_sugar_land import fort_bend_sugar_land_build
from test_local_fortworth_tarrant import fortworth_tarrant_build
from test_local_hidalgo_mcallen import hidalgo_mcallen_build
from test_local_houston_harris import CONTROLLER_HTML, COUNCIL_HTML, HARRIS_HTML, MAYOR_HTML
from test_local_sanantonio_bexar import sanantonio_bexar_build

failures = []
FIXTURES = Path(__file__).resolve().parent / "fixtures" / "local_montgomery_conroe"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _read(name):
    return (FIXTURES / name).read_text(encoding="utf-8")


MONTGOMERY_COURT_HTML = _read("montgomery-court.html")
MONTGOMERY_GOV_HTML = _read("montgomery-gov.html")
MONTGOMERY_CLERK_HTML = _read("montgomery-clerk.html")
MONTGOMERY_SHERIFF_HTML = _read("montgomery-sheriff.html")
MONTGOMERY_TAX_HTML = _read("montgomery-tax.html")
MONTGOMERY_TREASURER_HTML = _read("montgomery-treasurer.html")
MONTGOMERY_DA_HTML = _read("montgomery-da.html")
MONTGOMERY_CA_HTML = _read("montgomery-ca.html")
MONTGOMERY_DC_HTML = _read("montgomery-dc.html")
CONROE_COUNCIL_HTML = _read("conroe-council.html")
CONROE_GOV_HTML = _read("conroe-gov.html")
CONROE_MAYOR_HTML = _read("conroe-mayor.html")


def montgomery_conroe_build():
    return L.build(
        MONTGOMERY_COURT_HTML,
        CONROE_COUNCIL_HTML,
        CONROE_GOV_HTML,
        MONTGOMERY_GOV_HTML,
        MONTGOMERY_CLERK_HTML,
        MONTGOMERY_SHERIFF_HTML,
        L.sheriff_admin_url(MONTGOMERY_SHERIFF_HTML) or L.MONTGOMERY_SHERIFF,
        MONTGOMERY_TAX_HTML,
        MONTGOMERY_TREASURER_HTML,
        MONTGOMERY_DA_HTML,
        MONTGOMERY_CA_HTML,
        MONTGOMERY_DC_HTML,
        CONROE_MAYOR_HTML,
        {},
        retrieved_at="2026-12-28T00:00:00+00:00",
    )


def test_hosts_and_pii():
    print("hosts")
    check("Montgomery County host is allowlisted over https", E.official_local_host("https://www.mctx.org/departments/departments_a_-_c/commissioner_s_court/"))
    check("Montgomery County Elections host is allowlisted over https", E.official_local_host("https://elections.mctx.org/"))
    check("City of Conroe host is allowlisted over https", E.official_local_host("https://www.cityofconroe.org/government/city_council/index.php"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.mctx.org/") and not E.official_local_host("https://mctx.com/") and not E.official_local_host("https://cityofconroe.com/") and not E.official_local_host("https://montgomerycountytx.com/"))
    check("slug convention is collision-free", L.montgomery_slug("county-judge") == "tx-montgomery-county-judge" and L.conroe_slug("place-3") == "tx-conroe-place-3")


def test_rosters_and_build():
    print("rosters")
    court = L.parse_montgomery_court(MONTGOMERY_COURT_HTML)
    city = L.parse_conroe_council(CONROE_COUNCIL_HTML)
    gov = L.parse_conroe_government(CONROE_GOV_HTML)
    check("Montgomery Commissioners Court lists the county judge and precincts 1-4", {row["slug"] for row in court} == {
        "tx-montgomery-county-judge", "tx-montgomery-commissioner-1", "tx-montgomery-commissioner-2",
        "tx-montgomery-commissioner-3", "tx-montgomery-commissioner-4",
    })
    check("Conroe council lists places 1-5", len(city) == 5)
    check("Conroe government lists the mayor and places 1-5", {row["slug"] for row in gov} >= {"tx-conroe-mayor", "tx-conroe-place-5"})
    snapshot, profiles, claims = montgomery_conroe_build()
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include Conroe and Montgomery offices", "tx-conroe-mayor" in published and "tx-conroe-place-5" in published and "tx-montgomery-county-judge" in published and "tx-montgomery-sheriff" in published)
    check("Montgomery County / Conroe publishes the expected 18 local officials", snapshot["official_count"] == 18 and not snapshot["skipped"], str(snapshot.get("skipped")))
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "@" not in blob)
    check("published snapshot has no street address", "Thompson" not in blob and "Davis" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "522-3010" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-conroe-") or profiles[0]["person"]["slug"].startswith("tx-montgomery-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48339", "4816432"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48339"]["kind"] == "county" and jurisdictions["48339"]["lookup_url"].startswith("https://gis.mctx.org/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4816432"]["kind"] == "place" and jurisdictions["4816432"]["offices"][0]["url"] == "https://www.cityofconroe.org/government/elections.php")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))
    city_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-conroe-mayor")
    county_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-montgomery-county-judge")
    check("Conroe official links stay on Conroe hosts", "mctx.org" not in json.dumps(city_row.get("offices") or []) and "mctx.org" not in (city_row.get("lookup_url") or ""))
    check("Montgomery official lookup stays on Montgomery hosts", (county_row.get("lookup_url") or "").startswith("https://gis.mctx.org/"))
    da_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-montgomery-district-attorney")
    check("Montgomery district attorney source stays on an official county host", "mctxdao.org" in (da_row.get("source_url") or ""))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = montgomery_conroe_build()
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
        (snapshot, profiles, claims),
    )
    check("merge keeps all twenty-two jurisdiction FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000", "48029", "4865000", "48141", "4824000", "48085", "4858016", "48121", "4819972", "48215", "4845384", "48157", "4870808", "48339", "4816432"})
    check("merge keeps officials from all eleven Texas local snapshots", merged["official_count"] == houston["official_count"] + austin["official_count"] + fortworth["official_count"] + dallas["official_count"] + sanantonio["official_count"] + elpaso["official_count"] + collin["official_count"] + denton["official_count"] + hidalgo["official_count"] + fortbend["official_count"] + snapshot["official_count"])
    check("combined snapshot has no single-metro pilot label", "pilot" not in merged)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "936-555-0100"}))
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
        "source_url": "http://elections.mctx.org/",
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
            "--montgomery-court-html", str(FIXTURES / "montgomery-court.html"),
            "--montgomery-gov-html", str(FIXTURES / "montgomery-gov.html"),
            "--montgomery-clerk-html", str(FIXTURES / "montgomery-clerk.html"),
            "--montgomery-sheriff-html", str(FIXTURES / "montgomery-sheriff.html"),
            "--montgomery-tax-html", str(FIXTURES / "montgomery-tax.html"),
            "--montgomery-treasurer-html", str(FIXTURES / "montgomery-treasurer.html"),
            "--montgomery-da-html", str(FIXTURES / "montgomery-da.html"),
            "--montgomery-ca-html", str(FIXTURES / "montgomery-ca.html"),
            "--montgomery-dc-html", str(FIXTURES / "montgomery-dc.html"),
            "--conroe-council-html", str(FIXTURES / "conroe-council.html"),
            "--conroe-gov-html", str(FIXTURES / "conroe-gov.html"),
            "--conroe-mayor-html", str(FIXTURES / "conroe-mayor.html"),
        ])
        check("offline Montgomery / Conroe main does not call fetch_text", calls == [])
        check("offline Montgomery / Conroe main still builds from local HTML", snapshot and snapshot.get("official_count") == 18)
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
    print("local_montgomery_conroe tests passed")
