'use strict';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const artwork = document.querySelector('[data-studio-film]');

function prepareStudioFilm(stage) {
  const film = stage.querySelector('video');
  if (!film.canPlayType('video/mp4')) return;
  const button = stage.querySelector('.sculpture-film-toggle');
  const connection = navigator.connection;
  let visible = !('IntersectionObserver' in window);
  let ready = false;
  let requested;
  let pending = false;
  button.hidden = false;

  function synchronize() {
    const motionOff = reducedMotion.matches || document.documentElement.dataset.liquidMotion === 'off';
    const lowBandwidth = connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType) || navigator.deviceMemory <= 2;
    const shouldPlay = requested ?? (ready && !motionOff && !lowBandwidth);
    if (!shouldPlay || !visible || document.hidden || !navigator.onLine) {
      film.pause();
      return;
    }

    if (pending || !film.paused || film.error) return;
    pending = true;
    if (!film.hasAttribute('src')) film.src = film.dataset.src;
    film.play().catch((error) => {
      if (error.name === 'NotAllowedError') requested = false;
    }).finally(() => { pending = false; });
  }

  button.addEventListener('click', () => {
    requested = film.paused && !pending;
    synchronize();
  });
  film.addEventListener('playing', () => {
    stage.classList.add('is-playing');
    button.textContent = button.dataset.pause;
  });
  film.addEventListener('pause', () => {
    stage.classList.remove('is-playing');
    button.textContent = button.dataset.play;
  });
  film.addEventListener('error', () => {
    stage.classList.remove('is-playing');
    button.hidden = true;
  });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .4;
      synchronize();
    }, { threshold: [.4] });
    observer.observe(stage.querySelector('.sculpture-media'));
  }

  function resetPlayback() {
    requested = undefined;
    synchronize();
  }
  reducedMotion.addEventListener('change', resetPlayback);
  window.addEventListener('mamourart:motionchange', resetPlayback);
  window.addEventListener('online', synchronize);
  window.addEventListener('offline', synchronize);
  document.addEventListener('visibilitychange', synchronize);

  const enableAutomaticPlayback = () => {
    ready = true;
    synchronize();
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(enableAutomaticPlayback);
  else window.addEventListener('load', enableAutomaticPlayback, { once: true });
}

if (artwork) prepareStudioFilm(artwork);

if ('IntersectionObserver' in window && !reducedMotion.matches) {
  const entrance = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('section-arrived');
      observer.unobserve(entry.target);
    }
  }, { threshold: .15 });

  document.querySelectorAll('.section-title, .stage-visual, .lab-visual').forEach((item) => entrance.observe(item));
}
