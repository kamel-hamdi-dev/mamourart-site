'use strict';

(() => {
  const film = document.querySelector('[data-v05-film]');
  if (!film) return;
  const video = film.querySelector('video');
  const error = film.querySelector('[data-film-error]');

  function showLinkedFilm() {
    if (location.hash === '#sapphire-film') film.open = true;
  }

  function pauseFilm() {
    if (!video.paused) video.pause();
  }

  window.addEventListener('hashchange', showLinkedFilm);
  showLinkedFilm();
  film.addEventListener('toggle', () => {
    if (!film.open) pauseFilm();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseFilm();
  });
  window.addEventListener('pagehide', pauseFilm);

  function reportPlaybackError() {
    error.hidden = false;
  }

  video.addEventListener('error', reportPlaybackError);
  video.querySelector('source').addEventListener('error', reportPlaybackError);
  video.addEventListener('playing', () => { error.hidden = true; });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) pauseFilm();
    });
    observer.observe(video);
  }
})();
