'use strict';

(() => {
  const root = document.documentElement;
  const motionKey = 'mamourart-motion';
  const qualityKey = 'mamourart-liquid-quality';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = matchMedia('(forced-colors: active)');
  const compact = matchMedia('(max-width: 760px), (pointer: coarse)');
  const connection = navigator.connection;
  const allowOfflineRegistration = document.currentScript?.dataset.offline !== 'external';
  const motionControls = [...document.querySelectorAll('[data-motion-toggle]')];
  const qualityControls = [...document.querySelectorAll('select[data-liquid-quality]')];
  const motionLabels = {
    fr: { on: 'Oui', off: 'Non', reduced: 'Réduit', eco: 'Éco' },
    en: { on: 'On', off: 'Off', reduced: 'Reduced', eco: 'Eco' },
    ar: { on: 'مفعّلة', off: 'متوقفة', reduced: 'مخفّفة', eco: 'اقتصادية' },
  };
  const qualitySettings = {
    standard: { fps: 30, mobileFps: 24, pixels: 740000, mobilePixels: 430000, dpr: 1.12, mobileDpr: 1, lineCount: 6 },
    ultra: { fps: 50, mobileFps: 35, pixels: 1250000, mobilePixels: 690000, dpr: 1.45, mobileDpr: 1.1, lineCount: 9 },
  };
  const painters = { home: paintMetal, software: paintNetwork, sculpture: paintSapphire, lab: paintLab, secondary: paintGlass };
  const stageSelector = 'canvas[data-liquid-profile]';
  const stages = [...document.querySelectorAll(stageSelector)].reduce((items, canvas) => {
    const profile = canvas.dataset.liquidProfile;
    if (Object.hasOwn(painters, profile)) {
      items.push({ canvas, paint: painters[profile], context: null, visible: !('IntersectionObserver' in window), resized: true });
    }
    return items;
  }, []);
  const mouse = { x: .5, y: .5, easedX: .5, easedY: .5, touched: 0 };
  const drops = Array.from({ length: 42 }, (_, index) => {
    const values = [index * 122.923 + 18.1, index * 75.164 + 31.7, index * 83.165 + 11.6];
    const [x, y, radius] = values.map(value => {
      const noise = Math.sin(value) * 43758.5453;
      return noise - Math.floor(noise);
    });
    return { x, y, radius };
  });
  let choice = storageRead(motionKey);
  let preferredQuality = savedQuality();
  let automaticCeiling = 'ultra';
  let quality = 'eco';
  let enabled = false;
  let running = false;
  let ready = false;
  let pageActive = true;
  let raf = 0;
  let previousState = '';
  let previousFrame = 0;
  let previousDraw = 0;
  let slowFrames = 0;
  let time = 0;
  let journey = 0;

  function storageRead(key) {
    try { return window.localStorage.getItem(key); }
    catch { return null; }
  }

  function storageWrite(key, value) {
    try { window.localStorage.setItem(key, value); }
    catch { /* The preference still applies for this page. */ }
  }

  function savedQuality() {
    const saved = storageRead(qualityKey);
    return saved === 'eco' || Object.hasOwn(qualitySettings, saved) ? saved : 'auto';
  }

  function automaticQuality() {
    const memory = navigator.deviceMemory;
    const threads = navigator.hardwareConcurrency;
    if (connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType || '') ||
        (memory > 0 && memory <= 2) || (threads > 0 && threads <= 2)) return 'eco';
    if (automaticCeiling === 'eco') return 'eco';
    if (automaticCeiling === 'ultra' && !compact.matches && memory >= 8 && threads >= 8) return 'ultra';
    return 'standard';
  }

  function paintMetal(ctx, width, height, count, t, x, y, scroll) {
    const sweep = ctx.createLinearGradient(0, height * .16, width, height * .85);
    sweep.addColorStop(0, '#111d37');
    sweep.addColorStop(.24, '#234a75');
    sweep.addColorStop(.42, '#7799be');
    sweep.addColorStop(.55, '#2b4d7b');
    sweep.addColorStop(.76, '#274171');
    sweep.addColorStop(1, '#1a1f38');

    ctx.globalCompositeOperation = 'screen';
    for (let band = 0; band < count; band++) {
      const layer = band / (count - 1);
      const phase = band * .64;
      const base = height * (.08 + layer * .85 - scroll * .055 + y * .034);
      const amplitude = height * (.066 + layer * .072);
      const crest = position => base +
        Math.sin(position * 5.2 + t * .17 + phase + x * .3) * amplitude +
        Math.sin(position * 9.5 - t * .12 + phase) * amplitude * .46;
      ctx.beginPath();
      ctx.moveTo(0, crest(0));
      for (let step = 1; step <= 28; step++) {
        const position = step / 28;
        ctx.lineTo(position * width, crest(position));
      }
      ctx.strokeStyle = sweep;
      ctx.globalAlpha = .13 + .10 * Math.abs(layer - .5) * 2;
      ctx.lineWidth = Math.max(10, height * (.016 + layer * .036));
      ctx.stroke();
      ctx.globalAlpha = .14;
      ctx.lineWidth = Math.max(.65, height * .0017);
      ctx.stroke();
    }
  }

  function paintNetwork(ctx, width, height, count, t, x, y, scroll) {
    const horizon = height * (.44 + y * .025 - scroll * .055);
    const rows = count + 1;
    const cols = compact.matches ? 14 : 19;
    const lattice = [];
    for (let row = 0; row <= rows; row++) {
      const depth = row / rows;
      const reach = .53 + depth * 1.26;
      const line = [];
      for (let col = 0; col <= cols; col++) {
        const side = col / cols - .5;
        const spray = Math.sin(side * 13 + depth * 8 + t * .55) * Math.cos(depth * 5 - t * .22);
        line.push([
          width * (.5 + side * reach + x * (.025 + depth * .026)),
          horizon + Math.pow(depth, 1.8) * height * .63 + spray * height * (.008 + depth * .075),
        ]);
      }
      lattice.push(line);
    }

    ctx.lineWidth = .92;
    for (let row = 0; row < rows; row++) {
      ctx.globalAlpha = .12 + row / rows * .26;
      ctx.strokeStyle = row < rows / 2 ? '#7ea7cf' : '#3f92cc';
      ctx.beginPath();
      for (let col = 0; col < cols; col++) {
        const point = lattice[row][col];
        const across = lattice[row][col + 1];
        const down = lattice[row + 1][col];
        ctx.moveTo(...across);
        ctx.lineTo(...point);
        ctx.lineTo(...down);
        if ((row + col) % 2 === 0) ctx.lineTo(...across);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#bddaff';
    for (let index = 0; index < count * 2; index++) {
      const row = (index * 5 + 2) % rows;
      const col = (index * 7 + 4) % cols;
      const start = lattice[row][col];
      const end = lattice[row + 1][col + 1];
      const offset = (index * .29 + t * .28) % 1;
      ctx.globalAlpha = Math.sin(offset * Math.PI) * .63;
      ctx.beginPath();
      ctx.arc(start[0] + (end[0] - start[0]) * offset, start[1] + (end[1] - start[1]) * offset, 1 + row * .12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function paintSapphire(ctx, width, height, count, t, x, y, scroll) {
    const centerX = width * (.69 + x * .067);
    const centerY = height * (.54 + y * .075 - scroll * .032);
    const radius = Math.max(width, height) * .54;
    const light = ctx.createRadialGradient(centerX, centerY, 2, centerX, centerY, radius);
    light.addColorStop(0, '#214a83a8');
    light.addColorStop(.45, '#11275157');
    light.addColorStop(1, '#09182700');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'screen';
    const stroke = ctx.createLinearGradient(width * .36, 0, width, height);
    stroke.addColorStop(0, '#0f274600');
    stroke.addColorStop(.48, '#559ad0a1');
    stroke.addColorStop(.62, '#c6e7ff60');
    stroke.addColorStop(1, '#0f274600');
    ctx.strokeStyle = stroke;
    for (let index = 0; index < count; index++) {
      const spread = index / count;
      const drift = Math.sin(t * .22 + index * .54) * height * .036;
      ctx.beginPath();
      ctx.moveTo(width * (.46 + spread * .08), height * 1.08);
      ctx.bezierCurveTo(centerX - width * .32, centerY + drift, centerX + width * .16, centerY - height * .21 + drift,
        width * (1.13 + spread * .029), height * (.08 + spread * .35));
      ctx.lineWidth = Math.max(1, height * (.007 + spread * .028));
      ctx.globalAlpha = .18 - spread * .10;
      ctx.stroke();
    }
  }

  function paintLab(ctx, width, height, count, t, x, y, scroll) {
    const gradient = ctx.createLinearGradient(width * .27, height * .85, width * .92, height * .13);
    gradient.addColorStop(0, '#83a4bc21');
    gradient.addColorStop(.64, '#80a9cd91');
    gradient.addColorStop(1, '#c5a06323');
    ctx.strokeStyle = gradient;
    ctx.globalAlpha = .58;
    const ribs = count * 2;
    const segments = 17;
    const shape = (layer, angle) => {
      const offset = (.45 + layer * .55) * Math.PI * .83;
      const lift = Math.sin(angle * Math.PI) * height * (.26 + layer * .28);
      const wave = Math.sin(angle * 4 + offset + t * .16) * height * .045;
      return [
        width * (.50 + (angle - .5) * (.34 + layer * .8) + layer * .15 + x * .03),
        height * (.7 + layer * .21 + y * .022 - scroll * .055) - lift + wave,
      ];
    };
    ctx.lineWidth = .95;
    ctx.beginPath();
    for (let index = 0; index <= ribs; index++) {
      const layer = index / ribs;
      ctx.moveTo(...shape(layer, 0));
      for (let step = 1; step <= segments; step++) ctx.lineTo(...shape(layer, step / segments));
    }
    for (let step = 0; step <= segments; step += 2) {
      const angle = step / segments;
      ctx.moveTo(...shape(0, angle));
      for (let index = 1; index <= ribs; index++) ctx.lineTo(...shape(index / ribs, angle));
    }
    ctx.stroke();
  }

  function paintGlass(ctx, width, height, count, t, x, y) {
    const scale = Math.max(4, Math.min(width, height) * .026);
    ctx.fillStyle = '#08101f';
    for (let index = 0; index < count * 4; index++) {
      const seed = drops[index];
      const px = seed.x * width + x * scale;
      const py = seed.y * height + Math.sin(t * .22 + index) * scale * .075 + y * scale;
      const radius = scale * (.12 + seed.radius * .7);
      const elongated = .74 + seed.radius * .52;
      ctx.globalAlpha = .19 + seed.radius * .27;
      ctx.beginPath();
      ctx.ellipse(px, py, radius, radius * elongated, .2, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = Math.max(.45, radius * .12);
      ctx.strokeStyle = '#6786a8';
      ctx.stroke();
      ctx.globalAlpha *= .7;
      ctx.strokeStyle = '#bbd7ee';
      ctx.beginPath();
      ctx.ellipse(px - radius * .11, py, radius * .78, radius * elongated * .78, .2, 3.4, 4.65);
      ctx.stroke();
    }
  }

  function stageDimensions(surface, settings) {
    const { width, height } = surface.canvas.getBoundingClientRect();
    if (width <= 0 || height <= 0) return null;
    const limit = compact.matches ? settings.mobilePixels : settings.pixels;
    const maxDpr = compact.matches ? settings.mobileDpr : settings.dpr;
    const ratio = Math.min(window.devicePixelRatio || 1, maxDpr, Math.sqrt(limit / (width * height)));
    surface.canvas.width = Math.max(1, Math.ceil(width * ratio));
    surface.canvas.height = Math.max(1, Math.ceil(height * ratio));
    return { width, height, ratio };
  }

  function step(now) {
    raf = 0;
    if (!running) return;
    const settings = qualitySettings[quality];
    const fps = compact.matches ? settings.mobileFps : settings.fps;
    const cadence = 1000 / fps;
    time += previousFrame ? Math.min((now - previousFrame) * .001, .075) : 0;
    previousFrame = now;
    if (!previousDraw || now - previousDraw >= cadence - 2) {
      previousDraw = now;
      const start = performance.now();
      if (mouse.touched && now - mouse.touched > 850) {
        mouse.x = .5;
        mouse.y = .5;
        mouse.touched = 0;
      }
      mouse.easedX += (mouse.x - mouse.easedX) * .10;
      mouse.easedY += (mouse.y - mouse.easedY) * .10;
      for (const surface of stages) {
        if (!surface.visible) continue;
        if (!surface.context) surface.context = surface.canvas.getContext('2d', { alpha: true, desynchronized: true });
        if (!surface.context) {
          surface.unavailable = true;
          continue;
        }
        if (surface.resized || !surface.size) {
          surface.size = stageDimensions(surface, settings);
          surface.resized = false;
        }
        if (!surface.size) continue;
        const { width, height, ratio } = surface.size;
        const ctx = surface.context;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        surface.paint(ctx, width, height, settings.lineCount, time, mouse.easedX - .5, mouse.easedY - .5, journey);
        if (!surface.canvas.hasAttribute('data-liquid-ready')) surface.canvas.setAttribute('data-liquid-ready', '');
      }
      if (!stages.some(surface => surface.visible && !surface.unavailable)) {
        synchronize();
        return;
      }
      slowFrames = performance.now() - start > cadence * .45 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (preferredQuality === 'auto' && slowFrames >= 10) {
        automaticCeiling = quality === 'ultra' ? 'standard' : 'eco';
        slowFrames = 0;
        synchronize();
        return;
      }
    }
    raf = requestAnimationFrame(step);
  }

  function applyControls() {
    const language = root.lang.toLowerCase().split('-')[0];
    const labels = motionLabels[language] || motionLabels.fr;
    for (const control of motionControls) {
      control.hidden = false;
      control.disabled = reduced.matches || forced.matches;
      control.setAttribute('aria-pressed', String(enabled));
      const status = control.querySelector('[data-motion-state]');
      if (status) {
        const state = control.disabled ? 'reduced' : quality === 'eco' && choice !== 'off' ? 'eco' : enabled ? 'on' : 'off';
        status.textContent = labels[state];
      }
    }
    for (const select of qualityControls) {
      select.hidden = false;
      select.value = preferredQuality;
    }
  }

  function synchronize() {
    const nextQuality = reduced.matches || forced.matches ? 'eco' : preferredQuality === 'auto' ? automaticQuality() : preferredQuality;
    if (quality !== nextQuality) {
      stages.forEach(surface => { surface.resized = true; });
      quality = nextQuality;
    }
    enabled = choice !== 'off' && quality !== 'eco';
    running = enabled && ready && pageActive && !document.hidden &&
      stages.some(surface => surface.visible && !surface.unavailable);
    root.dataset.liquidQuality = quality;
    root.dataset.liquidMotion = enabled ? 'on' : 'off';
    root.dataset.liquidRenderer = running ? 'canvas' : 'static';
    applyControls();
    if (!running) {
      cancelAnimationFrame(raf);
      raf = previousFrame = previousDraw = 0;
      if (!enabled) stages.forEach(surface => surface.canvas.removeAttribute('data-liquid-ready'));
    } else if (!raf) {
      raf = requestAnimationFrame(step);
    }
    const state = root.dataset.liquidMotion + quality + running;
    if (state !== previousState) {
      previousState = state;
      window.dispatchEvent(new CustomEvent('mamourart:motionchange', { detail: { enabled, running, quality } }));
    }
  }

  function updatePointer(event) {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    mouse.x = Math.min(1, Math.max(0, event.clientX / width));
    mouse.y = Math.min(1, Math.max(0, event.clientY / height));
    mouse.touched = event.pointerType === 'touch' ? performance.now() : 0;
  }

  function resizeStages() {
    stages.forEach(surface => { surface.resized = true; });
  }

  function registerOffline() {
    if (!allowOfflineRegistration || !window.isSecureContext || !('serviceWorker' in navigator) || !navigator.onLine || location.protocol === 'file:') return;
    navigator.serviceWorker.register('/service-worker.js', { updateViaCache: 'none' }).catch(() => {});
  }

  function afterLoad() {
    setTimeout(registerOffline, connection?.saveData ? 2800 : 1400);
    const prepare = () => {
      ready = true;
      synchronize();
    };
    if ('requestIdleCallback' in window) window.requestIdleCallback(prepare, { timeout: 500 });
    else setTimeout(prepare, 100);
  }

  if ('IntersectionObserver' in window) {
    const byCanvas = new Map(stages.map(surface => [surface.canvas, surface]));
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const surface = byCanvas.get(entry.target);
        surface.visible = entry.isIntersecting;
        surface.resized = true;
      }
      synchronize();
    });
    stages.forEach(surface => observer.observe(surface.canvas));
  }
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(resizeStages);
    stages.forEach(surface => observer.observe(surface.canvas));
  }
  for (const surface of stages) {
    surface.canvas.addEventListener('contextlost', event => {
      event.preventDefault();
      surface.context = null;
      surface.unavailable = true;
      surface.canvas.removeAttribute('data-liquid-ready');
      synchronize();
    });
    surface.canvas.addEventListener('contextrestored', () => {
      surface.unavailable = false;
      surface.resized = true;
      synchronize();
    });
  }
  for (const control of motionControls) control.addEventListener('click', () => {
    if (quality === 'eco' && !enabled) {
      preferredQuality = 'standard';
      storageWrite(qualityKey, preferredQuality);
    }
    choice = enabled ? 'off' : 'on';
    storageWrite(motionKey, choice);
    synchronize();
  });
  for (const select of qualityControls) select.addEventListener('change', () => {
    preferredQuality = Object.hasOwn(qualitySettings, select.value) || select.value === 'eco' ? select.value : 'auto';
    storageWrite(qualityKey, preferredQuality);
    synchronize();
  });
  [compact, reduced, forced].forEach(query => query.addEventListener?.('change', synchronize));
  connection?.addEventListener?.('change', synchronize);
  document.addEventListener('visibilitychange', synchronize);
  window.addEventListener('pagehide', () => { pageActive = false; synchronize(); });
  window.addEventListener('pageshow', () => { pageActive = true; synchronize(); });
  window.addEventListener('resize', resizeStages, { passive: true });
  window.addEventListener('online', registerOffline, { passive: true });
  window.addEventListener('storage', event => {
    if (event.key === motionKey || event.key === qualityKey || event.key === null) {
      choice = storageRead(motionKey);
      preferredQuality = savedQuality();
      synchronize();
    }
  });
  window.addEventListener('pointermove', event => {
    if (running && event.pointerType !== 'touch') updatePointer(event);
  }, { passive: true });
  window.addEventListener('pointerdown', event => {
    if (running && event.pointerType === 'touch') updatePointer(event);
  }, { passive: true });
  document.addEventListener('mouseleave', () => { mouse.x = mouse.y = .5; });
  window.addEventListener('scroll', () => {
    journey = Math.min(1, window.scrollY / Math.max(1, window.innerHeight * 1.7));
  }, { passive: true });
  new MutationObserver(applyControls).observe(root, { attributes: true, attributeFilter: ['lang'] });
  synchronize();
  if (document.readyState === 'complete') afterLoad();
  else window.addEventListener('load', afterLoad, { once: true });
})();
