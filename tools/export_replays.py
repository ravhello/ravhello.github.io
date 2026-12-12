"""Export the public English Insightfully replays and their scoped assets to Pages."""

import argparse
from hashlib import sha256
from html import escape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import shutil

from replay_cases import CASES


PORTFOLIO = Path(__file__).resolve().parents[1]
DESTINATION = PORTFOLIO / "docs" / "technical-replays"
PAGES_PATH = "/technical-replays/"
VOID = set("area base br col embed hr img input link meta param source track wbr".split())
ASSET = re.compile(r"/assets/([a-zA-Z0-9._/-]+)")
MIME_EXTENSIONS = {".webp", ".png", ".jpg", ".jpeg", ".svg", ".avif", ".woff2"}


class ExtractReplays(HTMLParser):
    """Keep the original markup, including nested SVGs, templates and JSON."""

    def __init__(self, source, roots):
        super().__init__(convert_charrefs=False)
        self.source = source
        self.roots = roots
        self.offsets = [0, *(match.end() for match in re.finditer(r"\n", source))]
        self.result = {root: [] for root in roots}
        self.active = None
        self.depth = 0
        self.feed(source)
        self.close()
        if self.active:
            raise ValueError(f"Unclosed replay: {self.active}")

    def absolute_position(self):
        line, column = self.getpos()
        return self.offsets[line - 1] + column

    def handle_starttag(self, tag, attrs):
        if tag in VOID:
            return
        if self.active:
            self.depth += 1
            return
        for key, _value in attrs:
            if key in self.roots:
                self.active, self.depth, self.start = key, 1, self.absolute_position()
                break

    def handle_endtag(self, tag):
        if not self.active or tag in VOID:
            return
        self.depth -= 1
        if not self.depth:
            end = self.source.index(">", self.absolute_position()) + 1
            self.result[self.active].append(self.source[self.start:end])
            self.active = None


def references(text, source, static, *, stylesheet=False):
    """Mirror only the static media a replay uses, leaving its outbound links intact."""
    def copy(match):
        name = match[1]
        original = (source / "assets" / name).resolve()
        asset_root = (source / "assets").resolve()
        if not original.is_relative_to(asset_root) or original.suffix.lower() not in MIME_EXTENSIONS:
            return "https://insightfully.it" + match[0]
        if not original.is_file():
            raise FileNotFoundError(original)
        # Spotlight uses licensed third-party reference photos from the public demo.
        if name.startswith("spotlight-"):
            return "https://insightfully.it" + match[0]
        destination = static / "assets" / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(original, destination)
        prefix = "assets/" if stylesheet else PAGES_PATH + "static/assets/"
        return prefix + name

    # Absolute public URLs may be references to source material rather than local media.
    return re.sub(r"(?<![a-zA-Z0-9:/.])" + ASSET.pattern, copy, text)


def redirect_page(target, label):
    link = escape(target)
    title = escape(label)
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} · Riccardo Ravello</title>
  <link rel="canonical" href="https://ravhello.github.io{link}">
  <meta name="robots" content="noindex">
  <meta http-equiv="refresh" content="3;url={link}">
</head>
<body>
  <p>Continue to <a href="{link}">{title}</a>.</p>
  <script src="/assets/portfolio/project-redirect.js" data-destination="{link}"></script>
</body>
</html>
"""


def render_page(slug, case, replay):
    static = PAGES_PATH + "static/"
    route = case.get("route", PAGES_PATH + slug + "/")
    css = "".join(f'\n  <link rel="stylesheet" href="{static}{name}.css">' for name in case["styles"])
    js = "".join(f'\n  <script defer src="{static}{name}.js"></script>' for name in case["scripts"])
    source = case.get("source")
    resources = f'<a href="{escape(source[1])}">{escape(source[0])} ↗</a>' if source else ""
    original = "https://insightfully.it/en/projects/#" + case["anchor"]
    title = escape(case["title"])
    summary = escape(case["summary"])
    notes = ""
    cover = ""
    if slug == "quote-matching":
        notes = (PORTFOLIO / "tools" / "quote-matching-notes.html").read_text(encoding="utf-8")
        cover = '\n  <meta property="og:image" content="https://ravhello.github.io/sports-arbitrage/media/cover.png">'
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} · Riccardo Ravello</title>
  <meta name="description" content="{summary}">
  <link rel="canonical" href="https://ravhello.github.io{route}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="{title} · Technical replay">
  <meta property="og:description" content="{summary}">{cover}
  <link rel="stylesheet" href="{PAGES_PATH}replays.css">
  <link rel="stylesheet" href="{static}project-timeline.css">{css}
  <script defer src="{PAGES_PATH}{slug}/strings.js"></script>
  <script defer src="{static}project-viewport.js"></script>{js}
  <script defer src="{PAGES_PATH}live-state.js"></script>
  <script defer src="{PAGES_PATH}inspector.js"></script>
</head>
<body class="technical-page" data-case="{slug}">
  <a class="skip" href="#main">Skip to content</a>
  <header class="lab-nav">
    <a class="lab-brand" href="/">Riccardo Ravello</a>
    <nav aria-label="Portfolio"><a href="/#projects">Projects</a><a href="{original}">Insightfully ↗</a></nav>
  </header>
  <main class="lab-frame" id="main">
    <header class="lab-intro">
      <p class="lab-field">{escape(case["field"])}</p>
      <h1>{title}</h1>
      <p>{summary}</p>
      <div class="lab-links"><a href="#inspector">Inspect the fixture ↓</a>{resources}</div>
    </header>
    <section class="lab-replays" id="demo" aria-label="Interactive replay">
      <div class="lab-live" data-live-state hidden></div>
{replay}
    </section>
    <section class="lab-inspector" id="inspector" aria-labelledby="inspector-title">
      <div class="lab-inspector-head">
        <h2 id="inspector-title">{escape(case["inspect"])}</h2>
        <p>{escape(case["method"])}</p>
      </div>
      <div data-inspector></div>
      <noscript><p>Enable JavaScript to run the replay and the inspector.</p></noscript>
      <p class="lab-boundary">{escape(case["boundary"])}</p>
    </section>
{notes}
  </main>
  <footer class="lab-footer"><a href="/#projects">All projects</a><a href="{original}">Insightfully ↗</a></footer>
</body>
</html>
"""


def stylesheet_text(dist, name):
    if name != "archive-shell":
        return (dist / (name + ".css")).read_text(encoding="utf-8")
    source = (dist / "projects-studio.css").read_text(encoding="utf-8")
    start = source.index(".archive-lab {")
    end = source.index("}", source.index(".archive-error-meter::-moz-meter-bar", start)) + 1
    return source[start:end] + "\n"


def export(edition, release):
    dist = edition / "dist"
    original = dist / "en/projects/index.html"
    source = original.read_text(encoding="utf-8")
    fragments = ExtractReplays(source, {root for case in CASES.values() for root in case["roots"]}).result
    static = DESTINATION / "static"
    static.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(dist / "project-viewport.js", static / "project-viewport.js")
    shutil.copyfile(dist / "project-timeline.css", static / "project-timeline.css")
    for slug, case in CASES.items():
        case_dir = DESTINATION / slug
        case_dir.mkdir(parents=True, exist_ok=True)
        replay = []
        for target in case["roots"]:
            expected = 2 if target == "data-ops-demo" else 1
            if len(fragments[target]) != expected:
                raise ValueError(f"{target}: {len(fragments[target])} fragments, expected {expected}")
            replay.extend(references(fragment, dist, static) for fragment in fragments[target])
        messages = {}
        for name in case["locale"]:
            entries = json.loads((edition / "locales" / f"{name}-en.json").read_text(encoding="utf-8"))
            messages.update(entries)
        for name in case["styles"]:
            filename = name + ".css"
            body = stylesheet_text(dist, name)
            (static / filename).write_text(references(body, dist, static, stylesheet=True), encoding="utf-8")
        for name in case["scripts"]:
            filename = name + ".js"
            body = (dist / filename).read_text(encoding="utf-8")
            body = references(body, dist, static)
            (static / filename).write_text(body.rstrip() + "\n", encoding="utf-8")
        strings = json.dumps(messages, ensure_ascii=False, separators=(",", ":"))
        shim = (
            f"const messages = {strings};\n"
            'window.InsightfullyI18n = Object.freeze({locale: "en-GB",\n'
            "  text(key, parameters = {}) {\n"
            '    return (messages[key] || key).replace(/\\{(\\w+)\\}/g, '
            ' (token, name) => Object.hasOwn(parameters, name) ? String(parameters[name]) : token);\n'
            "  }\n});\n"
        )
        (case_dir / "strings.js").write_text(shim, encoding="utf-8")
        rendered = re.sub(r"(?m)[ \t]+$", "", render_page(slug, case, "\n".join(replay)))
        if route := case.get("route"):
            (PORTFOLIO / "docs" / route.strip("/") / "index.html").write_text(rendered, encoding="utf-8")
            (case_dir / "index.html").write_text(redirect_page(route, case["title"]), encoding="utf-8")
        else:
            (case_dir / "index.html").write_text(rendered, encoding="utf-8")
    (DESTINATION / "index.html").write_text(redirect_page("/#projects", "All projects"), encoding="utf-8")
    manifest = {"release": release, "source": "https://insightfully.it/en/projects/",
                "sourceSha256": sha256(original.read_bytes()).hexdigest(), "cases": list(CASES)}
    (DESTINATION / "snapshot.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("edition", type=Path, help="Local Insightfully edition with built dist/ and locales/")
    parser.add_argument("--release", required=True, help="Public release identifier")
    arguments = parser.parse_args()
    export(arguments.edition.resolve(), arguments.release)
