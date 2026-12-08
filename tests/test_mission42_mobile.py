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


@pytest.mark.parametrize('name', ['software-studio.html', 'software-studio-en.html'])
def test_software_hero_uses_the_shared_decorative_landscape(name):
    html = read_text(name)
    assert 'data-chrome-scene="studio" aria-hidden="true"' in html
    assert 'src="v05-media/chrome-studio.webp"' in html
    assert 'srcset="v05-media/chrome-studio-mobile.webp"' in html
    assert 'src="v05-media/broadcast-network.webp"' in html
    assert 'srcset="v05-media/broadcast-network-mobile.webp"' in html
    assert 'data-broadcast-particles="network" aria-hidden="true"' in html
    assert 'href="v062-chrome.css"' in html
    assert 'src="v062-chrome.js" defer' in html
    assert 'heroBanner' not in html
    assert not any('banner.' in image.get('href', '') for image in Preloads(html).images)


def test_software_pages_share_the_same_hero_styles():
    names = ('software-studio.html', 'software-studio-en.html')
    styles = [re.findall(r'<link rel="stylesheet" href="([^"]+)"', read_text(name)) for name in names]
    assert styles[0] == styles[1]
    assert {'v05.css', 'v06-broadcast.css', 'v062-chrome.css'} <= set(styles[0])
