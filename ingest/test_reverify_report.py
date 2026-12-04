"""The weekly report reads claims and does not write them."""
import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

import reverify_report


class ReportTests(unittest.TestCase):
    def test_missing_snapshot_writes_no_claims(self):
        with tempfile.TemporaryDirectory() as tmp:
            missing = Path(tmp) / "claims.json"
            out = Path(tmp) / "report.json"
            report = reverify_report.build_report(missing, check_fn=lambda claim, votes: (True, "unused"))
            reverify_report.write_report(report, out)
            self.assertFalse(missing.exists())
            self.assertFalse(report["claims_present"])
            self.assertEqual(report["changed"], [])
            self.assertEqual(report["dead_links"], [])
            saved = json.loads(out.read_text())
            self.assertEqual(saved["mode"], "read-only")

    def test_dead_link_is_listed_and_the_file_stays_put(self):
        with tempfile.TemporaryDirectory() as tmp:
            claims = Path(tmp) / "sample.json"
            body = {"claims": {"c1": {"id": "c1", "status": "verified", "check": {"kind": "example", "url": "https://example.test/a?api_key=secret"}}}}
            claims.write_text(json.dumps(body))
            before = claims.read_bytes()
            report = reverify_report.build_report(claims, check_fn=lambda claim, votes: (False, "source HTTP 404"))
            self.assertEqual(claims.read_bytes(), before)
            self.assertEqual(report["dead_links"][0]["id"], "c1")
            self.assertEqual(report["changed"], [])
            self.assertNotIn("secret", json.dumps(report))
            self.assertNotIn("api_key", report["dead_links"][0]["url"])

    def test_changed_status_is_separate_from_a_dead_link(self):
        with tempfile.TemporaryDirectory() as tmp:
            claims = Path(tmp) / "sample.json"
            body = {"claims": {"c1": {"id": "c1", "status": "verified", "check": {"kind": "example", "url": "https://example.test/a"}}}}
            claims.write_text(json.dumps(body))
            report = reverify_report.build_report(claims, check_fn=lambda claim, votes: (False, "fields differ"))
            self.assertEqual(report["dead_links"], [])
            self.assertEqual(report["changed"][0]["live_status"], "blocked")

    def test_report_cannot_replace_claims(self):
        with self.assertRaises(RuntimeError):
            reverify_report.write_report({}, reverify_report.DEFAULT_CLAIMS)

    def test_main_prints_when_the_snapshot_is_absent(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "report.json"
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                code = reverify_report.main(["--claims", str(Path(tmp) / "missing.json"), "--out", str(out)])
            self.assertEqual(code, 0)
            self.assertIn("claims_present False", buf.getvalue())

    def test_default_checkout_has_no_snapshot(self):
        report = reverify_report.build_report(reverify_report.DEFAULT_CLAIMS, check_fn=lambda claim, votes: (_ for _ in ()).throw(AssertionError("should not fetch")))
        self.assertFalse(report["claims_present"])
        self.assertIn("no data/build/site/claims.json", report["note"])


if __name__ == "__main__":
    unittest.main()
