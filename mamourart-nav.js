(() => {
  const root = document.documentElement;
  const languageGroups = ".v05-languages, .mam-nav-languages";
  const activeLanguage = () => ["en", "ar"].includes(root.lang) ? root.lang : "fr";

  document.addEventListener("click", event => {
    const link = event.target.closest?.("a[hreflang]");
    if (!link?.closest(languageGroups) || !["fr", "en", "ar"].includes(link.hreflang)) return;
    try { localStorage.setItem("mamourart-language", link.hreflang); }
    catch { /* The language links stay usable without storage. */ }
  });

  const canonical = document.querySelector("[data-mam-variant-canonical]");
  if (canonical) {
    const updateCanonical = () => {
      canonical.href = document.querySelector(`head link[hreflang="${activeLanguage()}"]`).href;
    };
    updateCanonical();
    new MutationObserver(updateCanonical).observe(root, { attributes: true, attributeFilter: ["lang"] });
  }

  const header = document.querySelector(".mam-nav-header");
  if (!header) return;

  const menu = header.querySelector(".mam-nav-toggle");
  const mainNavigation = header.querySelector(".mam-nav-links");
  const languages = header.querySelectorAll(".mam-nav-languages a");
  const desktop = window.matchMedia("(min-width: 981px)");
  const menuLabels = {
    fr: ["Ouvrir le menu", "Fermer le menu"],
    en: ["Open menu", "Close menu"],
    ar: ["فتح القائمة", "إغلاق القائمة"],
  };

  function setMenu(open) {
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-label", menuLabels[activeLanguage()][Number(open)]);
  }

  function localize() {
    const language = activeLanguage();
    for (const [field, attribute] of [["href", "href"], ["text", null], ["label", "aria-label"]]) {
      for (const item of document.querySelectorAll(`[data-mam-${field}-${language}]`)) {
        const value = item.getAttribute(`data-mam-${field}-${language}`);
        if (attribute) item.setAttribute(attribute, value);
        else item.textContent = value;
      }
    }
    for (const link of languages) {
      if (link.lang === language) link.setAttribute("aria-current", "page");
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
