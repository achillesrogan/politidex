"""Citation, shortener, PII, and schema checks for profile enrichment."""
import json
import tempfile
import unittest
from pathlib import Path

import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import profile_enrichment as E


CITED = {
    "source_url": "https://house.texas.gov/members/3985",
    "source_publisher": "Texas House of Representatives",
    "source_date": "2026-01-15",
}


class ProfileEnrichmentTests(unittest.TestCase):
    def test_iso_dates(self):
        self.assertTrue(E.is_iso_date("2026"))
        self.assertTrue(E.is_iso_date("2026-01"))
        self.assertTrue(E.is_iso_date("2026-01-15"))
        self.assertFalse(E.is_iso_date("2026-13-01"))
        self.assertFalse(E.is_iso_date("yesterday"))

    def test_https_and_shortener_rejection(self):
        self.assertEqual(E.cited_https_url("https://senate.texas.gov/members.php"), "https://senate.texas.gov/members.php")
        self.assertIsNone(E.cited_https_url("http://senate.texas.gov/members.php"))
        self.assertIsNone(E.cited_https_url("javascript:alert(1)"))
        self.assertIsNone(E.cited_https_url("data:text/plain,hi"))
        for host in ("bit.ly", "t.co", "tinyurl.com", "goo.gl", "ow.ly", "buff.ly", "rb.gy", "is.gd"):
            self.assertIsNone(E.cited_https_url(f"https://{host}/abcd"), host)

    def test_pii_rejection(self):
        self.assertFalse(E.contains_pii("clerk@houstontx.gov"))
        self.assertTrue(E.contains_pii("hidden.person@example.invalid"))
        self.assertTrue(E.contains_pii("512-555-0100"))
        self.assertTrue(E.contains_pii("100 Hidden Street"))

    def test_valid_record_passes(self):
        record = {
            "enrichment": {
                "office_context": {"level": "state", "body": "Texas Senate", "jurisdiction": "Texas", "district_or_place": "District 15"},
                "committees": [{"name": "Finance", **CITED, "source_url": "https://senate.texas.gov/members.php"}],
                "official_links": [{"kind": "official_profile", "label": "Official member page", "url": "https://senate.texas.gov/member.php?d=15"}],
                "portrait": {"url": "https://senate.texas.gov/members/d15/img/Cook.jpg"},
            },
            "path_and_background": {
                "milestones": [{"category": "prior_office", "text": "Listed prior public office", **CITED}],
                "on_the_record": [{"quote": "The journal is the official record.", "attribution": "Senate journal", **CITED}],
            },
        }
        self.assertEqual(E.validate_enrichment_record(record, slug="tx-sen-15"), [])

    def test_invalid_record_fails_fast(self):
        errors = E.validate_enrichment_record({
            "path_and_background": {
                "milestones": [{"category": "career", "text": "Guessed", "source_url": "https://bit.ly/abcd", "source_publisher": "X", "source_date": "2026"}],
                "on_the_record": [{"quote": "Hi", "attribution": "Y", "source_url": "http://example.invalid", "source_publisher": "Z", "source_date": "nope"}],
            }
        }, slug="tx-rep-134")
        self.assertTrue(errors)
        self.assertTrue(any("https://" in item or "ISO" in item for item in errors))

    def test_repo_overlay_is_valid_and_backward_compatible(self):
        doc = E.load_overlay(Path(__file__).resolve().parent.parent / "data" / "enrichment" / "profiles.json")
        self.assertIsInstance(doc.get("profiles"), dict)
        self.assertEqual(E.validate_overlay(doc), [])
        self.assertEqual(E.validate_overlay({"schema_version": 1, "profiles": {}}), [])

    def test_merge_writes_only_existing_gitignored_profiles(self):
        with tempfile.TemporaryDirectory() as folder:
            site = Path(folder)
            profiles = site / "profiles"
            profiles.mkdir()
            (profiles / "tx-sen-15.json").write_text(json.dumps({"person": {"slug": "tx-sen-15"}, "facts": []}))
            written = E.merge_overlay_into_profiles(site, {
                "profiles": {
                    "tx-sen-15": {"path_and_background": {"milestones": [{"category": "career", "text": "Listed role", **CITED}]}},
                    "missing-slug": {"enrichment": {"office_context": {"level": "local"}}},
                }
            })
            self.assertEqual(written, 1)
            saved = json.loads((profiles / "tx-sen-15.json").read_text())
            self.assertIn("path_and_background", saved)
            self.assertFalse((profiles / "missing-slug.json").exists())


if __name__ == "__main__":
    unittest.main()
