"""Mission 26 : garde-fous pour la simulation OVH (aucun reseau)."""
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

import pytest

from tests.checks import ROOT

SOURCE = ROOT / "scripts" / "ovh_deploy_plan.py"
spec = importlib.util.spec_from_file_location("ovh_deploy_plan", SOURCE)
plan = importlib.util.module_from_spec(spec)
spec.loader.exec_module(plan)

PUBLIC_FILES = ("index.html", "contact-submit.php", "contact-rate-limit.php", "legal.html", "service-worker.js")

HTACCESS = (
    b'# Mamourart V08. Merge these route rules with the current OVH configuration.\n'
    b'RedirectMatch 301 ^/innovation\\.html$ /ai-rd-lab.html\n'
    b'RedirectMatch 301 ^/innovation-en\\.html$ /ai-rd-lab-en.html\n'
    b'RedirectMatch 301 ^/innovation-ar\\.html$ /ai-rd-lab-ar.html\n'
)


def write_manifest(root, names):
    (root / "deploy-manifest.json").write_text(json.dumps({"version": 1, "files": list(names)}), encoding="utf-8")


@pytest.fixture
def public_repo(tmp_path):
    for name in PUBLIC_FILES:
        (tmp_path / name).write_text("public fixture: " + name, encoding="utf-8")
    write_manifest(tmp_path, PUBLIC_FILES)
    return tmp_path


def test_plan_contains_only_explicit_public_files():
    rows = plan.build_plan(ROOT)
    names = [row["file"] for row in rows]
    assert "index.html" in names
    assert "contact-submit.php" in names
    assert "contact-rate-limit.php" in names
    assert {name for name in names if name.endswith(".php")} == {"contact-submit.php", "contact-rate-limit.php"}
    assert "legal.html" in names
    assert "service-worker.js" in names
    assert len(names) == len(set(names))
    assert ".github" not in names
    assert ".env" not in names
    assert all(len(row["sha256"]) == 64 and row["bytes"] > 0 for row in rows)


@pytest.mark.parametrize("invalid", ["../secret.txt", "private/.env", ".env", ".htpasswd", ".HTACCESS", "v05-media/.htaccess", "test.py", "\\attack.html", "private-key.pem", "private.css", "private.svg"])
def test_plan_rejects_traversal_and_hidden_paths(public_repo, invalid):
    write_manifest(public_repo, [*PUBLIC_FILES, invalid])
    with pytest.raises(ValueError, match="Nom non autorise"):
        plan.build_plan(public_repo)


@pytest.mark.parametrize("line_ending", [b"\n", b"\r\n"])
def test_plan_allows_root_v08_redirects_and_stylesheet(public_repo, line_ending):
    config = HTACCESS.replace(b"\n", line_ending)
    (public_repo / ".htaccess").write_bytes(config)
    (public_repo / "v08-studios.css").write_text(".studio-card {}", encoding="utf-8")
    write_manifest(public_repo, [*PUBLIC_FILES, ".htaccess", "v08-studios.css"])

    rows = {row["file"]: row for row in plan.build_plan(public_repo)}
    assert rows[".htaccess"]["sha256"] == hashlib.sha256(config).hexdigest()
    assert rows["v08-studios.css"]["bytes"] > 0


@pytest.mark.parametrize("config", [
    HTACCESS.replace(b" 301 ", b" 302 ", 1),
    HTACCESS.replace(b"/ai-rd-lab-en.html", b"/ai-rd-lab.html"),
    HTACCESS.rsplit(b"RedirectMatch ", 1)[0],
    HTACCESS + b"RewriteEngine On\n",
])
def test_plan_rejects_other_root_htaccess_content(public_repo, config):
    (public_repo / ".htaccess").write_bytes(config)
    write_manifest(public_repo, [*PUBLIC_FILES, ".htaccess"])
    with pytest.raises(ValueError, match="trois redirections V08"):
        plan.build_plan(public_repo)


@pytest.mark.parametrize("missing", ["contact-submit.php", "contact-rate-limit.php"])
def test_plan_rejects_either_php_dependency_missing_from_manifest(public_repo, missing):
    write_manifest(public_repo, [name for name in PUBLIC_FILES if name != missing])
    with pytest.raises(ValueError, match="indispensables manquants: " + missing):
        plan.build_plan(public_repo)


@pytest.mark.parametrize("missing", ["index.html", "contact-submit.php", "contact-rate-limit.php"])
def test_plan_rejects_missing_files(public_repo, missing):
    (public_repo / missing).unlink()
    with pytest.raises(ValueError, match="absent"):
        plan.build_plan(public_repo)


@pytest.mark.parametrize("name", ["contact-submit.php", "contact-rate-limit.php"])
def test_plan_rejects_symlinked_php_dependency(public_repo, name, monkeypatch):
    candidate = public_repo.resolve() / name
    target = candidate.with_name("other-public-fixture.txt")
    target.write_bytes(candidate.read_bytes())
    candidate.unlink()
    try:
        candidate.symlink_to(target)
    except OSError as error:
        if sys.platform != "win32" or getattr(error, "winerror", None) != 1314:
            raise
        # A regular fixture keeps the file checks true while simulating only
        # the symlink metadata that unprivileged Windows cannot create.
        candidate.write_bytes(target.read_bytes())
        is_symlink = type(candidate).is_symlink

        def candidate_is_symlink(path):
            return path == candidate or is_symlink(path)

        monkeypatch.setattr(type(candidate), "is_symlink", candidate_is_symlink)

    assert candidate.is_file() and candidate.is_symlink()
    with pytest.raises(ValueError, match="lien symbolique interdit"):
        plan.build_plan(public_repo)


def test_plan_validation_remains_read_only(public_repo):
    original = {path.name: path.read_bytes() for path in public_repo.iterdir()}
    rows = plan.build_plan(public_repo)
    assert {row["file"] for row in rows} == set(PUBLIC_FILES)
    assert {path.name: path.read_bytes() for path in public_repo.iterdir()} == original


def test_simulation_workflow_is_manual_and_has_no_ovh_access():
    content = (ROOT / ".github/workflows/ovh-deploy-plan.yml").read_text(encoding="utf-8")
    assert "workflow_dispatch:" in content
    assert "pull_request:" not in content and "push:" not in content
    assert "secrets." not in content
    assert "contents: read" in content
    assert "scripts/ovh_deploy_plan.py" in content
    assert "python -m pytest" in content
    assert "php -l contact-submit.php" in content
    assert "sftp " not in content.lower() and "rsync " not in content.lower()
