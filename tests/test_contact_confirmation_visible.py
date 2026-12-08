"""Mission 24: show a post-submit status without manually scrolling."""
from tests.checks import read_text


def test_php_redirects_to_visible_status_in_public_site():
    php = read_text("contact-submit.php")
    assert "'/?contact_status=' . $status . '#quoteResult'" in php
    assert "'mamourart-form-test.html?contact_status='" in php
    assert "back($ok ? 'sent' : 'error');" in php


def test_status_is_focusable_and_scrolls_after_load():
    for name in ("index.html", "en.html"):
        html = read_text(name)
        assert 'id="quoteResult" role="status" tabindex="-1" hidden' in html
        assert 'data-sent=' in html and 'data-error=' in html
        assert 'src="v05.js" defer' in html
    script = read_text("v05.js")
    assert "status === 'sent' || status === 'error'" in script
    assert "result.textContent = result.dataset[status]" in script
    assert "result.hidden = false" in script
    assert "requestAnimationFrame(() => result.focus())" in script

