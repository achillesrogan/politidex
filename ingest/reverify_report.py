"""Read-only re-check of stored claims against their official sources.

This does not call verify.main and does not write claims.json, data/build, or
any published page. It writes one JSON report. A missing claims snapshot is
reported as such and is not treated as a download job.

verify.py imports raw files that are not in git, so a GitHub checkout cannot
load it. This script imports it only when those files are present.
"""
import argparse
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CLAIMS = ROOT / "data" / "build" / "site" / "claims.json"
UA = "Politidex-civic-research/0.1 (+https://politidex.icu; open-source non-profit)"


def safe_url(url):
    import re
    return re.sub(r"([?&])api_key=[^&]*&?", r"\1", url or "").rstrip("?&")


def dead_link(note):
    text = note or ""
    return text.startswith("source HTTP") and not text.startswith("source HTTP 200")


def load_check():
    try:
        import verify
    except Exception as exc:
        return None, type(exc).__name__
    return verify.check, ""


def http_status(url):
    if not url or url.endswith(".zip"):
        return 0, "bulk file not downloaded"
    request = urllib.request.Request(url, headers={"User-Agent": UA}, method="GET")
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            response.read(1024)
            return response.status, "source HTTP %s" % response.status
    except urllib.error.HTTPError as exc:
        return exc.code, "source HTTP %s" % exc.code
    except Exception:
        return 0, "source HTTP 0"


def source_url(claim):
    check = claim.get("check") or {}
    return check.get("url") or ""


def build_report(claims_path, check_fn=None, fetch_status=None):
    path = Path(claims_path)
    if not path.is_file():
        return {
            "mode": "read-only",
            "claims_present": False,
            "checked": 0,
            "changed": [],
            "dead_links": [],
            "note": "This checkout has no data/build/site/claims.json. Nothing was downloaded and no claim file was written.",
        }
    before = path.read_bytes()
    data = json.loads(before)
    claims = data.get("claims") or {}
    note = "Compared the stored status with a live read. No claim file was written."
    if check_fn is None:
        check_fn, reason = load_check()
        if check_fn is None:
            note = "Field comparison did not run (%s). Dead links are HTTP status only. No claim file was written." % reason
    changed = []
    dead = []
    seen = set()
    for claim_id, claim in claims.items():
        if not isinstance(claim, dict) or "check" not in claim:
            continue
        url = safe_url(source_url(claim))
        if check_fn is not None:
            try:
                ok, message = check_fn(claim, {})
            except Exception as exc:
                ok, message = False, "check error: " + type(exc).__name__
        else:
            if url in seen:
                continue
            seen.add(url)
            if fetch_status is None:
                _status, message = http_status(url)
            else:
                message = fetch_status(url)
            ok = message == "source HTTP 200"
        stored = claim.get("status")
        live = "verified" if ok else "blocked"
        row = {
            "id": claim.get("id") or claim_id,
            "kind": (claim.get("check") or {}).get("kind"),
            "stored_status": stored,
            "live_status": live,
            "note": message,
            "url": url,
        }
        if dead_link(message):
            dead.append(row)
        elif stored != live:
            changed.append(row)
    if path.read_bytes() != before:
        raise RuntimeError("claims file changed during a read-only report")
    return {
        "mode": "read-only",
        "claims_present": True,
        "checked": len(claims),
        "changed": changed,
        "dead_links": dead,
        "note": note,
    }


def write_report(report, out_path):
    dest = Path(out_path).resolve()
    claims = DEFAULT_CLAIMS.resolve()
    if dest == claims or dest.name == "claims.json":
        raise RuntimeError("refusing to write the report over claims.json")
    text = json.dumps(report, indent=1) + "\n"
    if "api_key=" in text:
        raise RuntimeError("refusing to write a report that contains an api key")
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(text)
    return dest


def main(argv=None):
    parser = argparse.ArgumentParser(description="Write a read-only re-verification report.")
    parser.add_argument("--claims", default=str(DEFAULT_CLAIMS))
    parser.add_argument("--out", required=True)
    args = parser.parse_args(argv)
    report = build_report(args.claims)
    write_report(report, args.out)
    print("reverify report", args.out, "claims_present", report["claims_present"], "checked", report["checked"], "changed", len(report["changed"]), "dead", len(report["dead_links"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
