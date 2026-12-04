"""Public URL, deployment and executable offline regression checks."""
import json
import re
import subprocess
from pathlib import Path
from urllib.parse import urlsplit
from html.parser import HTMLParser

from tests.checks import ROOT, parse_page, read_text

PAGE_PAIRS = (
    (("index.html", "/"), ("en.html", "/en.html")),
    (("software-studio.html", "/software-studio.html"), ("software-studio-en.html", "/software-studio-en.html")),
    (("3d-studio.html", "/3d-studio.html"), ("3d-studio-en.html", "/3d-studio-en.html")),
)


class Resources(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        for key in ('src', 'href', 'action'):
            if key in attrs:
                self.urls.append(attrs[key])
        for candidate in attrs.get('srcset', '').split(','):
            if candidate.strip():
                self.urls.append(candidate.split()[0])


def test_all_public_html_resources_and_language_urls_are_deployable():
    public = set(json.loads(read_text('deploy-manifest.json'))['files'])
    localized_pages = [name for pair in PAGE_PAIRS for name, _ in pair]
    for name in (*localized_pages, 'legal.html', 'gps-ai-demo.html', 'fret-alerts-demo.html'):
        parser = Resources()
        parser.feed(read_text(name))
        for url in parser.urls:
            parsed = urlsplit(url)
            if parsed.scheme or not parsed.path:
                continue
            path = parsed.path.lstrip('/') or 'index.html'
            assert path in public, (name, path)
            assert (ROOT / path).is_file(), (name, path)
    for pair in PAGE_PAIRS:
        for lang, (name, canonical) in zip(('fr', 'en'), pair):
            html = read_text(name)
            assert parse_page(html).language == lang
            assert f'rel="canonical" href="https://mamourart.com{canonical}"' in html
            assert f'hreflang="fr" href="https://mamourart.com{pair[0][1]}"' in html
            assert f'hreflang="en" href="https://mamourart.com{pair[1][1]}"' in html
            assert 'navigator.language' not in html
    software_fr = read_text('software-studio.html')
    software_en = read_text('software-studio-en.html')
    assert 'Custom software for your business operations.' in software_en.split('<script>')[0]
    assert software_fr.split('<script>')[1] == software_en.split('<script>')[1]
    from tests.test_integration39d import assert_secure_form
    assert_secure_form(software_fr, 'fr')
    assert_secure_form(software_en, 'en')



def test_worker_offline_runtime():
    result = subprocess.run(
        ['node', str(ROOT / 'tests/worker_mission42.cjs'), str(ROOT / 'service-worker.js'), 'runtime'],
        capture_output=True, text=True, check=False,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert "PASS service worker runtime" in result.stdout
