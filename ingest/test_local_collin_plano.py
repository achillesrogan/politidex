"""Offline tests for Collin County / Plano local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_collin_plano as L
import local_houston_harris as H
import local_registry as R
import local_texas as T
from test_local_austin_travis import austin_travis_build
from test_local_dallas import dallas_build
from test_local_elpaso import elpaso_build
from test_local_fortworth_tarrant import fortworth_tarrant_build
from test_local_houston_harris import CONTROLLER_HTML, COUNCIL_HTML, HARRIS_HTML, MAYOR_HTML
from test_local_sanantonio_bexar import sanantonio_bexar_build

failures = []
FIXTURES = Path(__file__).resolve().parent / "fixtures" / "local_collin_plano"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def _read(name):
    return (FIXTURES / name).read_text(encoding="utf-8")


COLLIN_COURT_HTML = _read("collin-court.html")
COLLIN_OFFICIALS_HTML = _read("collin-officials.html")
PLANO_COUNCIL_HTML = _read("plano-council.html")
PLANO_BIOS = {
    "/1349/Mayor-Harry-LaRosiliere": _read("plano-bio-0.html"),
    "https://www.plano.gov/1349/Mayor-Harry-LaRosiliere": _read("plano-bio-0.html"),
    "/1356/Council-Member-Rick-Horne": _read("plano-bio-1.html"),
    "https://www.plano.gov/1356/Council-Member-Rick-Horne": _read("plano-bio-1.html"),
    "https://www.plano.gov/1359": _read("plano-bio-2.html"),
    "https://www.plano.gov/1355/Council-Member-Maria-Tu": _read("plano-bio-3.html"),
    "https://www.plano.gov/1354": _read("plano-bio-4.html"),
    "https://www.plano.gov/1353": _read("plano-bio-5.html"),
    "https://www.plano.gov/1357": _read("plano-bio-6.html"),
    "/1358/": _read("plano-bio-7.html"),
    "https://www.plano.gov/1358/": _read("plano-bio-7.html"),
}


def collin_plano_build():
    return L.build(
        COLLIN_COURT_HTML,
        COLLIN_OFFICIALS_HTML,
        PLANO_COUNCIL_HTML,
        PLANO_BIOS,
        {},
        retrieved_at="2026-12-28T00:00:00+00:00",
    )


def test_hosts_and_pii():
    print("hosts")
    check("Collin County host is allowlisted over https", E.official_local_host("https://www.collincountytx.gov/government/commissioners-court"))
    check("Collin County Elections host is allowlisted over https", E.official_local_host("https://www.collincountytx.gov/elections"))
    check("Plano host is allowlisted over https", E.official_local_host("https://www.plano.gov/contact-mayor-and-city-council"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.plano.gov/") and not E.official_local_host("https://plano.com/") and not E.official_local_host("https://collincounty.com/") and not E.official_local_host("https://collincounty.org/"))
    check("slug convention is collision-free", L.collin_slug("county-judge") == "tx-collin-county-judge" and L.plano_slug("place-3") == "tx-plano-place-3")


def test_rosters_and_build():
    print("rosters")
    court = L.parse_collin_court(COLLIN_COURT_HTML)
    directory = L.parse_collin_officials(COLLIN_OFFICIALS_HTML)
    city = L.parse_plano_council(PLANO_COUNCIL_HTML, PLANO_BIOS)
    check("Collin Commissioners Court lists the county judge and precincts 1-4", {row["slug"] for row in court} == {
        "tx-collin-county-judge", "tx-collin-commissioner-1", "tx-collin-commissioner-2",
        "tx-collin-commissioner-3", "tx-collin-commissioner-4",
    })
    check("Collin officials directory keeps core countywide offices", {row["slug"] for row in directory} >= {
        "tx-collin-county-judge", "tx-collin-sheriff", "tx-collin-county-clerk",
        "tx-collin-district-clerk", "tx-collin-tax-assessor-collector", "tx-collin-district-attorney",
    })
    check("Collin court rows are not treated as commissioners", all(row["name"] != "Judge Example" for row in directory))
    check("Plano council lists the mayor and published council places", len(city) == 8)
    check("Plano parser keeps published Place 3 and Place 8 seats", {row["slug"] for row in city} >= {"tx-plano-place-3", "tx-plano-place-8"})
    check("Plano mayor is published as mayor rather than a numbered place", any(row["slug"] == "tx-plano-mayor" for row in city) and all(row["slug"] != "tx-plano-place-6" for row in city))
    snapshot, profiles, claims = collin_plano_build()
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include Plano and Collin offices", "tx-plano-mayor" in published and "tx-plano-place-8" in published and "tx-collin-county-judge" in published and "tx-collin-sheriff" in published)
    check("Collin County / Plano publishes the expected 18 local officials", snapshot["official_count"] == 18 and not snapshot["skipped"])
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "@" not in blob)
    check("published snapshot has no street address", "Bloomdale" not in blob and "K Avenue" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "548-4100" not in blob and "941-7107" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-plano-") or profiles[0]["person"]["slug"].startswith("tx-collin-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48085", "4858016"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48085"]["kind"] == "county" and jurisdictions["48085"]["lookup_url"].startswith("https://www.collincountytx.gov/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4858016"]["kind"] == "place" and jurisdictions["4858016"]["offices"][0]["url"] == "https://www.plano.gov/elections")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))
    city_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-plano-mayor")
    county_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-collin-county-judge")
    check("Plano official links stay on Plano hosts", "collincountytx.gov" not in json.dumps(city_row.get("offices") or []) and "collincountytx.gov" not in (city_row.get("lookup_url") or ""))
    check("Collin official lookup stays on Collin hosts", (county_row.get("lookup_url") or "").startswith("https://www.collincountytx.gov/"))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = collin_plano_build()
    houston, houston_profiles, houston_claims = H.build(
        HARRIS_HTML, MAYOR_HTML, CONTROLLER_HTML, COUNCIL_HTML, {},
        retrieved_at="2026-12-26T00:00:00+00:00",
    )
    austin, austin_profiles, austin_claims = austin_travis_build()
    fortworth, fortworth_profiles, fortworth_claims = fortworth_tarrant_build()
    dallas, dallas_profiles, dallas_claims = dallas_build()
    sanantonio, sanantonio_profiles, sanantonio_claims = sanantonio_bexar_build()
    elpaso, elpaso_profiles, elpaso_claims = elpaso_build()
    merged, merged_profiles, merged_claims = T.merge_texas_snapshots(
        (houston, houston_profiles, houston_claims),
        (austin, austin_profiles, austin_claims),
        (fortworth, fortworth_profiles, fortworth_claims),
        (dallas, dallas_profiles, dallas_claims),
        (sanantonio, sanantonio_profiles, sanantonio_claims),
        (elpaso, elpaso_profiles, elpaso_claims),
        (snapshot, profiles, claims),
    )
    check("merge keeps all fourteen jurisdiction FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453", "4805000", "48439", "4827000", "48113", "4819000", "48029", "4865000", "48141", "4824000", "48085", "4858016"})
    check("merge keeps officials from all seven Texas local snapshots", merged["official_count"] == houston["official_count"] + austin["official_count"] + fortworth["official_count"] + dallas["official_count"] + sanantonio["official_count"] + elpaso["official_count"] + snapshot["official_count"])
    check("combined snapshot has no single-metro pilot label", "pilot" not in merged)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "972-555-0100"}))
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
        "source_url": "http://www.collincountytx.gov/elections",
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
            "--collin-court-html", str(FIXTURES / "collin-court.html"),
            "--collin-officials-html", str(FIXTURES / "collin-officials.html"),
            "--plano-council-html", str(FIXTURES / "plano-council.html"),
        ])
        check("offline Collin / Plano main does not call fetch_text", calls == [])
        check("offline Collin / Plano main still builds from local HTML", snapshot and snapshot.get("official_count") >= 16)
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
    print("local_collin_plano tests passed")
