"""Offline tests for Census ZIP/ZCTA-to-district crosswalk construction."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import geo_crosswalk as G

failures = []


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


REL_HEADER = (
    "OID_CD119_20|GEOID_CD119_20|NAMELSAD_CD119_20|AREALAND_CD119_20|AREAWATER_CD119_20|"
    "MTFCC_CD119_20|FUNCSTAT_CD119_20|OID_ZCTA5_20|GEOID_ZCTA5_20|NAMELSAD_ZCTA5_20|"
    "AREALAND_ZCTA5_20|AREAWATER_ZCTA5_20|MTFCC_ZCTA5_20|CLASSFP_ZCTA5_20|FUNCSTAT_ZCTA5_20|"
    "AREALAND_PART|AREAWATER_PART"
)

SPLIT = "\n".join([
    REL_HEADER,
    "1|0408|Congressional District 8|1|0|G5200|N|9|85033|ZCTA5 85033|1000|0|G6350|B5|S|400|0",
    "2|0409|Congressional District 9|1|0|G5200|N|9|85033|ZCTA5 85033|1000|0|G6350|B5|S|600|0",
    "3|0101|Congressional District 1|1|0|G5200|N|8|36009|ZCTA5 36009|500|0|G6350|B5|S|500|0",
    "4|0200|Congressional District (at Large)|1|0|G5200|N|7|99501|ZCTA5 99501|200|0|G6350|B5|S|200|0",
    "5|0198|Delegate District|1|0|G5200|N|6|96910|ZCTA5 96910|100|0|G6350|B5|S|0|0",
])

REL_120 = "\n".join([
    REL_HEADER.replace("CD119", "CD120"),
    "1|0106|Congressional District 6|1|0|G5200|N|9|35004|ZCTA5 35004|1000|0|G6350|B5|S|1000|0",
    "2|0612|Congressional District 12|1|0|G5200|N|8|90210|ZCTA5 90210|800|0|G6350|B5|S|300|0",
    "3|0632|Congressional District 32|1|0|G5200|N|8|90210|ZCTA5 90210|800|0|G6350|B5|S|500|0",
])

HUD = "ZIP,ZCTA\n85033,85033\n85034,85033\n77008,77008\n77009,77008\n"

SLDU_HEADER = (
    "OID_SLDU2024_20|GEOID_SLDU2024_20|NAMELSAD_SLDU2024_20|AREALAND_SLDU2024_20|AREAWATER_SLDU2024_20|"
    "MTFCC_SLDU2024_20|FUNCSTAT_SLDU2024_20|OID_ZCTA5_20|GEOID_ZCTA5_20|NAMELSAD_ZCTA5_20|"
    "AREALAND_ZCTA5_20|AREAWATER_ZCTA5_20|MTFCC_ZCTA5_20|CLASSFP_ZCTA5_20|FUNCSTAT_ZCTA5_20|"
    "AREALAND_PART|AREAWATER_PART"
)
SLDL_HEADER = SLDU_HEADER.replace("SLDU", "SLDL")

# Official 2024 Census ZCTA relationship rows for Texas ZCTA 77008 and 78705.
SLDU_TX = "\n".join([
    SLDU_HEADER,
    "2129035951823312|48015|State Senate District 15|652922177|20195075|G5210|N|221704258476346|77008|ZCTA5 77008|16784687|70549|G6350|B5|S|16784687|70549",
    "2129035951823303|48014|State Senate District 14|1333734523|13709514|G5210|N|221704258478009|78705|ZCTA5 78705|5361356|0|G6350|B5|S|5361356|0",
    "2129035951823001|06001|State Senate District 1|1|0|G5210|N|9|90210|ZCTA5 90210|800|0|G6350|B5|S|800|0",
])
SLDL_TX = "\n".join([
    SLDL_HEADER,
    "2139035951823532|48134|State House District 134|84986973|625484|G5220|N|221704258476346|77008|ZCTA5 77008|16784687|70549|G6350|B5|S|5900431|57227",
    "2139035951823422|48145|State House District 145|93713420|1446410|G5220|N|221704258476346|77008|ZCTA5 77008|16784687|70549|G6350|B5|S|10884256|13322",
    "2139035951823815|48049|State House District 49|92144759|252516|G5220|N|221704258478009|78705|ZCTA5 78705|5361356|0|G6350|B5|S|5361356|0",
])
CD_TX = "\n".join([
    REL_HEADER.replace("CD119", "CD120"),
    "2119035951825372|4807|Congressional District 7|338342319|5624553|G5200|N|221704258476346|77008|ZCTA5 77008|16784687|70549|G6350|B5|S|8505004|56851",
    "2119035951825173|4818|Congressional District 18|597644982|3526422|G5200|N|221704258476346|77008|ZCTA5 77008|16784687|70549|G6350|B5|S|8279683|13698",
    "1|4837|Congressional District 37|1|0|G5200|N|8|78705|ZCTA5 78705|5361356|0|G6350|B5|S|5361356|0",
])
BEF = "STATEFP|DISTRICT|BLOCKID\n01|07|010010201001000\n01|06|010010201001001\n"
ZCTA_BLOCK = "\n".join([
    "OID_ZCTA5_20|GEOID_ZCTA5_20|NAMELSAD_ZCTA5_20|AREALAND_ZCTA5_20|AREAWATER_ZCTA5_20|MTFCC_ZCTA5_20|CLASSFP_ZCTA5_20|FUNCSTAT_ZCTA5_20|OID_TABBLOCK_20|GEOID_TABBLOCK_20|AREALAND_TABBLOCK_20|AREAWATER_TABBLOCK_20|MTFCC_TABBLOCK_20|AREALAND_PART|AREAWATER_PART",
    "1|35004|ZCTA5 35004|100|0|G6350|B5|S|1|010010201001000|50|0|G5040|40|0",
    "1|35004|ZCTA5 35004|100|0|G6350|B5|S|2|010010201001001|50|0|G5040|60|0",
])


def test_split_zip():
    print("split zip")
    rows = G.parse_relationship_text(SPLIT)
    snap = G.build_snapshot(rows, congress=119, source_url=G.RELATIONSHIP_URLS[119])
    entry = snap["zips"]["85033"]
    check("split ZIP 85033 lists two districts", entry["split"] is True and len(entry["districts"]) == 2)
    shares = { (d["state"], d["district"]): d["share"] for d in entry["districts"] }
    check("overlap shares follow land area", shares[("AZ", 9)] == 0.6 and shares[("AZ", 8)] == 0.4)
    check("unsplit ZIP is not marked split", snap["zips"]["36009"]["split"] is False)
    check("at-large district stores 0", snap["zips"]["99501"]["districts"][0]["district"] == 0)
    check("zero-land overlap is omitted", "96910" not in snap["zips"])
    check("source stays on census.gov", "census.gov" in snap["source_url"])


def test_120th_redraw():
    print("120th congress")
    rows = G.parse_relationship_text(REL_120)
    snap = G.build_snapshot(rows, congress=120)
    check("120th snapshot records congress 120", snap["congress"] == 120)
    check("redrawn Alabama ZCTA maps to district 6", snap["zips"]["35004"]["districts"][0]["district"] == 6)
    check("redrawn California ZCTA is split", snap["zips"]["90210"]["split"] is True)
    joined = G.relationship_from_bef(G.parse_zcta_block_text(ZCTA_BLOCK), G.parse_bef_text(BEF))
    joined_snap = G.build_snapshot(joined, congress=120, source_url=G.BEF_PAGE)
    districts = {(d["state"], d["district"]) for d in joined_snap["zips"]["35004"]["districts"]}
    check("BEF join recovers redrawn Alabama districts", districts == {("AL", 6), ("AL", 7)})


def test_hud():
    print("hud")
    rows = G.parse_relationship_text(SPLIT)
    hud = G.parse_hud_text(HUD)
    snap = G.build_snapshot(rows, congress=119, hud_map=hud)
    check("HUD maps USPS ZIP 85034 onto ZCTA 85033", snap["zips"]["85034"]["split"] is True)
    check("HUD flag is stored", snap["hud_crosswalk"] is True)


def test_sld_texas():
    print("sld texas")
    parsed = G.parse_sld_geoid("48015", "sldu")
    check("SLDU GEOID 48015 is Texas Senate 15", parsed["state"] == "TX" and parsed["district"] == 15 and parsed["label"] == "TX-SD-15")
    house = G.parse_sld_geoid("48134", "sldl")
    check("SLDL GEOID 48134 is Texas House 134", house["label"] == "TX-HD-134")
    sldu_rows = G.parse_sld_relationship_text(SLDU_TX, "sldu", state="TX")
    sldl_rows = G.parse_sld_relationship_text(SLDL_TX, "sldl", state="TX")
    check("Texas filter drops California SLDU rows", all(row["state"] == "TX" for row in sldu_rows) and len(sldu_rows) == 2)
    cd_rows = G.parse_relationship_text(CD_TX)
    snap = G.build_snapshot(
        cd_rows, congress=120, sldu_rows=sldu_rows, sldl_rows=sldl_rows, sld_year=2024, sld_state="TX",
        sldu_source_url=G.SLD_RELATIONSHIP_URLS[("sldu", 2024)],
        sldl_source_url=G.SLD_RELATIONSHIP_URLS[("sldl", 2024)],
    )
    entry = snap["zips"]["77008"]
    check("77008 keeps congressional split", entry["split"] is True and {d["district"] for d in entry["districts"]} == {7, 18})
    check("77008 Senate district is TX-SD-15", entry["sldu"][0]["label"] == "TX-SD-15" and entry["sldu_split"] is False)
    labels = [row["label"] for row in entry["sldl"]]
    check("77008 House is split TX-HD-134 and TX-HD-145", entry["sldl_split"] is True and set(labels) == {"TX-HD-134", "TX-HD-145"})
    shares = {row["label"]: row["share"] for row in entry["sldl"]}
    check("77008 House shares follow Census land overlap", shares["TX-HD-145"] > shares["TX-HD-134"])
    check("compact SLD rows omit land_part", "land_part" not in entry["sldu"][0] and "land_part" not in entry["sldl"][0])
    single = snap["zips"]["78705"]
    check("78705 is a single Senate and House district", single["sldu"][0]["district"] == 14 and single["sldl"][0]["district"] == 49)
    check("SLD sources stay on census.gov", "census.gov" in snap["sldu_source_url"] and "census.gov" in snap["sldl_source_url"])
    hud = G.parse_hud_text(HUD)
    hud_snap = G.build_snapshot(cd_rows, congress=120, hud_map=hud, sldu_rows=sldu_rows, sldl_rows=sldl_rows, sld_year=2024)
    check("HUD maps USPS ZIP 77009 onto ZCTA 77008 state districts", hud_snap["zips"]["77009"]["sldu"][0]["district"] == 15)


COUNTY_HEADER = (
    "OID_ZCTA5_20|GEOID_ZCTA5_20|NAMELSAD_ZCTA5_20|AREALAND_ZCTA5_20|AREAWATER_ZCTA5_20|"
    "MTFCC_ZCTA5_20|CLASSFP_ZCTA5_20|FUNCSTAT_ZCTA5_20|OID_COUNTY_20|GEOID_COUNTY_20|"
    "NAMELSAD_COUNTY_20|AREALAND_COUNTY_20|AREAWATER_COUNTY_20|MTFCC_COUNTY_20|"
    "CLASSFP_COUNTY_20|FUNCSTAT_COUNTY_20|AREALAND_PART|AREAWATER_PART"
)
PLACE_HEADER = COUNTY_HEADER.replace("COUNTY", "PLACE")

# Official 2020 Census ZCTA relationship rows for Texas ZCTA 77008.
COUNTY_TX = "\n".join([
    COUNTY_HEADER,
    "221704258476346|77008|ZCTA5 77008|16784687|70549|G6350|B5|S|27590325947046|48201|Harris County|4421015900|182431712|G4020|H1|A|16784687|70549",
    "1|78705|ZCTA5 78705|5361356|0|G6350|B5|S|2|48453|Travis County|1|0|G4020|H1|A|5361356|0",
    "2|90210|ZCTA5 90210|800|0|G6350|B5|S|3|06037|Los Angeles County|1|0|G4020|H1|A|800|0",
])
PLACE_TX = "\n".join([
    PLACE_HEADER,
    "221704258476346|77008|ZCTA5 77008|16784687|70549|G6350|B5|S|27890262361690|4835000|Houston city|1658742854|80896867|G4110|C1|A|16784687|70549",
    "1|78705|ZCTA5 78705|5361356|0|G6350|B5|S|2|4805000|Austin city|1|0|G4110|C1|A|4000000|0",
    "1|78705|ZCTA5 78705|5361356|0|G6350|B5|S|3|4860000|West Lake Hills city|1|0|G4110|C1|A|1361356|0",
])


def test_county_place_texas():
    print("county place texas")
    county = G.parse_county_geoid("48201")
    place = G.parse_place_geoid("4835000")
    check("county GEOID 48201 is Harris County FIPS", county["fips"] == "48201" and county["state"] == "TX")
    check("place GEOID 4835000 is Houston FIPS", place["fips"] == "4835000" and place["state"] == "TX")
    county_rows = G.parse_county_relationship_text(COUNTY_TX, state="TX")
    place_rows = G.parse_place_relationship_text(PLACE_TX, state="TX")
    check("Texas filter drops California county rows", all(row["state"] == "TX" for row in county_rows) and len(county_rows) == 2)
    sldu_rows = G.parse_sld_relationship_text(SLDU_TX, "sldu", state="TX")
    sldl_rows = G.parse_sld_relationship_text(SLDL_TX, "sldl", state="TX")
    cd_rows = G.parse_relationship_text(CD_TX)
    snap = G.build_snapshot(
        cd_rows, congress=120, sldu_rows=sldu_rows, sldl_rows=sldl_rows, sld_year=2024, sld_state="TX",
        county_rows=county_rows, place_rows=place_rows,
        county_source_url=G.COUNTY_RELATIONSHIP_URL, place_source_url=G.PLACE_RELATIONSHIP_URL,
    )
    entry = snap["zips"]["77008"]
    check("77008 keeps congressional split", entry["split"] is True and {d["district"] for d in entry["districts"]} == {7, 18})
    check("77008 Senate district is TX-SD-15", entry["sldu"][0]["label"] == "TX-SD-15")
    labels = [row["label"] for row in entry["sldl"]]
    check("77008 House is split TX-HD-134 and TX-HD-145", set(labels) == {"TX-HD-134", "TX-HD-145"})
    check("77008 maps to Harris County 48201", entry["counties"][0]["fips"] == "48201" and entry["counties"][0]["name"] == "Harris County")
    check("77008 maps to Houston 4835000", entry["places"][0]["fips"] == "4835000" and "Houston" in entry["places"][0]["name"])
    check("77008 county and place land_share is 1", entry["counties"][0]["land_share"] == 1 and entry["places"][0]["land_share"] == 1)
    check("compact county rows omit land_part", "land_part" not in entry["counties"][0] and "land_part" not in entry["places"][0])
    austin = snap["zips"]["78705"]
    check("78705 lists Travis County", austin["counties"][0]["fips"] == "48453")
    check("78705 place overlap is split", austin["place_split"] is True and len(austin["places"]) == 2)
    check("county and place sources stay on census.gov", "census.gov" in snap["county_source_url"] and "census.gov" in snap["place_source_url"])
    hud = G.parse_hud_text(HUD)
    hud_snap = G.build_snapshot(cd_rows, congress=120, hud_map=hud, county_rows=county_rows, place_rows=place_rows)
    check("HUD maps USPS ZIP 77009 onto ZCTA 77008 county", hud_snap["zips"]["77009"]["counties"][0]["fips"] == "48201")


if __name__ == "__main__":
    test_split_zip()
    test_120th_redraw()
    test_hud()
    test_sld_texas()
    test_county_place_texas()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("geo_crosswalk tests passed")
