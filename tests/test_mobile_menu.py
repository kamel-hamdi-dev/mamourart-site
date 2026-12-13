"""Run the shared native mobile navigation escape handling for each locale."""
import shutil
import subprocess

import pytest

from tests.checks import ROOT, read_text


SCRIPT = """
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
let closeOnKey, focused = 0, prevented = 0;
const menu = {
  open: false,
  addEventListener(event, callback) {
    assert.equal(event, 'keydown');
    closeOnKey = callback;
  },
  querySelector(name) {
    assert.equal(name, 'summary');
    return {focus() { focused++; }};
  },
};
vm.runInNewContext(fs.readFileSync(process.argv[1], 'utf8'), {
  document: {querySelector: (selector) => selector === '.v05-mobile-nav' ? menu : null},
  location: {search: ''},
  URLSearchParams,
  window: {},
});
const key = (key) => closeOnKey({key, preventDefault() { prevented++; }});
key('Escape');
assert.equal(prevented, 0);
menu.open = true;
key('a');
assert.equal(menu.open, true);
key('Escape');
assert.equal(menu.open, false);
assert.equal(prevented, 1);
assert.equal(focused, 1);
"""


@pytest.mark.parametrize("name", ["software-studio.html", "software-studio-en.html", "software-studio-ar.html"])
def test_mobile_menu_focus_behavior(name):
    html = read_text(name)
    assert '<details class="v05-mobile-nav">' in html and '<summary>' in html
    assert 'src="v05.js" defer' in html
    node = shutil.which("node")
    assert node, "node is required to exercise the navigation script"
    result = subprocess.run([node, "-e", SCRIPT, str(ROOT / "v05.js")],
                            capture_output=True, text=True, timeout=10)
    assert result.returncode == 0, result.stdout + result.stderr
