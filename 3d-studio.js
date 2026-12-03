'use strict';

const studioNav = document.querySelector('.site-nav');
const menuButton = document.querySelector('.menu-toggle');
const compactNav = window.matchMedia('(max-width: 65.999rem)');

if (studioNav && menuButton) {
  const setMenu = (open) => {
    menuButton.setAttribute('aria-expanded', String(open));
    studioNav.hidden = compactNav.matches && !open;
  };

  const adaptMenu = () => {
    const focusWasInNav = studioNav.contains(document.activeElement);
    const focusWasOnButton = document.activeElement === menuButton;
    menuButton.hidden = !compactNav.matches;
    setMenu(false);
    if (compactNav.matches && focusWasInNav) menuButton.focus();
    if (!compactNav.matches && focusWasOnButton) studioNav.querySelector('a')?.focus();
  };

  adaptMenu();
  compactNav.addEventListener('change', adaptMenu);

  menuButton.addEventListener('click', () => {
    setMenu(menuButton.getAttribute('aria-expanded') === 'false');
  });

  studioNav.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || !compactNav.matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const section = document.getElementById(link.hash.slice(1));
    if (section) {
      section.tabIndex = -1;
      section.focus({preventScroll: true});
    }
    setMenu(false);
  });

  document.querySelector('.studio-header')?.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !compactNav.matches || studioNav.hidden) return;
    setMenu(false);
    menuButton.focus();
  });
}

const hero = document.querySelector('.hero');
const sculpture = document.querySelector('.hero-art img');
const canTilt = window.matchMedia('(min-width: 52rem) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');

if (hero && sculpture) {
  let bounds;
  let cursor;
  let frame = 0;

  const reset = () => {
    window.cancelAnimationFrame(frame);
    frame = 0;
    bounds = undefined;
    sculpture.style.removeProperty('--art-x');
    sculpture.style.removeProperty('--art-y');
  };

  hero.addEventListener('pointermove', (event) => {
    if (!canTilt.matches || event.pointerType !== 'mouse') return;
    bounds ??= hero.getBoundingClientRect();
    cursor = {x: event.clientX, y: event.clientY};
    if (frame) return;
    frame = window.requestAnimationFrame(() => {
      const x = (cursor.x - bounds.left) / bounds.width - .5;
      const y = (cursor.y - bounds.top) / bounds.height - .5;
      sculpture.style.setProperty('--art-x', `${(-y * 3.5).toFixed(2)}deg`);
      sculpture.style.setProperty('--art-y', `${(x * 5).toFixed(2)}deg`);
      frame = 0;
    });
  }, {passive: true});

  hero.addEventListener('pointerleave', reset);
  window.addEventListener('resize', reset, {passive: true});
  canTilt.addEventListener('change', reset);
}

if ('IntersectionObserver' in window && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  const entrance = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('section-arrived');
      observer.unobserve(entry.target);
    }
  }, {threshold: .15});

  document.querySelectorAll('.section-title, .stage-visual, .lab-visual').forEach((item) => entrance.observe(item));
}
