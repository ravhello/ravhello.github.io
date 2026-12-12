"""Verify required replays and their referenced local static assets."""

from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

from replay_cases import CASES


ROOT = Path(__file__).resolve().parents[1] / "docs"
LAB = ROOT / "technical-replays"


class Resources(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []
        self.attrs = set()
        self.cards = []

    def handle_starttag(self, tag, attrs):
        self.attrs.update(key for key, _value in attrs)
        if tag in {"link", "img", "script", "source", "video"}:
            self.urls.extend(value for key, value in attrs if key in {"href", "src", "poster"} and value)
        values = dict(attrs)
        if tag == "a" and "project-card" in (values.get("class") or "").split():
            self.cards.append(values.get("href"))


def local_asset(page, url):
    parsed = urlsplit(url)
    if parsed.scheme or parsed.netloc or not parsed.path:
        return None
    path = unquote(parsed.path)
    return ROOT / path.lstrip("/") if path.startswith("/") else page.parent / path


def check():
    home = Resources()
    home.feed((ROOT / "index.html").read_text(encoding="utf-8"))
    assert len(home.cards) == len(set(home.cards)), "Duplicate project card"
    manifest = json.loads((LAB / "snapshot.json").read_text(encoding="utf-8"))
    assert manifest["cases"] == list(CASES)
    for slug, case in CASES.items():
        route = case.get("route", "/technical-replays/" + slug + "/")
        page = ROOT / route.strip("/") / "index.html"
        assert route in home.cards, ("Missing project on the home grid", route)
        parser = Resources()
        parser.feed(page.read_text(encoding="utf-8"))
        assert {*case["roots"], "data-inspector", "data-live-state"} <= parser.attrs, slug
        assert "https://insightfully.it/en/projects/#" + case["anchor"] in page.read_text(encoding="utf-8")
        for asset in parser.urls:
            path = local_asset(page, asset)
            assert path is None or path.is_file(), (slug, asset)
    for sheet in LAB.rglob("*.css"):
        for asset in re.findall(r"url\(\s*['\"]?([^'\")\s]+)", sheet.read_text(encoding="utf-8")):
            path = local_asset(sheet, asset)
            assert path is None or path.is_file(), (sheet, asset)
    assert 'data-destination="/#projects"' in (LAB / "index.html").read_text(encoding="utf-8")
    assert 'data-destination="/sports-arbitrage/"' in (LAB / "quote-matching/index.html").read_text(encoding="utf-8")
    print(f"{len(CASES)} replay pages and referenced local assets verified")


if __name__ == "__main__":
    check()
