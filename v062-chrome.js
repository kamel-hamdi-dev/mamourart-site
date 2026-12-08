'use strict';

(() => {
  const engine = window.MamourartBroadcast;
  if (!engine) return;

  for (const scene of document.querySelectorAll('.v062-chrome')) {
    const surface = scene.parentElement;
    const video = scene.querySelector('.v062-chrome-video');
    const poster = scene.querySelector('.v062-chrome-poster img');
    const player = video ? engine.media(video, ({ playing }) => {
      scene.toggleAttribute('data-chrome-playing', playing);
    }, () => poster.decode?.().catch(() => {})) : null;
    const supportsPointer = scene.dataset.chromeScene !== 'editorial';
    const pointer = [.5, .5];
    let enabled = false;
    let dirty = false;

    function move() {
      const amplitude = scene.dataset.chromeScene === 'portal' ? 5 : 10;
      scene.style.setProperty('--chrome-x', `${(pointer[0] - .5) * amplitude}px`);
      scene.style.setProperty('--chrome-y', `${(pointer[1] - .5) * amplitude}px`);
      dirty = false;
    }

    engine.observe(scene, {
      change(state) {
        enabled = state.active && !state.saveData;
        const staticShot = !player && scene.dataset.chromeScene !== 'portal';
        scene.toggleAttribute('data-chrome-drift', state.enabled && !state.saveData && staticShot);
        player?.sync({ ...state, active: enabled, enabled: state.enabled && !state.saveData });
        if (!enabled) {
          pointer[0] = .5;
          pointer[1] = .5;
          move();
        }
      },
      wantsFrame: () => enabled && dirty,
      draw: move
    });

    if (supportsPointer) engine.bindPointer(surface, ([x, y]) => {
      if (!enabled) return;
      pointer[0] = x;
      pointer[1] = y;
      dirty = true;
      engine.requestFrame();
    });
  }
})();
