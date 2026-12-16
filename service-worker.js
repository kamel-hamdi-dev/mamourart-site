'use strict';

// Serve the worker last in a release. Every compatible revision gets a new cache.
// Keep existing caches recoverable while this revision verifies and activates its own.
const PNG_BANNER = new URL(self.location.href).searchParams.get("banner") === "png";
const PNG_LOGO = new URL(self.location.href).searchParams.get("logo") === "png";
// The combined historical fallback requests HTML, code and PNG artwork on a
// client that cannot decode WebP. The standard cache keeps the full artwork.
const PNG_ONLY = PNG_BANNER && PNG_LOGO;
const CACHE_NAME = "mamourart-v46-four-studios" + (PNG_BANNER ? "-png" : "") + (PNG_LOGO ? "-logo-png" : "");
const FILES_TO_CACHE = [
  "/", "/index.html", "/en.html", "/legal.html",
  "/ar.html", "/software-studio-ar.html", "/3d-studio-ar.html", "/cinematic-studio-ar.html",
  "/cinematic-portfolio-ar.html", "/projects-ar.html", "/ai-rd-lab-ar.html", "/about-ar.html",
  "/contact-ar.html", "/legal-ar.html", "/portal-ar.html", "/ai-agent-orchestrator-ar.html",
  "/gps-ai-demo-ar.html", "/fret-alerts-demo-ar.html",
  "/mamourart-ar.css", "/fonts/noto-sans-arabic.woff2",
  "/portal.html", "/portal-en.html", "/v05-portal.css", "/v05-portal.js", "/v05-media/diamond-water.webp",
  "/v05-media/diamond-atmosphere.webp",
  "/v06-broadcast.js", "/v06-broadcast.css", "/v06-portal.css", "/v06-portal.js",
  "/v05-media/broadcast-water.webp", "/v05-media/broadcast-atmosphere.webp",
  "/v05-media/broadcast-crystal.webp", "/v05-media/broadcast-crystal-mobile.webp",
  "/v062-chrome.css", "/v062-chrome.js",
  "/v05-media/chrome-home.webp", "/v05-media/chrome-home-mobile.webp",
  "/v05-media/chrome-portal.webp", "/v05-media/chrome-portal-mobile.webp",
  "/v05-media/chrome-studio.webp", "/v05-media/chrome-studio-mobile.webp",
  "/v05-media/chrome-3d.webp", "/v05-media/chrome-3d-mobile.webp",
  "/v05-media/chrome-lab.webp", "/v05-media/chrome-lab-mobile.webp",
  "/v05-media/chrome-editorial.webp", "/v05-media/chrome-editorial-mobile.webp",
  "/v05-media/broadcast-innovation.webp", "/v05-media/broadcast-network.webp", "/v05-media/broadcast-network-mobile.webp",
  "/v05-crystal.js", "/v05-media/crystal-wordmark.webp", "/v05-media/crystal-wordmark-mobile.webp",
  "/v05-media/crystal-liquid.webp", "/v05-media/crystal-liquid-mobile.webp",
  "/software-studio.html", "/software-studio-en.html", "/3d-studio.html", "/3d-studio-en.html",
  "/projets.html", "/projects.html", "/ai-rd-lab.html", "/ai-rd-lab-en.html",
  "/a-propos.html", "/about.html", "/contact.html", "/contact-en.html",
  "/gps-ai-demo.html", "/fret-alerts-demo.html",
  "/ai-agent-orchestrator.html", "/ai-agent-orchestrator-en.html",
  "/cinematic-studio.html", "/cinematic-studio-en.html",
  "/cinematic-portfolio.html", "/cinematic-portfolio-en.html",
  "/v08-studios.css", "/v07-signature.css", "/v07-signature.js", "/v07-cinematic.css",
  "/v05-media/v07-logo.webp", "/v05-media/v07-water.webp", "/v05-media/v07-showreel.webp",
  "/sapphire-liquid-glass-portrait.webp", "/v05.css", "/v05.js", "/v05-studios.css", "/v05-showroom.js", "/v05-liquid.js",
  "/mamourart-nav.css", "/mamourart-nav.js", "/mamourart-logo-180.png", "/mamourart-logo-180.webp",
  "/3d-studio-icons.svg", "/sapphire-process.svg",
  "/v05-media/mamourart-wordmark.webp", "/v05-media/liquid-metal-wide.webp", "/v05-media/sapphire-full.webp",
  "/v05-media/software-landscape.webp", "/v05-media/software-landscape-mobile.webp", "/v05-media/lab-optics.webp", "/v05-media/ai-rd-lab-officiel.webp",
  "/v05-media/software-studio-officiel.webp", "/v05-media/3d-studio-officiel.webp", "/v05-media/cinematic-studio-officiel.webp",
  "/dashboard.webp", "/gps-ai-preview.webp", "/fret-alerts-preview.webp",
  "/manifest.json",
  "/mamourart-v07-30056-192.png", "/mamourart-v07-30056-512.png",
  "/mamourart-v07-30056-maskable-192.png", "/mamourart-v07-30056-maskable-512.png",
  "/icon-192.png", "/icon-512.png", "/favicon.ico", "/apple-touch-icon.png", "/favicon-32x32.png"
].filter(path => !PNG_ONLY || !path.endsWith(".webp"));
function atPublicImagePath(stem, extension) {
  return "/" + stem + "." + extension;
}
// Keep both small header marks, while preserving historical image-variant URLs.
FILES_TO_CACHE.push(
  PNG_BANNER ? "/banner.png" : "/banner.webp",
  ...(PNG_ONLY ? ["/logo.png"] : []),
  ...[
    "sapphire-liquid-glass", "sapphire-liquid-glass-portrait",
    "mamourart-profil-accueil", "mamourart-profil-logiciel", "mamourart-profil-eau"
  ].map(stem => atPublicImagePath(stem, PNG_BANNER || PNG_LOGO ? "png" : "webp"))
);
const PUBLIC_PATHS = new Set(FILES_TO_CACHE.concat([
  "/v05-media/broadcast-network-current.webp",
  "/v05-media/broadcast-innovation-phase.webp",
  "/v05-media/broadcast-crystal-phase.webp", "/v05-media/broadcast-crystal-phase-mobile.webp",
  "/v05-media/broadcast-liquid-phase.webp", "/v05-media/broadcast-liquid-phase-mobile.webp",
  "/v05-media/crystal-wordmark-phase.webp", "/v05-media/crystal-wordmark-phase-mobile.webp",
  "/v05-media/crystal-liquid-phase.webp", "/v05-media/crystal-liquid-phase-mobile.webp",
  "/mamourart-home.css", "/mamourart-home.js", "/mamourart-liquid.css", "/mamourart-liquid.js",
  "/3d-studio.css", "/3d-studio.js", "/3d-studio-lab.svg", "/3d-studio-process.svg", "/3d-studio-sculpture.svg",
  "/sapphire-etude.svg", "/logo.webp", "/logo.png", "/banner.webp", "/banner.png", "/dashboard.png",
  "/sapphire-liquid-glass.webp", "/sapphire-liquid-glass.png",
  "/sapphire-liquid-glass-portrait.webp", "/sapphire-liquid-glass-portrait.png",
  "/mamourart-profil-accueil.webp", "/mamourart-profil-accueil.png",
  "/mamourart-profil-logiciel.webp", "/mamourart-profil-logiciel.png",
  "/mamourart-profil-eau.webp", "/mamourart-profil-eau.png",
  "/favicon-16x16.png", "/favicon-48x48.png", "/favicon-192.png"
]).filter(path => !PNG_ONLY || !path.endsWith(".webp")));
const LEGACY_LAB_ROUTES = new Map([
  ["/innovation.html", "/ai-rd-lab.html"],
  ["/innovation-en.html", "/ai-rd-lab-en.html"],
  ["/innovation-ar.html", "/ai-rd-lab-ar.html"]
]);
const LANGUAGE_VARIANTS = new Set(["/gps-ai-demo.html", "/fret-alerts-demo.html", "/legal.html"]);
const CONTACT_ROUTES = new Set(["/contact.html", "/contact-en.html", "/contact-ar.html"]);
const ENGLISH_ROUTES = new Set(["/en.html", "/portal-en.html", "/software-studio-en.html", "/ai-agent-orchestrator-en.html",
  "/3d-studio-en.html", "/projects.html", "/ai-rd-lab-en.html", "/about.html", "/contact-en.html", "/cinematic-studio-en.html", "/cinematic-portfolio-en.html"]);
function safeQuery(url) {
  if (!url.search) return true;
  const parameters = [...url.searchParams];
  if (parameters.length !== 1) return false;
  const [[name, value]] = parameters;
  return (LANGUAGE_VARIANTS.has(url.pathname) && name === "lang" && ["fr", "en"].includes(value)) ||
    (CONTACT_ROUTES.has(url.pathname) && name === "studio" && value === "3d");
}
function isPublicUrl(url) {
  return url.origin === self.location.origin && !url.username && !url.password &&
    PUBLIC_PATHS.has(url.pathname) && !/\.php(?:\/|$)/i.test(url.pathname) && safeQuery(url);
}
function isCacheableResponse(response, url) {
  // A successful fetch alone does not make a response safe for Cache Storage.
  const networkUrl = new URL(url.href);
  networkUrl.hash = ""; // Fragments are not transmitted in HTTP requests.
  return isPublicUrl(url) && response.url === networkUrl.href && response.status === 200 &&
    response.type === "basic" && !response.redirected && !response.bodyUsed && response.body !== null &&
    !/no-store|private/i.test(response.headers.get("Cache-Control") || "") &&
    !response.headers.get("Vary")?.includes("*");
}
// Public resources have explicit contracts. Read a clone to completion before
// Cache.put; a non-null stream can still be empty, truncated or unreadable.
async function hasValidContent(response, url) {
  if (!isCacheableResponse(response, url)) return false;
  const path = url.pathname;
  const mime = (response.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  const expected = path.endsWith(".webp") ? ["image/webp"] : path.endsWith(".png") ? ["image/png"] :
    path.endsWith(".ico") ? ["image/x-icon", "image/vnd.microsoft.icon"] :
    path.endsWith(".json") ? ["application/json", "application/manifest+json"] :
    path.endsWith(".css") ? ["text/css"] :
    path.endsWith(".js") ? ["text/javascript", "application/javascript"] :
    path.endsWith(".woff2") ? ["font/woff2", "application/font-woff2"] :
    path.endsWith(".svg") ? ["image/svg+xml"] : ["text/html"];
  if (!expected.includes(mime)) return false;
  const raster = mime.startsWith("image/") && mime !== "image/svg+xml";
  const limit = raster ? 2 * 1024 * 1024 : 512 * 1024;
  const reader = response.clone().body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        // A tee's cancellation promise can wait for the original response's
        // consumer. Do not block validation on an unread original branch.
        reader.cancel().catch(() => {});
        return false;
      }
      chunks.push(value);
    }
    if (!size) return false;
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    if (raster) {
      const ascii = (start, end) => String.fromCharCode(...bytes.subarray(start, end));
      if (path.endsWith(".webp") && (size < 12 || ascii(0, 4) !== "RIFF" || ascii(8, 12) !== "WEBP" ||
          new DataView(bytes.buffer).getUint32(4, true) + 8 !== size)) return false;
      if (path.endsWith(".png") && (size < 33 ||
          ![137,80,78,71,13,10,26,10].every((value, i) => bytes[i] === value) ||
          ascii(12, 16) !== "IHDR" || ascii(size - 8, size - 4) !== "IEND")) return false;
      if (path.endsWith(".ico")) {
        if (size < 22 || bytes[0] !== 0 || bytes[1] !== 0 || bytes[2] !== 1 || bytes[3] !== 0) return false;
        const view = new DataView(bytes.buffer), count = view.getUint16(4, true);
        if (!count || 6 + count * 16 > size) return false;
        for (let i = 0; i < count; i++) {
          const entry = 6 + i * 16, length = view.getUint32(entry + 8, true), offset = view.getUint32(entry + 12, true);
          if (!length || offset < 6 + count * 16 || offset + length > size) return false;
        }
      }
      // The real browser decoder catches corrupt payloads beyond magic bytes.
      if (typeof createImageBitmap !== "function" || path.endsWith(".ico")) return true;
      const image = await createImageBitmap(new Blob([bytes], {type: mime}));
      const valid = image.width > 0 && image.height > 0;
      image.close();
      return valid;
    }
    if (path.endsWith(".woff2")) {
      // Check the WOFF2 signature, declared byte length and compressed data bounds.
      if (size < 48) return false;
      const view = new DataView(bytes.buffer);
      return view.getUint32(0) === 0x774f4632 && view.getUint32(8) === size &&
        view.getUint16(12) > 0 && view.getUint16(14) === 0 &&
        view.getUint32(20) > 0 && view.getUint32(20) <= size - 48;
    }
    const content = new TextDecoder("utf-8", {fatal: true}).decode(bytes);
    if (path.endsWith(".json")) {
      const manifest = JSON.parse(content);
      return manifest !== null && typeof manifest === "object" && !Array.isArray(manifest) &&
        typeof manifest.name === "string" && manifest.name.trim().length > 0 &&
        manifest.start_url === "/" && manifest.scope === "/" &&
        Array.isArray(manifest.icons) && manifest.icons.length > 0 &&
        manifest.icons.every(icon => typeof icon.src === "string" &&
          PUBLIC_PATHS.has(icon.src) && icon.type === "image/png");
    }
    // Structural checks for the local Studio assets. Browser and repository
    // tests separately validate the styles, script and SVG markup.
    const trimmed = content.trim();
    if (path.endsWith(".svg")) {
      return /^<svg\b[^>]*\bxmlns=(?:"http:\/\/www\.w3\.org\/2000\/svg"|'http:\/\/www\.w3\.org\/2000\/svg')[^>]*>/i.test(trimmed) &&
        trimmed.endsWith("</svg>");
    }
    if (path.endsWith(".css")) return !trimmed.startsWith("<") && trimmed.includes("{") && trimmed.includes("}");
    if (path.endsWith(".js")) return !trimmed.startsWith("<") && trimmed.length > 10;
    // Structural HTML contract, not an HTML sanitizer or an authenticity check.
    return /^\s*<!doctype html>/i.test(content) && /<html\b[^>]*>/i.test(content) &&
      /<title\b[^>]*>[^<]+<\/title>/i.test(content) && /<body\b[^>]*>/i.test(content) &&
      /<\/body>\s*<\/html>\s*$/i.test(content);
  } catch (_) {
    return false;
  } finally {
    reader.releaseLock();
  }
}
async function discardCandidate(cache) {
  // Some storage failures also break CacheStorage.delete. Remove individual
  // entries as a second, bounded recovery path; never touch an older cache.
  try { if (await caches.delete(CACHE_NAME)) return; } catch (_) {}
  if (cache) {
    try {
      for (const request of await cache.keys()) await cache.delete(request).catch(() => {});
    } catch (_) {}
  }
  try { await caches.delete(CACHE_NAME); } catch (_) {}
}
async function verifyCandidate(cache) {
  const keys = await cache.keys();
  const expected = new Set(FILES_TO_CACHE.map(path => new URL(path, self.location.origin).href));
  if (keys.length !== expected.size || keys.some(key => !expected.has(key.url))) {
    throw new Error("Incomplete precache candidate");
  }
  for (const href of expected) {
    const stored = await cache.match(href);
    if (!stored || !await hasValidContent(stored, new URL(href))) {
      throw new Error("Invalid stored precache response");
    }
  }
}
async function installPrecache() {
  // The new cache is private to this version until every required entry passes.
  let cache;
  const candidates = [];
  try {
    cache = await caches.open(CACHE_NAME);
    for (const request of await cache.keys()) await cache.delete(request);
    if ((await cache.keys()).length) throw new Error("Candidate cleanup incomplete");
    for (let offset = 0; offset < FILES_TO_CACHE.length; offset += 4) {
      // Bound the network and validation work before writing any entry.
      const batch = await Promise.allSettled(FILES_TO_CACHE.slice(offset, offset + 4).map(async path => {
        const url = new URL(path, self.location.origin);
        if (!path.startsWith("/") || path.startsWith("//") || !isPublicUrl(url) || url.search || url.hash) {
          throw new Error("Invalid precache route");
        }
        const response = await fetch(url.href, { cache: "no-cache", credentials: "same-origin", redirect: "error" });
        if (!await hasValidContent(response, url)) {
          response.body?.cancel().catch(() => {});
          throw new Error("Unreadable precache response for " + path);
        }
        return [url.href, response];
      }));
      for (const result of batch) if (result.status === "fulfilled") candidates.push(result.value);
      const failure = batch.find(result => result.status === "rejected");
      if (failure) throw failure.reason;
    }
    for (const [url, response] of candidates) await cache.put(url, response);
    await verifyCandidate(cache);
  } catch (error) {
    for (const [, response] of candidates) {
      if (!response.bodyUsed) response.body?.cancel().catch(() => {});
    }
    await discardCandidate(cache);
    throw error;
  }
  await self.skipWaiting();
}
self.addEventListener("install", event => {
  event.waitUntil(installPrecache());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    // Keep predecessor caches during adoption and use only this version for replies.
    await verifyCandidate(await caches.open(CACHE_NAME));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.headers.has("Range")) return;
  const labRoute = LEGACY_LAB_ROUTES.get(url.pathname);
  if (labRoute && request.mode === "navigate") {
    url.pathname = labRoute;
    event.respondWith(Response.redirect(url.href, 301));
    return;
  }
  // PHP, contact result parameters and non-public requests pass through unmodified.
  const isPublic = isPublicUrl(url);
  if (!isPublic && !(request.mode === "navigate" && /\.html$/.test(url.pathname))) return;
  if (!safeQuery(url)) return;
  const key = url.origin + url.pathname;
  const response = fetch(request, { cache: "no-cache" }).then(value => {
    const copy = isPublic && isCacheableResponse(value, url) ? value.clone() : null;
    return { value, copy };
  });
  event.waitUntil(response.then(async ({ copy }) => {
    if (copy && await hasValidContent(copy, url)) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(key, copy);
    }
  }).catch(() => {}));
  event.respondWith(response.then(({ value }) => value).catch(async () => {
    const cached = await caches.match(key, { cacheName: CACHE_NAME }).catch(() => undefined);
    if (cached) return cached;
    if (request.mode !== "navigate") return Response.error();
    const arabic = url.pathname === "/ar.html" || url.pathname.endsWith("-ar.html");
    const english = ENGLISH_ROUTES.has(url.pathname) || url.searchParams.get("lang") === "en";
    return new Response(arabic
      ? '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>غير متصل — Mamourart</title><h1>هذه الصفحة غير متاحة دون اتصال</h1><p>أعد الاتصال بالإنترنت ثم حاول مجددًا.</p><a href="/ar.html">الصفحة الرئيسية</a></html>'
      : english
      ? '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Offline — Mamourart</title><h1>This page is unavailable offline</h1><p>Reconnect and try again.</p><a href="/en.html">Home</a></html>'
      : '<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width"><title>Hors ligne — Mamourart</title><h1>Cette page est indisponible hors ligne</h1><p>Reconnectez-vous puis réessayez.</p><a href="/index.html">Accueil</a></html>',
      {status: 503, headers: {"Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store"}});
  }));
});
