'use strict';

(() => {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = matchMedia('(forced-colors: active)');
  const compact = matchMedia('(max-width: 760px), (pointer: coarse)');
  const connection = navigator.connection;
  const readyAfterPaint = new Promise(resolve => {
    const afterPaint = () => window.setTimeout(resolve, 0);
    if (document.readyState === 'complete') requestAnimationFrame(afterPaint);
    else window.addEventListener('load', afterPaint, { once: true });
  });
  const scenes = new Map();
  const ARRIVAL = 'mamourart-broadcast-arrival';
  let suspended = false;
  let frame = 0;

  const clamp = value => Math.max(0, Math.min(1, value));
  const point = (event, surface) => {
    const rect = surface.getBoundingClientRect();
    return [clamp((event.clientX - rect.left) / Math.max(1, rect.width)),
      clamp((event.clientY - rect.top) / Math.max(1, rect.height))];
  };
  const settings = () => {
    const requested = root.dataset.liquidQuality || 'standard';
    const economy = reduced.matches || forced.matches || root.dataset.liquidMotion === 'off' || requested === 'eco';
    const constrained = compact.matches || Boolean(connection?.saveData) ||
      navigator.deviceMemory > 0 && navigator.deviceMemory <= 4;
    const quality = economy ? 'eco' : requested;
    const maxFps = quality === 'ultra' && !constrained ? 30 : 24;
    return { enabled: !economy, quality, constrained, maxFps, saveData: Boolean(connection?.saveData) };
  };

  function intentToRender(scene) {
    return scene.active && scene.draw && (!scene.wantsFrame || scene.wantsFrame());
  }

  function requestFrame() {
    if (!frame && [...scenes.values()].some(intentToRender)) frame = requestAnimationFrame(render);
  }

  function render(now) {
    frame = 0;
    for (const scene of scenes.values()) {
      if (!intentToRender(scene)) continue;
      const interval = 1000 / scene.state.maxFps;
      const elapsed = now - scene.last;
      if (elapsed + 2 < interval) continue;
      scene.last = elapsed >= interval ? now - (elapsed % interval) : now;
      scene.draw(now, scene.state);
    }
    requestFrame();
  }

  function update(scene, config = settings()) {
    const active = config.enabled && scene.visible && !document.hidden && !suspended;
    scene.active = active;
    scene.state = { ...config, active };
    scene.element.toggleAttribute('data-broadcast-active', active);
    if (active && scene.element.hasAttribute('data-broadcast-reveal')) {
      scene.element.setAttribute('data-broadcast-revealed', '');
    }
    const signature = [active, config.enabled, config.quality, config.constrained, config.saveData].join('/');
    if (scene.signature !== signature) {
      scene.last = 0;
      scene.signature = signature;
      scene.change?.(scene.state);
    }
    requestFrame();
  }

  function refresh() {
    const config = settings();
    for (const scene of scenes.values()) update(scene, config);
    if (!Array.from(scenes.values()).some(intentToRender)) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      const scene = scenes.get(entry.target);
      if (!scene) continue;
      scene.visible = entry.isIntersecting;
      update(scene);
    }
  }) : null;

  function observe(element, hooks = {}) {
    const scene = { element, ...hooks, visible: !observer, active: false, last: 0 };
    scenes.set(element, scene);
    observer?.observe(element);
    update(scene);
    return () => {
      observer?.unobserve(element);
      scenes.delete(element);
      element.removeAttribute('data-broadcast-active');
      refresh();
    };
  }

  function bindPointer(surface, updatePoint, center = [.5, .5], coordinateSurface = surface) {
    const move = event => updatePoint(point(event, coordinateSurface));
    const reset = () => updatePoint(center);
    surface.addEventListener('pointermove', move, { passive: true });
    surface.addEventListener('pointerdown', move, { passive: true });
    surface.addEventListener('pointerleave', reset, { passive: true });
    surface.addEventListener('pointercancel', reset, { passive: true });
  }

  function media(video, updateStatus = () => {}, afterPoster) {
    const rejected = new Set();
    let active = false;
    let config;
    let pending = false;
    let ready = false;
    let releaseTimer = 0;
    let selected = '';
    let resumeAt = 0;
    const playing = () => active && !video.paused && video.readyState >= 2 && !video.error;
    const release = preservePhase => {
      if (!video.hasAttribute('src')) return;
      resumeAt = preservePhase ? video.currentTime : 0;
      selected = '';
      video.removeAttribute('src');
      video.load();
    };
    const report = () => updateStatus({ playing: playing(), unavailable: active && ready && !selected });

    function sync(state = config) {
      if (!state) return;
      config = state;
      active = state.active;
      clearTimeout(releaseTimer);
      if (!active) {
        video.pause();
        if (!state.enabled) release(false);
        else if (selected) releaseTimer = setTimeout(() => release(true), 20000);
        report();
        return;
      }
      if (!ready) return;
      const choices = [
        state.quality === 'ultra' && !state.saveData ? video.dataset.ultra : '',
        video.dataset.standard,
        video.dataset.fallback
      ];
      const next = choices.find(src => src && !rejected.has(src));
      if (!next) {
        video.pause();
        release(false);
        report();
        return;
      }
      if (selected !== next) {
        if (selected && video.readyState > 0) resumeAt = video.currentTime;
        selected = next;
        video.src = next;
      }
      if (video.paused && !pending) {
        pending = true;
        const requestSrc = selected;
        video.play().catch(error => {
          if (selected === requestSrc && error.name !== 'AbortError') {
            rejected.add(requestSrc);
            selected = '';
          }
        }).finally(() => {
          pending = false;
          if (active && selected !== requestSrc) sync();
        });
      }
      report();
    }

    video.addEventListener('loadedmetadata', () => {
      if (resumeAt && Number.isFinite(video.duration) && video.duration > 0) {
        video.currentTime = resumeAt % video.duration;
        resumeAt = 0;
      }
    });
    ['loadeddata', 'pause', 'playing'].forEach(event => video.addEventListener(event, report));
    video.addEventListener('error', () => {
      if (!selected) return;
      rejected.add(selected);
      sync();
    });
    readyAfterPaint.then(afterPoster).then(() => {
      ready = true;
      sync();
    });
    return { sync, playing };
  }

  function navigate(url, duration, onNavigate) {
    const timeout = setTimeout(() => {
      try {
        const time = String(Date.now());
        sessionStorage.setItem(ARRIVAL, time);
        sessionStorage.setItem('mamourart-water-arrival', time);
      } catch {
        // Navigation also works when session storage is disabled.
      }
      location.assign(url);
      onNavigate?.();
    }, duration);
    return () => clearTimeout(timeout);
  }

  function useArrival() {
    const target = document.querySelector('[data-broadcast-arrival]');
    if (!target || !settings().enabled) return;
    try {
      const time = Number(sessionStorage.getItem(ARRIVAL));
      sessionStorage.removeItem(ARRIVAL);
      if (!time || Date.now() - time > 8000) return;
      root.setAttribute('data-broadcast-arrival', '');
      setTimeout(() => root.removeAttribute('data-broadcast-arrival'), 1300);
    } catch {
      // The static state remains accessible.
    }
  }

  function particleScene(canvas) {
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) return;
    const scene = canvas.closest('[data-broadcast-scene]') || canvas.parentElement;
    const pointer = [.5, .5];
    let width = 0;
    let height = 0;
    let resized = true;
    const network = canvas.dataset.broadcastParticles === 'network';
    const particles = Array.from({ length: 28 }, (_, i) => ({
      x: (i * .61803398875 + .23) % 1, y: (i * .41421356237 + .31) % 1,
      phase: i * 2.76, size: .7 + (i % 5) * .27
    }));
    bindPointer(scene, value => pointer.splice(0, 2, ...value));
    if ('ResizeObserver' in window) new ResizeObserver(() => { resized = true; }).observe(canvas);
    else window.addEventListener('resize', () => { resized = true; }, { passive: true });
    return {
      change({ active, enabled }) {
        if (!active) context.clearRect(0, 0, canvas.width, canvas.height);
        if (!enabled) canvas.width = canvas.height = 1;
        resized = true;
      },
      draw(now, state) {
        if (resized) {
          const ratio = Math.min(devicePixelRatio, state.quality === 'ultra' && !state.constrained ? 1.5 : 1);
          width = Math.min(Math.ceil(canvas.clientWidth * ratio), 1240);
          height = Math.min(Math.ceil(canvas.clientHeight * ratio), 760);
          if (width <= 0 || height <= 0) return;
          canvas.width = width;
          canvas.height = height;
          resized = false;
        }
        const count = state.quality === 'ultra' && !state.constrained ? particles.length : 16;
        const time = now * .00024;
        context.clearRect(0, 0, width, height);
        let last;
        for (let i = 0; i < count; i++) {
          const spark = particles[i];
          const x = width * (spark.x + .028 * Math.cos(time + spark.phase) + .022 * (pointer[0] - .5));
          const y = height * (spark.y + .036 * Math.sin(time + spark.phase) + .028 * (pointer[1] - .5));
          const alpha = .20 + .29 * Math.sin(time + spark.phase) ** 2;
          context.fillStyle = i % 4 ? `rgba(132,197,255,${alpha})` : `rgba(225,237,255,${alpha})`;
          context.beginPath();
          context.arc(x, y, spark.size, 0, Math.PI * 2);
          context.fill();
          if (network && last && Math.hypot(x - last[0], y - last[1]) < width * .30) {
            context.strokeStyle = 'rgba(126,182,242,.12)';
            context.beginPath();
            context.moveTo(...last);
            context.lineTo(x, y);
            context.stroke();
          }
          last = [x, y];
        }
      }
    };
  }

  const portal = document.querySelector('.portal-stage');
  for (const element of document.querySelectorAll('[data-broadcast-scene], [data-broadcast-reveal]')) {
    if (element === portal) continue;
    const ownChild = selector => [...element.querySelectorAll(selector)].find(node =>
      node.closest('[data-broadcast-scene]') === element);
    const video = ownChild('video[data-broadcast-video]');
    const player = video ? media(video) : null;
    const canvas = ownChild('canvas[data-broadcast-particles]');
    const particles = canvas ? particleScene(canvas) : null;
    observe(element, {
      change: state => { player?.sync(state); particles?.change(state); },
      draw: particles?.draw
    });
  }

  window.MamourartBroadcast = Object.freeze({ observe, settings, requestFrame, point, bindPointer, media, navigate });
  window.addEventListener('mamourart:motionchange', refresh);
  document.addEventListener('visibilitychange', refresh);
  for (const query of [reduced, forced, compact]) query.addEventListener('change', refresh);
  connection?.addEventListener('change', refresh);
  window.addEventListener('pagehide', () => { suspended = true; refresh(); });
  window.addEventListener('pageshow', () => { suspended = false; refresh(); });
  useArrival();
})();
