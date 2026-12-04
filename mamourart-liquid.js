'use strict';

(() => {
  const root = document.documentElement;
  const profiles = {
    home: 'metal', software: 'software', studio: 'calm', concept: 'wet', project: 'wet', calm: 'calm'
  };
  const profile = profiles[root.dataset.liquid];
  if (!profile) return;

  const motionKey = 'mamourart-motion';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 760px), (pointer: coarse)');
  const forced = matchMedia('(forced-colors: active)');
  const lights = { ice: '#e4f3ff', steel: '#659fdc', sapphire: '#174e91' };
  const stageSelector = '.liquid-scene[data-liquid-scene="software"]';
  const primary = document.createElement('canvas');
  primary.className = 'liquid-canvas';
  primary.setAttribute('aria-hidden', 'true');
  const primaryContext = primary.getContext('2d', { alpha: true, desynchronized: true });
  if (primaryContext) document.body.prepend(primary);

  const control = document.createElement('button');
  const label = document.createElement('span');
  const status = document.createElement('span');
  control.type = 'button';
  control.className = 'liquid-control';
  status.className = 'liquid-control-state';
  status.setAttribute('aria-hidden', 'true');
  control.append(label, status);
  document.body.append(control);

  function savedChoice() {
    try { return localStorage.getItem(motionKey); } catch { return null; }
  }

  function softwareStage(host) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
    if (!ctx) return null;
    host.append(canvas);
    return { canvas, ctx, host, width: 0, height: 0, visible: true, terrain: null };
  }

  const stages = [...document.querySelectorAll(stageSelector)].map(softwareStage).filter(Boolean);
  const backdrop = { canvas: primary, ctx: primaryContext, host: primary, width: 0, height: 0, visible: true, terrain: null };
  const pointer = { x: .5, y: .5, easedX: .5, easedY: .5 };
  const rings = [];
  let choice = savedChoice();
  let enabled = false;
  let modest = false;
  let frame = 0;
  let last = 0;
  let next = 0;
  let clock = 0;
  let metalImage;
  let metalRequested = false;
  let resizePending = true;
  let renderReady = profile !== 'metal' && profile !== 'software';

  function random(index) {
    const v = Math.sin(index * 127.1 + 31.7) * 43758.5453;
    return v - Math.floor(v);
  }

  function linear(ctx, x0, y0, x1, y1, stops) {
    const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [stop, color] of stops) gradient.addColorStop(stop, color);
    return gradient;
  }

  function glowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const c = canvas.getContext('2d');
    const fill = c.createRadialGradient(32, 32, 0, 32, 32, 31);
    fill.addColorStop(0, '#e4fbfff0');
    fill.addColorStop(.10, '#7ce8ffdf');
    fill.addColorStop(.25, '#24b9f880');
    fill.addColorStop(.56, '#177ac530');
    fill.addColorStop(1, '#174e9100');
    c.fillStyle = fill;
    c.fillRect(0, 0, 64, 64);
    return canvas;
  }

  function waterTexture(index) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 88;
    const c = canvas.getContext('2d');
    c.translate(44, 44);
    c.scale(36, 36);
    const phase = random(index + 282) * Math.PI * 2;
    c.beginPath();
    for (let point = 0; point <= 54; point++) {
      const a = point * Math.PI * 2 / 54;
      const edge = 1 + .12 * Math.sin(a * 3 + phase) + .061 * Math.cos(a * 5 - phase) + .038 * Math.sin(a * 2 - phase);
      const x = edge * Math.cos(a);
      const y = edge * Math.sin(a) * (.64 + random(index + 594) * .32);
      if (point === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
    c.fillStyle = '#01040bb0';
    c.shadowColor = '#02060ec9';
    c.shadowOffsetY = 3;
    c.shadowBlur = 7;
    c.fill();
    c.shadowColor = 'transparent';
    c.save();
    c.clip();
    const lens = c.createRadialGradient(-.36, -.23, 0, .06, .01, 1.03);
    lens.addColorStop(0, '#7dc9f9e3');
    lens.addColorStop(.21, '#387ca5a6');
    lens.addColorStop(.45, '#112c488e');
    lens.addColorStop(.80, '#020918f4');
    lens.addColorStop(1, '#306895b3');
    c.fillStyle = lens;
    c.fillRect(-1.3, -1.3, 2.6, 2.6);
    c.strokeStyle = linear(c, -.9, -.8, .8, .7, [[0, '#ddf6ffff'], [.23, '#7bcbffd2'], [.55, '#112a4440'], [.83, '#112a4450'], [1, '#4388abc9']]);
    c.lineWidth = .105;
    c.stroke();
    c.strokeStyle = '#d1f6ffa8';
    c.lineWidth = .075;
    c.beginPath();
    c.ellipse(-.23, -.09, .61, .46, .22, 3.80, 4.70);
    c.stroke();
    c.restore();
    return canvas;
  }

  const glow = primaryContext || stages.length ? glowTexture() : null;
  const water = primaryContext && (profile === 'wet' || profile === 'calm')
    ? Array.from({ length: 5 }, (_, i) => waterTexture(i)) : [];
  const beads = Array.from({ length: 26 }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * (.16 + random(i + 11) * .29) + .5,
    y: random(i + 248), area: 1.4 + random(i + 874) ** 2.25 * 15,
    angle: random(i + 932) * Math.PI * 2, velocity: random(i + 217) * 1.6,
    texture: i % 5
  }));

  function reducedBudget() {
    return compact.matches || navigator.connection?.saveData || navigator.deviceMemory <= 2;
  }

  function resize(surface, isStage) {
    if (!surface.ctx || !surface.visible) return;
    const width = surface.host.clientWidth;
    const height = surface.host.clientHeight;
    if (!width || !height) return;
    const desktopBackdropCap = profile === 'metal' ? 1480000 : 1050000;
    const cap = isStage ? (modest ? 210000 : 480000) : (modest ? 475000 : desktopBackdropCap);
    const scale = Math.min(devicePixelRatio || 1, modest ? 1.08 : 1.32, Math.sqrt(cap / (width * height)));
    surface.width = width;
    surface.height = height;
    surface.canvas.width = Math.max(1, Math.round(width * scale));
    surface.canvas.height = Math.max(1, Math.round(height * scale));
    surface.ctx.setTransform(surface.canvas.width / width, 0, 0, surface.canvas.height / height, 0, 0);
    surface.terrain = null;
  }

  function requestMetal(stem = 'mamourart-profil-accueil.webp') {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => { metalImage = image; };
    image.onerror = () => { if (stem.endsWith('.webp')) requestMetal('mamourart-profil-accueil.png'); };
    image.src = stem;
  }

  function chrome(surface) {
    const { ctx, width: w, height: h } = surface;
    if (!metalImage) return;
    const stretch = Math.max(w / metalImage.naturalWidth, h / metalImage.naturalHeight) * 1.055;
    const cropW = w / stretch;
    const cropH = h / stretch;
    const centerX = (metalImage.naturalWidth - cropW) * .5 + (pointer.easedX - .5) * 8;
    const centerY = (metalImage.naturalHeight - cropH) * .43 + (pointer.easedY - .5) * 5;
    const strips = modest ? 25 : 39;
    for (let stripe = 0; stripe < strips; stripe++) {
      const unit = stripe / strips;
      const warp = Math.sin(unit * 9.2 - clock * .43) * (modest ? 3.2 : 5.2) + Math.cos(unit * 19.7 + clock * .24) * 2.8;
      ctx.drawImage(metalImage, centerX + warp, centerY + unit * cropH, cropW, cropH / strips + 1.5 / stretch, 0, unit * h, w, h / strips + 1.5);
    }
    const glintX = w * (.57 + Math.sin(clock * .26) * .09 + (pointer.easedX - .5) * .04);
    const glintY = h * (.40 + Math.cos(clock * .28) * .12);
    const glint = ctx.createRadialGradient(glintX, glintY, 8, glintX, glintY, w * .54);
    glint.addColorStop(0, '#4c9aff45');
    glint.addColorStop(.56, '#174e9114');
    glint.addColorStop(1, '#174e9100');
    ctx.fillStyle = glint;
    ctx.fillRect(0, 0, w, h);
  }

  function terrainData(w, h) {
    const columns = modest ? 19 : 28;
    const rows = modest ? 18 : 25;
    const points = [];
    for (let row = 0; row < rows; row++) {
      const distance = 1.33 + 18.4 * (row / (rows - 1)) ** 1.46;
      for (let column = 0; column < columns; column++) {
        const x = (column / (columns - 1) - .5) * 25;
        const key = row * columns + column;
        points.push({ x: x + (random(key + 57) - .5) * .64, z: distance + (random(key + 580) - .5) * .31,
          shift: random(key + 142) * .17, a: 0, b: 0 });
      }
    }
    return { rows, columns, points, horizon: h * (profile === 'metal' ? .31 : .405), focal: Math.min(w * .92, h * 1.36) };
  }

  function landscape(surface, strength = 1) {
    const { ctx, width: w, height: h } = surface;
    const data = surface.terrain ??= terrainData(w, h);
    const { rows, columns, points, horizon, focal } = data;
    const look = (pointer.easedX - .5) * .25;
    const breath = clock * .63;
    if (strength === 1) {
      const sky = ctx.createRadialGradient(w * .55, horizon, 4, w * .55, horizon, Math.max(w, h) * .82);
      sky.addColorStop(0, '#134759');
      sky.addColorStop(.28, '#0b2538');
      sky.addColorStop(.65, '#061120');
      sky.addColorStop(1, '#03070f');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
    }

    for (const point of points) {
      const x = point.x, z = point.z;
      const wave = .59 * Math.sin(x * .70 + z * .86 - breath) + .46 * Math.cos(x * .34 - z * 1.07 + breath * .76) + point.shift;
      const ridge = .69 * Math.cos((x - 3.5) * .40) * Math.exp(-((z - 7.0) ** 2) / 39);
      const scale = focal / (z + 1.68);
      point.a = w * .5 + (x + .28 * z + look * z - 2.1) * scale;
      point.b = horizon + (2.18 - wave - ridge - (pointer.easedY - .5) * .19) * scale;
    }

    ctx.lineWidth = modest ? .67 : .80;
    for (let band = 0; band < 4; band++) {
      ctx.beginPath();
      const first = Math.floor(band * (rows - 1) / 4);
      const end = Math.floor((band + 1) * (rows - 1) / 4);
      for (let row = first; row < end; row++) {
        for (let col = 0; col < columns - 1; col++) {
          const i = row * columns + col;
          const a = points[i], b = points[i + 1], c = points[i + columns], d = points[i + columns + 1];
          ctx.moveTo(a.a, a.b); ctx.lineTo(b.a, b.b);
          ctx.moveTo(a.a, a.b); ctx.lineTo(c.a, c.b);
          if ((row + col) % 2) { ctx.moveTo(b.a, b.b); ctx.lineTo(c.a, c.b); }
          else { ctx.moveTo(a.a, a.b); ctx.lineTo(d.a, d.b); }
        }
      }
      if (band > 0) {
        ctx.strokeStyle = '#159bdf20';
        ctx.lineWidth = 2.8;
        ctx.globalAlpha = strength;
        ctx.stroke();
      }
      ctx.lineWidth = modest ? .67 : .80;
      ctx.strokeStyle = ['#24689486', '#2fc7eed4', '#78eaffdf', '#76cce4a0'][band];
      ctx.globalAlpha = strength;
      ctx.stroke();
    }

    for (let i = 0; i < (modest ? 16 : 29); i++) {
      const index = Math.floor(random(i + 994) * (points.length - 1));
      const a = points[index], b = points[index + 1];
      const t = (clock * (.17 + random(i + 763) * .34) + random(i + 512)) % 1;
      const x = a.a + (b.a - a.a) * t;
      const y = a.b + (b.b - a.b) * t;
      const size = 6 + random(i + 31) ** 2 * 24;
      ctx.globalAlpha = (.68 + Math.sin(i + clock * 1.3) * .26) * strength;
      ctx.drawImage(glow, x - size * .5, y - size * .5, size, size);
    }
    for (let i = 0; i < (modest ? 35 : 73); i++) {
      const x = w * ((random(i + 403) + clock * (.0013 + random(i + 651) * .001)) % 1);
      const seed = random(i + 547);
      const y = h * (.135 + seed ** .69 * .43) + Math.sin(clock * .44 + i) * 5;
      const size = 3.8 + random(i + 231) ** 3 * 18;
      ctx.globalAlpha = (.60 + Math.sin(i * 1.9 + clock * .68) * .26) * strength;
      ctx.drawImage(glow, x - size * .5, y - size * .5, size, size);
    }
    ctx.globalAlpha = 1;
    if (strength === 1) {
      const dusk = linear(ctx, 0, h * .56, 0, h, [[0, '#04081000'], [1, '#040810ad']]);
      ctx.fillStyle = dusk;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function condensation(surface) {
    const { ctx, width: w, height: h } = surface;
    const count = profile === 'calm' ? 8 : modest ? 15 : beads.length;
    const direction = (pointer.easedX - .5) * 9;
    for (let i = 0; i < count; i++) {
      const bead = beads[i];
      const span = bead.area * (modest ? 1.11 : 1.52);
      const x = bead.x * w + direction + Math.sin(clock * .16 + i) * 1.6;
      const y = ((bead.y * (h + 60) + clock * bead.velocity) % (h + 60)) - 30;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(bead.angle + Math.sin(clock * .23 + i) * .062);
      ctx.globalAlpha = profile === 'calm' ? .42 : .70;
      ctx.drawImage(water[bead.texture], -span, -span, span * 2, span * 2);
      ctx.restore();
    }
  }

  function drawRipples(surface) {
    const { ctx } = surface;
    for (let i = rings.length - 1; i >= 0; i--) {
      const ripple = rings[i];
      const age = clock - ripple.at;
      if (age >= 1.35) { rings.splice(i, 1); continue; }
      for (let band = 0; band < 3; band++) {
        const radius = 7 + age * 128 - band * 12;
        if (radius < 1) continue;
        const color = linear(ctx, ripple.x - radius, ripple.y - radius, ripple.x + radius, ripple.y + radius, [[0, lights.ice], [.37, '#174e911c'], [.79, lights.steel], [1, '#174e9100']]);
        ctx.strokeStyle = color;
        ctx.lineWidth = band === 0 ? 1.4 : .8;
        ctx.globalAlpha = (1 - age / 1.35) ** 2 * (.74 - band * .15);
        ctx.beginPath();
        ctx.ellipse(ripple.x, ripple.y, radius, radius * .59, -.18, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    pointer.easedX += (pointer.x - pointer.easedX) * .048;
    pointer.easedY += (pointer.y - pointer.easedY) * .048;
    for (const surface of stages) {
      if (!surface.visible || !surface.width) continue;
      landscape(surface);
    }
    if (!primaryContext || !backdrop.width) return;
    primaryContext.clearRect(0, 0, backdrop.width, backdrop.height);
    if (profile === 'metal') chrome(backdrop);
    if (profile === 'software' && !stages.some(stage => stage.visible)) landscape(backdrop, .27);
    if (profile === 'wet' || profile === 'calm') condensation(backdrop);
    drawRipples(backdrop);
  }

  function active() {
    return renderReady && enabled && !document.hidden && !forced.matches && (primaryContext || stages.length);
  }

  function render(now) {
    frame = 0;
    if (!active()) return;
    if (resizePending) {
      modest = reducedBudget();
      resize(backdrop, false);
      for (const stage of stages) resize(stage, true);
      resizePending = false;
    }
    if (now >= next - 1) {
      clock += last ? Math.min((now - last) / 1000, .09) : 0;
      const interval = 1000 / (modest ? 22 : 30);
      next = now + interval - Math.min(Math.max(0, now - next), interval * .34);
      last = now;
      draw();
    }
    frame = requestAnimationFrame(render);
  }

  function start() {
    if (!active() || frame) return;
    if (profile === 'metal' && !metalRequested) {
      requestMetal();
      metalRequested = true;
    }
    resizePending = true;
    root.dataset.liquidRenderer = 'canvas';
    last = next = 0;
    frame = requestAnimationFrame(render);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    root.dataset.liquidRenderer = 'static';
    rings.length = 0;
    for (const surface of [backdrop, ...stages]) surface.ctx?.clearRect(0, 0, surface.width, surface.height);
  }

  function updateControl() {
    const english = root.lang.toLowerCase().startsWith('en');
    label.textContent = 'Animations';
    status.textContent = english ? (enabled ? 'On' : 'Off') : (enabled ? 'Oui' : 'Non');
    control.setAttribute('aria-label', english ? 'Site animations' : 'Animations du site');
    control.setAttribute('aria-pressed', String(enabled));
  }

  function applyPreference() {
    enabled = choice === 'on' || (choice !== 'off' && !reduced.matches);
    root.dataset.liquidMotion = enabled ? 'on' : 'off';
    updateControl();
    if (enabled) start(); else stop();
    window.dispatchEvent(new CustomEvent('mamourart:motionchange'));
  }

  function freeSurface(event) {
    return event.target instanceof Element && !event.target.closest('a, button, input, select, textarea, label, summary, video, [contenteditable], [role="button"], [role="tab"], [role="dialog"], [tabindex]:not([tabindex="-1"]), h1, h2, h3, h4, h5, h6, p, svg');
  }

  control.addEventListener('click', () => {
    choice = enabled ? 'off' : 'on';
    try { localStorage.setItem(motionKey, choice); } catch { /* preference is still effective on this page */ }
    applyPreference();
  });
  new MutationObserver(updateControl).observe(root, { attributes: true, attributeFilter: ['lang'] });
  reduced.addEventListener?.('change', applyPreference);
  window.addEventListener('storage', event => {
    if (event.key !== motionKey && event.key !== null) return;
    choice = savedChoice();
    applyPreference();
  });
  root.dataset.liquidRenderer = 'static';
  if (primaryContext || stages.length) {
    if ('IntersectionObserver' in window && stages.length) {
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const stage = stages.find(candidate => candidate.host === entry.target);
          stage.visible = entry.isIntersecting;
        }
        resizePending = true;
      });
      stages.forEach(stage => observer.observe(stage.host));
    }
    const queueResize = () => { resizePending = true; };
    window.addEventListener('resize', queueResize, { passive: true });
    compact.addEventListener?.('change', queueResize);
    forced.addEventListener?.('change', () => { if (forced.matches) stop(); else start(); });
    window.addEventListener('pointermove', event => {
      if (!enabled || event.pointerType !== 'mouse') return;
      pointer.x = event.clientX / Math.max(1, window.innerWidth);
      pointer.y = event.clientY / Math.max(1, window.innerHeight);
    }, { passive: true });
    window.addEventListener('pointerdown', event => {
      if (!enabled || event.button !== 0 || !freeSurface(event)) return;
      if (rings.length === 5) rings.shift();
      rings.push({ x: event.clientX, y: event.clientY, at: clock });
    }, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', () => { choice = savedChoice() ?? choice; applyPreference(); });
  }
  if (!renderReady) {
    // Let the static artwork paint before the first full canvas frame.
    const afterFirstPaint = () => requestAnimationFrame(() => requestAnimationFrame(() => {
      renderReady = true;
      start();
    }));
    if (document.readyState === 'complete') afterFirstPaint();
    else window.addEventListener('load', afterFirstPaint, { once: true });
  }
  applyPreference();
})();
