'use strict';

(() => {
  const engine = window.MamourartBroadcast;
  const emblem = document.querySelector('.v07-emblem');
  const poster = emblem?.querySelector('img');
  const video = emblem?.querySelector('video');
  if (!engine || !poster || !video) return;

  const key = 'mamourart-v07-signature-seen';
  let finished = false;
  try { finished = sessionStorage.getItem(key) === '1'; } catch { /* The poster remains available. */ }
  if (finished) return;

  const player = engine.media(video, ({ playing }) => {
    emblem.toggleAttribute('data-emblem-playing', playing && !finished);
  }, () => poster.decode?.().catch(() => {}));

  video.addEventListener('ended', () => {
    finished = true;
    try { sessionStorage.setItem(key, '1'); } catch { /* A visit may have storage disabled. */ }
    emblem.removeAttribute('data-emblem-playing');
    player.sync({ active: false, enabled: false });
  }, { once: true });

  engine.observe(emblem, {
    change(state) {
      if (!finished) player.sync(state);
    }
  });
})();
