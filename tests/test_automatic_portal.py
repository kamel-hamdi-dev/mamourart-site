"""Verify the entry decision, CSP and stable home URLs without a network."""

import base64
import hashlib
import json
import re
import subprocess

from tests.checks import parse_page, read_text


def test_automatic_entry_is_limited_to_the_bare_root():
    home = read_text("index.html")
    scripts = re.findall(r"<script>(.*?)</script>", home, re.S)
    assert len(scripts) == 1
    script = scripts[0]
    csp = re.search(r'data-v06-csp[^>]*content="([^"]+)"', home)[1]
    policy_hash = base64.b64encode(hashlib.sha256(script.encode("utf-8")).digest()).decode()
    assert f"'sha256-{policy_hash}'" in csp.split("script-src", 1)[1].split(";", 1)[0]
    assert home.index(csp) < home.index(script) < home.index("<meta name=\"viewport\"")
    paths = [
        ["/", "/portal.html"],
        ["/index.html", None],
        ["/en.html", None],
        ["/3d-studio.html", None],
        ["/portal.html", None],
        ["/?contact_status=sent#quoteResult", None],
        ["/?contact_status=error#quoteResult", None],
        ["/?utm_source=portfolio", None],
        ["/#projects", None],
    ]
    harness = """
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const { script, paths } = JSON.parse(fs.readFileSync(0, "utf8"));
for (const [path, expected] of paths) {
    const url = new URL(path, "https://mamourart.test/");
    const { pathname, search, hash } = url;
    const calls = [];
    vm.runInNewContext(script, { location: { pathname, search, hash, replace: value => calls.push(value) } });
    assert.deepEqual(calls, expected ? [expected] : [], path);
}
"""
    result = subprocess.run(
        ["node", "-e", harness], input=json.dumps({"script": script, "paths": paths}),
        text=True, capture_output=True, timeout=10,
    )
    assert result.returncode == 0, result.stderr


def test_portal_navigation_and_explicit_home_canonicals():
    for portal, home in (("portal.html", "index.html"), ("portal-en.html", "en.html")):
        anchors = parse_page(read_text(portal)).anchors
        entry = [a for a in anchors if "data-enter" in a or a.get("class") in {"portal-direct", "portal-brand"}]
        assert len(entry) == 4
        assert {anchor["href"] for anchor in entry} == {home}
        assert f'rel="canonical" href="https://mamourart.com/{home}"' in read_text(home)
