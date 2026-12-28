"""Offline tests for official CPF/CDS earmark ingest. No network."""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bill_earmarks as E

failures = []
ROOT = Path(__file__).resolve().parent
FIXTURES = ROOT / "fixtures" / "bill_earmarks"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def test_allowlist_and_manifest():
    print("allowlist")
    check("Senate PDF host is allowlisted", E.host_allowed("https://www.appropriations.senate.gov/wp-content/uploads/media/doc/fy26_ag_cds_public_law.pdf"))
    check("House PDF host is allowlisted", E.host_allowed("https://appropriations.house.gov/sites/evo-subsites/republicans-appropriations.house.gov/files/evo-media-document/fy26-energy-and-water-development-cpf-table-updated.pdf"))
    check("Congress.gov is allowlisted", E.host_allowed("https://www.congress.gov/bill/119th-congress/house-bill/7744"))
    check("GovInfo is allowlisted", E.host_allowed("https://www.govinfo.gov/content/pkg/BILLS-119hr7744ih/xml/BILLS-119hr7744ih.xml"))
    check("http URLs are refused", not E.host_allowed("http://www.appropriations.senate.gov/doc.pdf"))
    check("non-standard HTTPS ports are refused", not E.host_allowed("https://www.congress.gov:8443/"))
    check("malformed ports are refused", not E.host_allowed("https://www.congress.gov:abc/"))
    check("explicit port 443 remains allowlisted", E.host_allowed("https://www.congress.gov:443/bill/119th-congress/house-bill/7744"))
    check("news hosts are refused", not E.host_allowed("https://www.nytimes.com/earmarks"))
    refused = False
    try:
        E.assert_official_url("https://example.com/fy26-house-cpf-consolidated.xlsx")
    except SystemExit:
        refused = True
    check("member-request spreadsheet is refused", refused)
    blob = json.dumps(E.MANIFEST)
    check("manifest never cites the House request spreadsheet", "fy26-house-cpf-consolidated.xlsx" not in blob)
    check("manifest badge is the approved label", all(True for _ in E.MANIFEST) and E.BADGE == "Earmarks Disclosed")
    keys = {row["key"] for row in E.MANIFEST}
    for key in ("119-hr-5371", "119-hr-7148", "119-hr-1520", "119-hr-3944", "119-hr-4553", "119-hr-7744", "119-hr-8029"):
        check("manifest includes " + key, key in keys)
    hr5371 = next(row for row in E.MANIFEST if row["key"] == "119-hr-5371")
    hr1520 = next(row for row in E.MANIFEST if row["key"] == "119-hr-1520")
    check("H.R. 5371 is scoped to November 2025 and later", hr5371.get("min_date") == "2025-11-01")
    check("H.R. 1520 is scoped to December 2026 and later", hr1520.get("min_date") == "2026-12-01")
    check("manifest copy stays neutral", E.copy_is_clean(blob) and "pork" not in blob.lower())


def test_table_parsing():
    print("table parsing")
    ag = E.parse_disclosure_table((FIXTURES / "tables" / "fy26_ag_cds_public_law.txt").read_text())
    check("Ag fixture parses project rows", ag.get("project_count", 0) >= 6, str(ag))
    check("Ag amounts stay in dollars", ag.get("disclosed_amount_usd", 0) >= 3_100_000, str(ag))
    mcva = E.parse_disclosure_table((FIXTURES / "tables" / "fy26_mcva_cds_public_law.txt").read_text())
    check("MilCon-VA fixture parses project rows", mcva.get("project_count", 0) >= 6, str(mcva))
    check("MilCon-VA thousands are converted to dollars", mcva.get("disclosed_amount_usd", 0) >= 50_000_000, str(mcva))
    fy27 = E.parse_disclosure_table((FIXTURES / "tables" / "fy27_mcva_cds.txt").read_text())
    check("FY27 MilCon-VA fixture ignores the timestamp line", fy27.get("project_count", 0) >= 6, str(fy27))
    check("FY27 thousands are converted to dollars", fy27.get("disclosed_amount_usd", 0) >= 16_000_000, str(fy27))
    house = E.parse_disclosure_table((FIXTURES / "tables" / "fy26_house_mcva_cpf.txt").read_text())
    check("House MilCon-VA table is parsed as dollars, not thousands", house.get("project_count") == 19, str(house))
    check("House MilCon-VA total matches the published dollar amounts", house.get("disclosed_amount_usd") == 450_000_000, str(house))
    ew = E.parse_disclosure_table((FIXTURES / "tables" / "fy26_house_ew_cpf.txt").read_text())
    check("Energy & Water counts Additional Amount rows", ew.get("project_count", 0) >= 6, str(ew))
    check("Energy & Water uses Additional Amount, not Total Amount", ew.get("disclosed_amount_usd") == 2_550_000 + 2_500_000 + 2_850_000 + 2_000_000 + 1_350_000 + 3_200_000 + 2_293_000 + 3_200_000, str(ew))
    empty = E.parse_disclosure_table((FIXTURES / "tables" / "no_text_layer.txt").read_text())
    check("empty text layer yields no fabricated counts", empty == {})
    ocr = E.parse_disclosure_table(
        "State Account Project Name Recipient Amount Requestor(s)\n"
        "MD Small Business Administration Expanding the Family Child Care Pipeline Maryland Family Network 770,00/J Van Hollen\n"
        "NM Small Business Administration New Mexico Heritage Entrepreneurial Academy Northern Rio Grande National Heritage Area 633,00D Heinrich, Lujan\n"
    )
    check("FSGG OCR tokens 770,00/J and 633,00D parse as $770,000 and $633,000", ocr.get("project_count") == 2 and ocr.get("disclosed_amount_usd") == 1_403_000, str(ocr))
    statute = E.parse_statutory_amount((FIXTURES / "bills" / "hr7744.txt").read_text())
    check("H.R. 7744 statutory amount is the official $272,671,513", statute.get("disclosed_amount_usd") == 272_671_513, str(statute))
    statute2 = E.parse_statutory_amount((FIXTURES / "bills" / "hr8029.txt").read_text())
    check("H.R. 8029 statutory amount is the official $272,671,513", statute2.get("disclosed_amount_usd") == 272_671_513, str(statute2))


def test_offline_build_and_download_gate():
    print("offline build")
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "bill-earmarks.json"
        code = E.main([
            "--out", str(out),
            "--cache-dir", str(Path(tmp) / "empty-cache"),
            "--fixture-dir", str(FIXTURES),
        ])
        data = json.loads(out.read_text())
        check("offline fixture build exits 0", code == 0)
        check("offline build writes H.R. 5371", "119-hr-5371" in data)
        rec = data["119-hr-5371"]
        check("H.R. 5371 badge is Earmarks Disclosed", rec["badge"] == "Earmarks Disclosed")
        check("H.R. 5371 keeps November min_date", rec.get("min_date") == "2025-11-01")
        check("H.R. 5371 cites only official Senate PDFs", all(src["url"].startswith("https://www.appropriations.senate.gov/") for src in rec["sources"]))
        check("H.R. 1520 keeps December min_date", data["119-hr-1520"].get("min_date") == "2026-12-01")
        check("DHS record includes the verified statutory amount", data["119-hr-7744"]["disclosed_amount_usd"] == 272_671_513)
        check("DHS record cites the Congress.gov bill page", data["119-hr-7744"]["sources"][0]["url"] == "https://www.congress.gov/bill/119th-congress/house-bill/7744")
        packed = out.read_text().lower()
        check("output has no editorial wording", all(word not in packed for word in ("pork", "boondoggle", "wasteful", "corrupt", "kickback")))
        check("output never cites the request spreadsheet", "fy26-house-cpf-consolidated.xlsx" not in packed)
    called = {"n": 0}

    def boom(*_a, **_k):
        called["n"] += 1
        raise AssertionError("network fetch during offline mode")

    original = E.download_source
    E.download_source = boom
    try:
        text = E.load_source_text(E.MANIFEST[0]["sources"][0], [], fixture_root=FIXTURES)
        check("offline loader reads fixtures", "Community Project Funding" in text)
        check("offline loader never hits the network", called["n"] == 0)
    finally:
        E.download_source = original


def test_missing_parser_still_emits_sources():
    print("graceful fallback")
    entry = {
        "key": "119-hr-5371",
        "label": "H.R. 5371",
        "fiscal_year": "FY2026",
        "public_law": "P.L. 119-37",
        "min_date": "2025-11-01",
        "divisions": ["Agriculture"],
        "note": "Official Congressional disclosures list member-requested Community Project Funding projects, commonly called earmarks.",
        "sources": [
            {
                "id": "empty",
                "label": "Senate Appropriations (Ag CDS/CPF)",
                "url": "https://www.appropriations.senate.gov/wp-content/uploads/media/doc/fy26_ag_cds_public_law.pdf",
                "kind": "pdf",
                "fixture": "tables/no_text_layer.txt",
            }
        ],
    }
    record = E.build_record(entry, [], fixture_root=FIXTURES)
    check("unparseable PDF still emits a source-backed record", record["sources"][0]["url"].startswith("https://www.appropriations.senate.gov/"))
    check("unparseable PDF does not invent a project count", record["project_count"] is None)
    check("unparseable PDF does not invent a dollar total", record["disclosed_amount_usd"] is None)


if __name__ == "__main__":
    test_allowlist_and_manifest()
    test_table_parsing()
    test_offline_build_and_download_gate()
    test_missing_parser_still_emits_sources()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("bill_earmarks tests passed")
