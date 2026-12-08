"""Public B2B content and entry points in both localized documents."""
import re

import pytest

from tests.checks import parse_page, read_text

FORBIDDEN = (
    "siret",
    "siren",
    "immatricul",
    "certification",
    "certificat",
    "témoignage",
    "testimonial",
    "years of experience",
    "ans d'expérience",
    "ans d’expérience",
    "nos clients",
    "our clients",
    "notre équipe",
    "our team",
)

STUDIOS = {
    "fr": ("software-studio.html", "a-propos.html", "contact.html", "index.html"),
    "en": ("software-studio-en.html", "about.html", "contact-en.html", "en.html"),
}
SERVICES = {
    "fr": ("Applications métier", "Web et mobile", "Intégration et architecture", "IA et agents supervisés"),
    "en": ("Business applications", "Web and mobile", "Integration and architecture", "AI and supervised agents"),
}
STEPS = {"fr": ("Préparer", "Calculer", "Valider"), "en": ("Prepare", "Calculate", "Approve")}


def test_hero_service_and_approach_copy():
    for locale, (studio, _, _, _) in STUDIOS.items():
        html = read_text(studio)
        assert parse_page(html).language == locale
        assert re.search(r'<h1[^>]*id="software-title">[^<]+</h1>', html)
        services = re.search(r'<section[^>]*id="services"[^>]*>(.*?)</section>', html, re.S)[1]
        assert tuple(re.findall(r'<h3>([^<]+)</h3>', services)) == SERVICES[locale]
        workflow = re.search(r'<section[^>]*id="workflow"[^>]*>(.*?)</section>', html, re.S)[1]
        assert tuple(re.findall(r'<summary>([^<]+)</summary>', workflow)) == STEPS[locale]


def test_bilingual_studio_switching():
    for locale, (studio, about, contact, home) in STUDIOS.items():
        other = "en" if locale == "fr" else "fr"
        html = read_text(studio)
        alternate = STUDIOS[other][0]
        assert f'hreflang="{other}" href="https://mamourart.com/{alternate}"' in html
        nav = {a["href"] for a in parse_page(html).anchors}
        assert {home, about, contact, alternate} <= nav


def test_calls_to_action_and_contact_channels():
    for locale, (studio, _, contact, _) in STUDIOS.items():
        routes = {a["href"] for a in parse_page(read_text(studio)).anchors}
        assert {"#projects", "#contact", contact} <= routes
        html = read_text(contact)
        assert 'href="mailto:contact@mamourart.com"' in html
        assert '<form class="quote-form" method="post" action="contact-submit.php' in html
        assert ("sans base de données du site" if locale == "fr" else
                "no website database") in html


def test_about_presents_a_studio_without_invented_credentials():
    for locale, (studio, about, _, _) in STUDIOS.items():
        html = read_text(about)
        assert ("studio indépendant" if locale == "fr" else "independent studio") in html
        assert f'href="{studio}"' in html
        for marker in FORBIDDEN:
            assert marker not in html.lower(), marker


@pytest.mark.parametrize("locale", STUDIOS)
def test_mobile_navigation_and_document_outline(locale):
    studio = STUDIOS[locale][0]
    html = read_text(studio)
    assert '<details class="v05-mobile-nav">' in html
    assert 'src="v05.js" defer' in html
    assert f'rel="canonical" href="https://mamourart.com/{studio}"' in html
    assert 'rel="manifest" href="manifest.json"' in html
    assert html.lower().count("<h1") == 1
    assert {"services", "projects", "approach", "about", "contact"} <= set(parse_page(html).ids)
    assert re.search(r"\bAndroid\b", html) and "Androïd" not in html
