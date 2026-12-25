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

HUD = "ZIP,ZCTA\n85033,85033\n85034,85033\n"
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


if __name__ == "__main__":
    test_split_zip()
    test_120th_redraw()
    test_hud()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("geo_crosswalk tests passed")
