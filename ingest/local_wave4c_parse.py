"""Shared Wave 4C HTML helpers for official local roster parsing."""
from __future__ import annotations

import html as html_lib
import re

from local_registry import strip_comments
from local_wave4b_parse import official_name, usable_name

DIRECTORY_ROW = re.compile(
    r'<a\b[^>]*class="[^"]*fw-bold no-underline-link[^"]*"[^>]*>\s*([\s\S]*?)\s*</a>\s*<div class="d-sm-block d-none">\s*([\s\S]*?)\s*</div>',
    re.I,
)


def uncommented(html):
    return strip_comments(html)


def directory_entries(html):
    rows = []
    for raw_name, raw_title in DIRECTORY_ROW.findall(uncommented(html)):
        name = official_name(raw_name)
        title = html_lib.unescape(re.sub(r"<[^>]+>", " ", raw_title))
        title = re.sub(r"\s+", " ", title).strip()
        rows.append((name, title))
    return rows


def directory_name(html, title_match):
    for name, title in directory_entries(html):
        if title_match(title) and usable_name(name):
            return name
    return ""


def heading_name(html, pattern):
    html = uncommented(html)
    for tag in ("h3", "h2", "h1"):
        for raw in re.findall(rf"<{tag}\b[^>]*>([\s\S]*?)</{tag}>", html, re.I):
            text = official_name(raw)
            text = re.sub(pattern, "", text, flags=re.I).strip(" ,")
            text = re.sub(r"^(?:The\s+)?Honorable\s+", "", text, flags=re.I).strip(" ,")
            if usable_name(text):
                return text
    return ""
