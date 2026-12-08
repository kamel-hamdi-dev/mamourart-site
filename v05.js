(() => {
  const menu = document.querySelector('.v05-mobile-nav');
  menu?.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menu.open) return;
    event.preventDefault();
    menu.open = false;
    menu.querySelector('summary').focus();
  });

  const legacyHome = document.querySelector('[data-legacy-home]');
  const search = new URLSearchParams(location.search);
  if (legacyHome) {
    try {
      const arrival = Number(sessionStorage.getItem('mamourart-water-arrival'));
      sessionStorage.removeItem('mamourart-water-arrival');
      if (Date.now() - arrival < 4500 && document.documentElement.dataset.liquidMotion === 'on') {
        document.documentElement.classList.add('v05-water-arrival');
      }
    } catch { /* The home page stays usable without storage. */ }
    const result = legacyHome.querySelector('#quoteResult');
    const status = search.get('contact_status');
    const submitted = status === 'sent' || status === 'error';
    const anchor = document.getElementById(location.hash.slice(1));
    if (submitted) {
      result.textContent = result.dataset[status];
      result.hidden = false;
      legacyHome.querySelector('.v05-contact-return').hidden = false;
      if (anchor === result) {
        requestAnimationFrame(() => result.focus());
      }
    } else if (anchor?.dataset.homeRoute) {
      location.replace(anchor.dataset.homeRoute);
    }
  }
  const contactService = document.querySelector('.v05-contact-shell select[name="service"]');
  if (contactService && search.get('studio') === '3d' && !contactService.value) {
    contactService.value = 'other';
  }

  // Content remains fully rendered until a later chapter first enters the screen.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        if (document.documentElement.dataset.liquidMotion === 'on' && !document.hidden) {
          entry.target.classList.add('v05-revealed');
        }
      }
    }, { threshold: 0.13 });
    document.querySelectorAll('[data-reveal]').forEach((section) => observer.observe(section));
  }
})();
