"""Offline tests for Fort Worth / Tarrant County local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_austin_travis as A
import local_fortworth_tarrant as L
import local_houston_harris as H
import local_registry as R
import local_texas as T
from test_local_austin_travis import austin_travis_build
from test_local_houston_harris import CONTROLLER_HTML, COUNCIL_HTML, HARRIS_HTML, MAYOR_HTML

failures = []


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


FIXTURES = Path(__file__).resolve().parent / "fixtures" / "local_fortworth_tarrant"


def _read(name):
    return (FIXTURES / name).read_text(encoding="utf-8")


FORTWORTH_HTML = _read("fortworth-officials.html")
TARRANT_HTML = _read("tarrant-elected.html")


def fortworth_tarrant_build():
    return L.build(
        FORTWORTH_HTML,
        TARRANT_HTML,
        {},
        retrieved_at="2026-12-27T00:00:00+00:00",
    )


def test_hosts_and_pii():
    print("hosts")
    check("Fort Worth host is allowlisted over https", E.official_local_host("https://www.fortworthtexas.gov/government/elected-officials"))
    check("Tarrant County host is allowlisted over https", E.official_local_host("https://www.tarrantcountytx.gov/en/elections.html"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.fortworthtexas.gov/") and not E.official_local_host("https://tarrantcounty.com/"))
    check("slug convention is collision-free", L.tarrant_slug("county-judge") == "tx-tarrant-county-judge" and L.fortworth_slug("district-2") == "tx-fort-worth-district-2")


def test_rosters_and_build():
    print("rosters")
    city = L.parse_fortworth_officials(FORTWORTH_HTML)
    county = L.parse_tarrant_elected(TARRANT_HTML)
    check("Fort Worth listing keeps the mayor and districts 2-11", len(city) == 11)
    check("Tarrant roster keeps countywide offices and commissioners", {row["slug"] for row in county} == {
        "tx-tarrant-county-judge", "tx-tarrant-commissioner-1", "tx-tarrant-commissioner-2",
        "tx-tarrant-commissioner-3", "tx-tarrant-commissioner-4", "tx-tarrant-county-clerk",
        "tx-tarrant-district-clerk", "tx-tarrant-sheriff", "tx-tarrant-tax-assessor-collector",
        "tx-tarrant-criminal-district-attorney",
    })
    check("Tarrant justice of the peace rows are not treated as commissioners", all(row["name"] != "Justice Example" for row in county))
    snapshot, profiles, claims = fortworth_tarrant_build()
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include Fort Worth and Tarrant offices", "tx-fort-worth-mayor" in published and "tx-fort-worth-district-11" in published and "tx-tarrant-county-judge" in published and "tx-tarrant-sheriff" in published)
    check("Fort Worth / Tarrant publishes the expected 21 local officials", snapshot["official_count"] == 21 and not snapshot["skipped"])
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "mayor@example" not in blob and "@" not in blob)
    check("published snapshot has no street address", "P.O. Box" not in blob and "Example Trail" not in blob and "Example Street" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "555-0141" not in blob and "555-0199" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-fort-worth-") or profiles[0]["person"]["slug"].startswith("tx-tarrant-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48439", "4827000"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48439"]["kind"] == "county" and jurisdictions["48439"]["lookup_url"].startswith("https://www.tarrantcountytx.gov/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4827000"]["kind"] == "place" and jurisdictions["4827000"]["offices"][0]["url"] == "https://www.fortworthtexas.gov/departments/citysecretary/elections")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))
    city_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-fort-worth-mayor")
    county_row = next(row for row in snapshot["officials"] if row["slug"] == "tx-tarrant-county-judge")
    check("Fort Worth official links stay on Fort Worth hosts", "tarrantcountytx.gov" not in json.dumps(city_row.get("offices") or []) and "tarrantcountytx.gov" not in (city_row.get("lookup_url") or ""))
    check("Tarrant official lookup stays on Tarrant hosts", (county_row.get("lookup_url") or "").startswith("https://www.tarrantcountytx.gov/"))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = fortworth_tarrant_build()
    houston, houston_profiles, houston_claims = H.build(
        HARRIS_HTML, MAYOR_HTML, CONTROLLER_HTML, COUNCIL_HTML, {},
        retrieved_at="2026-12-26T00:00:00+00:00",
    )
    austin, austin_profiles, austin_claims = austin_travis_build()
    merged, merged_profiles, merged_claims = T.merge_texas_snapshots(
        (houston, houston_profiles, houston_claims),
        (austin, austin_profiles, austin_claims),
        (snapshot, profiles, claims),
    )
    check("merge keeps all six jurisdiction FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453", "4805000", "48439", "4827000"})
    check("merge keeps officials from Houston, Austin, and Fort Worth snapshots", merged["official_count"] == houston["official_count"] + austin["official_count"] + snapshot["official_count"])
    check("combined snapshot has no single-metro pilot label", "pilot" not in merged)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "817-555-0100"}))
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


if __name__ == "__main__":
    test_hosts_and_pii()
    test_rosters_and_build()
    test_registry_merge_and_guards()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("local_fortworth_tarrant tests passed")
