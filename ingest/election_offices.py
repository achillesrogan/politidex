"""Official state and territory election-office URLs for ZIP lookup.

The curated list is taken from the FEC directory of state election offices
and Vote.gov. Only .gov or official state election portals are stored.
This script writes data/build/site/election-offices.json.

  python3 ingest/election_offices.py
"""
from __future__ import annotations

import sys
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUILD, ROOT, now_iso, write_json

SITE = BUILD / "site"
CURATED = ROOT / "data" / "geo" / "election-offices.json"
FEC_DIRECTORY = "https://www.fec.gov/introduction-campaign-finance/how-to-research-public-records/state-election-offices/"
VOTE_GOV = "https://vote.gov/"

# Official websites listed by the FEC state election office directory.
# http URLs from that directory are stored as https.
OFFICES = [
    ("AL", "Alabama", "Elections Division, Office of the Secretary of State", "https://www.sos.alabama.gov/alabama-votes"),
    ("AK", "Alaska", "Division of Elections, Office of the Lieutenant Governor", "https://www.elections.alaska.gov/"),
    ("AZ", "Arizona", "Elections Division, Office of the Secretary of State", "https://azsos.gov/elections"),
    ("AR", "Arkansas", "Elections Division, Office of the Secretary of State", "https://www.sos.arkansas.gov/elections"),
    ("CA", "California", "Elections Division, Office of the Secretary of State", "https://www.sos.ca.gov/elections"),
    ("CO", "Colorado", "Elections Division, Office of the Secretary of State", "https://www.sos.state.co.us/pubs/elections/main.html"),
    ("CT", "Connecticut", "Office of the Secretary of the State, elections", "https://portal.ct.gov/en/SOTS/Common-Elements/V5-Template---Redesign/Elections--Voting--Home-Page"),
    ("DE", "Delaware", "Office of the State Election Commissioner", "https://elections.delaware.gov/"),
    ("DC", "District of Columbia", "Board of Elections", "https://www.dcboe.org/"),
    ("FL", "Florida", "Division of Elections, Florida Department of State", "https://dos.fl.gov/elections/"),
    ("GA", "Georgia", "Elections Division, Office of the Secretary of State", "https://sos.ga.gov/elections-division-georgia-secretary-states-office"),
    ("HI", "Hawaii", "Office of Elections", "https://elections.hawaii.gov/"),
    ("ID", "Idaho", "Idaho Secretary of State elections", "https://voteidaho.gov/"),
    ("IL", "Illinois", "Illinois State Board of Elections", "https://www.elections.il.gov/"),
    ("IN", "Indiana", "Indiana Election Division", "https://www.in.gov/sos/elections/"),
    ("IA", "Iowa", "Office of the Secretary of State", "https://sos.iowa.gov/"),
    ("KS", "Kansas", "Office of the Secretary of State", "https://sos.ks.gov/elections/elections.html"),
    ("KY", "Kentucky", "State Board of Elections", "https://elect.ky.gov/Pages/default.aspx"),
    ("LA", "Louisiana", "Office of the Secretary of State", "https://www.sos.la.gov/"),
    ("ME", "Maine", "Bureau of Corporations, Elections and Commissions", "https://www.maine.gov/sos/cec/elec/index.html"),
    ("MD", "Maryland", "State Board of Elections", "https://www.elections.maryland.gov/"),
    ("MA", "Massachusetts", "Elections Division, Secretary of the Commonwealth", "https://www.sec.state.ma.us/divisions/elections/elections-and-voting.htm"),
    ("MI", "Michigan", "Bureau of Elections, Department of State", "https://www.michigan.gov/sos/elections"),
    ("MN", "Minnesota", "Elections Division, Office of the Secretary of State", "https://www.sos.mn.gov/elections-voting/"),
    ("MS", "Mississippi", "Elections Division, Office of the Secretary of State", "https://www.sos.ms.gov/elections-voting"),
    ("MO", "Missouri", "Office of the Secretary of State, elections", "https://www.sos.mo.gov/elections/"),
    ("MT", "Montana", "Office of the Secretary of State, elections", "https://sosmt.gov/elections/"),
    ("NE", "Nebraska", "Office of the Secretary of State, elections", "https://sos.nebraska.gov/elections"),
    ("NV", "Nevada", "Office of the Secretary of State, elections", "https://www.nvsos.gov/sos/elections"),
    ("NH", "New Hampshire", "Office of the Secretary of State", "https://www.sos.nh.gov/elections"),
    ("NJ", "New Jersey", "Division of Elections", "https://www.nj.gov/state/elections/"),
    ("NM", "New Mexico", "Office of the Secretary of State", "https://www.sos.nm.gov/voting-and-elections/"),
    ("NY", "New York", "New York State Board of Elections", "https://www.elections.ny.gov/"),
    ("NC", "North Carolina", "State Board of Elections", "https://www.ncsbe.gov/"),
    ("ND", "North Dakota", "Office of the Secretary of State, elections", "https://www.sos.nd.gov/elections"),
    ("OH", "Ohio", "Elections Division, Office of the Secretary of State", "https://www.ohiosos.gov/elections/"),
    ("OK", "Oklahoma", "State Election Board", "https://oklahoma.gov/elections.html"),
    ("OR", "Oregon", "Elections Division, Office of the Secretary of State", "https://sos.oregon.gov/elections/pages/default.aspx"),
    ("PA", "Pennsylvania", "Voting and elections, Department of State", "https://www.pa.gov/agencies/vote"),
    ("RI", "Rhode Island", "State Board of Elections", "https://elections.ri.gov/"),
    ("SC", "South Carolina", "State Election Commission", "https://www.scvotes.gov/"),
    ("SD", "South Dakota", "Office of the Secretary of State, elections", "https://sdsos.gov/elections-voting/default.aspx"),
    ("TN", "Tennessee", "Elections Division, Office of the Secretary of State", "https://sos.tn.gov/elections"),
    ("TX", "Texas", "Elections Division, Office of the Secretary of State", "https://www.sos.texas.gov/elections"),
    ("UT", "Utah", "Elections Office, Office of the Lieutenant Governor", "https://vote.utah.gov/"),
    ("VT", "Vermont", "Office of the Secretary of State, elections", "https://sos.vermont.gov/elections/"),
    ("VA", "Virginia", "Virginia Department of Elections", "https://www.elections.virginia.gov/"),
    ("WA", "Washington", "Elections Division, Office of the Secretary of State", "https://www.sos.wa.gov/elections/"),
    ("WV", "West Virginia", "Office of the Secretary of State, elections", "https://sos.wv.gov/elections/Pages/default.aspx"),
    ("WI", "Wisconsin", "Wisconsin Elections Commission", "https://elections.wi.gov/"),
    ("WY", "Wyoming", "Office of the Secretary of State, elections", "https://sos.wyo.gov/Elections/Default.aspx"),
    ("AS", "American Samoa", "Election Office", "https://aselectionoffice.gov/"),
    ("GU", "Guam", "Guam Election Commission", "https://gec.guam.gov/"),
    ("MP", "Northern Mariana Islands", "Commonwealth Election Commission", "https://www.votecnmi.gov.mp/"),
    ("PR", "Puerto Rico", "Puerto Rico State Elections Commission", "https://ww2.ceepur.org/"),
    ("VI", "U.S. Virgin Islands", "Office of the Supervisor of Elections", "https://www.vivote.gov/"),
]


def official_host(url):
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower().rstrip(".")
    if parsed.scheme != "https" or not host:
        return False
    if host.endswith(".gov") or host.endswith(".gov.mp") or host.endswith(".us"):
        return True
    # Official election boards listed by the FEC that are not on a .gov or .us host.
    allowed = {"www.dcboe.org", "dcboe.org", "ww2.ceepur.org", "ceepur.org"}
    return host in allowed


LOCAL_HOSTS = {
    "houstontx.gov",
    "harriscountytx.gov",
    "harrisvotes.com",
    "austintexas.gov",
    "traviscountytx.gov",
    "votetravis.gov",
    "fortworthtexas.gov",
    "tarrantcountytx.gov",
    "dallascityhall.com",
    "dallascounty.org",
    "dallascountyvotes.org",
    "sa.gov",
    "sanantonio.gov",
    "bexar.org",
    "elpasotexas.gov",
    "epcounty.com",
    "epcountytx.gov",
    "epcountyvotes.com",
    "epcountyvotestx.gov",
    "collincountytx.gov",
    "plano.gov",
    "dentoncounty.gov",
    "votedenton.gov",
    "cityofdenton.com",
    "tx-denton.civicplus.com",
    "hidalgocounty.us",
    "mcallen.net",
    "fortbendcountytx.gov",
    "sugarlandtx.gov",
    "mctx.org",
    "mctxsheriff.org",
    "mctotx.org",
    "mocotreasurer.org",
    "mctxdao.org",
    "cityofconroe.org",
    "wilcotx.gov",
    "tx-williamsoncounty.civicplus.com",
    "roundrocktexas.gov",
    "cameroncountytx.gov",
    "brownsvilletx.gov",
    "tx-brownsville.civicplus.com",
    "brazoriacountytx.gov",
    "bellcountytx.com",
    "arlingtontx.gov",
    "lubbockcounty.gov",
    "corpuschristitx.gov",
    "cctexas.com",
    "hayscountytx.gov",
    "tx-hayscounty.civicplus.com",
    "webbcountytx.gov",
    "tx-webbcounty.civicplus.com",
    "irvingtx.gov",
    "ci.lubbock.tx.us",
    "lubbock.tx.us",
    "tx-lubbock.civicplus.com",
    "mclennan.gov",
    "co.mclennan.tx.us",
    "tx-mclennancounty.civicplus.com",
    "jeffersoncountytx.gov",
    "smith-county.com",
    "garlandtx.gov",
    "elliscountytx.gov",
    "kaufmancounty.net",
    "comalcounty.gov",
    "amarillo.gov",
    "guadalupetx.gov",
    "parkercountytx.com",
    "co.ector.tx.us",
    "ectorcountytx.gov",
    "killeentexas.gov",
    "co.grayson.tx.us",
    "randallcounty.gov",
    "randallcounty.com",
    "cityofmesquite.com",
    "taylorcounty.texas.gov",
    "taylorcountytexas.org",
    "waco-texas.com",
    "midlandtexas.gov",
    "rockwallcountytexas.com",
    "rockwallvotes.com",
    "abilenetx.gov",
    "cstx.gov",
    "co.gregg.tx.us",
    "huntcounty.net",
    "friscotexas.gov",
    "gptx.org",
    "census.gov",
    "sos.state.tx.us",
    "sos.texas.gov",
}


def official_local_host(url):
    parsed = urlparse(str(url or ""))
    host = (parsed.hostname or "").lower().rstrip(".")
    if parsed.scheme != "https" or not host:
        return False
    if host in LOCAL_HOSTS:
        return True
    return any(host.endswith("." + allowed) for allowed in LOCAL_HOSTS)


LOCAL_OFFICES = {
    "48201": {
        "kind": "county",
        "fips": "48201",
        "slug": "harris",
        "name": "Harris County",
        "state": "TX",
        "lookup_url": "https://www.harriscountytx.gov/Harris-County-Commissioner-Court-Precincts",
        "lookup_label": "Harris County Commissioner Court Precincts",
        "lookup_heading": "Official Harris County precinct lookup",
        "split_note": "Split jurisdiction: a Harris County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Harris County Clerk Elections",
                "url": "https://www.harrisvotes.com/",
            },
            {
                "office": "Harris County",
                "url": "https://www.harriscountytx.gov/",
            },
        ],
    },
    "4835000": {
        "kind": "place",
        "fips": "4835000",
        "slug": "houston",
        "name": "City of Houston",
        "state": "TX",
        "lookup_url": "https://www.houstontx.gov/council/whoismycm.html",
        "lookup_label": "Who Is My Council Member?",
        "lookup_heading": "Official Houston council lookup",
        "split_note": "Split jurisdiction: a Houston ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Houston City Secretary / Elections",
                "url": "https://www.houstontx.gov/citysec/",
            },
        ],
    },
    "48453": {
        "kind": "county",
        "fips": "48453",
        "slug": "travis",
        "name": "Travis County",
        "state": "TX",
        "lookup_url": "https://www.traviscountytx.gov/commissioners-court/gis-comm-pct",
        "lookup_label": "Travis County Commissioner Precinct Lookup",
        "lookup_heading": "Official Travis County precinct lookup",
        "split_note": "Split jurisdiction: a Travis County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Travis County Clerk Elections",
                "url": "https://votetravis.gov/",
            },
            {
                "office": "Travis County Voter Lookup",
                "url": "https://votetravis.gov/voter-lookup/",
            },
        ],
    },
    "4805000": {
        "kind": "place",
        "fips": "4805000",
        "slug": "austin",
        "name": "City of Austin",
        "state": "TX",
        "lookup_url": "https://www.austintexas.gov/council/district-map",
        "lookup_label": "City Council District Map",
        "lookup_heading": "Official Austin council district lookup",
        "split_note": "Split jurisdiction: an Austin ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Austin City Clerk / Elections",
                "url": "https://www.austintexas.gov/clerk/programs/elections",
            },
        ],
    },
    "48439": {
        "kind": "county",
        "fips": "48439",
        "slug": "tarrant",
        "name": "Tarrant County",
        "state": "TX",
        "lookup_url": "https://www.tarrantcountytx.gov/en/elections/interactive-maps/voting-precinct-maps.html",
        "lookup_label": "Tarrant County voting precinct maps",
        "lookup_heading": "Official Tarrant County precinct lookup",
        "split_note": "Split jurisdiction: a Tarrant County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Tarrant County Elections",
                "url": "https://www.tarrantcountytx.gov/en/elections.html",
            },
        ],
    },
    "4827000": {
        "kind": "place",
        "fips": "4827000",
        "slug": "fort-worth",
        "name": "City of Fort Worth",
        "state": "TX",
        "lookup_url": "https://www.fortworthtexas.gov/my-area",
        "lookup_label": "My Area council district lookup",
        "lookup_heading": "Official Fort Worth council district lookup",
        "split_note": "Split jurisdiction: a Fort Worth ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Fort Worth City Secretary / Elections",
                "url": "https://www.fortworthtexas.gov/departments/citysecretary/elections",
            },
        ],
    },
    "48113": {
        "kind": "county",
        "fips": "48113",
        "slug": "dallas-county",
        "name": "Dallas County",
        "state": "TX",
        "lookup_url": "https://www.dallascounty.org/government/comcrt/whois.php",
        "lookup_label": "Who is My Commissioner?",
        "lookup_heading": "Official Dallas County commissioner lookup",
        "split_note": "Split jurisdiction: a Dallas County ZIP can overlap more than one commissioner district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "Dallas County Elections Department",
                "url": "https://www.dallascountyvotes.org/",
            },
            {
                "office": "Dallas County Voter Lookup",
                "url": "https://www.dallascountyvotes.org/voters/registration/lookup/",
            },
        ],
    },
    "4819000": {
        "kind": "place",
        "fips": "4819000",
        "slug": "dallas",
        "name": "City of Dallas",
        "state": "TX",
        "lookup_url": "https://dallascityhall.com/government/citysecretary/elections/Pages/MAPS.aspx",
        "lookup_label": "City Council District Map",
        "lookup_heading": "Official Dallas council district lookup",
        "split_note": "Split jurisdiction: a Dallas ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Dallas City Secretary / Elections",
                "url": "https://dallascityhall.com/government/citysecretary/elections/Pages/elections.aspx",
            },
        ],
    },
    "48029": {
        "kind": "county",
        "fips": "48029",
        "slug": "bexar",
        "name": "Bexar County",
        "state": "TX",
        "lookup_url": "https://maps.bexar.org/PrecinctFinder/",
        "lookup_label": "Who Represents Me? Precinct Finder",
        "lookup_heading": "Official Bexar County precinct lookup",
        "split_note": "Split jurisdiction: a Bexar County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Bexar County Elections Department",
                "url": "https://www.bexar.org/m/directory/department?did=40",
            },
        ],
    },
    "4865000": {
        "kind": "place",
        "fips": "4865000",
        "slug": "san-antonio",
        "name": "City of San Antonio",
        "state": "TX",
        "lookup_url": "https://www.sanantonio.gov/Council/Find-My-Council-Member",
        "lookup_label": "Find My Council Member",
        "lookup_heading": "Official San Antonio council district lookup",
        "split_note": "Split jurisdiction: a San Antonio ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of San Antonio City Clerk / Elections",
                "url": "https://www.sa.gov/Directory/Departments/OCC/Government/Elections-Campaign-Finance/Elections",
            },
        ],
    },
    "48141": {
        "kind": "county",
        "fips": "48141",
        "slug": "el-paso-county",
        "name": "El Paso County",
        "state": "TX",
        "lookup_url": "https://epcountyvotestx.gov/maps/county-commissioner-maps",
        "lookup_label": "County Commissioner Precincts 1-4 Maps",
        "lookup_heading": "Official El Paso County precinct lookup",
        "split_note": "Split jurisdiction: an El Paso County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "El Paso County Elections Department",
                "url": "https://www.epcountyvotes.com/",
            },
            {
                "office": "El Paso County Elections",
                "url": "https://epcountyvotestx.gov/",
            },
        ],
    },
    "4824000": {
        "kind": "place",
        "fips": "4824000",
        "slug": "el-paso",
        "name": "City of El Paso",
        "state": "TX",
        "lookup_url": "https://gis.elpasotexas.gov/districting/",
        "lookup_label": "Find Your Representative",
        "lookup_heading": "Official El Paso council district lookup",
        "split_note": "Split jurisdiction: an El Paso ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of El Paso City Clerk / Elections",
                "url": "https://www2.elpasotexas.gov/municipal-clerk/CCElectionDocs/elections/",
            },
        ],
    },
    "48085": {
        "kind": "county",
        "fips": "48085",
        "slug": "collin",
        "name": "Collin County",
        "state": "TX",
        "lookup_url": "https://www.collincountytx.gov/government/commissioners-court/precincts",
        "lookup_label": "Precincts and State Districts",
        "lookup_heading": "Official Collin County precinct lookup",
        "split_note": "Split jurisdiction: a Collin County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Collin County Elections",
                "url": "https://www.collincountytx.gov/elections",
            },
        ],
    },
    "4858016": {
        "kind": "place",
        "fips": "4858016",
        "slug": "plano",
        "name": "City of Plano",
        "state": "TX",
        "lookup_url": "https://www.plano.gov/asset/cc9999c9-3306-450d-92d0-8bbc03356b89",
        "lookup_label": "City Council District Map",
        "lookup_heading": "Official Plano council district lookup",
        "split_note": "Split jurisdiction: a Plano ZIP can overlap more than one City Council place. Every listed council official is shown until an official address lookup confirms the place.",
        "offices": [
            {
                "office": "City of Plano Elections",
                "url": "https://www.plano.gov/elections",
            },
        ],
    },
    "48121": {
        "kind": "county",
        "fips": "48121",
        "slug": "denton-county",
        "name": "Denton County",
        "state": "TX",
        "lookup_url": "https://www.dentoncounty.gov/216/Precinct-1-Map",
        "lookup_label": "Commissioner Precinct Maps",
        "lookup_heading": "Official Denton County precinct lookup",
        "split_note": "Split jurisdiction: a Denton County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Denton County Elections",
                "url": "https://www.votedenton.gov/",
            },
        ],
    },
    "4819972": {
        "kind": "place",
        "fips": "4819972",
        "slug": "denton",
        "name": "City of Denton",
        "state": "TX",
        "lookup_url": "https://www.cityofdenton.com/DocumentCenter/View/4843/All-City-Council-Voter-Districts-PDF",
        "lookup_label": "City Council District Map",
        "lookup_heading": "Official Denton council district lookup",
        "split_note": "Split jurisdiction: a Denton ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Denton Elections",
                "url": "https://www.cityofdenton.com/421/Elections",
            },
        ],
    },
    "48215": {
        "kind": "county",
        "fips": "48215",
        "slug": "hidalgo",
        "name": "Hidalgo County",
        "state": "TX",
        "lookup_url": "https://www.hidalgocounty.us/487/Maps",
        "lookup_label": "Hidalgo County Precinct Maps",
        "lookup_heading": "Official Hidalgo County precinct lookup",
        "split_note": "Split jurisdiction: a Hidalgo County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Hidalgo County Elections Department",
                "url": "https://www.hidalgocounty.us/105/Elections-Department",
            },
        ],
    },
    "4845384": {
        "kind": "place",
        "fips": "4845384",
        "slug": "mcallen",
        "name": "City of McAllen",
        "state": "TX",
        "lookup_url": "https://www.mcallen.net/images/default-source/city-commission/electiondistrictsall.png?sfvrsn=2",
        "lookup_label": "City Commission District Map",
        "lookup_heading": "Official McAllen commission district lookup",
        "split_note": "Split jurisdiction: a McAllen ZIP can overlap more than one City Commission district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of McAllen City Secretary / Elections",
                "url": "https://mcallen.net/departments/secretary/city-elections",
            },
        ],
    },
    "48157": {
        "kind": "county",
        "fips": "48157",
        "slug": "fort-bend",
        "name": "Fort Bend County",
        "state": "TX",
        "lookup_url": "https://www.fortbendcountytx.gov/government/departments/commissioners-court/current-redistricting-boundaries-adopted-jan-1-2026",
        "lookup_label": "Commissioner Precinct Boundaries",
        "lookup_heading": "Official Fort Bend County precinct lookup",
        "split_note": "Split jurisdiction: a Fort Bend County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Fort Bend County Elections",
                "url": "https://www.fortbendcountytx.gov/government/departments/elections-voter-registration",
            },
        ],
    },
    "4870808": {
        "kind": "place",
        "fips": "4870808",
        "slug": "sugar-land",
        "name": "City of Sugar Land",
        "state": "TX",
        "lookup_url": "https://www.sugarlandtx.gov/1714/Know-Your-District",
        "lookup_label": "Know Your District",
        "lookup_heading": "Official Sugar Land council district lookup",
        "split_note": "Split jurisdiction: a Sugar Land ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Sugar Land City Clerk / Elections",
                "url": "https://www.sugarlandtx.gov/101/City-Clerk",
            },
        ],
    },
    "48339": {
        "kind": "county",
        "fips": "48339",
        "slug": "montgomery",
        "name": "Montgomery County",
        "state": "TX",
        "lookup_url": "https://gis.mctx.org/",
        "lookup_label": "Montgomery County GIS lookup",
        "lookup_heading": "Official Montgomery County precinct lookup",
        "split_note": "Split jurisdiction: a Montgomery County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Montgomery County Elections",
                "url": "https://elections.mctx.org/",
            },
        ],
    },
    "4816432": {
        "kind": "place",
        "fips": "4816432",
        "slug": "conroe",
        "name": "City of Conroe",
        "state": "TX",
        "lookup_url": "https://www.cityofconroe.org/services/geographic_information_system/interactive_maps/index.php",
        "lookup_label": "Interactive Maps",
        "lookup_heading": "Official Conroe district lookup",
        "split_note": "Split jurisdiction: a Conroe ZIP can overlap more than one City Council place. Every listed council official is shown until an official address lookup confirms the place.",
        "offices": [
            {
                "office": "City of Conroe Elections",
                "url": "https://www.cityofconroe.org/government/elections.php",
            },
        ],
    },
    "48491": {
        "kind": "county",
        "fips": "48491",
        "slug": "williamson",
        "name": "Williamson County",
        "state": "TX",
        "lookup_url": "https://www.wilcotx.gov/190/Maps",
        "lookup_label": "Williamson County Maps",
        "lookup_heading": "Official Williamson County precinct lookup",
        "split_note": "Split jurisdiction: a Williamson County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Williamson County Elections",
                "url": "https://www.wilcotx.gov/elections",
            },
        ],
    },
    "4863500": {
        "kind": "place",
        "fips": "4863500",
        "slug": "round-rock",
        "name": "City of Round Rock",
        "state": "TX",
        "lookup_url": "https://www.roundrocktexas.gov/city-about-round-rock/city-council/",
        "lookup_label": "Round Rock City Council",
        "lookup_heading": "Official Round Rock council lookup",
        "split_note": "Round Rock City Council places are elected at large. Every listed council official is shown for a Round Rock ZIP.",
        "offices": [
            {
                "office": "City of Round Rock Elections",
                "url": "https://www.roundrocktexas.gov/city-departments/administration/city-clerk/elections-elecciones/",
            },
        ],
    },
    "48061": {
        "kind": "county",
        "fips": "48061",
        "slug": "cameron",
        "name": "Cameron County",
        "state": "TX",
        "lookup_url": "https://www.cameroncountytx.gov/elections/index.php/maps/",
        "lookup_label": "Cameron County District Maps",
        "lookup_heading": "Official Cameron County precinct lookup",
        "split_note": "Split jurisdiction: a Cameron County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Cameron County Elections",
                "url": "https://www.cameroncountytx.gov/elections/",
            },
        ],
    },
    "4810768": {
        "kind": "place",
        "fips": "4810768",
        "slug": "brownsville",
        "name": "City of Brownsville",
        "state": "TX",
        "lookup_url": "https://www.brownsvilletx.gov/808/Electoral-District-Map",
        "lookup_label": "Electoral District Map",
        "lookup_heading": "Official Brownsville commission district lookup",
        "split_note": "Split jurisdiction: a Brownsville ZIP can overlap more than one City Commission district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Brownsville Elections",
                "url": "https://www.brownsvilletx.gov/2458/Elections-Resources",
            },
        ],
    },
    "48039": {
        "kind": "county",
        "fips": "48039",
        "slug": "brazoria",
        "name": "Brazoria County",
        "state": "TX",
        "lookup_url": "https://www.brazoriacountytx.gov/government/commissioners_court/index.php",
        "lookup_label": "Brazoria County Commissioners Court",
        "lookup_heading": "Official Brazoria County precinct lookup",
        "split_note": "Split jurisdiction: a Brazoria County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Brazoria County",
                "url": "https://www.brazoriacountytx.gov/",
            },
        ],
    },
    "48027": {
        "kind": "county",
        "fips": "48027",
        "slug": "bell",
        "name": "Bell County",
        "state": "TX",
        "lookup_url": "https://www.bellcountytx.com/county_government/commissioners_court/index.php",
        "lookup_label": "Bell County Commissioners Court",
        "lookup_heading": "Official Bell County precinct lookup",
        "split_note": "Split jurisdiction: a Bell County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Bell County Elections",
                "url": "https://www.bellcountytx.com/departments/elections/index.php",
            },
        ],
    },
    "4804000": {
        "kind": "place",
        "fips": "4804000",
        "slug": "arlington",
        "name": "City of Arlington",
        "state": "TX",
        "lookup_url": "https://www.arlingtontx.gov/Government/City-Government/City-Council/City-Council-District-Map",
        "lookup_label": "City Council District Map",
        "lookup_heading": "Official Arlington council district lookup",
        "split_note": "Split jurisdiction: an Arlington ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Arlington City Secretary",
                "url": "https://www.arlingtontx.gov/Government/City-Government/City-Secretary",
            },
        ],
    },
    "48303": {
        "kind": "county",
        "fips": "48303",
        "slug": "lubbock-county",
        "name": "Lubbock County",
        "state": "TX",
        "lookup_url": "https://www.lubbockcounty.gov/government/commissioners_court/index.php",
        "lookup_label": "Lubbock County Commissioners Court",
        "lookup_heading": "Official Lubbock County precinct lookup",
        "split_note": "Split jurisdiction: a Lubbock County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Lubbock County voter registration",
                "url": "https://www.lubbockcounty.gov/i_want_to/register_to_vote.php",
            },
        ],
    },
    "4817000": {
        "kind": "place",
        "fips": "4817000",
        "slug": "corpus-christi",
        "name": "City of Corpus Christi",
        "state": "TX",
        "lookup_url": "https://www.corpuschristitx.gov/our-government/mayor-and-council/",
        "lookup_label": "Mayor and Council",
        "lookup_heading": "Official Corpus Christi council lookup",
        "split_note": "Split jurisdiction: a Corpus Christi ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Corpus Christi Elections",
                "url": "https://www.corpuschristitx.gov/department-directory/city-secretary/elections/",
            },
        ],
    },
    "48209": {
        "kind": "county",
        "fips": "48209",
        "slug": "hays",
        "name": "Hays County",
        "state": "TX",
        "lookup_url": "https://www.hayscountytx.gov/164/Commissioners-Court",
        "lookup_label": "Hays County Commissioners Court",
        "lookup_heading": "Official Hays County precinct lookup",
        "split_note": "Split jurisdiction: a Hays County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Hays County Elections",
                "url": "https://www.hayscountytx.gov/27/Elections",
            },
        ],
    },
    "48479": {
        "kind": "county",
        "fips": "48479",
        "slug": "webb",
        "name": "Webb County",
        "state": "TX",
        "lookup_url": "https://www.webbcountytx.gov/",
        "lookup_label": "Webb County",
        "lookup_heading": "Official Webb County precinct lookup",
        "split_note": "Split jurisdiction: a Webb County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Webb County Elections",
                "url": "https://www.webbcountytx.gov/291/Elections",
            },
        ],
    },
    "4837000": {
        "kind": "place",
        "fips": "4837000",
        "slug": "irving",
        "name": "City of Irving",
        "state": "TX",
        "lookup_url": "https://www.irvingtx.gov/mayor-council",
        "lookup_label": "Mayor and City Council",
        "lookup_heading": "Official Irving council lookup",
        "split_note": "Split jurisdiction: an Irving ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Irving Elections",
                "url": "https://www.irvingtx.gov/elections",
            },
        ],
    },
    "4845000": {
        "kind": "place",
        "fips": "4845000",
        "slug": "lubbock",
        "name": "City of Lubbock",
        "state": "TX",
        "lookup_url": "https://ci.lubbock.tx.us/835/City-Council",
        "lookup_label": "City Council",
        "lookup_heading": "Official Lubbock council lookup",
        "split_note": "Split jurisdiction: a Lubbock ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Lubbock Elections",
                "url": "https://ci.lubbock.tx.us/251/Elections-Elecciones",
            },
        ],
    },
    "48309": {
        "kind": "county",
        "fips": "48309",
        "slug": "mclennan",
        "name": "McLennan County",
        "state": "TX",
        "lookup_url": "https://www.mclennan.gov/182/Commissioners-Court",
        "lookup_label": "McLennan County Commissioners Court",
        "lookup_heading": "Official McLennan County precinct lookup",
        "split_note": "Split jurisdiction: a McLennan County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "McLennan County Elections",
                "url": "https://www.mclennan.gov/337/Elections",
            },
        ],
    },
    "48245": {
        "kind": "county",
        "fips": "48245",
        "slug": "jefferson",
        "name": "Jefferson County",
        "state": "TX",
        "lookup_url": "https://jeffersoncountytx.gov/comm_crt/commlink.htm",
        "lookup_label": "Jefferson County Commissioners Court",
        "lookup_heading": "Official Jefferson County precinct lookup",
        "split_note": "Split jurisdiction: a Jefferson County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Jefferson County",
                "url": "https://jeffersoncountytx.gov/",
            },
        ],
    },
    "48423": {
        "kind": "county",
        "fips": "48423",
        "slug": "smith",
        "name": "Smith County",
        "state": "TX",
        "lookup_url": "https://www.smith-county.com/275/Commissioners-Court",
        "lookup_label": "Smith County Commissioners Court",
        "lookup_heading": "Official Smith County precinct lookup",
        "split_note": "Split jurisdiction: a Smith County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Smith County Elections",
                "url": "https://www.smith-county.com/213/Elections",
            },
        ],
    },
    "4829000": {
        "kind": "place",
        "fips": "4829000",
        "slug": "garland",
        "name": "City of Garland",
        "state": "TX",
        "lookup_url": "https://www.garlandtx.gov/758/City-Council",
        "lookup_label": "City Council",
        "lookup_heading": "Official Garland council lookup",
        "split_note": "Split jurisdiction: a Garland ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Garland Elections",
                "url": "https://www.garlandtx.gov/elections",
            },
        ],
    },
    "48139": {
        "kind": "county",
        "fips": "48139",
        "slug": "ellis",
        "name": "Ellis County",
        "state": "TX",
        "lookup_url": "https://www.elliscountytx.gov/450/Commissioners",
        "lookup_label": "Ellis County Commissioners Court",
        "lookup_heading": "Official Ellis County precinct lookup",
        "split_note": "Split jurisdiction: an Ellis County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [
            {
                "office": "Ellis County Elections",
                "url": "https://www.elliscountytx.gov/312/Elections",
            },
        ],
    },
    "4827684": {
        "kind": "place",
        "fips": "4827684",
        "slug": "frisco",
        "name": "City of Frisco",
        "state": "TX",
        "lookup_url": "https://www.friscotexas.gov/585/City-Council",
        "lookup_label": "City Council",
        "lookup_heading": "Official Frisco council lookup",
        "split_note": "Split jurisdiction: a Frisco ZIP can overlap more than one City Council place. Every listed place official is shown until an official address lookup confirms the place.",
        "offices": [
            {
                "office": "City of Frisco Elections",
                "url": "https://www.friscotexas.gov/elections",
            },
        ],
    },
    "4830464": {
        "kind": "place",
        "fips": "4830464",
        "slug": "grand-prairie",
        "name": "City of Grand Prairie",
        "state": "TX",
        "lookup_url": "https://www.gptx.org/Government/Mayor-and-City-Council/Council-District-Map",
        "lookup_label": "Council District Map",
        "lookup_heading": "Official Grand Prairie council lookup",
        "split_note": "Split jurisdiction: a Grand Prairie ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [
            {
                "office": "City of Grand Prairie Elections",
                "url": "https://www.gptx.org/Government/Mayor-and-City-Council/Elections",
            },
        ],
    },
    "48257": {
        "kind": "county",
        "fips": "48257",
        "slug": "kaufman",
        "name": "Kaufman County",
        "state": "TX",
        "lookup_url": "https://www.kaufmancounty.net/159/Commissioners-Court",
        "lookup_label": "Kaufman County Commissioners Court",
        "lookup_heading": "Official Kaufman County precinct lookup",
        "split_note": "Split jurisdiction: a Kaufman County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [{"office": "Kaufman County Elections", "url": "https://www.kaufmancounty.net/237/Elections"}],
    },
    "48091": {
        "kind": "county",
        "fips": "48091",
        "slug": "comal",
        "name": "Comal County",
        "state": "TX",
        "lookup_url": "https://www.comalcounty.gov/directory.aspx?did=103",
        "lookup_label": "Comal County Judge directory",
        "lookup_heading": "Official Comal County precinct lookup",
        "split_note": "Split jurisdiction: a Comal County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [{"office": "Comal County voter information", "url": "https://www.comalcounty.gov/193"}],
    },
    "4803000": {
        "kind": "place",
        "fips": "4803000",
        "slug": "amarillo",
        "name": "City of Amarillo",
        "state": "TX",
        "lookup_url": "https://www.amarillo.gov/mayor-council-members/",
        "lookup_label": "Mayor and Council Members",
        "lookup_heading": "Official Amarillo council lookup",
        "split_note": "Split jurisdiction: an Amarillo ZIP can overlap more than one City Council place. Every listed place official is shown until an official address lookup confirms the place.",
        "offices": [{"office": "City of Amarillo Elections", "url": "https://www.amarillo.gov/city-elections/"}],
    },
    "48187": {
        "kind": "county",
        "fips": "48187",
        "slug": "guadalupe",
        "name": "Guadalupe County",
        "state": "TX",
        "lookup_url": "https://www.guadalupetx.gov/page/commcourt.home",
        "lookup_label": "Guadalupe County Commissioners Court",
        "lookup_heading": "Official Guadalupe County precinct lookup",
        "split_note": "Split jurisdiction: a Guadalupe County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [{"office": "Guadalupe County Elections", "url": "https://www.guadalupetx.gov/page/elections.home"}],
    },
    "48367": {
        "kind": "county",
        "fips": "48367",
        "slug": "parker",
        "name": "Parker County",
        "state": "TX",
        "lookup_url": "https://www.parkercountytx.com/directory.aspx?did=37",
        "lookup_label": "Parker County Judge directory",
        "lookup_heading": "Official Parker County precinct lookup",
        "split_note": "Split jurisdiction: a Parker County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [{"office": "Parker County Elections", "url": "https://www.parkercountytx.com/165/Elections"}],
    },
    "48135": {
        "kind": "county",
        "fips": "48135",
        "slug": "ector",
        "name": "Ector County",
        "state": "TX",
        "lookup_url": "https://www.co.ector.tx.us/directory.aspx?did=16",
        "lookup_label": "Ector County Commissioners Court directory",
        "lookup_heading": "Official Ector County precinct lookup",
        "split_note": "Split jurisdiction: an Ector County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [{"office": "Ector County Elections", "url": "https://www.co.ector.tx.us/271/Elections"}],
    },
    "4839148": {
        "kind": "place",
        "fips": "4839148",
        "slug": "killeen",
        "name": "City of Killeen",
        "state": "TX",
        "lookup_url": "https://www.killeentexas.gov/",
        "lookup_label": "City Council",
        "lookup_heading": "Official Killeen council lookup",
        "split_note": "Split jurisdiction: a Killeen ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [{"office": "City of Killeen Elections", "url": "https://www.killeentexas.gov/27/Elections"}],
    },
    "48181": {
        "kind": "county",
        "fips": "48181",
        "slug": "grayson",
        "name": "Grayson County",
        "state": "TX",
        "lookup_url": "https://www.co.grayson.tx.us/page/co.officials",
        "lookup_label": "Grayson County Elected Officials",
        "lookup_heading": "Official Grayson County precinct lookup",
        "split_note": "Split jurisdiction: a Grayson County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [{"office": "Grayson County Elections", "url": "https://www.co.grayson.tx.us/page/elec.home"}],
    },
    "48381": {
        "kind": "county",
        "fips": "48381",
        "slug": "randall",
        "name": "Randall County",
        "state": "TX",
        "lookup_url": "https://www.randallcounty.gov/222/Commissioners-Court",
        "lookup_label": "Randall County Commissioners Court",
        "lookup_heading": "Official Randall County precinct lookup",
        "split_note": "Split jurisdiction: a Randall County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [{"office": "Randall County Voter Registration", "url": "https://www.randallcounty.gov/171/Voter-Registration"}],
    },
    "4847892": {
        "kind": "place",
        "fips": "4847892",
        "slug": "mesquite",
        "name": "City of Mesquite",
        "state": "TX",
        "lookup_url": "https://www.cityofmesquite.com/131/City-Council",
        "lookup_label": "City Council",
        "lookup_heading": "Official Mesquite council lookup",
        "split_note": "Split jurisdiction: a Mesquite ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [{"office": "City of Mesquite Elections", "url": "https://www.cityofmesquite.com/152/Elections"}],
    },
    "48441": {
        "kind": "county",
        "fips": "48441",
        "slug": "taylor",
        "name": "Taylor County",
        "state": "TX",
        "lookup_url": "https://taylorcounty.texas.gov/617/Taylor-County-Commissioners-Court",
        "lookup_label": "Taylor County Commissioners Court",
        "lookup_heading": "Official Taylor County precinct lookup",
        "split_note": "Split jurisdiction: a Taylor County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [{"office": "Taylor County Elections", "url": "https://taylorcounty.texas.gov/212/Elections"}],
    },
    "4876000": {
        "kind": "place",
        "fips": "4876000",
        "slug": "waco",
        "name": "City of Waco",
        "state": "TX",
        "lookup_url": "https://www.waco-texas.com/Government/City-Council",
        "lookup_label": "City Council",
        "lookup_heading": "Official Waco council lookup",
        "split_note": "Split jurisdiction: a Waco ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [{"office": "City of Waco Elections", "url": "https://www.waco-texas.com/Government/Elections"}],
    },
    "4848072": {
        "kind": "place",
        "fips": "4848072",
        "slug": "midland-city",
        "name": "City of Midland",
        "state": "TX",
        "lookup_url": "https://www.midlandtexas.gov/238/Mayor-City-Council",
        "lookup_label": "Mayor and City Council",
        "lookup_heading": "Official Midland council lookup",
        "split_note": "Split jurisdiction: a Midland ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.",
        "offices": [{"office": "City of Midland Elections", "url": "https://www.midlandtexas.gov/148/City-Secretary"}],
    },
    "48397": {
        "kind": "county",
        "fips": "48397",
        "slug": "rockwall",
        "name": "Rockwall County",
        "state": "TX",
        "lookup_url": "https://www.rockwallcountytexas.com/100/County-Judge",
        "lookup_label": "Rockwall County Judge",
        "lookup_heading": "Official Rockwall County precinct lookup",
        "split_note": "Split jurisdiction: a Rockwall County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [{"office": "Rockwall County Elections", "url": "https://www.rockwallvotes.com/"}],
    },
    "4801000": {
        "kind": "place",
        "fips": "4801000",
        "slug": "abilene",
        "name": "City of Abilene",
        "state": "TX",
        "lookup_url": "https://www.abilenetx.gov/CityCouncil",
        "lookup_label": "City Council",
        "lookup_heading": "Official Abilene council lookup",
        "split_note": "Abilene City Council places are elected at large. Every listed place official is shown for an Abilene ZIP.",
        "offices": [{"office": "City of Abilene Elections", "url": "https://www.abilenetx.gov/Elections"}],
    },
    "4815976": {
        "kind": "place",
        "fips": "4815976",
        "slug": "college-station",
        "name": "City of College Station",
        "state": "TX",
        "lookup_url": "https://www.cstx.gov/your-government/city-council/",
        "lookup_label": "City Council",
        "lookup_heading": "Official College Station council lookup",
        "split_note": "College Station City Council places are elected at large. Every listed place official is shown for a College Station ZIP.",
        "offices": [{"office": "City of College Station Elections", "url": "https://www.cstx.gov/your-government/elections/"}],
    },
    "48183": {
        "kind": "county",
        "fips": "48183",
        "slug": "gregg",
        "name": "Gregg County",
        "state": "TX",
        "lookup_url": "https://www.co.gregg.tx.us/government/county-judge",
        "lookup_label": "Gregg County Judge",
        "lookup_heading": "Official Gregg County precinct lookup",
        "split_note": "Split jurisdiction: a Gregg County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [{"office": "Gregg County Elections", "url": "https://www.co.gregg.tx.us/departments/elections"}],
    },
    "48231": {
        "kind": "county",
        "fips": "48231",
        "slug": "hunt",
        "name": "Hunt County",
        "state": "TX",
        "lookup_url": "https://www.huntcounty.net/page/countyjudge",
        "lookup_label": "Hunt County Judge",
        "lookup_heading": "Official Hunt County precinct lookup",
        "split_note": "Split jurisdiction: a Hunt County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.",
        "offices": [{"office": "Hunt County Election Commission", "url": "https://www.huntcounty.net/page/electionscommission"}],
    },
}


def register_local_offices(rows):
    """Add FIPS-keyed local office rows for a later city or county ingest."""
    for fips, row in (rows or {}).items():
        LOCAL_OFFICES[str(fips)] = row
    return LOCAL_OFFICES


def register_local_hosts(*hosts):
    """Extend the official local-host allowlist with additional government hosts."""
    for host in hosts:
        cleaned = str(host or "").lower().rstrip(".")
        if cleaned:
            LOCAL_HOSTS.add(cleaned)
    return LOCAL_HOSTS


def build_document(retrieved_at=None):
    offices = {}
    for code, name, office, url in OFFICES:
        if not official_host(url):
            raise ValueError(f"{code} election URL is not an official election host: {url}")
        offices[code] = {
            "state": code,
            "name": name,
            "office": office,
            "election_url": url,
            "address_lookup_url": url,
            "vote_gov_url": VOTE_GOV,
            "source_name": "Federal Election Commission — State Election Offices",
            "source_url": FEC_DIRECTORY,
        }
    texas = offices["TX"]
    texas["statewide_candidates_url"] = "https://www.sos.texas.gov/elections/find-current-election-information"
    texas["voter_registration_url"] = "https://www.votetexas.gov/register-to-vote/index.html"
    texas["who_represents_me_url"] = "https://wrm.capitol.texas.gov/"
    texas["district_lookup_url"] = "https://wrm.capitol.texas.gov/"
    texas["sos_elections_url"] = "https://www.sos.texas.gov/elections"
    for key in ("statewide_candidates_url", "voter_registration_url", "who_represents_me_url", "district_lookup_url", "sos_elections_url"):
        if not official_host(texas[key]) and urlparse(texas[key]).hostname not in {"wrm.capitol.texas.gov", "www.votetexas.gov", "votetexas.gov"}:
            raise ValueError(f"Texas {key} is not an official host: {texas[key]}")
        parsed = urlparse(texas[key])
        if parsed.scheme != "https":
            raise ValueError(f"Texas {key} must be https")
    local_offices = {}
    for fips, row in LOCAL_OFFICES.items():
        urls = [row["lookup_url"]] + [item["url"] for item in row["offices"]]
        for url in urls:
            if not official_local_host(url):
                raise ValueError(f"{fips} local URL is not an official local host: {url}")
        local_offices[str(fips)] = row
    return {
        "generated_at": retrieved_at or now_iso(),
        "source_name": "Federal Election Commission — State Election Offices",
        "source_url": FEC_DIRECTORY,
        "vote_gov_url": VOTE_GOV,
        "note": "Links go to the official state or territory election office listed by the FEC, plus Vote.gov. Politidex does not collect street addresses. A split ZIP lists every overlapping district; confirm a residence on the official election-office site.",
        "office_count": len(offices),
        "offices": offices,
        "local_offices": local_offices,
    }


def main():
    doc = build_document()
    write_json(CURATED, doc)
    write_json(SITE / "election-offices.json", doc)
    print("wrote", SITE / "election-offices.json", "offices", doc["office_count"])
    return doc


if __name__ == "__main__":
    main()
