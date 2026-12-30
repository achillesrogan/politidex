"""Shared Wave 4B HTML helpers for official local roster parsing."""
from __future__ import annotations

import html as html_lib
import re

from local_registry import strip_comments, strip_html

NAME_TOKEN = r"[A-Z][A-Za-z.'\"\-]+"
NICKNAME_TOKEN = r'"[A-Za-z.]+"'
PERSON_NAME = NAME_TOKEN + r"(?:\s+(?:" + NICKNAME_TOKEN + r"|[A-Z]\.|" + NAME_TOKEN + r")){1,3}"


def page_text(html):
    text = strip_comments(html)
    text = re.sub(r"<script[\s\S]*?</script>", " ", text, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    text = re.sub(r'<span class="ae-compliance-indent"[\s\S]*?</span>', " ", text, flags=re.I)
    return html_lib.unescape(strip_html(text)).replace("\xa0", " ")


def official_name(value):
    text = html_lib.unescape(strip_html(value)).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip(" ,")
    text = re.sub(r"^(?:Honorable|Hon\.|Dr\.)\s+", "", text, flags=re.I)
    text = text.replace("“", '"').replace("”", '"')
    text = re.sub(r"\s+", " ", text).strip(" ,")
    if text.isupper() or text.islower():
        parts = []
        for token in text.split():
            lowered = token.lower().rstrip(".")
            if re.fullmatch(r"[A-Za-z]\.", token):
                parts.append(token.upper())
            elif lowered in {"jr", "sr", "ii", "iii", "iv"}:
                suffix = lowered.upper() if lowered in {"ii", "iii", "iv"} else lowered[:1].upper() + lowered[1:]
                parts.append(suffix + ("." if token.endswith(".") or lowered in {"jr", "sr"} else ""))
            else:
                parts.append("-".join(piece[:1].upper() + piece[1:].lower() for piece in token.split("-") if piece))
        text = " ".join(parts)
    return text.strip(" ,")


ROLE_WORDS = {
    "mayor", "judge", "county", "district", "precinct", "commissioner", "council",
    "sheriff", "clerk", "treasurer", "attorney", "assessor", "office", "map",
    "listings", "constables", "peace", "government", "member", "members",
    "more", "information", "operating", "facilities", "commissioners", "court",
}


def clean_person_name(value):
    name = official_name(value)
    parts = name.split()
    while parts and re.fullmatch(r"[A-Z]{1,3}", parts[0]):
        parts = parts[1:]
    while parts and parts[0].lower().strip(".,") in ROLE_WORDS:
        parts = parts[1:]
    if any(part.lower().strip(".,") in ROLE_WORDS for part in parts):
        kept = []
        for part in reversed(parts):
            if part.lower().strip(".,") in ROLE_WORDS:
                break
            kept.append(part)
        parts = list(reversed(kept))
    return " ".join(parts).strip(" ,")


def usable_name(name):
    if not name or "@" in name or re.search(r"\d{3}", name) or len(name.split()) < 2 or len(name.split()) > 5:
        return False
    blocked = (
        "office", "contact", "quick links", "helpful links", "site links", "duties",
        "loading", "directory", "administrative", "bonding", "budget", "contracting",
        "elections", "fiscal", "judicial", "personnel", "public health", "public works",
        "regulatory", "welcome", "about mayor", "follow mayor", "city council",
        "estray", "listings", "constable", "facilities", "information",
    )
    lowered = name.lower()
    if any(token in lowered for token in blocked):
        return False
    return not any(part.lower().strip(".,") in ROLE_WORDS for part in name.split())


def first_person_heading(html, tags=("h3", "h2")):
    html = strip_comments(html)
    for tag in tags:
        for raw in re.findall(rf"<{tag}\b[^>]*>([\s\S]*?)</{tag}>", re.sub(r"<!--[\s\S]*?-->", " ", str(html or "")), re.I):
            name = official_name(raw)
            if usable_name(name):
                return name
    return ""
