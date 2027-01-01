"""Shared Wave 4D HTML helpers for official local roster parsing."""
from __future__ import annotations

import html as html_lib
import re

from local_registry import strip_comments
from local_wave4b_parse import official_name, usable_name


def uncommented(html):
    return strip_comments(html)


def heading_texts(html, tags=("h1", "h2", "h3")):
    html = uncommented(html)
    rows = []
    for tag in tags:
        for raw in re.findall(rf"<{tag}\b[^>]*>([\s\S]*?)</{tag}>", html, re.I):
            text = official_name(raw)
            if text:
                rows.append(text)
    return rows


def visible_text(html):
    html = uncommented(html)
    html = re.sub(r"<script[\s\S]*?</script>", " ", html, flags=re.I)
    html = re.sub(r"<style[\s\S]*?</style>", " ", html, flags=re.I)
    text = html_lib.unescape(re.sub(r"<[^>]+>", " ", html))
    return re.sub(r"\s+", " ", text).strip()


def named(value):
    name = official_name(value)
    return name if usable_name(name) else ""
