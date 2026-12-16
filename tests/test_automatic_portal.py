"""Verify direct home entry and the bilingual Living Water compatibility URLs."""

import re
from urllib.parse import urlsplit

import pytest

from tests.checks import parse_page, read_text, site_file
from tests.test_3d_studio import StudioTags


PAGES = {
    "fr": ("index.html", ""),
    "en": ("en.html", "-en"),
}
LEGACY_PORTALS = {"portal.html", "portal-en.html"}


def refresh_values(page):
    return [meta.get("content", "") for meta in page.metas
            if meta.get("http-equiv", "").lower() == "refresh"]


@pytest.mark.parametrize("language", PAGES)
def test_home_opens_directly_and_links_to_all_four_studios(language):
    home, suffix = PAGES[language]
    html = read_text(home)
    page = parse_page(html)
    tags = StudioTags(html)
    assert page.language == language
    assert not refresh_values(page)
    assert all("src" in script for script in tags.for_tag("script"))
    assert "data-broadcast-arrival" not in html
    assert "v07-water" not in html and "v07-passage" not in html
    csp = next(meta["content"] for meta in page.metas if "data-v06-csp" in meta)
    script_policy = next(part.strip() for part in csp.split(";") if part.strip().startswith("script-src "))
    assert script_policy == "script-src 'self'"
    assert f'rel="canonical" href="https://mamourart.com/{home}"' in html
    assert not any(urlsplit(anchor["href"]).path.lstrip("/") in LEGACY_PORTALS for anchor in page.anchors)
    assert [anchor["href"] for anchor in page.anchors if "v05-studio-panel" in anchor.get("class", "").split()] == [
        f"software-studio{suffix}.html", f"3d-studio{suffix}.html", f"cinematic-studio{suffix}.html", f"ai-rd-lab{suffix}.html",
    ]


@pytest.mark.parametrize("language", PAGES)
def test_legacy_portal_immediately_opens_the_cinematic_project(language):
    _, suffix = PAGES[language]
    portal = read_text(f"portal{suffix}.html")
    page = parse_page(portal)
    portfolio = f"cinematic-portfolio{suffix}.html"
    destination = f"{portfolio}#living-water-e3"
    assert page.language == language
    assert not StudioTags(portal).for_tag("script")
    refresh = refresh_values(page)
    assert len(refresh) == 1
    assert re.fullmatch(rf"0\s*;\s*(?i:url)\s*=\s*/?{re.escape(destination)}", refresh[0])
    assert f'rel="canonical" href="https://mamourart.com/{portfolio}"' in portal
    assert {anchor["href"].removeprefix("/") for anchor in page.anchors} == {destination}

    project_html = read_text(portfolio)
    project_page = parse_page(project_html)
    assert project_page.language == language
    assert not refresh_values(project_page)
    assert project_page.ids.count("living-water-e3") == 1
    project = re.search(r'<article\b[^>]*\bid="living-water-e3"[^>]*>(.*?)</article>', project_html, re.S)
    assert project is not None
    tags = StudioTags(project[1])
    video, = tags.for_tag("video")
    assert video.get("preload") == "none"
    assert {"controls", "loop"} <= video.keys()
    assert "autoplay" not in video
    source, = tags.for_tag("source")
    assert source == {"src": "v05-media/v07-water-ultra.mp4", "type": "video/mp4"}
    assert site_file(source["src"]).is_file()
    assert "v05-media/v07-passage.mp4" in {anchor["href"] for anchor in parse_page(project[1]).anchors}
