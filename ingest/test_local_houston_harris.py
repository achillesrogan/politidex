"""Offline tests for Houston / Harris County local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_houston_harris as L
import local_registry as R

failures = []


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


HARRIS_HTML = """
<div class="HCEOTitle"><span>County Judge</span><span>Lina Hidalgo</span></div>
<div class="HCEOTitle"><span>Precinct 1</span><span>Rodney Ellis</span></div>
<div class="HCEOTitle"><span>Precinct 2</span><span>Adrian Garcia</span></div>
<div class="HCEOTitle"><span>Precinct 3</span><span>Tom S. Ramsey</span></div>
<div class="HCEOTitle"><span>Precinct 4</span><span>Lesley Briones</span></div>
<div class="HCEOTitle"><span>County Clerk</span><span>Teneshia Hudspeth</span></div>
<div class="HCEOTitle"><span>District Attorney</span><span>Sean Teare</span></div>
<div class="HCEOTitle"><span>Sheriff</span><span>Ed Gonzalez</span></div>
<div class="HCEOTitle"><span>Tax Assessor-Collector</span><span>Annette Ramirez</span></div>
<div class="HCEOTitle"><span>Precinct 1</span><span>Alan Rosen</span></div>
<p>Phone 713-555-0100 email hidden.person@example.invalid P.O. Box 1</p>
"""

MAYOR_HTML = """
<h2 class="deptTitle">Mayor's Office</h2><h3 class="pageTitle">John Whitmire, Mayor</h3>
<p>Mayor John Whitmire serves as the Executive Officer of the City.</p>
<p>P.O. Box 1562 Houston, TX 77251 Phone: 713.837.0311 Email: mayor@houstontx.gov</p>
"""

CONTROLLER_HTML = """
<p><span class="coh-style-heading-4-size">CHRIS HOLLINS, CONTROLLER</span></p>
<p>Phone: 832.393.3460 901 Bagby Street</p>
"""

COUNCIL_HTML = """
<p>You can write to your Council Member at: 900 Bagby / City Hall Annex / First Floor / Houston, TX 77002.</p>
<h2>District A</h2><p><strong>AMY PECK</strong></p><p>832.393.3010 districta@houstontx.gov</p>
<h2>District B</h2><p><strong>TARSHA JACKSON</strong></p>
<h2>District C</h2><p><strong>JOE PANZARELLA</strong></p>
<h2>District D</h2><p><strong>CAROLYN EVANS-SHABAZZ</strong></p>
<h2>District E</h2><p><strong>FRED FLICKINGER</strong></p>
<h2>District F</h2><p><strong>TIFFANY D. THOMAS</strong></p>
<h2>District G</h2><p><strong>MARY NAN HUFFMAN</strong></p>
<h2>District H</h2><p><strong>MARIO CASTILLO</strong></p>
<h2>District I</h2><p><strong>JOAQUIN MARTINEZ</strong></p>
<h2>District J</h2><p><strong>EDWARD POLLARD</strong></p>
<h2>District K</h2><p><strong>MARTHA CASTEX-TATUM</strong></p>
<h2>At-Large Position 1</h2><p><strong>JULIAN RAMIREZ</strong></p>
<h2>At-Large Position 2</h2><p><strong>WILLIE DAVIS</strong></p>
<h2>At-Large Position 3</h2><p><strong>TWILA CARTER</strong></p>
<h2>At-Large Position 4</h2><p><strong>ALEJANDRA SALINAS</strong></p>
<h2>At-Large Position 5</h2><p><strong>SALLIE ALCORN</strong></p>
"""


def test_hosts_and_pii():
    print("hosts")
    check("official local hosts accepted", L.official_local_host("https://www.houstontx.gov/council/") and E.official_local_host("https://www.harrisvotes.com/") and E.official_local_host("https://www.harriscountytx.gov/"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.houstontx.gov/council/"))
    check("slug convention is collision-free", L.harris_slug("county-judge") == "tx-harris-county-judge" and L.houston_slug("district-c") == "tx-houston-district-c")
    check("ALL CAPS council names are displayed in title case", L.display_name("CAROLYN EVANS-SHABAZZ") == "Carolyn Evans-Shabazz")


def test_rosters_and_build():
    print("rosters")
    harris = L.parse_harris_elected(HARRIS_HTML)
    slugs = {row["slug"] for row in harris}
    check("Harris roster keeps countywide offices and commissioners", slugs == {
        "tx-harris-county-judge", "tx-harris-commissioner-1", "tx-harris-commissioner-2",
        "tx-harris-commissioner-3", "tx-harris-commissioner-4", "tx-harris-district-attorney",
        "tx-harris-county-clerk", "tx-harris-sheriff", "tx-harris-tax-assessor-collector",
    })
    check("Harris constable precinct rows are not treated as commissioners", all(row["name"] != "Alan Rosen" for row in harris))
    mayor = L.parse_houston_mayor(MAYOR_HTML)
    controller = L.parse_houston_controller(CONTROLLER_HTML)
    council = L.parse_houston_council(COUNCIL_HTML)
    check("Houston mayor is parsed from the official mayor page", mayor["name"] == "John Whitmire")
    check("Houston controller is parsed from the official controller page", controller["name"] == "Chris Hollins")
    check("Houston council lists districts A-K and at-large 1-5", len(council) == 16)
    snapshot, profiles, claims = L.build(
        HARRIS_HTML, MAYOR_HTML, CONTROLLER_HTML, COUNCIL_HTML, {},
        retrieved_at="2026-12-26T00:00:00+00:00",
    )
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include Harris and Houston offices", "tx-harris-county-judge" in published and "tx-houston-mayor" in published and "tx-houston-district-c" in published and "tx-houston-at-large-5" in published)
    check("pilot publishes the expected 27 local officials", snapshot["official_count"] == 27 and not snapshot["skipped"])
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "mayor@houstontx.gov" not in blob and "@" not in blob)
    check("published snapshot has no street address", "P.O. Box" not in blob and "City Hall Annex" not in blob and "Bagby" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "837.0311" not in blob and "393.3010" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-harris-") or profiles[0]["person"]["slug"].startswith("tx-houston-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48201", "4835000"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48201"]["kind"] == "county" and jurisdictions["48201"]["lookup_url"].startswith("https://www.harriscountytx.gov/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4835000"]["kind"] == "place" and jurisdictions["4835000"]["offices"][0]["url"] == "https://www.houstontx.gov/citysec/")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = L.build(
        HARRIS_HTML, MAYOR_HTML, CONTROLLER_HTML, COUNCIL_HTML, {},
        retrieved_at="2026-12-26T00:00:00+00:00",
    )
    mocked = {
        "generated_at": "2026-12-27T00:00:00+00:00",
        "jurisdictions": {
            "48453": {
                "fips": "48453",
                "kind": "county",
                "slug": "travis",
                "name": "Travis County",
                "state": "TX",
                "lookup_url": "https://www.traviscountytx.gov/",
                "offices": [{"office": "Travis County Elections", "url": "https://www.traviscountytx.gov/"}],
            }
        },
        "officials": [{
            "slug": "tx-travis-county-judge",
            "name": "County Judge Example",
            "office": "Travis County Judge",
            "jurisdiction": "travis",
            "county_fips": "48453",
            "kind": "local-official",
            "source_url": "https://www.traviscountytx.gov/",
        }],
        "skipped": [],
    }
    merged = R.merge_local_snapshots(snapshot, mocked)
    check("merge keeps both jurisdiction FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453"})
    check("merge keeps officials from both snapshots", merged["official_count"] == snapshot["official_count"] + 1)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "713-555-0100"}))
    E.register_local_hosts("traviscountytx.gov")
    check("allowlist can register a later official host", E.official_local_host("https://www.traviscountytx.gov/"))
    try:
        R.assert_publishable(merged, profiles, claims)
        blocked = False
    except SystemExit:
        blocked = True
    check("merged publishable guard accepts registered official hosts", blocked is False)


if __name__ == "__main__":
    test_hosts_and_pii()
    test_rosters_and_build()
    test_registry_merge_and_guards()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("local_houston_harris tests passed")
