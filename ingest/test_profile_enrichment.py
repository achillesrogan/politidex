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
        slugs = list((doc.get("profiles") or {}).keys())
        self.assertGreaterEqual(len(slugs), 40)
        federal = [slug for slug in slugs if not slug.startswith("tx-")]
        state = [slug for slug in slugs if slug.startswith("tx-sen-") or slug.startswith("tx-rep-")]
        local = [slug for slug in slugs if slug.startswith("tx-") and not slug.startswith("tx-sen-") and not slug.startswith("tx-rep-")]
        self.assertTrue(10 <= len(federal) <= 15)
        self.assertTrue(15 <= len(state) <= 25)
        self.assertTrue(15 <= len(local) <= 25)
        self.assertTrue(any(slug.startswith("tx-montgomery-") for slug in local))
        self.assertIn("tx-dallas-county-county-judge", slugs)
        self.assertNotIn("tx-dallas-county-judge", slugs)
        site = Path(__file__).resolve().parent.parent / "data" / "build" / "site"
        available = E.available_profile_slugs(site)
        if available is None:
            self.assertEqual(E.unmatched_overlay_slugs(doc, available), [])
        else:
            self.assertEqual(E.validate_overlay(doc, available_slugs=available), [])
        for slug, record in (doc.get("profiles") or {}).items():
            self.assertRegex(slug, r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
            self.assertFalse(E.contains_pii(record), slug)
            enrichment = record.get("enrichment") or {}
            for committee in enrichment.get("committees") or []:
                self.assertTrue(E.is_iso_date(committee.get("source_date")), slug)
                self.assertTrue(E.cited_https_url(committee.get("source_url")), slug)
            portrait = (enrichment.get("portrait") or {}).get("url")
            if portrait:
                self.assertEqual(E.official_portrait_url(portrait), portrait, slug)
            for link in enrichment.get("official_links") or []:
                self.assertEqual(E.official_link_url(link.get("url")), link.get("url"), slug)
            path = record.get("path_and_background") or {}
            for milestone in path.get("milestones") or []:
                self.assertTrue(E.is_iso_date(milestone.get("source_date")), slug)
            for quote in path.get("on_the_record") or []:
                self.assertTrue(E.is_iso_date(quote.get("source_date")), slug)

    def test_merge_writes_only_existing_gitignored_profiles(self):
        with tempfile.TemporaryDirectory() as folder:
            site = Path(folder)
            profiles = site / "profiles"
            profiles.mkdir()
            (profiles / "tx-sen-15.json").write_text(json.dumps({"person": {"slug": "tx-sen-15"}, "facts": []}))
            overlay = {
                "profiles": {
                    "tx-sen-15": {"path_and_background": {"milestones": [{"category": "career", "text": "Listed role", **CITED}]}},
                    "missing-slug": {"enrichment": {"office_context": {"level": "local"}}},
                }
            }
            available = E.available_profile_slugs(site)
            self.assertEqual(E.unmatched_overlay_slugs(overlay, available), ["missing-slug"])
            self.assertTrue(any("missing-slug" in item for item in E.validate_overlay(overlay, available_slugs=available)))
            with self.assertRaises(ValueError):
                E.merge_overlay_into_profiles(site, overlay)
            written = E.merge_overlay_into_profiles(site, {
                "profiles": {
                    "tx-sen-15": {"path_and_background": {"milestones": [{"category": "career", "text": "Listed role", **CITED}]}},
                }
            })
            self.assertEqual(written, 1)
            saved = json.loads((profiles / "tx-sen-15.json").read_text())
            self.assertIn("path_and_background", saved)
            self.assertFalse((profiles / "missing-slug.json").exists())
            self.assertIsNone(E.available_profile_slugs(Path(folder) / "absent-site"))

    def test_district_labels_omit_duplicates_and_never_stay_bare(self):
        self.assertEqual(
            E.format_district_or_place("1", "Harris County Commissioner, Precinct 1", "Precinct"),
            "",
        )
        self.assertEqual(
            E.format_district_or_place("A", "Houston City Council, District A", "District"),
            "",
        )
        self.assertEqual(E.format_district_or_place("1", "County Commissioner", "Precinct"), "Precinct 1")
        self.assertEqual(E.format_district_or_place("A", "City Council", "District"), "District A")

    def test_office_context_and_coverage_reject_html_and_pii(self):
        html_errors = E.validate_enrichment_record({
            "enrichment": {"office_context": {"level": "local", "body": "<b>Mayor</b>", "jurisdiction": "City of Houston"}},
        }, slug="tx-houston-mayor")
        self.assertTrue(any("HTML" in item for item in html_errors))
        pii_errors = E.validate_enrichment_record({
            "enrichment": {
                "office_context": {"level": "local", "body": "Mayor", "jurisdiction": "Call 512-555-0100"},
                "coverage": [{"id": "committees", "status": "not_published", "note": "Email hidden.person@example.invalid"}],
            },
        }, slug="tx-houston-mayor")
        self.assertTrue(any("personal contact" in item for item in pii_errors))

    def test_official_links_allow_municipal_hosts_and_reject_social(self):
        self.assertEqual(E.official_link_url("https://www.houstontx.gov/mayor/"), "https://www.houstontx.gov/mayor/")
        self.assertEqual(E.official_link_url("https://www.mctx.org/"), "https://www.mctx.org/")
        self.assertEqual(E.official_link_url("https://www.mctxsheriff.org/"), "https://www.mctxsheriff.org/")
        self.assertEqual(E.official_link_url("https://www.mctotx.org/about_us/index.php"), "https://www.mctotx.org/about_us/index.php")
        self.assertEqual(E.official_link_url("https://mocotreasurer.org/about/"), "https://mocotreasurer.org/about/")
        self.assertEqual(E.official_link_url("https://www.mctxdao.org/"), "https://www.mctxdao.org/")
        self.assertEqual(E.official_link_url("https://www.cityofconroe.org/"), "https://www.cityofconroe.org/")
        undated = E.validate_enrichment_record({
            "enrichment": {"committees": [{"name": "Finance", "source_url": "https://senate.texas.gov/members.php", "source_publisher": "Texas Senate"}]},
        }, slug="tx-sen-15")
        self.assertTrue(any("ISO source_date" in item for item in undated))
        self.assertEqual(E.official_link_url("https://www.hidalgocounty.us/"), "https://www.hidalgocounty.us/")
        for url in (
            "https://www.facebook.com/cityoffice",
            "https://x.com/cityoffice",
            "https://twitter.com/cityoffice",
            "https://www.instagram.com/cityoffice",
            "https://www.tiktok.com/@cityoffice",
            "https://www.linkedin.com/company/cityoffice",
            "https://www.youtube.com/watch?v=abcd",
        ):
            self.assertIsNone(E.official_link_url(url), url)
        errors = E.validate_enrichment_record({
            "enrichment": {"official_links": [{"kind": "official_profile", "label": "Social page", "url": "https://www.facebook.com/cityoffice"}]},
        })
        self.assertTrue(errors)


if __name__ == "__main__":
    unittest.main()
