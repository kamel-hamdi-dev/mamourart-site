"""Aperçu HTTP local des fichiers publics Mamourart V08."""

import argparse
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit


HERE = Path(__file__).resolve().parent
ROOT = HERE / "SITE-LOCAL" if (HERE / "SITE-LOCAL").is_dir() else HERE
LEGACY_ROUTES = {
    "innovation.html": "/ai-rd-lab.html",
    "innovation-en.html": "/ai-rd-lab-en.html",
    "innovation-ar.html": "/ai-rd-lab-ar.html",
}
CONTACT_ROUTES = {"fr": "/", "en": "/en.html", "ar": "/contact-ar.html"}


def public_paths(root):
    paths = json.loads((root / "deploy-manifest.json").read_text(encoding="utf-8"))["files"]
    if not isinstance(paths, list) or not all(isinstance(path, str) for path in paths):
        raise ValueError("Liste publique du manifeste invalide")
    return set(paths)


class Preview(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".woff2": "font/woff2",
        ".json": "application/json",
        ".html": "text/html; charset=utf-8",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def redirect(self, status, target):
        self.send_response(status)
        self.send_header("Location", target)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def send_head(self):
        url = urlsplit(self.path)
        route = unquote(url.path).lstrip("/") or "index.html"
        if route in LEGACY_ROUTES:
            target = LEGACY_ROUTES[route]
            if url.query:
                target += "?" + url.query
            self.redirect(301, target)
            return None
        try:
            allowed = public_paths(ROOT)
        except (OSError, ValueError, KeyError, TypeError):
            self.send_error(503, "Deployment manifest unavailable")
            return None
        if route not in allowed or route.endswith(".php") or route.startswith("."):
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def do_POST(self):
        url = urlsplit(self.path)
        if url.path != "/contact-submit.php":
            self.send_error(404)
            return
        language = parse_qs(url.query).get("lang", ["fr"])[0]
        destination = CONTACT_ROUTES.get(language, "/")
        self.close_connection = True
        self.redirect(303, destination + "?contact_status=error#quoteResult")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8768)
    options = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", options.port), Preview) as server:
        print(f"Mamourart V08 : http://127.0.0.1:{options.port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
