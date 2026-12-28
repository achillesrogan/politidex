"""Offline tests for official Congress.gov bill-summary ingest. No network."""
from __future__ import annotations

import io
import json
import os
import shutil
import sys
import tempfile
import urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bill_summaries as B

failures = []
ROOT = Path(__file__).resolve().parent
FIXTURES = ROOT / "fixtures" / "bill_summaries"
CACHE = FIXTURES / "cache"
PROFILES = FIXTURES / "profiles"


def check(label, ok, detail=""):
    print(("  ok  " if ok else " FAIL ") + label + ((" — " + detail) if detail and not ok else ""))
    if not ok:
        failures.append(label)


def test_normalization():
    print("normalization")
    check("House H R 23", B.parse_bill_refs("H R 23") == [("HR", "23")])
    check("House H J RES 25", B.parse_bill_refs("H J RES 25") == [("HJRES", "25")])
    check("House H RES 53", B.parse_bill_refs("H RES 53") == [("HRES", "53")])
    check("House H CON RES 14", B.parse_bill_refs("H CON RES 14") == [("HCONRES", "14")])
    check("Senate H.R. 23", B.parse_bill_refs("H.R. 23") == [("HR", "23")])
    check("Senate S.J.Res. 10", B.parse_bill_refs("S.J.Res. 10") == [("SJRES", "10")])
    check("Senate S. 5", B.parse_bill_refs("S. 5") == [("S", "5")])
    check("S.J.Res. is not read as S.", B.parse_bill_refs("S.J.Res. 10")[0][0] == "SJRES")
    amendment = B.refs_from_vote({
        "legis": "S.Amdt.",
        "question": "On the Amendment S.Amdt. 6747 to S.Amdt. 6732 to H.R. 6500",
    })
    check("amendment question yields underlying H.R. 6500", amendment == [(119, "HR", "6500")])
    check("nomination is not a bill", B.parse_bill_refs("PN 1425") == [])


def test_collect_snapshot_rows():
    print("snapshot collection")
    profiles = B.load_profiles(PROFILES)
    bills = B.collect_bills_from_profiles(profiles)
    keys = {B.bill_key(c, t, n) for c, t, n in bills}
    check("collects House space-separated H R 23", "119-hr-23" in keys)
    check("collects Senate dotted S.J.Res. 10", "119-sjres-10" in keys)
    check("collects House H RES 53", "119-hres-53" in keys)
    check("collects amendment-embedded H.R. 6500", "119-hr-6500" in keys)
    check("collects H J RES 25", "119-hjres-25" in keys)
    check("collects H CON RES 14", "119-hconres-14" in keys)
    check("collects S. 5", "119-s-5" in keys)


def test_html_and_first_sentence():
    print("CRS text")
    html = (
        "<p><strong>Illegitimate Court Counteraction Act</strong></p>"
        "<p>This bill imposes sanctions against foreign persons (individuals and entities) "
        "who assist the International Criminal Court (ICC) in investigating, arresting, "
        "detaining, or prosecuting certain individuals.</p>"
        "<p>The bill categorizes as protected persons (1) any U.S. individual.</p>"
    )
    stripped = B.strip_html(html)
    check("HTML tags are removed", "<" not in stripped and "strong" not in stripped)
    first = B.crs_first_sentence(html)
    check(
        "CRS first sentence skips the short-title paragraph",
        first.startswith("This bill imposes sanctions") and "Illegitimate Court Counteraction Act This bill" not in first,
        first,
    )
    check("CRS first sentence stays verbatim", first.endswith("certain individuals."))
    abbrev = B.first_sentence(
        "This bill cites U.S.C. 5 and Sec. 3 of H.R. 23, S.J.Res. 10, and Amdt. No. 4. Next sentence."
    )
    check("abbreviations do not split the first sentence", abbrev.endswith("Amdt. No. 4."), abbrev)
    initials = B.first_sentence("Peter A. Feldman of Maryland testified. Later.")
    check("middle initials do not split the first sentence", initials == "Peter A. Feldman of Maryland testified.", initials)
    eo = B.first_sentence("The President issued E.O. 14156 on January 20, 2025. Later.")
    check("E.O. does not split the first sentence", eo.endswith("January 20, 2025."), eo)
    inc = B.first_sentence("The Acme Inc. plant closed. Later.")
    check("Inc. does not split the first sentence", inc == "The Acme Inc. plant closed.", inc)
    programs = "This bill funds rural broadband programs. The next sentence must stay out."
    check("programs. keeps original casing and ends the sentence", B.first_sentence(programs) == "This bill funds rural broadband programs.", B.first_sentence(programs))
    check("modify is not rewritten as modiFY", "modify" in B._protect_abbreviations("modify the program") and "modiFY" not in B._protect_abbreviations("modify the program"))
    check("clarifying is not rewritten as clariFYing", B._protect_abbreviations("clarifying rules") == "clarifying rules")
    check("interest. keeps original casing", B.first_sentence("The bill lowers interest. Later.") == "The bill lowers interest.")
    multi = B.crs_first_sentence(
        "<p>This bill modifies eligibility for certain programs.</p>"
        "<p>The bill also clarifying language is not a first sentence.</p>"
    )
    check("multi-sentence CRS summaries keep only the first official sentence", multi == "This bill modifies eligibility for certain programs.", multi)


def test_disclaimer_br_and_vehicle_titles():
    print("CRS polish")
    draft = (
        "<p>The following analysis is based on draft bill text received on January 3, 2026.</p>"
        "<p>This bill extends NASA programs through fiscal year 2027.</p>"
    )
    first = B.crs_first_sentence(draft)
    check("draft-text disclaimer is skipped", first == "This bill extends NASA programs through fiscal year 2027.", first)
    note = B.crs_first_sentence("<p>Note: This summary is based on draft text.</p><p>This bill requires a report.</p>")
    check("Note disclaimer is skipped", note == "This bill requires a report.", note)
    glued = B.crs_first_sentence("<p><strong>Ratepayer Protection Act</strong><br/>The bill requires each state to consider certain ratepayer protections.</p>")
    check("br-separated short titles are not glued onto the first sentence", glued == "The bill requires each state to consider certain ratepayer protections.", glued)
    spaced = B.strip_html("<p>non-U.S. nationals ( aliens under federal law) and the Act , as amended.</p>")
    check("HTML stripping normalizes stray spaces", spaced == "non-U.S. nationals (aliens under federal law) and the Act, as amended.", spaced)
    payloads = B.load_bill_payloads(119, "HR", "6500", [CACHE])
    record = B.build_record(119, "HR", "6500", payloads)
    check("rewritten vehicle bills use the current display title", record["short_title"] == "Continuing Appropriations and Extensions Act, 2027", record["short_title"])
    check("stale Passed House short titles are not used", record["short_title"] != "AGOA Extension Act")
    stale = B.short_title_from(
        {"title": "To amend the Public Health Service Act to reauthorize a transplant program."},
        [
            {"title": "Charlotte Woodward Organ Transplant Discrimination Prevention Act", "titleType": "Short Title(s) as Passed House"},
            {"title": "To amend the Public Health Service Act to reauthorize a transplant program.", "titleType": "Display Title"},
        ],
    )
    check("official display titles do not keep a stale parenthetical short title", stale == "", stale)


def test_latest_summary_and_fallback():
    print("record build")
    payloads = B.load_bill_payloads(119, "HR", "6500", [CACHE])
    chosen = B.select_crs_summary(B.summaries_list(payloads["summaries"]))
    check("latest CRS summary is the Public Law text", (chosen or {}).get("actionDesc") == "Public Law")
    record = B.build_record(119, "HR", "23", B.load_bill_payloads(119, "HR", "23", [CACHE]), retrieved_at="2026-12-28T00:00:00+00:00")
    check("H.R. 23 key fields exist", record["label"] == "H.R. 23" and record["short_title"] == "Illegitimate Court Counteraction Act")
    check("H.R. 23 uses official CRS first sentence", record["crs_first_sentence"].startswith("This bill imposes sanctions against foreign persons"))
    check("H.R. 23 source is the public Congress.gov page", record["source_url"] == "https://www.congress.gov/bill/119th-congress/house-bill/23")
    check("H.R. 23 official title is Congress.gov text", record["official_title"].startswith("To impose sanctions with respect to the International Criminal Court"))
    sjres = B.build_record(119, "SJRES", "10", B.load_bill_payloads(119, "SJRES", "10", [CACHE]))
    check("S.J.Res. 10 first sentence is the official CRS sentence", sjres["crs_first_sentence"].startswith("This joint resolution terminates the national emergency"))
    check("S.J.Res. 10 source URL uses senate-joint-resolution", sjres["source_url"].endswith("/senate-joint-resolution/10"))
    hres = B.build_record(119, "HRES", "53", B.load_bill_payloads(119, "HRES", "53", [CACHE]))
    check("H.Res. 53 has no CRS summary", hres["crs_first_sentence"] == "" and hres["crs_summary_text"] == "")
    check("H.Res. 53 falls back to the official title", hres["official_title"].startswith("Providing for consideration of the bill (H.R. 471)"))
    check("H.Res. 53 explanation kind is official purpose", hres["explanation_kind"] == "official_purpose")
    check("H.Res. 53 explanation label marks CRS as pending", hres["explanation_label"] == "Official bill purpose (CRS summary pending)")
    check("H.R. 23 explanation kind is CRS summary", record["explanation_kind"] == "crs_summary")
    blob = json.dumps(record) + json.dumps(sjres) + json.dumps(hres)
    check("records never invent summary text", "hallucinat" not in blob.lower())


def test_offline_build_and_key_hygiene():
    print("offline build")
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "bill-summaries.json"
        code = B.main([
            "--profiles-dir", str(PROFILES),
            "--out", str(out),
            "--cache-dir", str(Path(tmp) / "empty-cache"),
            "--fixture-dir", str(CACHE),
        ])
        data = json.loads(out.read_text())
        check("offline fixture build exits 0", code == 0)
        check("default CLI limit is unlimited", B.parse_args([]).limit == 0)
        check("offline build writes H.R. 23 from fixtures", "119-hr-23" in data)
        check("offline build writes S.J.Res. 10 from fixtures", "119-sjres-10" in data)
        check("offline build writes H.Res. 53 from fixtures", "119-hres-53" in data)
        check("offline build writes amendment bill H.R. 6500 from fixtures", "119-hr-6500" in data)
        check("bills absent from fixtures are omitted rather than invented", "119-hjres-25" not in data)
        packed = out.read_text()
        check("output has no API key material", "api_key=" not in packed and "DEMO_KEY" not in packed and "X-Api-Key" not in packed)
    check("request URLs stay relative and key-free", "api_key=" not in B.request_url("/bill/119/hr/23?format=json"))
    refused = False
    try:
        B.request_url("/bill/119/hr/23?api_key=secret")
    except SystemExit:
        refused = True
    check("query-string API keys are refused", refused)
    source = Path(B.__file__).read_text()
    check("ingest sends the key only as X-Api-Key", '"X-Api-Key": key' in source)
    check("Congress.gov requests never put the key in the query string", "api_key=\" + " not in source and "?api_key=" not in source)
    env_before = os.environ.get("CONGRESS_API_KEY")
    os.environ.pop("CONGRESS_API_KEY", None)
    os.environ.pop("DATA_GOV_API_KEY", None)
    check("missing keys do not fall back to DEMO_KEY", B.api_key() == "")
    if env_before is not None:
        os.environ["CONGRESS_API_KEY"] = env_before


def test_download_flag_required_for_network():
    print("download gate")
    called = {"n": 0}

    def boom(*_a, **_k):
        called["n"] += 1
        raise AssertionError("network fetch during offline mode")

    original = B.fetch_json
    B.fetch_json = boom
    try:
        payloads = B.load_bill_payloads(119, "HR", "23", [CACHE])
        check("offline loader reads fixtures", payloads is not None and payloads["bill"] is not None)
        check("offline loader never hits the network", called["n"] == 0)
    finally:
        B.fetch_json = original


class FakeResponse:
    def __init__(self, payload):
        self._payload = payload if isinstance(payload, (bytes, bytearray)) else json.dumps(payload).encode("utf-8")

    def read(self):
        return self._payload

    def __enter__(self):
        return self

    def __exit__(self, *_exc):
        return False


def test_uncapped_voted_bill_discovery():
    print("uncapped discovery")
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        votes = []
        for number in range(1, 351):
            votes.append({"question": "On Passage", "legis": "H R %d" % number})
        (folder / "many.json").write_text(json.dumps({"recent_votes": votes}))
        bills = B.collect_bills_from_profiles(B.load_profiles(folder))
        check("collects every unique voted bill past the old 300 cap", len(bills) == 350, str(len(bills)))
        check("default apply_limit keeps the full set", len(B.apply_limit(bills, 0)) == 350)
        check("explicit --limit still caps a smoke run", len(B.apply_limit(bills, 300)) == 300)
        check("None limit is unlimited", len(B.apply_limit(bills, None)) == 350)


def test_incremental_cache_and_refresh():
    print("incremental cache")
    with tempfile.TemporaryDirectory() as tmp:
        cache = Path(tmp) / "cache"
        shutil.copytree(CACHE, cache)
        calls = []

        def fake_fetch(path, key):
            calls.append(path)
            raise AssertionError("cached bill should not be fetched: " + path)

        payloads = B.download_bill(119, "HR", "23", "test-key", cache, fetch=fake_fetch)
        check("cached H.R. 23 payloads are reused", payloads["bill"] is not None and payloads["summaries"] is not None)
        check("repeat download skips already-cached bills", calls == [])

        missing_dir = cache / "119-hr-10939"
        missing_dir.mkdir()
        (missing_dir / "bill.json").write_text(json.dumps({
            "bill": {"title": "Nigerian Accountability Act", "number": "10939", "type": "HR"}
        }))
        (missing_dir / "titles.json").write_text(json.dumps({
            "titles": [
                {"title": "  To require   a report on accountability.  ", "titleType": "Official Title as Introduced"},
                {"title": "Nigerian Accountability Act", "titleType": "Display Title"},
            ]
        }))
        (missing_dir / "summaries.json").write_text(json.dumps({"summaries": []}))
        fetched = []

        def refresh_fetch(path, key):
            fetched.append(path.split("?", 1)[0])
            if path.endswith("/summaries?format=json&limit=250&fromDateTime=1990-01-01T00:00:00Z") or "/summaries?" in path:
                return {"summaries": []}
            if path.endswith("/titles?format=json&limit=250") or "/titles?" in path:
                return {"titles": [{"title": "To require a report on accountability.", "titleType": "Official Title as Introduced"}]}
            return {"bill": {"title": "Nigerian Accountability Act"}}

        B.download_bill(119, "HR", "10939", "test-key", cache, fetch=refresh_fetch)
        check("missing CRS cache is reused until a targeted refresh", fetched == [])
        B.download_bill(119, "HR", "10939", "test-key", cache, refresh_missing_crs=True, fetch=refresh_fetch)
        check("targeted refresh re-fetches only summaries when CRS is missing", fetched == ["/bill/119/hr/10939/summaries"], str(fetched))
        fetched.clear()
        B.download_bill(119, "HR", "23", "test-key", cache, refresh_missing_crs=True, fetch=refresh_fetch)
        check("targeted refresh leaves bills that already have a CRS summary", fetched == [])
        fetched.clear()
        B.download_bill(119, "HR", "23", "test-key", cache, refresh=True, fetch=refresh_fetch)
        check("--refresh re-fetches bill, titles, and summaries", fetched == [
            "/bill/119/hr/23",
            "/bill/119/hr/23/titles",
            "/bill/119/hr/23/summaries",
        ], str(fetched))


def test_titles_purpose_fallback():
    print("official purpose fallback")
    payloads = {
        "bill": {"bill": {"title": "Nigerian Accountability Act", "policyArea": {"name": "Foreign Affairs"}}},
        "titles": {"titles": [
            {"title": "Nigerian Accountability Act", "titleType": "Display Title"},
            {"title": "  To require   the Secretary of State to report on accountability. \n", "titleType": "Official Title as Introduced"},
        ]},
        "summaries": {"summaries": []},
    }
    record = B.build_record(119, "HR", "10939", payloads, retrieved_at="2026-12-28T00:00:00+00:00")
    check("vague short title still keeps the official purpose title", record["short_title"] == "Nigerian Accountability Act")
    check("official_title strips redundant whitespace", record["official_title"] == "To require the Secretary of State to report on accountability.")
    check("missing CRS uses official_purpose explanation", record["explanation_kind"] == "official_purpose")
    check("purpose explanation text is the official title", record["explanation_text"] == record["official_title"])
    check("purpose label is explicit", record["explanation_label"] == B.PURPOSE_LABEL)
    check("CRS fields stay empty when Congress.gov has not published a summary", record["crs_summary_text"] == "" and record["crs_first_sentence"] == "")


def test_header_only_key_and_backoff():
    print("key hygiene and backoff")
    seen = {"headers": None, "url": None, "n": 0}

    def opener(req, timeout=40):
        seen["n"] += 1
        seen["headers"] = {name.lower(): value for name, value in req.header_items()}
        seen["url"] = req.full_url
        if seen["n"] < 3:
            raise urllib.error.HTTPError(req.full_url, 429, "Too Many Requests", {"Retry-After": "0"}, io.BytesIO(b""))
        return FakeResponse({"ok": True, "request": {"url": "https://api.congress.gov/v3/bill/119/hr/23?api_key=leaked"}})

    delays = []
    data = B.fetch_json("/bill/119/hr/23?format=json", "secret-key", opener=opener, sleep=delays.append)
    check("X-Api-Key header is sent", seen["headers"] and seen["headers"].get("x-api-key") == "secret-key")
    check("query string stays key-free", seen["url"] and "api_key=" not in seen["url"] and "secret-key" not in seen["url"])
    check("HTTP 429 retries with backoff", seen["n"] == 3 and data and data.get("ok") is True)
    check("backoff sleeps between 429 retries", len([item for item in delays if item > 0]) >= 2, str(delays))
    packed = json.dumps(data)
    check("persisted payloads scrub api_key=", "api_key=" not in packed and "leaked" not in packed)
    check("scrub_text removes api_key query values", "secret" not in B.scrub_text("https://api.congress.gov/v3/bill?api_key=secret&format=json"))

    five = {"n": 0}

    def flaky(req, timeout=40):
        five["n"] += 1
        if five["n"] == 1:
            raise urllib.error.HTTPError(req.full_url, 503, "Unavailable", {}, io.BytesIO(b""))
        return FakeResponse({"bill": {"title": "To require a report."}})

    recovered = B.fetch_json("/bill/119/hr/1?format=json", "secret-key", opener=flaky, sleep=lambda *_: None)
    check("transient 5xx responses are retried", five["n"] == 2 and recovered["bill"]["title"].startswith("To require"))


if __name__ == "__main__":
    test_normalization()
    test_collect_snapshot_rows()
    test_html_and_first_sentence()
    test_disclaimer_br_and_vehicle_titles()
    test_latest_summary_and_fallback()
    test_offline_build_and_key_hygiene()
    test_download_flag_required_for_network()
    test_uncapped_voted_bill_discovery()
    test_incremental_cache_and_refresh()
    test_titles_purpose_fallback()
    test_header_only_key_and_backoff()
    if failures:
        print("FAILED", len(failures))
        sys.exit(1)
    print("bill_summaries tests passed")
