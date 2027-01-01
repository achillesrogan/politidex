"""Shared local jurisdiction registry helpers."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import election_offices as E
import local_registry as R

failures = []


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def main():
    mapping = R.jurisdictions_map(["48201", "4835000", "48141", "4824000", "48085", "4858016", "48121", "4819972", "48215", "4845384", "48157", "4870808", "48339", "4816432", "48491", "4863500", "48061", "4810768", "48039", "48027", "4804000", "48303", "4817000", "48209", "48479", "4837000", "4845000", "48309", "48245", "48423", "4829000", "48139", "4827684", "4830464", "48257", "48091", "4803000", "48187", "48367", "48135", "4839148", "48181", "48381", "48231"])
    check("registry maps county FIPS", mapping["48201"]["kind"] == "county" and mapping["48201"]["slug"] == "harris")
    check("registry maps place FIPS", mapping["4835000"]["kind"] == "place" and mapping["4835000"]["slug"] == "houston")
    check("registry maps El Paso County FIPS", mapping["48141"]["kind"] == "county" and mapping["48141"]["slug"] == "el-paso-county")
    check("registry maps El Paso place FIPS", mapping["4824000"]["kind"] == "place" and mapping["4824000"]["slug"] == "el-paso")
    check("registry maps Collin County FIPS", mapping["48085"]["kind"] == "county" and mapping["48085"]["slug"] == "collin")
    check("registry maps Plano place FIPS", mapping["4858016"]["kind"] == "place" and mapping["4858016"]["slug"] == "plano")
    check("registry maps Denton County FIPS", mapping["48121"]["kind"] == "county" and mapping["48121"]["slug"] == "denton-county")
    check("registry maps Denton place FIPS", mapping["4819972"]["kind"] == "place" and mapping["4819972"]["slug"] == "denton")
    check("registry maps Hidalgo County FIPS", mapping["48215"]["kind"] == "county" and mapping["48215"]["slug"] == "hidalgo")
    check("registry maps McAllen place FIPS", mapping["4845384"]["kind"] == "place" and mapping["4845384"]["slug"] == "mcallen")
    check("registry maps Fort Bend County FIPS", mapping["48157"]["kind"] == "county" and mapping["48157"]["slug"] == "fort-bend")
    check("registry maps Sugar Land place FIPS", mapping["4870808"]["kind"] == "place" and mapping["4870808"]["slug"] == "sugar-land")
    check("registry maps Montgomery County FIPS", mapping["48339"]["kind"] == "county" and mapping["48339"]["slug"] == "montgomery")
    check("registry maps Conroe place FIPS", mapping["4816432"]["kind"] == "place" and mapping["4816432"]["slug"] == "conroe")
    check("registry maps Williamson County FIPS", mapping["48491"]["kind"] == "county" and mapping["48491"]["slug"] == "williamson")
    check("registry maps Round Rock place FIPS", mapping["4863500"]["kind"] == "place" and mapping["4863500"]["slug"] == "round-rock")
    check("registry maps Cameron County FIPS", mapping["48061"]["kind"] == "county" and mapping["48061"]["slug"] == "cameron")
    check("registry maps Brownsville place FIPS", mapping["4810768"]["kind"] == "place" and mapping["4810768"]["slug"] == "brownsville")
    check("registry maps Brazoria County FIPS", mapping["48039"]["kind"] == "county" and mapping["48039"]["slug"] == "brazoria")
    check("registry maps Bell County FIPS", mapping["48027"]["kind"] == "county" and mapping["48027"]["slug"] == "bell")
    check("registry maps Arlington place FIPS", mapping["4804000"]["kind"] == "place" and mapping["4804000"]["slug"] == "arlington")
    check("registry maps Lubbock County FIPS", mapping["48303"]["kind"] == "county" and mapping["48303"]["slug"] == "lubbock-county")
    check("registry maps Corpus Christi place FIPS", mapping["4817000"]["kind"] == "place" and mapping["4817000"]["slug"] == "corpus-christi")
    check("registry maps Hays County FIPS", mapping["48209"]["kind"] == "county" and mapping["48209"]["slug"] == "hays")
    check("registry maps Webb County FIPS", mapping["48479"]["kind"] == "county" and mapping["48479"]["slug"] == "webb")
    check("registry maps Irving place FIPS", mapping["4837000"]["kind"] == "place" and mapping["4837000"]["slug"] == "irving")
    check("registry maps Lubbock place FIPS", mapping["4845000"]["kind"] == "place" and mapping["4845000"]["slug"] == "lubbock")
    check("registry maps McLennan County FIPS", mapping["48309"]["kind"] == "county" and mapping["48309"]["slug"] == "mclennan")
    check("registry maps Jefferson County FIPS", mapping["48245"]["kind"] == "county" and mapping["48245"]["slug"] == "jefferson")
    check("registry maps Smith County FIPS", mapping["48423"]["kind"] == "county" and mapping["48423"]["slug"] == "smith")
    check("registry maps Garland place FIPS", mapping["4829000"]["kind"] == "place" and mapping["4829000"]["slug"] == "garland")
    check("registry maps Ellis County FIPS", mapping["48139"]["kind"] == "county" and mapping["48139"]["slug"] == "ellis")
    check("registry maps Frisco place FIPS", mapping["4827684"]["kind"] == "place" and mapping["4827684"]["slug"] == "frisco")
    check("registry maps Grand Prairie place FIPS", mapping["4830464"]["kind"] == "place" and mapping["4830464"]["slug"] == "grand-prairie")
    check("registry maps Kaufman County FIPS", mapping["48257"]["kind"] == "county" and mapping["48257"]["slug"] == "kaufman")
    check("registry maps Comal County FIPS", mapping["48091"]["kind"] == "county" and mapping["48091"]["slug"] == "comal")
    check("registry maps Amarillo place FIPS", mapping["4803000"]["kind"] == "place" and mapping["4803000"]["slug"] == "amarillo")
    check("registry maps Guadalupe County FIPS", mapping["48187"]["kind"] == "county" and mapping["48187"]["slug"] == "guadalupe")
    check("registry maps Parker County FIPS", mapping["48367"]["kind"] == "county" and mapping["48367"]["slug"] == "parker")
    check("registry maps Ector County FIPS", mapping["48135"]["kind"] == "county" and mapping["48135"]["slug"] == "ector")
    check("registry maps Killeen place FIPS", mapping["4839148"]["kind"] == "place" and mapping["4839148"]["slug"] == "killeen")
    check("registry maps Grayson County FIPS", mapping["48181"]["kind"] == "county" and mapping["48181"]["slug"] == "grayson")
    check("registry maps Randall County FIPS", mapping["48381"]["kind"] == "county" and mapping["48381"]["slug"] == "randall")
    check("registry maps Hunt County FIPS", mapping["48231"]["kind"] == "county" and mapping["48231"]["slug"] == "hunt")
    check("registry copies official lookup URLs", mapping["48201"]["lookup_url"].startswith("https://"))
    check("official FIPS prefers county_fips", R.official_fips({"county_fips": "48201", "jurisdiction": "harris"}) == "48201")
    check("strip_html drops names that appear only inside HTML comments", "Commented Precinct One" not in R.strip_html('<!-- <img src="x.jpg"> Commented Precinct One, Comm. Pct. 1 --> Visible Name'))
    check("PII guard flags email", R.contains_pii("clerk@example.invalid"))
    check("PII guard allows a clean official row", not R.contains_pii({"name": "Example", "office": "Mayor"}))
    check("official local host accepts a registered government host", E.official_local_host("https://www.houstontx.gov/council/"))
    merged = R.merge_local_snapshots(
        {"officials": [{"slug": "a"}], "jurisdictions": {"48201": {"fips": "48201", "name": "Harris County"}}},
        {"officials": [{"slug": "b"}], "jurisdictions": {"48453": {"fips": "48453", "name": "Travis County"}}},
    )
    check("merge unions FIPS keys", set(merged["jurisdictions"]) == {"48201", "48453"})
    check("merge unions officials", [row["slug"] for row in merged["officials"]] == ["a", "b"])
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("local_registry tests passed")


if __name__ == "__main__":
    main()
