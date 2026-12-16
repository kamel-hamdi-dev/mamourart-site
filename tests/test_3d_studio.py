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
PROJECTS = {"fr": "projets.html", "en": "projects.html"}
ABOUT = {"fr": "a-propos.html", "en": "about.html"}
CONTACT = {"fr": "contact.html", "en": "contact-en.html"}
LAB = {"fr": "ai-rd-lab.html", "en": "ai-rd-lab-en.html"}
HEADINGS = {"fr": "Donner forme à la matière.", "en": "Giving shape to materials."}
ORIGIN = "https://mamourart.com/"
SHOP = "https://shop.mamourart.com"
ICONS = "3d-studio-icons.svg"
PROCESS = "sapphire-process.svg"
STUDY = "sapphire-etude.svg"
SCULPTURE = "v05-media/sapphire-full.webp"
SCULPTURE_FALLBACK = "sapphire-liquid-glass-portrait.png"
FILM = "sapphire-liquid-glass-film.mp4"
MOTION = "v05-media/sapphire-motion.mp4"
CHROME = "v05-media/chrome-3d.webp"
OFFICIAL_3D = "v05-media/3d-studio-officiel.webp"
CHROME_MOBILE = "v05-media/chrome-3d-mobile.webp"
LOGO = "mamourart-logo-180.webp"
SVG_ART = {ICONS, PROCESS, STUDY}
STYLES = {"v05.css", "v05-studios.css", "v06-broadcast.css", "v062-chrome.css", "v08-studios.css"}
SCRIPTS = {"v05-showroom.js", "v05-liquid.js", "v06-broadcast.js", "v05.js", "v062-chrome.js", "mamourart-nav.js"}
STAGES = ("imagination", "design", "modeling", "development", "validation", "prototyping", "manufacturing")
STAGE_TITLES = {
    "fr": ("Concevoir", "Modéliser", "Vérifier le procédé"),
    "en": ("Design", "Model", "Test the process"),
}
PUBLIC = set(PAGES.values()) | SVG_ART | STYLES | SCRIPTS | {
    SCULPTURE, SCULPTURE_FALLBACK, FILM, MOTION, CHROME, CHROME_MOBILE, LOGO,
    "sapphire-liquid-glass.png",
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
    assert unescape(heading.group(1)).strip() == HEADINGS[language]

    hrefs = {attrs["href"] for attrs in page.anchors}
    assert {PAGES[other_language], home_name, software_name, PROJECTS[language],
            ABOUT[language], CONTACT[language], LAB[language], "#showroom", "#process", "#project"} <= hrefs
    assert [attrs["href"] for attrs in page.anchors if "v05-return" in attrs.get("class", "").split()] == [home_name]
    shop_links = [attrs for attrs in page.anchors if attrs["href"] == SHOP]
    assert len(shop_links) == 4
    assert all("mam-shop-link" in attrs.get("class", "").split() for attrs in shop_links)
    assert sum("v05-action" in attrs.get("class", "").split() for attrs in shop_links) == 1
    for href in hrefs - {SHOP}:
        url = urlsplit(href)
        assert not url.scheme and not url.netloc, href
        assert not url.query or (url.path == "legal.html" and url.query == f"lang={language}"), href
        if url.path:
            assert site_file(url.path).is_file(), href
        if url.fragment:
            linked_ids = parse_page(read_text(url.path)).ids if url.path else page.ids
            assert url.fragment in linked_ids, href

    for entry_point in (home_name, software_name):
        assert filename in {attrs["href"] for attrs in parse_page(read_text(entry_point)).anchors}


@pytest.mark.parametrize("language", PAGES)
def test_studio_metadata_and_sitemap_agree(language):
    filename = PAGES[language]
    tags = StudioTags(read_text(filename))
    links = tags.for_tag("link")
    expected_alternates = {lang: ORIGIN + page for lang, page in PAGES.items()}
    expected_alternates["ar"] = ORIGIN + "3d-studio-ar.html"
    expected_alternates["x-default"] = ORIGIN + PAGES["fr"]
    assert [link["href"] for link in links if link.get("rel") == "canonical"] == [ORIGIN + filename]
    assert all(not {"rel", "itemprop"} <= link.keys() for link in links)
    assert {link["hreflang"]: link["href"] for link in links if link.get("rel") == "alternate"} == expected_alternates

    meta = tags.for_tag("meta")
    description = next(attrs["content"] for attrs in meta if attrs.get("name") == "description")
    assert description.strip()
    assert all(not {"name", "itemprop"} <= attrs.keys() for attrs in meta)
    metadata = {attrs["property"]: attrs["content"] for attrs in meta if "property" in attrs}
    assert metadata["og:url"] == ORIGIN + filename
    assert metadata["og:title"] == parse_page(read_text(filename)).title.strip()
    assert metadata["og:description"] == description
    assert metadata["og:image"] == ORIGIN + OFFICIAL_3D
    assert site_file(urlsplit(metadata["og:image"]).path).is_file()
    sitemap = ET.fromstring(read_text("sitemap.xml"))
    entries = [item for item in sitemap.findall("sm:url", SITEMAP_NS)
               if item.findtext("sm:loc", namespaces=SITEMAP_NS) == ORIGIN + filename]
    assert len(entries) == 1
    assert {item.get("hreflang"): item.get("href") for item in entries[0].findall("xhtml:link", SITEMAP_NS)} == expected_alternates


@pytest.mark.parametrize("language", PAGES)
def test_studio_loads_only_local_art_and_code(language):
    tags = StudioTags(read_text(PAGES[language]))
    assert all(not tags.for_tag(tag) for tag in ("form", "iframe", "audio", "object", "embed"))
    video, = tags.for_tag("video")
    assert {"controls", "muted", "playsinline"} <= video.keys()
    assert "autoplay" not in video and "src" not in video
    assert video["preload"] == "none" and video["poster"] == SCULPTURE
    assert video["aria-label"].strip()
    assert int(video["width"]) > 0 and int(video["height"]) > 0
    assert {attrs["src"] for attrs in tags.for_tag("source") if attrs.get("type") == "video/mp4"} == {MOTION}
    assert {FILM, MOTION} <= {attrs["href"] for attrs in tags.for_tag("a")}
    assert all(not key.startswith("on") for _, attrs in tags.tags for key in attrs)
    assert len(tags.for_tag("picture")) == 3
    assert {attrs["srcset"] for attrs in tags.for_tag("source") if "srcset" in attrs} == {SCULPTURE, CHROME_MOBILE}
    images = tags.for_tag("img")
    assert all("alt" in attrs and "srcset" not in attrs for attrs in images)
    sources = [attrs["src"] for attrs in images]
    expected_art = {f"{PROCESS}#view-stage-manufacturing", f"{STUDY}#mesh", SCULPTURE_FALLBACK, LOGO, CHROME, OFFICIAL_3D}
    assert set(sources) == expected_art
    sculptures = [attrs for attrs in images if attrs["src"] == SCULPTURE_FALLBACK]
    assert len(sculptures) == 2
    sculpture, = [attrs for attrs in images if attrs["src"] == OFFICIAL_3D]
    assert sculpture["alt"].strip() and sculpture["fetchpriority"] == "high"
    assert int(sculpture["width"]) > 0 and int(sculpture["height"]) > 0
    scripts = tags.for_tag("script")
    assert {attrs["src"] for attrs in scripts} == SCRIPTS
    assert all("defer" in attrs for attrs in scripts)
    assert {attrs["href"] for attrs in tags.for_tag("link") if attrs.get("rel") == "stylesheet"} == STYLES
    for tag in ("img", "source", "video", "script"):
        for attrs in tags.for_tag(tag):
            for name in attrs.keys() & {"src", "srcset", "poster"}:
                url = urlsplit(attrs[name])
                assert not url.scheme and not url.netloc and not url.query, attrs[name]
                assert site_file(url.path).is_file(), attrs[name]
    used = []
    for symbol in tags.for_tag("use"):
        url = urlsplit(symbol["href"])
        assert not url.scheme and not url.netloc and not url.query and url.path == ICONS
        used.append(url.fragment)
    assert len(used) == len(set(used)) == 7
    sprite = ET.fromstring(read_text(ICONS))
    symbols = {symbol.get("id") for symbol in sprite.iter(f"{{{SVG_NS}}}symbol")}
    assert set(used) <= symbols


@pytest.mark.parametrize("language", PAGES)
def test_process_exposes_localized_steps_and_a_manufacturing_illustration(language):
    html = read_text(PAGES[language])
    process = re.search(r'<section\b[^>]*\bid="process"[^>]*>(.*?)</section>', html, re.S)
    assert process is not None, language
    steps = re.findall(r"<details\b[^>]*>\s*<summary>([^<]+)</summary>\s*<p>([^<]+)</p>\s*</details>",
                       process.group(1))
    assert tuple(unescape(title).strip() for title, _ in steps) == STAGE_TITLES[language]
    assert all(unescape(body).strip() for _, body in steps)
    showroom = re.search(r'<article\b[^>]*\bid="procedes"[^>]*>(.*?)</article>', html, re.S)
    assert showroom is not None, language
    card = StudioTags(showroom.group(1))
    image, = card.for_tag("img")
    assert image["src"] == f"{PROCESS}#view-stage-manufacturing" and image["alt"].strip()
    assert image["width"] == "160" and image["height"] == "148"
    assert any(attrs["href"] == "#process" for attrs in card.for_tag("a"))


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
