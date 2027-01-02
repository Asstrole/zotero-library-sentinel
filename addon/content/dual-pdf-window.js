/* Library Sentinel 2-Document Dual-PDF Side-by-Side Comparison Stage — pure DOM & XUL/HTML builders */
(function () {
  "use strict";

  const XHTML_NS = "http://www.w3.org/1999/xhtml";

  function el(doc, tag, cls, text) {
    const node =
      typeof doc.createElementNS === "function"
        ? doc.createElementNS(XHTML_NS, tag)
        : doc.createElement(tag);
    if (cls) node.setAttribute("class", cls);
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function getZotero() {
    try {
      if (typeof window !== "undefined" && window) {
        if (window.Zotero) return window.Zotero;
        let cur = window.opener;
        for (let hop = 0; hop < 4 && cur; hop++) {
          if (cur.Zotero) return cur.Zotero;
          cur = cur.opener;
        }
      }
      if (typeof Zotero !== "undefined" && Zotero) return Zotero;
      if (typeof Services !== "undefined" && Services && Services.wm && typeof Services.wm.getMostRecentWindow === "function") {
        const mainWin = Services.wm.getMostRecentWindow("navigator:browser");
        if (mainWin && mainWin.Zotero) return mainWin.Zotero;
      }
    } catch (_) {}
    return typeof Zotero !== "undefined" ? Zotero : null;
  }

  function getSharedGuideApi() {
    try {
      const z = getZotero();
      if (z && z.AporiaPipelineGuideZotero) return z.AporiaPipelineGuideZotero;
    } catch (_) {}
    if (typeof window !== "undefined" && window && window.AporiaPipelineGuideZotero) {
      return window.AporiaPipelineGuideZotero;
    }
    if (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) {
      return AporiaPipelineGuideZotero;
    }
    return null;
  }

  function detectTheme() {
    try {
      const pgz = getSharedGuideApi();
      if (pgz && typeof pgz.detectTheme === "function" && typeof document !== "undefined") {
        return pgz.detectTheme(document) === "light" ? "light" : "dark";
      }
      if (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {
        return "light";
      }
    } catch (_) {}
    return "dark";
  }

  function safeFileViewerUrl(rawUrl) {
    const s = String(rawUrl || "").trim();
    if (!s || /[\x00-\x20\x7F"'<>]/.test(s)) return "";
    if (/^file:\/\//i.test(s)) return s;
    return "";
  }

  const state = {
    theme: "dark",
    viewMode: "hybrid", // "hybrid" | "text" | "pdf"
    syncScroll: true,
    uvSkimEnabled: true,
    uvChannels: { query: true, study: true, methods: true, imrad: true },
    uvChannelColors: { query: "teal", study: "violet", methods: "amber", imrad: "sky" },
    uvDimStrength: "balanced",
    uvCustomTerms: [],
    uvQueryText: "",
    statusMsg: "",
    left: {
      descriptor: null,
      pages: [],
      fullText: "",
      loading: false,
      hitCursor: 0,
      totalHits: 0,
    },
    right: {
      descriptor: null,
      pages: [],
      fullText: "",
      loading: false,
      hitCursor: 0,
      totalHits: 0,
    },
  };

  let _syncScrollLock = false;
  let _unsubUvStore = null;
  let _syncingUvLocal = false;

  function pullUvLensFromStore() {
    const pgz = getSharedGuideApi();
    if (!pgz || typeof pgz.getZoteroUvLensStore !== "function") return false;
    try {
      const store = pgz.getZoteroUvLensStore(typeof window !== "undefined" ? window : null);
      const s = store && store.state;
      if (!s || typeof s !== "object") return false;
      state.uvSkimEnabled = s.uvEnabled !== false;
      state.uvChannels = {
        query: !s.channels || s.channels.query !== false,
        study: !s.channels || s.channels.study !== false,
        methods: !s.channels || s.channels.methods !== false,
        imrad: !s.channels || s.channels.imrad !== false,
      };
      state.uvChannelColors = Object.assign(
        { query: "teal", study: "violet", methods: "amber", imrad: "sky" },
        s.channelColors || {}
      );
      state.uvDimStrength = String(s.dimStrength || "balanced");
      state.uvCustomTerms = Array.isArray(s.customTerms) ? s.customTerms.slice() : [];
      return true;
    } catch (_) {
      return false;
    }
  }

  function pushUvLensToStore() {
    const pgz = getSharedGuideApi();
    if (!pgz || typeof pgz.updateZoteroUvLens !== "function") return false;
    _syncingUvLocal = true;
    try {
      pgz.updateZoteroUvLens(typeof window !== "undefined" ? window : null, (d) => {
        d.uvEnabled = Boolean(state.uvSkimEnabled);
        d.channels = Object.assign({}, state.uvChannels);
        d.channelColors = Object.assign({}, d.channelColors || {}, state.uvChannelColors);
        d.dimStrength = state.uvDimStrength || "balanced";
        d.customTerms = Array.isArray(state.uvCustomTerms) ? state.uvCustomTerms.slice() : [];
      });
      return true;
    } catch (_) {
      return false;
    } finally {
      _syncingUvLocal = false;
    }
  }

  function bindUvLensSubscription() {
    if (_unsubUvStore) return;
    const pgz = getSharedGuideApi();
    if (!pgz || typeof pgz.subscribeZoteroUvLens !== "function") return;
    try {
      const targetWin = typeof window !== "undefined" ? window : null;
      if (typeof pgz.ensureZoteroUvLensHydrated === "function") {
        void pgz.ensureZoteroUvLensHydrated(targetWin);
      }
      _unsubUvStore = pgz.subscribeZoteroUvLens(targetWin, () => {
        if (_syncingUvLocal) return;
        if (pullUvLensFromStore()) render();
      });
      if (targetWin && typeof targetWin.addEventListener === "function") {
        targetWin.addEventListener(
          "unload",
          () => {
            if (typeof _unsubUvStore === "function") {
              try { _unsubUvStore(); } catch (_) {}
              _unsubUvStore = null;
            }
          },
          { once: true }
        );
      }
    } catch (_) {}
  }

  async function loadSideSource(sideKey, sourceSpec) {
    const paneState = sideKey === "right" ? state.right : state.left;
    if (!sourceSpec) {
      paneState.descriptor = null;
      paneState.pages = [];
      paneState.fullText = "";
      paneState.loading = false;
      paneState.hitCursor = 0;
      paneState.totalHits = 0;
      render();
      return;
    }
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    paneState.loading = true;
    render();
    try {
      if (sentApi && typeof sentApi.getDualPdfComparisonPages === "function") {
        const loaded = await sentApi.getDualPdfComparisonPages(sourceSpec);
        paneState.descriptor = (loaded && loaded.descriptor) || null;
        paneState.pages = (loaded && Array.isArray(loaded.pages) && loaded.pages) || [];
        paneState.fullText = String((loaded && loaded.fullText) || "");
      } else if (typeof sourceSpec === "object") {
        paneState.descriptor = Object.assign(
          {
            title: String(sourceSpec.title || "Selected Document"),
            fileUrl: safeFileViewerUrl(sourceSpec.fileUrl || ""),
            hasPdf: true,
          },
          sourceSpec
        );
        const rawTxt = String(sourceSpec.fullText || sourceSpec.abstractText || "");
        paneState.fullText = rawTxt;
        paneState.pages = rawTxt ? [{ pageNumber: 1, text: rawTxt }] : [];
      }
      paneState.hitCursor = 0;
    } catch (err) {
      state.statusMsg = "Could not load comparison source: " + String((err && err.message) || err);
    } finally {
      paneState.loading = false;
      render();
    }
  }

  function swapLeftAndRightPanes() {
    const leftScroll = document && document.querySelector(".zls-dual-text-scroll-left");
    const rightScroll = document && document.querySelector(".zls-dual-text-scroll-right");
    const leftRatio =
      leftScroll && leftScroll.scrollHeight > leftScroll.clientHeight
        ? leftScroll.scrollTop / (leftScroll.scrollHeight - leftScroll.clientHeight)
        : 0;
    const rightRatio =
      rightScroll && rightScroll.scrollHeight > rightScroll.clientHeight
        ? rightScroll.scrollTop / (rightScroll.scrollHeight - rightScroll.clientHeight)
        : 0;

    const tmp = Object.assign({}, state.left);
    state.left = Object.assign({}, state.right);
    state.right = tmp;
    state.statusMsg = "Swapped Left and Right comparison panes.";
    render();

    const nextLeft = document && document.querySelector(".zls-dual-text-scroll-left");
    const nextRight = document && document.querySelector(".zls-dual-text-scroll-right");
    if (nextLeft && nextLeft.scrollHeight > nextLeft.clientHeight) {
      nextLeft.scrollTop = Math.round(rightRatio * (nextLeft.scrollHeight - nextLeft.clientHeight));
    }
    if (nextRight && nextRight.scrollHeight > nextRight.clientHeight) {
      nextRight.scrollTop = Math.round(leftRatio * (nextRight.scrollHeight - nextRight.clientHeight));
    }
  }

  function syncProportionalScroll(sourceSide) {
    if (!state.syncScroll || _syncScrollLock || typeof document === "undefined") return;
    const srcSelector = ".zls-dual-text-scroll-" + sourceSide;
    const dstSide = sourceSide === "left" ? "right" : "left";
    const dstSelector = ".zls-dual-text-scroll-" + dstSide;
    const srcEl = document.querySelector(srcSelector);
    const dstEl = document.querySelector(dstSelector);
    if (!srcEl || !dstEl) return;
    const srcMax = Math.max(1, (Number(srcEl.scrollHeight) || 0) - (Number(srcEl.clientHeight) || 0));
    const dstMax = Math.max(0, (Number(dstEl.scrollHeight) || 0) - (Number(dstEl.clientHeight) || 0));
    const ratio = Math.max(0, Math.min(1, (Number(srcEl.scrollTop) || 0) / srcMax));
    _syncScrollLock = true;
    try {
      dstEl.scrollTop = Math.round(ratio * dstMax);
    } finally {
      setTimeout(() => {
        _syncScrollLock = false;
      }, 12);
    }
  }

  function buildUvTermsForStage() {
    const core = typeof window !== "undefined" && window.LibrarySentinelCore ? window.LibrarySentinelCore : null;
    if (!core || typeof core.extractUvSkimTerms !== "function") return [];
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    const studySeeds =
      sentApi && typeof sentApi.getActiveStudyFrontierSeeds === "function"
        ? sentApi.getActiveStudyFrontierSeeds()
        : { seeds: [] };
    const rawSeeds = Array.isArray(studySeeds && studySeeds.seeds) ? studySeeds.seeds : [];
    const studyObjectives = rawSeeds.map((sd) => ({
      label: String((sd && sd.label) || ""),
      keywords: sd && sd.query ? [String(sd.query)] : [],
      armed: true,
    }));
    const leftTitle = state.left && state.left.descriptor ? String(state.left.descriptor.title || "") : "";
    const rightTitle = state.right && state.right.descriptor ? String(state.right.descriptor.title || "") : "";
    const extracted = core.extractUvSkimTerms({
      queryText: state.uvQueryText || "",
      snowballTitle: [leftTitle, rightTitle].filter(Boolean).join(" "),
      studyObjectives,
      customTerms: Array.isArray(state.uvCustomTerms) ? state.uvCustomTerms : [],
    });
    return extracted && Array.isArray(extracted.terms) ? extracted.terms : [];
  }

  function renderUvIlluminatedPageText(doc, textStr, uvTerms) {
    const core = typeof window !== "undefined" && window.LibrarySentinelCore ? window.LibrarySentinelCore : null;
    const pgz = getSharedGuideApi();
    const uvOn = Boolean(state.uvSkimEnabled);
    const body = el(
      doc,
      "div",
      "zls-dual-page-prose zls-uv-abstract-prose" + (uvOn ? " is-uv-active is-uv-on" : " is-uv-off")
    );
    if (pgz && typeof pgz.applyZoteroUvLensCssVars === "function") {
      try {
        pgz.applyZoteroUvLensCssVars(body, typeof window !== "undefined" ? window : null, state.theme === "light");
      } catch (_) {}
    }
    if (!uvOn || !core || typeof core.segmentAbstractForUvSkim !== "function") {
      body.textContent = String(textStr || "");
      return { node: body, hitCount: 0 };
    }
    const segRes = core.segmentAbstractForUvSkim(String(textStr || ""), {
      uvEnabled: true,
      channels: state.uvChannels,
      terms: Array.isArray(uvTerms) ? uvTerms : [],
    });
    const segments = segRes && Array.isArray(segRes.segments) ? segRes.segments : null;
    if (!segments || !segments.length) {
      body.textContent = String(textStr || "");
      return { node: body, hitCount: 0 };
    }
    let hitCount = 0;
    const imradAllowed = state.uvChannels.imrad !== false;
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (!seg || !seg.text) continue;
      const kind = String(seg.kind || seg.channel || "plain");
      if (kind !== "plain" && !(kind === "imrad" && !imradAllowed)) {
        hitCount++;
        const tok = el(doc, "span", "zls-uv-tok zls-uv-hit is-uv-" + kind, seg.text);
        tok.setAttribute("data-uv-channel", kind);
        body.appendChild(tok);
      } else {
        body.appendChild(el(doc, "span", "zls-uv-plain zls-uv-dim", seg.text));
      }
    }
    return { node: body, hitCount };
  }

  async function pickLocalPdfForSide(sideKey) {
    let chosenPath = "";
    try {
      if (typeof ChromeUtils !== "undefined" && typeof ChromeUtils.importESModule === "function") {
        try {
          const mod = ChromeUtils.importESModule("chrome://zotero/content/modules/filePicker.mjs");
          const FP = mod && mod.FilePicker;
          if (typeof FP === "function") {
            const fp = new FP();
            fp.init(window, "Choose Local PDF for Side-by-Side Comparison", fp.modeOpen);
            if (typeof fp.appendFilter === "function") fp.appendFilter("PDF Documents (*.pdf)", "*.pdf");
            const rv = await fp.show();
            if (rv !== fp.returnOK || !fp.file) return;
            chosenPath = typeof fp.file === "string" ? fp.file : String(fp.file.path || "");
          }
        } catch (_) {}
      }
      if (!chosenPath && typeof Components !== "undefined" && Components.classes && Components.classes["@mozilla.org/filepicker;1"]) {
        const nsIFP = Components.interfaces.nsIFilePicker;
        const fp = Components.classes["@mozilla.org/filepicker;1"].createInstance(nsIFP);
        fp.init((window && window.browsingContext) || window, "Choose Local PDF for Side-by-Side Comparison", nsIFP.modeOpen);
        if (typeof fp.appendFilter === "function") fp.appendFilter("PDF Documents (*.pdf)", "*.pdf");
        const rv = await new Promise((resolve) => fp.open(resolve));
        if (rv !== nsIFP.returnOK || !fp.file || !fp.file.path) return;
        chosenPath = String(fp.file.path);
      }
    } catch (_) {}
    if (chosenPath) {
      await loadSideSource(sideKey, { isLocalFile: true, filePath: chosenPath });
    }
  }

  async function openDualSourcePickerModal(sideKey) {
    const doc = typeof document !== "undefined" ? document : null;
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    if (!doc) return;

    const prev = doc.getElementById("zls-dual-source-modal-backdrop");
    if (prev && prev.parentNode) prev.parentNode.removeChild(prev);

    let sources = [];
    if (sentApi && typeof sentApi.listHarvestableSources === "function") {
      try {
        sources = ((await sentApi.listHarvestableSources()) || []).filter((s) => s && (s.hasPdf || s.sourceType === "pdf" || s.title));
      } catch (_) {}
    } else if (sentApi && typeof sentApi.listAnchorPaperItems === "function") {
      try {
        sources = (await sentApi.listAnchorPaperItems()) || [];
      } catch (_) {}
    }

    const hostRoot = doc.getElementById("zls-dual-pdf-root") || doc.body || doc.documentElement;
    const backdrop = el(doc, "div", "zls-dest-modal-backdrop zls-followup-modal-backdrop zls-dual-source-backdrop");
    backdrop.setAttribute("id", "zls-dual-source-modal-backdrop");
    backdrop.setAttribute("data-theme", state.theme);

    const dialog = el(doc, "div", "zls-dest-modal-dialog zls-followup-dialog zls-dual-source-dialog");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", (sideKey === "right" ? "Right" : "Left") + " Source Picker");
    backdrop.appendChild(dialog);

    let filterQuery = "";
    let pdfOnly = true;

    const closeModal = () => {
      doc.removeEventListener("keydown", onEsc, true);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    };
    const onEsc = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeModal();
      }
    };
    backdrop.__aaClose = closeModal;
    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) closeModal();
    });
    doc.addEventListener("keydown", onEsc, true);

    const paintPicker = () => {
      dialog.textContent = "";
      const head = el(doc, "div", "zls-dest-modal-head zls-followup-modal-head");
      const titleCol = el(doc, "div", "zls-dest-modal-title-col");
      titleCol.appendChild(
        el(doc, "div", "zls-dest-modal-title", (sideKey === "right" ? "Right" : "Left") + " Comparison Source Picker")
      );
      titleCol.appendChild(
        el(doc, "div", "zls-dest-modal-sub", "Choose any Zotero library PDF paper, open Reader tab, or local .pdf file on disk")
      );
      head.appendChild(titleCol);

      const closeBtn = el(doc, "button", "zls-btn zls-dest-close-btn", "✕");
      closeBtn.setAttribute("type", "button");
      closeBtn.addEventListener("click", closeModal);
      head.appendChild(closeBtn);
      dialog.appendChild(head);

      const consoleBar = el(doc, "div", "zls-followup-console-deck");
      const searchRow = el(doc, "div", "zls-row");
      const sInp = el(doc, "input", "zls-input zls-dual-picker-search");
      sInp.setAttribute("type", "text");
      sInp.setAttribute("placeholder", "Filter Zotero papers by title, @citekey, author, year, or DOI…");
      sInp.value = filterQuery;
      sInp.addEventListener("input", () => {
        filterQuery = sInp.value;
        paintPicker();
      });
      searchRow.appendChild(sInp);

      const pdfToggle = el(doc, "button", "zls-btn" + (pdfOnly ? " is-active" : ""), "📄 PDF Ready Only");
      pdfToggle.setAttribute("type", "button");
      pdfToggle.addEventListener("click", () => {
        pdfOnly = !pdfOnly;
        paintPicker();
      });
      searchRow.appendChild(pdfToggle);

      const localBtn = el(doc, "button", "zls-btn", "📂 Local .pdf…");
      localBtn.setAttribute("type", "button");
      localBtn.addEventListener("click", () => {
        closeModal();
        void pickLocalPdfForSide(sideKey);
      });
      searchRow.appendChild(localBtn);
      consoleBar.appendChild(searchRow);
      dialog.appendChild(consoleBar);

      const listEl = el(doc, "div", "zls-followup-list");
      const needle = String(filterQuery || "").trim().toLowerCase();
      const visible = sources.filter((s) => {
        if (pdfOnly && !s.hasPdf && s.sourceType !== "pdf") return false;
        if (!needle) return true;
        const hay = [s.title, s.creators, s.year, s.citekey, s.doi, s.libraryName].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(needle);
      });

      if (!visible.length) {
        listEl.appendChild(el(doc, "div", "zls-followup-empty", "No matching Zotero PDF sources found."));
      } else {
        for (let i = 0; i < Math.min(80, visible.length); i++) {
          const item = visible[i];
          const row = el(doc, "button", "zls-avio-opt zls-dual-picker-opt");
          row.setAttribute("type", "button");
          row.appendChild(el(doc, "span", "zls-avio-opt-led" + (item.hasPdf ? " is-on" : "")));
          const copyCol = el(doc, "span", "zls-avio-opt-copy");
          copyCol.appendChild(el(doc, "span", "zls-avio-opt-lbl", item.displayTitle || item.title || "Untitled"));
          const subMeta = [
            item.citekey ? ("@" + item.citekey) : "",
            item.creators,
            item.year,
            item.libraryName,
          ].filter(Boolean).join(" · ");
          if (subMeta) copyCol.appendChild(el(doc, "span", "zls-avio-opt-desc", subMeta));
          row.appendChild(copyCol);
          row.addEventListener("click", () => {
            closeModal();
            void loadSideSource(sideKey, item.itemID || item.attachmentID);
          });
          listEl.appendChild(row);
        }
      }
      dialog.appendChild(listEl);
    };

    hostRoot.appendChild(backdrop);
    paintPicker();
  }

  function makeAvionicsRocker(doc, cls, label, isOn, tip, onToggle) {
    const sw = el(doc, "button", "zls-rocker-switch " + cls + (isOn ? " is-on" : ""));
    sw.setAttribute("type", "button");
    sw.setAttribute("aria-pressed", isOn ? "true" : "false");
    if (tip) sw.setAttribute("title", tip);
    sw.appendChild(el(doc, "span", "zls-rocker-led"));
    sw.appendChild(el(doc, "span", "zls-rocker-lbl", label));
    sw.appendChild(el(doc, "span", "zls-rocker-state", isOn ? "ON" : "OFF"));
    sw.addEventListener("click", onToggle);
    return sw;
  }

  function renderSingleComparisonPane(doc, sideKey, uvTerms) {
    const isRight = sideKey === "right";
    const paneState = isRight ? state.right : state.left;
    const desc = paneState.descriptor;
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;

    const pane = el(doc, "div", "zls-dual-pane " + (isRight ? "is-right" : "is-left"));
    pane.setAttribute("data-side", sideKey);

    const pHead = el(doc, "div", "zls-dual-pane-head");
    const pickerDefaultLbl = isRight ? "Right Source Picker ▾" : "Left Source Picker ▾";
    const pickerLbl = desc
      ? ((desc.citekey ? ("@" + desc.citekey + " · ") : "") + String(desc.label || desc.title || "Selected PDF").slice(0, 56) + " ▾")
      : pickerDefaultLbl;
    const pickerBtn = el(
      doc,
      "button",
      "zls-btn zls-dual-source-picker-btn " + (isRight ? "is-right zls-dual-right-picker-btn" : "is-left zls-dual-left-picker-btn"),
      pickerLbl
    );
    pickerBtn.setAttribute("type", "button");
    pickerBtn.setAttribute("data-side", sideKey);
    pickerBtn.setAttribute("title", (isRight ? "Right" : "Left") + " Source Picker — choose any Zotero PDF or local .pdf");
    pickerBtn.addEventListener("click", () => {
      void openDualSourcePickerModal(sideKey);
    });
    pHead.appendChild(pickerBtn);

    const actRow = el(doc, "div", "zls-dual-pane-acts");

    const openReaderBtn = el(doc, "button", "zls-btn zls-dual-open-reader-btn", "🔗 Open in Zotero Reader");
    openReaderBtn.setAttribute("type", "button");
    openReaderBtn.disabled = !desc || (!desc.itemID && !desc.attachmentID);
    openReaderBtn.addEventListener("click", () => {
      if (desc && sentApi && typeof sentApi.openItemPdfInReader === "function") {
        void sentApi.openItemPdfInReader(desc.itemID, desc.attachmentID, { openInWindow: false });
      }
    });
    actRow.appendChild(openReaderBtn);

    const harvestBtn = el(doc, "button", "zls-btn zls-dual-harvest-refs-btn", "🔎 Harvest Refs");
    harvestBtn.setAttribute("type", "button");
    harvestBtn.disabled = !desc || (!desc.itemID && !desc.attachmentID && !desc.filePath);
    harvestBtn.addEventListener("click", async () => {
      if (!desc || !sentApi) return;
      if (desc.isLocalFile && desc.filePath && typeof sentApi.harvestBibliographyFromLocalPath === "function") {
        const harv = await sentApi.harvestBibliographyFromLocalPath(desc.filePath);
        if (harv && harv.sectionText && typeof sentApi.openWindow === "function") {
          sentApi.openWindow("My Library", null, {
            tab: "chaser",
            chaserText: harv.sectionText,
            citingTitle: desc.title,
          });
        }
        return;
      }
      if (typeof sentApi.openWindow === "function") {
        sentApi.openWindow("My Library", null, {
          tab: "chaser",
          autoHarvestItemID: desc.itemID || desc.attachmentID,
          citingItemID: desc.itemID || null,
          citingItemKey: desc.key || "",
          citingTitle: desc.title || "",
        });
      }
    });
    actRow.appendChild(harvestBtn);

    const noteBtn = el(doc, "button", "zls-btn zls-dual-open-note-btn", "📝 Open Note");
    noteBtn.setAttribute("type", "button");
    noteBtn.disabled = !desc || !desc.itemID;
    noteBtn.addEventListener("click", async () => {
      if (desc && desc.itemID && sentApi && typeof sentApi.openItemNoteInZotero === "function") {
        const res = await sentApi.openItemNoteInZotero(desc.itemID);
        if (res && res.ok) {
          state.statusMsg = "Opened Zotero Note for \"" + String(desc.title || "paper").slice(0, 44) + "\".";
          render();
        }
      }
    });
    actRow.appendChild(noteBtn);

    pHead.appendChild(actRow);
    pane.appendChild(pHead);

    const viewport = el(doc, "div", "zls-dual-pane-viewport is-mode-" + state.viewMode);
    if (paneState.loading) {
      viewport.appendChild(el(doc, "div", "zls-dual-empty-card", "Loading PDF & full-text comparison pages…"));
      pane.appendChild(viewport);
      return pane;
    }

    if (!desc) {
      const empty = el(doc, "div", "zls-dual-empty-card");
      empty.appendChild(
        el(doc, "div", "zls-dual-empty-title", isRight ? "Select Right Comparison Document" : "Select Left Comparison Document")
      );
      empty.appendChild(
        el(doc, "div", "zls-sub", "Click " + pickerDefaultLbl + " above to compare 2 Zotero PDFs side-by-side with Sync Scroll & UV Skim.")
      );
      viewport.appendChild(empty);
      pane.appendChild(viewport);
      return pane;
    }

    if (state.viewMode === "pdf" || state.viewMode === "hybrid") {
      const cleanFileUrl = safeFileViewerUrl(desc.fileUrl);
      if (cleanFileUrl) {
        const frame = el(doc, "iframe", "zls-dual-pdf-frame");
        frame.setAttribute("src", cleanFileUrl);
        frame.setAttribute("title", desc.title || "PDF Viewer");
        viewport.appendChild(frame);
      } else {
        viewport.appendChild(
          el(doc, "div", "zls-dual-empty-card", "Local PDF file unavailable on disk — showing extracted text below.")
        );
      }
    }

    if (state.viewMode === "text" || state.viewMode === "hybrid") {
      const textScroll = el(doc, "div", "zls-dual-text-scroll zls-dual-text-scroll-" + sideKey);
      textScroll.setAttribute("data-pane-side", sideKey);
      textScroll.addEventListener("scroll", () => {
        syncProportionalScroll(sideKey);
      });

      let paneHitTotal = 0;
      const pages = Array.isArray(paneState.pages) ? paneState.pages : [];
      if (!pages.length) {
        textScroll.appendChild(
          el(
            doc,
            "div",
            "zls-dual-empty-card",
            "No selectable full-text layer extracted yet — use Side-by-Side PDF Viewers above or run 🔍 ocrmypdf in Library Hygiene."
          )
        );
      } else {
        for (let pi = 0; pi < pages.length; pi++) {
          const pg = pages[pi];
          const pCard = el(doc, "div", "zls-dual-page-card");
          pCard.appendChild(el(doc, "div", "zls-dual-page-kicker", "PAGE " + pg.pageNumber + " OF " + pages.length));
          const rendered = renderUvIlluminatedPageText(doc, pg.text, uvTerms);
          paneHitTotal += rendered.hitCount;
          pCard.appendChild(rendered.node);
          textScroll.appendChild(pCard);
        }
      }
      paneState.totalHits = paneHitTotal;
      viewport.appendChild(textScroll);
    }

    pane.appendChild(viewport);
    return pane;
  }

  function render() {
    const doc = typeof document !== "undefined" ? document : null;
    if (!doc) return;
    const root = doc.getElementById("zls-dual-pdf-root");
    if (!root) return;

    root.setAttribute("data-theme", state.theme);
    if (doc.documentElement) {
      doc.documentElement.setAttribute("data-theme", state.theme);
    }
    root.textContent = "";

    const topBar = el(doc, "div", "zls-header zls-dual-topbar");
    const headRow = el(doc, "div", "zls-header-top zls-dual-head-row");

    const brand = el(doc, "div", "zls-brand aa-uhead is-workspace");
    brand.setAttribute("data-aa-tone", "sentinel");
    const logoHost = el(doc, "span", "zls-logo aa-uhead-bento");
    const logoImg = doc.createElementNS(XHTML_NS, "img");
    logoImg.setAttribute("src", "chrome://library-sentinel/content/icons/logo-bento.svg");
    logoImg.setAttribute("alt", "Library Sentinel");
    logoHost.appendChild(logoImg);
    brand.appendChild(logoHost);

    const titleCol = el(doc, "div", "aa-zws-title-stack aa-uhead-stack zls-dual-title-col");
    const titleEl = el(doc, "h2", "zls-title aa-zws-title aa-uhead-title", "DUAL-PDF COMPARISON STAGE");
    const subEl = el(
      doc,
      "div",
      "zls-sub aa-uhead-sub zls-masthead-sub",
      "2-Document Side-by-Side PDF & Synchronized UV Skim Text Comparison ($0.00 Offline)"
    );
    titleCol.appendChild(titleEl);
    titleCol.appendChild(subEl);
    brand.appendChild(titleCol);

    const pgz = getSharedGuideApi();
    if (pgz) {
      if (typeof pgz.bindF4DoctorShortcut === "function") {
        pgz.bindF4DoctorShortcut(doc, {
          stageId: "l0",
          sourcePluginId: "zotero-library-sentinel@asstrole",
          sourcePluginName: "Library Sentinel (Zotero)",
        });
      }
      if (typeof pgz.stackWorkspaceTitleAndStagePill === "function") {
        pgz.stackWorkspaceTitleAndStagePill(doc, titleEl, "l0-sentinel", {
          tone: "sentinel",
          selfTarget: "library-sentinel",
          microLabel: "SENTINEL",
          showWorkspaceRow: true,
        });
      }
    }
    headRow.appendChild(brand);

    const brandRight = el(doc, "span", "zls-brand-right");
    if (pgz && typeof pgz.createBetaBadge === "function") {
      brandRight.appendChild(
        pgz.createBetaBadge(doc, {
          stageId: "l0",
          sourcePluginId: "zotero-library-sentinel@asstrole",
          sourcePluginName: "Library Sentinel (Zotero)",
        })
      );
    }
    if (pgz && typeof pgz.createCaptureCartButton === "function") {
      brandRight.appendChild(pgz.createCaptureCartButton(doc));
    }
    if (pgz && typeof pgz.createDoctorIconButton === "function") {
      brandRight.appendChild(
        pgz.createDoctorIconButton(doc, {
          stageId: "l0",
          sourcePluginId: "zotero-library-sentinel@asstrole",
          sourcePluginName: "Library Sentinel (Zotero)",
        })
      );
    }
    const openDualGuide = () => {
      if (pgz && typeof pgz.openStudioGuideDialog === "function") {
        pgz.openStudioGuideDialog(doc, "library-sentinel", {});
      }
    };
    const guideBtn =
      pgz && typeof pgz.createGuideIconButton === "function"
        ? pgz.createGuideIconButton(doc, {
            active: false,
            title: "Open Library Sentinel & Dual-PDF Comparison Visual Guide",
            onClick: openDualGuide,
          })
        : el(doc, "button", "aa-guide-icon-btn", "?");
    if (!pgz || typeof pgz.createGuideIconButton !== "function") {
      guideBtn.setAttribute("type", "button");
      guideBtn.setAttribute("title", "Open Library Sentinel Visual Guide");
      guideBtn.addEventListener("click", openDualGuide);
    }
    brandRight.appendChild(guideBtn);

    const aaPair = el(doc, "span", "zls-aa-brand-pair");
    const aaSeal = el(doc, "button", "zls-aa-corner-seal");
    aaSeal.setAttribute("type", "button");
    aaSeal.setAttribute("title", "Aporia Atelier — Open Command Center");
    const aaSealImg = doc.createElementNS(XHTML_NS, "img");
    aaSealImg.setAttribute("src", "chrome://library-sentinel/content/icons/aporia-atelier.svg");
    aaSealImg.setAttribute("width", "22");
    aaSealImg.setAttribute("height", "22");
    aaSealImg.setAttribute("alt", "");
    aaSeal.appendChild(aaSealImg);
    aaSeal.addEventListener("click", () => {
      try {
        const z = getZotero();
        const cc = z && z.TaxonomyTriage && z.TaxonomyTriage.api && z.TaxonomyTriage.api.openCommandCenterWindow;
        if (typeof cc === "function") cc({ parentWin: typeof window !== "undefined" ? window : null, tab: "objectives" });
      } catch (_) {}
    });
    aaPair.appendChild(aaSeal);
    brandRight.appendChild(aaPair);
    headRow.appendChild(brandRight);
    topBar.appendChild(headRow);

    const ctrlCluster = el(doc, "div", "zls-dual-controls-cluster");

    const modeTabs = el(doc, "div", "zls-dual-mode-tabs");
    modeTabs.setAttribute("role", "tablist");
    const modes = [
      { id: "hybrid", label: "⊞ Split PDF + Text" },
      { id: "text", label: "🔬 Synced Text + UV" },
      { id: "pdf", label: "📄 Dual PDF Frames" },
    ];
    for (let mi = 0; mi < modes.length; mi++) {
      const m = modes[mi];
      const isAct = state.viewMode === m.id;
      const mb = el(doc, "button", "zls-btn zls-dual-mode-btn" + (isAct ? " is-active" : ""), m.label);
      mb.setAttribute("type", "button");
      mb.setAttribute("role", "tab");
      mb.setAttribute("data-dual-mode", m.id);
      mb.setAttribute("aria-selected", isAct ? "true" : "false");
      mb.addEventListener("click", () => {
        state.viewMode = m.id;
        render();
      });
      modeTabs.appendChild(mb);
    }
    ctrlCluster.appendChild(modeTabs);

    const swapBtn = el(doc, "button", "zls-btn zls-dual-swap-btn", "⇄ Swap Panes");
    swapBtn.setAttribute("type", "button");
    swapBtn.setAttribute("title", "Swap Left and Right PDFs and comparison scroll positions");
    swapBtn.addEventListener("click", swapLeftAndRightPanes);
    ctrlCluster.appendChild(swapBtn);

    ctrlCluster.appendChild(
      makeAvionicsRocker(
        doc,
        "zls-dual-sync-scroll-rocker",
        "Sync Scroll",
        Boolean(state.syncScroll),
        "Proportionally lock vertical scroll across Left and Right text-comparison panes",
        () => {
          state.syncScroll = !state.syncScroll;
          render();
        }
      )
    );

    ctrlCluster.appendChild(
      makeAvionicsRocker(
        doc,
        "zls-dual-uv-skim-rocker",
        "UV Skim",
        Boolean(state.uvSkimEnabled),
        "Toggle shared 4-channel UV Skim Optical Lens (aporia-uv-lens.json) across both documents",
        () => {
          state.uvSkimEnabled = !state.uvSkimEnabled;
          pushUvLensToStore();
          render();
        }
      )
    );

    topBar.appendChild(ctrlCluster);

    if (state.uvSkimEnabled && state.viewMode !== "pdf") {
      const uvStrip = el(doc, "div", "zls-dual-uv-strip");
      const qInp = el(doc, "input", "zls-input zls-dual-uv-query-input");
      qInp.setAttribute("type", "text");
      qInp.setAttribute("placeholder", "Highlight comparison concept or phrase across both PDFs ($0.00 UV Lens)…");
      qInp.value = state.uvQueryText || "";
      qInp.addEventListener("input", () => {
        state.uvQueryText = qInp.value;
        const pos = qInp.selectionStart;
        render();
        const nextInp = doc.querySelector(".zls-dual-uv-query-input");
        if (nextInp && typeof nextInp.focus === "function") {
          try {
            nextInp.focus();
            if (typeof nextInp.setSelectionRange === "function" && pos != null) {
              nextInp.setSelectionRange(pos, pos);
            }
          } catch (_) {}
        }
      });
      uvStrip.appendChild(qInp);

      const channelDefs = [
        { id: "query", label: "Query / Seed" },
        { id: "study", label: "Active Study" },
        { id: "methods", label: "Methods & N=" },
        { id: "imrad", label: "IMRaD" },
      ];
      for (let ci = 0; ci < channelDefs.length; ci++) {
        const ch = channelDefs[ci];
        const on = state.uvChannels[ch.id] !== false;
        const chBtn = el(doc, "button", "zls-btn zls-dual-uv-chan-btn" + (on ? " is-active" : ""), ch.label);
        chBtn.setAttribute("type", "button");
        chBtn.setAttribute("aria-pressed", on ? "true" : "false");
        chBtn.addEventListener("click", () => {
          state.uvChannels[ch.id] = !on;
          pushUvLensToStore();
          render();
        });
        uvStrip.appendChild(chBtn);
      }
      topBar.appendChild(uvStrip);
    }

    root.appendChild(topBar);

    if (state.statusMsg) {
      root.appendChild(el(doc, "div", "zls-sub zls-dual-status-bar", state.statusMsg));
    }

    const uvTerms = buildUvTermsForStage();
    const splitGrid = el(doc, "div", "zls-dual-split-grid");
    splitGrid.appendChild(renderSingleComparisonPane(doc, "left", uvTerms));
    splitGrid.appendChild(renderSingleComparisonPane(doc, "right", uvTerms));
    root.appendChild(splitGrid);
  }

  const dualPdfApi = {
    _getStateForTest: () => state,
    swapPanes: swapLeftAndRightPanes,
    syncScrollFrom: syncProportionalScroll,
    loadSideSource,
    refreshUvLens() {
      pullUvLensFromStore();
      render();
    },
    applyArgs(args) {
      const a = args && typeof args === "object" ? args : {};
      if (a.syncScroll !== undefined) state.syncScroll = Boolean(a.syncScroll);
      if (a.uvSkimEnabled !== undefined) state.uvSkimEnabled = Boolean(a.uvSkimEnabled);
      if (a.viewMode === "hybrid" || a.viewMode === "text" || a.viewMode === "pdf") {
        state.viewMode = a.viewMode;
      }
      render();
      if (a.leftSource !== undefined && a.leftSource !== null) {
        void loadSideSource("left", a.leftSource);
      }
      if (a.rightSource !== undefined && a.rightSource !== null) {
        void loadSideSource("right", a.rightSource);
      }
    },
    init() {
      state.theme = detectTheme();
      pullUvLensFromStore();
      bindUvLensSubscription();
      const args = typeof window !== "undefined" && window.arguments && window.arguments[0] ? window.arguments[0] : {};
      dualPdfApi.applyArgs(args);
      const pgz = getSharedGuideApi();
      if (pgz && typeof pgz.bindZoteroThemeWatcher === "function" && typeof document !== "undefined") {
        pgz.bindZoteroThemeWatcher(
          document,
          (nextTheme) => {
            if ((nextTheme === "light" || nextTheme === "dark") && nextTheme !== state.theme) {
              state.theme = nextTheme;
              render();
            }
          },
          document.getElementById("zls-dual-pdf-root"),
          { persistent: true }
        );
      }
    },
  };

  if (typeof window !== "undefined") {
    window.SentinelDualPdfUI = dualPdfApi;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = dualPdfApi;
  }
})();
