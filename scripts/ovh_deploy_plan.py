"""Mission 26: plan local/Actions en lecture seule, sans connexion OVH.

Phase 1 : valide une liste blanche de fichiers publics et produit un rapport.
Aucun parametre FTP, identifiant, secret ni operation reseau dans ce script.
"""

import argparse
import hashlib
import json
import os
import re
from pathlib import Path

ALLOWED_EXTENSIONS = {".html", ".php", ".png", ".webp", ".ico", ".js", ".json", ".txt", ".xml"}
# CSS and SVG are public only for these explicit assets.
PUBLIC_STYLES_AND_VECTORS = {
    "3d-studio.css", "3d-studio-icons.svg", "3d-studio-lab.svg",
    "3d-studio-process.svg", "3d-studio-sculpture.svg", "mamourart-home.css", "sapphire-etude.svg",
    "mamourart-ar.css", "mamourart-liquid.css", "mamourart-nav.css", "sapphire-process.svg",
    "v05-portal.css", "v05-studios.css", "v05.css", "v06-broadcast.css",
    "v06-portal.css", "v062-chrome.css",
    "v07-cinematic.css", "v07-signature.css", "v08-studios.css",
}
# Only the exact public V08 route configuration may use a dotfile name.
V08_REDIRECTS = (
    b'# Mamourart V08. Merge these route rules with the current OVH configuration.\n'
    b'RedirectMatch 301 ^/innovation\\.html$ /ai-rd-lab.html\n'
    b'RedirectMatch 301 ^/innovation-en\\.html$ /ai-rd-lab-en.html\n'
    b'RedirectMatch 301 ^/innovation-ar\\.html$ /ai-rd-lab-ar.html\n'
)
PUBLIC_FILMS = {"sapphire-liquid-glass-film.mp4"}
PUBLIC_FONTS = {"fonts/noto-sans-arabic.woff2", "fonts/noto-sans-arabic-OFL.txt"}
PUBLIC_MEDIA_EXTENSIONS = {".png", ".webp", ".mp4", ".webm"}
REQUIRED = {"index.html", "contact-submit.php", "contact-rate-limit.php", "legal.html", "service-worker.js"}
SAFE_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]*\Z")


def build_plan(root: Path):
    root = root.resolve()
    manifest = json.loads((root / "deploy-manifest.json").read_text(encoding="utf-8"))
    if manifest.get("version") != 1:
        raise ValueError("Version du manifest inconnue")
    names = manifest.get("files")
    if not isinstance(names, list) or not names or not all(isinstance(n, str) for n in names):
        raise ValueError("Manifest: liste de fichiers incorrecte")
    if len(names) != len(set(names)):
        raise ValueError("Manifest: doublons interdits")
    missing = REQUIRED.difference(names)
    if missing:
        raise ValueError("Manifest: fichiers indispensables manquants: " + ", ".join(sorted(missing)))
    rows = []
    for name in names:
        parts = name.split("/")
        is_route_config = name == ".htaccess"
        if len(parts) == 1:
            allowed = is_route_config or Path(name).suffix.lower() in ALLOWED_EXTENSIONS or (
                name in PUBLIC_STYLES_AND_VECTORS or name in PUBLIC_FILMS
            )
        else:
            allowed = name in PUBLIC_FONTS or (len(parts) == 2 and parts[0] == "v05-media" and (
                Path(parts[1]).suffix.lower() in PUBLIC_MEDIA_EXTENSIONS
            ))
        if not allowed or (not is_route_config and any(
            not SAFE_NAME.fullmatch(part) or ".." in part for part in parts
        )):
            raise ValueError(f"Nom non autorise dans le manifest: {name!r}")
        path = root / name
        if path.is_symlink() or path.parent.is_symlink() or not path.resolve().is_relative_to(root) or not path.is_file():
            raise ValueError(f"Fichier absent ou lien symbolique interdit: {name}")
        length = path.stat().st_size
        if length < 1 or length > 15 * 1024 * 1024:
            raise ValueError(f"Taille invalide: {name}")
        content = path.read_bytes()
        if is_route_config and content.replace(b"\r\n", b"\n") != V08_REDIRECTS:
            raise ValueError("Seules les trois redirections V08 sont autorisees dans .htaccess")
        checksum = hashlib.sha256(content).hexdigest()
        rows.append({"file": name, "bytes": length, "sha256": checksum})
    return rows


def report_text(rows, revision="local"):
    lines = [
        "# Mamourart OVH — Simulation de publication (Mission 26)",
        "",
        "**AUCUN transfert ni connexion OVH. Aucun secret utilise.**",
        "",
        f"Revision : `{revision}`",
        f"Fichiers autorises : **{len(rows)}** — Total : **{sum(r['bytes'] for r in rows):,} octets**",
        "",
        "| Fichier | Octets | SHA-256 |",
        "|---|---:|---|",
    ]
    for row in rows:
        lines.append(f"| `{row['file']}` | {row['bytes']} | `{row['sha256']}` |")
    lines.extend([
        "",
        "Prochaine phase (non implementee ici) : validation humaine, sauvegarde distante verifiee,",
        "transfert SFTP limite aux fichiers approuves, controle du site et rollback controle.",
        "",
    ])
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="Prepare un plan OVH sans aucune action sur le serveur")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--report", type=Path, default=Path("reports/ovh-deploy-plan.md"))
    args = parser.parse_args()
    rows = build_plan(args.root)
    output = report_text(rows, os.environ.get("GITHUB_SHA", "local"))
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(output, encoding="utf-8")
    print(f"MISSION 26: SIMULATION UNIQUEMENT - {len(rows)} fichiers, aucun acces OVH")
    print(f"Rapport: {args.report}")


if __name__ == "__main__":
    main()
