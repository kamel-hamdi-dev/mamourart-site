import json

from tests.checks import parse_page, png_size, read_text, site_file

DISPLAY_MODES = {"standalone", "fullscreen", "minimal-ui", "browser"}


def manifest() -> dict:
    return json.loads(read_text("manifest.json"))


def test_manifest_is_json_with_required_fields():
    data = manifest()
    for field in ("name", "short_name", "description", "start_url", "scope", "display", "icons"):
        assert data.get(field), field
    assert data["name"] == "Mamourart"
    assert data["short_name"] == "Mamourart"
    assert data["id"] == "/"
    assert data["start_url"] == "/"
    assert data["scope"] == "/"
    assert data["display"] in DISPLAY_MODES
    assert data["display"] == "standalone"


def test_manifest_colors_match_the_page_theme():
    data = manifest()
    theme = parse_page(read_text("index.html")).meta_content["theme-color"]
    assert data["theme_color"].lower() == theme.lower()
    assert data["background_color"].lower() == theme.lower()
    assert theme.startswith("#") and len(theme) == 7


def test_manifest_icons_match_png_files():
    icons = manifest()["icons"]
    assert len(icons) >= 2
    sizes_by_purpose = {}
    for icon in icons:
        src = icon["src"]
        assert src.startswith("/") and not src.startswith("//"), src
        path = site_file(src)
        assert path.is_file(), src
        width, height = png_size(path)
        assert icon["sizes"] == f"{width}x{height}", src
        assert icon["type"] == "image/png", src
        for purpose in icon.get("purpose", "any").split():
            sizes_by_purpose.setdefault(purpose, set()).add((width, height))

    required_sizes = {(192, 192), (512, 512)}
    assert required_sizes <= sizes_by_purpose.get("any", set())
    if "maskable" in sizes_by_purpose:
        assert required_sizes <= sizes_by_purpose["maskable"]
