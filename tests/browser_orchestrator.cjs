// Local Chromium checks: no install, deployment or real operation.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {EXPECTED, assertDecision, assertNetworkAnnotation} = require('./orchestrator_contract.cjs');
const ROOT = path.resolve(__dirname, '..');
const PAGES = ['ai-agent-orchestrator.html', 'ai-agent-orchestrator-en.html'];
const WIDTHS = [320,390,700,701,720,768,1000,1001,1024,1440];
const language = name => name.includes('-en') ? 'en' : 'fr';
const alternateLanguage = '.mam-nav-languages a:not([aria-current="page"])';
const architectureLink = '.mam-nav-subnav a[href="#architecture"]';
const studioCard = '#orchestrateur.v05-case';
const studioConcept = studioCard + ' a.v05-link';
const screenshots = process.env.MAAO_ARTIFACTS;
let mode = 'normal';
const serverRequests = [], checks = [], failures = [];

async function recordChecks(label, verify) {
  try { await verify(); }
  catch (error) { failures.push(label + ': ' + error.message); }
}
function testInlineMutation(body, change) {
  const document = body.toString('utf8');
  const script = document.match(/<script>([\s\S]*?)<\/script>/u);
  assert.ok(script, 'The fixture contains the reviewed inline script');
  const changed = change(script[1]);
  assert.notEqual(changed, script[1], 'The intended mutation must be applied');
  const cspHash = source => 'sha256-' + createHash('sha256').update(source.replace(/\r\n?/g, '\n')).digest('base64');
  const previous = cspHash(script[1]);
  assert.ok(document.includes(previous), 'The production CSP names the original script');
  // Sign only the mutated fixture text. Keep every other CSP directive.
  return Buffer.from(document.replace(script[0], () => '<script>' + changed + '</script>').replace(previous, cspHash(changed)));
}

const server = http.createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  serverRequests.push({path:pathname, method:request.method});
  const file = path.resolve(ROOT, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(ROOT + path.sep)) { response.writeHead(403).end(); return; }
  try {
    let body = await fs.readFile(file);
    // Faults exist in test responses only. Production source files are untouched.
    if (mode === 'wrong-go' && PAGES.includes(path.basename(file))) {
      body = testInlineMutation(body, script => script.replace(/"go": "[^"]+"/, '"go": "NO-GO M-03"'));
    }
    if (mode === 'overflow' && PAGES.includes(path.basename(file))) {
      body = Buffer.from(body.toString().replace('</head>', '<style>.network .node small{white-space:nowrap;font-size:40px}</style></head>'));
    }
    if (mode === 'caught-fetch' && PAGES.includes(path.basename(file))) {
      body = testInlineMutation(body, script => script.replace("button.addEventListener('click', () => {",
        "button.addEventListener('click', async () => { try { await fetch ('https://example.invalid/audit-caught-fetch'); } catch (_) {}"));
    }
    if (mode === 'stale-annotation' && PAGES.includes(path.basename(file))) {
      const text = body.toString();
      const french = 'TOPOLOGIE CONCEPTUELLE · CONTRÔLE HUMAIN';
      const english = 'CONCEPT TOPOLOGY · HUMAN OVERSIGHT';
      const mutant = language(path.basename(file)) === 'fr' ? text.replace(french, english) : text.replace(english, french);
      assert.notEqual(mutant, text, 'The annotation mutation must really be applied');
      body = Buffer.from(mutant);
    }
    if (mode.startsWith('png') && pathname === '/service-worker.js') {
      body = Buffer.from("const nativeDecoder = createImageBitmap; self.createImageBitmap = blob => blob.type === 'image/webp' ? Promise.reject(new Error('Test: WebP unavailable')) : nativeDecoder(blob);\n" + body.toString());
    }
    const type = {'.html':'text/html; charset=utf-8', '.js':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml',
      '.json':'application/json', '.png':'image/png', '.webp':'image/webp', '.ico':'image/x-icon',
      '.mp4':'video/mp4', '.webm':'video/webm'}[path.extname(file)] || 'application/octet-stream';
    response.writeHead(200, {'Content-Type':type, 'Cache-Control':'no-cache'}).end(body);
  } catch (_) { response.writeHead(404).end(); }
});

async function assertInternalGeometry(page) {
  const overflows = await page.locator('.network .node, .network .node strong, .network .node small, .branch-node, .governance-steps li').evaluateAll(elements => elements.flatMap(element => {
    const parent = element.getBoundingClientRect();
    const overflow = element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1;
    const textChildren = [...element.children].filter(child => child instanceof HTMLElement);
    const outside = textChildren.some(child => {
      const box = child.getBoundingClientRect();
      return box.left < parent.left - 1 || box.right > parent.right + 1 || box.top < parent.top - 1 || box.bottom > parent.bottom + 1;
    });
    return overflow || outside ? [{text:element.innerText, width:element.clientWidth, scroll:element.scrollWidth, height:element.clientHeight, scrollHeight:element.scrollHeight}] : [];
  }));
  assert.deepEqual(overflows, [], 'Internal diagram overflow');
}

async function assertNetworkLanguage(page, lang) {
  assert.equal(await page.locator('html').getAttribute('lang'), lang);
  assert.equal(await page.locator('.network-annotation').count(), 1);
  assertNetworkAnnotation(await page.locator('.network-annotation').textContent(), lang);
}

(async () => {
  const workerSource = await fs.readFile(path.join(ROOT, 'service-worker.js'), 'utf8');
  const cacheVersion = workerSource.match(/CACHE_NAME\s*=\s*"(mamourart-v\d+(?:-ar)?)"/)[1];
  const publicNames = new Set(JSON.parse(await fs.readFile(path.join(ROOT,'deploy-manifest.json'),'utf8')).files.map(name => '/' + name));
  publicNames.add('/');
  await new Promise((resolve,reject) => { server.once('error',reject);server.listen(0,'127.0.0.1',resolve); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({headless:true, executablePath:process.env.MAAO_CHROMIUM || '/usr/bin/chromium'});
  async function monitoredContext(options = {}) {
    const context = await browser.newContext(options);
    const unexpected = [], errors = [];
    context.on('request', request => {
      const url = new URL(request.url());
      if (url.origin !== origin || request.method() !== 'GET' || !publicNames.has(url.pathname)) {
        unexpected.push(request.method() + ' ' + request.url());
      }
    });
    context.on('page', page => page.on('pageerror', error => {
      // Chromium can cancel the cross-document transition before application
      // scripts run. Keep all other errors in the browser regression report.
      if (error.name === 'InvalidStateError' &&
          error.message === 'Transition was aborted because of invalid state. ViewTransition opt-in disabled' && !error.stack) {
        console.log('Chromium cancelled the optional native view transition.');
        return;
      }
      errors.push(error.message);
    }));
    await context.exposeBinding('__maaoTestCspAttempt', (_, uri) => {
      unexpected.push('CSP blocked ' + uri);
    });
    await context.addInitScript(() => document.addEventListener('securitypolicyviolation', event => {
      if (event.effectiveDirective === 'connect-src') window.__maaoTestCspAttempt(event.blockedURI);
    }));
    await context.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      return url.origin === origin && request.method() === 'GET' && publicNames.has(url.pathname) ? route.continue() : route.abort();
    });
    context.verify = () => {
      assert.deepEqual(unexpected, [], 'Unapproved request');
      assert.deepEqual(errors, [], 'No JavaScript errors');
    };
    context.hadUnexpectedRequest = () => unexpected.length > 0;
    return context;
  }
  try {
    const context = await monitoredContext({serviceWorkers:'block',reducedMotion:'reduce'});
    const page = await context.newPage();
    for (const name of PAGES) {
      console.log('Responsive FR/EN:',name);
      for (const width of WIDTHS) {
        await page.setViewportSize({width,height:900});
        await page.goto(origin+'/'+name);
        assert.equal(await page.locator('html').getAttribute('lang'),language(name));
        await assertNetworkLanguage(page,language(name));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name+' document overflow at '+width);
        await assertInternalGeometry(page);
        assert.equal(await page.locator('h1').count(),1);
        assert.equal(await page.locator('table tbody tr').count(),4);
        assert.equal(await page.locator('.metrics > *').count(),4);
        assert.ok(await page.locator('.table-wrap').evaluate(element => element.clientWidth >= element.closest('.dash-main').clientWidth-60));
        assert.match(
          await page.locator('.modes .dark').evaluate(e=>getComputedStyle(e).backgroundImage),
          /^linear-gradient\(/,
          'Demo modes retain a smoked-glass panel over the dark background',
        );
        assert.equal(await page.evaluate(()=>document.getAnimations().length),0,'Reduced motion');
        for (const decision of ['go','no-go','reset']) {
          await page.locator(`[data-decision="${decision}"]`).click();
          assertDecision(await page.locator('#demo-result').textContent(),language(name),decision);
        }
        assert.match(await page.locator('tbody tr').nth(2).textContent(),/À valider|Pending approval/);
        assert.match(await page.locator('tbody tr').nth(3).textContent(),/NO-GO/);
        if (screenshots && [390,1440].includes(width)) {
          await page.screenshot({path:path.join(screenshots,`maao21-${name}-${width}.png`),fullPage:true});
        }
        checks.push(name+' '+width+'px: internal geometry, exact decisions PASS');
      }
      await page.goto(origin+'/'+name);
      await page.keyboard.press('Tab');
      assert.equal(await page.locator(':focus').getAttribute('href'),'#main');
      await page.keyboard.press('Enter');
      await page.locator('[data-decision="go"]').focus();
      await page.keyboard.press('Enter');
      assertDecision(await page.locator('#demo-result').textContent(),language(name),'go');
      await page.locator('[data-decision="no-go"]').focus();
      await page.keyboard.press('Space');
      assertDecision(await page.locator('#demo-result').textContent(),language(name),'no-go');
      await page.locator(alternateLanguage).click();
      assert.ok(page.url().endsWith('/'+PAGES.find(other=>other!==name)));
      await page.setViewportSize({width:390,height:900});
      await page.goto(origin+'/'+name);
      const toggle = page.locator('.mam-nav-toggle');
      await toggle.focus();
      await page.keyboard.press('Enter');
      assert.equal(await toggle.getAttribute('aria-expanded'),'true');
      await page.locator('.mam-nav-links a').first().focus();
      await page.keyboard.press('Escape');
      assert.equal(await toggle.getAttribute('aria-expanded'),'false');
      assert.ok(await toggle.evaluate(node=>document.activeElement===node));
      await page.locator(architectureLink).focus();
      await page.keyboard.press('Enter');
      assert.equal(new URL(page.url()).hash,'#architecture');
    }
    for (const [home,expected] of [['software-studio.html',PAGES[0]],['software-studio-en.html',PAGES[1]],['software-studio.html?lang=en',PAGES[0]],['software-studio-en.html?lang=fr',PAGES[1]]]) {
      await page.goto(origin+'/'+home);
      const initialLanguage=language(expected);
      assert.equal(await page.locator('html').getAttribute('lang'),initialLanguage);
      assert.equal(await page.locator(studioConcept).getAttribute('href'),expected);
      // Languages now use separate documents. Exercise actual navigation and
      // confirm that both the active language and the localized project follow it.
      for (const active of [initialLanguage==='fr'?'en':'fr', initialLanguage]) {
        await page.locator('.v05-languages a[hreflang="'+active+'"]').click();
        assert.equal(await page.locator('html').getAttribute('lang'),active);
        assert.equal(await page.locator(studioConcept).getAttribute('href'),active==='fr'?PAGES[0]:PAGES[1]);
      }
      for (const width of WIDTHS) {
        await page.setViewportSize({width,height:900});
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Homepage overflow '+home+' '+width);
      }
      assert.equal(await page.locator(studioCard + ' .v05-case-media img').count(),1);
      if (screenshots && !home.includes('?')) {
        await page.locator(studioCard).screenshot({path:path.join(screenshots,`maao21-card-${home}.png`)});
      }
      await page.locator(studioConcept).click();
      assert.ok(page.url().endsWith('/'+expected));
      await assertNetworkLanguage(page,initialLanguage);
    }
    await recordChecks('Navigation entre les studios et Orchestrator', context.verify);
    await context.close();
    const nojs = await monitoredContext({javaScriptEnabled:false,viewport:{width:390,height:900}});
    for (const name of PAGES) {
      const p=await nojs.newPage();await p.goto(origin+'/'+name);
      assert.equal(await p.locator('table tbody tr').count(),4);
      assert.ok(await p.locator('.mam-nav-links').isVisible());
      await p.locator(architectureLink).click();
      assert.equal(new URL(p.url()).hash,'#architecture');
      // Test the language link from a fresh document, independently of an
      // in-progress native smooth scroll caused by the preceding anchor.
      await p.goto(origin+'/'+name);
      await p.locator(alternateLanguage).click();
      assert.ok(p.url().endsWith('/'+PAGES.find(other=>other!==name)));
      await p.close();
    }
    await recordChecks('Navigation sans JavaScript', nojs.verify);
    await nojs.close();
    // True direct visits: fresh contexts for each page and decoder condition.
    for (const scenario of ['webp','png-image','png-bitmap']) {
      mode=scenario==='webp'?'normal':scenario;
      for (const name of PAGES) {
        console.log('PWA direct:',scenario,name);
        const c=await monitoredContext();
        await recordChecks('PWA ' + scenario + ' ' + name, async () => {
        if (scenario==='png-image') await c.addInitScript(()=>{
          const native=HTMLImageElement.prototype.decode;
          HTMLImageElement.prototype.decode=function(){return this.src.endsWith('.webp')?Promise.reject(Error('Test: WebP image decoder unavailable')):native.call(this);};
        });
        if (scenario==='png-bitmap') await c.addInitScript(()=>{
          const native=createImageBitmap;
          window.createImageBitmap=source=>source instanceof HTMLImageElement&&source.src.endsWith('.webp')?Promise.reject(Error('Test: WebP bitmap decoder unavailable')):native(source);
        });
        const p=await c.newPage();await p.goto(origin+'/'+name);
        const installed=await p.evaluate(()=>Promise.race([window.mamourartOfflineReady,new Promise(resolve=>setTimeout(()=>resolve('timeout'),15000))]));
        assert.equal(installed,true,'PWA installation: '+scenario+' '+name);
        await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
        const evidence=await p.evaluate(async()=>({script:(await navigator.serviceWorker.getRegistration()).active.scriptURL,
          caches:await Promise.all((await caches.keys()).map(async name=>({name,paths:(await (await caches.open(name)).keys()).map(request=>new URL(request.url).pathname)})))}));
        const cacheName=cacheVersion+(scenario==='webp'?'':'-png-logo-png');
        assert.equal(evidence.caches.length,1);
        assert.equal(evidence.caches[0].name,cacheName);
        const format=scenario==='webp'?'webp':'png';
        for(const stem of ['banner', scenario === 'webp' ? 'mamourart-logo-180' : 'logo']) {
          const asset = '/'+stem+'.'+format;
          assert.ok(evidence.caches[0].paths.includes(asset), 'Expected offline image '+asset);
        }
        if(scenario!=='webp'){
          assert.ok(evidence.script.endsWith('?banner=png&logo=png'));
          assert.ok(!evidence.caches[0].paths.some(p=>p.endsWith('.webp')),'PNG cache must need no WebP decoder');
        } else assert.ok(evidence.script.endsWith('/service-worker.js'));
        await c.setOffline(true);
        for(const target of PAGES){
          await p.goto(origin+'/'+target);assert.equal(await p.locator('html').getAttribute('lang'),language(target));
          assert.equal(await p.locator('tbody tr').count(),4);
          await p.locator('[data-decision="go"]').click();assertDecision(await p.locator('#demo-result').textContent(),language(target),'go');
        }
        c.verify();
        checks.push('PWA direct '+name+' '+scenario+': install, selected formats, offline FR/EN PASS');
        });
        await c.close();
      }
    }
    for (const name of PAGES) {
      mode='caught-fetch';
      const c=await monitoredContext({serviceWorkers:'block'}),p=await c.newPage();
      await p.goto(origin+'/'+name);
      await p.locator('[data-decision="go"]').click();
      await p.waitForFunction(text=>document.getElementById('demo-result').textContent===text,EXPECTED[language(name)].go);
      assertDecision(await p.locator('#demo-result').textContent(),language(name),'go');
      for (let attempt=0; attempt<20 && !c.hadUnexpectedRequest(); attempt++) await p.waitForTimeout(20);
      assert.throws(()=>c.verify(),/Unapproved request/,'A caught fetch must remain recorded');
      await c.close();
      checks.push('NEGATIVE '+name+': try/catch fetch correctly REJECTED despite a valid GO result');
    }
    for (const name of PAGES) {
      mode='stale-annotation';
      const c=await monitoredContext({serviceWorkers:'block',reducedMotion:'reduce'}),p=await c.newPage();
      await p.goto(origin+'/'+name);
      await assert.rejects(()=>assertNetworkLanguage(p,language(name)),/Network annotation/);
      c.verify();await c.close();
      checks.push('NEGATIVE '+name+': annotation from the other language correctly REJECTED');
    }
    mode='normal';
    // Negative checks exercise the SAME assertion functions as the positive suite.
    for(const name of PAGES){
      const c=await monitoredContext({serviceWorkers:'block',reducedMotion:'reduce'}),p=await c.newPage();
      mode='wrong-go';await p.goto(origin+'/'+name);await p.locator('[data-decision="go"]').click();
      assert.throws(()=>assertDecision('NO-GO M-03',language(name),'go'),/Exact go decision/);
      const actual=await p.locator('#demo-result').textContent();assert.equal(actual,'NO-GO M-03');
      assert.throws(()=>assertDecision(actual,language(name),'go'),/Exact go decision/);
      mode='overflow';await p.setViewportSize({width:701,height:900});await p.goto(origin+'/'+name);
      await assert.rejects(()=>assertInternalGeometry(p),/Internal diagram overflow/);
      c.verify();await c.close();
      checks.push('NEGATIVE '+name+': wrong GO and injected internal overflow correctly REJECTED');
    }
    mode='normal';
    const negative=await monitoredContext({serviceWorkers:'block'}),p=await negative.newPage();
    await p.goto(origin+'/'+PAGES[0]);
    await p.evaluate(()=>fetch('https://example.invalid/audit-probe').catch(()=>{}));
    for (let attempt=0; attempt<20 && !negative.hadUnexpectedRequest(); attempt++) await p.waitForTimeout(20);
    assert.throws(()=>negative.verify(),/Unapproved request/);
    await negative.close();
    // Service-worker fetches can bypass page routing. Audit server-side methods
    // and paths too; no unapproved resource or operation may reach this server.
    assert.ok(serverRequests.every(r=>r.method==='GET'&&publicNames.has(r.path)),JSON.stringify(serverRequests.filter(r=>r.method!=='GET'||!publicNames.has(r.path))));
    checks.push('NEGATIVE external request correctly REJECTED (aborted before network)');
    console.log(checks.join('\n'));
    assert.deepEqual(failures, [], 'Browser verification failures');
    console.log('PASS local Chromium: layout, keyboard, languages, no JS, exact decisions, PNG fallback, negative proofs, no real operation');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
