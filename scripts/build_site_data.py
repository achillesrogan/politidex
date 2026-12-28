#!/usr/bin/env python3
"""Validate optional profile enrichment and merge it into the gitignored site snapshot.

PR #94+ can add verified rows to data/enrichment/profiles.json with no schema
change. This script never writes data/build/site files into git.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "ingest"))

from profile_enrichment import available_profile_slugs, load_overlay, merge_overlay_into_profiles, validate_overlay

SITE = ROOT / "data" / "build" / "site"


def main(argv=None):
    parser = argparse.ArgumentParser(description="Validate and merge optional profile enrichment.")
    parser.add_argument("--overlay", default=str(ROOT / "data" / "enrichment" / "profiles.json"))
    parser.add_argument("--site", default=str(SITE))
    parser.add_argument("--check", action="store_true", help="Validate only; do not write profile files.")
    args = parser.parse_args(argv)

    doc = load_overlay(args.overlay)
    site = Path(args.site)
    available = available_profile_slugs(site)
    errors = validate_overlay(doc, available_slugs=available)
    if errors:
        for error in errors[:50]:
            print(error, file=sys.stderr)
        raise SystemExit(f"profile enrichment FAILED: {len(errors)} problems")

    count = len(doc.get("profiles") or {})
    if args.check:
        matched = "matched to site profiles" if available is not None else "no site snapshot to match"
        print(f"profile enrichment: {count} overlay records valid; {matched}")
        return 0

    if available is None:
        print(f"profile enrichment: {count} overlay records valid; no site snapshot to merge")
        return 0

    written = merge_overlay_into_profiles(site, doc)
    print(f"profile enrichment: {count} overlay records valid; merged {written} profiles")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
