(() => {
  const header = document.querySelector(".mam-nav-header");
  if (!header) return;

  const menu = header.querySelector(".mam-nav-toggle");
  const mainNavigation = header.querySelector(".mam-nav-links");
  const languages = header.querySelectorAll(".mam-nav-languages a");
  const desktop = window.matchMedia("(min-width: 981px)");
  const activeLanguage = () => document.documentElement.lang === "en" ? "en" : "fr";

  function setMenu(open) {
    menu.setAttribute("aria-expanded", String(open));
    const french = activeLanguage() === "fr";
    menu.setAttribute("aria-label", open
      ? (french ? "Fermer le menu" : "Close menu")
      : (french ? "Ouvrir le menu" : "Open menu"));
  }

  function localize() {
    const french = activeLanguage() === "fr";
    const suffix = french ? "Fr" : "En";
    for (const link of document.querySelectorAll("[data-mam-href-fr]")) {
      link.href = link.dataset["mamHref" + suffix];
    }
    for (const text of document.querySelectorAll("[data-mam-text-fr]")) {
      text.textContent = text.dataset["mamText" + suffix];
    }
    for (const nav of document.querySelectorAll("[data-mam-label-fr]")) {
      nav.setAttribute("aria-label", nav.dataset["mamLabel" + suffix]);
    }
    for (const link of languages) {
      if (link.lang === activeLanguage()) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    setMenu(menu.getAttribute("aria-expanded") === "true");
  }

  if (header.hasAttribute("data-mam-nav-localized")) {
    localize();
    new MutationObserver(localize).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang"],
    });
  }

  if (!header.hasAttribute("data-mam-legacy-menu")) {
    setMenu(false);
    menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"));
    mainNavigation.addEventListener("click", event => {
      if (event.target.closest("a")) setMenu(false);
    });
    document.addEventListener("click", event => {
      if (!mainNavigation.contains(event.target) && !menu.contains(event.target)) setMenu(false);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
        setMenu(false);
        menu.focus();
      }
    });
    desktop.addEventListener?.("change", event => {
      if (event.matches) setMenu(false);
    });
  }
  header.classList.add("mam-nav-ready");
})();
