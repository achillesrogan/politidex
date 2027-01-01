"""Offline tests for Texas Wave 4D local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_abilene as AB
import local_college_station as CS
import local_gregg as GG
import local_hunt as HU
import local_mesquite as MQ
import local_midland_city as MD
import local_randall as RD
import local_registry as R
import local_rockwall as RW
import local_taylor as TY
import local_texas as T
import local_waco as WA
from test_local_wave4c import (
    amarillo_build,
    comal_build,
    ector_build,
    grayson_build,
    guadalupe_build,
    kaufman_build,
    killeen_build,
    parker_build,
)
from test_local_wave4b import (
    ellis_build,
    frisco_build,
    garland_build,
    grand_prairie_build,
    jefferson_build,
    lubbock_city_build,
    mclennan_build,
    smith_build,
)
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
WHEN = "2026-12-31T00:00:00+00:00"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _read(folder, name):
    return (FIX / folder / name).read_text(encoding="utf-8")


def _pages(folder, names):
    return {name: _read(folder, name) for name in names}


def randall_build():
    return RD.build(_pages("local_randall", ["randall-court.html"]), {}, retrieved_at=WHEN)


def mesquite_build():
    return MQ.build(_pages("local_mesquite", ["mesquite-council.html"]), {}, retrieved_at=WHEN)


def taylor_build():
    return TY.build(_pages("local_taylor", ["taylor-court.html"]), {}, retrieved_at=WHEN)


def waco_build():
    return WA.build(_pages("local_waco", ["waco-council.html"]), {}, retrieved_at=WHEN)


def midland_city_build():
    return MD.build(_pages("local_midland_city", ["midland-city-council.html"]), {}, retrieved_at=WHEN)


def rockwall_build():
    return RW.build(_pages("local_rockwall", ["rockwall-judge.html", "rockwall-precinct-1.html", "rockwall-precinct-2.html", "rockwall-precinct-3.html", "rockwall-precinct-4.html"]), {}, retrieved_at=WHEN)


def abilene_build():
    return AB.build(_pages("local_abilene", ["abilene-council.html"]), {}, retrieved_at=WHEN)


def college_station_build():
    return CS.build(_pages("local_college_station", ["college-station-council.html"]), {}, retrieved_at=WHEN)


def gregg_build():
    return GG.build(_pages("local_gregg", ["gregg-judge.html", "gregg-precinct-1.html", "gregg-precinct-2.html", "gregg-precinct-3.html", "gregg-precinct-4.html"]), {}, retrieved_at=WHEN)


def hunt_build():
    return HU.build(_pages("local_hunt", ["hunt-judge.html", "hunt-precinct-1.html", "hunt-precinct-2.html", "hunt-precinct-3.html", "hunt-precinct-4.html"]), {}, retrieved_at=WHEN)


def _assert_clean(label, snapshot, profiles, claims, count, fips):
    check(f"{label} publishes the expected {count} local officials", snapshot["official_count"] == count and not snapshot["skipped"], str(snapshot.get("skipped")))
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check(f"{label} published snapshot has no email", "@" not in blob)
    check(f"{label} zero PII helper agrees", not R.contains_pii(snapshot) and not R.contains_pii(profiles) and not R.contains_pii(claims))
    check(f"{label} snapshot carries expected FIPS", set(snapshot["jurisdictions"]) == set(fips))
    check(f"{label} omits names that appear only inside HTML comments", "Commented" not in blob)
    for claim in claims.values():
        check(f"{label} claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check(f"{label} claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))


def test_hosts_and_rosters():
    print("hosts and rosters")
    check("Randall host is allowlisted over https", E.official_local_host("https://www.randallcounty.gov/222/Commissioners-Court"))
    check("Mesquite host is allowlisted over https", E.official_local_host("https://www.cityofmesquite.com/131/City-Council"))
    check("Taylor host is allowlisted over https", E.official_local_host("https://taylorcounty.texas.gov/617/Taylor-County-Commissioners-Court"))
    check("Waco host is allowlisted over https", E.official_local_host("https://www.waco-texas.com/Government/City-Council"))
    check("Midland host is allowlisted over https", E.official_local_host("https://www.midlandtexas.gov/238/Mayor-City-Council"))
    check("Rockwall host is allowlisted over https", E.official_local_host("https://www.rockwallcountytexas.com/100/County-Judge"))
    check("Abilene host is allowlisted over https", E.official_local_host("https://www.abilenetx.gov/CityCouncil"))
    check("College Station host is allowlisted over https", E.official_local_host("https://www.cstx.gov/your-government/city-council/"))
    check("Gregg host is allowlisted over https", E.official_local_host("https://www.co.gregg.tx.us/government/county-judge"))
    check("Hunt host is allowlisted over https", E.official_local_host("https://www.huntcounty.net/page/countyjudge"))
    check("non-official Wave 4D hosts rejected", not E.official_local_host("https://randallcounty.org/") and not E.official_local_host("http://www.cityofmesquite.com/"))
    builds = [
        ("Randall County", randall_build(), 5, ["48381"]),
        ("Mesquite", mesquite_build(), 7, ["4847892"]),
        ("Taylor County", taylor_build(), 5, ["48441"]),
        ("Waco", waco_build(), 6, ["4876000"]),
        ("Midland", midland_city_build(), 7, ["4848072"]),
        ("Rockwall County", rockwall_build(), 5, ["48397"]),
        ("Abilene", abilene_build(), 7, ["4801000"]),
        ("College Station", college_station_build(), 7, ["4815976"]),
        ("Gregg County", gregg_build(), 5, ["48183"]),
        ("Hunt County", hunt_build(), 5, ["48231"]),
    ]
    for label, built, count, fips in builds:
        _assert_clean(label, built[0], built[1], built[2], count, fips)
    commented = RD.build({"randall-court.html": "<!-- <a href='/x'>Commented Judge</a>, County Judge -->" + _read("local_randall", "randall-court.html")}, {}, retrieved_at=WHEN)
    check("Randall parser ignores a County Judge name that appears only inside an HTML comment", all(row["name"] != "Commented Judge" for row in commented[0]["officials"]))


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
        kaufman_build(),
        comal_build(),
        amarillo_build(),
        guadalupe_build(),
        parker_build(),
        ector_build(),
        killeen_build(),
        grayson_build(),
        randall_build(),
        mesquite_build(),
        taylor_build(),
        waco_build(),
        midland_city_build(),
        rockwall_build(),
        abilene_build(),
        college_station_build(),
        gregg_build(),
        hunt_build(),
    ]
    merged, merged_profiles, merged_claims = T.merge_texas_snapshots(*builds)
    expected = {
        "48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000", "48029", "4865000",
        "48141", "4824000", "48085", "4858016", "48121", "4819972", "48215", "4845384", "48157", "4870808",
        "48339", "4816432", "48491", "4863500", "48061", "4810768",
        "48039", "48027", "4804000", "48303", "4817000", "48209", "48479", "4837000",
        "4845000", "48309", "48245", "48423", "4829000", "48139", "4827684", "4830464",
        "48257", "48091", "4803000", "48187", "48367", "48135", "4839148", "48181",
        "48381", "4847892", "48441", "4876000", "4848072", "48397", "4801000", "4815976", "48183", "48231",
    }
    check("merge keeps all sixty jurisdiction FIPS keys", set(merged["jurisdictions"]) >= expected)
    check("merge keeps officials from all Wave 4D Texas local snapshots", merged["official_count"] == sum(item[0]["official_count"] for item in builds))
    try:
        R.assert_publishable(merged, merged_profiles, merged_claims)
        check("merged publishable guard accepts registered official hosts", True)
    except SystemExit as exc:
        check("merged publishable guard accepts registered official hosts", False, str(exc))


def _offline_main(module, expected):
    calls = []

    def boom(url):
        calls.append(url)
        raise AssertionError(f"offline main fetched {url}")

    original_fetch = module.fetch_text
    original_write = module.write_local_outputs
    module.fetch_text = boom
    module.write_local_outputs = lambda snapshot, profiles, claims: snapshot
    try:
        snapshot = module.main([])
        check(f"offline {module.__name__} main does not call fetch_text", calls == [])
        check(f"offline {module.__name__} main still builds from local HTML", snapshot and snapshot.get("official_count") == expected)
    finally:
        module.fetch_text = original_fetch
        module.write_local_outputs = original_write


def test_offline_mains_skip_fetches():
    print("offline main")
    # Wrapper mains require HTML paths unless --download is set. Fixture builds above
    # already prove the parsers. This check proves fetch_text is unused without --download.
    for module, argv, expected in [
        (RD, ["--randall-court-html", str(FIX / "local_randall" / "randall-court.html")], 5),
        (MQ, ["--mesquite-council-html", str(FIX / "local_mesquite" / "mesquite-council.html")], 7),
        (TY, ["--taylor-court-html", str(FIX / "local_taylor" / "taylor-court.html")], 5),
        (WA, ["--waco-council-html", str(FIX / "local_waco" / "waco-council.html")], 6),
        (MD, ["--midland-city-council-html", str(FIX / "local_midland_city" / "midland-city-council.html")], 7),
        (AB, ["--abilene-council-html", str(FIX / "local_abilene" / "abilene-council.html")], 7),
        (CS, ["--college-station-council-html", str(FIX / "local_college_station" / "college-station-council.html")], 7),
    ]:
        calls = []

        def boom(url, calls=calls):
            calls.append(url)
            raise AssertionError(f"offline main fetched {url}")

        import local_wave4d as W
        original_fetch = W.fetch_text
        original_write = W.write_local_outputs
        W.fetch_text = boom
        W.write_local_outputs = lambda snapshot, profiles, claims: snapshot
        try:
            snapshot = module.main(argv)
            check(f"offline {module.__name__} main does not call fetch_text", calls == [])
            check(f"offline {module.__name__} main still builds from local HTML", snapshot and snapshot.get("official_count") == expected)
        finally:
            W.fetch_text = original_fetch
            W.write_local_outputs = original_write
    for module, prefix, folder, count in [
        (RW, "rockwall", "local_rockwall", 5),
        (GG, "gregg", "local_gregg", 5),
        (HU, "hunt", "local_hunt", 5),
    ]:
        argv = [f"--{prefix}-judge-html", str(FIX / folder / f"{prefix}-judge.html")]
        for number in range(1, 5):
            argv.extend([f"--{prefix}-precinct-{number}-html", str(FIX / folder / f"{prefix}-precinct-{number}.html")])
        calls = []

        def boom(url, calls=calls):
            calls.append(url)
            raise AssertionError(f"offline main fetched {url}")

        import local_wave4d as W
        original_fetch = W.fetch_text
        original_write = W.write_local_outputs
        W.fetch_text = boom
        W.write_local_outputs = lambda snapshot, profiles, claims: snapshot
        try:
            snapshot = module.main(argv)
            check(f"offline {module.__name__} main does not call fetch_text", calls == [])
            check(f"offline {module.__name__} main still builds from local HTML", snapshot and snapshot.get("official_count") == count)
        finally:
            W.fetch_text = original_fetch
            W.write_local_outputs = original_write


def test_rollout_order_file():
    print("rollout order")
    doc = json.loads((Path(__file__).resolve().parent / "tx_local_rollout_order.json").read_text())
    rows = doc.get("jurisdictions") or []
    check("rollout order lists remaining uncovered jurisdictions", doc.get("remaining_count") == len(rows) and len(rows) > 100)
    check("rollout order starts with the next uncovered county", rows[0]["fips"] == "48167" and rows[0]["kind"] == "county")
    covered = {"48381", "4847892", "48441", "4876000", "4848072", "48397", "4801000", "4815976", "48183", "48231"}
    check("rollout order omits Wave 4D FIPS", covered.isdisjoint({row["fips"] for row in rows}))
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
    print("local_wave4d tests passed")
