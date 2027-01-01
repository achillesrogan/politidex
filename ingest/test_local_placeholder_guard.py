"""Guard against placeholder local official names."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_registry as R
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
from test_local_wave4d import (
    abilene_build,
    college_station_build,
    gregg_build,
    hunt_build,
    mesquite_build,
    midland_city_build,
    randall_build,
    rockwall_build,
    taylor_build,
    waco_build,
)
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


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def test_placeholder_guard():
    print("placeholder guard")
    for name in ("Council1 Example", "Comm One Example", "L.M. \"Pat\" Example, Jr.", "John Doe", "Jane Doe", "Placeholder Name", "Lorem Ipsum", "Test Official", "TBD Person", "council2 sample", "john doe", "placeholder name", "lorem ipsum", "tbd person", "comm one sample"):
        check(f"guard rejects {name}", R.placeholder_name(name))
    check("guard accepts a real nickname name", not R.placeholder_name('L.M. "Matt" Sebesta, Jr.'))
    check("guard accepts a real mayor name", not R.placeholder_name("Jim Ross"))
    check("guard does not treat Test as a substring of another word", not R.placeholder_name("Testerman Hale"))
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
    names = [row["name"] for snap, _profiles, _claims in builds for row in snap["officials"]]
    check("offline fixture builds publish the current local official count", len(names) >= 450, str(len(names)))
    bad = [name for name in names if R.placeholder_name(name)]
    check("every offline fixture official name passes the placeholder guard", not bad, ", ".join(bad[:8]))
    brazoria = next(row for row in builds[13][0]["officials"] if row["slug"] == "tx-brazoria-county-judge")
    arlington = next(row for row in builds[15][0]["officials"] if row["slug"] == "tx-arlington-mayor")
    check("Brazoria County Judge fixture matches the live official name", brazoria["name"] == 'L.M. "Matt" Sebesta, Jr.')
    check("Arlington Mayor fixture matches the live official name", arlington["name"] == "Jim Ross")
    import local_texas as T
    merged, _profiles, _claims = T.merge_texas_snapshots(*builds)
    note = merged.get("note") or ""
    missing = [row.get("name") for row in (merged.get("jurisdictions") or {}).values() if row.get("name") and row.get("name") not in note]
    check("merged local-officials note lists every current jurisdiction", not missing and len(merged.get("jurisdictions") or {}) == 60, ", ".join(missing[:6]))
    try:
        R.assert_publishable({"officials": [{"name": "Council1 Example"}]}, [], {})
        check("publishable guard rejects a placeholder name", False)
    except SystemExit:
        check("publishable guard rejects a placeholder name", True)
    key_hits = []
    key_re = __import__("re").compile("|".join(["key" + "=", "api" + "Key", "Google" + "MapsKey", "AI" + "za[0-9A-Za-z_\\-]{20,}"]), __import__("re").I)
    fixtures = Path(__file__).resolve().parent / "fixtures"
    for path in sorted(fixtures.glob("local_*/**/*")):
        if path.is_file() and key_re.search(path.read_text(encoding="utf-8", errors="replace")):
            key_hits.append(str(path.relative_to(fixtures)))
    check("local fixtures contain no API or map keys", not key_hits, ", ".join(key_hits[:6]))
    split_email = '<a href="">county.judge@taylorcoun</a><a href="">ty.texas.gov</a>'
    check("collapsed fixture text catches an email split across adjacent tags", "collapsed" in R.fixture_contact_hits(split_email))
    check("raw fixture text alone misses that split email", "raw" not in R.fixture_contact_hits(split_email))
    contact_hits = []
    for path in sorted(fixtures.glob("local_*/**/*")):
        if not path.is_file():
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        hits = R.fixture_contact_hits(text)
        if hits:
            contact_hits.append(f"{path.relative_to(fixtures)} ({', '.join(hits)})")
    check("local fixtures contain no phone numbers or emails", not contact_hits, ", ".join(contact_hits[:6]))
    bad_urls = []
    for snap, _profiles, _claims in builds:
        for row in snap["officials"]:
            url = str(row.get("source_url") or "")
            if not url.startswith("https://") or " " in url or "\n" in url or not E.official_local_host(url):
                bad_urls.append(f"{row.get('slug')} {url}")
    check("every offline source URL is https on an allowed host", not bad_urls, "; ".join(bad_urls[:4]))
    by_slug = {row["slug"]: row for snap, _profiles, _claims in builds for row in snap["officials"]}
    check("Dallas District 6 keeps the official district page", by_slug["tx-dallas-district-6"]["source_url"] == "https://dallascityhall.com/government/citycouncil/district6/Pages/default.aspx")
    check("El Paso District 1 keeps the official district page", by_slug["tx-el-paso-district-1"]["source_url"] == "https://www.elpasotexas.gov/government/district-1")
    check("Fort Bend district attorney keeps the department page", by_slug["tx-fort-bend-district-attorney"]["source_url"] == "https://www.fortbendcountytx.gov/government/departments/district-attorney")
    check("Fort Bend district clerk keeps the department page", by_slug["tx-fort-bend-district-clerk"]["source_url"] == "https://www.fortbendcountytx.gov/government/departments/fort-bend-county-district-clerks-office")
    check("Fort Bend sheriff keeps the department page", by_slug["tx-fort-bend-sheriff"]["source_url"] == "https://www.fortbendcountytx.gov/government/departments/sheriff-s-office/sheriff")
    check("Fort Bend tax assessor keeps the department page", by_slug["tx-fort-bend-tax-assessor-collector"]["source_url"] == "https://www.fortbendcountytx.gov/government/departments/tax-assessor-collector")
    check("Fort Bend treasurer keeps the department page", by_slug["tx-fort-bend-treasurer"]["source_url"] == "https://www.fortbendcountytx.gov/government/departments/treasurer")
    check("Montgomery sheriff keeps the administration page", by_slug["tx-montgomery-sheriff"]["source_url"] == "https://www.mctxsheriff.org/administration/doolittle.php")


if __name__ == "__main__":
    test_placeholder_guard()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("local placeholder guard tests passed")
