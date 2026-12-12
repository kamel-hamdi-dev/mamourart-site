"""Refresh the static Mamourart header and footer on the specified pages."""

import argparse
import re
from html import escape
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
LABELS = {
    "home": ("Accueil", "Home"),
    "software": ("Studio logiciel", "Software Studio"),
    "studio": ("Studio 3D", "3D Studio"),
    "projects": ("Projets", "Projects"),
    "services": ("Services", "Services"),
    "approach": ("Approche", "Approach"),
    "innovation": ("Innovation Lab", "Innovation Lab"),
    "about": ("À propos", "About"),
    "contact": ("Contact", "Contact"),
    "shop": ("Boutique", "Shop"),
    "legal": ("Mentions légales", "Legal notices"),
    "privacy": ("Confidentialité", "Privacy"),
    "navigation": ("Navigation principale", "Main navigation"),
    "language": ("Langue", "Language"),
    "footer": ("Liens utiles", "Useful links"),
    "menu": ("Menu", "Menu"),
    "top": ("Haut de page", "Back to top"),
    "portfolio": ("Retour au portfolio", "Back to portfolio"),
}
PAGE_PAIRS = {
    "home": ("index.html", "en.html"),
    "software": ("software-studio.html", "software-studio-en.html"),
    "studio": ("3d-studio.html", "3d-studio-en.html"),
    "orchestrator": ("ai-agent-orchestrator.html", "ai-agent-orchestrator-en.html"),
}
QUERY_PAGES = {
    "gps-ai-demo.html": ("gps", "fr", "en"),
    "fret-alerts-demo.html": ("fret", "fr", "en"),
    "legal.html": ("legal", "legalFr", "legalEn"),
}
MAIN_LINKS = ("home", "software", "studio", "projects", "innovation", "about", "contact", "shop")
SHOP_URL = "https://shop.mamourart.com"
SHOP_ICON = (
    '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
    '<path d="M5 8h14l1.2 12H3.8L5 8Zm4 1V6a3 3 0 0 1 6 0v3" fill="none" stroke="currentColor" '
    'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
)


def href(key, language):
    if key in PAGE_PAIRS:
        return PAGE_PAIRS[key][language]
    if key in ("legal", "privacy"):
        lang = ("fr", "en")[language]
        return f"legal.html?lang={lang}#{key}-{lang}"
    if key == "innovation":
        return PAGE_PAIRS["home"][language] + "#innovation"
    if key == "top":
        return "#top"
    section = "projects" if key == "portfolio" else key
    return PAGE_PAIRS["software"][language] + "#" + section


def translated_attributes(kind, values, dynamic):
    if not dynamic:
        return ""
    french, english = (escape(value, quote=True) for value in values)
    return f' data-mam-{kind}-fr="{french}" data-mam-{kind}-en="{english}"'


def text_label(key, language, dynamic):
    values = LABELS[key]
    return f'<span{translated_attributes("text", values, dynamic)}>{escape(values[language])}</span>'


def aria_label(key, language, dynamic):
    values = LABELS[key]
    return f' aria-label="{escape(values[language], quote=True)}"{translated_attributes("label", values, dynamic)}'


def page_link(key, language, dynamic, *, current=False, historical=False, software=False, show_icon=False):
    if key == "shop":
        icon = SHOP_ICON if show_icon else ""
        return f'<a class="mam-shop-link" href="{SHOP_URL}">{icon}{text_label(key, language, dynamic)}</a>'
    if software and key in ("software", "projects", "services", "approach", "about", "contact"):
        fragment = "top" if key == "software" else key
        urls = ("#" + fragment, "#" + fragment)
    else:
        urls = (href(key, 0), href(key, 1))
    attributes = f' href="{urls[language]}"{translated_attributes("href", urls, dynamic)}'
    if current:
        attributes += ' aria-current="page"'
    if software and key in ("legal", "privacy"):
        attributes += f' data-legal-link="{key}"'
    if historical and key in ("projects", "about", "contact"):
        title = f"{key}-title"
        label = escape(LABELS[key][language])
        if key == "contact":
            label = f'<span id="quoteResult">{label}</span>'
        return f'<a{attributes} id="{key}"><span id="{title}">{label}</span></a>'
    return f"<a{attributes}>{text_label(key, language, dynamic)}</a>"


def languages(name, key, language):
    dynamic = name in QUERY_PAGES
    if dynamic:
        _, fr_id, en_id = QUERY_PAGES[name]
        ids = (fr_id, en_id)
        destinations = (name + "?lang=fr", name + "?lang=en")
        if key == "legal":
            destinations = (destinations[0] + "#legal-fr", destinations[1] + "#legal-en")
    else:
        ids = ("frButton", "enButton") if key == "software" else ("mam-nav-fr", "mam-nav-en")
        destinations = PAGE_PAIRS[key]
    result = []
    for index, (lang, label) in enumerate((("fr", "Français"), ("en", "English"))):
        state = ' aria-current="page"' if index == language else ""
        result.append(
            f'<a id="{ids[index]}" href="{destinations[index]}" lang="{lang}" hreflang="{lang}"'
            f' aria-label="{label}"{state}>{lang.upper()}</a>'
        )
    return result


def build_header(name, key, language, original):
    dynamic = name in QUERY_PAGES or key == "software"
    locale_control = " data-mam-nav-localized" if dynamic else ""
    legacy = " data-mam-legacy-menu" if key == "software" else ""
    button_id, nav_id = ("menuToggle", "navLinks") if legacy else ("mam-nav-toggle", "mam-nav-links")
    logo_link = (href("home", 0), href("home", 1))
    progress = re.search(r'<progress\b[^>]*\bjourney-progress\b.*?</progress>', original)
    header = [f'<header class="mam-nav-header"{locale_control}{legacy}>']
    if progress:
        header.append("  " + progress[0])
    header.extend((
        '  <div class="mam-nav-wrap">',
        f'    <a class="mam-nav-brand" href="{logo_link[language]}"{translated_attributes("href", logo_link, dynamic)}>',
        '      <picture>',
        '        <source srcset="mamourart-logo-180.webp" type="image/webp">',
        '        <img src="mamourart-logo-180.png" alt="Mamourart" width="180" height="180" decoding="async">',
        '      </picture>',
        '      <span aria-hidden="true">MAMOURART</span>',
        '    </a>',
        f'    <button class="mam-nav-toggle" id="{button_id}" type="button" aria-controls="{nav_id}" aria-expanded="false"{aria_label("menu", language, dynamic)}>',
        '      <span class="mam-nav-menu-icon" aria-hidden="true"></span>',
        '    </button>',
        f'    <nav class="mam-nav-links" id="{nav_id}"{aria_label("navigation", language, dynamic)}>',
    ))
    header.extend(
        "      " + page_link(item, language, dynamic, current=item == key, software=key == "software", show_icon=True)
        for item in MAIN_LINKS
    )
    header.append("    </nav>")
    if key == "home":
        tunisia = "Tunisie" if language == 0 else "Tunisia"
        header.extend((
            '    <div class="mam-signature">',
            f'      <svg viewBox="0 0 96 64" role="img" aria-label="{tunisia}" focusable="false"><use href="3d-studio-icons.svg#flag-tunisia"></use></svg>',
            '      <svg viewBox="0 0 96 64" role="img" aria-label="France" focusable="false"><use href="3d-studio-icons.svg#flag-france"></use></svg>',
            '    </div>',
        ))
    header.extend((
        f'    <nav class="mam-nav-languages"{aria_label("language", language, dynamic)}>',
        *("      " + link for link in languages(name, key, language)),
        "    </nav>",
        "  </div>",
        "</header>",
    ))
    if key == "orchestrator":
        sections = ("Le concept", "Architecture", "Simulation", "Contact") if language == 0 else (
            "Concept", "Architecture", "Simulation", "Contact",
        )
        sub_label = "Sommaire du projet" if language == 0 else "Project sections"
        header.append(f'<nav class="mam-nav-subnav" aria-label="{sub_label}">')
        header.extend(
            f'  <a href="#{section}">{label}</a>'
            for section, label in zip(("concept", "architecture", "simulation", "contact"), sections)
        )
        header.append("</nav>")
    return "\n".join(header)


def build_footer(name, key, language):
    dynamic = name in QUERY_PAGES or key == "software"
    footer = [
        '<footer class="mam-nav-footer">',
        '  <div class="mam-nav-wrap">',
        '    <p>© 2026 Mamourart</p>',
        f'    <nav{aria_label("footer", language, dynamic)}>',
    ]
    footer_links = (*MAIN_LINKS, "services", "approach", "legal", "privacy")
    if key == "studio":
        footer_links += ("top",)
    footer.extend(
        "      " + page_link(item, language, dynamic, historical=key == "home", software=key == "software")
        for item in footer_links
    )
    footer.append("    </nav>")
    if key == "home":
        software = PAGE_PAIRS["software"][language]
        approach = ("Approche", "Approach")[language]
        footer.append(
            f'    <noscript><a id="approach" href="{software}#approach"><span id="approach-title">{approach}</span></a></noscript>'
        )
    if key == "orchestrator":
        note = ("Concept R&D en conception. Données simulées.", "R&D concept in design. Simulated data.")
        footer.append(
            f'    <p class="mam-nav-footer-note">{escape(note[language])} {page_link("portfolio", language, dynamic)}</p>'
        )
    if key == "gps":
        footer.append(
            '    <p class="mam-nav-footer-note"><span data-t="footerNote">Concept de démonstration · Aucune connexion GPS, aucun diagnostic réel ni calcul d’itinéraire en direct.</span> '
            '<a href="software-studio.html#projects" data-t="footerBack">Retour aux projets Mamourart ↗</a></p>'
        )
    if key == "fret":
        footer.append(
            '    <p class="mam-nav-footer-note"><span data-t="footer">Fret Alerts — concept en préparation, non commercialisé.</span> '
            '<a href="#demo" data-t="backTop">↑ Retour à la démonstration</a></p>'
        )
    footer.extend(("  </div>", "</footer>"))
    return "\n".join(footer)


def refresh(name):
    key, language = next(
        ((key, pair.index(name)) for key, pair in PAGE_PAIRS.items() if name in pair),
        (QUERY_PAGES[name][0], 0) if name in QUERY_PAGES else (None, None),
    )
    if key is None:
        raise ValueError(f"Unknown public page: {name}")
    path = ROOT / name
    original = path.read_bytes()
    text = original.decode("utf-8").replace("\r\n", "\n")
    header = re.search(r"<header\b[^>]*>.*?</header>", text, flags=re.DOTALL)
    footer = re.search(r"<footer\b[^>]*>.*?</footer>", text, flags=re.DOTALL)
    if not header or not footer:
        raise ValueError(f"Could not find header and footer in {name}")
    header_end = header.end()
    if key == "orchestrator":
        previous_subnav = re.match(r'\n<nav class="mam-nav-subnav"[^>]*>.*?</nav>', text[header_end:], flags=re.DOTALL)
        if previous_subnav:
            header_end += previous_subnav.end()
    text = (
        text[:header.start()] + build_header(name, key, language, header[0]) + text[header_end:footer.start()]
        + build_footer(name, key, language) + text[footer.end():]
    )
    if 'href="mamourart-nav.css"' not in text:
        text = text.replace(
            "</head>",
            '  <link rel="stylesheet" href="mamourart-nav.css">\n'
            '  <script defer src="mamourart-nav.js"></script>\n</head>',
            1,
        )
    if b"\r\n" in original:
        text = text.replace("\n", "\r\n")
    updated = text.encode("utf-8")
    if updated != original:
        path.write_bytes(updated)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pages", nargs="+", help="HTML filenames to refresh")
    for page in parser.parse_args().pages:
        refresh(page)
