"""Merge Houston / Harris, Austin / Travis, Fort Worth / Tarrant, Dallas / Dallas County, San Antonio / Bexar, El Paso / El Paso County, Collin County / Plano, Denton County / Denton, Hidalgo County / McAllen, Fort Bend County / Sugar Land, Montgomery County / Conroe, Williamson County / Round Rock, Cameron County / Brownsville, Brazoria County, Bell County, Arlington, Lubbock County, Corpus Christi, Hays County, Webb County, Irving, Lubbock city, McLennan County, Jefferson County, Smith County, Garland, Ellis County, Frisco, Grand Prairie, Kaufman County, Comal County, Amarillo, Guadalupe County, Parker County, Ector County, Killeen, Grayson County, Randall County, Mesquite, Taylor County, Waco, Midland, Rockwall County, Abilene, College Station, Gregg County, and Hunt County local snapshots.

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
import local_arlington as AR
import local_austin_travis as AT
import local_bell as BE
import local_brazoria as BR
import local_cameron_brownsville as CB
import local_collin_plano as CP
import local_corpus_christi as CC
import local_dallas as DA
import local_denton as DN
import local_ellis as EL
import local_elpaso as EP
import local_fort_bend_sugar_land as FB
import local_fortworth_tarrant as FT
import local_frisco as FR
import local_garland as GA
import local_grand_prairie as GP
import local_hays as HA
import local_hidalgo_mcallen as HM
import local_parker as PA
import local_houston_harris as HH
import local_amarillo as AM
import local_comal as CO
import local_ector as EC
import local_grayson as GR
import local_randall as RD
import local_mesquite as MQ
import local_taylor as TY
import local_waco as WA
import local_midland_city as MD
import local_rockwall as RW
import local_abilene as AB
import local_college_station as CS
import local_gregg as GG
import local_hunt as HU
import local_guadalupe as GU
import local_irving as IR
import local_kaufman as KA
import local_killeen as KI
import local_jefferson as JE
import local_lubbock_city as LC
import local_lubbock_county as LU
import local_mclennan as MN
import local_montgomery_conroe as MC
import local_sanantonio_bexar as SB
import local_smith as SM
import local_webb as WE
import local_williamson_round_rock as WR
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
    jurisdiction_names = []
    for row in (merged.get("jurisdictions") or {}).values():
        name = (row or {}).get("name")
        if name and name not in jurisdiction_names:
            jurisdiction_names.append(name)
    if len(jurisdiction_names) > 1:
        listed = ", ".join(jurisdiction_names[:-1]) + ", and " + jurisdiction_names[-1]
    else:
        listed = jurisdiction_names[0] if jurisdiction_names else "local"
    merged["note"] = (
        f"Published facts are confirmed against official {listed} pages. "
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
    parser.add_argument("--fort-bend-elected-html")
    parser.add_argument("--fort-bend-court-html")
    parser.add_argument("--sugar-land-council-html")
    parser.add_argument("--sugar-land-mayor-html")
    parser.add_argument("--montgomery-court-html")
    parser.add_argument("--montgomery-gov-html")
    parser.add_argument("--montgomery-clerk-html")
    parser.add_argument("--montgomery-sheriff-html")
    parser.add_argument("--montgomery-tax-html")
    parser.add_argument("--montgomery-treasurer-html")
    parser.add_argument("--montgomery-da-html")
    parser.add_argument("--montgomery-ca-html")
    parser.add_argument("--montgomery-dc-html")
    parser.add_argument("--conroe-council-html")
    parser.add_argument("--conroe-gov-html")
    parser.add_argument("--conroe-mayor-html")
    parser.add_argument("--williamson-elected-html")
    parser.add_argument("--williamson-court-html")
    parser.add_argument("--round-rock-members-html")
    parser.add_argument("--round-rock-council-html")
    parser.add_argument("--cameron-elected-html")
    parser.add_argument("--cameron-directory-html")
    parser.add_argument("--cameron-court-html")
    parser.add_argument("--cameron-da-html")
    parser.add_argument("--brownsville-commission-html")
    parser.add_argument("--brownsville-mayor-html")
    parser.add_argument("--brazoria-home-html")
    parser.add_argument("--brazoria-court-html")
    parser.add_argument("--brazoria-sheriff-html")
    parser.add_argument("--brazoria-dc-html")
    parser.add_argument("--brazoria-tax-html")
    parser.add_argument("--brazoria-treasurer-html")
    parser.add_argument("--bell-elected-html")
    parser.add_argument("--bell-court-html")
    parser.add_argument("--arlington-council-html")
    parser.add_argument("--lubbock-court-html")
    parser.add_argument("--lubbock-clerk-html")
    parser.add_argument("--lubbock-dc-html")
    parser.add_argument("--lubbock-da-html")
    parser.add_argument("--lubbock-sheriff-html")
    parser.add_argument("--lubbock-tax-html")
    parser.add_argument("--lubbock-treasurer-html")
    parser.add_argument("--corpus-council-html")
    parser.add_argument("--corpus-mayor-html")
    parser.add_argument("--hays-elected-html")
    parser.add_argument("--webb-home-html")
    parser.add_argument("--irving-council-html")
    parser.add_argument("--lubbock-mayor-html")
    parser.add_argument("--lubbock-city-council-html")
    parser.add_argument("--mclennan-judge-html")
    parser.add_argument("--mclennan-precinct-1-html")
    parser.add_argument("--mclennan-precinct-2-html")
    parser.add_argument("--mclennan-precinct-3-html")
    parser.add_argument("--mclennan-precinct-4-html")
    parser.add_argument("--mclennan-clerk-html")
    parser.add_argument("--mclennan-sheriff-html")
    parser.add_argument("--mclennan-treasurer-html")
    parser.add_argument("--mclennan-dc-html")
    parser.add_argument("--jefferson-judge-html")
    parser.add_argument("--jefferson-precinct-1-html")
    parser.add_argument("--jefferson-precinct-2-html")
    parser.add_argument("--jefferson-precinct-3-html")
    parser.add_argument("--jefferson-precinct-4-html")
    parser.add_argument("--smith-judge-html")
    parser.add_argument("--smith-precinct-1-html")
    parser.add_argument("--smith-precinct-2-html")
    parser.add_argument("--smith-precinct-3-html")
    parser.add_argument("--smith-precinct-4-html")
    parser.add_argument("--smith-clerk-html")
    parser.add_argument("--smith-dc-html")
    parser.add_argument("--smith-da-html")
    parser.add_argument("--smith-tax-html")
    parser.add_argument("--smith-treasurer-html")
    parser.add_argument("--garland-council-html")
    parser.add_argument("--ellis-judge-html")
    parser.add_argument("--ellis-directory-html")
    parser.add_argument("--frisco-council-html")
    parser.add_argument("--grand-prairie-council-html")
    parser.add_argument("--kaufman-judge-html")
    parser.add_argument("--kaufman-precinct-1-html")
    parser.add_argument("--kaufman-precinct-2-html")
    parser.add_argument("--kaufman-precinct-3-html")
    parser.add_argument("--kaufman-precinct-4-html")
    parser.add_argument("--comal-judge-html")
    parser.add_argument("--comal-precinct-1-html")
    parser.add_argument("--comal-precinct-2-html")
    parser.add_argument("--comal-precinct-3-html")
    parser.add_argument("--comal-precinct-4-html")
    parser.add_argument("--amarillo-council-html")
    parser.add_argument("--guadalupe-judge-html")
    parser.add_argument("--guadalupe-precinct-1-html")
    parser.add_argument("--guadalupe-precinct-2-html")
    parser.add_argument("--guadalupe-precinct-3-html")
    parser.add_argument("--guadalupe-precinct-4-html")
    parser.add_argument("--parker-judge-html")
    parser.add_argument("--parker-precinct-1-html")
    parser.add_argument("--parker-precinct-2-html")
    parser.add_argument("--parker-precinct-3-html")
    parser.add_argument("--parker-precinct-4-html")
    parser.add_argument("--ector-court-html")
    parser.add_argument("--killeen-council-html")
    parser.add_argument("--grayson-officials-html")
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
        fortbend = FB.download_pages(raw)
        montgomery = MC.download_pages(raw)
        williamson = WR.download_pages(raw)
        cameron = CB.download_pages(raw)
        brazoria = BR.download_pages(raw)
        bell = BE.download_pages(raw)
        arlington = AR.download_pages(raw)
        lubbock = LU.download_pages(raw)
        corpus = CC.download_pages(raw)
        hays = HA.download_pages(raw)
        webb = WE.download_pages(raw)
        irving = IR.download_pages(raw)
        lubbock_city = LC.download_pages(raw)
        mclennan = MN.download_pages(raw)
        jefferson = JE.download_pages(raw)
        smith = SM.download_pages(raw)
        garland = GA.download_pages(raw)
        ellis = EL.download_pages(raw)
        frisco = FR.download_pages(raw)
        grand_prairie = GP.download_pages(raw)
        kaufman = KA.download_pages(raw)
        comal = CO.download_pages(raw)
        amarillo = AM.download_pages(raw)
        guadalupe = GU.download_pages(raw)
        parker = PA.download_pages(raw)
        ector = EC.download_pages(raw)
        killeen = KI.download_pages(raw)
        grayson = GR.download_pages(raw)
        randall = RD.download_pages(raw)
        mesquite = MQ.download_pages(raw)
        taylor = TY.download_pages(raw)
        waco = WA.download_pages(raw)
        midland_city = MD.download_pages(raw)
        rockwall = RW.download_pages(raw)
        abilene = AB.download_pages(raw)
        college_station = CS.download_pages(raw)
        gregg = GG.download_pages(raw)
        hunt = HU.download_pages(raw)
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
        fort_bend_elected_html = fortbend["fort-bend-elected.html"]
        fort_bend_court_html = fortbend["fort-bend-court.html"]
        sugar_land_council_html = fortbend["sugar-land-council.html"]
        sugar_land_mayor_html = fortbend["sugar-land-mayor.html"]
        montgomery_court_html = montgomery["montgomery-court.html"]
        montgomery_gov_html = montgomery["montgomery-gov.html"]
        montgomery_clerk_html = montgomery["montgomery-clerk.html"]
        montgomery_sheriff_html = montgomery.get("montgomery-sheriff-admin.html") or montgomery["montgomery-sheriff.html"]
        montgomery_sheriff_url = montgomery.get("montgomery-sheriff-url") or MC.MONTGOMERY_SHERIFF
        montgomery_tax_html = montgomery["montgomery-tax.html"]
        montgomery_treasurer_html = montgomery["montgomery-treasurer.html"]
        montgomery_da_html = montgomery["montgomery-da.html"]
        montgomery_ca_html = montgomery["montgomery-ca.html"]
        montgomery_dc_html = montgomery["montgomery-dc.html"]
        conroe_council_html = montgomery["conroe-council.html"]
        conroe_gov_html = montgomery["conroe-gov.html"]
        conroe_mayor_html = montgomery["conroe-mayor.html"]
        williamson_elected_html = williamson["williamson-elected.html"]
        williamson_court_html = williamson["williamson-court.html"]
        round_rock_members_html = williamson["round-rock-members.html"]
        round_rock_council_html = williamson["round-rock-council.html"]
        cameron_elected_html = cameron["cameron-elected.html"]
        cameron_directory_html = cameron["cameron-directory.html"]
        cameron_court_html = cameron["cameron-court.html"]
        cameron_da_html = cameron["cameron-da.html"]
        brownsville_commission_html = cameron["brownsville-commission.html"]
        brownsville_mayor_html = cameron["brownsville-mayor.html"]
        brazoria_home_html = brazoria["brazoria-home.html"]
        brazoria_court_html = brazoria["brazoria-court.html"]
        brazoria_sheriff_html = brazoria["brazoria-sheriff.html"]
        brazoria_dc_html = brazoria["brazoria-dc.html"]
        brazoria_tax_html = brazoria["brazoria-tax.html"]
        brazoria_treasurer_html = brazoria["brazoria-treasurer.html"]
        bell_elected_html = bell["bell-elected.html"]
        bell_court_html = bell["bell-court.html"]
        arlington_council_html = arlington["arlington-council.html"]
        lubbock_court_html = lubbock["lubbock-court.html"]
        lubbock_clerk_html = lubbock["lubbock-clerk.html"]
        lubbock_dc_html = lubbock["lubbock-dc.html"]
        lubbock_da_html = lubbock["lubbock-da.html"]
        lubbock_sheriff_html = lubbock["lubbock-sheriff.html"]
        lubbock_tax_html = lubbock["lubbock-tax.html"]
        lubbock_treasurer_html = lubbock["lubbock-treasurer.html"]
        corpus_council_html = corpus["corpus-council.html"]
        corpus_mayor_html = corpus["corpus-mayor.html"]
        hays_elected_html = hays["hays-elected.html"]
        webb_home_html = webb["webb-home.html"]
        irving_council_html = irving["irving-council.html"]
        lubbock_mayor_html = lubbock_city["lubbock-city-mayor.html"]
        lubbock_city_council_html = lubbock_city["lubbock-city-council.html"]
        mclennan_pages = mclennan["pages"]
        jefferson_pages = jefferson["pages"]
        smith_pages = smith["pages"]
        garland_council_html = garland["garland-council.html"]
        ellis_judge_html = ellis["ellis-judge.html"]
        ellis_directory_html = ellis["ellis-directory.html"]
        frisco_council_html = frisco["frisco-council.html"]
        grand_prairie_council_html = grand_prairie["grand-prairie-council.html"]
        kaufman_pages = kaufman["pages"]
        comal_pages = comal["pages"]
        amarillo_council_html = amarillo["amarillo-council.html"]
        guadalupe_pages = guadalupe["pages"]
        parker_pages = parker["pages"]
        ector_court_html = ector["ector-court.html"]
        killeen_council_html = killeen["killeen-council.html"]
        grayson_officials_html = grayson["grayson-officials.html"]
        randall_pages = randall
        mesquite_pages = mesquite
        taylor_pages = taylor
        waco_pages = waco
        midland_city_pages = midland_city
        rockwall_pages = rockwall
        abilene_pages = abilene
        college_station_pages = college_station
        gregg_pages = gregg
        hunt_pages = hunt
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
            args.fort_bend_elected_html, args.sugar_land_council_html,
            args.montgomery_court_html, args.conroe_council_html,
            args.williamson_elected_html, args.round_rock_members_html,
            args.cameron_elected_html, args.brownsville_commission_html,
            args.brazoria_home_html, args.bell_elected_html, args.arlington_council_html,
            args.lubbock_court_html, args.corpus_council_html, args.corpus_mayor_html,
            args.hays_elected_html, args.webb_home_html, args.irving_council_html,
            args.lubbock_mayor_html, args.lubbock_city_council_html,
            args.mclennan_judge_html, args.mclennan_precinct_1_html, args.mclennan_precinct_2_html,
            args.mclennan_precinct_3_html, args.mclennan_precinct_4_html, args.mclennan_clerk_html,
            args.mclennan_sheriff_html, args.mclennan_treasurer_html, args.mclennan_dc_html,
            args.jefferson_judge_html, args.jefferson_precinct_1_html, args.jefferson_precinct_2_html,
            args.jefferson_precinct_3_html, args.jefferson_precinct_4_html, args.smith_judge_html, args.smith_precinct_1_html,
            args.smith_precinct_2_html, args.smith_precinct_3_html, args.smith_precinct_4_html,
            args.smith_clerk_html, args.smith_dc_html, args.smith_da_html, args.smith_tax_html,
            args.smith_treasurer_html, args.garland_council_html, args.ellis_judge_html,
            args.ellis_directory_html, args.frisco_council_html, args.grand_prairie_council_html,
        ]
        if not all(required):
            parser.error("provide --download or official HTML paths for Houston, Austin/Travis, Fort Worth/Tarrant, Dallas/Dallas County, San Antonio/Bexar, El Paso/El Paso County, Collin County/Plano, Denton County/Denton, Hidalgo County/McAllen, Fort Bend County/Sugar Land, Montgomery County/Conroe, Williamson County/Round Rock, Cameron County/Brownsville, Brazoria County, Bell County, Arlington, Lubbock County, Corpus Christi, Hays County, Webb County, Irving, Lubbock city, McLennan County, Jefferson County, Smith County, Garland, Ellis County, Frisco, and Grand Prairie")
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
        fort_bend_elected_html = FB.read_html(args.fort_bend_elected_html)
        fort_bend_court_html = FB.read_html(args.fort_bend_court_html) if args.fort_bend_court_html else ""
        sugar_land_council_html = FB.read_html(args.sugar_land_council_html)
        sugar_land_mayor_html = FB.read_html(args.sugar_land_mayor_html) if args.sugar_land_mayor_html else ""
        montgomery_court_html = MC.read_html(args.montgomery_court_html)
        montgomery_gov_html = MC.read_html(args.montgomery_gov_html) if args.montgomery_gov_html else ""
        montgomery_clerk_html = MC.read_html(args.montgomery_clerk_html) if args.montgomery_clerk_html else ""
        montgomery_sheriff_html = MC.read_html(args.montgomery_sheriff_html) if args.montgomery_sheriff_html else ""
        montgomery_sheriff_url = MC.sheriff_admin_url(montgomery_sheriff_html) or MC.MONTGOMERY_SHERIFF
        montgomery_tax_html = MC.read_html(args.montgomery_tax_html) if args.montgomery_tax_html else ""
        montgomery_treasurer_html = MC.read_html(args.montgomery_treasurer_html) if args.montgomery_treasurer_html else ""
        montgomery_da_html = MC.read_html(args.montgomery_da_html) if args.montgomery_da_html else ""
        montgomery_ca_html = MC.read_html(args.montgomery_ca_html) if args.montgomery_ca_html else ""
        montgomery_dc_html = MC.read_html(args.montgomery_dc_html) if args.montgomery_dc_html else ""
        conroe_council_html = MC.read_html(args.conroe_council_html)
        conroe_gov_html = MC.read_html(args.conroe_gov_html) if args.conroe_gov_html else ""
        conroe_mayor_html = MC.read_html(args.conroe_mayor_html) if args.conroe_mayor_html else ""
        williamson_elected_html = WR.read_html(args.williamson_elected_html)
        williamson_court_html = WR.read_html(args.williamson_court_html) if args.williamson_court_html else ""
        round_rock_members_html = WR.read_html(args.round_rock_members_html)
        round_rock_council_html = WR.read_html(args.round_rock_council_html) if args.round_rock_council_html else ""
        cameron_elected_html = CB.read_html(args.cameron_elected_html)
        cameron_directory_html = CB.read_html(args.cameron_directory_html) if args.cameron_directory_html else ""
        cameron_court_html = CB.read_html(args.cameron_court_html) if args.cameron_court_html else ""
        cameron_da_html = CB.read_html(args.cameron_da_html) if args.cameron_da_html else ""
        brownsville_commission_html = CB.read_html(args.brownsville_commission_html)
        brownsville_mayor_html = CB.read_html(args.brownsville_mayor_html) if args.brownsville_mayor_html else ""
        brazoria_home_html = BR.read_html(args.brazoria_home_html)
        brazoria_court_html = BR.read_html(args.brazoria_court_html) if args.brazoria_court_html else ""
        brazoria_sheriff_html = BR.read_html(args.brazoria_sheriff_html) if args.brazoria_sheriff_html else ""
        brazoria_dc_html = BR.read_html(args.brazoria_dc_html) if args.brazoria_dc_html else ""
        brazoria_tax_html = BR.read_html(args.brazoria_tax_html) if args.brazoria_tax_html else ""
        brazoria_treasurer_html = BR.read_html(args.brazoria_treasurer_html) if args.brazoria_treasurer_html else ""
        bell_elected_html = BE.read_html(args.bell_elected_html)
        bell_court_html = BE.read_html(args.bell_court_html) if args.bell_court_html else ""
        arlington_council_html = AR.read_html(args.arlington_council_html)
        lubbock_court_html = LU.read_html(args.lubbock_court_html)
        lubbock_clerk_html = LU.read_html(args.lubbock_clerk_html) if args.lubbock_clerk_html else ""
        lubbock_dc_html = LU.read_html(args.lubbock_dc_html) if args.lubbock_dc_html else ""
        lubbock_da_html = LU.read_html(args.lubbock_da_html) if args.lubbock_da_html else ""
        lubbock_sheriff_html = LU.read_html(args.lubbock_sheriff_html) if args.lubbock_sheriff_html else ""
        lubbock_tax_html = LU.read_html(args.lubbock_tax_html) if args.lubbock_tax_html else ""
        lubbock_treasurer_html = LU.read_html(args.lubbock_treasurer_html) if args.lubbock_treasurer_html else ""
        corpus_council_html = CC.read_html(args.corpus_council_html)
        corpus_mayor_html = CC.read_html(args.corpus_mayor_html)
        hays_elected_html = HA.read_html(args.hays_elected_html)
        webb_home_html = WE.read_html(args.webb_home_html)
        irving_council_html = IR.read_html(args.irving_council_html)
        lubbock_mayor_html = LC.read_html(args.lubbock_mayor_html)
        lubbock_city_council_html = LC.read_html(args.lubbock_city_council_html)
        mclennan_pages = {
            "county-judge": MN.read_html(args.mclennan_judge_html),
            "commissioner-1": MN.read_html(args.mclennan_precinct_1_html),
            "commissioner-2": MN.read_html(args.mclennan_precinct_2_html),
            "commissioner-3": MN.read_html(args.mclennan_precinct_3_html),
            "commissioner-4": MN.read_html(args.mclennan_precinct_4_html),
            "county-clerk": MN.read_html(args.mclennan_clerk_html),
            "sheriff": MN.read_html(args.mclennan_sheriff_html),
            "treasurer": MN.read_html(args.mclennan_treasurer_html),
            "district-clerk": MN.read_html(args.mclennan_dc_html),
        }
        jefferson_pages = {
            "county-judge": JE.read_html(args.jefferson_judge_html),
            "commissioner-1": JE.read_html(args.jefferson_precinct_1_html),
            "commissioner-2": JE.read_html(args.jefferson_precinct_2_html),
            "commissioner-3": JE.read_html(args.jefferson_precinct_3_html),
            "commissioner-4": JE.read_html(args.jefferson_precinct_4_html),
        }
        smith_pages = {
            "county-judge": SM.read_html(args.smith_judge_html),
            "commissioner-1": SM.read_html(args.smith_precinct_1_html),
            "commissioner-2": SM.read_html(args.smith_precinct_2_html),
            "commissioner-3": SM.read_html(args.smith_precinct_3_html),
            "commissioner-4": SM.read_html(args.smith_precinct_4_html),
            "county-clerk": SM.read_html(args.smith_clerk_html),
            "district-clerk": SM.read_html(args.smith_dc_html),
            "district-attorney": SM.read_html(args.smith_da_html),
            "tax-assessor-collector": SM.read_html(args.smith_tax_html),
            "treasurer": SM.read_html(args.smith_treasurer_html),
        }
        garland_council_html = GA.read_html(args.garland_council_html)
        ellis_judge_html = EL.read_html(args.ellis_judge_html)
        ellis_directory_html = EL.read_html(args.ellis_directory_html)
        frisco_council_html = FR.read_html(args.frisco_council_html)
        grand_prairie_council_html = GP.read_html(args.grand_prairie_council_html)
        kaufman_pages = {
            "county-judge": KA.read_html(args.kaufman_judge_html),
            "commissioner-1": KA.read_html(args.kaufman_precinct_1_html),
            "commissioner-2": KA.read_html(args.kaufman_precinct_2_html),
            "commissioner-3": KA.read_html(args.kaufman_precinct_3_html),
            "commissioner-4": KA.read_html(args.kaufman_precinct_4_html),
        }
        comal_pages = {
            "county-judge": CO.read_html(args.comal_judge_html),
            "commissioner-1": CO.read_html(args.comal_precinct_1_html),
            "commissioner-2": CO.read_html(args.comal_precinct_2_html),
            "commissioner-3": CO.read_html(args.comal_precinct_3_html),
            "commissioner-4": CO.read_html(args.comal_precinct_4_html),
        }
        amarillo_council_html = AM.read_html(args.amarillo_council_html)
        guadalupe_pages = {
            "county-judge": GU.read_html(args.guadalupe_judge_html),
            "commissioner-1": GU.read_html(args.guadalupe_precinct_1_html),
            "commissioner-2": GU.read_html(args.guadalupe_precinct_2_html),
            "commissioner-3": GU.read_html(args.guadalupe_precinct_3_html),
            "commissioner-4": GU.read_html(args.guadalupe_precinct_4_html),
        }
        parker_pages = {
            "county-judge": PA.read_html(args.parker_judge_html),
            "commissioner-1": PA.read_html(args.parker_precinct_1_html),
            "commissioner-2": PA.read_html(args.parker_precinct_2_html),
            "commissioner-3": PA.read_html(args.parker_precinct_3_html),
            "commissioner-4": PA.read_html(args.parker_precinct_4_html),
        }
        ector_court_html = EC.read_html(args.ector_court_html)
        killeen_council_html = KI.read_html(args.killeen_council_html)
        grayson_officials_html = GR.read_html(args.grayson_officials_html)
        fixture_root = Path(__file__).resolve().parent / "fixtures"
        def _fixture_pages(folder, names):
            return {name: (fixture_root / folder / name).read_text(encoding="utf-8") for name in names}
        randall_pages = _fixture_pages("local_randall", ["randall-court.html"])
        mesquite_pages = _fixture_pages("local_mesquite", ["mesquite-council.html"])
        taylor_pages = _fixture_pages("local_taylor", ["taylor-court.html"])
        waco_pages = _fixture_pages("local_waco", ["waco-council.html"])
        midland_city_pages = _fixture_pages("local_midland_city", ["midland-city-council.html"])
        rockwall_pages = _fixture_pages("local_rockwall", ["rockwall-judge.html", "rockwall-precinct-1.html", "rockwall-precinct-2.html", "rockwall-precinct-3.html", "rockwall-precinct-4.html"])
        abilene_pages = _fixture_pages("local_abilene", ["abilene-council.html"])
        college_station_pages = _fixture_pages("local_college_station", ["college-station-council.html"])
        gregg_pages = _fixture_pages("local_gregg", ["gregg-judge.html", "gregg-precinct-1.html", "gregg-precinct-2.html", "gregg-precinct-3.html", "gregg-precinct-4.html"])
        hunt_pages = _fixture_pages("local_hunt", ["hunt-judge.html", "hunt-precinct-1.html", "hunt-precinct-2.html", "hunt-precinct-3.html", "hunt-precinct-4.html"])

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
        FB.build(
            fort_bend_elected_html,
            sugar_land_council_html,
            fort_bend_court_html,
            sugar_land_mayor_html,
            {},
        ),
        MC.build(
            montgomery_court_html,
            conroe_council_html,
            conroe_gov_html,
            montgomery_gov_html,
            montgomery_clerk_html,
            montgomery_sheriff_html,
            montgomery_sheriff_url,
            montgomery_tax_html,
            montgomery_treasurer_html,
            montgomery_da_html,
            montgomery_ca_html,
            montgomery_dc_html,
            conroe_mayor_html,
            {},
        ),
        WR.build(
            williamson_elected_html,
            round_rock_members_html,
            williamson_court_html,
            round_rock_council_html,
            {},
        ),
        CB.build(
            cameron_elected_html,
            brownsville_commission_html,
            cameron_directory_html,
            cameron_court_html,
            cameron_da_html,
            brownsville_mayor_html,
            {},
        ),
        BR.build(
            brazoria_home_html,
            brazoria_court_html,
            brazoria_sheriff_html,
            brazoria_dc_html,
            brazoria_tax_html,
            brazoria_treasurer_html,
            {},
        ),
        BE.build(bell_elected_html, bell_court_html, {}),
        AR.build(arlington_council_html, {}),
        LU.build(
            lubbock_court_html,
            lubbock_clerk_html,
            lubbock_dc_html,
            lubbock_da_html,
            lubbock_sheriff_html,
            lubbock_tax_html,
            lubbock_treasurer_html,
            {},
        ),
        CC.build(corpus_council_html, corpus_mayor_html, {}),
        HA.build(hays_elected_html, {}),
        WE.build(webb_home_html, {}),
        IR.build(irving_council_html, {}),
        LC.build(lubbock_mayor_html, lubbock_city_council_html, {}),
        MN.build(mclennan_pages, {}),
        JE.build(jefferson_pages, {}),
        SM.build(smith_pages, {}),
        GA.build(garland_council_html, {}),
        EL.build(ellis_judge_html, ellis_directory_html, {}),
        FR.build(frisco_council_html, {}),
        GP.build(grand_prairie_council_html, {}),
        KA.build(kaufman_pages, {}),
        CO.build(comal_pages, {}),
        AM.build(amarillo_council_html, {}),
        GU.build(guadalupe_pages, {}),
        PA.build(parker_pages, {}),
        EC.build(ector_court_html, {}),
        KI.build(killeen_council_html, {}),
        GR.build(grayson_officials_html, {}),
        RD.build(randall_pages, {}),
        MQ.build(mesquite_pages, {}),
        TY.build(taylor_pages, {}),
        WA.build(waco_pages, {}),
        MD.build(midland_city_pages, {}),
        RW.build(rockwall_pages, {}),
        AB.build(abilene_pages, {}),
        CS.build(college_station_pages, {}),
        GG.build(gregg_pages, {}),
        HU.build(hunt_pages, {}),
    ]
    snapshot, profiles, claims = merge_texas_snapshots(*built)
    write_local_outputs(snapshot, profiles, claims)
    print("wrote", SITE / "local-officials.json", "officials", snapshot["official_count"], "skipped", len(snapshot["skipped"]))
    return snapshot


if __name__ == "__main__":
    main()
