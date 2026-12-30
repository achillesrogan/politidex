"""Offline tests for Texas Wave 4B local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_ellis as EL
import local_frisco as FR
import local_garland as GA
import local_grand_prairie as GP
import local_jefferson as JE
import local_lubbock_city as LC
import local_mclennan as MC
import local_registry as R
import local_smith as SM
import local_texas as T
from test_local_wave4a import (
    arlington_build,
    bell_build,
    brazoria_build,
    corpus_build,
    hays_build,
    irving_build,
    lubbock_build,
    webb_build,
)
from test_local_austin_travis import austin_travis_build
from test_local_cameron_brownsville import cameron_brownsville_build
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
import local_houston_harris as H

failures = []
FIX = Path(__file__).resolve().parent / "fixtures"
WHEN = "2026-12-30T00:00:00+00:00"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _read(folder, name):
    return (FIX / folder / name).read_text(encoding="utf-8")


def lubbock_city_build():
    return LC.build(
        _read("local_lubbock_city", "lubbock-mayor.html"),
        _read("local_lubbock_city", "lubbock-council.html"),
        {},
        retrieved_at=WHEN,
    )


def mclennan_build():
    return MC.build({
        "county-judge": _read("local_mclennan", "mclennan-judge.html"),
        "commissioner-1": _read("local_mclennan", "mclennan-precinct-1.html"),
        "commissioner-2": _read("local_mclennan", "mclennan-precinct-2.html"),
        "commissioner-3": _read("local_mclennan", "mclennan-precinct-3.html"),
        "commissioner-4": _read("local_mclennan", "mclennan-precinct-4.html"),
        "county-clerk": _read("local_mclennan", "mclennan-clerk.html"),
        "sheriff": _read("local_mclennan", "mclennan-sheriff.html"),
        "treasurer": _read("local_mclennan", "mclennan-treasurer.html"),
        "district-clerk": _read("local_mclennan", "mclennan-dc.html"),
    }, {}, retrieved_at=WHEN)


def jefferson_build():
    return JE.build({
        "county-judge": _read("local_jefferson", "jefferson-judge.html"),
        "commissioner-1": _read("local_jefferson", "jefferson-precinct-1.html"),
        "commissioner-2": _read("local_jefferson", "jefferson-precinct-2.html"),
        "commissioner-3": _read("local_jefferson", "jefferson-precinct-3.html"),
        "commissioner-4": _read("local_jefferson", "jefferson-precinct-4.html"),
    }, {}, retrieved_at=WHEN)


def smith_build():
    return SM.build({
        "county-judge": _read("local_smith", "smith-judge.html"),
        "commissioner-1": _read("local_smith", "smith-precinct-1.html"),
        "commissioner-2": _read("local_smith", "smith-precinct-2.html"),
        "commissioner-3": _read("local_smith", "smith-precinct-3.html"),
        "commissioner-4": _read("local_smith", "smith-precinct-4.html"),
        "county-clerk": _read("local_smith", "smith-clerk.html"),
        "district-clerk": _read("local_smith", "smith-dc.html"),
        "district-attorney": _read("local_smith", "smith-da.html"),
        "tax-assessor-collector": _read("local_smith", "smith-tax.html"),
        "treasurer": _read("local_smith", "smith-treasurer.html"),
    }, {}, retrieved_at=WHEN)


def garland_build():
    return GA.build(_read("local_garland", "garland-council.html"), {}, retrieved_at=WHEN)


def ellis_build():
    return EL.build(
        _read("local_ellis", "ellis-judge.html"),
        _read("local_ellis", "ellis-directory.html"),
        {},
        retrieved_at=WHEN,
    )


def frisco_build():
    return FR.build(_read("local_frisco", "frisco-council.html"), {}, retrieved_at=WHEN)


def grand_prairie_build():
    return GP.build(_read("local_grand_prairie", "grand-prairie-council.html"), {}, retrieved_at=WHEN)


def _assert_clean(label, snapshot, profiles, claims, count, fips):
    check(f"{label} publishes the expected {count} local officials", snapshot["official_count"] == count and not snapshot["skipped"], str(snapshot.get("skipped")))
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check(f"{label} published snapshot has no email", "hidden.person" not in blob and "@" not in blob)
    check(f"{label} published snapshot has no phone", "555-0100" not in blob)
    check(f"{label} zero PII helper agrees", not R.contains_pii(snapshot) and not R.contains_pii(profiles))
    check(f"{label} snapshot carries expected FIPS", set(snapshot.get("jurisdictions") or {}) == set(fips))
    for claim in claims.values():
        check(f"{label} claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check(f"{label} claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))


def test_hosts_and_rosters():
    print("hosts and rosters")
    check("Lubbock city host is allowlisted over https", E.official_local_host("https://ci.lubbock.tx.us/835/City-Council"))
    check("Lubbock city CivicPlus fallback host is allowlisted over https", E.official_local_host("https://tx-lubbock.civicplus.com/835/City-Council"))
    check("McLennan host is allowlisted over https", E.official_local_host("https://www.mclennan.gov/534/County-Judge"))
    check("McLennan CivicPlus fallback host is allowlisted over https", E.official_local_host("https://tx-mclennancounty.civicplus.com/534/County-Judge"))
    check("Jefferson host is allowlisted over https", E.official_local_host("https://jeffersoncountytx.gov/CommPrt1/main.html"))
    check("Smith host is allowlisted over https", E.official_local_host("https://www.smith-county.com/284/County-Judge"))
    check("Garland host is allowlisted over https", E.official_local_host("https://www.garlandtx.gov/758/City-Council"))
    check("Ellis host is allowlisted over https", E.official_local_host("https://www.elliscountytx.gov/128/County-Judge"))
    check("unused Jefferson alias is no longer allowlisted", "jeffcotx.us" not in E.LOCAL_HOSTS)
    check("redirecting Ellis alias is no longer allowlisted", "co.ellis.tx.us" not in E.LOCAL_HOSTS)
    check("Frisco host is allowlisted over https", E.official_local_host("https://www.friscotexas.gov/585/City-Council"))
    check("Grand Prairie host is allowlisted over https", E.official_local_host("https://www.gptx.org/Government/Mayor-and-City-Council"))
    check("unused Irving alias is no longer allowlisted", "cityofirving.org" not in E.LOCAL_HOSTS)
    check("non-official Wave 4B hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.garlandtx.gov/") and not E.official_local_host("https://lubbock.com/") and not E.official_local_host("https://mclennan.com/") and not E.official_local_host("https://jeffersoncounty.com/") and not E.official_local_host("https://smithcounty.org/") and not E.official_local_host("https://garland.com/") and not E.official_local_host("https://elliscounty.com/") and not E.official_local_host("https://frisco.com/") and not E.official_local_host("https://grandprairie.com/"))
    check("Wave 4B slug conventions are collision-free", LC.lubbock_slug("mayor") == "tx-lubbock-mayor" and MC.mclennan_slug("county-judge") == "tx-mclennan-county-judge" and JE.jefferson_slug("commissioner-1") == "tx-jefferson-commissioner-1" and SM.smith_slug("county-judge") == "tx-smith-county-judge" and GA.garland_slug("district-8") == "tx-garland-district-8" and EL.ellis_slug("county-judge") == "tx-ellis-county-judge" and FR.frisco_slug("place-1") == "tx-frisco-place-1" and GP.grand_prairie_slug("at-large-2") == "tx-grand-prairie-at-large-2")
    check("Lubbock CivicPlus URLs stay fetchable while published hosts stay official", LC._civicplus_fallback(LC.LUBBOCK_COUNCIL) == "https://tx-lubbock.civicplus.com/835/City-Council")
    check("McLennan CivicPlus URLs stay fetchable while published hosts stay official", MC._civicplus_fallback(MC.MCLENNAN_JUDGE) == "https://tx-mclennancounty.civicplus.com/534/County-Judge")
    lubbock, lubbock_profiles, lubbock_claims = lubbock_city_build()
    mclennan, mclennan_profiles, mclennan_claims = mclennan_build()
    jefferson, jefferson_profiles, jefferson_claims = jefferson_build()
    smith, smith_profiles, smith_claims = smith_build()
    garland, garland_profiles, garland_claims = garland_build()
    ellis, ellis_profiles, ellis_claims = ellis_build()
    frisco, frisco_profiles, frisco_claims = frisco_build()
    grand_prairie, grand_prairie_profiles, grand_prairie_claims = grand_prairie_build()
    _assert_clean("Lubbock city", lubbock, lubbock_profiles, lubbock_claims, 7, ["4845000"])
    _assert_clean("McLennan County", mclennan, mclennan_profiles, mclennan_claims, 9, ["48309"])
    _assert_clean("Jefferson County", jefferson, jefferson_profiles, jefferson_claims, 5, ["48245"])
    _assert_clean("Smith County", smith, smith_profiles, smith_claims, 10, ["48423"])
    _assert_clean("Garland", garland, garland_profiles, garland_claims, 9, ["4829000"])
    _assert_clean("Ellis County", ellis, ellis_profiles, ellis_claims, 11, ["48139"])
    _assert_clean("Frisco", frisco, frisco_profiles, frisco_claims, 7, ["4827684"])
    _assert_clean("Grand Prairie", grand_prairie, grand_prairie_profiles, grand_prairie_claims, 9, ["4830464"])
    names = [row["name"] for row in lubbock["officials"] + mclennan["officials"] + jefferson["officials"] + smith["officials"] + garland["officials"] + ellis["officials"] + frisco["officials"] + grand_prairie["officials"]]
    check("Wave 4B names stay free of office titles and contact labels", all("District" not in name and "Phone" not in name and "Email" not in name and "More Information" not in name for name in names))
    grand_prairie_at_large = [row["office"] for row in grand_prairie["officials"] if row["slug"].startswith("tx-grand-prairie-at-large-")]
    check("Grand Prairie at-large seats use the official At Large label", grand_prairie_at_large == ["Grand Prairie City Council, At Large", "Grand Prairie City Council, At Large"])
    commented = JE.parse_jefferson_precinct(_read("local_jefferson", "jefferson-court.html"), 1)
    check("HTML comment names are not extracted", commented == "")
    precinct_one = next(row for row in jefferson["officials"] if row["slug"] == "tx-jefferson-commissioner-1")
    check("Jefferson Precinct 1 comes from the precinct page", precinct_one["name"] == "Brandon Willis" and precinct_one["source_url"] == JE.JEFFERSON_PRECINCT_URLS[1])
    check("Jefferson Precinct 1 ignores the commented court-page name", "Commented Precinct One" not in json.dumps(jefferson) and "Eddie Arnold" not in json.dumps(jefferson))
    precinct_four = next(row for row in jefferson["officials"] if row["slug"] == "tx-jefferson-commissioner-4")
    check("Jefferson Precinct 4 keeps the official nickname quotes", precinct_four["name"] == 'Everette "Bo" Alfred')
    mclennan_two = next(row for row in mclennan["officials"] if row["slug"] == "tx-mclennan-commissioner-2")
    check("McLennan Precinct 2 keeps the official nickname quotes", mclennan_two["name"] == 'Donis "D.L." Wilson')


def test_registry_merge_and_guards():
    print("registry merge")
    builds = [
        H.build(HARRIS_HTML, MAYOR_HTML, CONTROLLER_HTML, COUNCIL_HTML, {}, retrieved_at="2026-12-26T00:00:00+00:00"),
        austin_travis_build(),
        fortworth_tarrant_build(),
        dallas_build(),
        sanantonio_bexar_build(),
        elpaso_build(),
        collin_plano_build(),
        denton_build(),
        hidalgo_mcallen_build(),
        fort_bend_sugar_land_build(),
        montgomery_conroe_build(),
        williamson_round_rock_build(),
        cameron_brownsville_build(),
        brazoria_build(),
        bell_build(),
        arlington_build(),
        lubbock_build(),
        corpus_build(),
        hays_build(),
        webb_build(),
        irving_build(),
        lubbock_city_build(),
        mclennan_build(),
        jefferson_build(),
        smith_build(),
        garland_build(),
        ellis_build(),
        frisco_build(),
        grand_prairie_build(),
    ]
    merged, merged_profiles, merged_claims = T.merge_texas_snapshots(*builds)
    expected = {
        "48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000", "48029", "4865000",
        "48141", "4824000", "48085", "4858016", "48121", "4819972", "48215", "4845384", "48157", "4870808",
        "48339", "4816432", "48491", "4863500", "48061", "4810768",
        "48039", "48027", "4804000", "48303", "4817000", "48209", "48479", "4837000",
        "4845000", "48309", "48245", "48423", "4829000", "48139", "4827684", "4830464",
    }
    check("merge keeps all forty-two jurisdiction FIPS keys", set(merged["jurisdictions"]) >= expected)
    check("merge keeps officials from all Wave 4B Texas local snapshots", merged["official_count"] == sum(item[0]["official_count"] for item in builds))
    try:
        R.assert_publishable(merged, merged_profiles, merged_claims)
        blocked = False
    except SystemExit:
        blocked = True
    check("merged publishable guard accepts registered official hosts", blocked is False)


def _offline_main(module, argv, expected):
    calls = []

    def boom(url):
        calls.append(url)
        raise AssertionError(f"offline main fetched {url}")

    original_fetch = module.fetch_text
    original_write = module.write_local_outputs
    module.fetch_text = boom
    module.write_local_outputs = lambda snapshot, profiles, claims: snapshot
    try:
        snapshot = module.main(argv)
        check(f"offline {module.__name__} main does not call fetch_text", calls == [])
        check(f"offline {module.__name__} main still builds from local HTML", snapshot and snapshot.get("official_count") == expected)
    finally:
        module.fetch_text = original_fetch
        module.write_local_outputs = original_write


def test_offline_mains_skip_fetches():
    print("offline main")
    _offline_main(LC, [
        "--lubbock-mayor-html", str(FIX / "local_lubbock_city" / "lubbock-mayor.html"),
        "--lubbock-council-html", str(FIX / "local_lubbock_city" / "lubbock-council.html"),
    ], 7)
    _offline_main(MC, [
        "--mclennan-judge-html", str(FIX / "local_mclennan" / "mclennan-judge.html"),
        "--mclennan-precinct-1-html", str(FIX / "local_mclennan" / "mclennan-precinct-1.html"),
        "--mclennan-precinct-2-html", str(FIX / "local_mclennan" / "mclennan-precinct-2.html"),
        "--mclennan-precinct-3-html", str(FIX / "local_mclennan" / "mclennan-precinct-3.html"),
        "--mclennan-precinct-4-html", str(FIX / "local_mclennan" / "mclennan-precinct-4.html"),
        "--mclennan-clerk-html", str(FIX / "local_mclennan" / "mclennan-clerk.html"),
        "--mclennan-sheriff-html", str(FIX / "local_mclennan" / "mclennan-sheriff.html"),
        "--mclennan-treasurer-html", str(FIX / "local_mclennan" / "mclennan-treasurer.html"),
        "--mclennan-dc-html", str(FIX / "local_mclennan" / "mclennan-dc.html"),
    ], 9)
    _offline_main(JE, [
        "--jefferson-judge-html", str(FIX / "local_jefferson" / "jefferson-judge.html"),
        "--jefferson-precinct-1-html", str(FIX / "local_jefferson" / "jefferson-precinct-1.html"),
        "--jefferson-precinct-2-html", str(FIX / "local_jefferson" / "jefferson-precinct-2.html"),
        "--jefferson-precinct-3-html", str(FIX / "local_jefferson" / "jefferson-precinct-3.html"),
        "--jefferson-precinct-4-html", str(FIX / "local_jefferson" / "jefferson-precinct-4.html"),
    ], 5)
    _offline_main(SM, [
        "--smith-judge-html", str(FIX / "local_smith" / "smith-judge.html"),
        "--smith-precinct-1-html", str(FIX / "local_smith" / "smith-precinct-1.html"),
        "--smith-precinct-2-html", str(FIX / "local_smith" / "smith-precinct-2.html"),
        "--smith-precinct-3-html", str(FIX / "local_smith" / "smith-precinct-3.html"),
        "--smith-precinct-4-html", str(FIX / "local_smith" / "smith-precinct-4.html"),
        "--smith-clerk-html", str(FIX / "local_smith" / "smith-clerk.html"),
        "--smith-dc-html", str(FIX / "local_smith" / "smith-dc.html"),
        "--smith-da-html", str(FIX / "local_smith" / "smith-da.html"),
        "--smith-tax-html", str(FIX / "local_smith" / "smith-tax.html"),
        "--smith-treasurer-html", str(FIX / "local_smith" / "smith-treasurer.html"),
    ], 10)
    _offline_main(GA, ["--garland-council-html", str(FIX / "local_garland" / "garland-council.html")], 9)
    _offline_main(EL, [
        "--ellis-judge-html", str(FIX / "local_ellis" / "ellis-judge.html"),
        "--ellis-directory-html", str(FIX / "local_ellis" / "ellis-directory.html"),
    ], 11)
    _offline_main(FR, ["--frisco-council-html", str(FIX / "local_frisco" / "frisco-council.html")], 7)
    _offline_main(GP, ["--grand-prairie-council-html", str(FIX / "local_grand_prairie" / "grand-prairie-council.html")], 9)


def test_rollout_order_file():
    print("rollout order")
    doc = json.loads((Path(__file__).resolve().parent / "tx_local_rollout_order.json").read_text())
    rows = doc.get("jurisdictions") or []
    check("rollout order lists remaining uncovered jurisdictions", doc.get("remaining_count") == len(rows) and len(rows) > 100)
    check("rollout order starts with the next uncovered county", rows[0]["fips"] == "48167" and rows[0]["kind"] == "county")
    covered = {"4845000", "48309", "48245", "48423", "4829000", "48139", "4827684", "4830464"}
    check("rollout order omits Wave 4B FIPS", covered.isdisjoint({row["fips"] for row in rows}))
    pops = [row["population"] for row in rows]
    check("rollout order is strictly population-sorted", pops == sorted(pops, reverse=True))
    check("rollout FIPS are county or place Census keys", all((row["kind"] == "county" and len(row["fips"]) == 5) or (row["kind"] == "place" and len(row["fips"]) == 7) for row in rows))


if __name__ == "__main__":
    test_hosts_and_rosters()
    test_registry_merge_and_guards()
    test_offline_mains_skip_fetches()
    test_rollout_order_file()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("local_wave4b tests passed")
