"""FEC candidate ingest drops mailing addresses and keeps 2027/2028 filings."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import candidates_fec as C

failures = []


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


ROWS = "\n".join([
    "H6AZ01234|EXAMPLE, HOUSE|DEM|2028|AZ|H|09|C|C|C00100001|1001 Secret Street|Suite 9|Phoenix|AZ|850330001",
    "S6AZ00001|EXAMPLE, SENATE|REP|2028|AZ|S|00|C|F|C00100002|200 Hidden Ave||Tucson|AZ|85701",
    "P80000001|EXAMPLE, PREZ|DEM|2028|US|P|00|C|C|C00100003|1 Main||Washington|DC|20001",
    "H6AZ09999|OLD, CYCLE|DEM|2026|AZ|H|09|I|C|C00100004|9 Past Rd||Phoenix|AZ|85001",
    "H6NY00027|SPECIAL, HOUSE|REP|2027|NY|H|03|C|C|C00100005|5 Special Ln||Albany|NY|12207",
])


def test_privacy_and_years():
    print("candidates")
    parsed = C.parse_cn_text(ROWS)
    check("parser reads mailing street internally", parsed[0]["CAND_ST1"] == "1001 Secret Street")
    kept = [C.public_candidate(row, retrieved_at="2026-12-25T00:00:00+00:00", source_url=C.BULK[2028]) for row in parsed]
    kept = [row for row in kept if row]
    years = {row["election_year"] for row in kept}
    check("keeps 2027 and 2028 only", years == {2027, 2028} and len(kept) == 4)
    blob = json.dumps(kept)
    check("public rows omit street address", "Secret Street" not in blob and "Hidden Ave" not in blob and "Special Ln" not in blob)
    check("public rows omit mailing ZIP", "850330001" not in blob and "12207" not in blob)
    check("public rows omit address keys", not C.contains_address(kept))
    check("filing label says not certified ballot access", all("not certified ballot access" in row["filing_label"] for row in kept))
    house = next(row for row in kept if row["fec_id"] == "H6AZ01234")
    check("house district is numeric", house["district"] == 9 and house["office"] == "House")
    check("slug is keyed by FEC id", house["slug"] == "fec-h6az01234")
    senate = next(row for row in kept if row["office"] == "Senate")
    check("senate district is empty", senate["district"] is None)


def test_claim_excerpt_has_no_address():
    print("claims")
    row = C.public_candidate(C.parse_cn_text(ROWS)[0], retrieved_at="2026-12-25T00:00:00+00:00", source_url=C.BULK[2028])
    cid, claim = C.candidate_claim(row)
    blob = json.dumps(claim)
    check("claim id is stable", cid.startswith("c_"))
    check("claim excerpt has no mailing street", "Secret" not in blob and "Phoenix" not in blob)
    check("claim cites fec.gov", "fec.gov" in claim["source_url"])


if __name__ == "__main__":
    test_privacy_and_years()
    test_claim_excerpt_has_no_address()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("candidates_fec tests passed")
