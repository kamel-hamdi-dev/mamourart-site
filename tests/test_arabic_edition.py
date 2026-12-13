import re
import xml.etree.ElementTree as ET
from urllib.parse import urljoin, urlsplit

import pytest

from scripts.ovh_deploy_plan import build_plan
from tests.checks import ROOT, parse_page, read_text, site_file
from tests.test_3d_studio import StudioTags
from tests.test_service_worker import precache_entries


ORIGIN = "https://mamourart.com/"
LANGUAGES = ("fr", "en", "ar")
EQUIVALENTS = [
    ("index.html", "en.html", "ar.html"),
    ("software-studio.html", "software-studio-en.html", "software-studio-ar.html"),
    ("3d-studio.html", "3d-studio-en.html", "3d-studio-ar.html"),
    ("cinematic-studio.html", "cinematic-studio-en.html", "cinematic-studio-ar.html"),
    ("cinematic-portfolio.html", "cinematic-portfolio-en.html", "cinematic-portfolio-ar.html"),
    ("projets.html", "projects.html", "projects-ar.html"),
    ("innovation.html", "innovation-en.html", "innovation-ar.html"),
    ("a-propos.html", "about.html", "about-ar.html"),
    ("contact.html", "contact-en.html", "contact-ar.html"),
    ("ai-agent-orchestrator.html", "ai-agent-orchestrator-en.html", "ai-agent-orchestrator-ar.html"),
    *[
        (f"{name}.html?lang=fr", f"{name}.html?lang=en", f"{name}-ar.html")
        for name in ("gps-ai-demo", "fret-alerts-demo", "legal")
    ],
]
NS = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9", "h": "http://www.w3.org/1999/xhtml"}


@pytest.mark.parametrize("routes", EQUIVALENTS, ids=[routes[2] for routes in EQUIVALENTS])
def test_equivalent_selectors_and_search_metadata(routes):
    expected = {lang: urljoin(ORIGIN, route) for lang, route in zip(LANGUAGES, routes)}
    alternates = {**expected, "x-default": expected["fr"]}
    sitemap = ET.fromstring(read_text("sitemap.xml"))
    sitemap_links = {
        entry.findtext("s:loc", namespaces=NS): {
            link.get("hreflang"): link.get("href") for link in entry.findall("h:link", NS)
        }
        for entry in sitemap.findall("s:url", NS)
    }

    for lang, route in zip(LANGUAGES, routes):
        parsed = urlsplit(route)
        html = read_text(parsed.path)
        tags = StudioTags(html)
        links = tags.for_tag("link")
        assert {link["hreflang"]: link["href"] for link in links if link.get("rel") == "alternate"} == alternates
        assert sitemap_links[expected[lang]] == alternates
        canonical, = [link for link in links if link.get("rel") == "canonical"]
        if parsed.query:
            assert "data-mam-variant-canonical" in canonical
            assert canonical["href"] == expected["fr"]
        else:
            assert canonical["href"] == expected[lang]
        page = parse_page(html)
        switches = {
            anchor["hreflang"]: urljoin(ORIGIN, anchor["href"].split("#")[0])
            for anchor in page.anchors if "hreflang" in anchor
        }
        assert switches == expected

    arabic = StudioTags(read_text(routes[2]))
    root, = arabic.for_tag("html")
    assert (root.get("lang"), root.get("dir")) == ("ar", "rtl")
    assert re.search(r"[\u0600-\u06ff]", page.title)
    assert re.search(r"[\u0600-\u06ff]", page.meta_content["description"])
    assert any(link.get("href", "").lstrip("/") == "mamourart-ar.css" for link in arabic.for_tag("link"))


@pytest.mark.parametrize("route", [routes[2] for routes in EQUIVALENTS] + ["portal-ar.html"])
def test_arabic_local_links_and_anchors(route):
    page = parse_page(read_text(route))
    for anchor in page.anchors:
        target = urlsplit(anchor["href"])
        if target.scheme or target.netloc:
            continue
        destination = site_file(target.path or route)
        assert destination.is_file(), (route, anchor["href"])
        if target.fragment and destination.suffix == ".html":
            assert target.fragment in parse_page(destination.read_text(encoding="utf-8")).ids


def test_arabic_assets_are_deployable_and_available_offline():
    pages = {routes[2] for routes in EQUIVALENTS} | {"portal-ar.html"}
    offline = pages | {"fonts/noto-sans-arabic.woff2", "mamourart-ar.css"}
    deployable = offline | {"fonts/noto-sans-arabic-OFL.txt"}
    assert deployable <= {row["file"] for row in build_plan(ROOT)}
    assert {"/" + name for name in offline} <= set(precache_entries())
    alias = parse_page(read_text("portal-ar.html"))
    assert any(meta.get("content") == "0;url=cinematic-portfolio-ar.html#living-water-e3" for meta in alias.metas)
    assert "من البرمجيات إلى المادة، ومن المادة إلى الصورة" in read_text("ar.html")
