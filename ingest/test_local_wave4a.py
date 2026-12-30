"""Offline tests for Texas Wave 4A local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_arlington as AR
import local_bell as BE
import local_brazoria as BR
import local_corpus_christi as CC
import local_hays as HA
import local_houston_harris as H
import local_irving as IR
import local_lubbock_county as LU
import local_registry as R
import local_texas as T
import local_webb as WE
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

failures = []
FIX = Path(__file__).resolve().parent / "fixtures"
WHEN = "2026-12-30T00:00:00+00:00"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _read(folder, name):
    return (FIX / folder / name).read_text(encoding="utf-8")


def brazoria_build():
    return BR.build(
        _read("local_brazoria", "brazoria-home.html"),
        _read("local_brazoria", "brazoria-court.html"),
        _read("local_brazoria", "brazoria-sheriff.html"),
        _read("local_brazoria", "brazoria-dc.html"),
        _read("local_brazoria", "brazoria-tax.html"),
        _read("local_brazoria", "brazoria-treasurer.html"),
        {},
        retrieved_at=WHEN,
    )


def bell_build():
    return BE.build(
        _read("local_bell", "bell-elected.html"),
        _read("local_bell", "bell-court.html"),
        {},
        retrieved_at=WHEN,
    )


def arlington_build():
    return AR.build(_read("local_arlington", "arlington-council.html"), {}, retrieved_at=WHEN)


def lubbock_build():
    return LU.build(
        _read("local_lubbock_county", "lubbock-court.html"),
        _read("local_lubbock_county", "lubbock-clerk.html"),
        _read("local_lubbock_county", "lubbock-dc.html"),
        _read("local_lubbock_county", "lubbock-da.html"),
        _read("local_lubbock_county", "lubbock-sheriff.html"),
        _read("local_lubbock_county", "lubbock-tax.html"),
        _read("local_lubbock_county", "lubbock-treasurer.html"),
        {},
        retrieved_at=WHEN,
    )


def corpus_build():
    return CC.build(
        _read("local_corpus_christi", "cc-council.html"),
        _read("local_corpus_christi", "cc-mayor.html"),
        {},
        retrieved_at=WHEN,
    )


def hays_build():
    return HA.build(_read("local_hays", "hays-elected.html"), {}, retrieved_at=WHEN)


def webb_build():
    return WE.build(_read("local_webb", "webb-home.html"), {}, retrieved_at=WHEN)


def irving_build():
    return IR.build(_read("local_irving", "irving-council.html"), {}, retrieved_at=WHEN)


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
    check("Brazoria host is allowlisted over https", E.official_local_host("https://www.brazoriacountytx.gov/"))
    check("Bell host is allowlisted over https", E.official_local_host("https://www.bellcountytx.com/about_us/elected_officials/index.php"))
    check("Arlington host is allowlisted over https", E.official_local_host("https://www.arlingtontx.gov/Government/City-Government/City-Council/City-Council-Members"))
    check("Lubbock County host is allowlisted over https", E.official_local_host("https://www.lubbockcounty.gov/government/commissioners_court/index.php"))
    check("Corpus Christi host is allowlisted over https", E.official_local_host("https://www.corpuschristitx.gov/our-government/mayor-and-council/council-members/"))
    check("Hays host is allowlisted over https", E.official_local_host("https://www.hayscountytx.gov/269/Federal-State-County-Elected-Officials"))
    check("Hays CivicPlus fallback host is allowlisted over https", E.official_local_host("https://tx-hayscounty.civicplus.com/269/Federal-State-County-Elected-Officials"))
    check("Webb host is allowlisted over https", E.official_local_host("https://www.webbcountytx.gov/"))
    check("Irving host is allowlisted over https", E.official_local_host("https://www.irvingtx.gov/mayor-council"))
    check("non-official Wave 4A hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.brazoriacountytx.gov/") and not E.official_local_host("https://brazoriacounty.com/") and not E.official_local_host("https://bellcounty.com/") and not E.official_local_host("https://arlington.com/") and not E.official_local_host("https://lubbockcounty.com/") and not E.official_local_host("https://corpuschristi.com/") and not E.official_local_host("https://hayscounty.com/") and not E.official_local_host("https://webbcounty.com/") and not E.official_local_host("https://irving.com/"))
    check("Wave 4A slug conventions are collision-free", BR.brazoria_slug("county-judge") == "tx-brazoria-county-judge" and AR.arlington_slug("district-8") == "tx-arlington-district-8" and LU.lubbock_slug("county-judge") == "tx-lubbock-county-county-judge" and IR.irving_slug("district-2") == "tx-irving-district-2")
    check("Hays CivicPlus URLs stay fetchable while published hosts stay official", HA._civicplus_fallback(HA.HAYS_ELECTED) == "https://tx-hayscounty.civicplus.com/269/Federal-State-County-Elected-Officials")
    brazoria, brazoria_profiles, brazoria_claims = brazoria_build()
    bell, bell_profiles, bell_claims = bell_build()
    arlington, arlington_profiles, arlington_claims = arlington_build()
    lubbock, lubbock_profiles, lubbock_claims = lubbock_build()
    corpus, corpus_profiles, corpus_claims = corpus_build()
    hays, hays_profiles, hays_claims = hays_build()
    webb, webb_profiles, webb_claims = webb_build()
    irving, irving_profiles, irving_claims = irving_build()
    _assert_clean("Brazoria County", brazoria, brazoria_profiles, brazoria_claims, 9, ["48039"])
    _assert_clean("Bell County", bell, bell_profiles, bell_claims, 12, ["48027"])
    _assert_clean("City of Arlington", arlington, arlington_profiles, arlington_claims, 9, ["4804000"])
    _assert_clean("Lubbock County", lubbock, lubbock_profiles, lubbock_claims, 11, ["48303"])
    _assert_clean("City of Corpus Christi", corpus, corpus_profiles, corpus_claims, 9, ["4817000"])
    _assert_clean("Hays County", hays, hays_profiles, hays_claims, 11, ["48209"])
    _assert_clean("Webb County", webb, webb_profiles, webb_claims, 5, ["48479"])
    _assert_clean("City of Irving", irving, irving_profiles, irving_claims, 9, ["4837000"])
    check("Bell parser ignores commissioner-elect listings", all("Elect" not in row["name"] for row in bell["officials"]))
    brazoria_judge = next(row for row in brazoria["officials"] if row["slug"] == "tx-brazoria-county-judge")
    arlington_mayor = next(row for row in arlington["officials"] if row["slug"] == "tx-arlington-mayor")
    check("Brazoria County Judge fixture matches the live official name", brazoria_judge["name"] == 'L.M. "Matt" Sebesta, Jr.')
    check("Arlington Mayor fixture matches the live official name", arlington_mayor["name"] == "Jim Ross")
    check("Arlington keeps at-large districts 6-8", {row["slug"] for row in arlington["officials"]} >= {"tx-arlington-district-6", "tx-arlington-district-8"})
    check("Corpus Christi keeps at-large and district seats", {row["slug"] for row in corpus["officials"]} >= {"tx-corpus-christi-mayor", "tx-corpus-christi-at-large-3", "tx-corpus-christi-district-5"})
    check("Irving keeps at-large districts 2 and 8", {row["slug"] for row in irving["officials"]} >= {"tx-irving-mayor", "tx-irving-district-2", "tx-irving-district-8"})
    check("Hays published claims stay on the canonical county host", all("civicplus.com" not in claim["source_url"] for claim in hays_claims.values()))


def test_registry_merge_and_guards():
    print("registry")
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
    ]
    merged, merged_profiles, merged_claims = T.merge_texas_snapshots(*builds)
    expected = {
        "48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000", "48029", "4865000",
        "48141", "4824000", "48085", "4858016", "48121", "4819972", "48215", "4845384", "48157", "4870808",
        "48339", "4816432", "48491", "4863500", "48061", "4810768",
        "48039", "48027", "4804000", "48303", "4817000", "48209", "48479", "4837000",
    }
    check("merge keeps all thirty-four jurisdiction FIPS keys", set(merged["jurisdictions"]) >= expected)
    check("merge keeps officials from all twenty-one Texas local snapshots", merged["official_count"] == sum(item[0]["official_count"] for item in builds))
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
    _offline_main(BR, [
        "--brazoria-home-html", str(FIX / "local_brazoria" / "brazoria-home.html"),
        "--brazoria-court-html", str(FIX / "local_brazoria" / "brazoria-court.html"),
        "--brazoria-sheriff-html", str(FIX / "local_brazoria" / "brazoria-sheriff.html"),
        "--brazoria-dc-html", str(FIX / "local_brazoria" / "brazoria-dc.html"),
        "--brazoria-tax-html", str(FIX / "local_brazoria" / "brazoria-tax.html"),
        "--brazoria-treasurer-html", str(FIX / "local_brazoria" / "brazoria-treasurer.html"),
    ], 9)
    _offline_main(BE, [
        "--bell-elected-html", str(FIX / "local_bell" / "bell-elected.html"),
        "--bell-court-html", str(FIX / "local_bell" / "bell-court.html"),
    ], 12)
    _offline_main(AR, ["--arlington-council-html", str(FIX / "local_arlington" / "arlington-council.html")], 9)
    _offline_main(LU, [
        "--lubbock-court-html", str(FIX / "local_lubbock_county" / "lubbock-court.html"),
        "--lubbock-clerk-html", str(FIX / "local_lubbock_county" / "lubbock-clerk.html"),
        "--lubbock-dc-html", str(FIX / "local_lubbock_county" / "lubbock-dc.html"),
        "--lubbock-da-html", str(FIX / "local_lubbock_county" / "lubbock-da.html"),
        "--lubbock-sheriff-html", str(FIX / "local_lubbock_county" / "lubbock-sheriff.html"),
        "--lubbock-tax-html", str(FIX / "local_lubbock_county" / "lubbock-tax.html"),
        "--lubbock-treasurer-html", str(FIX / "local_lubbock_county" / "lubbock-treasurer.html"),
    ], 11)
    _offline_main(CC, [
        "--corpus-council-html", str(FIX / "local_corpus_christi" / "cc-council.html"),
        "--corpus-mayor-html", str(FIX / "local_corpus_christi" / "cc-mayor.html"),
    ], 9)
    _offline_main(HA, ["--hays-elected-html", str(FIX / "local_hays" / "hays-elected.html")], 11)
    _offline_main(WE, ["--webb-home-html", str(FIX / "local_webb" / "webb-home.html")], 5)
    _offline_main(IR, ["--irving-council-html", str(FIX / "local_irving" / "irving-council.html")], 9)


def test_rollout_order_file():
    print("rollout order")
    doc = json.loads((Path(__file__).resolve().parent / "tx_local_rollout_order.json").read_text())
    rows = doc.get("jurisdictions") or []
    check("rollout order lists remaining uncovered jurisdictions", doc.get("remaining_count") == len(rows) and len(rows) > 100)
    check("rollout order starts with the next uncovered county", rows[0]["fips"] == "48167" and rows[0]["kind"] == "county")
    covered = {"48039", "48027", "4804000", "48303", "4817000", "48209", "48479", "4837000"}
    check("rollout order omits Wave 4A FIPS", covered.isdisjoint({row["fips"] for row in rows}))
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
    print("local_wave4a tests passed")
