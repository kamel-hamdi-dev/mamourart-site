'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const V43 = '4c6597aa45746cafab34c5ebf512389d7fa32aa8';
const OUTPUT = process.env.MAMOURART_BROWSER_OUTPUT;
const ARABIC_PAGES = [
  'ar.html', 'software-studio-ar.html', '3d-studio-ar.html', 'cinematic-studio-ar.html',
  'cinematic-portfolio-ar.html', 'projects-ar.html', 'innovation-ar.html', 'about-ar.html',
  'contact-ar.html', 'legal-ar.html', 'ai-agent-orchestrator-ar.html',
  'gps-ai-demo-ar.html', 'fret-alerts-demo-ar.html',
];
const VIEWPORTS = [
  { width: 1366, height: 768 }, { width: 768, height: 1024 },
  { width: 390, height: 844 }, { width: 320, height: 700 },
];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4',
  '.webm': 'video/webm', '.vtt': 'text/vtt',
};
const version43 = new Map(
  ['index.html', 'service-worker.js'].map(file => [
    file,
    execFileSync('git', ['show', V43 + ':' + file], { cwd: ROOT }),
  ])
);
const report = { layouts: [], passes: [], failures: [], captures: [] };
let store = 'v43';
let unavailable = false;
let contactStatus = 'sent';
const contactPosts = [];

const server = http.createServer(async (request, response) => {
  if (unavailable) {
    request.socket.destroy();
    return;
  }
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/contact-submit.php') {
    if (request.method !== 'POST' || url.searchParams.get('lang') !== 'ar') {
      response.writeHead(400).end();
      return;
    }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    contactPosts.push(Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString('utf8'))));
    response.writeHead(303, {
      Location: '/contact-ar.html?contact_status=' + contactStatus + '#quoteResult',
      'Cache-Control': 'no-store',
    }).end();
    return;
  }
  const route = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  const file = path.resolve(ROOT, route);
  if (!file.startsWith(ROOT + path.sep)) {
    response.writeHead(403).end();
    return;
  }
  try {
    const body = (store === 'v43' && version43.get(route)) || await fs.readFile(file);
    const headers = {
      'Content-Type': TYPES[path.extname(route)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    };
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || '');
    if (range) {
      const first = Number(range[1]);
      const last = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
      if (first > last) {
        response.writeHead(416, { 'Content-Range': 'bytes */' + body.length }).end();
        return;
      }
      response.writeHead(206, {
        ...headers,
        'Accept-Ranges': 'bytes',
        'Content-Range': 'bytes ' + first + '-' + last + '/' + body.length,
        'Content-Length': last - first + 1,
      }).end(body.subarray(first, last + 1));
      return;
    }
    response.writeHead(200, {
      ...headers, 'Content-Length': body.length, 'Accept-Ranges': 'bytes',
    }).end(body);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
});

async function check(label, procedure) {
  try {
    await procedure();
    report.passes.push(label);
  } catch (error) {
    report.failures.push({ label, message: error.message });
    console.error(label + ': ' + error.message);
  }
}

async function assertFont(page) {
  assert.equal(await page.evaluate(async () => {
    const faces = await document.fonts.load('600 18px "Noto Sans Arabic"', 'العربية');
    return faces.some(face => face.status === 'loaded' && face.family.includes('Noto Sans Arabic'));
  }), true, 'the local Arabic font did not load');
}

async function inspectLayout(page, route, viewport) {
  assert.equal(await page.locator('html').getAttribute('lang'), 'ar');
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  const layout = await page.evaluate(() => {
    const root = document.documentElement;
    const elements = [...document.querySelectorAll('.v05-studio-panel')].map(element => {
      const rect = element.getBoundingClientRect();
      return {
        left: Math.round(rect.left), top: Math.round(rect.top),
        width: Math.round(rect.width), bottom: Math.round(rect.bottom),
      };
    });
    const mainHeading = document.querySelector('h1');
    return {
      client: root.clientWidth,
      scroll: Math.max(root.scrollWidth, document.body.scrollWidth),
      heading: mainHeading?.innerText.trim(),
      studios: elements,
    };
  });
  report.layouts.push({ route, ...viewport, client: layout.client, scroll: layout.scroll });
  assert.match(layout.heading || '', /\p{L}/u);
  assert.ok(layout.scroll <= layout.client + 1, 'horizontal overflow ' + layout.scroll + ' > ' + layout.client);
  const links = page.locator('.v05-languages:visible a, .mam-nav-languages:visible a');
  assert.deepEqual(await links.evaluateAll(items => items.map(item => item.hreflang)), ['fr', 'en', 'ar']);
  assert.equal(await links.last().getAttribute('aria-current'), 'page');
  if (viewport.width < 981) {
    const toggle = page.locator('.v05-mobile-nav summary:visible, .mam-nav-toggle:visible').first();
    const menu = page.locator('.v05-mobile-nav nav, .mam-nav-links').first();
    if (await toggle.isVisible()) {
      await toggle.click();
      await menu.waitFor({ state: 'visible' });
      const box = await menu.boundingBox();
      assert.ok(box.x >= -1 && box.x + box.width <= viewport.width + 1, 'mobile menu is outside the viewport');
      await page.keyboard.press('Escape');
      await menu.waitFor({ state: 'hidden' });
      assert.equal(await toggle.evaluate(node => node === document.activeElement), true);
    }
  }
  if (route === 'ar.html') {
    await assertFont(page);
    assert.equal(layout.heading, 'من البرمجيات إلى المادة، ومن المادة إلى الصورة');
    assert.equal(layout.studios.length, 3);
    if ([1366, 390, 320].includes(viewport.width)) {
      assert.ok(layout.studios.every(rect => rect.top >= 0 && rect.bottom <= viewport.height),
        'three full studio cards must be visible above the fold: ' + JSON.stringify(layout.studios));
      assert.ok(Math.max(...layout.studios.map(rect => rect.width)) -
        Math.min(...layout.studios.map(rect => rect.width)) <= 1, 'studio card widths must be equal');
    }
    if (viewport.width === 1366) {
      assert.ok(layout.studios[0].left > layout.studios[1].left && layout.studios[1].left > layout.studios[2].left,
        'desktop cards must follow right-to-left reading order');
    }
    if (OUTPUT && viewport.width !== 768) {
      await page.evaluate(() => document.activeElement?.blur());
      const capture = 'accueil-ar-' + viewport.width + 'x' + viewport.height + '.png';
      await page.screenshot({ path: path.join(OUTPUT, capture) });
      report.captures.push(capture);
    }
  }
}

async function verifySwitch(page, language, finalPath) {
  const selector = '.v05-languages a, .mam-nav-languages a';
  const link = page.locator(selector).filter({ hasText: new RegExp('^' + language.toUpperCase() + '$') });
  await link.click();
  await page.waitForURL(url => url.pathname + url.search === finalPath);
  await page.waitForFunction(value => document.documentElement.lang === value, language);
  assert.equal(await page.evaluate(() => localStorage.getItem('mamourart-language')), language);
}

async function verifyContact(page, base) {
  await page.goto(base + '/contact-ar.html');
  await page.locator('.quote-form [type="submit"]').click();
  const invalid = page.locator('.quote-form [name="name"]');
  assert.equal(await invalid.evaluate(element => element.validity.valueMissing &&
    element === document.activeElement), true, 'an empty required field must block posting');
  assert.equal(contactPosts.length, 0);
  assert.equal(await page.locator('#quoteResult').isVisible(), false);

  for (const [status, message] of [['sent', /تم إرسال طلبك/], ['error', /تعذّر إرسال طلبك/]]) {
    contactStatus = status;
    await page.goto(base + '/contact-ar.html');
    const form = page.locator('.quote-form');
    await form.locator('[name="name"]').fill('اختبار محلي');
    await form.locator('[name="email"]').fill('example@example.invalid');
    await form.locator('[name="service"]').selectOption('software');
    await form.locator('[name="details"]').fill('هذه رسالة محلية لاختبار الواجهة فقط.');
    await form.locator('[name="privacy_ack"]').check();
    await form.locator('[type="submit"]').click();
    await page.waitForURL(url => url.pathname === '/contact-ar.html' &&
      url.searchParams.get('contact_status') === status && url.hash === '#quoteResult');
    const result = page.locator('#quoteResult');
    await result.waitFor({ state: 'visible' });
    assert.match(await result.innerText(), message);
    await page.waitForFunction(() => document.activeElement.id === 'quoteResult');
  }
  assert.equal(contactPosts.length, 2);
  assert.ok(contactPosts.every(post => post.name === 'اختبار محلي' &&
    post.privacy_ack === 'yes' && !post.website && post.service === 'software'));
}

async function run() {
  if (OUTPUT) await fs.mkdir(OUTPUT, { recursive: true });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.MAMOURART_CHROME });
  report.chromium = browser.version();
  try {
    const context = await browser.newContext({ viewport: VIEWPORTS[0], locale: 'ar-TN' });
    const page = await context.newPage();
    page.setDefaultTimeout(4500);

    await check('V43 installation and V44 Arabic activation', async () => {
      await page.goto(base);
      await page.evaluate(() => navigator.serviceWorker.register('/service-worker.js', { updateViaCache: 'none' }));
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 35000 });
      assert.deepEqual(await page.evaluate(() => caches.keys()), ['mamourart-v43']);
      store = 'v44';
      await page.evaluate(() => new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('V44 did not claim the page')), 35000);
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          clearTimeout(timeout);
          resolve();
        }, { once: true });
        navigator.serviceWorker.getRegistration().then(registration => registration.update()).catch(reject);
      }));
      const cacheState = await page.evaluate(async () => {
        const keys = await caches.keys();
        const active = await caches.open('mamourart-v44-ar');
        return { keys, urls: (await active.keys()).map(key => new URL(key.url).pathname) };
      });
      assert.ok(cacheState.keys.includes('mamourart-v43') && cacheState.keys.includes('mamourart-v44-ar'));
      for (const route of [...ARABIC_PAGES, 'fonts/noto-sans-arabic.woff2', 'portal-ar.html']) {
        assert.ok(cacheState.urls.includes('/' + route), 'not cached: /' + route);
      }
      report.cache = { ...cacheState, entryCount: cacheState.urls.length };
    });
    store = 'v44';

    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      for (const route of ARABIC_PAGES) {
        await check(route + ' ' + viewport.width + ' × ' + viewport.height, async () => {
          assert.equal((await page.goto(base + '/' + route)).status(), 200);
          await page.evaluate(() => document.fonts.ready);
          await inspectLayout(page, route, viewport);
        });
      }
    }

    await page.setViewportSize(VIEWPORTS[0]);
    await check('FR / EN / AR navigation and stored language, direct home preserved', async () => {
      await page.goto(base + '/ar.html');
      await verifySwitch(page, 'en', '/en.html');
      await verifySwitch(page, 'fr', '/index.html');
      await verifySwitch(page, 'ar', '/ar.html');
      await page.goto(base);
      assert.equal(new URL(page.url()).pathname, '/');
      assert.equal(await page.locator('html').getAttribute('lang'), 'fr');
      assert.equal(await page.evaluate(() => localStorage.getItem('mamourart-language')), 'ar');
      await page.goto(base + '/innovation-ar.html');
      await verifySwitch(page, 'fr', '/innovation.html');
      await verifySwitch(page, 'en', '/innovation-en.html');
      await verifySwitch(page, 'ar', '/innovation-ar.html');
      await page.goto(base + '/legal-ar.html#privacy-ar');
      await verifySwitch(page, 'en', '/legal.html?lang=en');
      await verifySwitch(page, 'fr', '/legal.html?lang=fr');
      await verifySwitch(page, 'ar', '/legal-ar.html');
    });
    await check('contact form Arabic success and error via simulated local POST', () => verifyContact(page, base));
    await check('existing home animation preference and media', async () => {
      await page.evaluate(() => {
        sessionStorage.removeItem('mamourart-v07-signature-seen');
        localStorage.setItem('mamourart-liquid-quality', 'standard');
        localStorage.removeItem('mamourart-motion');
      });
      await page.goto(base + '/ar.html');
      await page.waitForFunction(() => document.documentElement.dataset.liquidMotion === 'on');
      const video = page.locator('.v07-emblem video');
      await page.waitForFunction(() => document.querySelector('.v07-emblem video').readyState >= 2);
      assert.match(await video.evaluate(element => element.currentSrc), /v07-logo\.mp4$/);
      const toggle = page.locator('[data-motion-toggle]');
      await toggle.click();
      await page.waitForFunction(() => document.documentElement.dataset.liquidMotion === 'off');
      await toggle.click();
      await page.waitForFunction(() => document.documentElement.dataset.liquidMotion === 'on');
    });
    await check('offline navigation and cached font, demo and privacy', async () => {
      unavailable = true;
      await context.setOffline(true);
      for (const route of ARABIC_PAGES) {
        const response = await page.goto(base + '/' + route);
        assert.equal(response.status(), 200, route);
        assert.equal(response.fromServiceWorker(), true, route);
      }
      await page.goto(base + '/ar.html');
      await assertFont(page);
      assert.equal(await page.evaluate(async () => {
        const font = await fetch('/fonts/noto-sans-arabic.woff2', { cache: 'reload' });
        return font.ok && font.headers.get('Content-Type');
      }), 'font/woff2');
      await page.locator('#studios a').first().click();
      await page.waitForURL('**/software-studio-ar.html');
      await page.goto(base + '/contact-ar.html?studio=3d');
      assert.equal(await page.locator('[name="service"]').inputValue(), 'other');
      await page.locator('.quote-privacy a').click();
      await page.waitForURL('**/legal-ar.html#privacy-ar');
      assert.match(await page.locator('#privacy-ar').innerText(), /الخصوصية/);
      await page.goto(base + '/portal-ar.html');
      await page.waitForURL('**/cinematic-portfolio-ar.html#living-water-e3');
      await page.goto(base + '/ai-agent-orchestrator-ar.html');
      await page.locator('[data-decision="go"]').click();
      assert.match(await page.locator('#demo-result').innerText(), /موافق/);
      const fallback = await page.goto(base + '/nonexistent-ar.html');
      assert.equal(fallback.status(), 503);
      assert.equal(await page.locator('html').getAttribute('lang'), 'ar');
      assert.equal(fallback.fromServiceWorker(), true);
    });
  } finally {
    await browser.close();
    server.close();
    if (OUTPUT) await fs.writeFile(path.join(OUTPUT, 'verification-chromium-arabe.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify({ passed: report.passes.length, failed: report.failures.length, captures: report.captures }));
    if (report.failures.length) process.exitCode = 1;
  }
}

run().catch(error => {
  console.error(error);
  server.close();
  process.exitCode = 1;
});
