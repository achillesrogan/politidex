"""Offline tests for Texas Wave 4C local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_amarillo as AM
import local_comal as CO
import local_ector as EC
import local_grayson as GR
import local_guadalupe as GU
import local_kaufman as KA
import local_killeen as KI
import local_parker as PA
import local_registry as R
import local_texas as T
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
WHEN = "2026-12-30T00:00:00+00:00"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _read(folder, name):
    return (FIX / folder / name).read_text(encoding="utf-8")


def _county_pages(slug):
    return {
        "county-judge": _read(f"local_{slug}", f"{slug}-judge.html"),
        "commissioner-1": _read(f"local_{slug}", f"{slug}-precinct-1.html"),
        "commissioner-2": _read(f"local_{slug}", f"{slug}-precinct-2.html"),
        "commissioner-3": _read(f"local_{slug}", f"{slug}-precinct-3.html"),
        "commissioner-4": _read(f"local_{slug}", f"{slug}-precinct-4.html"),
    }


def kaufman_build():
    return KA.build(_county_pages("kaufman"), {}, retrieved_at=WHEN)


def comal_build():
    return CO.build(_county_pages("comal"), {}, retrieved_at=WHEN)


def parker_build():
    return PA.build(_county_pages("parker"), {}, retrieved_at=WHEN)


def guadalupe_build():
    return GU.build(_county_pages("guadalupe"), {}, retrieved_at=WHEN)


def ector_build():
    return EC.build(_read("local_ector", "ector-court.html"), {}, retrieved_at=WHEN)


def grayson_build():
    return GR.build(_read("local_grayson", "grayson-officials.html"), {}, retrieved_at=WHEN)


def amarillo_build():
    return AM.build(_read("local_amarillo", "amarillo-council.html"), {}, retrieved_at=WHEN)


def killeen_build():
    return KI.build(_read("local_killeen", "killeen-council.html"), {}, retrieved_at=WHEN)


def _assert_clean(label, snapshot, profiles, claims, count, fips):
    check(f"{label} publishes the expected {count} local officials", snapshot["official_count"] == count and not snapshot["skipped"], str(snapshot.get("skipped")))
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check(f"{label} published snapshot has no email", "@" not in blob)
    check(f"{label} published snapshot has no phone", "555-0100" not in blob and "806-" not in blob)
    check(f"{label} zero PII helper agrees", not R.contains_pii(snapshot) and not R.contains_pii(profiles) and not R.contains_pii(claims))
    check(f"{label} snapshot carries expected FIPS", set(snapshot["jurisdictions"]) == set(fips))
    check(f"{label} omits names that appear only inside HTML comments", "Commented" not in blob)
    for claim in claims.values():
        check(f"{label} claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check(f"{label} claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))


def test_hosts_and_rosters():
    print("hosts and rosters")
    check("Kaufman host is allowlisted over https", E.official_local_host("https://www.kaufmancounty.net/directory.aspx?did=99"))
    check("Comal host is allowlisted over https", E.official_local_host("https://www.comalcounty.gov/directory.aspx?did=103"))
    check("Amarillo host is allowlisted over https", E.official_local_host("https://www.amarillo.gov/mayor-council-members/"))
    check("Guadalupe host is allowlisted over https", E.official_local_host("https://www.guadalupetx.gov/page/cojudge.home"))
    check("Parker host is allowlisted over https", E.official_local_host("https://www.parkercountytx.com/directory.aspx?did=37"))
    check("Ector host is allowlisted over https", E.official_local_host("https://www.co.ector.tx.us/directory.aspx?did=16"))
    check("Killeen host is allowlisted over https", E.official_local_host("https://www.killeentexas.gov/"))
    check("Grayson host is allowlisted over https", E.official_local_host("https://www.co.grayson.tx.us/page/co.officials"))
    check("non-official Wave 4C hosts rejected", not E.official_local_host("https://kaufmancounty.com/") and not E.official_local_host("https://amarillo.com/") and not E.official_local_host("http://www.killeentexas.gov/"))
    builds = [
        ("Kaufman County", kaufman_build(), 5, ["48257"]),
        ("Comal County", comal_build(), 5, ["48091"]),
        ("Amarillo", amarillo_build(), 5, ["4803000"]),
        ("Guadalupe County", guadalupe_build(), 5, ["48187"]),
        ("Parker County", parker_build(), 5, ["48367"]),
        ("Ector County", ector_build(), 5, ["48135"]),
        ("Killeen", killeen_build(), 8, ["4839148"]),
        ("Grayson County", grayson_build(), 5, ["48181"]),
    ]
    for label, built, count, fips in builds:
        _assert_clean(label, built[0], built[1], built[2], count, fips)
    guadalupe = builds[3][1][0]
    precinct_one = next(row for row in guadalupe["officials"] if row["slug"] == "tx-guadalupe-commissioner-1")
    check("Guadalupe Precinct 1 keeps the official nickname quotes", precinct_one["name"] == 'Jacqueline "Jackie" Ott')
    killeen = builds[6][1][0]
    at_large = [row["office"] for row in killeen["officials"] if row["slug"].startswith("tx-killeen-at-large-")]
    check("Killeen at-large seats use the official At Large label", at_large == ["Killeen City Council, At Large"] * 3)
    amarillo = builds[2][1][0]
    places = [row["office"] for row in amarillo["officials"] if row["slug"].startswith("tx-amarillo-place-")]
    check("Amarillo council seats use the official Place labels", places == [f"Amarillo City Council, Place {n}" for n in range(1, 5)])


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
    ]
    merged, merged_profiles, merged_claims = T.merge_texas_snapshots(*builds)
    expected = {
        "48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000", "48029", "4865000",
        "48141", "4824000", "48085", "4858016", "48121", "4819972", "48215", "4845384", "48157", "4870808",
        "48339", "4816432", "48491", "4863500", "48061", "4810768",
        "48039", "48027", "4804000", "48303", "4817000", "48209", "48479", "4837000",
        "4845000", "48309", "48245", "48423", "4829000", "48139", "4827684", "4830464",
        "48257", "48091", "4803000", "48187", "48367", "48135", "4839148", "48181",
    }
    check("merge keeps all fifty jurisdiction FIPS keys", set(merged["jurisdictions"]) >= expected)
    check("merge keeps officials from all Wave 4C Texas local snapshots", merged["official_count"] == sum(item[0]["official_count"] for item in builds))
    try:
        R.assert_publishable(merged, merged_profiles, merged_claims)
        check("merged publishable guard accepts registered official hosts", True)
    except SystemExit as exc:
        check("merged publishable guard accepts registered official hosts", False, str(exc))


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
    for slug, module in [("kaufman", KA), ("comal", CO), ("parker", PA), ("guadalupe", GU)]:
        _offline_main(module, [
            f"--{slug}-judge-html", str(FIX / f"local_{slug}" / f"{slug}-judge.html"),
            f"--{slug}-precinct-1-html", str(FIX / f"local_{slug}" / f"{slug}-precinct-1.html"),
            f"--{slug}-precinct-2-html", str(FIX / f"local_{slug}" / f"{slug}-precinct-2.html"),
            f"--{slug}-precinct-3-html", str(FIX / f"local_{slug}" / f"{slug}-precinct-3.html"),
            f"--{slug}-precinct-4-html", str(FIX / f"local_{slug}" / f"{slug}-precinct-4.html"),
        ], 5)
    _offline_main(EC, ["--ector-court-html", str(FIX / "local_ector" / "ector-court.html")], 5)
    _offline_main(GR, ["--grayson-officials-html", str(FIX / "local_grayson" / "grayson-officials.html")], 5)
    _offline_main(AM, ["--amarillo-council-html", str(FIX / "local_amarillo" / "amarillo-council.html")], 5)
    _offline_main(KI, ["--killeen-council-html", str(FIX / "local_killeen" / "killeen-council.html")], 8)


def test_rollout_order_file():
    print("rollout order")
    doc = json.loads((Path(__file__).resolve().parent / "tx_local_rollout_order.json").read_text())
    rows = doc.get("jurisdictions") or []
    check("rollout order lists remaining uncovered jurisdictions", doc.get("remaining_count") == len(rows) and len(rows) > 100)
    check("rollout order starts with the next uncovered county", rows[0]["fips"] == "48167" and rows[0]["kind"] == "county")
    covered = {"48257", "48091", "4803000", "48187", "48367", "48135", "4839148", "48181"}
    check("rollout order omits Wave 4C FIPS", covered.isdisjoint({row["fips"] for row in rows}))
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
    print("local_wave4c tests passed")
