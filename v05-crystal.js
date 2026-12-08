'use strict';

(() => {
  const root = document.documentElement;
  const stage = document.querySelector('.v05-home-stage');
  if (!stage) return;
  const small = matchMedia('(max-width: 680px)');
  const phases = [...stage.querySelectorAll('[data-crystal-phase]')];
  let visible = true;
  let ready = false;

  function refresh() {
    const active = ready && visible && !document.hidden &&
      root.dataset.liquidMotion === 'on' && root.dataset.liquidQuality !== 'eco';
    for (const image of phases) {
      if (active) {
        const source = small.matches ? image.dataset.crystalMobile : image.dataset.crystalPhase;
        if (image.getAttribute('src') !== source) {
          image.classList.remove('v05-crystal-ready');
          image.src = source;
        }
      }
    }
    stage.classList.toggle('v05-crystal-moving', active);
  }

  for (const image of phases) {
    image.addEventListener('load', () => image.classList.add('v05-crystal-ready'));
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh(); }).observe(stage);
  }
  small.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('mamourart:motionchange', refresh);
  function deferPhases() {
    // Let the first image paint before downloading the second physical light phase.
    setTimeout(() => { ready = true; refresh(); }, 2300);
  }
  if (document.readyState === 'complete') deferPhases();
  else window.addEventListener('load', deferPhases, { once: true });
})();
