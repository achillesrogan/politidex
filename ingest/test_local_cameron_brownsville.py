"""Offline tests for Cameron County / Brownsville local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_cameron_brownsville as L
import local_houston_harris as H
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
from test_local_montgomery_conroe import montgomery_conroe_build
from test_local_sanantonio_bexar import sanantonio_bexar_build
from test_local_williamson_round_rock import williamson_round_rock_build

failures = []
FIXTURES = Path(__file__).resolve().parent / "fixtures" / "local_cameron_brownsville"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _read(name):
    return (FIXTURES / name).read_text(encoding="utf-8")


CAMERON_ELECTED_HTML = _read("cameron-elected.html")
CAMERON_DIRECTORY_HTML = _read("cameron-directory.html")
CAMERON_COURT_HTML = _read("cameron-court.html")
CAMERON_DA_HTML = _read("cameron-da.html")
BROWNSVILLE_COMMISSION_HTML = _read("brownsville-commission.html")
BROWNSVILLE_MAYOR_HTML = _read("brownsville-mayor.html")


def cameron_brownsville_build():
    return L.build(
        CAMERON_ELECTED_HTML,
        BROWNSVILLE_COMMISSION_HTML,
        CAMERON_DIRECTORY_HTML,
        CAMERON_COURT_HTML,
        CAMERON_DA_HTML,
        BROWNSVILLE_MAYOR_HTML,
        {},
        retrieved_at="2026-12-28T00:00:00+00:00",
    )


def test_hosts_and_pii():
    print("hosts")
    check("Cameron County host is allowlisted over https", E.official_local_host("https://www.cameroncountytx.gov/elections/index.php/candidate-information/"))
    check("Cameron County Elections host is allowlisted over https", E.official_local_host("https://www.cameroncountytx.gov/elections/"))
    check("Brownsville host is allowlisted over https", E.official_local_host("https://www.brownsvilletx.gov/807/City-Commission"))
    check("Brownsville CivicPlus fallback host is allowlisted over https", E.official_local_host("https://tx-brownsville.civicplus.com/807/City-Commission"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.cameroncountytx.gov/") and not E.official_local_host("https://cameroncounty.com/") and not E.official_local_host("https://brownsville.com/") and not E.official_local_host("https://cameroncountyda.com/") and not E.official_local_host("https://brownsvilletx.com/"))
    check("slug convention is collision-free", L.cameron_slug("county-judge") == "tx-cameron-county-judge" and L.brownsville_slug("district-3") == "tx-brownsville-district-3")
    check("CivicPlus Brownsville URLs canonicalize to brownsvilletx.gov", L._canonical_brownsville_url("https://tx-brownsville.civicplus.com/807/City-Commission", L.BROWNSVILLE_COMMISSION) == "https://www.brownsvilletx.gov/807/City-Commission")
    check("unofficial district attorney host falls back to the official county roster", L._canonical_cameron_url("https://www.cameroncountyda.com/Contact-Us.htm", L.CAMERON_DIRECTORY) == L.CAMERON_DIRECTORY)


def test_rosters_and_build():
    print("rosters")
    elected = L.parse_cameron_elected(CAMERON_ELECTED_HTML)
    directory = L.parse_cameron_directory(CAMERON_DIRECTORY_HTML)
    court = L.parse_cameron_court(CAMERON_COURT_HTML)
    city = L.parse_brownsville_commission(BROWNSVILLE_COMMISSION_HTML)
    check("Cameron elected roster lists the county judge and precincts 1-4", {row["slug"] for row in elected} >= {
        "tx-cameron-county-judge", "tx-cameron-commissioner-1", "tx-cameron-commissioner-2",
        "tx-cameron-commissioner-3", "tx-cameron-commissioner-4",
    })
    check("Cameron elected roster keeps core countywide offices", {row["slug"] for row in elected} >= {
        "tx-cameron-county-judge", "tx-cameron-sheriff", "tx-cameron-county-clerk",
        "tx-cameron-district-clerk", "tx-cameron-tax-assessor-collector",
        "tx-cameron-treasurer", "tx-cameron-county-attorney",
    })
    check("Cameron court and justice rows are not treated as commissioners", all(row["name"] != "Judge Example" and row["name"] != "Justice Example" for row in elected))
    check("Cameron directory keeps district attorney on an official county host", any(row["slug"] == "tx-cameron-district-attorney" and "cameroncountytx.gov" in row["source_url"] for row in directory))
    check("Cameron Commissioners Court lists the county judge and precincts 1-4", {row["slug"] for row in court} == {
        "tx-cameron-county-judge", "tx-cameron-commissioner-1", "tx-cameron-commissioner-2",
        "tx-cameron-commissioner-3", "tx-cameron-commissioner-4",
    })
    check("Brownsville commission lists the mayor, at-large seats, and districts 1-4", len(city) == 7)
    check("Brownsville parser keeps published District 4 and At-Large B seats", {row["slug"] for row in city} >= {"tx-brownsville-district-4", "tx-brownsville-at-large-b"})
    snapshot, profiles, claims = cameron_brownsville_build()
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include Brownsville and Cameron offices", "tx-brownsville-mayor" in published and "tx-brownsville-district-4" in published and "tx-cameron-county-judge" in published and "tx-cameron-sheriff" in published)
    check("Cameron County / Brownsville publishes the expected 19 local officials", snapshot["official_count"] == 19 and not snapshot["skipped"], str(snapshot.get("skipped")))
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "@" not in blob)
    check("published snapshot has no street address", "Monroe" not in blob and "Elizabeth" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "544-0830" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
        check("published Brownsville claims stay on the canonical city host", "civicplus.com" not in claim["source_url"])
        check("published claims stay off unofficial district attorney hosts", "cameroncountyda.com" not in claim["source_url"])
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-brownsville-") or profiles[0]["person"]["slug"].startswith("tx-cameron-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48061", "4810768"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48061"]["kind"] == "county" and jurisdictions["48061"]["lookup_url"].startswith("https://www.cameroncountytx.gov/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4810768"]["kind"] == "place" and jurisdictions["4810768"]["offices"][0]["url"] == "https://www.brownsvilletx.gov/2458/Elections-Resources")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))
    city_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-brownsville-mayor")
    county_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-cameron-county-judge")
    check("Brownsville official links stay on Brownsville hosts", "cameroncountytx.gov" not in json.dumps(city_row.get("offices") or []) and "cameroncountytx.gov" not in (city_row.get("lookup_url") or ""))
    check("Cameron official lookup stays on Cameron hosts", (county_row.get("lookup_url") or "").startswith("https://www.cameroncountytx.gov/"))
    da_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-cameron-district-attorney")
    check("Cameron district attorney source stays on an official county host", "cameroncountytx.gov" in (da_row.get("source_url") or ""))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = cameron_brownsville_build()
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
    williamson, williamson_profiles, williamson_claims = williamson_round_rock_build()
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
        (williamson, williamson_profiles, williamson_claims),
        (snapshot, profiles, claims),
    )
    check("merge keeps all twenty-six jurisdiction FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000", "48029", "4865000", "48141", "4824000", "48085", "4858016", "48121", "4819972", "48215", "4845384", "48157", "4870808", "48339", "4816432", "48491", "4863500", "48061", "4810768"})
    check("merge keeps officials from all thirteen Texas local snapshots", merged["official_count"] == houston["official_count"] + austin["official_count"] + fortworth["official_count"] + dallas["official_count"] + sanantonio["official_count"] + elpaso["official_count"] + collin["official_count"] + denton["official_count"] + hidalgo["official_count"] + fortbend["official_count"] + montgomery["official_count"] + williamson["official_count"] + snapshot["official_count"])
    check("combined snapshot has no single-metro pilot label", "pilot" not in merged)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "956-555-0100"}))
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
        "source_url": "http://www.cameroncountytx.gov/elections/",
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
            "--cameron-elected-html", str(FIXTURES / "cameron-elected.html"),
            "--cameron-directory-html", str(FIXTURES / "cameron-directory.html"),
            "--cameron-court-html", str(FIXTURES / "cameron-court.html"),
            "--cameron-da-html", str(FIXTURES / "cameron-da.html"),
            "--brownsville-commission-html", str(FIXTURES / "brownsville-commission.html"),
            "--brownsville-mayor-html", str(FIXTURES / "brownsville-mayor.html"),
        ])
        check("offline Cameron / Brownsville main does not call fetch_text", calls == [])
        check("offline Cameron / Brownsville main still builds from local HTML", snapshot and snapshot.get("official_count") == 19)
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
    print("local_cameron_brownsville tests passed")
