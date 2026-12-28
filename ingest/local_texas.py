"""Merge Houston / Harris, Austin / Travis, Fort Worth / Tarrant, Dallas / Dallas County, San Antonio / Bexar, El Paso / El Paso County, Collin County / Plano, Denton County / Denton, and Hidalgo County / McAllen local snapshots.

Each metro ingest stays independently runnable. This runner downloads or reads
the official pages, builds each snapshot, then writes one FIPS-keyed
local-officials.json through local_registry.merge_local_snapshots.

  python3 ingest/local_texas.py --download
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, RAW, now_iso
import local_austin_travis as AT
import local_collin_plano as CP
import local_dallas as DA
import local_denton as DN
import local_elpaso as EP
import local_fortworth_tarrant as FT
import local_hidalgo_mcallen as HM
import local_houston_harris as HH
import local_sanantonio_bexar as SB
from local_registry import merge_local_snapshots, write_local_outputs

SITE = BUILD / "site"


def merge_texas_snapshots(*built):
    snapshots = []
    profiles = []
    claims = {}
    for snapshot, metro_profiles, metro_claims in built:
        snapshots.append(snapshot)
        profiles.extend(metro_profiles)
        claims.update(metro_claims)
    merged = merge_local_snapshots(*snapshots)
    for key in (
        "pilot",
        "county_fips",
        "place_fips",
        "harris_elected_url",
        "harris_home_url",
        "harris_votes_url",
        "harris_precinct_url",
        "houston_mayor_url",
        "houston_controller_url",
        "houston_council_url",
        "houston_citysec_url",
        "houston_lookup_url",
    ):
        merged.pop(key, None)
    merged["state"] = "TX"
    merged["source_name"] = "Official Texas city and county pages"
    merged["note"] = (
        "Published facts are confirmed against official Houston, Harris County, "
        "Austin, Travis County, Fort Worth, Tarrant County, Dallas, Dallas County, "
        "San Antonio, Bexar County, El Paso, El Paso County, Collin County, "
        "Plano, Denton County, Denton, Hidalgo County, and McAllen pages. "
        "Personal contact fields are omitted. "
        "ZIP codes do not map 1:1 to local precincts or council districts."
    )
    merged["generated_at"] = merged.get("generated_at") or now_iso()
    return merged, profiles, claims


def download_houston(raw):
    pages = {
        "harris-elected.html": HH.HARRIS_ELECTED,
        "houston-mayor.html": HH.HOUSTON_MAYOR,
        "houston-controller.html": HH.HOUSTON_CONTROLLER,
        "houston-council.html": HH.HOUSTON_COUNCIL,
    }
    html = {}
    for name, url in pages.items():
        text = HH.fetch_text(url)
        (raw / name).write_text(text, encoding="utf-8")
        html[name] = text
    return html


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build merged Texas local official profiles from official pages.")
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--skip-member-pages", action="store_true")
    parser.add_argument("--harris-html")
    parser.add_argument("--houston-mayor-html")
    parser.add_argument("--houston-controller-html")
    parser.add_argument("--houston-council-html")
    parser.add_argument("--austin-council-html")
    parser.add_argument("--austin-mayor-html")
    parser.add_argument("--travis-court-html")
    parser.add_argument("--travis-clerk-html")
    parser.add_argument("--travis-tax-html")
    parser.add_argument("--travis-da-html")
    parser.add_argument("--travis-ca-html")
    parser.add_argument("--travis-dc-html")
    parser.add_argument("--travis-treasurer-html")
    parser.add_argument("--fortworth-html")
    parser.add_argument("--tarrant-html")
    parser.add_argument("--dallas-council-html")
    parser.add_argument("--dallas-mayor-html")
    parser.add_argument("--dallas-county-html")
    parser.add_argument("--sanantonio-elected-html")
    parser.add_argument("--sanantonio-council-html")
    parser.add_argument("--bexar-gov-html")
    parser.add_argument("--bexar-clerk-html")
    parser.add_argument("--bexar-sheriff-html")
    parser.add_argument("--bexar-tax-html")
    parser.add_argument("--bexar-da-html")
    parser.add_argument("--elpaso-gov-html")
    parser.add_argument("--elpaso-mayor-html")
    parser.add_argument("--elpaso-county-elected-html")
    parser.add_argument("--elpaso-county-judge-html")
    parser.add_argument("--collin-court-html")
    parser.add_argument("--collin-officials-html")
    parser.add_argument("--plano-council-html")
    parser.add_argument("--denton-court-html")
    parser.add_argument("--denton-elected-html")
    parser.add_argument("--denton-city-council-html")
    parser.add_argument("--denton-city-directory-html")
    parser.add_argument("--hidalgo-court-html")
    parser.add_argument("--hidalgo-officials-html")
    parser.add_argument("--mcallen-commission-html")
    args = parser.parse_args(argv)

    raw = RAW / "local"
    raw.mkdir(parents=True, exist_ok=True)
    if args.download:
        houston = download_houston(raw)
        austin = AT.download_pages(raw)
        fortworth = FT.download_pages(raw)
        dallas = DA.download_pages(raw)
        sanantonio = SB.download_pages(raw)
        elpaso = EP.download_pages(raw)
        collin = CP.download_pages(raw)
        denton = DN.download_pages(raw)
        hidalgo = HM.download_pages(raw)
        harris_html = houston["harris-elected.html"]
        mayor_html = houston["houston-mayor.html"]
        controller_html = houston["houston-controller.html"]
        council_html = houston["houston-council.html"]
        austin_council_html = austin["austin-council.html"]
        austin_mayor_html = austin["austin-mayor.html"]
        travis_court_html = austin["travis-court.html"]
        travis_clerk_html = austin["travis-clerk.html"]
        travis_tax_html = austin["travis-tax.html"]
        travis_da_html = austin["travis-da.html"]
        travis_ca_html = austin["travis-ca.html"]
        travis_dc_html = austin["travis-dc.html"]
        travis_treasurer_html = austin["travis-treasurer.html"]
        fortworth_html = fortworth["fortworth-officials.html"]
        tarrant_html = fortworth["tarrant-elected.html"]
        dallas_council_html = dallas["dallas-council.html"]
        dallas_mayor_html = dallas["dallas-mayor.html"]
        dallas_county_html = dallas["dallas-county-elected.html"]
        sanantonio_elected_html = sanantonio["sanantonio-elected.html"]
        sanantonio_council_html = sanantonio["sanantonio-council.html"]
        bexar_gov_html = sanantonio["bexar-government.html"]
        bexar_clerk_html = sanantonio["bexar-clerk.html"]
        bexar_sheriff_html = sanantonio["bexar-sheriff.html"]
        bexar_tax_html = sanantonio["bexar-tax.html"]
        bexar_da_html = sanantonio["bexar-da.html"]
        elpaso_gov_html = elpaso["elpaso-government.html"]
        elpaso_mayor_html = elpaso["elpaso-mayor.html"]
        elpaso_county_elected_html = elpaso["elpaso-county-elected.html"]
        elpaso_county_judge_html = elpaso["elpaso-county-judge.html"]
        elpaso_district_html = {n: elpaso[f"elpaso-district-{n}.html"] for n in EP.ELPASO_DISTRICTS}
        elpaso_commissioner_html = {n: elpaso[f"elpaso-county-commissioner-{n}.html"] for n in EP.ELPASO_COUNTY_PRECINCTS}
        collin_court_html = collin["collin-court.html"]
        collin_officials_html = collin["collin-officials.html"]
        plano_council_html = collin["plano-council.html"]
        plano_bios = collin.get("plano-bios") or {}
        denton_court_html = denton["denton-court.html"]
        denton_elected_html = denton["denton-elected.html"]
        denton_city_council_html = denton["denton-city-council.html"]
        denton_city_directory_html = denton["denton-city-directory.html"]
        hidalgo_court_html = hidalgo["hidalgo-court.html"]
        hidalgo_officials_html = hidalgo["hidalgo-officials.html"]
        mcallen_commission_html = hidalgo["mcallen-commission.html"]
    else:
        required = [
            args.harris_html, args.houston_mayor_html, args.houston_controller_html, args.houston_council_html,
            args.austin_council_html, args.travis_court_html, args.fortworth_html, args.tarrant_html,
            args.dallas_council_html, args.dallas_mayor_html, args.dallas_county_html,
            args.sanantonio_elected_html, args.bexar_gov_html,
            args.elpaso_gov_html, args.elpaso_county_elected_html,
            args.collin_court_html, args.collin_officials_html, args.plano_council_html,
            args.denton_court_html, args.denton_elected_html, args.denton_city_council_html,
            args.hidalgo_court_html, args.hidalgo_officials_html, args.mcallen_commission_html,
        ]
        if not all(required):
            parser.error("provide --download or official HTML paths for Houston, Austin/Travis, Fort Worth/Tarrant, Dallas/Dallas County, San Antonio/Bexar, El Paso/El Paso County, Collin County/Plano, Denton County/Denton, and Hidalgo County/McAllen")
        harris_html = HH.read_html(args.harris_html)
        mayor_html = HH.read_html(args.houston_mayor_html)
        controller_html = HH.read_html(args.houston_controller_html)
        council_html = HH.read_html(args.houston_council_html)
        austin_council_html = AT.read_html(args.austin_council_html)
        austin_mayor_html = AT.read_html(args.austin_mayor_html) if args.austin_mayor_html else ""
        travis_court_html = AT.read_html(args.travis_court_html)
        travis_clerk_html = AT.read_html(args.travis_clerk_html) if args.travis_clerk_html else ""
        travis_tax_html = AT.read_html(args.travis_tax_html) if args.travis_tax_html else ""
        travis_da_html = AT.read_html(args.travis_da_html) if args.travis_da_html else ""
        travis_ca_html = AT.read_html(args.travis_ca_html) if args.travis_ca_html else ""
        travis_dc_html = AT.read_html(args.travis_dc_html) if args.travis_dc_html else ""
        travis_treasurer_html = AT.read_html(args.travis_treasurer_html) if args.travis_treasurer_html else ""
        fortworth_html = FT.read_html(args.fortworth_html)
        tarrant_html = FT.read_html(args.tarrant_html)
        dallas_council_html = DA.read_html(args.dallas_council_html)
        dallas_mayor_html = DA.read_html(args.dallas_mayor_html)
        dallas_county_html = DA.read_html(args.dallas_county_html)
        sanantonio_elected_html = SB.read_html(args.sanantonio_elected_html)
        sanantonio_council_html = SB.read_html(args.sanantonio_council_html) if args.sanantonio_council_html else ""
        bexar_gov_html = SB.read_html(args.bexar_gov_html)
        bexar_clerk_html = SB.read_html(args.bexar_clerk_html) if args.bexar_clerk_html else ""
        bexar_sheriff_html = SB.read_html(args.bexar_sheriff_html) if args.bexar_sheriff_html else ""
        bexar_tax_html = SB.read_html(args.bexar_tax_html) if args.bexar_tax_html else ""
        bexar_da_html = SB.read_html(args.bexar_da_html) if args.bexar_da_html else ""
        elpaso_gov_html = EP.read_html(args.elpaso_gov_html)
        elpaso_mayor_html = EP.read_html(args.elpaso_mayor_html) if args.elpaso_mayor_html else ""
        elpaso_county_elected_html = EP.read_html(args.elpaso_county_elected_html)
        elpaso_county_judge_html = EP.read_html(args.elpaso_county_judge_html) if args.elpaso_county_judge_html else ""
        elpaso_district_html = {}
        elpaso_commissioner_html = {}
        collin_court_html = CP.read_html(args.collin_court_html)
        collin_officials_html = CP.read_html(args.collin_officials_html)
        plano_council_html = CP.read_html(args.plano_council_html)
        plano_bios = {}
        denton_court_html = DN.read_html(args.denton_court_html)
        denton_elected_html = DN.read_html(args.denton_elected_html)
        denton_city_council_html = DN.read_html(args.denton_city_council_html)
        denton_city_directory_html = DN.read_html(args.denton_city_directory_html) if args.denton_city_directory_html else ""
        hidalgo_court_html = HM.read_html(args.hidalgo_court_html)
        hidalgo_officials_html = HM.read_html(args.hidalgo_officials_html)
        mcallen_commission_html = HM.read_html(args.mcallen_commission_html)

    houston_members = {}
    austin_members = {}
    fortworth_members = {}
    dallas_members = {}
    sanantonio_members = {}
    if not args.skip_member_pages and args.download:
        for letter in HH.HOUSTON_DISTRICTS:
            slug = HH.houston_slug(f"district-{letter.lower()}")
            try:
                houston_members[slug] = HH.fetch_text(f"https://www.houstontx.gov/council/{letter.lower()}/index.html")
            except RuntimeError:
                houston_members[slug] = ""
        for position in HH.HOUSTON_AT_LARGE:
            slug = HH.houston_slug(f"at-large-{position}")
            try:
                houston_members[slug] = HH.fetch_text(f"https://www.houstontx.gov/council/{position}/index.html")
            except RuntimeError:
                houston_members[slug] = ""

    built = [
        HH.build(harris_html, mayor_html, controller_html, council_html, houston_members),
        AT.build(
            austin_council_html,
            travis_court_html,
            austin_mayor_html,
            travis_clerk_html,
            travis_tax_html,
            travis_da_html,
            travis_ca_html,
            travis_dc_html,
            travis_treasurer_html,
            austin_members,
        ),
        FT.build(fortworth_html, tarrant_html, fortworth_members),
        DA.build(dallas_council_html, dallas_mayor_html, dallas_county_html, dallas_members),
        SB.build(
            sanantonio_elected_html,
            bexar_gov_html,
            sanantonio_council_html,
            bexar_clerk_html,
            bexar_sheriff_html,
            bexar_tax_html,
            bexar_da_html,
            sanantonio_members,
        ),
        EP.build(
            elpaso_gov_html,
            elpaso_county_elected_html,
            elpaso_mayor_html,
            elpaso_district_html,
            elpaso_county_judge_html,
            elpaso_commissioner_html,
            {},
        ),
        CP.build(
            collin_court_html,
            collin_officials_html,
            plano_council_html,
            plano_bios,
            {},
        ),
        DN.build(
            denton_court_html,
            denton_elected_html,
            denton_city_council_html,
            denton_city_directory_html,
            {},
        ),
        HM.build(
            hidalgo_court_html,
            hidalgo_officials_html,
            mcallen_commission_html,
            {},
        ),
    ]
    snapshot, profiles, claims = merge_texas_snapshots(*built)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
