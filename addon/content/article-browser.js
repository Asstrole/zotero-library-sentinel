/* Library Sentinel Standalone Article Browser Window — pure DOM & XUL content browser */
(function () {
  "use strict";

  const XHTML_NS = "http://www.w3.org/1999/xhtml";

  function el(doc, tag, cls, text) {
    const node = doc.createElementNS(XHTML_NS, tag);
    if (cls) node.setAttribute("class", cls);
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function safeHttpUrl(raw) {
    const s = String(raw || "").trim();
    if (!s || /[\x00-\x20\x7F"'<>]/.test(s)) return "";
    const UrlCtor =
      (typeof URL === "function" && URL) ||
      (typeof window !== "undefined" && window && typeof window.URL === "function" && window.URL) ||
      null;
    if (UrlCtor) {
      try {
        const u = new UrlCtor(s);
        if ((u.protocol !== "http:" && u.protocol !== "https:") || !u.hostname) return "";
        return s;
      } catch (_) {
        return "";
      }
    }
    return /^https?:\/\/[A-Za-z0-9[\].:-]+(?:[/?#][^\x00-\x20\x7F"'<>]*)?$/i.test(s) ? s : "";
  }

  function getZotero() {
    try {
      return (window.opener && window.opener.Zotero) || (typeof Zotero !== "undefined" ? Zotero : null);
    } catch (_) {
      return typeof Zotero !== "undefined" ? Zotero : null;
    }
  }

  function detectTheme() {
    try {
      if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.detectTheme === "function") {
        return AporiaPipelineGuideZotero.detectTheme(document);
      }
      if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) return "light";
    } catch (_) {}
    return "dark";
  }

  const state = {
    url: "",
    title: "Article Browser",
    work: null,
    theme: "dark",
  };

  function resolveBrowserWorkCandidate() {
    const urlInp = document.querySelector(".zls-article-browser-url");
    const currentUrl = safeHttpUrl((urlInp && urlInp.value) || state.url) || state.url || "";
    const baseWork = state.work && typeof state.work === "object" ? Object.assign({}, state.work) : {};
    if (!baseWork.title) {
      baseWork.title = state.title || currentUrl || "Article";
    }
    if (!baseWork.url && currentUrl) {
      baseWork.url = currentUrl;
    }
    if (!baseWork.doi && currentUrl) {
      const dm = /doi\.org\/(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)/i.exec(currentUrl);
      if (dm) baseWork.doi = dm[1];
    }
    return baseWork;
  }

  function syncFollowUpButtonState() {
    const fuBtn = document.querySelector(".zls-article-browser-followup-btn");
    if (!fuBtn) return;
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    const cand = resolveBrowserWorkCandidate();
    const queued =
      sentApi && typeof sentApi.findQueuedFollowUpItem === "function"
        ? sentApi.findQueuedFollowUpItem(cand)
        : null;
    const isQueued = Boolean(queued);
    fuBtn.classList.toggle("is-queued", isQueued);
    fuBtn.setAttribute("aria-pressed", isQueued ? "true" : "false");
    fuBtn.textContent = isQueued
      ? ("● ✓ Queued (" + (queued.shortReason || "Needs PDF") + ")")
      : "📌 + Follow-Up";
    fuBtn.setAttribute(
      "title",
      isQueued
        ? "Queued in 📌 Follow-Up & Manual Retrieval Queue — click to remove"
        : "Queue this article in 📌 Follow-Up & Manual Retrieval Queue (Library Proxy, ILL, or Verify)"
    );
  }

  function navigateBrowser(rawUrl, urlInput) {
    const clean = safeHttpUrl(rawUrl);
    if (!clean) return false;
    state.url = clean;
    if (urlInput) urlInput.value = clean;
    syncFollowUpButtonState();
    const browser = document.getElementById("zls-article-browser-frame");
    if (!browser) return false;
    try {
      if (typeof browser.loadURI === "function" && typeof Services !== "undefined" && Services.io) {
        const uri = Services.io.newURI(clean);
        const principal = Services.scriptSecurityManager
          ? Services.scriptSecurityManager.getSystemPrincipal()
          : null;
        browser.loadURI(uri, principal ? { triggeringPrincipal: principal } : undefined);
        return true;
      }
    } catch (_) {}
    try {
      browser.setAttribute("src", clean);
      return true;
    } catch (_) {}
    return false;
  }

  function applyTheme(theme) {
    state.theme = theme === "light" ? "light" : "dark";
    const root = document.getElementById("zls-browser-root");
    if (root) root.setAttribute("data-theme", state.theme);
    document.documentElement.setAttribute("data-theme", state.theme);
  }

  function renderToolbar() {
    const bar = document.getElementById("zls-browser-bar");
    if (!bar) return;
    bar.textContent = "";

    const backBtn = el(document, "button", "zls-btn zls-article-browser-nav-btn", "←");
    backBtn.setAttribute("type", "button");
    backBtn.setAttribute("title", "Back");
    backBtn.addEventListener("click", () => {
      const b = document.getElementById("zls-article-browser-frame");
      try { if (b && b.canGoBack) b.goBack(); } catch (_) {}
    });
    bar.appendChild(backBtn);

    const fwdBtn = el(document, "button", "zls-btn zls-article-browser-nav-btn", "→");
    fwdBtn.setAttribute("type", "button");
    fwdBtn.setAttribute("title", "Forward");
    fwdBtn.addEventListener("click", () => {
      const b = document.getElementById("zls-article-browser-frame");
      try { if (b && b.canGoForward) b.goForward(); } catch (_) {}
    });
    bar.appendChild(fwdBtn);

    const reloadBtn = el(document, "button", "zls-btn zls-article-browser-nav-btn", "↻");
    reloadBtn.setAttribute("type", "button");
    reloadBtn.setAttribute("title", "Reload page");
    bar.appendChild(reloadBtn);

    const urlInp = el(document, "input", "zls-input zls-article-browser-url");
    urlInp.setAttribute("type", "text");
    urlInp.setAttribute("placeholder", "https://doi.org/...");
    urlInp.value = state.url || "";
    urlInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        const raw = String(urlInp.value || "").trim();
        if (!raw) return;
        if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) && !/^https?:\/\//i.test(raw)) {
          urlInp.value = state.url || "";
          return;
        }
        const candidate = /^https?:\/\//i.test(raw) ? raw : ("https://" + raw);
        navigateBrowser(candidate, urlInp);
      }
    });
    bar.appendChild(urlInp);

    reloadBtn.addEventListener("click", () => {
      const b = document.getElementById("zls-article-browser-frame");
      try {
        if (b && typeof b.reload === "function") {
          b.reload();
          return;
        }
      } catch (_) {}
      if (state.url) navigateBrowser(state.url, urlInp);
    });

    const fuBtn = el(document, "button", "zls-btn zls-article-browser-followup-btn", "📌 + Follow-Up");
    fuBtn.setAttribute("type", "button");
    fuBtn.setAttribute("aria-pressed", "false");
    fuBtn.addEventListener("click", async () => {
      const z = getZotero();
      const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
      if (!sentApi) return;
      const cand = resolveBrowserWorkCandidate();
      const existing =
        typeof sentApi.findQueuedFollowUpItem === "function" ? sentApi.findQueuedFollowUpItem(cand) : null;
      if (existing && typeof sentApi.unqueueFollowUpItem === "function") {
        await sentApi.unqueueFollowUpItem(cand);
      } else if (typeof sentApi.queueFollowUpItem === "function") {
        await sentApi.queueFollowUpItem(cand, {
          citekey: cand.citekey || "",
          itemKey: cand.itemKey || "",
        });
      }
      syncFollowUpButtonState();
    });
    bar.appendChild(fuBtn);

    const extBtn = el(document, "button", "zls-btn zls-article-browser-ext-btn", "↗ System Browser");
    extBtn.setAttribute("type", "button");
    extBtn.setAttribute("title", "Open current URL in your external system browser");
    extBtn.addEventListener("click", () => {
      const target = safeHttpUrl(urlInp.value || state.url);
      if (!target) return;
      const z = getZotero();
      if (z && typeof z.launchURL === "function") {
        z.launchURL(target);
      }
    });
    bar.appendChild(extBtn);
    syncFollowUpButtonState();
  }

  const api = {
    applyArgs(args) {
      const a = args && typeof args === "object" ? args : {};
      const nextUrl = safeHttpUrl(a.url);
      if (a.title) {
        state.title = String(a.title).slice(0, 90);
        document.title = "Library Sentinel — " + state.title;
      }
      if (a.work !== undefined) {
        state.work = a.work && typeof a.work === "object" ? Object.assign({}, a.work) : null;
      } else if (nextUrl && nextUrl !== state.url) {
        state.work = null;
      }
      renderToolbar();
      if (nextUrl) {
        const urlInp = document.querySelector(".zls-article-browser-url");
        navigateBrowser(nextUrl, urlInp);
      }
    },
    init() {
      applyTheme(detectTheme());
      const args = window.arguments && window.arguments[0] ? window.arguments[0] : {};
      api.applyArgs(args);
      if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.bindZoteroThemeWatcher === "function") {
        AporiaPipelineGuideZotero.bindZoteroThemeWatcher(
          document,
          (nextTheme) => applyTheme(nextTheme),
          document.getElementById("zls-browser-root"),
          { persistent: true }
        );
      }
    },
  };

  window.SentinelArticleBrowserUI = api;
})();
