"""Local integration checks for the two Studio 3D entry points."""

import base64
import json
from html import unescape
from html.parser import HTMLParser
import re
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET

import pytest

from tests.checks import parse_page, png_size, read_text, site_file


PAGES = {"fr": "3d-studio.html", "en": "3d-studio-en.html"}
HOMES = {"fr": "index.html", "en": "en.html"}
SOFTWARE = {"fr": "software-studio.html", "en": "software-studio-en.html"}
ORIGIN = "https://mamourart.com/"
ICONS = "3d-studio-icons.svg"
PROCESS = "sapphire-process.svg"
SCULPTURE = "sapphire-liquid-glass-portrait.webp"
SCULPTURE_FALLBACK = "sapphire-liquid-glass-portrait.png"
FILM = "sapphire-liquid-glass-film.mp4"
SVG_ART = {ICONS, PROCESS}
STAGES = ("imagination", "design", "modeling", "development", "validation", "prototyping", "manufacturing")
STAGE_TITLES = {
    "fr": ("Imagination", "Conception", "Modélisation", "Développement", "Validation", "Prototypage", "Fabrication"),
    "en": ("Imagination", "Design", "Modeling", "Development", "Validation", "Prototyping", "Manufacturing"),
}
PUBLIC = set(PAGES.values()) | SVG_ART | {
    "3d-studio.css", "3d-studio.js", SCULPTURE, SCULPTURE_FALLBACK, FILM, "mamourart-logo-180.png",
}
SVG_NS = "http://www.w3.org/2000/svg"
SITEMAP_NS = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9", "xhtml": "http://www.w3.org/1999/xhtml"}


class StudioTags(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.tags = []
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))

    def for_tag(self, name):
        return [attrs for tag, attrs in self.tags if tag == name]


@pytest.mark.parametrize("language", PAGES)
def test_studio_routes_and_home_entry_points(language):
    filename = PAGES[language]
    other_language = "en" if language == "fr" else "fr"
    home_name = HOMES[language]
    software_name = SOFTWARE[language]
    html = read_text(filename)
    page = parse_page(html)
    assert page.language == language
    assert page.title.strip() and page.meta_content["description"].strip()
    assert len(page.ids) == len(set(page.ids))
    assert {"top", "studio", "disciplines", "process", "lab", "philosophy", "project"} <= set(page.ids)
    tags = StudioTags(html)
    assert len(tags.for_tag("h1")) == 1
    heading = re.search(r"<h1\b[^>]*>(.*?)</h1>", html, re.S)
    assert heading is not None
    assert "MAMOURART" in unescape(re.sub(r"<[^>]*>", "", heading.group(1)))

    hrefs = {attrs["href"] for attrs in page.anchors}
    assert {PAGES[other_language], home_name, software_name, software_name + "#projects",
            software_name + "#about", software_name + "#contact"} <= hrefs
    assert [attrs["href"] for attrs in page.anchors if "button-return" in attrs.get("class", "").split()] == [home_name]
    for href in hrefs:
        url = urlsplit(href)
        assert not url.scheme and not url.netloc, href
        assert not url.query or (url.path == "legal.html" and url.query == f"lang={language}"), href
        if url.path:
            assert site_file(url.path).is_file(), href
        linked_ids = parse_page(read_text(url.path)).ids if url.path else page.ids
        if url.fragment:
            assert url.fragment in linked_ids, href

    for entry_point in (home_name, software_name):
        assert filename in {attrs["href"] for attrs in parse_page(read_text(entry_point)).anchors}


@pytest.mark.parametrize("language", PAGES)
def test_studio_metadata_and_sitemap_agree(language):
    filename = PAGES[language]
    tags = StudioTags(read_text(filename))
    links = tags.for_tag("link")
    expected_alternates = {lang: ORIGIN + page for lang, page in PAGES.items()}
    expected_alternates["x-default"] = ORIGIN + PAGES["fr"]
    assert [link["href"] for link in links if link.get("rel") == "canonical"] == [ORIGIN + filename]
    assert [link["href"] for link in links if link.get("itemprop") == "url"] == [ORIGIN + filename]
    assert all(not {"rel", "itemprop"} <= link.keys() for link in links)
    assert {link["hreflang"]: link["href"] for link in links if link.get("rel") == "alternate"} == expected_alternates

    meta = tags.for_tag("meta")
    description = next(attrs["content"] for attrs in meta if attrs.get("name") == "description")
    assert [attrs["content"] for attrs in meta if attrs.get("itemprop") == "description"] == [description]
    assert all(not {"name", "itemprop"} <= attrs.keys() for attrs in meta)
    metadata = {attrs["property"]: attrs["content"] for attrs in meta if "property" in attrs}
    assert metadata["og:url"] == ORIGIN + filename
    assert metadata["og:title"].strip() and metadata["og:description"].strip()
    assert metadata["og:image"] == ORIGIN + "sapphire-liquid-glass.webp"
    assert metadata["og:image:alt"].strip()
    sitemap = ET.fromstring(read_text("sitemap.xml"))
    entries = [item for item in sitemap.findall("sm:url", SITEMAP_NS)
               if item.findtext("sm:loc", namespaces=SITEMAP_NS) == ORIGIN + filename]
    assert len(entries) == 1
    assert {item.get("hreflang"): item.get("href") for item in entries[0].findall("xhtml:link", SITEMAP_NS)} == expected_alternates


@pytest.mark.parametrize("language", PAGES)
def test_studio_loads_only_local_art_and_code(language):
    tags = StudioTags(read_text(PAGES[language]))
    assert all(not tags.for_tag(tag) for tag in ("form", "iframe", "audio", "object", "embed"))
    assert tags.for_tag("video") == [{
        "muted": None, "loop": None, "playsinline": None,
        "preload": "none", "data-src": FILM, "aria-hidden": "true",
    }]
    assert all(not key.startswith("on") for _, attrs in tags.tags for key in attrs)
    assert len(tags.for_tag("picture")) == 2
    assert {attrs["srcset"] for attrs in tags.for_tag("source") if attrs["type"] == "image/webp"} == {
        SCULPTURE, "mamourart-logo-180.webp",
    }
    images = tags.for_tag("img")
    assert all("alt" in attrs and "srcset" not in attrs for attrs in images)
    sources = [attrs["src"] for attrs in images]
    expected_art = {f"{PROCESS}#view-stage-{stage}" for stage in STAGES} | {SCULPTURE_FALLBACK, "mamourart-logo-180.png"}
    assert set(sources) == expected_art
    assert sources.count(f"{PROCESS}#view-stage-development") == 2
    sculpture = next(attrs for attrs in images if attrs["src"] == SCULPTURE_FALLBACK)
    assert "data-sculpture" in sculpture
    assert sculpture["alt"].strip() and sculpture["fetchpriority"] == "high"
    assert int(sculpture["width"]) > 0 and int(sculpture["height"]) > 0
    assets = {attrs["src"] for attrs in tags.for_tag("script") if "src" in attrs}
    assert assets == {"3d-studio.js", "mamourart-liquid.js", "mamourart-nav.js"}
    assert all("src" in attrs or attrs.get("type") == "application/ld+json" for attrs in tags.for_tag("script"))
    assert {attrs["href"] for attrs in tags.for_tag("link") if attrs.get("rel") == "stylesheet"} == {
        "3d-studio.css", "mamourart-liquid.css", "mamourart-nav.css",
    }
    used = []
    for symbol in tags.for_tag("use"):
        url = urlsplit(symbol["href"])
        assert not url.scheme and not url.netloc and not url.query and url.path == ICONS
        used.append(url.fragment)
    assert len(used) == len(set(used)) == 13
    sprite = ET.fromstring(read_text(ICONS))
    symbols = {symbol.get("id") for symbol in sprite.iter(f"{{{SVG_NS}}}symbol")}
    assert set(used) <= symbols


@pytest.mark.parametrize("language", PAGES)
def test_process_links_each_illustration_to_the_localized_step(language):
    html = read_text(PAGES[language])
    process = re.search(r'<ol\b[^>]*\bclass="process-steps"[^>]*>(.*?)</ol>', html, re.S)
    assert process is not None, language
    items = re.findall(r'<li\b[^>]*>(.*?)</li>', process.group(1), re.S)
    assert len(items) == len(STAGES) == len(STAGE_TITLES[language])
    for item, stage, title in zip(items, STAGES, STAGE_TITLES[language]):
        tags = StudioTags(item)
        images = tags.for_tag("img")
        expected = {
            "src": f"{PROCESS}#view-stage-{stage}", "width": "160", "height": "148",
            "alt": "", "loading": "lazy", "decoding": "async",
        }
        assert len(images) == 1 and expected.items() <= images[0].items(), stage
        assert len(tags.for_tag("h3")) == 1
        heading = re.search(r"<h3\b[^>]*>([^<]+)</h3>", item)
        assert heading is not None and unescape(heading.group(1)).strip() == title


def test_process_views_frame_the_seven_sapphire_studies():
    sprite = ET.fromstring(read_text(PROCESS))
    views = {view.get("id"): view.get("viewBox") for view in sprite.findall(f"{{{SVG_NS}}}view")}
    panels = {panel.get("id"): panel for panel in sprite.findall(f"{{{SVG_NS}}}g")}
    assert set(views) == {f"view-stage-{stage}" for stage in STAGES}
    assert set(panels) == {f"stage-{stage}" for stage in STAGES}
    for index, stage in enumerate(STAGES):
        panel = panels[f"stage-{stage}"]
        assert views[f"view-stage-{stage}"] == f"{index * 160} 0 160 148"
        assert panel.get("transform") == f"translate({index * 160} 0)"
        assert len(panel) > 0
        raster = panel.find(f"{{{SVG_NS}}}image")
        assert (raster is not None) == (stage in {"prototyping", "manufacturing"})


def test_public_inventory_and_svg_references():
    deployed = json.loads(read_text("deploy-manifest.json"))["files"]
    assert PUBLIC <= set(deployed)
    assert all(deployed.count(name) == 1 and site_file(name).is_file() for name in PUBLIC)
    sculpture = site_file(SCULPTURE).read_bytes()
    assert sculpture[:4] == b"RIFF" and sculpture[8:12] == b"WEBP"
    width, height = png_size(site_file(SCULPTURE_FALLBACK))
    assert width * 5 == height * 4
    assert site_file(SCULPTURE_FALLBACK).read_bytes()[25] == 6  # RGBA PNG
    for filename in SVG_ART:
        source = read_text(filename)
        svg = ET.fromstring(source)
        assert svg.tag == f"{{{SVG_NS}}}svg"
        assert not re.search(r"<!doctype|<!entity", source, re.I)
        ids = [node.get("id") for node in svg.iter() if node.get("id")]
        assert len(ids) == len(set(ids))
        for node in svg.iter():
            assert node.tag.split("}")[-1] not in {"script", "foreignObject", "a"}
            for name, value in node.attrib.items():
                assert not name.split("}")[-1].startswith("on"), (filename, name)
                if name.split("}")[-1] == "href":
                    if filename == PROCESS and node.tag == f"{{{SVG_NS}}}image":
                        return_type, encoded = value.split(",", 1)
                        assert return_type == "data:image/webp;base64"
                        data = base64.b64decode(encoded, validate=True)
                        assert data[:4] == b"RIFF" and data[8:12] == b"WEBP"
                    else:
                        assert value.startswith("#") and value[1:] in ids, (filename, value)
                for target in re.findall(r"url\(\s*['\"]?([^)'\"\s]+)", value):
                    assert target.startswith("#") and target[1:] in ids, (filename, target)
