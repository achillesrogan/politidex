"""Election-office snapshot covers every state, DC, and territory."""
import sys
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E

failures = []
NEEDED = {
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID", "IL", "IN",
    "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH",
    "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT",
    "VT", "VA", "WA", "WV", "WI", "WY", "AS", "GU", "MP", "PR", "VI",
}


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def main():
    doc = E.build_document(retrieved_at="2026-12-25T00:00:00+00:00")
    codes = set(doc["offices"])
    check("covers 50 states, DC, and territories", codes == NEEDED, f"missing {sorted(NEEDED - codes)} extra {sorted(codes - NEEDED)}")
    check("office_count matches", doc["office_count"] == len(NEEDED))
    check("Vote.gov is the federal voting link", doc["vote_gov_url"] == "https://vote.gov/")
    check("FEC directory is the source", "fec.gov" in doc["source_url"])
    for code, row in doc["offices"].items():
        parsed = urlparse(row["election_url"])
        check(f"{code} uses https", parsed.scheme == "https")
        check(f"{code} host is accepted", E.official_host(row["election_url"]), row["election_url"])
        check(f"{code} includes Vote.gov", row["vote_gov_url"] == "https://vote.gov/")
        check(f"{code} has an address-lookup link", bool(row["address_lookup_url"]))
    texas = doc["offices"]["TX"]
    check("Texas SOS elections URL is official", texas["election_url"].startswith("https://www.sos.texas.gov/elections"))
    check("Texas statewide candidate listing is the SOS page", texas["statewide_candidates_url"] == "https://www.sos.texas.gov/elections/find-current-election-information")
    check("Texas voter registration uses VoteTexas", texas["voter_registration_url"].startswith("https://www.votetexas.gov/"))
    check("Texas Who Represents Me is the Capitol lookup", texas["who_represents_me_url"] == "https://wrm.capitol.texas.gov/")
    local = doc.get("local_offices") or {}
    harris = local.get("48201") or {}
    houston = local.get("4835000") or {}
    travis = local.get("48453") or {}
    austin = local.get("4805000") or {}
    tarrant = local.get("48439") or {}
    fortworth = local.get("4827000") or {}
    dallas_county = local.get("48113") or {}
    dallas = local.get("4819000") or {}
    bexar = local.get("48029") or {}
    sanantonio = local.get("4865000") or {}
    elpaso_county = local.get("48141") or {}
    elpaso = local.get("4824000") or {}
    collin = local.get("48085") or {}
    plano = local.get("4858016") or {}
    denton_county = local.get("48121") or {}
    denton = local.get("4819972") or {}
    hidalgo = local.get("48215") or {}
    mcallen = local.get("4845384") or {}
    fort_bend = local.get("48157") or {}
    sugar_land = local.get("4870808") or {}
    montgomery = local.get("48339") or {}
    conroe = local.get("4816432") or {}
    williamson = local.get("48491") or {}
    round_rock = local.get("4863500") or {}
    cameron = local.get("48061") or {}
    brownsville = local.get("4810768") or {}
    brazoria = local.get("48039") or {}
    bell = local.get("48027") or {}
    arlington = local.get("4804000") or {}
    lubbock_county = local.get("48303") or {}
    corpus = local.get("4817000") or {}
    hays = local.get("48209") or {}
    webb = local.get("48479") or {}
    irving = local.get("4837000") or {}
    lubbock_city = local.get("4845000") or {}
    mclennan = local.get("48309") or {}
    jefferson = local.get("48245") or {}
    smith = local.get("48423") or {}
    garland = local.get("4829000") or {}
    ellis = local.get("48139") or {}
    frisco = local.get("4827684") or {}
    grand_prairie = local.get("4830464") or {}
    kaufman = local.get("48257") or {}
    comal = local.get("48091") or {}
    amarillo = local.get("4803000") or {}
    guadalupe = local.get("48187") or {}
    parker = local.get("48367") or {}
    ector = local.get("48135") or {}
    killeen = local.get("4839148") or {}
    grayson = local.get("48181") or {}
    randall = local.get("48381") or {}
    mesquite = local.get("4847892") or {}
    taylor = local.get("48441") or {}
    waco = local.get("4876000") or {}
    midland = local.get("4848072") or {}
    rockwall = local.get("48397") or {}
    abilene = local.get("4801000") or {}
    college_station = local.get("4815976") or {}
    gregg = local.get("48183") or {}
    hunt = local.get("48231") or {}
    check("Harris County local offices are present", harris.get("name") == "Harris County")
    check("Houston local offices are present", houston.get("name") == "City of Houston")
    check("Travis County local offices are present", travis.get("name") == "Travis County")
    check("Austin local offices are present", austin.get("name") == "City of Austin")
    check("Tarrant County local offices are present", tarrant.get("name") == "Tarrant County")
    check("Fort Worth local offices are present", fortworth.get("name") == "City of Fort Worth")
    check("Dallas County local offices are present", dallas_county.get("name") == "Dallas County")
    check("Dallas local offices are present", dallas.get("name") == "City of Dallas")
    check("Bexar County local offices are present", bexar.get("name") == "Bexar County")
    check("San Antonio local offices are present", sanantonio.get("name") == "City of San Antonio")
    check("El Paso County local offices are present", elpaso_county.get("name") == "El Paso County")
    check("El Paso local offices are present", elpaso.get("name") == "City of El Paso")
    check("Collin County local offices are present", collin.get("name") == "Collin County")
    check("Plano local offices are present", plano.get("name") == "City of Plano")
    check("Denton County local offices are present", denton_county.get("name") == "Denton County")
    check("Denton local offices are present", denton.get("name") == "City of Denton")
    check("Hidalgo County local offices are present", hidalgo.get("name") == "Hidalgo County")
    check("McAllen local offices are present", mcallen.get("name") == "City of McAllen")
    check("Fort Bend County local offices are present", fort_bend.get("name") == "Fort Bend County")
    check("Sugar Land local offices are present", sugar_land.get("name") == "City of Sugar Land")
    check("Montgomery County local offices are present", montgomery.get("name") == "Montgomery County")
    check("Conroe local offices are present", conroe.get("name") == "City of Conroe")
    check("Williamson County local offices are present", williamson.get("name") == "Williamson County")
    check("Round Rock local offices are present", round_rock.get("name") == "City of Round Rock")
    check("Cameron County local offices are present", cameron.get("name") == "Cameron County")
    check("Brownsville local offices are present", brownsville.get("name") == "City of Brownsville")
    check("Brazoria County local offices are present", brazoria.get("name") == "Brazoria County")
    check("Bell County local offices are present", bell.get("name") == "Bell County")
    check("Arlington local offices are present", arlington.get("name") == "City of Arlington")
    check("Lubbock County local offices are present", lubbock_county.get("name") == "Lubbock County")
    check("Corpus Christi local offices are present", corpus.get("name") == "City of Corpus Christi")
    check("Hays County local offices are present", hays.get("name") == "Hays County")
    check("Webb County local offices are present", webb.get("name") == "Webb County")
    check("Irving local offices are present", irving.get("name") == "City of Irving")
    check("Lubbock city local offices are present", lubbock_city.get("name") == "City of Lubbock")
    check("McLennan County local offices are present", mclennan.get("name") == "McLennan County")
    check("Jefferson County local offices are present", jefferson.get("name") == "Jefferson County")
    check("Smith County local offices are present", smith.get("name") == "Smith County")
    check("Garland local offices are present", garland.get("name") == "City of Garland")
    check("Ellis County local offices are present", ellis.get("name") == "Ellis County")
    check("Frisco local offices are present", frisco.get("name") == "City of Frisco")
    check("Grand Prairie local offices are present", grand_prairie.get("name") == "City of Grand Prairie")
    check("Kaufman County local offices are present", kaufman.get("name") == "Kaufman County")
    check("Comal County local offices are present", comal.get("name") == "Comal County")
    check("Amarillo local offices are present", amarillo.get("name") == "City of Amarillo")
    check("Guadalupe County local offices are present", guadalupe.get("name") == "Guadalupe County")
    check("Parker County local offices are present", parker.get("name") == "Parker County")
    check("Ector County local offices are present", ector.get("name") == "Ector County")
    check("Killeen local offices are present", killeen.get("name") == "City of Killeen")
    check("Grayson County local offices are present", grayson.get("name") == "Grayson County")
    check("Randall County local offices are present", randall.get("name") == "Randall County")
    check("Mesquite local offices are present", mesquite.get("name") == "City of Mesquite")
    check("Taylor County local offices are present", taylor.get("name") == "Taylor County")
    check("Waco local offices are present", waco.get("name") == "City of Waco")
    check("Midland local offices are present", midland.get("name") == "City of Midland")
    check("Rockwall County local offices are present", rockwall.get("name") == "Rockwall County")
    check("Abilene local offices are present", abilene.get("name") == "City of Abilene")
    check("College Station local offices are present", college_station.get("name") == "City of College Station")
    check("Gregg County local offices are present", gregg.get("name") == "Gregg County")
    check("Hunt County local offices are present", hunt.get("name") == "Hunt County")
    harris_urls = [item["url"] for item in harris.get("offices") or []]
    houston_urls = [item["url"] for item in houston.get("offices") or []]
    travis_urls = [item["url"] for item in travis.get("offices") or []]
    austin_urls = [item["url"] for item in austin.get("offices") or []]
    tarrant_urls = [item["url"] for item in tarrant.get("offices") or []]
    fortworth_urls = [item["url"] for item in fortworth.get("offices") or []]
    dallas_county_urls = [item["url"] for item in dallas_county.get("offices") or []]
    dallas_urls = [item["url"] for item in dallas.get("offices") or []]
    bexar_urls = [item["url"] for item in bexar.get("offices") or []]
    sanantonio_urls = [item["url"] for item in sanantonio.get("offices") or []]
    elpaso_county_urls = [item["url"] for item in elpaso_county.get("offices") or []]
    elpaso_urls = [item["url"] for item in elpaso.get("offices") or []]
    collin_urls = [item["url"] for item in collin.get("offices") or []]
    plano_urls = [item["url"] for item in plano.get("offices") or []]
    denton_county_urls = [item["url"] for item in denton_county.get("offices") or []]
    denton_urls = [item["url"] for item in denton.get("offices") or []]
    hidalgo_urls = [item["url"] for item in hidalgo.get("offices") or []]
    mcallen_urls = [item["url"] for item in mcallen.get("offices") or []]
    fort_bend_urls = [item["url"] for item in fort_bend.get("offices") or []]
    sugar_land_urls = [item["url"] for item in sugar_land.get("offices") or []]
    montgomery_urls = [item["url"] for item in montgomery.get("offices") or []]
    conroe_urls = [item["url"] for item in conroe.get("offices") or []]
    williamson_urls = [item["url"] for item in williamson.get("offices") or []]
    round_rock_urls = [item["url"] for item in round_rock.get("offices") or []]
    cameron_urls = [item["url"] for item in cameron.get("offices") or []]
    brownsville_urls = [item["url"] for item in brownsville.get("offices") or []]
    brazoria_urls = [item["url"] for item in brazoria.get("offices") or []]
    bell_urls = [item["url"] for item in bell.get("offices") or []]
    arlington_urls = [item["url"] for item in arlington.get("offices") or []]
    lubbock_county_urls = [item["url"] for item in lubbock_county.get("offices") or []]
    corpus_urls = [item["url"] for item in corpus.get("offices") or []]
    hays_urls = [item["url"] for item in hays.get("offices") or []]
    webb_urls = [item["url"] for item in webb.get("offices") or []]
    irving_urls = [item["url"] for item in irving.get("offices") or []]
    lubbock_city_urls = [item["url"] for item in lubbock_city.get("offices") or []]
    mclennan_urls = [item["url"] for item in mclennan.get("offices") or []]
    jefferson_urls = [item["url"] for item in jefferson.get("offices") or []]
    smith_urls = [item["url"] for item in smith.get("offices") or []]
    garland_urls = [item["url"] for item in garland.get("offices") or []]
    ellis_urls = [item["url"] for item in ellis.get("offices") or []]
    frisco_urls = [item["url"] for item in frisco.get("offices") or []]
    grand_prairie_urls = [item["url"] for item in grand_prairie.get("offices") or []]
    kaufman_urls = [item["url"] for item in kaufman.get("offices") or []]
    comal_urls = [item["url"] for item in comal.get("offices") or []]
    amarillo_urls = [item["url"] for item in amarillo.get("offices") or []]
    guadalupe_urls = [item["url"] for item in guadalupe.get("offices") or []]
    parker_urls = [item["url"] for item in parker.get("offices") or []]
    ector_urls = [item["url"] for item in ector.get("offices") or []]
    killeen_urls = [item["url"] for item in killeen.get("offices") or []]
    grayson_urls = [item["url"] for item in grayson.get("offices") or []]
    check("Harris County Clerk Elections uses harrisvotes.com", "https://www.harrisvotes.com/" in harris_urls)
    check("Harris County government link is official", "https://www.harriscountytx.gov/" in harris_urls)
    check("Houston City Secretary elections link is official", "https://www.houstontx.gov/citysec/" in houston_urls)
    check("Travis County Clerk Elections uses votetravis.gov", "https://votetravis.gov/" in travis_urls)
    check("Austin City Clerk elections link is official", "https://www.austintexas.gov/clerk/programs/elections" in austin_urls)
    check("Tarrant County Elections link is official", "https://www.tarrantcountytx.gov/en/elections.html" in tarrant_urls)
    check("Fort Worth City Secretary elections link is official", "https://www.fortworthtexas.gov/departments/citysecretary/elections" in fortworth_urls)
    check("Dallas County Elections uses dallascountyvotes.org", "https://www.dallascountyvotes.org/" in dallas_county_urls)
    check("Dallas City Secretary elections link is official", "https://dallascityhall.com/government/citysecretary/elections/Pages/elections.aspx" in dallas_urls)
    check("Bexar County Elections Department link is official", "https://www.bexar.org/m/directory/department?did=40" in bexar_urls)
    check("San Antonio City Clerk elections link is official", "https://www.sa.gov/Directory/Departments/OCC/Government/Elections-Campaign-Finance/Elections" in sanantonio_urls)
    check("El Paso County Elections uses epcountyvotes.com", "https://www.epcountyvotes.com/" in elpaso_county_urls)
    check("El Paso City Clerk elections link is official", "https://www2.elpasotexas.gov/municipal-clerk/CCElectionDocs/elections/" in elpaso_urls)
    check("Collin County Elections link is official", "https://www.collincountytx.gov/elections" in collin_urls)
    check("Plano Elections link is official", "https://www.plano.gov/elections" in plano_urls)
    check("Denton County Elections uses votedenton.gov", "https://www.votedenton.gov/" in denton_county_urls)
    check("Denton Elections link is official", "https://www.cityofdenton.com/421/Elections" in denton_urls)
    check("Hidalgo County Elections Department link is official", "https://www.hidalgocounty.us/105/Elections-Department" in hidalgo_urls)
    check("McAllen City Secretary elections link is official", "https://mcallen.net/departments/secretary/city-elections" in mcallen_urls)
    check("Fort Bend County Elections link is official", "https://www.fortbendcountytx.gov/government/departments/elections-voter-registration" in fort_bend_urls)
    check("Sugar Land City Clerk elections link is official", "https://www.sugarlandtx.gov/101/City-Clerk" in sugar_land_urls)
    check("Montgomery County Elections link is official", "https://elections.mctx.org/" in montgomery_urls)
    check("Conroe Elections link is official", "https://www.cityofconroe.org/government/elections.php" in conroe_urls)
    check("Williamson County Elections link is official", "https://www.wilcotx.gov/elections" in williamson_urls)
    check("Round Rock Elections link is official", "https://www.roundrocktexas.gov/city-departments/administration/city-clerk/elections-elecciones/" in round_rock_urls)
    check("Cameron County Elections link is official", "https://www.cameroncountytx.gov/elections/" in cameron_urls)
    check("Brownsville Elections link is official", "https://www.brownsvilletx.gov/2458/Elections-Resources" in brownsville_urls)
    check("Brazoria County link is official", "https://www.brazoriacountytx.gov/" in brazoria_urls)
    check("Bell County Elections link is official", "https://www.bellcountytx.com/departments/elections/index.php" in bell_urls)
    check("Arlington City Secretary link is official", "https://www.arlingtontx.gov/Government/City-Government/City-Secretary" in arlington_urls)
    check("Lubbock County voter registration link is official", "https://www.lubbockcounty.gov/i_want_to/register_to_vote.php" in lubbock_county_urls)
    check("Corpus Christi Elections link is official", "https://www.corpuschristitx.gov/department-directory/city-secretary/elections/" in corpus_urls)
    check("Hays County Elections link is official", "https://www.hayscountytx.gov/27/Elections" in hays_urls)
    check("Webb County Elections link is official", "https://www.webbcountytx.gov/291/Elections" in webb_urls)
    check("Irving Elections link is official", "https://www.irvingtx.gov/elections" in irving_urls)
    check("Lubbock city Elections link is official", "https://ci.lubbock.tx.us/251/Elections-Elecciones" in lubbock_city_urls)
    check("McLennan County Elections link is official", "https://www.mclennan.gov/337/Elections" in mclennan_urls)
    check("Jefferson County link is official", "https://jeffersoncountytx.gov/" in jefferson_urls)
    check("Smith County Elections link is official", "https://www.smith-county.com/213/Elections" in smith_urls)
    check("Garland Elections link is official", "https://www.garlandtx.gov/elections" in garland_urls)
    check("Ellis County Elections link is official", "https://www.elliscountytx.gov/312/Elections" in ellis_urls)
    check("Frisco Elections link is official", "https://www.friscotexas.gov/elections" in frisco_urls)
    check("Grand Prairie Elections link is official", "https://www.gptx.org/Government/Mayor-and-City-Council/Elections" in grand_prairie_urls)
    check("Kaufman County Elections link is official", "https://www.kaufmancounty.net/237/Elections" in kaufman_urls)
    check("Comal County voter information link is official", "https://www.comalcounty.gov/193" in comal_urls)
    check("Amarillo Elections link is official", "https://www.amarillo.gov/city-elections/" in amarillo_urls)
    check("Guadalupe County Elections link is official", "https://www.guadalupetx.gov/page/elections.home" in guadalupe_urls)
    check("Parker County Elections link is official", "https://www.parkercountytx.com/165/Elections" in parker_urls)
    check("Ector County Elections link is official", "https://www.co.ector.tx.us/271/Elections" in ector_urls)
    check("Killeen Elections link is official", "https://www.killeentexas.gov/27/Elections" in killeen_urls)
    check("Grayson County Elections link is official", "https://www.co.grayson.tx.us/page/elec.home" in grayson_urls)
    randall_urls = [item["url"] for item in randall.get("offices") or []]
    mesquite_urls = [item["url"] for item in mesquite.get("offices") or []]
    taylor_urls = [item["url"] for item in taylor.get("offices") or []]
    waco_urls = [item["url"] for item in waco.get("offices") or []]
    midland_urls = [item["url"] for item in midland.get("offices") or []]
    rockwall_urls = [item["url"] for item in rockwall.get("offices") or []]
    abilene_urls = [item["url"] for item in abilene.get("offices") or []]
    college_station_urls = [item["url"] for item in college_station.get("offices") or []]
    gregg_urls = [item["url"] for item in gregg.get("offices") or []]
    hunt_urls = [item["url"] for item in hunt.get("offices") or []]
    check("Randall County voter registration link is official", "https://www.randallcounty.gov/171/Voter-Registration" in randall_urls)
    check("Mesquite Elections link is official", "https://www.cityofmesquite.com/152/Elections" in mesquite_urls)
    check("Taylor County Elections link is official", "https://taylorcounty.texas.gov/212/Elections" in taylor_urls)
    check("Waco Elections link is official", "https://www.waco-texas.com/Government/Elections" in waco_urls)
    check("Midland Elections link is official", "https://www.midlandtexas.gov/148/City-Secretary" in midland_urls)
    check("Rockwall County Elections link is official", "https://www.rockwallvotes.com/" in rockwall_urls)
    check("Abilene Elections link is official", "https://www.abilenetx.gov/Elections" in abilene_urls)
    check("College Station Elections link is official", "https://www.cstx.gov/your-government/elections/" in college_station_urls)
    check("Gregg County Elections link is official", "https://www.co.gregg.tx.us/departments/elections" in gregg_urls)
    check("Hunt County Elections link is official", "https://www.huntcounty.net/page/electionscommission" in hunt_urls)
    local_urls = (
        harris_urls + houston_urls + travis_urls + austin_urls + tarrant_urls + fortworth_urls
        + dallas_county_urls + dallas_urls + bexar_urls + sanantonio_urls
        + elpaso_county_urls + elpaso_urls + collin_urls + plano_urls
        + denton_county_urls + denton_urls + hidalgo_urls + mcallen_urls
        + fort_bend_urls + sugar_land_urls + montgomery_urls + conroe_urls
        + williamson_urls + round_rock_urls + cameron_urls + brownsville_urls
        + brazoria_urls + bell_urls + arlington_urls + lubbock_county_urls
        + corpus_urls + hays_urls + webb_urls + irving_urls
        + lubbock_city_urls + mclennan_urls + jefferson_urls + smith_urls
        + garland_urls + ellis_urls + frisco_urls + grand_prairie_urls
        + kaufman_urls + comal_urls + amarillo_urls + guadalupe_urls + parker_urls + ector_urls + killeen_urls + grayson_urls
        + randall_urls + mesquite_urls + taylor_urls + waco_urls + midland_urls + rockwall_urls + abilene_urls + college_station_urls + gregg_urls + hunt_urls
        + [harris.get("lookup_url"), houston.get("lookup_url"), travis.get("lookup_url"), austin.get("lookup_url"), tarrant.get("lookup_url"), fortworth.get("lookup_url"), dallas_county.get("lookup_url"), dallas.get("lookup_url"), bexar.get("lookup_url"), sanantonio.get("lookup_url"), elpaso_county.get("lookup_url"), elpaso.get("lookup_url"), collin.get("lookup_url"), plano.get("lookup_url"), denton_county.get("lookup_url"), denton.get("lookup_url"), hidalgo.get("lookup_url"), mcallen.get("lookup_url"), fort_bend.get("lookup_url"), sugar_land.get("lookup_url"), montgomery.get("lookup_url"), conroe.get("lookup_url"), williamson.get("lookup_url"), round_rock.get("lookup_url"), cameron.get("lookup_url"), brownsville.get("lookup_url"), brazoria.get("lookup_url"), bell.get("lookup_url"), arlington.get("lookup_url"), lubbock_county.get("lookup_url"), corpus.get("lookup_url"), hays.get("lookup_url"), webb.get("lookup_url"), irving.get("lookup_url"), lubbock_city.get("lookup_url"), mclennan.get("lookup_url"), jefferson.get("lookup_url"), smith.get("lookup_url"), garland.get("lookup_url"), ellis.get("lookup_url"), frisco.get("lookup_url"), grand_prairie.get("lookup_url"), kaufman.get("lookup_url"), comal.get("lookup_url"), amarillo.get("lookup_url"), guadalupe.get("lookup_url"), parker.get("lookup_url"), ector.get("lookup_url"), killeen.get("lookup_url"), grayson.get("lookup_url"), randall.get("lookup_url"), mesquite.get("lookup_url"), taylor.get("lookup_url"), waco.get("lookup_url"), midland.get("lookup_url"), rockwall.get("lookup_url"), abilene.get("lookup_url"), college_station.get("lookup_url"), gregg.get("lookup_url"), hunt.get("lookup_url")]
    )
    for url in local_urls:
        check("local office URL is an official local host", E.official_local_host(url), url)
    check("non-official local hosts are rejected", not E.official_local_host("https://ballotpedia.org/") and not E.official_local_host("https://bit.ly/harris") and not E.official_local_host("https://tarrantcounty.com/") and not E.official_local_host("http://dallascityhall.com/") and not E.official_local_host("https://dallascounty.com/") and not E.official_local_host("https://bexar.com/") and not E.official_local_host("https://sa.com/") and not E.official_local_host("https://elpaso.com/") and not E.official_local_host("https://epcounty.org/") and not E.official_local_host("https://plano.com/") and not E.official_local_host("https://collincounty.com/") and not E.official_local_host("https://dentoncounty.com/") and not E.official_local_host("https://cityofdenton.org/") and not E.official_local_host("https://hidalgocounty.com/") and not E.official_local_host("https://mcallen.com/") and not E.official_local_host("https://votedenton.com/") and not E.official_local_host("https://fortbendcounty.com/") and not E.official_local_host("https://sugarland.com/") and not E.official_local_host("https://mctx.com/") and not E.official_local_host("https://cityofconroe.com/") and not E.official_local_host("https://wilco.org/") and not E.official_local_host("https://roundrocktexas.com/") and not E.official_local_host("https://cameroncounty.com/") and not E.official_local_host("https://brownsvilletx.com/") and not E.official_local_host("https://cameroncountyda.com/") and not E.official_local_host("https://brazoriacounty.com/") and not E.official_local_host("https://bellcounty.com/") and not E.official_local_host("https://arlington.com/") and not E.official_local_host("https://lubbockcounty.com/") and not E.official_local_host("https://corpuschristi.com/") and not E.official_local_host("https://hayscounty.com/") and not E.official_local_host("https://webbcounty.com/") and not E.official_local_host("https://irving.com/"))
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("election_offices tests passed")


if __name__ == "__main__":
    main()
