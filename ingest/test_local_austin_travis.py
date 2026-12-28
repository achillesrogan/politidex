"""Offline tests for Austin / Travis County local official ingest."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_austin_travis as L
import local_houston_harris as H
import local_registry as R
import local_texas as T
from test_local_houston_harris import CONTROLLER_HTML, COUNCIL_HTML, HARRIS_HTML, MAYOR_HTML

failures = []


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


AUSTIN_COUNCIL_HTML = """
<div class="member-card-container">
  <div class="coh-container member-card"><div class="coh-container member-content">
    <a href="/mayor" class="coh-link member-name" target="_self"><p class="coh-paragraph OneLinkNoTx">Mayor Example</p></a>
    <p class="coh-paragraph member-position">Mayor</p>
  </div></div>
  <div class="coh-container member-card"><div class="coh-container member-content">
    <a href="/district-1" class="coh-link member-name" target="_self"><p class="coh-paragraph OneLinkNoTx">District One Example</p></a>
    <p class="coh-paragraph member-position">District 1</p>
  </div></div>
  <div class="coh-container member-card"><div class="coh-container member-content">
    <a href="/district-2" class="coh-link member-name" target="_self"><p class="coh-paragraph OneLinkNoTx">District Two Example</p></a>
    <p class="coh-paragraph member-position">District 2</p>
  </div></div>
  <div class="coh-container member-card"><div class="coh-container member-content">
    <a href="/district-3" class="coh-link member-name" target="_self"><p class="coh-paragraph OneLinkNoTx">District Three Example</p></a>
    <p class="coh-paragraph member-position">District 3</p>
  </div></div>
  <div class="coh-container member-card"><div class="coh-container member-content">
    <a href="/district-4" class="coh-link member-name" target="_self"><p class="coh-paragraph OneLinkNoTx">District Four Example</p></a>
    <p class="coh-paragraph member-position">District 4</p>
  </div></div>
  <div class="coh-container member-card"><div class="coh-container member-content">
    <a href="/district-5" class="coh-link member-name" target="_self"><p class="coh-paragraph OneLinkNoTx">District Five Example</p></a>
    <p class="coh-paragraph member-position">District 5</p>
  </div></div>
  <div class="coh-container member-card"><div class="coh-container member-content">
    <a href="/district-6" class="coh-link member-name" target="_self"><p class="coh-paragraph OneLinkNoTx">District Six Example</p></a>
    <p class="coh-paragraph member-position">District 6</p>
  </div></div>
  <div class="coh-container member-card"><div class="coh-container member-content">
    <a href="/district-7" class="coh-link member-name" target="_self"><p class="coh-paragraph OneLinkNoTx">District Seven Example</p></a>
    <p class="coh-paragraph member-position">District 7</p>
  </div></div>
  <div class="coh-container member-card"><div class="coh-container member-content">
    <a href="/district-8" class="coh-link member-name" target="_self"><p class="coh-paragraph OneLinkNoTx">District Eight Example</p></a>
    <p class="coh-paragraph member-position">District 8</p>
  </div></div>
  <div class="coh-container member-card"><div class="coh-container member-content">
    <a href="/district-9" class="coh-link member-name" target="_self"><p class="coh-paragraph OneLinkNoTx">District Nine Example</p></a>
    <p class="coh-paragraph member-position">District 9</p>
  </div></div>
  <div class="coh-container member-card"><div class="coh-container member-content">
    <a href="/district-10" class="coh-link member-name" target="_self"><p class="coh-paragraph OneLinkNoTx">District Ten Example</p></a>
    <p class="coh-paragraph member-position">District 10</p>
  </div></div>
</div>
<p>Phone 512-555-0100 email hidden.person@example.invalid P.O. Box 1088 Austin City Hall</p>
"""

AUSTIN_MAYOR_HTML = """
<h2 class="coh-heading bio-name OneLinkNoTx">Mayor Example</h2>
<h3 class="coh-heading OneLinkNoTx bio-position">Mayor</h3>
<p>Phone 512-978-2100 P.O. Box 1088</p>
"""

TRAVIS_COURT_HTML = """
<a class="accordeonck" href="/commissioners-court/county-judge">County Judge - County Judge Example</a>
<a class="accordeonck" href="/commissioners-court/precinct-one">Precinct One - Precinct One Example</a>
<a class="accordeonck" href="/commissioners-court/precinct-two">Precinct Two - Precinct Two Example</a>
<a class="accordeonck" href="/commissioners-court/precinct-three">Precinct Three - Precinct Three Example</a>
<a class="accordeonck" href="/commissioners-court/precinct-four">Precinct Four - Precinct Four Example</a>
<p>700 Lavaca Street Austin TX 78701 Phone (512) 854-9555 email commissioners-court@traviscountytx.gov</p>
"""

TRAVIS_CLERK_HTML = """
<script type="application/ld+json">{"description":"About the County Clerk Script Noise is the newly elected County Clerk."}</script>
<p>About the County Clerk Clerk Example is the newly elected County Clerk.</p>
<p>5501 Airport Blvd Phone (512) 854-9188</p>
"""

TRAVIS_TAX_HTML = """
<h3 class="mdl-card__title-text">Tax Assessor Example</h3>
<div class="mdl-card__supporting-text">Tax Assessor-Collector, Voter Registrar</div>
"""

TRAVIS_DA_HTML = """
<p>District Attorney Counsel Example About The District Attorney Office</p>
"""

TRAVIS_CA_HTML = """
<h2>County Attorney Example, County Attorney</h2>
<h3>Assistant Example, First Assistant County Attorney</h3>
"""

TRAVIS_DC_HTML = """
<h4>District Clerk Example,<br />District Clerk</h4>
"""

TRAVIS_TREASURER_HTML = """
<h4>Treasurer Example, Treasurer</h4>
<p>700 Lavaca, Suite 1.300 Austin, TX 78701</p>
"""


def austin_travis_build():
    return L.build(
        AUSTIN_COUNCIL_HTML,
        TRAVIS_COURT_HTML,
        AUSTIN_MAYOR_HTML,
        TRAVIS_CLERK_HTML,
        TRAVIS_TAX_HTML,
        TRAVIS_DA_HTML,
        TRAVIS_CA_HTML,
        TRAVIS_DC_HTML,
        TRAVIS_TREASURER_HTML,
        {},
        retrieved_at="2026-12-27T00:00:00+00:00",
    )


def test_hosts_and_pii():
    print("hosts")
    check("Austin host is allowlisted over https", E.official_local_host("https://www.austintexas.gov/council"))
    check("Travis County host is allowlisted over https", E.official_local_host("https://www.traviscountytx.gov/commissioners-court"))
    check("Vote Travis host is allowlisted over https", E.official_local_host("https://votetravis.gov/voter-lookup/"))
    check("Travis County subdomain is allowlisted", E.official_local_host("https://countyclerk.traviscountytx.gov/about-the-county-clerk/"))
    check("non-official hosts rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("http://www.austintexas.gov/council"))
    check("slug convention is collision-free", L.travis_slug("county-judge") == "tx-travis-county-judge" and L.austin_slug("district-3") == "tx-austin-district-3")


def test_rosters_and_build():
    print("rosters")
    council = L.parse_austin_council(AUSTIN_COUNCIL_HTML)
    court = L.parse_travis_court(TRAVIS_COURT_HTML)
    check("Austin council lists the mayor and districts 1-10", len(council) == 11)
    check("Travis court lists the county judge and precincts 1-4", {row["slug"] for row in court} == {
        "tx-travis-county-judge", "tx-travis-commissioner-1", "tx-travis-commissioner-2",
        "tx-travis-commissioner-3", "tx-travis-commissioner-4",
    })
    clerk = L.parse_travis_clerk(TRAVIS_CLERK_HTML)
    check("Travis clerk parser ignores script metadata and keeps the listed name", clerk and clerk["name"] == "Clerk Example")
    snapshot, profiles, claims = austin_travis_build()
    published = {row["slug"] for row in snapshot["officials"]}
    check("published local slugs include Austin and Travis offices", "tx-austin-mayor" in published and "tx-austin-district-10" in published and "tx-travis-county-judge" in published and "tx-travis-county-clerk" in published)
    check("Austin / Travis publishes the expected 22 local officials", snapshot["official_count"] == 22 and not snapshot["skipped"])
    blob = json.dumps({"snapshot": snapshot, "profiles": profiles, "claims": claims})
    check("published snapshot has no email", "hidden.person" not in blob and "commissioners-court@" not in blob and "@" not in blob)
    check("published snapshot has no street address", "P.O. Box" not in blob and "Lavaca" not in blob and "Airport Blvd" not in blob)
    check("published snapshot has no phone", "555-0100" not in blob and "854-9555" not in blob and "978-2100" not in blob)
    check("zero PII helper agrees", not L.contains_pii(snapshot) and not L.contains_pii(profiles))
    for claim in claims.values():
        check("claim source is official local host", E.official_local_host(claim["source_url"]), claim["source_url"])
        check("claim has excerpt and retrieval time", bool(claim["excerpt"]) and bool(claim["retrieved_at"]))
    check("profiles use /p slug field", profiles[0]["person"]["slug"].startswith("tx-austin-") or profiles[0]["person"]["slug"].startswith("tx-travis-"))
    jurisdictions = snapshot.get("jurisdictions") or {}
    check("snapshot carries a FIPS-keyed jurisdictions map", set(jurisdictions) == {"48453", "4805000"})
    check("county jurisdiction metadata keeps lookup and offices", jurisdictions["48453"]["kind"] == "county" and jurisdictions["48453"]["lookup_url"].startswith("https://www.traviscountytx.gov/"))
    check("place jurisdiction metadata keeps lookup and offices", jurisdictions["4805000"]["kind"] == "place" and jurisdictions["4805000"]["offices"][0]["url"] == "https://www.austintexas.gov/clerk/programs/elections")
    check("officials keep county or place FIPS", all(row.get("county_fips") or row.get("place_fips") or row.get("fips") for row in snapshot["officials"]))
    austin = next(row for row in snapshot["officials"] if row["slug"] == "tx-austin-mayor")
    travis = next(row for row in snapshot["officials"] if row["slug"] == "tx-travis-county-judge")
    check("Austin official links stay on Austin hosts", "traviscountytx.gov" not in json.dumps(austin.get("offices") or []) and "votetravis.gov" not in json.dumps(austin))
    check("Travis official lookup stays on Travis hosts", (travis.get("lookup_url") or "").startswith("https://www.traviscountytx.gov/"))


def test_registry_merge_and_guards():
    print("registry")
    snapshot, profiles, claims = austin_travis_build()
    houston, houston_profiles, houston_claims = H.build(
        HARRIS_HTML, MAYOR_HTML, CONTROLLER_HTML, COUNCIL_HTML, {},
        retrieved_at="2026-12-26T00:00:00+00:00",
    )
    merged = R.merge_local_snapshots(houston, snapshot)
    check("merge keeps Houston, Harris, Austin, and Travis FIPS keys", set(merged["jurisdictions"]) >= {"48201", "4835000", "48453", "4805000"})
    check("merge keeps officials from both snapshots", merged["official_count"] == houston["official_count"] + snapshot["official_count"])
    combined, combined_profiles, combined_claims = T.merge_texas_snapshots(
        (houston, houston_profiles, houston_claims),
        (snapshot, profiles, claims),
        ({"officials": [], "jurisdictions": {}, "skipped": []}, [], {}),
    )
    check("combined runner drops a single-metro pilot label", "pilot" not in combined)
    check("shared contains_pii still flags a phone", R.contains_pii({"phone": "512-555-0100"}))
    try:
        R.assert_publishable(merged, houston_profiles + profiles, {**houston_claims, **claims})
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
    print("local_austin_travis tests passed")
