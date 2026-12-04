"""Static software landscape contract for both language entry points."""
import re
from html.parser import HTMLParser

import pytest

from tests.checks import read_text


class Preloads(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.images = []
        self.feed(html)

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        if tag == 'link' and attributes.get('rel') == 'preload' and attributes.get('as') == 'image':
            self.images.append(attributes)


def compact(value):
    return re.sub(r'\s+', '', value)


@pytest.mark.parametrize('name', ['software-studio.html', 'software-studio-en.html'])
def test_software_hero_uses_the_shared_decorative_landscape(name):
    html = read_text(name)
    css = re.search(r'<style>(.*?)</style>', html, re.S).group(1)
    assert 'isolation:isolate' in compact(css)
    assert '<div class="liquid-scene" data-liquid-scene="software" aria-hidden="true"></div>' in html
    assert 'href="mamourart-liquid.css"' in html
    assert 'src="mamourart-liquid.js"' in html
    assert 'heroBanner' not in html
    assert not any(
        'banner.' in image.get('href', '') for image in Preloads(html).images
    )
    assert 'srcset="mamourart-logo-180.webp"' in html
    assert 'src="mamourart-logo-180.png"' in html


def test_software_pages_share_the_same_hero_styles():
    rules = [re.findall(r'(?<![\w-])\.hero\s*\{([^{}]*)\}', read_text(name)) for name in ('software-studio.html', 'software-studio-en.html')]
    assert [compact(rule) for rule in rules[0]] == [compact(rule) for rule in rules[1]]
