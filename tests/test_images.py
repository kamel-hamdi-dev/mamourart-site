from urllib.parse import urlparse

from PIL import Image

from tests.checks import ROOT, parse_page, png_size, read_text, site_file, style_urls


def image_size(path):
    if path.suffix.lower() == ".png":
        return png_size(path)

    if path.suffix.lower() == ".webp":
        with Image.open(path) as img:
            assert img.format == "WEBP", f"{path.name} is not a valid WebP"
            img.verify()

        with Image.open(path) as img:
            width, height = img.size
            assert width > 0 and height > 0
            img.load()
            return width, height

    raise AssertionError(f"Unsupported image format: {path.name}")


def test_html_images_exist_and_have_alt_text():
    images = parse_page(read_text("software-studio.html")).images
    assert images, "the page has no images"
    for image in images:
        src = image.get("src", "")
        alt = image.get("alt", "").strip()
        assert src, "image is missing a src"
        assert "alt" in image, f"{src} is missing alt text"
        if not alt:
            assert src in {
                "mamourart-logo-180.webp", "v05-media/chrome-studio.webp",
                "v05-media/broadcast-network.webp", "v05-media/broadcast-network-current.webp",
                "v05-media/software-landscape.webp",
            }, f"Informative image requires alternative text: {src}"
        assert not src.lower().startswith(("javascript:", "data:"))
        if src.startswith("https://"):
            assert urlparse(src).hostname
            continue
        path = site_file(urlparse(src).path)
        assert path.is_file(), src
        image_size(path)


def test_css_images_exist():
    liquid_css = read_text("mamourart-liquid.css")
    urls = set(style_urls(read_text("software-studio.html"))) | set(style_urls(f"<style>{liquid_css}</style>"))
    for extension in ("webp", "png"):
        assert f"mamourart-profil-logiciel.{extension}" in urls
    for url in urls:
        if url.startswith(("data:", "https:", "http:")):
            continue
        path = site_file(urlparse(url).path)
        assert path.is_file(), url
        image_size(path)


def test_icon_files_have_declared_pixel_sizes():
    assert png_size(ROOT / "icon-192.png") == (192, 192)
    assert png_size(ROOT / "icon-512.png") == (512, 512)


def test_every_png_in_the_site_root_is_readable():
    pngs = sorted(ROOT.glob("*.png"))
    assert {path.name for path in pngs} >= {
        "logo.png",
        "banner.png",
        "dashboard.png",
        "icon-192.png",
        "icon-512.png",
    }
    for path in pngs:
        width, height = png_size(path)
        assert width > 0 and height > 0
