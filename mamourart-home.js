'use strict';

const legacySections = new Set([
  'services', 'services-title', 'projects', 'projects-title', 'approach', 'approach-title',
  'about', 'about-title', 'contact', 'contact-title', 'quoteResult'
]);

function restoreSoftwareLink() {
  const { hash, search } = window.location;
  if (!legacySections.has(hash.slice(1))) return false;
  window.location.replace(document.documentElement.dataset.softwareStudio + search + hash);
  return true;
}

async function prepareOffline() {
  if (!('serviceWorker' in navigator)) return false;
  const formats = new URLSearchParams();
  const logo = document.querySelector('.mam-nav-brand img');
  await logo.decode();
  if (new URL(logo.currentSrc).pathname === '/mamourart-logo-180.png') {
    formats.set('banner', 'png');
    formats.set('logo', 'png');
  }
  const registration = await navigator.serviceWorker.register('/service-worker.js' + (formats.size ? `?${formats}` : ''));
  const worker = registration.installing || registration.waiting || registration.active;
  if (!worker) return false;
  await new Promise((resolve, reject) => {
    function checkState() {
      if (worker.state === 'activated') resolve();
      if (worker.state === 'redundant') reject(new Error('Offline installation failed'));
    }
    worker.addEventListener('statechange', checkState);
    checkState();
  });
  await navigator.serviceWorker.ready;
  return true;
}

function prepareFilm(motion, motionDisabled) {
  const film = document.querySelector('.film-stage video');
  if (!film.canPlayType('video/mp4')) return;
  const button = document.querySelector('.film-toggle');
  const connection = navigator.connection;
  let visible = !('IntersectionObserver' in window);
  let ready = false;
  let requested;
  let pending = false;
  button.hidden = false;

  function updateButton() {
    button.textContent = film.paused ? button.dataset.play : button.dataset.pause;
  }

  async function synchronize() {
    const constrained = connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType) || navigator.deviceMemory <= 2;
    const wantsPlayback = requested ?? (ready && !motionDisabled() && !constrained);
    if (!wantsPlayback || !visible || document.hidden || !navigator.onLine) {
      film.pause();
      return;
    }
    if (pending || !film.paused || film.error) return;
    pending = true;
    if (!film.hasAttribute('src')) film.src = film.dataset.src;
    try {
      await film.play();
    } catch (error) {
      if (error.name === 'NotAllowedError') requested = false;
    } finally {
      pending = false;
      updateButton();
    }
  }

  button.addEventListener('click', () => {
    requested = film.paused && !pending;
    synchronize();
  });
  film.addEventListener('playing', () => {
    film.parentElement.classList.add('is-playing');
    updateButton();
  });
  film.addEventListener('pause', () => {
    film.parentElement.classList.remove('is-playing');
    updateButton();
  });
  film.addEventListener('error', () => {
    film.parentElement.classList.remove('is-playing');
    button.hidden = true;
  });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .35;
      synchronize();
    }, { threshold: [.35] });
    observer.observe(film.parentElement);
  }
  document.addEventListener('visibilitychange', synchronize);
  function resetPlayback() {
    requested = undefined;
    synchronize();
  }
  motion.addEventListener?.('change', resetPlayback);
  window.addEventListener('mamourart:motionchange', resetPlayback);
  function enableAutomaticPlayback() {
    window.setTimeout(() => {
      ready = true;
      synchronize();
    }, 1400);
  }
  if (document.readyState === 'complete') enableAutomaticPlayback();
  else window.addEventListener('load', enableAutomaticPlayback, { once: true });
}

function enableJourney(motion, motionDisabled) {
  const progress = document.querySelector('.journey-progress');
  const film = document.querySelector('.film-stage');
  let frame;
  progress.hidden = false;
  function update() {
    frame = undefined;
    const distance = document.documentElement.scrollHeight - window.innerHeight;
    progress.value = distance > 0 ? 100 * window.scrollY / distance : 0;
    film.style.setProperty('--camera-drift', motionDisabled() ? '0px' : `${Math.min(window.scrollY * .035, 18)}px`);
  }
  function queueUpdate() {
    if (frame === undefined) frame = requestAnimationFrame(update);
  }
  window.addEventListener('scroll', queueUpdate, { passive: true });
  window.addEventListener('resize', queueUpdate);
  motion.addEventListener?.('change', queueUpdate);
  window.addEventListener('mamourart:motionchange', queueUpdate);
  update();
  if (!('IntersectionObserver' in window)) return;
  const titles = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('chapter-arrival');
      titles.unobserve(entry.target);
    }
  }, { threshold: .35 });
  document.querySelectorAll('.chapter-title').forEach(title => titles.observe(title));
}

if (!restoreSoftwareLink()) {
  window.addEventListener('hashchange', restoreSoftwareLink);
  window.mamourartOfflineReady = prepareOffline().catch(() => false);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motionDisabled = () => (document.documentElement.dataset.liquidMotion ?? (motion.matches ? 'off' : 'on')) === 'off';
  enableJourney(motion, motionDisabled);
  prepareFilm(motion, motionDisabled);
}
