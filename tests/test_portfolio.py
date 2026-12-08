"""Portfolio project, locale and publication-status checks."""

import re
import shutil
import subprocess
from urllib.parse import urlsplit

import pytest

from tests.checks import ROOT, parse_page, read_text, site_file


PORTFOLIOS = {"fr": "software-studio.html", "en": "software-studio-en.html"}
PROJECT_TITLES = [
    "Mamourart Transport Automation",
    "Mamourart Website",
    "Mamourart GPS AI",
    "Mamourart Fret Alerts",
    "Mamourart AI Agent Orchestrator",
    "Mamourart Desktop Agent",
    "Mamourart Mes Heures",
]
HOURS_DETAILS = {
    "fr": ("En préparation", "heures travaillées", "planning", "estimation du salaire", "Mes droits"),
    "en": ("In preparation", "working hours", "scheduling", "pay estimation", "worker rights information"),
}
FRET_DETAILS = {
    "fr": ("Prototype numérique · données fictives", "offres fictives", "sans négocier ni organiser les transports"),
    "en": ("Digital prototype · sample data", "fictional offers", "without negotiating or arranging transport"),
}


def _articles(html: str) -> list[str]:
    return re.findall(r'<article\b[^>]*\bclass="v05-case"[^>]*>(.*?)</article>', html, re.S)


def _card(html: str, title: str) -> str:
    matches = [article for article in _articles(html) if title in article]
    assert len(matches) == 1, title
    return matches[0]


@pytest.mark.parametrize("language", PORTFOLIOS)
def test_existing_portfolio_projects_remain(language):
    source = read_text(PORTFOLIOS[language])
    assert parse_page(source).language == language
    titles = [re.search(r"<h3\b[^>]*>([^<]+)</h3>", card).group(1) for card in _articles(source)]
    assert titles == PROJECT_TITLES


@pytest.mark.parametrize("language", PORTFOLIOS)
def test_mes_heures_is_in_preparation_without_a_download(language):
    card = _card(read_text(PORTFOLIOS[language]), "Mamourart Mes Heures")
    status = HOURS_DETAILS[language][0]
    assert f'<span class="v05-status v05-study">{status}</span>' in card
    assert "Android" in card
    assert not re.search(r"<(?:a|img|form|video)\b", card, re.I)
    for marker in ("télécharger", "download", "play.google", "app store", "apk", "http"):
        assert marker not in card.lower()


@pytest.mark.parametrize("language", PORTFOLIOS)
def test_mes_heures_copy_exists_in_french_and_english(language):
    card = _card(read_text(PORTFOLIOS[language]), "Mamourart Mes Heures")
    for phrase in HOURS_DETAILS[language]:
        assert phrase in card, (language, phrase)


@pytest.mark.parametrize("language", PORTFOLIOS)
def test_logo_and_favicon_references_stay(language):
    source = read_text(PORTFOLIOS[language])
    home = "index.html" if language == "fr" else "en.html"
    brand = re.search(r'<a class="v05-brand"[^>]*href="' + re.escape(home) + r'"[^>]*>(.*?)</a>', source, re.S)
    assert brand is not None and "MAMOURART" in brand.group(1)
    assert 'src="mamourart-logo-180.webp"' in brand.group(1)
    icon_paths = ("favicon.ico", "apple-touch-icon.png")
    for name in icon_paths:
        assert f'href="{name}"' in source
    for name in ("mamourart-logo-180.webp", "favicon-32x32.png", *icon_paths):
        assert (ROOT / name).is_file()
        assert (ROOT / name).stat().st_size > 0


def test_homepage_script_parses(tmp_path):
    node = shutil.which("node")
    assert node, "node is required to syntax-check the homepage scripts"
    checked = set()
    for filename in ("index.html", "en.html", *PORTFOLIOS.values()):
        scripts = re.findall(r"<script\b([^>]*)>(.*?)</script>", read_text(filename), re.S)
        assert scripts, filename
        for index, (attributes, inline) in enumerate(scripts):
            if re.search(r'\btype="application/ld\+json"', attributes):
                continue
            src = re.search(r'\bsrc="([^"]+)"', attributes)
            if src:
                url = urlsplit(src.group(1))
                assert not url.scheme and not url.netloc and not url.query and not url.fragment, src.group(1)
                script = site_file(url.path)
                if script in checked:
                    continue
            else:
                script = tmp_path / f"{filename}-{index}.js"
                script.write_text(inline, encoding="utf-8")
            result = subprocess.run([node, "--check", str(script)], capture_output=True, text=True, check=False)
            assert result.returncode == 0, (script.name, result.stderr)
            checked.add(script)
    assert {script.name for script in checked} >= {"v05.js", "v06-broadcast.js", "v062-chrome.js"}


@pytest.mark.parametrize("language", PORTFOLIOS)
def test_fret_alerts_concept_and_demo_are_explicit(language):
    card = _card(read_text(PORTFOLIOS[language]), "Mamourart Fret Alerts")
    status, sample, no_intermediation = FRET_DETAILS[language]
    assert status in card and sample in card
    destination = "fret-alerts-demo.html" if language == "fr" else "fret-alerts-demo.html?lang=en"
    assert f'href="{destination}"' in card
    preview, = parse_page(card).images
    assert preview["src"] == "fret-alerts-preview.webp" and preview["alt"].strip()
    assert (ROOT / preview["src"]).is_file()
    demo = read_text("fret-alerts-demo.html")
    assert no_intermediation in demo
    assert "Aucun compte, paiement ni abonnement réel." in demo
    assert "No account, payment or real subscription." in demo
