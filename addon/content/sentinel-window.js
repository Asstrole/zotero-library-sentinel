/* Library Sentinel Standalone Workspace UI — pure DOM node builders */
(function () {
  "use strict";

  const XHTML_NS = "http://www.w3.org/1999/xhtml";

  function el(doc, tag, cls, text) {
    const node = doc.createElementNS(XHTML_NS, tag);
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

  function detectInitialSentinelTheme() {
    try {
      if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.detectTheme === "function" && typeof document !== "undefined") {
        return AporiaPipelineGuideZotero.detectTheme(document);
      }
      if (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {
        return "light";
      }
    } catch (_) {}
    return "dark";
  }

  let _activeZlsPopoverCleanup = null;

  function getSharedGuideApi() {
    try {
      const z = getZotero();
      if (z && z.AporiaPipelineGuideZotero) return z.AporiaPipelineGuideZotero;
      if (z && z.AporiaPipelineGuide) return z.AporiaPipelineGuide;
    } catch (_) {}
    if (typeof window !== "undefined" && window) {
      if (window.AporiaPipelineGuideZotero) return window.AporiaPipelineGuideZotero;
      if (window.AporiaPipelineGuide) return window.AporiaPipelineGuide;
    }
    if (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) {
      return AporiaPipelineGuideZotero;
    }
    return null;
  }

  function getSharedGuideCore() {
    const pgz = getSharedGuideApi();
    if (pgz && typeof pgz.getCore === "function") {
      const c = pgz.getCore();
      if (c) return c;
    }
    try {
      const z = getZotero();
      if (z && z.AporiaPipelineGuideCore) return z.AporiaPipelineGuideCore;
    } catch (_) {}
    if (typeof window !== "undefined" && window && window.AporiaPipelineGuideCore) {
      return window.AporiaPipelineGuideCore;
    }
    if (typeof AporiaPipelineGuideCore !== "undefined" && AporiaPipelineGuideCore) {
      return AporiaPipelineGuideCore;
    }
    return null;
  }

  function closeZlsAvionicsPopover() {
    const pgz = getSharedGuideApi();
    if (pgz && typeof pgz.closeZoteroAvionicsPopovers === "function") {
      try { pgz.closeZoteroAvionicsPopovers(); } catch (_) {}
    }
    if (typeof _activeZlsPopoverCleanup === "function") {
      const fn = _activeZlsPopoverCleanup;
      _activeZlsPopoverCleanup = null;
      try { fn(); } catch (_) {}
    }
  }

  function createZlsAvionicsSelect(doc, opts) {
    const pgz = getSharedGuideApi();
    if (pgz && typeof pgz.createZoteroAvionicsSelect === "function") {
      return pgz.createZoteroAvionicsSelect(doc, opts);
    }
    const o = opts && typeof opts === "object" ? opts : {};
    const options = Array.isArray(o.options) ? o.options : [];
    let currentValue = o.value !== undefined && o.value !== null
      ? String(o.value)
      : (options[0] ? String(options[0].value) : "");

    const btn = el(doc, "button", "zls-avio-select-btn" + (o.cls ? (" " + o.cls) : ""));
    btn.setAttribute("type", "button");
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    if (o.title) btn.setAttribute("title", String(o.title));

    if (o.kicker) {
      btn.appendChild(el(doc, "span", "zls-avio-sel-kicker", o.kicker));
    }
    const valSpan = el(doc, "span", "zls-avio-sel-val", "");
    btn.appendChild(valSpan);
    btn.appendChild(el(doc, "span", "zls-avio-sel-caret", "▾"));

    const syncDisplay = () => {
      const active = options.find((x) => String(x.value) === currentValue) || options[0] || null;
      valSpan.textContent = active ? active.label : "Select…";
    };
    syncDisplay();

    const openPopover = () => {
      if (btn.getAttribute("aria-expanded") === "true") {
        closeZlsAvionicsPopover();
        return;
      }
      closeZlsAvionicsPopover();
      const hostRoot = doc.getElementById("zls-root") || doc.documentElement;
      if (!hostRoot) return;

      btn.setAttribute("aria-expanded", "true");
      btn.classList.add("is-open");

      const pop = el(doc, "div", "zls-avio-popover");
      pop.setAttribute("data-theme", state.theme);
      pop.setAttribute("role", "dialog");

      const head = el(doc, "div", "zls-avio-pop-head");
      head.appendChild(el(doc, "span", "zls-avio-pop-kicker", String(o.heading || o.kicker || "SELECT OPTION").toUpperCase()));
      head.appendChild(el(doc, "span", "zls-avio-pop-count", String(options.length)));
      pop.appendChild(head);

      const listEl = el(doc, "div", "zls-avio-pop-list");
      listEl.setAttribute("role", "listbox");
      pop.appendChild(listEl);

      let focusIdx = Math.max(0, options.findIndex((x) => String(x.value) === currentValue));

      const commitOpt = (opt) => {
        if (!opt) return;
        const nextVal = String(opt.value);
        const changed = nextVal !== currentValue;
        currentValue = nextVal;
        syncDisplay();
        closeZlsAvionicsPopover();
        try { btn.focus(); } catch (_) {}
        if (changed && typeof o.onChange === "function") {
          o.onChange(currentValue, opt);
        }
      };

      const paintRows = () => {
        listEl.textContent = "";
        for (let i = 0; i < options.length; i++) {
          const opt = options[i];
          const isCur = String(opt.value) === currentValue;
          const isFoc = i === focusIdx;
          const row = el(
            doc,
            "button",
            "zls-avio-opt" + (isCur ? " is-selected" : "") + (isFoc ? " is-kb-focus" : "")
          );
          row.setAttribute("type", "button");
          row.setAttribute("role", "option");
          row.setAttribute("aria-selected", isCur ? "true" : "false");
          row.appendChild(el(doc, "span", "zls-avio-opt-led" + (isCur ? " is-on" : "")));
          const copyCol = el(doc, "span", "zls-avio-opt-copy");
          copyCol.appendChild(el(doc, "span", "zls-avio-opt-lbl", opt.label));
          if (opt.desc) copyCol.appendChild(el(doc, "span", "zls-avio-opt-desc", opt.desc));
          row.appendChild(copyCol);
          if (isCur) row.appendChild(el(doc, "span", "zls-avio-opt-check", "✓"));
          row.addEventListener("mouseenter", () => { focusIdx = i; });
          row.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            commitOpt(opt);
          });
          listEl.appendChild(row);
        }
      };
      paintRows();
      hostRoot.appendChild(pop);

      const rect = btn.getBoundingClientRect();
      const vw = window.innerWidth || 1000;
      const vh = window.innerHeight || 680;
      const minW = Math.max(220, Math.round(rect.width));
      pop.style.minWidth = minW + "px";
      const popRect = pop.getBoundingClientRect();
      const pw = Math.max(minW, Math.round(popRect.width || minW));
      const ph = Math.round(popRect.height || 220);
      let left = Math.round(rect.left);
      if (left + pw > vw - 10) left = Math.max(10, vw - pw - 10);
      let top = Math.round(rect.bottom + 5);
      if (top + ph > vh - 10 && rect.top > ph + 16) {
        top = Math.max(10, Math.round(rect.top - ph - 5));
      }
      pop.style.left = left + "px";
      pop.style.top = top + "px";

      const onKeyDown = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          closeZlsAvionicsPopover();
          try { btn.focus(); } catch (_) {}
        } else if (ev.key === "ArrowDown") {
          ev.preventDefault();
          focusIdx = Math.min(options.length - 1, focusIdx + 1);
          paintRows();
        } else if (ev.key === "ArrowUp") {
          ev.preventDefault();
          focusIdx = Math.max(0, focusIdx - 1);
          paintRows();
        } else if (ev.key === "Home") {
          ev.preventDefault();
          focusIdx = 0;
          paintRows();
        } else if (ev.key === "End") {
          ev.preventDefault();
          focusIdx = Math.max(0, options.length - 1);
          paintRows();
        } else if (ev.key === "Enter") {
          ev.preventDefault();
          ev.stopPropagation();
          if (options[focusIdx]) commitOpt(options[focusIdx]);
        }
      };
      const onPointerDown = (ev) => {
        const t = ev && ev.target;
        if (t && (pop.contains(t) || btn.contains(t))) return;
        closeZlsAvionicsPopover();
      };
      doc.addEventListener("pointerdown", onPointerDown, true);
      doc.addEventListener("keydown", onKeyDown, true);
      window.addEventListener("resize", closeZlsAvionicsPopover);

      _activeZlsPopoverCleanup = () => {
        btn.setAttribute("aria-expanded", "false");
        btn.classList.remove("is-open");
        doc.removeEventListener("pointerdown", onPointerDown, true);
        doc.removeEventListener("keydown", onKeyDown, true);
        window.removeEventListener("resize", closeZlsAvionicsPopover);
        if (pop.parentNode) pop.parentNode.removeChild(pop);
      };
    };

    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      openPopover();
    });
    btn.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        openPopover();
      }
    });
    return btn;
  }

  function mountSvgMarkupZls(doc, host, svgMarkup) {
    if (!host || !svgMarkup || typeof DOMParser !== "function") return false;
    try {
      const parsed = new DOMParser().parseFromString(String(svgMarkup), "image/svg+xml");
      const svgRoot = parsed && parsed.documentElement;
      if (svgRoot && String(svgRoot.nodeName || "").toLowerCase() === "svg") {
        host.appendChild(doc.importNode(svgRoot, true));
        return true;
      }
    } catch (_) {}
    return false;
  }

  const state = {
    tab: "frontier",
    hygieneChannel: "apa",
    scanning: false,
    theme: detectInitialSentinelTheme(),
    showGuide: false,
    scopeLabel: "My Library",
    scopeDestId: "",
    libraryID: null,
    collectionID: null,
    demoMode: false,
    report: null,
    itemIdByKey: new Map(),
    statusMsg: "",
    fixedIds: new Set(),
    upgrades: new Map(),
    frontierQuery: "",
    frontierDays: 1825,
    frontierSort: "relevance",
    frontierLens: "all",
    frontierLocalFilter: "",
    frontierPeerReviewedOnly: false,
    frontierOaOnly: false,
    frontierCitesWorkId: "",
    frontierCitesLabel: "",
    frontierCitesExpectedCount: null,
    frontierReferencedByWorkId: "",
    frontierReferencedByLabel: "",
    frontierSnowballPaper: null,
    frontierPaperCleared: false,
    frontierEditingSeed: null,
    frontierPendingSnowball: null,
    frontierStudyTag: "",
    frontierDestId: "",
    frontierTargetMode: "inbox",
    frontierAttachOaPdf: true,
    frontierApplyApa7: true,
    frontierLoading: false,
    frontierLoadingMore: false,
    frontierPage: 1,
    frontierTotalCount: 0,
    frontierHasMore: false,
    frontierRawLoadedCount: 0,
    frontierHistoryStack: [],
    frontierItemDestOverrides: new Map(),
    frontierItemTagOverrides: new Map(),
    globalImportTags: [],
    frontierImportingUid: "",
    frontierUndoingUid: "",
    frontierBatchImporting: false,
    frontierResults: [],
    frontierSelectedUids: new Set(),
    frontierExpandedAbstracts: new Set(),
    frontierImportedByUid: new Map(),
    frontierShowRawMd: false,
    frontierMd: "",
    frontierExecutedMeta: null,
    frontierExecutedParams: null,
    frontierPendingMeta: null,
    frontierActiveDrawer: undefined,
    localFolderDests: new Map(),
    localFolderDestAccentColor: "gold",
    chaserText: "",
    chaserQueue: [],
    chaserSourceKind: "",
    chaserActiveDrawer: undefined,
    chaserSelectedIds: new Set(),
    chaserRawDrawerOpen: false,
    chaserSort: "order",
    chaserLens: "all",
    chaserCitedInTextTotal: 0,
    chaserHarvestMode: "",
    chaserLocalFilePath: "",
    chaserPendingHarvestItemID: null,
    chaserCitingItemID: null,
    chaserCitingItemKey: "",
    chaserCitingTitle: "",
    chaserSelectedPaper: null,
    chaserPaperCleared: false,
    chaserHarvestedLabel: "",
    chaserHarvesting: false,
    chaserHideOwned: false,
    chaserLocalFilter: "",
    chaserAttachOaPdf: true,
    chaserApplyApa7: true,
    chaserLinkDcRelation: false,
    chaserDestId: "",
    chaserItemDestOverrides: new Map(),
    chaserItemTagOverrides: new Map(),
    chaserVerifyingId: "",
    chaserBatchVerifying: false,
    chaserBatchDone: 0,
    chaserBatchTotal: 0,
    chaserBatchCancel: false,
    chaserImportingId: "",
    chaserUndoingId: "",
    chaserBatchImporting: false,
    chaserImportedById: new Map(),
    chaserLinkedItemIds: new Set(),
    chaserLinkingId: "",
    chaserBatchLinking: false,
    chaserEditingId: "",
    chaserEditDraft: "",
    chaserExpandedAbstracts: new Set(),
    chaserError: "",
    hygieneFilter: "",
    hygieneVisibleLimit: 60,
    preprintBatchChecking: false,
    preprintBatchDone: 0,
    preprintBatchTotal: 0,
    preprintBatchCancel: false,
    gapLookups: new Map(),
    uvSkimEnabled: true,
    uvSkimChannels: { query: true, study: true, methods: true, imrad: true },
    uvSkimChannelColors: { query: "teal", study: "violet", methods: "amber", imrad: "sky" },
    uvSkimDimStrength: "balanced",
    uvSkimCustomTerms: [],
    uvSkimMutedIds: new Set(),
    uvSkimDismissedIds: new Set(),
    uvSkimTermEdits: new Map(),
    uvSkimColorStudioOpen: false,
    uvSkimAddingForKey: "",
    uvSkimEditingKey: "",
    uvSkimEditDraft: "",
    sessionSnapshots: [],
    activeSessionLedger:
      typeof window !== "undefined" &&
      window &&
      window.LibrarySentinelCore &&
      typeof window.LibrarySentinelCore.createSentinelSessionLedger === "function"
        ? window.LibrarySentinelCore.createSentinelSessionLedger()
        : null,
    archivedSessionLedgers: [],
    followUpQueue: [],
    skippedWorks: [],
    hideSkippedWorks: true,
    autoQueueMissingPdfImports: true,
    institutionalProxyPrefix: "",
    followUpModalFilter: "all",
    prismaDiagramTheme: "dark",
    prismaIncludePastSessions: true,
    coCitationScopeDestId: "",
    coCitationLibraryID: null,
    coCitationCollectionID: null,
    coCitationScopeLabel: "",
    chaserStructuredFormat: "",
    chaserStructuredFilename: "",
    relinkFindPrefix: "",
    relinkReplacePrefix: "",
    relinkApplying: false,
    ocrRunningKey: "",
    ocrStatusByKey: new Map(),
    autoTagPreviewOpen: false,
    autoTagSelectedSet: null,
    autoTagPurging: false,
    _pendingOpenFollowUpModal: false,
    _pendingOpenPrismaModal: false,
    _hydratingSession: false,
  };

  function ensureActiveSessionLedger() {
    const core = window.LibrarySentinelCore;
    if (core && typeof core.sanitizeSentinelSessionLedger === "function") {
      state.activeSessionLedger = core.sanitizeSentinelSessionLedger(state.activeSessionLedger);
    } else if (!state.activeSessionLedger || typeof state.activeSessionLedger !== "object") {
      state.activeSessionLedger = {
        sessionId: "sess_fallback",
        name: "Discovery Session",
        studyName: "",
        studyId: "",
        createdAtISO: new Date().toISOString(),
        updatedAtISO: new Date().toISOString(),
        screenedKeys: [],
        screenedCount: 0,
        ownedScreenedCount: 0,
        trail: [],
        imports: [],
      };
    }
    return state.activeSessionLedger;
  }

  function pullProxyPrefIntoStateIfEmpty() {
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    if (!sentApi || typeof sentApi.getPref !== "function") return;
    const prefVal = String(sentApi.getPref("institutionalProxyPrefix", "") || "").trim();
    if (!state.institutionalProxyPrefix && prefVal) {
      state.institutionalProxyPrefix = prefVal;
    } else if (state.institutionalProxyPrefix && state.institutionalProxyPrefix !== prefVal && typeof sentApi.setPref === "function") {
      sentApi.setPref("institutionalProxyPrefix", state.institutionalProxyPrefix);
    }
  }

  function setSentinelProxyPrefix(rawVal, scheduleSave) {
    const clean = String(rawVal == null ? "" : rawVal).trim();
    state.institutionalProxyPrefix = clean;
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    if (sentApi && typeof sentApi.setPref === "function") {
      sentApi.setPref("institutionalProxyPrefix", clean);
    }
    if (scheduleSave !== false && !state._hydratingSession) {
      scheduleSentinelSessionSave();
    }
  }

  function recordSentinelImportAndAutoFollowUp(rawWork, receipt, meta) {
    const core = window.LibrarySentinelCore;
    if (!core || !rawWork || !receipt) return;
    const m = meta && typeof meta === "object" ? meta : {};
    const hasFullTextPdf = Boolean(receipt.attachedPdf || receipt.savedPdfPath);
    const savedMdPath =
      receipt.isLocalFolder && Array.isArray(receipt.savedPaths)
        ? String(receipt.savedPaths.find((p) => /\.md$/i.test(String(p || ""))) || "")
        : "";
    const savedPdfPath =
      receipt.isLocalFolder && Array.isArray(receipt.savedPaths)
        ? String(receipt.savedPaths.find((p) => /\.pdf$/i.test(String(p || ""))) || "")
        : "";
    const ledger = ensureActiveSessionLedger();
    if (typeof core.recordSessionImportEvent === "function") {
      const impRes = core.recordSessionImportEvent(ledger, rawWork, {
        uid: m.uid || (rawWork && (rawWork.uid || rawWork.id)) || "",
        itemID: receipt.itemID != null ? receipt.itemID : null,
        itemKey: receipt.itemKey || "",
        attachmentID: receipt.attachmentID != null ? receipt.attachmentID : null,
        libraryScope: receipt.libraryScope || "users/0",
        vaultMdPath: savedMdPath,
        vaultPdfPath: savedPdfPath,
        localFolderPath: receipt.folderPath || "",
        citekey: receipt.citekey || "",
        hasFullTextPdf,
        destId: m.destId || "",
        destLabel: receipt.collectionName || receipt.shortDest || receipt.leafName || "My Library",
        tags: Array.isArray(m.tags) ? m.tags : [],
        linkedCitingKey: m.linkedCitingKey || "",
        linkedCitingTitle: m.linkedCitingTitle || "",
        sourceTab: m.sourceTab || "openalex",
      });
      if (impRes && impRes.ledger) {
        state.activeSessionLedger = impRes.ledger;
      }
    }
    if (
      state.autoQueueMissingPdfImports &&
      !hasFullTextPdf &&
      typeof core.upsertFollowUpQueueItem === "function"
    ) {
      const prevEntry =
        typeof core.findFollowUpQueueEntry === "function"
          ? core.findFollowUpQueueEntry(state.followUpQueue, rawWork)
          : null;
      const fuRes = core.upsertFollowUpQueueItem(state.followUpQueue, rawWork, {
        sessionId: state.activeSessionLedger.sessionId,
        sessionName: state.activeSessionLedger.name,
        citekey: receipt.citekey || "",
        itemKey: receipt.itemKey || "",
        vaultMdPath: savedMdPath,
        autoQueuedFromImport: prevEntry ? Boolean(prevEntry.autoQueuedFromImport) : true,
      });
      if (fuRes && Array.isArray(fuRes.queue)) {
        state.followUpQueue = fuRes.queue;
      }
    }
  }

  function revertSentinelImportAndAutoFollowUp(rawWork, receipt, uid) {
    const core = window.LibrarySentinelCore;
    if (!core || !rawWork) return;
    const rec = receipt && typeof receipt === "object" ? receipt : {};
    const savedMdPath =
      rec.isLocalFolder && Array.isArray(rec.savedPaths)
        ? String(rec.savedPaths.find((p) => /\.md$/i.test(String(p || ""))) || "")
        : "";
    if (typeof core.removeSessionImportEvent === "function") {
      const rmRes = core.removeSessionImportEvent(ensureActiveSessionLedger(), {
        itemID: rec.itemID != null ? rec.itemID : null,
        itemKey: rec.itemKey || "",
        vaultMdPath: savedMdPath,
        uid: uid || (rawWork && (rawWork.uid || rawWork.id)) || "",
        rawWork,
      });
      if (rmRes && rmRes.ledger) {
        state.activeSessionLedger = rmRes.ledger;
      }
    }
    if (
      typeof core.findFollowUpQueueEntry === "function" &&
      typeof core.removeFollowUpQueueItem === "function"
    ) {
      const fuEntry = core.findFollowUpQueueEntry(state.followUpQueue, rawWork);
      if (fuEntry && fuEntry.autoQueuedFromImport && !fuEntry.memo && !fuEntry.resolved) {
        const nextFu = core.removeFollowUpQueueItem(state.followUpQueue, fuEntry);
        if (nextFu && Array.isArray(nextFu.queue)) {
          state.followUpQueue = nextFu.queue;
        }
      }
    }
  }

  let _syncingUvFromSentinel = false;
  let _unsubPortableUvLens = null;

  function pullUvStateFromPortableStore() {
    const pgz = getSharedGuideApi();
    if (!pgz || typeof pgz.getZoteroUvLensStore !== "function") return false;
    try {
      const store = pgz.getZoteroUvLensStore(typeof window !== "undefined" ? window : null);
      const s = store && store.state;
      if (!s || typeof s !== "object") return false;
      state.uvSkimEnabled = s.uvEnabled !== false;
      state.uvSkimChannels = {
        query: !s.channels || s.channels.query !== false,
        study: !s.channels || s.channels.study !== false,
        methods: !s.channels || s.channels.methods !== false,
        imrad: !s.channels || s.channels.imrad !== false,
      };
      state.uvSkimChannelColors = Object.assign(
        { query: "teal", study: "violet", methods: "amber", imrad: "sky" },
        s.channelColors || {}
      );
      state.uvSkimDimStrength = String(s.dimStrength || "balanced");
      state.uvSkimCustomTerms = Array.isArray(s.customTerms) ? s.customTerms.slice() : [];
      state.uvSkimMutedIds = new Set(Array.isArray(s.mutedTermIds) ? s.mutedTermIds : []);
      state.uvSkimDismissedIds = new Set(Array.isArray(s.dismissedAutoIds) ? s.dismissedAutoIds : []);
      state.uvSkimTermEdits = new Map(
        s.termEdits && typeof s.termEdits === "object" ? Object.entries(s.termEdits) : []
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  function pushUvStateToPortableStore() {
    const pgz = getSharedGuideApi();
    if (!pgz || typeof pgz.updateZoteroUvLens !== "function") return false;
    _syncingUvFromSentinel = true;
    try {
      pgz.updateZoteroUvLens(typeof window !== "undefined" ? window : null, (d) => {
        d.uvEnabled = Boolean(state.uvSkimEnabled);
        d.channels = {
          query: state.uvSkimChannels.query !== false,
          study: state.uvSkimChannels.study !== false,
          methods: state.uvSkimChannels.methods !== false,
          imrad: state.uvSkimChannels.imrad !== false,
        };
        if (state.uvSkimChannelColors && typeof state.uvSkimChannelColors === "object") {
          d.channelColors = Object.assign({}, d.channelColors || {}, state.uvSkimChannelColors);
        }
        if (state.uvSkimDimStrength) {
          d.dimStrength = String(state.uvSkimDimStrength);
        }
        d.customTerms = Array.isArray(state.uvSkimCustomTerms) ? state.uvSkimCustomTerms.slice() : [];
        d.mutedTermIds = Array.from(state.uvSkimMutedIds || []);
        d.dismissedAutoIds = Array.from(state.uvSkimDismissedIds || []);
        d.termEdits = Object.fromEntries(
          state.uvSkimTermEdits instanceof Map ? state.uvSkimTermEdits.entries() : []
        );
      });
      pullUvStateFromPortableStore();
      return true;
    } catch (_) {
      return false;
    } finally {
      _syncingUvFromSentinel = false;
    }
  }

  function bindPortableUvLensSubscription() {
    if (_unsubPortableUvLens) return;
    const pgz = getSharedGuideApi();
    if (!pgz || typeof pgz.subscribeZoteroUvLens !== "function") return;
    try {
      const targetWin = typeof window !== "undefined" ? window : null;
      if (typeof pgz.ensureZoteroUvLensHydrated === "function") {
        void pgz.ensureZoteroUvLensHydrated(targetWin);
      }
      _unsubPortableUvLens = pgz.subscribeZoteroUvLens(targetWin, () => {
        if (_syncingUvFromSentinel) return;
        if (pullUvStateFromPortableStore() && !state._hydratingSession) {
          render();
        }
      });
      if (targetWin && typeof targetWin.addEventListener === "function") {
        targetWin.addEventListener(
          "unload",
          () => {
            if (typeof _unsubPortableUvLens === "function") {
              try { _unsubPortableUvLens(); } catch (_) {}
              _unsubPortableUvLens = null;
            }
          },
          { once: true }
        );
      }
    } catch (_) {}
  }

  function buildLocalEntryLibraryStatus(existingItem) {
    if (!existingItem || typeof existingItem !== "object") return null;
    return {
      citekey: String(existingItem.citekey || "").replace(/^@+/, ""),
      key: String(existingItem.key || ""),
      libraryScope: String(existingItem.libraryScope || "users/0"),
      hasPdf: Boolean(existingItem.hasPdf),
      hasLitNote: Boolean(existingItem.hasLitNote || existingItem.notePath),
      notePath: String(existingItem.notePath || ""),
      readingTier: String(existingItem.readingTier || ""),
    };
  }

  function buildLocalFolderDestObject(dirPathRaw) {
    if (!dirPathRaw) return null;
    if (typeof dirPathRaw === "object") {
      if (dirPathRaw.cancelled || dirPathRaw.ok === false) return null;
      dirPathRaw = dirPathRaw.path || dirPathRaw.folderPath || dirPathRaw.dirPath || "";
    }
    const cleanPath = String(dirPathRaw || "").replace(/^folder::/, "").trim();
    if (!cleanPath) return null;
    const trimmed = cleanPath.replace(/[\\/]+$/, "") || cleanPath;
    const parts = trimmed.split(/[\\/]/).filter(Boolean);
    const leaf = parts[parts.length - 1] || trimmed;
    return {
      destId: "folder::" + cleanPath,
      kind: "local-folder",
      editable: true,
      isGroup: false,
      libraryID: null,
      collectionId: null,
      libraryName: "Local Disk",
      scopeId: "local:disk",
      folderPath: cleanPath,
      name: leaf,
      targetLabel: leaf,
      pathLabel: cleanPath,
      autoCreate: false,
    };
  }

  function formatShortDestLabel(dest) {
    if (!dest) return "_Frontier_Inbox";
    if (dest.kind === "local-folder") return dest.targetLabel || dest.name || "Local Folder";
    const prefix = dest.isGroup && dest.libraryName ? (dest.libraryName + " / ") : "";
    if (dest.kind === "inbox") return prefix + (dest.inboxName || "_Frontier_Inbox");
    if (dest.kind === "root") return dest.libraryName || "My Library";
    return prefix + (dest.targetLabel || dest.name || dest.pathLabel || "Collection");
  }

  const LOCAL_FOLDER_ACCENT_SWATCHES = [
    { id: "gold", label: "Gold", swatch: "#fbbf24", dark: "#fbbf24", light: "#d97706" },
    { id: "emerald", label: "Emerald", swatch: "#34d399", dark: "#34d399", light: "#047857" },
    { id: "violet", label: "Violet", swatch: "#a78bfa", dark: "#a78bfa", light: "#6d28d9" },
    { id: "amber", label: "Amber", swatch: "#fb923c", dark: "#fb923c", light: "#c2410c" },
    { id: "rose", label: "Rose", swatch: "#fb7185", dark: "#fb7185", light: "#be123c" },
  ];

  function resolveLocalFolderAccentSpec(sentApi) {
    let raw = state.localFolderDestAccentColor || "gold";
    if (sentApi && typeof sentApi.getPref === "function") {
      const prefVal = sentApi.getPref("localFolderDestAccentColor", raw);
      if (prefVal !== undefined && prefVal !== null && String(prefVal).trim()) {
        raw = String(prefVal).trim();
      }
    }
    const norm = String(raw || "gold").trim().toLowerCase();
    for (let i = 0; i < LOCAL_FOLDER_ACCENT_SWATCHES.length; i++) {
      const sw = LOCAL_FOLDER_ACCENT_SWATCHES[i];
      if (
        norm === sw.id ||
        norm === sw.label.toLowerCase() ||
        norm === sw.swatch.toLowerCase() ||
        norm === sw.dark.toLowerCase() ||
        norm === sw.light.toLowerCase()
      ) {
        state.localFolderDestAccentColor = sw.id;
        return sw;
      }
    }
    state.localFolderDestAccentColor = "gold";
    return LOCAL_FOLDER_ACCENT_SWATCHES[0];
  }

  function formatLeafDestDisplay(dest) {
    if (!dest) {
      return { svgKind: "inbox", isLocalFolder: false, leaf: "_Frontier_Inbox", fullPath: "My Library ▸ _Frontier_Inbox" };
    }
    if (dest.kind === "local-folder") {
      const leaf = dest.targetLabel || dest.name || "Folder";
      return {
        svgKind: "folder",
        isLocalFolder: true,
        leaf,
        fullPath: "Local Disk Folder ▸ " + (dest.pathLabel || dest.folderPath || leaf),
      };
    }
    const libName = dest.libraryName || "My Library";
    if (dest.kind === "inbox") {
      const leaf = dest.inboxName || "_Frontier_Inbox";
      return { svgKind: "inbox", isLocalFolder: false, leaf, fullPath: libName + " ▸ " + leaf };
    }
    if (dest.kind === "root") {
      return { svgKind: "library", isLocalFolder: false, leaf: libName, fullPath: libName + " (Library Root)" };
    }
    const rawPath = String(dest.pathLabel || dest.targetLabel || dest.name || "Collection");
    const segs = rawPath.split(/\s*(?:▸|\/|>)\s*/).filter(Boolean);
    const leaf = String(dest.name || segs[segs.length - 1] || "Collection").trim() || "Collection";
    const trail = segs.length > 0 ? segs.join(" ▸ ") : leaf;
    return {
      svgKind: "folder",
      isLocalFolder: false,
      leaf,
      fullPath: libName + " ▸ " + trail,
    };
  }

  function getIoUtilsRuntime() {
    if (typeof window !== "undefined" && window && window.IOUtils) return window.IOUtils;
    if (typeof IOUtils !== "undefined" && IOUtils) return IOUtils;
    return null;
  }

  function joinLocalFolderPath(dirPath, fileName) {
    if (typeof window !== "undefined" && window && window.PathUtils && typeof window.PathUtils.join === "function") {
      try { return window.PathUtils.join(dirPath, fileName); } catch (_) {}
    }
    if (typeof PathUtils !== "undefined" && PathUtils && typeof PathUtils.join === "function") {
      try { return PathUtils.join(dirPath, fileName); } catch (_) {}
    }
    const sep = String(dirPath || "").includes("\\") ? "\\" : "/";
    return String(dirPath || "").replace(/[\\/]+$/, "") + sep + fileName;
  }

  function sanitizeLocalFileStem(cand) {
    const rawAuthor = String(cand.authorsLabel || formatCandidateCreators(cand.creators) || "Work")
      .split(/[,;&]/)[0]
      .trim()
      .replace(/\s+et\s+al\.?$/i, "");
    const year = String(cand.year || (cand.publicationDate || "").slice(0, 4) || "nd").replace(/[^0-9A-Za-z]/g, "");
    const title = String(cand.proposedApaTitle || cand.title || "Scholarly_Work");
    const combined = [rawAuthor, year, title].filter(Boolean).join(" - ");
    const cleaned = combined
      .replace(/[<>:"/\\|?*\x00-\x1F]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 74)
      .replace(/[. ]+$/, "");
    return cleaned || ("Sentinel_Work_" + Date.now());
  }

  async function pickLocalDiskFolderDestination() {
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    if (sentApi && typeof sentApi.pickLocalDestinationFolder === "function") {
      const pickedPath = await sentApi.pickLocalDestinationFolder(window);
      const obj = pickedPath ? buildLocalFolderDestObject(pickedPath) : null;
      if (obj) state.localFolderDests.set(obj.destId, obj);
      return obj;
    }
    try {
      if (typeof Components !== "undefined" && Components.classes && Components.interfaces) {
        const nsIFP = Components.interfaces.nsIFilePicker;
        const fp = Components.classes["@mozilla.org/filepicker;1"].createInstance(nsIFP);
        fp.init(window.browsingContext || window, "Choose Local Disk Folder for Saved Works & PDFs", nsIFP.modeGetFolder);
        const rv = await new Promise((resolve) => fp.open(resolve));
        if (rv === nsIFP.returnOK && fp.file && fp.file.path) {
          const obj = buildLocalFolderDestObject(fp.file.path);
          if (obj) state.localFolderDests.set(obj.destId, obj);
          return obj;
        }
      }
    } catch (_) {}
    return null;
  }

  async function saveCandidateToLocalFolder(cand, folderDest, saveOpts) {
    const so = saveOpts && typeof saveOpts === "object" ? saveOpts : {};
    const z = getZotero();
    const core = window.LibrarySentinelCore;
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    const io = getIoUtilsRuntime();
    const dirPath = folderDest && folderDest.folderPath ? String(folderDest.folderPath) : "";
    if (!dirPath) throw new Error("Local destination folder path is missing.");

    const title = so.applyApa7Title ? (cand.proposedApaTitle || cand.title || "Untitled Work") : (cand.title || cand.proposedApaTitle || "Untitled Work");
    const stem = sanitizeLocalFileStem(Object.assign({}, cand, { title }));
    const tags = Array.isArray(so.extraTags) ? so.extraTags.filter(Boolean) : [];
    const mdPath = joinLocalFolderPath(dirPath, stem + ".md");
    const bibPath = joinLocalFolderPath(dirPath, stem + ".bib");
    const pdfPath = joinLocalFolderPath(dirPath, stem + ".pdf");

    const fmLines = ["---", "title: " + JSON.stringify(title)];
    const authorsStr = cand.authorsLabel || formatCandidateCreators(cand.creators) || "Unknown";
    fmLines.push("authors: " + JSON.stringify(authorsStr));
    if (cand.year || cand.publicationDate) fmLines.push("year: " + JSON.stringify(String(cand.year || cand.publicationDate)));
    if (cand.publicationTitle || cand.venue) fmLines.push("venue: " + JSON.stringify(String(cand.publicationTitle || cand.venue)));
    if (cand.doi) fmLines.push("doi: " + JSON.stringify(String(cand.doi)));
    if (tags.length) fmLines.push("tags: [" + tags.map((t) => JSON.stringify(String(t))).join(", ") + "]");
    fmLines.push("---", "");
    const mdBody = [
      "# " + title,
      "",
      "- **Authors:** " + authorsStr,
      "- **Year:** " + (cand.publicationDate || cand.year || "n.d."),
      "- **Venue:** " + (cand.publicationTitle || cand.venue || "Working Paper / Preprint"),
      cand.doi ? ("- **DOI:** https://doi.org/" + cand.doi) : "",
      cand.oaPdfUrl ? ("- **Open-Access PDF:** " + cand.oaPdfUrl) : (cand.url ? ("- **URL:** " + cand.url) : ""),
      so.citingLabel ? ("- **Citing Source:** " + so.citingLabel) : "",
      tags.length ? ("- **Tags:** " + tags.join(", ")) : "",
      "",
      "## Abstract",
      "",
      cand.abstractText || "_No abstract indexed._",
      "",
    ].filter((ln) => ln !== "").join("\n");
    const fullMd = fmLines.join("\n") + mdBody + "\n";

    let bibText = core && typeof core.formatCandidatesBibtex === "function"
      ? String(core.formatCandidatesBibtex([cand]) || "").trim()
      : "";
    if (!bibText) {
      const citeKey = stem.replace(/[^A-Za-z0-9]+/g, "_").slice(0, 32) || "work";
      bibText = [
        "@article{" + citeKey + ",",
        "  title = {" + title + "},",
        "  author = {" + authorsStr + "},",
        cand.year ? ("  year = {" + cand.year + "},") : "",
        cand.doi ? ("  doi = {" + cand.doi + "},") : "",
        "}",
      ].filter(Boolean).join("\n");
    }

    let pdfBytes = null;
    if (so.attachOaPdf && cand.oaPdfUrl && /^https?:\/\//i.test(String(cand.oaPdfUrl)) && z && z.HTTP && typeof z.HTTP.request === "function") {
      try {
        const resp = await z.HTTP.request("GET", String(cand.oaPdfUrl), { responseType: "arraybuffer" });
        const buf = resp && resp.response;
        if (buf && buf.byteLength && buf.byteLength >= 8) {
          const view = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
          if (view[0] === 0x25 && view[1] === 0x50 && view[2] === 0x44 && view[3] === 0x46) {
            pdfBytes = view;
          }
        }
      } catch (_) {}
    }

    if (sentApi && typeof sentApi.writeLocalFolderBundle === "function") {
      const customRes = await sentApi.writeLocalFolderBundle({
        dirPath,
        mdPath,
        bibPath,
        pdfPath: pdfBytes ? pdfPath : "",
        mdContent: fullMd,
        bibContent: bibText + "\n",
        pdfBytes,
      });
      const savedPaths = Array.isArray(customRes && customRes.savedPaths)
        ? customRes.savedPaths
        : [mdPath, bibPath].concat(pdfBytes ? [pdfPath] : []);
      const leafName = folderDest.targetLabel || folderDest.name || "Folder";
      return {
        isLocalFolder: true,
        folderPath: dirPath,
        leafName,
        collectionName: leafName,
        shortDest: leafName,
        savedPaths,
        attachedPdf: Boolean(pdfBytes || (customRes && customRes.attachedPdf)),
        linkedRelation: false,
        wasOverridden: Boolean(so.wasOverridden),
      };
    }

    if (!io || typeof io.writeUTF8 !== "function") {
      throw new Error("IOUtils file writer is unavailable in this environment.");
    }
    if (typeof io.makeDirectory === "function") {
      try { await io.makeDirectory(dirPath, { ignoreExisting: true }); } catch (_) {}
    }
    const savedPaths = [];
    await io.writeUTF8(mdPath, fullMd);
    savedPaths.push(mdPath);
    await io.writeUTF8(bibPath, bibText + "\n");
    savedPaths.push(bibPath);
    let attachedPdf = false;
    if (pdfBytes && typeof io.write === "function") {
      try {
        await io.write(pdfPath, pdfBytes);
        savedPaths.push(pdfPath);
        attachedPdf = true;
      } catch (_) {}
    }
    const leafName = folderDest.targetLabel || folderDest.name || "Folder";
    return {
      isLocalFolder: true,
      folderPath: dirPath,
      leafName,
      collectionName: leafName,
      shortDest: leafName,
      savedPaths,
      attachedPdf,
      linkedRelation: false,
      wasOverridden: Boolean(so.wasOverridden),
    };
  }

  async function undoLocalFolderBundle(rec) {
    if (!rec || !rec.isLocalFolder) return { ok: false, error: "Not a local folder receipt" };
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    const paths = Array.isArray(rec.savedPaths) ? rec.savedPaths : [];
    if (sentApi && typeof sentApi.removeLocalFolderBundle === "function") {
      await sentApi.removeLocalFolderBundle(paths, rec.folderPath);
      return { ok: true, removedCount: paths.length };
    }
    const io = getIoUtilsRuntime();
    if (!io || typeof io.remove !== "function") {
      return { ok: false, error: "IOUtils.remove is unavailable" };
    }
    for (let i = 0; i < paths.length; i++) {
      try {
        await io.remove(paths[i], { ignoreAbsent: true });
      } catch (_) {
        try { await io.remove(paths[i]); } catch (_2) {}
      }
    }
    return { ok: true, removedCount: paths.length };
  }

  function rebuildChaserQueueOffline() {
    const core = window.LibrarySentinelCore;
    if (!core || typeof core.parseBibliographyBlock !== "function") {
      state.chaserQueue = [];
      return;
    }
    const rawText = String(state.chaserText || "");
    const detectedFmt =
      typeof core.detectBibExportFormat === "function"
        ? core.detectBibExportFormat(rawText, state.chaserStructuredFilename || "")
        : "";
    if (detectedFmt && typeof core.parseStructuredBibExport === "function") {
      const z = getZotero();
      const extraProperNouns =
        z && z.LibrarySentinel && typeof z.LibrarySentinel.getPref === "function"
          ? z.LibrarySentinel.getPref("extraProperNouns", "")
          : "";
      const prevByUid = new Map();
      for (let i = 0; i < state.chaserQueue.length; i++) {
        const q = state.chaserQueue[i];
        if (q && q.uid) prevByUid.set(String(q.uid), q);
      }
      const candidates = core.parseStructuredBibExport(rawText, {
        formatHint: detectedFmt,
        filename: state.chaserStructuredFilename || "",
        maxEntries: 500,
        libraryItems: getLibraryItemsForFrontierMatch(),
        extraProperNouns,
      });
      state.chaserStructuredFormat = detectedFmt;
      if (!state.chaserSourceKind || state.chaserSourceKind === "pasted") {
        state.chaserSourceKind = "structured-" + detectedFmt;
      }
      state.chaserCitedInTextTotal = 0;
      state.chaserQueue = candidates.map((cand, idx) => {
        const prev = prevByUid.get(String(cand.uid || ""));
        const entryId = (prev && prev.id) || ("zbib_" + (idx + 1) + "_" + String(cand.uid || (idx + 1)));
        const targetDestId =
          (prev && prev.targetDestId) ||
          state.chaserItemDestOverrides.get(entryId) ||
          "";
        if (targetDestId) state.chaserItemDestOverrides.set(entryId, targetDestId);
        const importTags = Array.isArray(prev && prev.importTags)
          ? prev.importTags.slice()
          : (state.chaserItemTagOverrides.get(entryId) || []).slice();
        if (importTags.length) state.chaserItemTagOverrides.set(entryId, importTags.slice());
        const existingItem = cand.existingItem || (prev && prev.existingItem) || null;
        const summaryLine = [
          cand.authorsLabel,
          cand.year ? ("(" + cand.year + ")") : "",
          cand.title,
          cand.venue,
          cand.doi ? ("doi:" + cand.doi) : "",
        ].filter(Boolean).join(" ");
        return {
          id: entryId,
          uid: cand.uid,
          index: idx + 1,
          raw: summaryLine,
          cleaned: summaryLine,
          title: cand.title,
          proposedApaTitle: cand.proposedApaTitle,
          titleQuery: cand.title,
          authorsLabel: cand.authorsLabel,
          firstAuthor: cand.firstAuthor,
          year: cand.year,
          venue: cand.venue,
          publicationTitle: cand.publicationTitle,
          doi: cand.doi,
          pmid: cand.pmid,
          pmcid: cand.pmcid,
          arxivId: cand.arxivId,
          isbn: cand.isbn,
          url: cand.url,
          oaPdfUrl: cand.oaPdfUrl,
          isOa: cand.isOa,
          abstractText: cand.abstractText,
          itemType: cand.itemType,
          existingItem,
          inTextCount: 0,
          libraryStatus: buildLocalEntryLibraryStatus(existingItem),
          targetDestId,
          importTags,
          isImported: Boolean(prev && prev.isImported),
          importedItemID: (prev && prev.importedItemID) || null,
          importedKey: (prev && prev.importedKey) || "",
          verifiedCandidate: cand,
          verifyStatus: "verified",
          verifyError: "",
        };
      });
      return;
    }

    state.chaserStructuredFormat = "";
    const prevByClean = new Map();
    for (let i = 0; i < state.chaserQueue.length; i++) {
      const q = state.chaserQueue[i];
      if (q && q.cleaned) prevByClean.set(q.cleaned.toLowerCase(), q);
    }
    const parsedList = core.parseBibliographyBlock(rawText, {
      libraryItems: getLibraryItemsForFrontierMatch(),
      maxEntries: 250,
    });
    state.chaserQueue = parsedList.map((entry, idx) => {
      const prev = prevByClean.get(String(entry.cleaned || "").toLowerCase());
      const entryId = (prev && prev.id) || ("zchase_" + (idx + 1) + "_" + Math.abs(String(entry.cleaned || "").length));
      const targetDestId =
        (prev && prev.targetDestId) ||
        state.chaserItemDestOverrides.get(entryId) ||
        "";
      if (targetDestId) state.chaserItemDestOverrides.set(entryId, targetDestId);
      const importTags = Array.isArray(prev && prev.importTags)
        ? prev.importTags.slice()
        : (state.chaserItemTagOverrides.get(entryId) || []).slice();
      if (importTags.length) state.chaserItemTagOverrides.set(entryId, importTags.slice());
      const existingItem = entry.existingItem || (prev && prev.existingItem) || null;
      return Object.assign({}, entry, {
        id: entryId,
        index: idx + 1,
        existingItem,
        inTextCount: prev && typeof prev.inTextCount === "number" ? prev.inTextCount : (Number(entry.inTextCount) || 0),
        libraryStatus: entry.libraryStatus || (prev && prev.libraryStatus) || buildLocalEntryLibraryStatus(existingItem),
        targetDestId,
        importTags,
        isImported: Boolean(prev && prev.isImported),
        importedItemID: (prev && prev.importedItemID) || null,
        importedKey: (prev && prev.importedKey) || "",
        verifiedCandidate: prev ? prev.verifiedCandidate || null : null,
        verifyStatus: prev ? prev.verifyStatus || "standby" : "standby",
        verifyError: prev ? prev.verifyError || "" : "",
      });
    });
  }

  function applyStructuredHarvestToChaserState(res, sourceMeta) {
    const meta = sourceMeta && typeof sourceMeta === "object" ? sourceMeta : {};
    const entries = Array.isArray(res && res.entries) ? res.entries : [];
    state.chaserHarvestedLabel =
      meta.displayTitle ||
      res.sourceTitle ||
      meta.title ||
      res.title ||
      meta.label ||
      "Harvested Document";
    state.chaserSourceKind = "harvest";
    state.chaserRawDrawerOpen = false;
    state.chaserHarvestMode = String((res && res.mode) || "");
    state.chaserLocalFilePath = String((res && res.localFilePath) || "");
    state.chaserCitedInTextTotal = Number((res && res.citedInTextTotal) || 0);
    state.chaserCitingItemID = res.citingItemID !== undefined ? (res.citingItemID || null) : (meta.citingItemID || null);
    state.chaserCitingItemKey = String(res.citingItemKey !== undefined ? (res.citingItemKey || "") : (meta.citingItemKey || ""));
    state.chaserCitingTitle = String(res.sourceTitle || meta.title || res.title || "");
    state.chaserLinkDcRelation = Boolean(state.chaserCitingItemID);
    state.chaserLocalFilter = "";
    state.chaserLens = "all";
    state.chaserHideOwned = false;
    state.chaserEditingId = "";
    state.chaserEditDraft = "";
    state.chaserSelectedIds = new Set();
    state.chaserImportedById = new Map();
    state.chaserItemDestOverrides = new Map();
    state.chaserItemTagOverrides = new Map();

    if (entries.length > 0) {
      const rawLines = entries.map((e) => e.raw || e.cleaned).filter(Boolean).join("\n");
      state.chaserText = res.sectionText || rawLines;
      state.chaserQueue = entries.map((entry, idx) => {
        const entryId = "zharv_" + (idx + 1) + "_" + Math.abs(String(entry.cleaned || entry.raw || "").length);
        const existingItem = entry.existingItem || null;
        return Object.assign({}, entry, {
          id: entryId,
          index: idx + 1,
          existingItem,
          inTextCount: Number(entry.inTextCount) || 0,
          libraryStatus: entry.libraryStatus || buildLocalEntryLibraryStatus(existingItem),
          targetDestId: "",
          importTags: [],
          isImported: false,
          importedItemID: null,
          importedKey: "",
          verifiedCandidate: null,
          verifyStatus: "standby",
          verifyError: "",
        });
      });
    } else {
      state.chaserText = String((res && res.sectionText) || "");
      rebuildChaserQueueOffline();
    }
    if (state.chaserQueue.length > 0) {
      state.chaserActiveDrawer = "";
      const core = window.LibrarySentinelCore;
      if (core && typeof core.recordSessionTrailEvent === "function") {
        state.activeSessionLedger = core.recordSessionTrailEvent(ensureActiveSessionLedger(), {
          kind: "harvest-file",
          label: state.chaserHarvestedLabel || "Harvested Document",
          filtersLabel: state.chaserLocalFilePath ? "Local File" : "Zotero Source",
          items: state.chaserQueue,
          resultCount: state.chaserQueue.length,
        });
      }
    }
  }

  async function verifySingleZlsChaserEntry(entry, verifyOpts) {
    const z = getZotero();
    if (!entry || !z || !z.LibrarySentinel || typeof z.LibrarySentinel.searchCitationChaser !== "function") {
      return null;
    }
    const vOpts = verifyOpts && typeof verifyOpts === "object" ? verifyOpts : {};
    entry.verifyStatus = "verifying";
    entry.verifyError = "";
    try {
      const res = await z.LibrarySentinel.searchCitationChaser(entry.raw || entry.cleaned, {
        parsedEntry: entry.parsed || entry,
        probeLandingMeta: Boolean(vOpts.probeLandingMeta),
      });
      const best = (res && res.best) || (Array.isArray(res && res.candidates) && res.candidates.length ? res.candidates[0] : null);
      if (best) {
        if (best.doi) entry.doi = best.doi;
        if (!best.existingItem && entry.existingItem) best.existingItem = entry.existingItem;
        if (best.existingItem && !entry.libraryStatus) {
          entry.libraryStatus = buildLocalEntryLibraryStatus(best.existingItem);
        }
        entry.verifiedCandidate = best;
        entry.verifyStatus = "verified";
        return best;
      }
      const rawErrs = Array.isArray(res && res.errors) ? res.errors.filter(Boolean) : [];
      const non404Err = rawErrs.find((m) => !/\b(?:404|not\s+found)\b/i.test(String(m || "")));
      if (non404Err) {
        entry.verifyStatus = "error";
        entry.verifyError = "⚠ Network error — check connection & retry (" + String(non404Err).slice(0, 68) + ")";
        return null;
      }
      entry.verifyStatus = "unmatched";
      entry.verifyError = rawErrs[0] || "No exact Crossref or OpenAlex match returned.";
      return null;
    } catch (err) {
      entry.verifyStatus = "error";
      entry.verifyError = String((err && err.message) || err);
      return null;
    }
  }

  async function importSingleZlsChaserEntry(entry, silentRender, importOpts) {
    const z = getZotero();
    const core = window.LibrarySentinelCore;
    const io = importOpts && typeof importOpts === "object" ? importOpts : {};
    if (!z || !z.LibrarySentinel || !entry) return null;
    const extraProperNouns = typeof z.LibrarySentinel.getPref === "function" ? z.LibrarySentinel.getPref("extraProperNouns", "") : "";
    const cand =
      io.candidateOverride ||
      entry.verifiedCandidate ||
      (io.allowFallback && core && typeof core.buildFallbackCandidateFromParsedEntry === "function"
        ? core.buildFallbackCandidateFromParsedEntry(entry, {
            applyApa7Title: Boolean(state.chaserApplyApa7),
            extraProperNouns,
          })
        : null);
    if (!cand) return null;
    if (!silentRender) {
      state.chaserImportingId = entry.id;
      state.statusMsg = "Importing \"" + (cand.proposedApaTitle || cand.title || "reference").slice(0, 52) + "\" into Zotero…";
      render();
    }
    try {
      const destCatalog = buildSentinelDestinationCatalog(true, false);
      const overrideId = entry.targetDestId || state.chaserItemDestOverrides.get(entry.id) || "";
      const chaserDest = resolveSentinelDest(
        destCatalog,
        overrideId || state.chaserDestId || state.frontierDestId || (state.collectionID ? "active" : "inbox")
      );
      const shortDest = formatShortDestLabel(chaserDest);
      const itemTags = Array.isArray(entry.importTags)
        ? entry.importTags
        : (state.chaserItemTagOverrides.get(entry.id) || []);
      const extraTags = Array.from(
        new Set(
          [...(state.globalImportTags || []), ...itemTags]
            .map((t) => String(t || "").trim())
            .filter(Boolean)
        )
      );
      if (chaserDest && chaserDest.kind === "local-folder") {
        const localRec = await saveCandidateToLocalFolder(cand, chaserDest, {
          applyApa7Title: Boolean(state.chaserApplyApa7),
          attachOaPdf: Boolean(state.chaserAttachOaPdf),
          extraTags,
          citingLabel: state.chaserCitingTitle || state.chaserCitingItemKey || "",
          wasOverridden: Boolean(overrideId),
        });
        state.chaserImportedById.set(entry.id, localRec);
        state.chaserSelectedIds.delete(entry.id);
        entry.isImported = true;
        recordSentinelImportAndAutoFollowUp(Object.assign({}, entry, { verifiedCandidate: cand }), localRec, {
          uid: entry.id,
          destId: chaserDest.destId || "",
          tags: extraTags,
          linkedCitingKey: state.chaserCitingItemKey || "",
          linkedCitingTitle: state.chaserCitingTitle || "",
          sourceTab: "chaser",
        });
        if (!silentRender) {
          const notes = ["Saved to folder " + localRec.leafName];
          if (localRec.attachedPdf) notes.push("OA PDF saved");
          else notes.push(".md + .bib saved");
          state.statusMsg = notes.join(" · ") + ".";
        }
        return localRec;
      }
      const targetOpts = destToImportOpts(chaserDest);
      const res = await z.LibrarySentinel.importChasedReference(cand, {
        libraryID: targetOpts.libraryID,
        collectionID: targetOpts.collectionID,
        targetCollectionMode: targetOpts.targetCollectionMode,
        inboxCollectionName: targetOpts.inboxCollectionName,
        via: cand.source === "parsed-bibliography" ? "citation-chaser-parsed" : "citation-chaser",
        citingItemID: state.chaserCitingItemID || null,
        applyApa7Title: Boolean(state.chaserApplyApa7),
        attachOaPdf: Boolean(state.chaserAttachOaPdf),
        linkDcRelation: Boolean(state.chaserLinkDcRelation && state.chaserCitingItemID),
        extraTags,
      });
      if (res && res.ok) {
        const rec = {
          itemID: res.itemID,
          itemKey: res.itemKey || "",
          libraryID: res.libraryID || targetOpts.libraryID,
          collectionID: res.collectionID || targetOpts.collectionID || null,
          attachmentID: res.attachmentID || null,
          attachedPdf: Boolean(res.attachedPdf),
          linkedRelation: Boolean(res.linkedRelation),
          collectionName: res.collectionName || shortDest || "My Library",
          shortDest: res.collectionName || shortDest || "My Library",
          citekey: res.citekey || "",
          libraryScope: res.libraryScope || "users/0",
          wasOverridden: Boolean(overrideId),
        };
        state.chaserImportedById.set(entry.id, rec);
        state.chaserSelectedIds.delete(entry.id);
        entry.isImported = true;
        entry.importedItemID = res.itemID;
        entry.importedKey = res.itemKey || "";
        if (res.linkedRelation && res.itemID) state.chaserLinkedItemIds.add(Number(res.itemID));
        if (res.itemKey && res.itemID) state.itemIdByKey.set(String(res.itemKey), res.itemID);
        recordSentinelImportAndAutoFollowUp(Object.assign({}, entry, { verifiedCandidate: cand }), rec, {
          uid: entry.id,
          destId: (chaserDest && chaserDest.destId) || "",
          tags: extraTags,
          linkedCitingKey: res.linkedRelation ? (state.chaserCitingItemKey || String(state.chaserCitingItemID || "")) : "",
          linkedCitingTitle: res.linkedRelation ? (state.chaserCitingTitle || "") : "",
          sourceTab: "chaser",
        });
        if (!silentRender) {
          const notes = ["Imported into " + rec.collectionName];
          if (rec.attachedPdf) notes.push("OA PDF attached");
          if (rec.linkedRelation) notes.push("dc:relation linked");
          state.statusMsg = notes.join(" · ") + ".";
        }
        return rec;
      } else if (!silentRender) {
        state.chaserError = (res && res.error) || "Import failed.";
        state.statusMsg = "Import failed.";
      }
    } catch (err) {
      if (!silentRender) {
        state.chaserError = "Import failed: " + String((err && err.message) || err);
        state.statusMsg = "Import failed.";
      }
    } finally {
      if (!silentRender) {
        state.chaserImportingId = "";
        render();
      }
    }
    return null;
  }

  async function undoChaserEntryImport(entry) {
    const z = getZotero();
    const rec = entry ? state.chaserImportedById.get(entry.id) : null;
    if (!entry || !rec) return;
    if (rec.isLocalFolder) {
      state.chaserUndoingId = entry.id;
      render();
      try {
        const res = await undoLocalFolderBundle(rec);
        if (res && res.ok) {
          state.chaserImportedById.delete(entry.id);
          entry.isImported = false;
          entry.importedItemID = null;
          entry.importedKey = "";
          revertSentinelImportAndAutoFollowUp(entry, rec, entry.id);
          const lbl = (entry.verifiedCandidate && entry.verifiedCandidate.title) || entry.titleQuery || entry.cleaned || "item";
          state.statusMsg = "Undo complete — removed saved files for \"" + String(lbl).slice(0, 48) + "\" from " + (rec.leafName || "folder") + ".";
        } else {
          state.statusMsg = "Could not remove saved folder files: " + ((res && res.error) || "unknown error");
        }
      } finally {
        state.chaserUndoingId = "";
        render();
      }
      return;
    }
    if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.undoImportedItem !== "function") return;
    state.chaserUndoingId = entry.id;
    render();
    try {
      const res = await z.LibrarySentinel.undoImportedItem(rec.itemID || rec.itemKey, rec.libraryID);
      if (res && res.ok) {
        state.chaserImportedById.delete(entry.id);
        if (rec.itemID) state.chaserLinkedItemIds.delete(Number(rec.itemID));
        if (rec.itemKey) state.itemIdByKey.delete(String(rec.itemKey));
        entry.isImported = false;
        entry.importedItemID = null;
        entry.importedKey = "";
        revertSentinelImportAndAutoFollowUp(entry, rec, entry.id);
        const lbl = (entry.verifiedCandidate && entry.verifiedCandidate.title) || entry.titleQuery || entry.cleaned || "item";
        state.statusMsg = "Undo complete — moved \"" + String(lbl).slice(0, 48) + "\" to Zotero Trash.";
      } else {
        state.statusMsg = "Could not undo import: " + ((res && res.error) || "unknown error");
      }
    } catch (err) {
      state.statusMsg = "Could not undo import: " + String((err && err.message) || err);
    } finally {
      state.chaserUndoingId = "";
      render();
    }
  }

  function formatCandidateCreators(creators) {
    if (!Array.isArray(creators) || !creators.length) return "";
    const names = creators.map((c) => c.lastName || c.name || c.firstName || "").filter(Boolean);
    if (names.length > 3) return names.slice(0, 3).join(", ") + " et al.";
    return names.join(", ");
  }

  function getItemId(entry) {
    if (!entry) return null;
    if (entry.itemID) return entry.itemID;
    return entry.key ? (state.itemIdByKey.get(String(entry.key)) || null) : null;
  }

  async function selectInZotero(entryOrId, importMeta) {
    const z = getZotero();
    const itemID = typeof entryOrId === "object" ? getItemId(entryOrId) : entryOrId;
    if (!z || !itemID) return;
    try {
      const pane = z.getActiveZoteroPane();
      if (!pane) return;
      const item = z.Items && typeof z.Items.get === "function" ? z.Items.get(itemID) : null;
      const targetColId = importMeta && importMeta.collectionID ? importMeta.collectionID : null;
      const targetLibId = (importMeta && importMeta.libraryID) || (item && item.libraryID) || null;
      if (pane.collectionsView) {
        if (targetColId && typeof pane.collectionsView.selectCollection === "function") {
          try { await pane.collectionsView.selectCollection(targetColId); } catch (_) {}
        } else if (targetLibId && typeof pane.collectionsView.selectLibrary === "function") {
          try { await pane.collectionsView.selectLibrary(targetLibId); } catch (_) {}
        }
      }
      if (typeof pane.selectItem === "function") await pane.selectItem(itemID);
    } catch (_) {}
  }

  function loadSampleAuditDemo() {
    const core = window.LibrarySentinelCore;
    if (!core || typeof core.buildSampleHygieneAudit !== "function") return;
    const bundle = core.buildSampleHygieneAudit();
    const rep = Object.assign({}, bundle.report, {
      tagCollisions: bundle.tagCollisions || [],
      attachmentRenames: bundle.filenameIssues || [],
    });
    if (rep.summary) {
      rep.summary = Object.assign({}, rep.summary, {
        tagCollisionCount: (bundle.tagCollisions || []).length,
        attachmentRenameCount: (bundle.filenameIssues || []).length,
      });
    }
    state.demoMode = true;
    state.scopeLabel = "Sample Hygiene Demo (Read-Only)";
    state.itemIdByKey = new Map();
    state.fixedIds = new Set();
    state.upgrades = new Map();
    state.report = rep;
    state.statusMsg = "Loaded read-only 6-item Sample Hygiene Audit (zero Zotero library edits).";
    render();
  }

  function normalizeSentinelHygieneChannel(raw) {
    const v = String(raw || "").trim().toLowerCase();
    if (!v) return "";
    if (v === "apa" || v === "apa7" || v === "apa7-linter" || v === "titles" || v === "title-case") return "apa";
    if (v === "preprints" || v === "preprint") return "preprints";
    if (
      v === "missing" ||
      v === "missing-pdf" ||
      v === "missingpdf" ||
      v === "broken-links" ||
      v === "broken-linked-files" ||
      v === "relink" ||
      v === "scanned-pdfs" ||
      v === "scanned-pdf" ||
      v === "ocr"
    ) {
      return "missing-pdf";
    }
    if (v === "duplicates" || v === "duplicate" || v === "dupes") return "duplicates";
    if (v === "tags" || v === "tag-collisions" || v === "tag-case" || v === "fuzzy-tags" || v === "auto-tags") return "tags";
    if (v === "filenames" || v === "pdf-filenames" || v === "attachment-renames") return "filenames";
    if (v === "gaps" || v === "metadata-gaps" || v === "metadatagaps" || v === "metadata") return "gaps";
    return "";
  }

  function normalizeSentinelRoute(rawTab, rawChannel) {
    const t = String(rawTab || "").trim().toLowerCase();
    const chFromTab = normalizeSentinelHygieneChannel(t);
    if (chFromTab) {
      return { tab: "hygiene", channel: chFromTab };
    }
    if (t === "frontier" || t === "openalex" || t === "discovery" || t === "living-frontier") {
      return { tab: "frontier", channel: "" };
    }
    if (t === "chaser" || t === "citation-chaser" || t === "bibliography-chaser") {
      return { tab: "chaser", channel: "" };
    }
    if (t === "hygiene" || t === "hygiene-overview") {
      return { tab: "hygiene", channel: normalizeSentinelHygieneChannel(rawChannel) || "apa" };
    }
    const chExplicit = normalizeSentinelHygieneChannel(rawChannel);
    if (chExplicit) {
      return { tab: "hygiene", channel: chExplicit };
    }
    return null;
  }

  function resolveSentinelGuideInitialTab() {
    if (state.tab === "frontier") return "preprints-frontier";
    if (state.tab === "chaser") return "chaser-chronicle";
    if (state.tab === "hygiene") {
      const ch = state.hygieneChannel || "apa";
      if (ch === "apa") return "apa7-linter";
      if (ch === "tags" || ch === "filenames" || ch === "duplicates" || ch === "missing-pdf") {
        return "tags-filenames-dupes";
      }
      if (ch === "preprints") return "preprints-frontier";
      return "hygiene-overview";
    }
    return "hygiene-overview";
  }

  async function runScan() {
    if (state.scanning) return;
    state.demoMode = false;
    const z = getZotero();
    if (!z || !z.LibrarySentinel) return;
    const targetLibID = Number(state.libraryID) || (z.Libraries && z.Libraries.userLibraryID) || 1;
    let scope = undefined;
    if (state.collectionID && z.Collections && typeof z.Collections.get === "function") {
      scope = z.Collections.get(state.collectionID) || undefined;
    } else if (state.libraryID) {
      scope = { libraryID: targetLibID };
    }
    state.scanning = true;
    state.statusMsg = "Scanning " + (state.scopeLabel || "My Library") + " offline…";
    render();
    try {
      const map = new Map();
      try {
        const all = scope && typeof scope.getChildItems === "function"
          ? (scope.getChildItems() || [])
          : await z.Items.getAll(targetLibID, true, false);
        for (let i = 0; i < all.length; i++) {
          const it = all[i];
          if (it && it.key && it.id) map.set(String(it.key), it.id);
        }
      } catch (_) {}
      state.itemIdByKey = map;
      state.report = await z.LibrarySentinel.auditLibrary(scope);
      state.statusMsg = "";
    } finally {
      state.scanning = false;
      render();
    }
  }

  async function applySingleApaFix(it) {
    const z = getZotero();
    const itemID = getItemId(it);
    if (!z || !z.LibrarySentinel || !itemID) return;
    const item = z.Items.get(itemID);
    if (!item) return;
    const res = await z.LibrarySentinel.applyApa7TitleToItem(item);
    if (res && res.changed) {
      state.fixedIds.add(it.id);
      state.statusMsg = "Updated title for " + (it.citekey || it.key);
      render();
    }
  }

  async function applyVisibleApaFixes() {
    const z = getZotero();
    if (!z || !z.LibrarySentinel || !state.report) return;
    const needle = String(state.hygieneFilter || "").trim().toLowerCase();
    const filteredApa = (state.report.apaIssues || []).filter((it) => {
      if (!needle) return true;
      const hay = [it.citekey, it.key, it.title, it.proposedTitle, it.creators, it.year].filter(Boolean).join(" ").toLowerCase();
      return hay.includes(needle);
    });
    const visCap = Math.max(60, Number(state.hygieneVisibleLimit) || 60);
    const pending = filteredApa.slice(0, visCap).filter((it) => !state.fixedIds.has(it.id) && getItemId(it));
    if (!pending.length) return;
    const ok = typeof window.confirm === "function"
      ? window.confirm("Apply APA 7 sentence case to " + pending.length + " visible title(s)?")
      : true;
    if (!ok) return;
    let count = 0;
    for (const it of pending) {
      const item = z.Items.get(getItemId(it));
      if (!item) continue;
      const res = await z.LibrarySentinel.applyApa7TitleToItem(item);
      if (res && res.changed) {
        state.fixedIds.add(it.id);
        count += 1;
      }
    }
    state.statusMsg = "Updated " + count + " title(s) to APA 7 sentence case.";
    render();
  }

  async function checkPreprintItem(pp) {
    const z = getZotero();
    const itemID = getItemId(pp);
    if (!z || !z.LibrarySentinel || !itemID) return;
    const item = z.Items.get(itemID);
    if (!item) return;
    state.statusMsg = "Checking Crossref for " + (pp.citekey || pp.key) + "…";
    render();
    try {
      const res = await z.LibrarySentinel.checkPreprintUpgrade(item);
      state.upgrades.set(pp.id, res);
      state.statusMsg = res && res.candidate
        ? "Found published match: " + res.candidate.publicationTitle
        : "No published journal match found on Crossref yet.";
    } catch (err) {
      state.upgrades.set(pp.id, { error: "Crossref lookup failed: " + String((err && err.message) || err) });
      state.statusMsg = "Lookup failed.";
    }
    render();
  }

  async function applyPreprintUpgrade(pp, plan) {
    const z = getZotero();
    const itemID = getItemId(pp);
    if (!z || !z.LibrarySentinel || !itemID || !plan) return;
    const item = z.Items.get(itemID);
    if (!item) return;
    await z.LibrarySentinel.applyPreprintUpgradeToItem(item, plan);
    state.upgrades.set(pp.id, { applied: true });
    state.statusMsg = "Upgraded " + (pp.citekey || pp.key) + " while preserving all notes, annotations, tags, and collections.";
    render();
  }

  function formatVolIssuePagesZls(vol, iss, pgs) {
    const vi = [vol || "", iss ? "(" + iss + ")" : ""].filter(Boolean).join("");
    const p = String(pgs || "").trim();
    if (vi && p) return vi + ": " + p;
    if (vi) return vi;
    if (p) return /^pp?\./i.test(p) ? p : "pp. " + p;
    return "";
  }

  function getLibraryItemsForFrontierMatch() {
    const z = getZotero();
    if (z && z.LibrarySentinel && typeof z.LibrarySentinel.getCachedAuditItems === "function") {
      const cached = z.LibrarySentinel.getCachedAuditItems();
      if (Array.isArray(cached) && cached.length) return cached;
    }
    return [];
  }

  function formatZlsWindowLabel(daysVal) {
    const d = Number(daysVal);
    if (!d || d <= 0) return "All time";
    if (d === 14) return "Last 14 days";
    if (d === 30) return "Last 30 days";
    if (d === 90) return "Last 90 days";
    if (d === 365) return "Last 1 year";
    if (d === 1095) return "Last 3 years";
    if (d === 1825) return "Last 5 years";
    if (d === 3650) return "Last 10 years";
    return "Last " + d + " days";
  }

  function formatZlsSortLabel(sortVal) {
    if (sortVal === "cited") return "Most Cited";
    if (sortVal === "relevance") return "Relevance";
    return "Newest First";
  }

  function buildZlsFrontierProvenanceSnapshot(cleanQ, daysVal, hintMeta) {
    const hm = hintMeta && typeof hintMeta === "object" ? hintMeta : {};
    const prev = state.frontierExecutedMeta || null;
    const flags = [
      formatZlsWindowLabel(state.frontierReferencedByWorkId ? 0 : daysVal),
      formatZlsSortLabel(state.frontierSort),
      state.frontierPeerReviewedOnly ? "Peer-Reviewed" : "",
      state.frontierOaOnly ? "OA Only" : "",
    ].filter(Boolean).join(" · ");

    if (state.frontierCitesWorkId) {
      const basePaper = hm.paperLabel || (prev && prev.kind === "forward" && prev.workId === state.frontierCitesWorkId ? prev.baseSubject : "") || state.frontierCitesLabel || state.frontierCitesWorkId;
      return {
        kind: "forward",
        workId: state.frontierCitesWorkId,
        baseSubject: basePaper,
        tone: "is-violet",
        badge: "SNOWBALL · CITED BY",
        subject: cleanQ ? (basePaper + " · filter: \"" + cleanQ + "\"") : basePaper,
        meta: flags,
      };
    }
    if (state.frontierReferencedByWorkId) {
      const basePaper = hm.paperLabel || (prev && prev.kind === "backward" && prev.workId === state.frontierReferencedByWorkId ? prev.baseSubject : "") || state.frontierReferencedByLabel || state.frontierReferencedByWorkId;
      return {
        kind: "backward",
        workId: state.frontierReferencedByWorkId,
        baseSubject: basePaper,
        tone: "is-violet",
        badge: "SNOWBALL · REFERENCES",
        subject: cleanQ ? (basePaper + " · filter: \"" + cleanQ + "\"") : basePaper,
        meta: flags,
      };
    }
    const matchedSeed =
      hm.kind === "seed" && hm.seedLabel
        ? { label: hm.seedLabel }
        : hm.kind !== "topic" && prev && prev.kind === "seed" && String(prev.query || "").toLowerCase() === cleanQ.toLowerCase()
        ? { label: prev.baseSubject || prev.subject }
        : null;
    if (matchedSeed) {
      return {
        kind: "seed",
        query: cleanQ,
        baseSubject: matchedSeed.label,
        tone: "is-ok",
        badge: "STUDY SEED",
        subject: matchedSeed.label,
        meta: flags,
      };
    }
    return {
      kind: "topic",
      query: cleanQ,
      baseSubject: "\"" + cleanQ + "\"",
      tone: "is-sky",
      badge: "OPENALEX SEARCH",
      subject: "\"" + cleanQ + "\"",
      meta: flags,
    };
  }

  function pushFrontierHistorySnapshot() {
    if (!Array.isArray(state.frontierResults) || state.frontierResults.length === 0) return;
    const ep = state.frontierExecutedParams || null;
    const qVal = ep ? ep.query : state.frontierQuery;
    const daysVal = ep ? ep.days : state.frontierDays;
    const sortVal = ep ? ep.sort : state.frontierSort;
    const prVal = Boolean(ep ? ep.peerReviewedOnly : state.frontierPeerReviewedOnly);
    const oaVal = Boolean(ep ? ep.oaOnly : state.frontierOaOnly);
    const citesId = ep ? ep.citesWorkId : state.frontierCitesWorkId;
    const citesLbl = ep ? ep.citesLabel : state.frontierCitesLabel;
    const citesExp = ep ? ep.citesExpectedCount : state.frontierCitesExpectedCount;
    const refById = ep ? ep.referencedByWorkId : state.frontierReferencedByWorkId;
    const refByLbl = ep ? ep.referencedByLabel : state.frontierReferencedByLabel;
    const paperVal = ep ? ep.snowballPaper : state.frontierSnowballPaper;
    const tagVal = ep ? ep.studyTag : state.frontierStudyTag;
    const resCopy = state.frontierResults.slice();
    const metaCopy = state.frontierExecutedMeta ? Object.assign({}, state.frontierExecutedMeta) : null;
    const snap = {
      query: qVal,
      frontierQuery: qVal,
      days: daysVal,
      frontierDays: daysVal,
      sort: sortVal,
      frontierSort: sortVal,
      peerReviewedOnly: prVal,
      frontierPeerReviewedOnly: prVal,
      oaOnly: oaVal,
      frontierOaOnly: oaVal,
      citesWorkId: citesId,
      frontierCitesWorkId: citesId,
      citesLabel: citesLbl,
      frontierCitesLabel: citesLbl,
      citesExpectedCount: citesExp,
      frontierCitesExpectedCount: citesExp,
      referencedByWorkId: refById,
      frontierReferencedByWorkId: refById,
      referencedByLabel: refByLbl,
      frontierReferencedByLabel: refByLbl,
      snowballPaper: paperVal,
      frontierPaper: paperVal,
      studyTag: tagVal,
      frontierStudyTag: tagVal,
      results: resCopy,
      frontierResults: resCopy,
      executedMeta: metaCopy,
      frontierExecutedMeta: metaCopy,
      page: state.frontierPage,
      frontierPage: state.frontierPage,
      totalCount: state.frontierTotalCount,
      frontierTotalCount: state.frontierTotalCount,
      hasMore: state.frontierHasMore,
      frontierHasMore: state.frontierHasMore,
      rawLoadedCount: state.frontierRawLoadedCount,
      lens: state.frontierLens,
      localFilter: state.frontierLocalFilter,
      md: state.frontierMd,
    };
    const top = state.frontierHistoryStack[state.frontierHistoryStack.length - 1];
    const topQ = top ? (top.query !== undefined ? top.query : top.frontierQuery) : null;
    const topCites = top ? (top.citesWorkId !== undefined ? top.citesWorkId : top.frontierCitesWorkId) : null;
    const topRefBy = top ? (top.referencedByWorkId !== undefined ? top.referencedByWorkId : top.frontierReferencedByWorkId) : null;
    const topDays = top ? (top.days !== undefined ? top.days : top.frontierDays) : null;
    const topSort = top ? (top.sort !== undefined ? top.sort : top.frontierSort) : null;
    if (
      top &&
      topQ === snap.query &&
      topCites === snap.citesWorkId &&
      topRefBy === snap.referencedByWorkId &&
      topDays === snap.days &&
      topSort === snap.sort
    ) {
      state.frontierHistoryStack[state.frontierHistoryStack.length - 1] = snap;
      return;
    }
    state.frontierHistoryStack.push(snap);
    if (state.frontierHistoryStack.length > 12) {
      state.frontierHistoryStack.splice(0, state.frontierHistoryStack.length - 12);
    }
  }

  function restoreFrontierHistorySnapshot() {
    if (!state.frontierHistoryStack.length) return;
    const snap = state.frontierHistoryStack.pop();
    if (!snap) return;
    const qVal = String(snap.query !== undefined ? snap.query : (snap.frontierQuery || ""));
    const daysVal = snap.days !== undefined ? snap.days : (snap.frontierDays != null ? Number(snap.frontierDays) : 1825);
    const sortVal = String(snap.sort || snap.frontierSort || "relevance");
    const prVal = Boolean(snap.peerReviewedOnly !== undefined ? snap.peerReviewedOnly : snap.frontierPeerReviewedOnly);
    const oaVal = Boolean(snap.oaOnly !== undefined ? snap.oaOnly : snap.frontierOaOnly);
    const citesId = String(snap.citesWorkId !== undefined ? snap.citesWorkId : (snap.frontierCitesWorkId || ""));
    const citesLbl = String(snap.citesLabel !== undefined ? snap.citesLabel : (snap.frontierCitesLabel || ""));
    const citesExp = snap.citesExpectedCount !== undefined ? snap.citesExpectedCount : (snap.frontierCitesExpectedCount != null ? snap.frontierCitesExpectedCount : null);
    const refById = String(snap.referencedByWorkId !== undefined ? snap.referencedByWorkId : (snap.frontierReferencedByWorkId || ""));
    const refByLbl = String(snap.referencedByLabel !== undefined ? snap.referencedByLabel : (snap.frontierReferencedByLabel || ""));
    const paperVal = snap.snowballPaper !== undefined ? snap.snowballPaper : (snap.frontierPaper || snap.frontierAnchorItem || null);
    const tagVal = String(snap.studyTag !== undefined ? snap.studyTag : (snap.frontierStudyTag || ""));
    const resArr = Array.isArray(snap.results) ? snap.results.slice() : (Array.isArray(snap.frontierResults) ? snap.frontierResults.slice() : []);
    const metaVal = snap.executedMeta !== undefined ? snap.executedMeta : (snap.frontierExecutedMeta || null);
    const pageVal = Number(snap.page || snap.frontierPage) || 1;
    const totalVal = Number(snap.totalCount !== undefined ? snap.totalCount : snap.frontierTotalCount) || resArr.length;
    const hasMoreVal = Boolean(snap.hasMore !== undefined ? snap.hasMore : snap.frontierHasMore);

    state.frontierQuery = qVal;
    state.frontierDays = daysVal;
    state.frontierSort = sortVal;
    state.frontierPeerReviewedOnly = prVal;
    state.frontierOaOnly = oaVal;
    state.frontierCitesWorkId = citesId;
    state.frontierCitesLabel = citesLbl;
    state.frontierCitesExpectedCount = citesExp;
    state.frontierReferencedByWorkId = refById;
    state.frontierReferencedByLabel = refByLbl;
    state.frontierSnowballPaper = paperVal;
    state.frontierSelectedPaper = paperVal;
    state.frontierStudyTag = tagVal;
    state.frontierResults = resArr;
    state.frontierExecutedMeta = metaVal;
    state.frontierExecutedParams = {
      query: qVal,
      days: daysVal,
      sort: sortVal,
      peerReviewedOnly: prVal,
      oaOnly: oaVal,
      citesWorkId: citesId,
      citesLabel: citesLbl,
      citesExpectedCount: citesExp,
      referencedByWorkId: refById,
      referencedByLabel: refByLbl,
      snowballPaper: paperVal,
      studyTag: tagVal,
    };
    state.frontierPage = pageVal;
    state.frontierTotalCount = totalVal;
    state.frontierHasMore = hasMoreVal;
    state.frontierRawLoadedCount = snap.rawLoadedCount || resArr.length;
    state.frontierLens = snap.lens || "all";
    state.frontierLocalFilter = snap.localFilter || "";
    state.frontierMd = snap.md || "";
    state.frontierSelectedUids = new Set();
    state.statusMsg = "Restored previous OpenAlex discovery view (" + state.frontierResults.length + " works · $0.00).";
    render();
  }

  async function runFrontierLookup(hintMeta, lookupOpts) {
    const z = getZotero();
    const core = window.LibrarySentinelCore;
    if (!z || !core) return;
    const lo = lookupOpts && typeof lookupOpts === "object" ? lookupOpts : {};
    const appendPage = Boolean(lo.appendPage);
    const cleanQ = String(state.frontierQuery || "").trim();
    if (!cleanQ && !state.frontierCitesWorkId && !state.frontierReferencedByWorkId) {
      state.statusMsg = "Enter a topic query, click an Active Study seed, or pick Cited By / References on a paper first.";
      render();
      return;
    }
    const effHint = hintMeta && typeof hintMeta === "object" && !hintMeta.type ? hintMeta : {};
    if (!appendPage && !lo.skipHistory) {
      pushFrontierHistorySnapshot();
    }
    const targetPage = appendPage ? ((Number(state.frontierPage) || 1) + 1) : 1;
    if (appendPage) {
      state.frontierLoadingMore = true;
      state.statusMsg = "Loading OpenAlex page " + targetPage + "…";
    } else {
      state.frontierLoading = true;
      state.frontierPendingMeta = buildZlsFrontierProvenanceSnapshot(cleanQ, state.frontierDays, effHint);
      state.statusMsg = state.frontierCitesWorkId
        ? ("Querying OpenAlex for works citing " + (state.frontierCitesLabel || state.frontierCitesWorkId) + "…")
        : state.frontierReferencedByWorkId
        ? ("Querying OpenAlex for foundational works cited by " + (state.frontierReferencedByLabel || state.frontierReferencedByWorkId) + "…")
        : "Querying OpenAlex for scholarly works…";
    }
    render();
    try {
      if (!getLibraryItemsForFrontierMatch().length && z.LibrarySentinel && typeof z.LibrarySentinel.auditLibrary === "function") {
        try {
          await z.LibrarySentinel.auditLibrary();
        } catch (_) {}
      }
      const mailto = z.LibrarySentinel.getPref("mailto", "");
      const fetchFrontierPage = async (daysVal, pageNum) => {
        const u = core.buildOpenAlexFrontierUrl(cleanQ, {
          days: daysVal,
          sort: state.frontierSort,
          peerReviewedOnly: Boolean(state.frontierPeerReviewedOnly),
          oaOnly: Boolean(state.frontierOaOnly),
          citesWorkId: state.frontierCitesWorkId || "",
          referencedByWorkId: state.frontierReferencedByWorkId || "",
          perPage: 25,
          page: pageNum,
          mailto,
        });
        const resp = await z.HTTP.request("GET", u, {
          responseType: "json",
          headers: { Accept: "application/json" },
        });
        const body = resp && resp.response ? resp.response : {};
        const items = Array.isArray(body.results) ? body.results : [];
        return { body, items };
      };
      let pageRes = await fetchFrontierPage(state.frontierDays, targetPage);
      let rawResults = pageRes.items;
      let widenedToAllTime = false;
      if (
        !appendPage &&
        !rawResults.length &&
        state.frontierCitesWorkId &&
        !cleanQ &&
        (state.frontierDays === 365 || state.frontierDays === 1825) &&
        (state.frontierCitesExpectedCount == null || state.frontierCitesExpectedCount > 0)
      ) {
        state.frontierDays = 0;
        pageRes = await fetchFrontierPage(0, 1);
        rawResults = pageRes.items;
        widenedToAllTime = true;
      }
      const extraProperNouns = z.LibrarySentinel.getPref("extraProperNouns", "");
      const normalizedBatch = typeof core.normalizeFrontierResults === "function"
        ? core.normalizeFrontierResults(rawResults, {
            libraryItems: getLibraryItemsForFrontierMatch(),
            extraProperNouns,
            deduplicate: true,
            hideBareIssues: true,
          })
        : rawResults;

      let combinedResults = normalizedBatch;
      if (appendPage) {
        const seenUids = new Set(state.frontierResults.map((r) => r && r.uid).filter(Boolean));
        const seenDois = new Set(state.frontierResults.map((r) => r && r.doi && String(r.doi).toLowerCase()).filter(Boolean));
        combinedResults = state.frontierResults.slice();
        for (let bi = 0; bi < normalizedBatch.length; bi++) {
          const cand = normalizedBatch[bi];
          if (!cand) continue;
          const lowDoi = cand.doi ? String(cand.doi).toLowerCase() : "";
          if ((cand.uid && seenUids.has(cand.uid)) || (lowDoi && seenDois.has(lowDoi))) continue;
          if (cand.uid) seenUids.add(cand.uid);
          if (lowDoi) seenDois.add(lowDoi);
          combinedResults.push(cand);
        }
      }
      for (let ci = 0; ci < combinedResults.length; ci++) {
        const c = combinedResults[ci];
        if (!c) continue;
        const ov = state.frontierItemDestOverrides.get(c.uid);
        if (ov) c._targetDestId = ov;
        const imp = state.frontierImportedByUid.get(c.uid);
        if (imp) c._importedReceipt = imp;
      }

      const nextRawLoaded = (appendPage ? state.frontierRawLoadedCount : 0) + rawResults.length;
      const metaInfo = typeof core.extractOpenAlexResponseMeta === "function"
        ? core.extractOpenAlexResponseMeta(pageRes.body, nextRawLoaded)
        : { totalCount: combinedResults.length, page: targetPage, perPage: 25, hasMore: false };

      state.frontierResults = combinedResults;
      state.frontierPage = targetPage;
      state.frontierRawLoadedCount = nextRawLoaded;
      state.frontierTotalCount = Math.max(combinedResults.length, Number(metaInfo.totalCount) || 0);
      state.frontierHasMore = Boolean(metaInfo.hasMore && rawResults.length > 0);
      if (!appendPage) {
        state.frontierExecutedMeta = buildZlsFrontierProvenanceSnapshot(cleanQ, state.frontierDays, effHint);
        state.frontierExecutedParams = {
          query: cleanQ,
          days: state.frontierDays,
          sort: state.frontierSort,
          peerReviewedOnly: state.frontierPeerReviewedOnly,
          oaOnly: state.frontierOaOnly,
          citesWorkId: state.frontierCitesWorkId,
          citesLabel: state.frontierCitesLabel,
          citesExpectedCount: state.frontierCitesExpectedCount,
          referencedByWorkId: state.frontierReferencedByWorkId,
          referencedByLabel: state.frontierReferencedByLabel,
          snowballPaper: state.frontierSnowballPaper,
          studyTag: state.frontierStudyTag,
        };
        state.frontierLens = "all";
        state.frontierSelectedUids = new Set();
        state.frontierExpandedAbstracts = new Set();
        if (effHint.kind === "seed" || (!effHint.kind && state.frontierActiveDrawer === "seeds")) {
          state.frontierActiveDrawer = "seeds";
        } else if (combinedResults.length > 0) {
          state.frontierActiveDrawer = "";
        }
      }
      if (typeof core.recordSessionTrailEvent === "function") {
        const execMeta = state.frontierExecutedMeta || {};
        const trailKind = state.frontierCitesWorkId
          ? "cited-by"
          : state.frontierReferencedByWorkId
          ? "references"
          : execMeta.kind === "seed" || effHint.kind === "seed"
          ? "study-seed"
          : "openalex-search";
        const trailLabel = state.frontierCitesWorkId
          ? (state.frontierCitesLabel || execMeta.baseSubject || state.frontierCitesWorkId)
          : state.frontierReferencedByWorkId
          ? (state.frontierReferencedByLabel || execMeta.baseSubject || state.frontierReferencedByWorkId)
          : (execMeta.baseSubject || cleanQ || "OpenAlex Discovery");
        state.activeSessionLedger = core.recordSessionTrailEvent(ensureActiveSessionLedger(), {
          kind: trailKind,
          label: trailLabel,
          query: cleanQ,
          filtersLabel: execMeta.meta || "",
          items: combinedResults,
          resultCount: combinedResults.length,
          totalAvailable: state.frontierTotalCount,
          pageCount: targetPage,
        });
      }
      const queryDesc = [
        cleanQ,
        state.frontierCitesWorkId ? ("cites:" + (state.frontierCitesLabel || state.frontierCitesWorkId)) : "",
        state.frontierReferencedByWorkId ? ("references-of:" + (state.frontierReferencedByLabel || state.frontierReferencedByWorkId)) : "",
      ].filter(Boolean).join(" · ");
      state.frontierMd = core.formatFrontierDigestMD(combinedResults, {
        query: queryDesc || "Literature Discovery",
        includeAbstracts: false,
      });
      const inLibCount = combinedResults.filter((c) => c && c.existingItem).length;
      const oaCount = combinedResults.filter((c) => c && (c.oaPdfUrl || c.isOa)).length;
      const suppressedCount = Math.max(0, rawResults.length - normalizedBatch.length);
      const parts = [
        appendPage
          ? ("Loaded " + combinedResults.length + " of " + state.frontierTotalCount.toLocaleString() + " OpenAlex work(s)")
          : ("Fetched " + combinedResults.length + (state.frontierTotalCount > combinedResults.length ? (" of " + state.frontierTotalCount.toLocaleString()) : "") + " OpenAlex work(s)"),
      ];
      if (widenedToAllTime) parts.push("widened window to All time");
      if (oaCount) parts.push(oaCount + " Open-Access");
      if (inLibCount) parts.push(inLibCount + " already in Zotero");
      if (!appendPage && suppressedCount) parts.push(suppressedCount + " duplicate/paratext record(s) collapsed");
      state.statusMsg = parts.join(" · ") + ".";
    } catch (err) {
      state.statusMsg = "OpenAlex lookup failed: " + String((err && err.message) || err);
    } finally {
      state.frontierLoading = false;
      state.frontierLoadingMore = false;
      state.frontierPendingMeta = null;
      render();
    }
  }

  async function runMissingFromCollectionCoCitationRanker(overrideScope) {
    const z = getZotero();
    const core = window.LibrarySentinelCore;
    if (!z || !z.LibrarySentinel || !core || typeof core.rankMissingCoCitedWorks !== "function") return;

    const sentApi = z.LibrarySentinel;
    const ov = overrideScope && typeof overrideScope === "object" ? overrideScope : null;
    if (ov) {
      state.coCitationScopeDestId = String(ov.destId || "");
      state.coCitationLibraryID = ov.libraryID != null ? Number(ov.libraryID) : null;
      state.coCitationCollectionID = ov.collectionID != null ? Number(ov.collectionID) : null;
      state.coCitationScopeLabel = String(ov.scopeLabel || ov.name || "");
    }

    pushFrontierHistorySnapshot();
    state.frontierLoading = true;
    state.frontierPendingMeta = {
      kind: "co-citation-gap",
      tone: "is-violet",
      badge: "CO-CITATION GAPS",
      subject: state.coCitationScopeLabel || state.scopeLabel || "Active Collection",
      meta: "Scanning up to 20 owned papers for missing co-cited works…",
    };
    state.statusMsg = "Gathering owned papers & resolving referenced works for co-citation gap ranking…";
    render();

    try {
      if (!getLibraryItemsForFrontierMatch().length && typeof sentApi.auditLibrary === "function") {
        try {
          await sentApi.auditLibrary();
        } catch (_) {}
      }
      const allLibraryItems = getLibraryItemsForFrontierMatch();
      const targetColId = state.coCitationCollectionID || state.collectionID || null;
      const targetLibId = state.coCitationLibraryID || state.libraryID || null;
      let cohortInfo = null;
      if (typeof sentApi.listItemsForCoCitationScope === "function") {
        cohortInfo = await sentApi.listItemsForCoCitationScope({
          collectionID: targetColId,
          libraryID: targetLibId,
          maxItems: 20,
        });
      }
      const cohortItems =
        cohortInfo && Array.isArray(cohortInfo.items)
          ? cohortInfo.items
          : allLibraryItems.slice(0, 20);
      const scopeName =
        state.coCitationScopeLabel ||
        (cohortInfo && cohortInfo.scopeLabel) ||
        state.scopeLabel ||
        "My Library";

      if (!cohortItems.length) {
        state.statusMsg = "No scholarly papers found in \"" + scopeName + "\" to rank co-citation gaps.";
        return;
      }

      const mailto = typeof sentApi.getPref === "function" ? sentApi.getPref("mailto", "") : "";
      const extraProperNouns = typeof sentApi.getPref === "function" ? sentApi.getPref("extraProperNouns", "") : "";
      const ownedSourcesWithRefs = [];

      for (let i = 0; i < cohortItems.length; i++) {
        const srcItem = cohortItems[i];
        state.statusMsg =
          "Inspecting references (" + (i + 1) + "/" + cohortItems.length + "): " +
          String(srcItem.title || srcItem.citekey || "paper").slice(0, 48) + "…";
        let refs = [];

        // 1. Primary: OpenAlex referenced-works lookup via Zotero.HTTP.request (0 bare fetch)
        if (srcItem.doi && z.HTTP && typeof z.HTTP.request === "function") {
          try {
            let oaId = "";
            if (typeof sentApi.resolveOpenAlexWorkForItem === "function") {
              const resolved = await sentApi.resolveOpenAlexWorkForItem(srcItem);
              oaId = (resolved && resolved.openAlexId) || "";
            } else if (typeof core.buildOpenAlexResolveWorkUrl === "function") {
              const rUrl = core.buildOpenAlexResolveWorkUrl(srcItem, { mailto });
              if (rUrl) {
                const rResp = await z.HTTP.request("GET", rUrl, {
                  responseType: "json",
                  headers: { Accept: "application/json" },
                });
                const rBody = rResp && rResp.response ? rResp.response : null;
                const wObj = rBody && (Array.isArray(rBody.results) ? rBody.results[0] : rBody);
                oaId = wObj && wObj.id ? core.normalizeOpenAlexWorkId(wObj.id) : "";
              }
            }
            if (oaId && typeof core.buildOpenAlexFrontierUrl === "function") {
              const refsUrl = core.buildOpenAlexFrontierUrl("", {
                referencedByWorkId: oaId,
                days: 0,
                perPage: 50,
                page: 1,
                mailto,
              });
              const resp = await z.HTTP.request("GET", refsUrl, {
                responseType: "json",
                headers: { Accept: "application/json" },
              });
              const body = resp && resp.response ? resp.response : {};
              const rawWorks = Array.isArray(body.results) ? body.results : [];
              refs = typeof core.normalizeFrontierResults === "function"
                ? core.normalizeFrontierResults(rawWorks, {
                    libraryItems: allLibraryItems,
                    extraProperNouns,
                    deduplicate: true,
                    hideBareIssues: true,
                  })
                : rawWorks;
            }
          } catch (_) {}
        }

        // 2. $0.00 Local PDF / Zotero Note bibliography fallback when item has no DOI or OpenAlex had 0 refs
        if (!refs.length && srcItem.itemID && typeof sentApi.harvestBibliographyFromItem === "function") {
          try {
            const localHarv = await sentApi.harvestBibliographyFromItem(srcItem.itemID, {
              libraryItems: allLibraryItems,
            });
            if (localHarv && localHarv.ok && Array.isArray(localHarv.entries) && localHarv.entries.length > 0) {
              refs = localHarv.entries;
            }
          } catch (_) {}
        }

        if (refs.length > 0) {
          ownedSourcesWithRefs.push({
            sourceKey: srcItem.key || String(srcItem.itemID || ("src_" + i)),
            sourceCitekey: srcItem.citekey || "",
            sourceTitle: srcItem.title || "",
            sourceYear: srcItem.year || "",
            references: refs,
          });
        }
      }

      const minCoCited = cohortItems.length >= 2 ? 2 : 1;
      let ranked = core.rankMissingCoCitedWorks(ownedSourcesWithRefs, allLibraryItems, {
        minCoCitedCount: minCoCited,
        maxResults: 50,
        totalCohortSize: cohortItems.length,
        extraProperNouns,
      });
      if (!ranked.length && minCoCited > 1 && ownedSourcesWithRefs.length > 0) {
        ranked = core.rankMissingCoCitedWorks(ownedSourcesWithRefs, allLibraryItems, {
          minCoCitedCount: 1,
          maxResults: 50,
          totalCohortSize: cohortItems.length,
          extraProperNouns,
        });
      }

      for (let ri = 0; ri < ranked.length; ri++) {
        const c = ranked[ri];
        if (!c) continue;
        c.totalCohortSize = cohortItems.length;
        const prSig =
          typeof core.deriveWorkPeerReviewSignals === "function"
            ? core.deriveWorkPeerReviewSignals({
                venue: c.venue || c.publicationTitle || "",
                doi: c.doi || "",
                rawWorkType: c.type || c.itemType || "",
                title: c.title || "",
              })
            : {};
        if (c.isJournalArticle === undefined) c.isJournalArticle = Boolean(prSig.isJournalArticle);
        if (c.isConferencePaper === undefined) c.isConferencePaper = Boolean(prSig.isConferencePaper);
        if (c.isPreprintOrRepo === undefined) c.isPreprintOrRepo = Boolean(prSig.isPreprintOrRepo);
        if (c.isPeerReviewed === undefined) c.isPeerReviewed = Boolean(prSig.isPeerReviewed);
        if (c.isRetracted === undefined) c.isRetracted = Boolean(prSig.isRetracted);
        const ovDest = state.frontierItemDestOverrides.get(c.uid);
        if (ovDest) c._targetDestId = ovDest;
        const imp = state.frontierImportedByUid.get(c.uid);
        if (imp) c._importedReceipt = imp;
      }

      state.frontierQuery = "";
      state.frontierCitesWorkId = "";
      state.frontierCitesLabel = "";
      state.frontierReferencedByWorkId = "";
      state.frontierReferencedByLabel = "";
      state.frontierResults = ranked;
      state.frontierPage = 1;
      state.frontierRawLoadedCount = ranked.length;
      state.frontierTotalCount = ranked.length;
      state.frontierHasMore = false;
      state.frontierLens = "all";
      state.frontierSelectedUids = new Set();
      state.frontierExpandedAbstracts = new Set();
      state.frontierExecutedMeta = {
        kind: "co-citation-gap",
        tone: "is-violet",
        badge: "MISSING FROM COLLECTION",
        subject: scopeName + " (" + cohortItems.length + " paper" + (cohortItems.length === 1 ? "" : "s") + ")",
        meta: ranked.length + " unowned co-cited gap" + (ranked.length === 1 ? "" : "s"),
      };
      if (ranked.length > 0) {
        state.frontierActiveDrawer = "";
      }

      if (typeof core.recordSessionTrailEvent === "function") {
        state.activeSessionLedger = core.recordSessionTrailEvent(ensureActiveSessionLedger(), {
          kind: "co-citation-gap",
          label: "Missing From Collection: " + scopeName + " (" + cohortItems.length + " papers)",
          filtersLabel: "Co-Citation Frequency Ranker",
          items: ranked,
          resultCount: ranked.length,
        });
      }

      if (typeof core.formatFrontierDigestMD === "function") {
        state.frontierMd = core.formatFrontierDigestMD(ranked, {
          query: "Missing From Collection — " + scopeName,
          includeAbstracts: false,
        });
      }
      state.statusMsg =
        ranked.length > 0
          ? ("Ranked " + ranked.length + " missing co-cited work(s) across " + cohortItems.length + " paper(s) in \"" + scopeName + "\".")
          : ("Scanned " + cohortItems.length + " paper(s) in \"" + scopeName + "\" — 0 unowned co-cited gaps found.");
    } catch (err) {
      state.statusMsg = "Co-citation gap ranking failed: " + String((err && err.message) || err);
    } finally {
      state.frontierLoading = false;
      state.frontierPendingMeta = null;
      render();
    }
  }

  async function runFrontierSnowballFromSeed(seedOverride, direction) {
    const z = getZotero();
    if (!z || !z.LibrarySentinel) return;
    const seed = seedOverride || (typeof z.LibrarySentinel.getSelectedZoteroSeedItem === "function"
      ? z.LibrarySentinel.getSelectedZoteroSeedItem()
      : null);
    if (!seed) {
      state.statusMsg = "Select a scholarly paper in Zotero first to snowball citations.";
      render();
      return;
    }
    const prelimLbl = [seed.authorYear || seed.label || "", seed.title ? String(seed.title).slice(0, 74) : ""].filter(Boolean).join(" — ") || "Selected paper";
    state.frontierLoading = true;
    state.frontierPendingMeta = {
      kind: direction === "references" ? "backward" : "forward",
      tone: "is-violet",
      badge: direction === "references" ? "SNOWBALL · REFERENCES" : "SNOWBALL · CITED BY",
      subject: prelimLbl,
      meta: "Resolving OpenAlex Work ID…",
    };
    state.statusMsg = "Resolving " + (seed.label || seed.title) + " on OpenAlex…";
    render();
    try {
      const resolved = await z.LibrarySentinel.resolveOpenAlexWorkForItem(seed);
      if (!resolved || !resolved.openAlexId) {
        state.frontierLoading = false;
        state.frontierPendingMeta = null;
        state.statusMsg = "Could not match \"" + (seed.title || "selected item") + "\" to an OpenAlex Work ID.";
        render();
        return;
      }
      state.frontierQuery = "";
      state.frontierSnowballPaper = seed;
      state.frontierPaperCleared = false;
      const shortLbl = seed.authorYear || seed.label || resolved.title.slice(0, 36);
      const fullPaperLbl = [shortLbl, (seed.title || resolved.title || "").slice(0, 76)].filter(Boolean).join(" — ");
      if (direction === "references") {
        state.frontierReferencedByWorkId = resolved.openAlexId;
        state.frontierReferencedByLabel = shortLbl;
        state.frontierCitesWorkId = "";
        state.frontierCitesLabel = "";
        state.frontierDays = 0;
      } else {
        state.frontierCitesWorkId = resolved.openAlexId;
        state.frontierCitesLabel = shortLbl;
        state.frontierCitesExpectedCount = typeof resolved.citedByCount === "number" ? resolved.citedByCount : null;
        state.frontierReferencedByWorkId = "";
        state.frontierReferencedByLabel = "";
        if (state.frontierDays === 14 || state.frontierDays === 30) {
          state.frontierDays = 365;
        }
      }
      await runFrontierLookup({
        kind: direction === "references" ? "backward" : "forward",
        paperLabel: fullPaperLbl || shortLbl,
      });
    } catch (err) {
      state.frontierLoading = false;
      state.frontierPendingMeta = null;
      state.statusMsg = "OpenAlex snowball lookup failed: " + String((err && err.message) || err);
      render();
    }
  }

  function buildSentinelDestinationCatalog(includeInbox, allowReadOnly) {
    const z = getZotero();
    const core = window.LibrarySentinelCore;
    if (!core || typeof core.buildImportDestinationsCatalog !== "function") return null;
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    const rawLibs = sentApi && typeof sentApi.listDestinationLibraries === "function"
      ? sentApi.listDestinationLibraries({ allowReadOnly: Boolean(allowReadOnly) })
      : [];
    const recentIds = sentApi && typeof sentApi.getRecentImportDestinations === "function"
      ? sentApi.getRecentImportDestinations()
      : [];
    const userLibID = (z && z.Libraries && z.Libraries.userLibraryID) || 1;
    let activeLibID = userLibID;
    try {
      if (state.collectionID && z && z.Collections && typeof z.Collections.get === "function") {
        const colObj = z.Collections.get(state.collectionID);
        if (colObj && colObj.libraryID) activeLibID = colObj.libraryID;
      } else {
        const zp = z && typeof z.getActiveZoteroPane === "function" ? z.getActiveZoteroPane() : null;
        if (zp && typeof zp.getSelectedLibraryIDs === "function") {
          const sel = zp.getSelectedLibraryIDs();
          if (Array.isArray(sel) && sel[0]) activeLibID = sel[0];
        }
      }
    } catch (_) {}
    if (!state.frontierDestId && sentApi && typeof sentApi.getPref === "function") {
      const saved = String(sentApi.getPref("lastFrontierDestId", "") || "").trim();
      if (saved) state.frontierDestId = saved;
    }
    return core.buildImportDestinationsCatalog(rawLibs, {
      includeInbox: includeInbox !== false,
      inboxName: "_Frontier_Inbox",
      activeTarget: {
        scopeId: "lib:" + Number(activeLibID),
        collectionId: state.collectionID || null,
      },
      recentIds,
    });
  }

  function resolveSentinelDest(catalog, selection) {
    if (typeof selection === "string" && selection.startsWith("folder::")) {
      return state.localFolderDests.get(selection) || buildLocalFolderDestObject(selection);
    }
    const core = window.LibrarySentinelCore;
    if (!catalog || !core || typeof core.resolveImportDestination !== "function") return null;
    const z = getZotero();
    const userLibID = (z && z.Libraries && z.Libraries.userLibraryID) || 1;
    return core.resolveImportDestination(catalog, selection, "lib:" + Number(userLibID));
  }

  function destToImportOpts(dest) {
    const z = getZotero();
    const userLibID = (z && z.Libraries && z.Libraries.userLibraryID) || 1;
    if (!dest) {
      return {
        libraryID: userLibID,
        collectionID: null,
        targetCollectionMode: "inbox",
        inboxCollectionName: "_Frontier_Inbox",
      };
    }
    const libID = Number(dest.libraryID) || userLibID;
    if (dest.kind === "inbox") {
      return {
        libraryID: libID,
        collectionID: dest.inboxExists && dest.collectionId ? Number(dest.collectionId) : null,
        targetCollectionMode: "inbox",
        inboxCollectionName: dest.inboxName || "_Frontier_Inbox",
      };
    }
    if (dest.kind === "root") {
      return {
        libraryID: libID,
        collectionID: null,
        targetCollectionMode: "root",
        inboxCollectionName: "_Frontier_Inbox",
      };
    }
    return {
      libraryID: libID,
      collectionID: dest.collectionId != null ? Number(dest.collectionId) : null,
      targetCollectionMode: "custom",
      inboxCollectionName: "_Frontier_Inbox",
    };
  }

  function resolveFrontierTargetImportOpts() {
    const catalog = buildSentinelDestinationCatalog(true);
    const dest = resolveSentinelDest(catalog, state.frontierDestId || state.frontierTargetMode || "inbox");
    return destToImportOpts(dest);
  }

  function createZlsDestSvgIcon(doc, kind, size) {
    const NS = "http://www.w3.org/2000/svg";
    const s = size || 12;
    const svg = doc.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(s));
    svg.setAttribute("height", String(s));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    const pathsByKind = {
      users: [
        "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",
        "M9 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
        "M22 21v-2a4 4 0 0 0-3-3.87",
        "M16 3.13a4 4 0 0 1 0 7.75",
      ],
      landmark: [
        "M3 22h18",
        "M6 18v-7",
        "M10 18v-7",
        "M14 18v-7",
        "M18 18v-7",
        "M12 2 20 7H4z",
      ],
      inbox: [
        "M22 12h-6l-2 3h-4l-2-3H2",
        "M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z",
      ],
      library: [
        "m16 6 4 14",
        "M12 6v14",
        "M8 8v12",
        "M4 4v16",
      ],
      folder: [
        "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z",
      ],
      search: [
        "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z",
        "m21 21-4.3-4.3",
      ],
      lock: [
        "M7 11V7a5 5 0 0 1 10 0v4",
        "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z",
      ],
      file: [
        "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z",
        "M14 2v4a2 2 0 0 0 2 2h4",
        "M10 9H8",
        "M16 13H8",
        "M16 17H8",
      ],
    };
    const paths = pathsByKind[kind] || pathsByKind.folder;
    if (kind === "users") {
      const p1 = doc.createElementNS(NS, "path");
      p1.setAttribute("d", "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2");
      svg.appendChild(p1);
      const c1 = doc.createElementNS(NS, "circle");
      c1.setAttribute("cx", "9");
      c1.setAttribute("cy", "7");
      c1.setAttribute("r", "4");
      svg.appendChild(c1);
      const p2 = doc.createElementNS(NS, "path");
      p2.setAttribute("d", "M22 21v-2a4 4 0 0 0-3-3.87");
      svg.appendChild(p2);
      const p3 = doc.createElementNS(NS, "path");
      p3.setAttribute("d", "M16 3.13a4 4 0 0 1 0 7.75");
      svg.appendChild(p3);
      return svg;
    }
    for (let i = 0; i < paths.length; i++) {
      const p = doc.createElementNS(NS, "path");
      p.setAttribute("d", paths[i]);
      svg.appendChild(p);
    }
    return svg;
  }

  function renderZlsDestinationTriggerButton(doc, dest, onOpen, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const core = window.LibrarySentinelCore;
    const isLocalFolder = Boolean(dest && dest.kind === "local-folder");
    const parts = isLocalFolder
      ? {
          scopeBadge: "Local Disk",
          isGroup: false,
          kind: "folder",
          targetText: dest.targetLabel || dest.name || "Local Folder",
          autoCreate: false,
          tooltip: "Local Disk Folder: " + (dest.folderPath || dest.pathLabel || ""),
        }
      : (core && typeof core.formatDestinationButtonParts === "function"
        ? core.formatDestinationButtonParts(dest)
        : { scopeBadge: "My Library", isGroup: false, kind: "inbox", targetText: "_Frontier_Inbox (auto-create)", autoCreate: true, tooltip: "Choose Zotero destination" });
    const destToneCls = isLocalFolder ? " is-local-folder-dest" : " is-zotero-dest-blue";
    const btn = el(
      doc,
      "button",
      "zls-dest-trigger-btn" + (parts.isGroup ? " is-group-dest" : " is-personal-dest") + destToneCls
    );
    btn.setAttribute("type", "button");
    btn.setAttribute("title", o.title || parts.tooltip);

    const scopeTag = el(
      doc,
      "span",
      "zls-dest-scope-tag" + (parts.isGroup ? " is-group" : "") + (isLocalFolder ? " is-local-folder-dest" : "")
    );
    scopeTag.appendChild(createZlsDestSvgIcon(doc, isLocalFolder ? "folder" : (parts.isGroup ? "users" : "landmark"), 12));
    scopeTag.appendChild(el(doc, "span", "", parts.isGroup ? (parts.scopeBadge + " · Shared") : parts.scopeBadge));
    btn.appendChild(scopeTag);

    btn.appendChild(el(doc, "span", "zls-dest-sep", "▸"));

    const targetWrap = el(doc, "span", "zls-dest-target-wrap" + destToneCls);
    const targetIcoSpan = el(doc, "span", "zls-dest-target-ico" + destToneCls);
    targetIcoSpan.appendChild(createZlsDestSvgIcon(doc, parts.kind === "inbox" ? "inbox" : parts.kind === "root" ? "library" : "folder", 12));
    targetWrap.appendChild(targetIcoSpan);
    const cleanTarget = (o.scopeMode && parts.kind === "root")
      ? "Entire Library"
      : (parts.autoCreate
        ? String(parts.targetText || "").replace(/\s*\(auto-create\)\s*$/i, "")
        : parts.targetText);
    targetWrap.appendChild(el(doc, "span", "zls-dest-target-lbl", cleanTarget));
    if (parts.autoCreate && !o.scopeMode) {
      targetWrap.appendChild(el(doc, "span", "zls-dest-autocreate-tag", "AUTO-CREATE"));
    }
    btn.appendChild(targetWrap);
    btn.appendChild(el(doc, "span", "zls-dest-caret", "▾"));
    btn.addEventListener("click", () => onOpen());
    return btn;
  }

  function readFrontierSeedPrefs(sentApi) {
    let customSeeds = [];
    let overrides = {};
    let dismissedIds = [];
    if (sentApi && typeof sentApi.getPref === "function") {
      try {
        const c = JSON.parse(String(sentApi.getPref("frontierCustomSeedsJson", "[]") || "[]"));
        if (Array.isArray(c)) customSeeds = c;
      } catch (_) {}
      try {
        const o = JSON.parse(String(sentApi.getPref("frontierSeedOverridesJson", "{}") || "{}"));
        if (o && typeof o === "object" && !Array.isArray(o)) overrides = o;
      } catch (_) {}
      try {
        const d = JSON.parse(String(sentApi.getPref("frontierDismissedSeedIdsJson", "[]") || "[]"));
        if (Array.isArray(d)) dismissedIds = d;
      } catch (_) {}
    }
    return { customSeeds, overrides, dismissedIds };
  }

  function writeFrontierSeedPrefs(sentApi, patch) {
    if (!sentApi || typeof sentApi.setPref !== "function") return;
    const p = patch && typeof patch === "object" ? patch : {};
    if (p.customSeeds !== undefined) {
      sentApi.setPref("frontierCustomSeedsJson", JSON.stringify(Array.isArray(p.customSeeds) ? p.customSeeds : []));
    }
    if (p.overrides !== undefined) {
      sentApi.setPref("frontierSeedOverridesJson", JSON.stringify(p.overrides && typeof p.overrides === "object" ? p.overrides : {}));
    }
    if (p.dismissedIds !== undefined) {
      sentApi.setPref("frontierDismissedSeedIdsJson", JSON.stringify(Array.isArray(p.dismissedIds) ? p.dismissedIds : []));
    }
  }

  function stripLeadingSourceEmoji(raw) {
    return String(raw || "")
      .replace(/^(?:📖\s*Open in Reader:\s*|★\s*Selected:\s*|📂\s*|📄\s*|📎\s*)/i, "")
      .trim();
  }

  function formatScholarlyItemDisplayParts(item) {
    const it = item && typeof item === "object" ? item : {};
    const isLocal = Boolean(it.isLocalFile || it.sourceType === "local");
    const rawTitle =
      stripLeadingSourceEmoji(it.title || it.displayTitle || it.label || (isLocal ? "Local File" : "Untitled")) ||
      "Untitled";
    const rawCk = String(it.citekey || "").trim().replace(/^@+/, "");
    const firstCreator = it.creators ? String(it.creators).split(",")[0].trim() : "";
    let authorYear = String(it.authorYear || "").trim();
    if (!authorYear && (firstCreator || it.year)) {
      authorYear = [firstCreator, it.year ? ("(" + it.year + ")") : ""].filter(Boolean).join(" ");
    }
    if (!authorYear && it.displayTitle && String(it.displayTitle).includes(" — ")) {
      const segs = stripLeadingSourceEmoji(it.displayTitle).split(/\s+—\s+/).filter(Boolean);
      for (let i = 0; i < segs.length; i++) {
        if (segs[i] !== rawTitle && /\(\d{4}[a-z]?\)/i.test(segs[i])) {
          authorYear = segs[i];
          break;
        }
      }
    }
    const metaTokens = [];
    if (rawCk) metaTokens.push("@" + rawCk);
    if (authorYear) metaTokens.push(authorYear);
    if (!metaTokens.length && it.doi) metaTokens.push("DOI: " + String(it.doi).trim());
    if (isLocal && it.localPath) metaTokens.push(String(it.localPath).trim());
    if (!metaTokens.length) {
      metaTokens.push(
        isLocal
          ? "Local .pdf / .md file"
          : ((it.libraryName || "My Library") + (it.sourceType === "note" ? " · Zotero Note" : ""))
      );
    }
    const shortReadout =
      authorYear && rawTitle && !rawTitle.startsWith(authorYear)
        ? (authorYear + " — " + rawTitle)
        : rawTitle;
    return {
      isLocal,
      cleanTitle: rawTitle,
      citekeyLabel: rawCk ? ("@" + rawCk) : "",
      authorYear,
      metaLine: metaTokens.join(" · "),
      shortReadout,
    };
  }

  function renderSentinelSourcePickerTrigger(doc, cfg) {
    const c = cfg && typeof cfg === "object" ? cfg : {};
    const hasSel = Boolean(c.hasSelection);
    const isLocal = Boolean(hasSel && c.isLocal);
    const toneCls = !hasSel ? "" : (isLocal ? " is-local-folder-dest" : " is-zotero-dest-blue");
    const btn = el(
      doc,
      "button",
      "zls-frontier-paper-picker" + (hasSel ? " has-paper" : "") + toneCls
    );
    btn.setAttribute("type", "button");
    btn.disabled = Boolean(c.disabled);
    if (c.title) btn.setAttribute("title", c.title);

    const icoWrap = el(doc, "span", "zls-frontier-paper-ico" + toneCls);
    const iconKind = isLocal ? "folder" : (c.isGroup ? "users" : "file");
    icoWrap.appendChild(createZlsDestSvgIcon(doc, iconKind, 13));
    btn.appendChild(icoWrap);

    btn.appendChild(
      el(doc, "span", "zls-frontier-paper-txt", String(c.displayText || c.placeholder || "Browse Zotero Source…"))
    );
    btn.appendChild(
      el(doc, "span", "zls-frontier-paper-browse-pill" + toneCls, String(c.pillText || "3-Mode Browser ▾"))
    );
    if (typeof c.onOpen === "function") {
      btn.addEventListener("click", () => c.onOpen());
    }
    return btn;
  }

  function collectUnifiedSubtreeColIds(nodes, targetColId) {
    const out = new Set([Number(targetColId)]);
    const gather = (list) => {
      for (let i = 0; i < list.length; i++) {
        const n = list[i];
        if (n.collectionId != null) out.add(Number(n.collectionId));
        if (n.children && n.children.length) gather(n.children);
      }
    };
    const findAndGather = (list) => {
      for (let i = 0; i < list.length; i++) {
        const n = list[i];
        if (Number(n.collectionId) === Number(targetColId)) {
          if (n.children && n.children.length) gather(n.children);
          return true;
        }
        if (n.children && n.children.length && findAndGather(n.children)) return true;
      }
      return false;
    };
    findAndGather(nodes || []);
    return out;
  }

  function renderZlsFolderColorSwatchCluster(doc, cfg) {
    const c = cfg && typeof cfg === "object" ? cfg : {};
    const activeAccent = c.activeAccent || resolveLocalFolderAccentSpec(c.sentApi);
    const wrap = el(doc, "div", "zls-folder-swatch-group" + (c.extraClass ? (" " + c.extraClass) : ""));
    if (c.showLabel !== false) {
      wrap.appendChild(el(doc, "span", "zls-folder-swatch-kicker", "Folder Color:"));
    }
    const swatchStrip = el(doc, "div", "zls-folder-swatch-strip");
    swatchStrip.setAttribute("role", "radiogroup");
    swatchStrip.setAttribute("aria-label", "Local disk folder accent color");
    for (let si = 0; si < LOCAL_FOLDER_ACCENT_SWATCHES.length; si++) {
      const sw = LOCAL_FOLDER_ACCENT_SWATCHES[si];
      const isSwActive = activeAccent.id === sw.id;
      const dotBtn = el(
        doc,
        "button",
        "zls-folder-swatch-dot is-swatch-" + sw.id + (isSwActive ? " is-active" : "")
      );
      dotBtn.setAttribute("type", "button");
      dotBtn.setAttribute("role", "radio");
      dotBtn.setAttribute("aria-checked", isSwActive ? "true" : "false");
      dotBtn.setAttribute("data-folder-swatch", sw.id);
      dotBtn.setAttribute("title", "Local folder accent color: " + sw.label);
      dotBtn.setAttribute("aria-label", "Local folder accent color: " + sw.label);
      dotBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        state.localFolderDestAccentColor = sw.id;
        if (c.sentApi && typeof c.sentApi.setPref === "function") {
          c.sentApi.setPref("localFolderDestAccentColor", sw.id);
        }
        render();
        const liveHost = doc.getElementById("zls-root") || doc.documentElement;
        if (liveHost && c.backdrop && c.backdrop.parentNode !== liveHost) {
          liveHost.appendChild(c.backdrop);
        }
        if (typeof c.onRepaint === "function") c.onRepaint();
      });
      swatchStrip.appendChild(dotBtn);
    }
    wrap.appendChild(swatchStrip);
    return wrap;
  }

  function renderZlsScholarlySourceRow(doc, host, item, rowOpts) {
    const ro = rowOpts && typeof rowOpts === "object" ? rowOpts : {};
    const parts = formatScholarlyItemDisplayParts(item);
    const toneCls = parts.isLocal ? " is-local-folder-dest" : " is-zotero-dest-blue";
    const row = el(
      doc,
      "button",
      "zls-dest-item-row zls-paper-picker-row is-two-line-row" +
        toneCls +
        (ro.isSelected ? " is-active-row" : "") +
        (ro.kbFocus ? " is-kb-focus" : "") +
        (item && item.isGroup ? " is-group-row" : "")
    );
    row.setAttribute("type", "button");

    const icoSpan = el(doc, "span", "zls-dest-row-ico" + toneCls);
    icoSpan.appendChild(createZlsDestSvgIcon(doc, parts.isLocal ? "folder" : "file", 13));
    row.appendChild(icoSpan);

    if (item && item.isGroup && item.libraryName) {
      const sBadge = el(doc, "span", "zls-dest-row-lib is-group");
      sBadge.appendChild(createZlsDestSvgIcon(doc, "users", 11));
      sBadge.appendChild(el(doc, "span", "", item.libraryName));
      row.appendChild(sBadge);
    }

    const mainCol = el(doc, "span", "zls-dest-row-main");
    mainCol.appendChild(el(doc, "span", "zls-dest-row-title", parts.cleanTitle));
    mainCol.appendChild(el(doc, "span", "zls-dest-row-meta", parts.metaLine));
    row.appendChild(mainCol);

    const stamps = el(doc, "span", "zls-dest-row-stamps");
    if (item && item.isOpenReader) {
      stamps.appendChild(el(doc, "span", "zls-dest-stamp is-active-scope", "READER"));
    }
    if (parts.isLocal) {
      stamps.appendChild(el(doc, "span", "zls-dest-stamp is-local-folder-dest", "LOCAL FILE"));
    } else if (item && (item.hasPdf || item.sourceType === "pdf")) {
      stamps.appendChild(el(doc, "span", "zls-dest-stamp is-zotero-dest-blue", "PDF"));
    }
    if (item && (item.hasNote || item.sourceType === "note")) {
      stamps.appendChild(el(doc, "span", "zls-dest-stamp is-shared", "NOTE"));
    }
    if (ro.isSelected) {
      stamps.appendChild(el(doc, "span", "zls-dest-stamp is-selected", "✓ CURRENT"));
    }
    row.appendChild(stamps);

    if (typeof ro.onPick === "function") {
      row.addEventListener("click", () => ro.onPick(item));
    }
    host.appendChild(row);
    return row;
  }

  function renderUnifiedScholarlyListPane(doc, host, cfg) {
    const c = cfg && typeof cfg === "object" ? cfg : {};
    const modalState = c.modalState;
    const items = Array.isArray(c.items) ? c.items : [];
    host.textContent = "";

    const sInp = el(doc, "input", "zls-input zls-paper-picker-search");
    sInp.setAttribute("type", "text");
    sInp.setAttribute(
      "placeholder",
      c.placeholder || "Filter Zotero works by title, @citekey, author, year, or DOI…"
    );
    sInp.value = modalState.query || "";

    if (c.useTreeToolbar) {
      const toolbar = el(doc, "div", "zls-dest-tree-toolbar");
      toolbar.appendChild(sInp);
      if (typeof c.appendToolbarControls === "function") {
        c.appendToolbarControls(toolbar);
      }
      host.appendChild(toolbar);
    } else {
      host.appendChild(sInp);
    }

    const scroll = el(doc, "div", "zls-dest-scroll zls-paper-picker-list");
    host.appendChild(scroll);

    let visibleSlice = [];
    const drawRows = () => {
      scroll.textContent = "";
      const q = String(modalState.query || "").trim().toLowerCase();
      const matches = q
        ? items.filter((p) => {
            const hay = (
              (p.displayTitle || "") + " " +
              (p.title || "") + " " +
              (p.creators || "") + " " +
              (p.authorYear || "") + " " +
              (p.year || "") + " " +
              (p.citekey || "") + " " +
              (p.doi || "") + " " +
              (p.libraryName || "") + " " +
              (p.localPath || "")
            ).toLowerCase();
            return hay.includes(q);
          })
        : items;

      if (!matches.length) {
        visibleSlice = [];
        scroll.appendChild(
          el(doc, "div", "zls-sub zls-dest-empty", c.emptyLabel || "No Zotero items match your filter.")
        );
        return;
      }
      visibleSlice = matches.slice(0, 250);
      if (modalState.focusedIdx >= visibleSlice.length) {
        modalState.focusedIdx = Math.max(0, visibleSlice.length - 1);
      }
      if (modalState.focusedIdx < 0) modalState.focusedIdx = 0;

      for (let i = 0; i < visibleSlice.length; i++) {
        const p = visibleSlice[i];
        const isSel = typeof c.isItemSelected === "function" ? Boolean(c.isItemSelected(p)) : false;
        const rowEl = renderZlsScholarlySourceRow(doc, scroll, p, {
          isSelected: isSel,
          kbFocus: i === modalState.focusedIdx,
          onPick: c.onCommitItem,
        });
        if (i === modalState.focusedIdx && rowEl && typeof rowEl.scrollIntoView === "function") {
          try { rowEl.scrollIntoView({ block: "nearest" }); } catch (_) {}
        }
      }
    };

    sInp.addEventListener("input", () => {
      modalState.query = sInp.value;
      modalState.focusedIdx = 0;
      drawRows();
    });
    sInp.addEventListener("keydown", (ev) => {
      if (!visibleSlice.length) return;
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        modalState.focusedIdx = Math.min(visibleSlice.length - 1, modalState.focusedIdx + 1);
        drawRows();
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        modalState.focusedIdx = Math.max(0, modalState.focusedIdx - 1);
        drawRows();
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        if (visibleSlice[modalState.focusedIdx] && typeof c.onCommitItem === "function") {
          c.onCommitItem(visibleSlice[modalState.focusedIdx]);
        }
      }
    });

    drawRows();
    if (c.focusInput) {
      setTimeout(() => {
        try { sInp.focus(); } catch (_) {}
      }, 15);
    }
  }

  function renderUnifiedScholarlyTreeSplitPane(doc, host, cfg) {
    const c = cfg && typeof cfg === "object" ? cfg : {};
    const modalState = c.modalState;
    const allItems = Array.isArray(c.allItems) ? c.allItems : [];
    const catalog = c.catalog;
    const libs = (catalog && Array.isArray(catalog.libraries)) ? catalog.libraries : [];
    const personalLibs = libs.filter((l) => !l.isGroup);
    const groupLibs = libs.filter((l) => l.isGroup);

    const split = el(doc, "div", "zls-dest-tree-split");
    const leftTree = el(doc, "div", "zls-dest-lib-rail zls-dest-scroll");
    const rightList = el(doc, "div", "zls-dest-col-pane");
    split.appendChild(leftTree);
    split.appendChild(rightList);
    host.appendChild(split);

    const nestedBranchKeys = [];
    const collectLibBranches = (nodes, libID) => {
      for (let i = 0; i < (nodes || []).length; i++) {
        const n = nodes[i];
        if (Array.isArray(n.children) && n.children.length > 0) {
          nestedBranchKeys.push(String(libID) + ":" + String(n.collectionId || n.token));
          collectLibBranches(n.children, libID);
        }
      }
    };
    for (let li = 0; li < libs.length; li++) {
      collectLibBranches(libs[li].treeNodes || [], libs[li].libraryID);
    }

    const resolveActiveScopeName = () => {
      if (modalState.scopeLibID === "all") return "All Zotero Libraries";
      const libObj = libs.find((l) => Number(l.libraryID) === Number(modalState.scopeLibID));
      if (!libObj) return "Library";
      if (!modalState.scopeColID) return libObj.name;
      let colName = "";
      const walk = (nodes) => {
        for (let i = 0; i < (nodes || []).length; i++) {
          const n = nodes[i];
          if (Number(n.collectionId) === Number(modalState.scopeColID)) {
            colName = n.name || n.targetLabel || "Collection";
            return true;
          }
          if (n.children && n.children.length && walk(n.children)) return true;
        }
        return false;
      };
      walk(libObj.treeNodes || []);
      return colName ? (libObj.name + " ▸ " + colName) : libObj.name;
    };

    const filteredTreeItems = () => {
      if (modalState.scopeLibID === "all") return allItems;
      const libItems = allItems.filter((p) => Number(p.libraryID || 1) === Number(modalState.scopeLibID));
      if (!modalState.scopeColID) return libItems;
      const libObj = libs.find((l) => Number(l.libraryID) === Number(modalState.scopeLibID));
      const colSet = collectUnifiedSubtreeColIds(libObj ? libObj.treeNodes : [], modalState.scopeColID);
      return libItems.filter(
        (p) => Array.isArray(p.collectionIDs) && p.collectionIDs.some((cid) => colSet.has(Number(cid)))
      );
    };

    const countSubtreeMatches = (nodes, libItems, colId) => {
      const colSet = collectUnifiedSubtreeColIds(nodes, colId);
      let cnt = 0;
      for (let i = 0; i < libItems.length; i++) {
        const cids = libItems[i].collectionIDs;
        if (Array.isArray(cids) && cids.some((cid) => colSet.has(Number(cid)))) cnt++;
      }
      return cnt;
    };

    const paintRightList = (focusInp) => {
      renderUnifiedScholarlyListPane(doc, rightList, {
        modalState,
        items: filteredTreeItems(),
        useTreeToolbar: true,
        focusInput: focusInp,
        placeholder: "Filter in " + resolveActiveScopeName() + " (title, @citekey, author, year, DOI)…",
        emptyLabel: c.emptyLabel || ("No items in " + resolveActiveScopeName() + " match your filter."),
        isItemSelected: c.isItemSelected,
        onCommitItem: c.onCommitItem,
        appendToolbarControls: (toolbar) => {
          if (nestedBranchKeys.length > 0) {
            const expBtn = el(doc, "button", "zls-btn", modalState.allExpanded ? "▾ Collapse" : "▸ Expand");
            expBtn.setAttribute("type", "button");
            expBtn.setAttribute("title", "Expand or collapse all nested Zotero subcollections");
            expBtn.addEventListener("click", () => {
              modalState.allExpanded = !modalState.allExpanded;
              if (modalState.allExpanded) nestedBranchKeys.forEach((k) => modalState.expandedCols.add(k));
              else nestedBranchKeys.forEach((k) => modalState.expandedCols.delete(k));
              paintTree();
              paintRightList(false);
            });
            toolbar.appendChild(expBtn);
          }
        },
      });
    };

    const paintTree = () => {
      leftTree.textContent = "";
      const allBtn = el(
        doc,
        "button",
        "zls-dest-rail-row" + (modalState.scopeLibID === "all" && !modalState.scopeColID ? " is-active" : "")
      );
      allBtn.setAttribute("type", "button");
      const allIco = el(doc, "span", "zls-dest-row-ico is-zotero-dest-blue");
      allIco.appendChild(createZlsDestSvgIcon(doc, "library", 12));
      allBtn.appendChild(allIco);
      allBtn.appendChild(el(doc, "span", "zls-dest-rail-lbl", "All Zotero Libraries"));
      allBtn.appendChild(el(doc, "span", "zls-dest-row-count", String(allItems.length)));
      allBtn.addEventListener("click", () => {
        modalState.scopeLibID = "all";
        modalState.scopeColID = null;
        modalState.focusedIdx = 0;
        paintTree();
        paintRightList(false);
      });
      leftTree.appendChild(allBtn);

      const renderColTree = (nodes, rootNodes, libID, libItems, depth) => {
        for (let ni = 0; ni < nodes.length; ni++) {
          const n = nodes[ni];
          const nk = String(libID) + ":" + String(n.collectionId || n.token);
          const hasKids = Array.isArray(n.children) && n.children.length > 0;
          const isExp = modalState.expandedCols.has(nk);
          const isAct =
            Number(modalState.scopeLibID) === Number(libID) &&
            Number(modalState.scopeColID) === Number(n.collectionId);
          const cNode = el(doc, "div", "zls-dest-tree-node" + (isAct ? " is-active" : ""));
          cNode.style.paddingLeft = (10 + depth * 12) + "px";
          if (hasKids) {
            const tw = el(doc, "button", "zls-dest-tree-twirl", isExp ? "▾" : "▸");
            tw.setAttribute("type", "button");
            tw.addEventListener("click", (ev) => {
              ev.stopPropagation();
              if (isExp) modalState.expandedCols.delete(nk);
              else modalState.expandedCols.add(nk);
              paintTree();
            });
            cNode.appendChild(tw);
          } else {
            cNode.appendChild(el(doc, "span", "zls-dest-tree-spacer", "·"));
          }
          const colIco = el(doc, "span", "zls-dest-row-ico is-folder is-zotero-dest-blue");
          colIco.appendChild(createZlsDestSvgIcon(doc, "folder", 12));
          cNode.appendChild(colIco);
          cNode.appendChild(el(doc, "span", "zls-dest-rail-lbl", n.name || n.targetLabel || "Collection"));
          const subCnt = countSubtreeMatches(rootNodes, libItems, n.collectionId);
          cNode.appendChild(el(doc, "span", "zls-dest-row-count", String(subCnt)));
          cNode.addEventListener("click", () => {
            modalState.scopeLibID = Number(libID);
            modalState.scopeColID = Number(n.collectionId);
            modalState.focusedIdx = 0;
            paintTree();
            paintRightList(false);
          });
          leftTree.appendChild(cNode);
          if (hasKids && isExp) renderColTree(n.children, rootNodes, libID, libItems, depth + 1);
        }
      };

      const renderLibSection = (secLibs, kickerText) => {
        if (!secLibs.length) return;
        leftTree.appendChild(el(doc, "div", "zls-dest-sec-kicker is-mt", kickerText));
        for (let li = 0; li < secLibs.length; li++) {
          const l = secLibs[li];
          const libItems = allItems.filter((p) => Number(p.libraryID || 1) === Number(l.libraryID));
          const isLibAct = Number(modalState.scopeLibID) === Number(l.libraryID) && !modalState.scopeColID;
          const lBtn = el(
            doc,
            "button",
            "zls-dest-rail-row" + (isLibAct ? " is-active" : "") + (l.isGroup ? " is-group" : "")
          );
          lBtn.setAttribute("type", "button");
          const lIco = el(doc, "span", "zls-dest-row-ico is-zotero-dest-blue");
          lIco.appendChild(createZlsDestSvgIcon(doc, l.isGroup ? "users" : "landmark", 12));
          lBtn.appendChild(lIco);
          lBtn.appendChild(el(doc, "span", "zls-dest-rail-lbl", l.name));
          lBtn.appendChild(el(doc, "span", "zls-dest-row-count", String(libItems.length)));
          lBtn.addEventListener("click", () => {
            modalState.scopeLibID = Number(l.libraryID);
            modalState.scopeColID = null;
            modalState.focusedIdx = 0;
            paintTree();
            paintRightList(false);
          });
          leftTree.appendChild(lBtn);
          if (Array.isArray(l.treeNodes) && l.treeNodes.length) {
            renderColTree(l.treeNodes, l.treeNodes, l.libraryID, libItems, 0);
          }
        }
      };

      renderLibSection(personalLibs, "PERSONAL LIBRARY");
      renderLibSection(groupLibs, "SHARED / GROUP LIBRARIES (" + groupLibs.length + ")");
    };

    paintTree();
    paintRightList(c.focusInput);
  }

  function renderUnifiedLocalHeroBar(doc, cfg) {
    const c = cfg && typeof cfg === "object" ? cfg : {};
    const bar = el(doc, "div", "zls-local-file-hero-bar is-local-folder-dest");

    const heroBtn = el(doc, "button", "zls-local-file-hero-btn is-local-folder-dest");
    heroBtn.setAttribute("type", "button");
    if (c.buttonTip) heroBtn.setAttribute("title", c.buttonTip);

    const leftWrap = el(doc, "span", "zls-local-file-hero-main");
    const icoWrap = el(doc, "span", "zls-dest-row-ico is-local-folder-dest");
    icoWrap.appendChild(createZlsDestSvgIcon(doc, "folder", 14));
    leftWrap.appendChild(icoWrap);
    leftWrap.appendChild(el(doc, "span", "zls-local-file-hero-lbl", c.buttonLabel || "Choose Local Disk Folder…"));
    heroBtn.appendChild(leftWrap);

    if (c.stampLabel) {
      heroBtn.appendChild(el(doc, "span", "zls-dest-stamp is-local-folder-dest", c.stampLabel));
    }
    if (typeof c.onAction === "function") {
      heroBtn.addEventListener("click", () => c.onAction());
    }
    bar.appendChild(heroBtn);

    bar.appendChild(
      renderZlsFolderColorSwatchCluster(doc, {
        activeAccent: c.activeAccent,
        sentApi: c.sentApi,
        backdrop: c.backdrop,
        onRepaint: c.onRepaint,
        extraClass: "is-in-hero-bar",
      })
    );
    return bar;
  }

  function renderUnifiedDestRow(doc, host, dest, cfg) {
    const ro = cfg && typeof cfg === "object" ? cfg : {};
    const isSel = dest.destId === ro.selectedDestId;
    const isLocalRow = dest.kind === "local-folder";
    const rowToneCls = isLocalRow ? " is-local-folder-dest" : " is-zotero-dest-blue";
    const row = el(
      doc,
      "button",
      "zls-dest-item-row" +
        rowToneCls +
        (isSel ? " is-active-row" : "") +
        (ro.kbFocus ? " is-kb-focus" : "") +
        (dest.isGroup ? " is-group-row" : "")
    );
    row.setAttribute("type", "button");

    if (!ro.hideScopeBadge) {
      const sBadge = el(
        doc,
        "span",
        "zls-dest-row-lib" + (dest.isGroup ? " is-group" : "") + (isLocalRow ? " is-local-folder-dest" : "")
      );
      sBadge.appendChild(createZlsDestSvgIcon(doc, isLocalRow ? "folder" : (dest.isGroup ? "users" : "landmark"), 11));
      sBadge.appendChild(el(doc, "span", "", dest.libraryName));
      row.appendChild(sBadge);
    }

    const icoSpan = el(
      doc,
      "span",
      "zls-dest-row-ico " +
        (isLocalRow
          ? "is-local-folder-dest"
          : ("is-zotero-dest-blue " + (dest.kind === "inbox" ? "is-inbox" : dest.kind === "root" ? "is-root" : "is-folder")))
    );
    icoSpan.appendChild(
      createZlsDestSvgIcon(doc, dest.kind === "inbox" ? "inbox" : dest.kind === "root" ? "library" : "folder", 12)
    );
    row.appendChild(icoSpan);

    const titleTxt =
      dest.kind === "inbox"
        ? dest.inboxName
        : dest.kind === "root"
        ? (ro.allowReadOnly ? (dest.libraryName + " — Entire Library") : (dest.libraryName + " — Library Root (Unfiled)"))
        : (dest.pathLabel || dest.targetLabel);
    row.appendChild(el(doc, "span", "zls-dest-row-title", titleTxt));

    const stamps = el(doc, "span", "zls-dest-row-stamps");
    if (dest.isGroup && !ro.hideSharedStamp) {
      stamps.appendChild(el(doc, "span", "zls-dest-stamp is-shared", "SHARED"));
    }
    if (dest.kind === "inbox") {
      stamps.appendChild(
        el(
          doc,
          "span",
          "zls-dest-stamp " + (dest.autoCreate ? "is-inbox-auto" : "is-inbox"),
          dest.autoCreate ? "AUTO-CREATE" : "STAGING INBOX"
        )
      );
    }
    if (dest.isActiveScope) {
      stamps.appendChild(el(doc, "span", "zls-dest-stamp is-active-scope", "ACTIVE"));
    } else if (dest.isRecent && !ro.hideRecentStamp) {
      stamps.appendChild(el(doc, "span", "zls-dest-stamp is-recent", "RECENT"));
    }
    if (isSel) {
      stamps.appendChild(el(doc, "span", "zls-dest-stamp is-selected", "✓ CURRENT"));
    }
    if (isLocalRow) {
      stamps.appendChild(el(doc, "span", "zls-dest-stamp is-local-folder-dest", "LOCAL FOLDER"));
    } else if (dest.kind !== "inbox" || dest.inboxExists) {
      stamps.appendChild(el(doc, "span", "zls-dest-row-count", String(dest.itemCount || 0)));
    }
    row.appendChild(stamps);
    if (typeof ro.onCommitDest === "function") {
      row.addEventListener("click", () => ro.onCommitDest(dest));
    }
    host.appendChild(row);
    return row;
  }

  function renderUnifiedDestinationBodyPane(doc, host, ctx) {
    const { core, sentApi, backdrop, modalState, allowReadOnly, allowLocalFolder, includeInbox, focusInput, getCatalog, setCatalog, commitDest, pickLocalFolderAndCommit, paintModal } = ctx;
    const catalog = getCatalog();
    const rowBaseCfg = { selectedDestId: modalState.selectedDestId, allowReadOnly, onCommitDest: commitDest };

    if (modalState.mode === "search") {
      const pane = el(doc, "div", "zls-dest-single-pane");
      const sInp = el(doc, "input", "zls-input");
      sInp.setAttribute("placeholder", "Search collections or Shared Libraries (e.g. Lab Group, Seminar Archive, _Frontier_Inbox)…");
      sInp.value = modalState.query;
      pane.appendChild(sInp);

      const listBox = el(doc, "div", "zls-dest-scroll");
      let visItems = [];
      const drawSearchRows = () => {
        listBox.textContent = "";
        const fRes = core.filterImportDestinations(getCatalog(), { mode: "search", query: modalState.query });
        visItems = fRes.items || [];
        if (modalState.focusedIdx >= visItems.length) modalState.focusedIdx = Math.max(0, visItems.length - 1);
        if (!visItems.length) {
          listBox.appendChild(el(doc, "div", "zls-sub zls-dest-empty", "No collections or Shared Libraries match \"" + modalState.query + "\"."));
          return;
        }
        const cap = Math.min(160, visItems.length);
        for (let i = 0; i < cap; i++) {
          renderUnifiedDestRow(doc, listBox, visItems[i], Object.assign({}, rowBaseCfg, { kbFocus: i === modalState.focusedIdx }));
        }
      };
      sInp.addEventListener("input", () => {
        modalState.query = sInp.value;
        modalState.focusedIdx = 0;
        drawSearchRows();
      });
      sInp.addEventListener("keydown", (ev) => {
        if (!visItems.length) return;
        if (ev.key === "ArrowDown") {
          ev.preventDefault();
          modalState.focusedIdx = Math.min(visItems.length - 1, modalState.focusedIdx + 1);
          drawSearchRows();
        } else if (ev.key === "ArrowUp") {
          ev.preventDefault();
          modalState.focusedIdx = Math.max(0, modalState.focusedIdx - 1);
          drawSearchRows();
        } else if (ev.key === "Enter") {
          ev.preventDefault();
          if (visItems[modalState.focusedIdx]) commitDest(visItems[modalState.focusedIdx]);
        }
      });
      drawSearchRows();
      pane.appendChild(listBox);
      host.appendChild(pane);
      if (focusInput) setTimeout(() => { try { sInp.focus(); } catch (_) {} }, 15);
      return;
    }

    if (modalState.mode === "tree") {
      const split = el(doc, "div", "zls-dest-tree-split");
      const leftRail = el(doc, "div", "zls-dest-lib-rail zls-dest-scroll");
      const rightCol = el(doc, "div", "zls-dest-col-pane");

      const drawLeftRail = () => {
        const curCat = getCatalog();
        leftRail.textContent = "";
        if (curCat.personalLibraries.length > 0) {
          leftRail.appendChild(el(doc, "div", "zls-dest-sec-kicker", "PERSONAL LIBRARY"));
          for (let i = 0; i < curCat.personalLibraries.length; i++) {
            const lib = curCat.personalLibraries[i];
            const lBtn = el(doc, "button", "zls-dest-rail-row" + (modalState.selectedScopeId === lib.scopeId ? " is-active" : ""));
            lBtn.setAttribute("type", "button");
            const lIco = el(doc, "span", "zls-dest-row-ico is-zotero-dest-blue");
            lIco.appendChild(createZlsDestSvgIcon(doc, "landmark", 12));
            lBtn.appendChild(lIco);
            lBtn.appendChild(el(doc, "span", "zls-dest-rail-lbl", lib.name));
            lBtn.appendChild(el(doc, "span", "zls-dest-row-count", String(lib.collectionCount || 0)));
            lBtn.addEventListener("click", () => {
              modalState.selectedScopeId = lib.scopeId;
              modalState.creatingNewCol = false;
              modalState.focusedIdx = 0;
              drawLeftRail();
              drawRightCol(false);
            });
            leftRail.appendChild(lBtn);
          }
        }

        leftRail.appendChild(el(doc, "div", "zls-dest-sec-kicker is-mt", "SHARED / GROUP LIBRARIES (" + curCat.groupLibraries.length + ")"));
        if (!curCat.groupLibraries.length) {
          leftRail.appendChild(el(doc, "div", "zls-sub zls-dest-empty", "No Shared Zotero Group Libraries found in this Zotero profile."));
        } else {
          for (let i = 0; i < curCat.groupLibraries.length; i++) {
            const glib = curCat.groupLibraries[i];
            const gBtn = el(
              doc,
              "button",
              "zls-dest-rail-row is-group" +
                (modalState.selectedScopeId === glib.scopeId ? " is-active" : "") +
                (!glib.editable && !allowReadOnly ? " is-readonly" : "")
            );
            gBtn.setAttribute("type", "button");
            const gIco = el(doc, "span", "zls-dest-row-ico is-zotero-dest-blue");
            gIco.appendChild(createZlsDestSvgIcon(doc, (glib.editable || allowReadOnly) ? "users" : "lock", 12));
            gBtn.appendChild(gIco);
            gBtn.appendChild(el(doc, "span", "zls-dest-rail-lbl", glib.name));
            gBtn.appendChild(el(doc, "span", "zls-dest-row-count", (glib.editable || allowReadOnly) ? String(glib.collectionCount || 0) : "RO"));
            gBtn.addEventListener("click", () => {
              modalState.selectedScopeId = glib.scopeId;
              modalState.creatingNewCol = false;
              modalState.focusedIdx = 0;
              drawLeftRail();
              drawRightCol(false);
            });
            leftRail.appendChild(gBtn);
          }
        }
      };

      const drawRightCol = (focusFilter) => {
        const curCat = getCatalog();
        rightCol.textContent = "";
        const treeRes = core.filterImportDestinations(curCat, {
          mode: "tree",
          selectedScopeId: modalState.selectedScopeId,
          query: modalState.query,
        });
        const selLib = treeRes.selectedLibrary;
        if (!selLib) return;

        const toolbar = el(doc, "div", "zls-dest-tree-toolbar");
        const fInp = el(doc, "input", "zls-input");
        fInp.setAttribute("placeholder", "Filter collections in " + selLib.name + "…");
        fInp.value = modalState.query;
        toolbar.appendChild(fInp);

        const branchTokens = [];
        const collectBranches = (nodes) => {
          for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            if (n.children && n.children.length > 0) {
              branchTokens.push(selLib.scopeId + ":" + n.token);
              collectBranches(n.children);
            }
          }
        };
        collectBranches(selLib.treeNodes || []);

        if (branchTokens.length > 0) {
          const expBtn = el(doc, "button", "zls-btn", modalState.allExpanded ? "▾ Collapse" : "▸ Expand");
          expBtn.setAttribute("type", "button");
          expBtn.addEventListener("click", () => {
            modalState.allExpanded = !modalState.allExpanded;
            if (modalState.allExpanded) branchTokens.forEach((k) => modalState.expandedCols.add(k));
            else branchTokens.forEach((k) => modalState.expandedCols.delete(k));
            drawRightCol(false);
          });
          toolbar.appendChild(expBtn);
        }

        if (!allowReadOnly && selLib.editable && sentApi && typeof sentApi.createCollectionInLibrary === "function") {
          const newBtn = el(doc, "button", "zls-btn" + (modalState.creatingNewCol ? " is-active" : ""), "+ New Collection");
          newBtn.setAttribute("type", "button");
          newBtn.addEventListener("click", () => {
            modalState.creatingNewCol = !modalState.creatingNewCol;
            drawRightCol(false);
          });
          toolbar.appendChild(newBtn);
        }
        rightCol.appendChild(toolbar);

        if (modalState.creatingNewCol && selLib.editable && sentApi && typeof sentApi.createCollectionInLibrary === "function") {
          const newBar = el(doc, "div", "zls-dest-tree-toolbar");
          const newInp = el(doc, "input", "zls-input");
          newInp.setAttribute("placeholder", "New collection name in " + selLib.name + "…");
          newInp.value = modalState.newColName;
          newInp.addEventListener("input", () => { modalState.newColName = newInp.value; });
          const createBtn = el(doc, "button", "zls-btn is-primary", "Create & Select");
          createBtn.setAttribute("type", "button");
          const doCreate = async () => {
            const clean = String(newInp.value || "").trim();
            if (!clean) return;
            createBtn.disabled = true;
            createBtn.textContent = "Creating…";
            const res = await sentApi.createCollectionInLibrary(selLib.libraryID, clean, "");
            if (res && res.ok) {
              const nextCat = buildSentinelDestinationCatalog(includeInbox, allowReadOnly);
              setCatalog(nextCat);
              const freshLib = nextCat.libraries.find((l) => l.scopeId === selLib.scopeId);
              const createdDest = freshLib
                ? (freshLib.collectionDests || []).find((d) => Number(d.collectionId) === Number(res.id) || String(d.name || "").toLowerCase() === clean.toLowerCase())
                : null;
              modalState.creatingNewCol = false;
              modalState.newColName = "";
              if (createdDest) {
                commitDest(createdDest);
                return;
              }
            }
            createBtn.disabled = false;
            createBtn.textContent = "Create & Select";
            drawRightCol(false);
          };
          createBtn.addEventListener("click", doCreate);
          newInp.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter") { ev.preventDefault(); doCreate(); }
          });
          newBar.appendChild(newInp);
          newBar.appendChild(createBtn);
          rightCol.appendChild(newBar);
          setTimeout(() => { try { newInp.focus(); } catch (_) {} }, 15);
        }

        const treeScroll = el(doc, "div", "zls-dest-scroll");
        if (!selLib.editable && !allowReadOnly) {
          treeScroll.appendChild(el(doc, "div", "zls-sub zls-dest-empty", "\"" + selLib.name + "\" is a read-only Zotero Group Library."));
          rightCol.appendChild(treeScroll);
          return;
        }

        let flatDests = [];
        const drawTreeRows = () => {
          treeScroll.textContent = "";
          flatDests = [];
          const liveCat = getCatalog();
          const curRes = core.filterImportDestinations(liveCat, {
            mode: "tree",
            selectedScopeId: modalState.selectedScopeId,
            query: modalState.query,
          });
          const qTrim = modalState.query.trim().toLowerCase();
          if (selLib.inboxDest && (!qTrim || selLib.inboxDest._searchHay.indexOf(qTrim) !== -1)) {
            const idx = flatDests.length;
            flatDests.push(selLib.inboxDest);
            renderUnifiedDestRow(doc, treeScroll, selLib.inboxDest, Object.assign({}, rowBaseCfg, { hideScopeBadge: true, hideSharedStamp: true, hideRecentStamp: true, kbFocus: idx === modalState.focusedIdx }));
          }
          if (selLib.rootDest && (!qTrim || "library root unfiled entire".indexOf(qTrim) !== -1 || selLib.name.toLowerCase().indexOf(qTrim) !== -1)) {
            const idx = flatDests.length;
            flatDests.push(selLib.rootDest);
            renderUnifiedDestRow(doc, treeScroll, selLib.rootDest, Object.assign({}, rowBaseCfg, { hideScopeBadge: true, hideSharedStamp: true, hideRecentStamp: true, kbFocus: idx === modalState.focusedIdx }));
          }

          const entries = curRes.treeEntries || [];
          if (!entries.length) {
            treeScroll.appendChild(
              el(
                doc,
                "div",
                "zls-sub zls-dest-empty",
                qTrim
                  ? ("No collections in " + selLib.name + " match \"" + modalState.query + "\".")
                  : ("No custom subcollections in " + selLib.name + " yet — choose _Frontier_Inbox, Library Root, or + New Collection.")
              )
            );
            return;
          }

          treeScroll.appendChild(el(doc, "div", "zls-dest-sec-kicker is-mt", "COLLECTIONS IN " + selLib.name.toUpperCase()));
          const renderNodes = (nodeEntries, depth) => {
            for (let i = 0; i < nodeEntries.length; i++) {
              const entry = nodeEntries[i];
              const n = entry.node || entry;
              const origKids = Array.isArray(n.children) ? n.children : [];
              const hasKids = origKids.length > 0;
              const branchKey = selLib.scopeId + ":" + n.token;
              const isExp = qTrim ? (Boolean(entry.autoExpand) || modalState.expandedCols.has(branchKey)) : modalState.expandedCols.has(branchKey);
              const destObj = liveCat.byDestId.get(n.destId);
              const isSel = Boolean(destObj && destObj.destId === modalState.selectedDestId);
              const kbIdx = flatDests.length;
              if (destObj) flatDests.push(destObj);

              const row = el(doc, "div", "zls-dest-tree-node" + (isSel ? " is-active" : "") + (kbIdx === modalState.focusedIdx ? " is-kb-focus" : ""));
              row.style.paddingLeft = (8 + depth * 15) + "px";
              if (hasKids) {
                const tog = el(doc, "button", "zls-dest-tree-twirl", isExp ? "▾" : "▸");
                tog.setAttribute("type", "button");
                tog.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  if (modalState.expandedCols.has(branchKey)) modalState.expandedCols.delete(branchKey);
                  else modalState.expandedCols.add(branchKey);
                  drawTreeRows();
                });
                row.appendChild(tog);
              } else {
                row.appendChild(el(doc, "span", "zls-dest-tree-spacer", "·"));
              }
              const fIco = el(doc, "span", "zls-dest-row-ico is-folder is-zotero-dest-blue");
              fIco.appendChild(createZlsDestSvgIcon(doc, "folder", 12));
              row.appendChild(fIco);
              row.appendChild(el(doc, "span", "zls-dest-row-title", n.name));
              const stamps = el(doc, "span", "zls-dest-row-stamps");
              if (n.isActiveScope) stamps.appendChild(el(doc, "span", "zls-dest-stamp is-active-scope", "ACTIVE"));
              if (isSel) stamps.appendChild(el(doc, "span", "zls-dest-stamp is-selected", "✓"));
              stamps.appendChild(el(doc, "span", "zls-dest-row-count", String(n.totalCount || 0)));
              row.appendChild(stamps);
              row.addEventListener("click", () => { if (destObj) commitDest(destObj); });
              treeScroll.appendChild(row);

              const kidsToDraw = Array.isArray(entry.children)
                ? entry.children
                : origKids.map((c) => ({ node: c, children: null, autoExpand: false }));
              if (hasKids && isExp && kidsToDraw.length > 0) renderNodes(kidsToDraw, depth + 1);
            }
          };
          renderNodes(entries, 0);
        };

        fInp.addEventListener("input", () => {
          modalState.query = fInp.value;
          modalState.focusedIdx = 0;
          drawTreeRows();
        });
        fInp.addEventListener("keydown", (ev) => {
          if (!flatDests.length) return;
          if (ev.key === "ArrowDown") {
            ev.preventDefault();
            modalState.focusedIdx = Math.min(flatDests.length - 1, modalState.focusedIdx + 1);
            drawTreeRows();
          } else if (ev.key === "ArrowUp") {
            ev.preventDefault();
            modalState.focusedIdx = Math.max(0, modalState.focusedIdx - 1);
            drawTreeRows();
          } else if (ev.key === "Enter") {
            ev.preventDefault();
            if (flatDests[modalState.focusedIdx]) commitDest(flatDests[modalState.focusedIdx]);
          }
        });
        drawTreeRows();
        rightCol.appendChild(treeScroll);
        if (focusFilter) setTimeout(() => { try { fInp.focus(); } catch (_) {} }, 15);
      };

      drawLeftRail();
      drawRightCol(!modalState.creatingNewCol && focusInput);
      split.appendChild(leftRail);
      split.appendChild(rightCol);
      host.appendChild(split);
      return;
    }

    // Mode 3: Local & Quick (Local Disk Folder + 5-dot Folder Color + Shared Group Libraries + Recent/Quick)
    const sharedPane = el(doc, "div", "zls-dest-single-pane zls-dest-scroll");
    if (allowLocalFolder) {
      sharedPane.appendChild(
        renderUnifiedLocalHeroBar(doc, {
          buttonLabel: "Choose Local Disk Folder…",
          buttonTip: "Save OA PDF + .md / .bib citation files directly into a folder on disk instead of importing into Zotero",
          stampLabel: "OA PDF + .MD / .BIB",
          activeAccent: resolveLocalFolderAccentSpec(sentApi),
          sentApi,
          backdrop,
          onAction: pickLocalFolderAndCommit,
          onRepaint: () => paintModal(false),
        })
      );
      if (state.localFolderDests.size > 0) {
        sharedPane.appendChild(el(doc, "div", "zls-dest-sec-kicker is-mt", "RECENT LOCAL DISK FOLDERS"));
        state.localFolderDests.forEach((fd) => {
          renderUnifiedDestRow(doc, sharedPane, fd, rowBaseCfg);
        });
      }
    }

    const sRes = core.filterImportDestinations(catalog, { mode: "shared" });
    sharedPane.appendChild(el(doc, "div", "zls-dest-sec-kicker" + (allowLocalFolder ? " is-mt" : ""), "SHARED / GROUP ZOTERO LIBRARIES (" + sRes.sharedCards.length + ")"));
    if (!sRes.sharedCards.length) {
      sharedPane.appendChild(el(doc, "div", "zls-sub zls-dest-empty", "No Shared Zotero Group Libraries detected in this Zotero profile."));
    } else {
      const grid = el(doc, "div", "zls-dest-shared-grid");
      for (let i = 0; i < sRes.sharedCards.length; i++) {
        const sc = sRes.sharedCards[i];
        const card = el(doc, "div", "zls-dest-shared-card" + (!sc.editable && !allowReadOnly ? " is-readonly" : ""));
        const top = el(doc, "div", "zls-dest-shared-top");
        const nameWrap = el(doc, "div", "zls-dest-shared-title-wrap");
        const gIco = el(doc, "span", "zls-dest-row-ico is-zotero-dest-blue");
        gIco.appendChild(createZlsDestSvgIcon(doc, (sc.editable || allowReadOnly) ? "users" : "lock", 13));
        nameWrap.appendChild(gIco);
        nameWrap.appendChild(el(doc, "span", "zls-dest-shared-name", sc.name));
        top.appendChild(nameWrap);
        top.appendChild(el(doc, "span", "zls-dest-stamp " + (sc.editable ? "is-shared" : ""), sc.editable ? "SHARED · WRITABLE" : "READ-ONLY"));
        card.appendChild(top);
        card.appendChild(
          el(doc, "div", "zls-sub", sc.collectionCount + " collection" + (sc.collectionCount === 1 ? "" : "s") + (sc.filesEditable === false ? " · Metadata only" : " · PDF storage enabled"))
        );
        if (sc.editable || allowReadOnly) {
          const acts = el(doc, "div", "zls-row");
          if (sc.inboxDest && !allowReadOnly) {
            const bInb = el(doc, "button", "zls-btn is-primary zls-dest-mode-btn" + (sc.inboxDest.destId === modalState.selectedDestId ? " is-active" : ""));
            bInb.setAttribute("type", "button");
            bInb.appendChild(createZlsDestSvgIcon(doc, "inbox", 12));
            bInb.appendChild(el(doc, "span", "", sc.inboxDest.inboxName + (sc.inboxDest.autoCreate ? " (auto)" : "")));
            bInb.addEventListener("click", () => commitDest(sc.inboxDest));
            acts.appendChild(bInb);
          }
          if (sc.rootDest) {
            const bRoot = el(doc, "button", "zls-btn zls-dest-mode-btn" + (sc.rootDest.destId === modalState.selectedDestId ? " is-active" : ""));
            bRoot.setAttribute("type", "button");
            bRoot.appendChild(createZlsDestSvgIcon(doc, "library", 12));
            bRoot.appendChild(el(doc, "span", "", allowReadOnly ? "Entire Library" : "Library Root"));
            bRoot.addEventListener("click", () => commitDest(sc.rootDest));
            acts.appendChild(bRoot);
          }
          const bCols = el(doc, "button", "zls-btn zls-dest-mode-btn");
          bCols.setAttribute("type", "button");
          bCols.appendChild(createZlsDestSvgIcon(doc, "folder", 12));
          bCols.appendChild(el(doc, "span", "", "Collections (" + sc.collectionCount + ") →"));
          bCols.addEventListener("click", () => {
            modalState.selectedScopeId = sc.scopeId;
            modalState.mode = "tree";
            paintModal(true);
          });
          acts.appendChild(bCols);
          card.appendChild(acts);
        }
        grid.appendChild(card);
      }
      sharedPane.appendChild(grid);
    }

    if (sRes.quickTargets.length > 0) {
      sharedPane.appendChild(el(doc, "div", "zls-dest-sec-kicker is-mt", "PERSONAL & ACTIVE STAGING TARGETS"));
      for (let i = 0; i < sRes.quickTargets.length; i++) {
        renderUnifiedDestRow(doc, sharedPane, sRes.quickTargets[i], rowBaseCfg);
      }
    }
    if (sRes.recentTargets.length > 0) {
      sharedPane.appendChild(el(doc, "div", "zls-dest-sec-kicker is-mt", "RECENT DESTINATIONS"));
      for (let i = 0; i < sRes.recentTargets.length; i++) {
        renderUnifiedDestRow(doc, sharedPane, sRes.recentTargets[i], rowBaseCfg);
      }
    }
    host.appendChild(sharedPane);
  }

  function normalizeUnifiedBrowserMode(raw, fallbackMode) {
    const s = String(raw || "").trim().toLowerCase();
    if (s === "search") return "search";
    if (s === "tree") return "tree";
    if (s === "shared" || s === "active" || s === "quick" || s === "local" || s === "mode3") return "mode3";
    return fallbackMode || "search";
  }

  function mountUnifiedSentinelThreeModeBrowserModal(spec) {
    const sp = spec && typeof spec === "object" ? spec : {};
    const doc = document;
    const core = window.LibrarySentinelCore;
    const z = getZotero();
    const sentApi = sp.sentApi || (z && z.LibrarySentinel ? z.LibrarySentinel : null);
    if (!doc) return;

    const backdropId = sp.backdropId || "zls-dest-modal-backdrop";
    const existing = doc.getElementById(backdropId);
    if (existing) {
      if (typeof existing.__aaClose === "function") existing.__aaClose();
      else if (existing.parentNode) existing.parentNode.removeChild(existing);
    }

    const browserKind = sp.browserKind || "destination"; // "destination" | "harvest" | "paper"
    const allowReadOnly = Boolean(sp.allowReadOnly);
    const allowLocalFolder = Boolean(browserKind === "destination" && sp.allowLocalFolder !== false && !allowReadOnly);
    const allowResetDefault = Boolean(sp.allowResetDefault);
    const globalDefaultLabel = String(sp.globalDefaultLabel || "_Frontier_Inbox").trim();
    let catalog = sp.catalog || buildSentinelDestinationCatalog(sp.includeInbox !== false, allowReadOnly || browserKind !== "destination");
    if (browserKind === "destination" && (!catalog || !core)) return;

    const allItems = Array.isArray(sp.allItems) ? sp.allItems : [];
    const currentItemID = sp.currentItemID != null && sp.currentItemID !== "" ? Number(sp.currentItemID) : null;
    const currentKey = String(sp.currentKey || "");
    const currentLocalSource = sp.currentLocalSource && typeof sp.currentLocalSource === "object" ? sp.currentLocalSource : null;
    const initialResolved = sp.initialResolved || null;

    const defaultMode = browserKind === "destination" ? "tree" : "search";
    const modalState = {
      mode: normalizeUnifiedBrowserMode(sp.initialMode, defaultMode),
      selectedDestId: initialResolved ? initialResolved.destId : "",
      selectedScopeId:
        (initialResolved && initialResolved.scopeId) ||
        (catalog && catalog.personalLibraries && catalog.personalLibraries[0] && catalog.personalLibraries[0].scopeId) ||
        "lib:1",
      query: "",
      scopeLibID: "all",
      scopeColID: null,
      quickFilter: String(sp.initialQuickFilter || "all"),
      expandedCols: new Set(),
      allExpanded: false,
      creatingNewCol: false,
      newColName: "",
      focusedIdx: 0,
    };

    if (browserKind === "destination" && initialResolved && initialResolved.kind === "collection" && catalog) {
      const lib = catalog.libraries.find((l) => l.scopeId === initialResolved.scopeId);
      if (lib && Array.isArray(lib.treeNodes)) {
        const expandAncestors = (nodes) => {
          for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            if (n.destId === initialResolved.destId) return true;
            if (n.children && n.children.length && expandAncestors(n.children)) {
              modalState.expandedCols.add(lib.scopeId + ":" + n.token);
              return true;
            }
          }
          return false;
        };
        expandAncestors(lib.treeNodes);
      }
    }

    const isItemSelected = (it) => {
      if (!it) return false;
      if (it.isLocalFile && currentLocalSource) return true;
      return Boolean(
        (currentItemID && Number(it.itemID) === currentItemID) ||
        (currentKey && it.key && String(it.key) === currentKey)
      );
    };

    if (browserKind !== "destination" && catalog && Array.isArray(catalog.libraries)) {
      const activeZot = allItems.find((it) => isItemSelected(it)) || null;
      if (activeZot && Array.isArray(activeZot.collectionIDs) && activeZot.collectionIDs.length) {
        const targetCidSet = new Set(activeZot.collectionIDs.map(Number));
        const lib = catalog.libraries.find((l) => Number(l.libraryID) === Number(activeZot.libraryID || 1));
        if (lib && Array.isArray(lib.treeNodes)) {
          const expandSourceAncestors = (nodes) => {
            let hit = false;
            for (let i = 0; i < nodes.length; i++) {
              const n = nodes[i];
              const selfHit = targetCidSet.has(Number(n.collectionId));
              const childHit = Array.isArray(n.children) && n.children.length ? expandSourceAncestors(n.children) : false;
              if (childHit) modalState.expandedCols.add(String(lib.libraryID) + ":" + String(n.collectionId || n.token));
              if (selfHit || childHit) hit = true;
            }
            return hit;
          };
          expandSourceAncestors(lib.treeNodes);
        }
      }
    }

    const backdrop = el(doc, "div", "zls-dest-backdrop zls-unified-3mode-backdrop");
    backdrop.setAttribute("id", backdropId);
    backdrop.setAttribute("data-browser-kind", browserKind);
    backdrop.setAttribute("data-theme", state.theme);
    const dialog = el(doc, "div", "zls-dest-dialog");
    backdrop.appendChild(dialog);

    const onEscKey = (ev) => {
      if (ev.key === "Escape") {
        if (modalState.creatingNewCol) {
          ev.preventDefault();
          ev.stopPropagation();
          modalState.creatingNewCol = false;
          paintModal(false);
          return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        closeModal();
      }
    };
    function closeModal() {
      doc.removeEventListener("keydown", onEscKey, true);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    }
    backdrop.__aaClose = closeModal;
    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) closeModal();
    });
    doc.addEventListener("keydown", onEscKey, true);

    function commitDest(dest) {
      if (!dest || (!allowReadOnly && !dest.editable)) return;
      if (!allowReadOnly && sentApi && typeof sentApi.recordRecentImportDestination === "function") {
        sentApi.recordRecentImportDestination(dest.destId);
      }
      closeModal();
      if (typeof sp.onCommitDest === "function") sp.onCommitDest(dest);
    }

    function commitResetDefault() {
      closeModal();
      if (typeof sp.onResetDefault === "function") sp.onResetDefault();
      else if (typeof sp.onCommitDest === "function") sp.onCommitDest(null);
    }

    function commitItem(item) {
      closeModal();
      if (typeof sp.onCommitItem === "function") sp.onCommitItem(item);
    }

    function pickLocalFromModal() {
      closeModal();
      if (typeof sp.onPickLocalFile === "function") sp.onPickLocalFile();
    }

    async function pickLocalFolderAndCommit() {
      const folderDest = await pickLocalDiskFolderDestination();
      if (folderDest) commitDest(folderDest);
    }

    function paintModal(focusInput) {
      const activeAccent = resolveLocalFolderAccentSpec(sentApi);
      backdrop.setAttribute("data-theme", state.theme);
      backdrop.setAttribute("data-folder-accent", activeAccent.id);
      dialog.textContent = "";

      const mHead = el(doc, "div", "zls-dest-modal-head");
      const mBrand = el(doc, "div", "zls-dest-brand");
      const logoSpan = el(doc, "span", "zls-dest-bento");
      mountSentinelLogoBento(doc, logoSpan, state.theme);
      mBrand.appendChild(logoSpan);
      const titleCol = el(doc, "div", "zls-dest-title-col");
      titleCol.appendChild(el(doc, "div", "zls-dest-modal-title", sp.heading || "Library Sentinel — 3-Mode Browser"));
      if (sp.sub) {
        titleCol.appendChild(el(doc, "div", "zls-sub", sp.sub));
      }
      mBrand.appendChild(titleCol);
      mHead.appendChild(mBrand);

      const closeBtn = el(doc, "button", "zls-btn zls-dest-close-btn", "✕");
      closeBtn.setAttribute("type", "button");
      closeBtn.setAttribute("title", sp.closeTip || "Close 3-Mode Browser (Esc)");
      closeBtn.addEventListener("click", closeModal);
      mHead.appendChild(closeBtn);
      dialog.appendChild(mHead);

      // Unified ACTIVE TARGET / ACTIVE SCOPE / ACTIVE SOURCE Breadcrumb & Mode Bar
      const modeBar = el(doc, "div", "zls-dest-header-row");
      const curReadout = el(doc, "div", "zls-dest-current-readout");
      const kickerText = browserKind === "destination"
        ? (allowReadOnly ? "ACTIVE SCOPE" : "ACTIVE TARGET")
        : "ACTIVE SOURCE";
      curReadout.appendChild(el(doc, "span", "zls-dest-readout-kicker", kickerText));

      if (browserKind === "destination") {
        const curDest = resolveSentinelDest(catalog, modalState.selectedDestId);
        if (curDest) {
          if (curDest.kind === "local-folder") {
            const lfScope = el(doc, "span", "zls-dest-mini-scope is-local-folder-dest");
            lfScope.appendChild(createZlsDestSvgIcon(doc, "folder", 11));
            lfScope.appendChild(el(doc, "span", "", "Local Disk"));
            curReadout.appendChild(lfScope);
            curReadout.appendChild(el(doc, "span", "zls-dest-sep", "▸"));
            const lfTarget = el(doc, "span", "zls-dest-readout-target is-local-folder-dest");
            lfTarget.appendChild(createZlsDestSvgIcon(doc, "folder", 12));
            lfTarget.appendChild(el(doc, "span", "zls-dest-readout-lbl", curDest.targetLabel || curDest.name || "Folder"));
            curReadout.appendChild(lfTarget);
          } else if (core && typeof core.formatDestinationButtonParts === "function") {
            const parts = core.formatDestinationButtonParts(curDest);
            const zScope = el(doc, "span", "zls-dest-mini-scope" + (parts.isGroup ? " is-group" : " is-zotero-dest-blue"));
            zScope.appendChild(createZlsDestSvgIcon(doc, parts.isGroup ? "users" : "landmark", 11));
            zScope.appendChild(el(doc, "span", "", parts.isGroup ? (parts.scopeBadge + " (Shared)") : parts.scopeBadge));
            curReadout.appendChild(zScope);
            curReadout.appendChild(el(doc, "span", "zls-dest-sep", "▸"));
            const zTarget = el(doc, "span", "zls-dest-readout-target is-zotero-dest-blue");
            zTarget.appendChild(createZlsDestSvgIcon(doc, parts.kind === "inbox" ? "inbox" : parts.kind === "root" ? "library" : "folder", 12));
            zTarget.appendChild(
              el(doc, "span", "zls-dest-readout-lbl", allowReadOnly && parts.kind === "root" ? "Entire Library" : parts.targetText)
            );
            curReadout.appendChild(zTarget);
          }
        }
        if (allowResetDefault) {
          const rstDefBtn = el(
            doc,
            "button",
            "zls-btn zls-dest-mode-btn zls-dest-reset-default-btn",
            "↺ Use Global Default (" + globalDefaultLabel + ")"
          );
          rstDefBtn.setAttribute("type", "button");
          rstDefBtn.setAttribute("title", "Clear this item's destination override and inherit the global Import To target (" + globalDefaultLabel + ")");
          rstDefBtn.addEventListener("click", commitResetDefault);
          curReadout.appendChild(rstDefBtn);
        }
      } else {
        const activeZot = allItems.find((it) => isItemSelected(it)) || ((currentItemID || currentKey) ? (sp.currentPaper || null) : null);
        const activeSrc = currentLocalSource || activeZot;
        if (activeSrc) {
          const parts = formatScholarlyItemDisplayParts(activeSrc);
          if (parts.isLocal) {
            const lfScope = el(doc, "span", "zls-dest-mini-scope is-local-folder-dest");
            lfScope.appendChild(createZlsDestSvgIcon(doc, "folder", 11));
            lfScope.appendChild(el(doc, "span", "", "Local Disk"));
            curReadout.appendChild(lfScope);
            curReadout.appendChild(el(doc, "span", "zls-dest-sep", "▸"));
            const lfTarget = el(doc, "span", "zls-dest-readout-target is-local-folder-dest");
            lfTarget.appendChild(createZlsDestSvgIcon(doc, "file", 12));
            lfTarget.appendChild(el(doc, "span", "zls-dest-readout-lbl", parts.cleanTitle));
            curReadout.appendChild(lfTarget);
          } else {
            const isGrp = Boolean(activeSrc.isGroup);
            const libLbl = String(activeSrc.libraryName || "My Library");
            const zScope = el(doc, "span", "zls-dest-mini-scope" + (isGrp ? " is-group" : " is-zotero-dest-blue"));
            zScope.appendChild(createZlsDestSvgIcon(doc, isGrp ? "users" : "landmark", 11));
            zScope.appendChild(el(doc, "span", "", isGrp ? (libLbl + " (Shared)") : libLbl));
            curReadout.appendChild(zScope);
            curReadout.appendChild(el(doc, "span", "zls-dest-sep", "▸"));
            const zTarget = el(doc, "span", "zls-dest-readout-target is-zotero-dest-blue");
            zTarget.appendChild(createZlsDestSvgIcon(doc, "file", 12));
            zTarget.appendChild(el(doc, "span", "zls-dest-readout-lbl", parts.shortReadout));
            curReadout.appendChild(zTarget);
          }
          const clrSrcBtn = el(doc, "button", "zls-btn zls-dest-mode-btn zls-dest-clear-source-btn", "✕ Clear");
          clrSrcBtn.setAttribute("type", "button");
          clrSrcBtn.setAttribute("title", "Clear selected source");
          clrSrcBtn.addEventListener("click", () => commitItem(null));
          curReadout.appendChild(clrSrcBtn);
        } else {
          curReadout.appendChild(el(doc, "span", "zls-dest-readout-empty", "None selected"));
        }
      }
      if (allowLocalFolder && modalState.mode !== "mode3") {
        const localFolderCluster = el(doc, "div", "zls-local-folder-cluster");
        const localFolderBtn = el(doc, "button", "zls-btn zls-dest-mode-btn zls-local-folder-choose-btn is-local-folder-dest");
        localFolderBtn.setAttribute("type", "button");
        localFolderBtn.setAttribute("title", "Save OA PDF + .md / .bib citation files directly into a folder on disk instead of importing into Zotero");
        localFolderBtn.appendChild(createZlsDestSvgIcon(doc, "folder", 12));
        localFolderBtn.appendChild(el(doc, "span", "", "Choose Local Disk Folder…"));
        localFolderBtn.addEventListener("click", pickLocalFolderAndCommit);
        localFolderCluster.appendChild(localFolderBtn);
        localFolderCluster.appendChild(
          renderZlsFolderColorSwatchCluster(doc, {
            activeAccent,
            sentApi,
            backdrop,
            onRepaint: () => paintModal(false),
            showLabel: true,
          })
        );
        curReadout.appendChild(localFolderCluster);
      }
      modeBar.appendChild(curReadout);

      const modeBtns = el(doc, "div", "zls-dest-mode-btns aa-avio-3mode-tabs");
      modeBtns.setAttribute("role", "tablist");

      const totalColCount = catalog && Array.isArray(catalog.libraries)
        ? catalog.libraries.reduce((sum, l) => sum + Number(l.collectionCount || (Array.isArray(l.collectionDests) ? l.collectionDests.length : 0)), 0)
        : 0;
      const modes = browserKind === "destination"
        ? [
            { id: "search", icon: "search", label: "Search All", tip: "Search across Personal & Shared Zotero Libraries and all collections" },
            { id: "tree", icon: "library", label: "Zotero Collections", tip: "Browse Personal & Shared Zotero Libraries and expandable collection hierarchy" },
            { id: "mode3", icon: allowLocalFolder ? "folder" : "users", label: "Local & Quick", tip: "Choose Local Disk Folders, 5-swatch Folder Color, Shared Zotero Libraries & Recent destinations" },
          ]
        : browserKind === "harvest"
        ? [
            { id: "search", icon: "search", label: "Search All (" + allItems.length + ")", tip: "Instant search across Zotero items with PDFs or Notes by title, @citekey, author, year, DOI" },
            { id: "tree", icon: "library", label: "Zotero Collections (" + totalColCount + ")", tip: "Browse Personal & Shared Zotero Libraries and nested Collections to pick any PDF or Note" },
            { id: "mode3", icon: "folder", label: "Local File & Active", tip: "Pick any local .pdf or .md file from disk, customize Folder Color, or pick open PDF Reader tabs" },
          ]
        : [
            { id: "search", icon: "search", label: "Search All (" + allItems.length + ")", tip: "Search all Zotero papers across Personal & Shared Libraries" },
            { id: "tree", icon: "library", label: "Zotero Collections (" + totalColCount + ")", tip: "Browse Personal & Shared Zotero Libraries and nested collections" },
            { id: "mode3", icon: "users", label: "Active & Shared", tip: "Active Zotero selection, PDF-ready papers, and Shared Group Libraries" },
          ];

      for (let i = 0; i < modes.length; i++) {
        const m = modes[i];
        const isAct = modalState.mode === m.id;
        const toneCls =
          m.id === "tree"
            ? " is-mode-zotero"
            : m.id === "mode3"
            ? " is-mode-vault"
            : " is-mode-search";
        const mb = el(
          doc,
          "button",
          "zls-btn zls-dest-mode-btn" + toneCls + (isAct ? " is-active" : "")
        );
        mb.setAttribute("type", "button");
        mb.setAttribute("role", "tab");
        mb.setAttribute("aria-selected", isAct ? "true" : "false");
        mb.setAttribute("title", m.tip);
        const led = el(doc, "span", "zls-dest-mode-led");
        led.setAttribute("aria-hidden", "true");
        mb.appendChild(led);
        mb.appendChild(createZlsDestSvgIcon(doc, m.icon, 12));
        const rawLbl = String(m.label || "");
        const cntMatch = /^(.*?)(\s*\(\d+\))$/.exec(rawLbl);
        if (cntMatch) {
          mb.appendChild(el(doc, "span", "zls-dest-mode-lbl", cntMatch[1]));
          mb.appendChild(el(doc, "span", "zls-dest-mode-cnt", cntMatch[2]));
        } else {
          mb.appendChild(el(doc, "span", "zls-dest-mode-lbl", rawLbl));
        }
        mb.addEventListener("click", () => {
          if (modalState.mode === m.id) return;
          modalState.mode = m.id;
          modalState.focusedIdx = 0;
          paintModal(true);
        });
        modeBtns.appendChild(mb);
      }
      modeBar.appendChild(modeBtns);
      dialog.appendChild(modeBar);

      if (browserKind === "destination") {
        renderUnifiedDestinationBodyPane(doc, dialog, {
          core,
          sentApi,
          backdrop,
          modalState,
          allowReadOnly,
          allowLocalFolder,
          includeInbox: sp.includeInbox !== false,
          focusInput,
          getCatalog: () => catalog,
          setCatalog: (next) => { catalog = next; },
          commitDest,
          pickLocalFolderAndCommit,
          paintModal,
        });
        return;
      }

      const body = el(doc, "div", "zls-dest-body");
      dialog.appendChild(body);
      const searchPlaceholder = browserKind === "harvest"
        ? "Search Zotero PDFs & Notes by title, @citekey, author, year, or DOI…"
        : "Filter Zotero papers (title, @citekey, author, year, DOI)…";
      const emptyLabel = browserKind === "harvest"
        ? "No Zotero PDFs or Notes match your filter."
        : "No Zotero papers match your filter.";

      if (modalState.mode === "search") {
        const pane = el(doc, "div", "zls-paper-picker-single");
        body.appendChild(pane);
        renderUnifiedScholarlyListPane(doc, pane, {
          modalState,
          items: allItems,
          focusInput,
          placeholder: searchPlaceholder,
          emptyLabel,
          isItemSelected,
          onCommitItem: commitItem,
        });
        return;
      }

      if (modalState.mode === "tree") {
        renderUnifiedScholarlyTreeSplitPane(doc, body, {
          modalState,
          allItems,
          catalog,
          focusInput,
          emptyLabel,
          isItemSelected,
          onCommitItem: commitItem,
        });
        return;
      }

      // Mode 3 for Harvest ("Local File & Active") or Paper ("Active & Shared")
      const pane = el(doc, "div", "zls-paper-picker-single");
      if (browserKind === "harvest") {
        pane.appendChild(
          renderUnifiedLocalHeroBar(doc, {
            buttonLabel: "Pick Local .pdf or .md File from Disk…",
            buttonTip: "Pick an unimported .pdf or .md manuscript file directly from disk via file picker",
            stampLabel: "UNIMPORTED PDF / MARKDOWN",
            activeAccent,
            sentApi,
            backdrop,
            onAction: pickLocalFromModal,
            onRepaint: () => paintModal(false),
          })
        );
        if (currentLocalSource) {
          const curLocalWrap = el(doc, "div", "zls-active-local-file-wrap");
          renderZlsScholarlySourceRow(doc, curLocalWrap, Object.assign({ isLocalFile: true }, currentLocalSource), {
            isSelected: true,
            kbFocus: false,
            onPick: pickLocalFromModal,
          });
          pane.appendChild(curLocalWrap);
        }
      }

      const quickRow = el(doc, "div", "zls-row zls-paper-quick-bar");
      if (browserKind === "harvest") {
        const activeOrReader = allItems.filter((s) => s.isOpenReader || s.isSelectedInZotero);
        for (let ai = 0; ai < Math.min(3, activeOrReader.length); ai++) {
          const ar = activeOrReader[ai];
          const ab = el(doc, "button", "zls-btn zls-quick-zotero-chip is-zotero-dest-blue");
          ab.setAttribute("type", "button");
          ab.appendChild(createZlsDestSvgIcon(doc, "file", 12));
          ab.appendChild(
            el(doc, "span", "", (ar.isOpenReader ? "Open Reader: " : "Active in Zotero: ") + stripLeadingSourceEmoji(ar.label || ar.title || "Item").slice(0, 34))
          );
          ab.addEventListener("click", () => commitItem(ar));
          quickRow.appendChild(ab);
        }
      } else if (sp.selectedPaneSeed) {
        const useActive = el(doc, "button", "zls-btn zls-quick-zotero-chip is-zotero-dest-blue");
        useActive.setAttribute("type", "button");
        useActive.appendChild(createZlsDestSvgIcon(doc, "file", 12));
        useActive.appendChild(
          el(doc, "span", "", "Active in Zotero: " + stripLeadingSourceEmoji(sp.selectedPaneSeed.label || sp.selectedPaneSeed.title || "Selected Item").slice(0, 38))
        );
        useActive.addEventListener("click", () => commitItem(sp.selectedPaneSeed));
        quickRow.appendChild(useActive);
      }

      const filters = browserKind === "harvest"
        ? [
            { id: "all", label: "All Sources (" + allItems.length + ")" },
            { id: "pdf", label: "PDFs (" + allItems.filter((p) => p.hasPdf || p.sourceType === "pdf").length + ")" },
            { id: "note", label: "Zotero Notes (" + allItems.filter((p) => p.hasNote || p.sourceType === "note").length + ")" },
            { id: "shared", label: "Shared (" + allItems.filter((p) => p.isGroup).length + ")" },
          ]
        : [
            { id: "all", label: "All Papers (" + allItems.length + ")" },
            { id: "pdf", label: "PDF Ready (" + allItems.filter((p) => p.hasPdf).length + ")" },
            { id: "shared", label: "Shared Libraries (" + allItems.filter((p) => p.isGroup).length + ")" },
          ];
      for (let fi = 0; fi < filters.length; fi++) {
        const f = filters[fi];
        const fb = el(doc, "button", "zls-btn" + (modalState.quickFilter === f.id ? " is-active" : ""), f.label);
        fb.setAttribute("type", "button");
        fb.addEventListener("click", () => {
          modalState.quickFilter = f.id;
          modalState.focusedIdx = 0;
          paintModal(false);
        });
        quickRow.appendChild(fb);
      }
      pane.appendChild(quickRow);

      const listHost = el(doc, "div", "zls-paper-picker-single");
      pane.appendChild(listHost);
      body.appendChild(pane);
      const subset = modalState.quickFilter === "pdf"
        ? allItems.filter((p) => p.hasPdf || p.sourceType === "pdf")
        : modalState.quickFilter === "note"
        ? allItems.filter((p) => p.hasNote || p.sourceType === "note")
        : modalState.quickFilter === "shared"
        ? allItems.filter((p) => p.isGroup)
        : allItems;
      renderUnifiedScholarlyListPane(doc, listHost, {
        modalState,
        items: subset,
        focusInput,
        placeholder: searchPlaceholder,
        emptyLabel,
        isItemSelected,
        onCommitItem: commitItem,
      });
    }

    const hostRoot = doc.getElementById("zls-root") || doc.body || doc.documentElement;
    hostRoot.appendChild(backdrop);
    paintModal(true);
  }

  function mapCachedAuditItemsToScholarlyRows(sentApi) {
    const cached = sentApi && typeof sentApi.getCachedAuditItems === "function" ? (sentApi.getCachedAuditItems() || []) : [];
    return cached.map((it) => {
      const firstCreator = it.creators ? String(it.creators).split(",")[0].trim() : "";
      const shortLabel = [firstCreator || String(it.title || "").slice(0, 24), it.year ? ("(" + it.year + ")") : ""].filter(Boolean).join(" ");
      const authorYear = [firstCreator || it.creators || "", it.year ? ("(" + it.year + ")") : ""].filter(Boolean).join(" ");
      return {
        id: String(it.libraryID || 1) + ":" + String(it.key || it.itemID || ""),
        itemID: it.itemID != null ? Number(it.itemID) : (it.id != null ? Number(it.id) : null),
        key: String(it.key || ""),
        libraryID: Number(it.libraryID || 1),
        libraryName: "My Library",
        isGroup: false,
        collectionIDs: [],
        title: String(it.title || "Untitled"),
        creators: String(it.creators || ""),
        year: String(it.year || ""),
        doi: String(it.doi || ""),
        citekey: String(it.citekey || ""),
        hasPdf: Boolean(it.hasPdf),
        label: shortLabel || String(it.title || "Untitled").slice(0, 30),
        authorYear,
        displayTitle: String(it.title || "Untitled") + (authorYear ? (" — " + authorYear) : ""),
      };
    });
  }

  async function openSentinelPaperPickerModal(opts) {
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    if (!document || !sentApi) return;
    const o = opts && typeof opts === "object" ? opts : {};
    let allPapers = [];
    if (typeof sentApi.listAnchorPaperItems === "function") {
      try { allPapers = (await sentApi.listAnchorPaperItems()) || []; } catch (_) {}
    }
    if (!allPapers.length) {
      allPapers = mapCachedAuditItemsToScholarlyRows(sentApi);
    }
    mountUnifiedSentinelThreeModeBrowserModal({
      backdropId: "zls-paper-modal-backdrop",
      browserKind: "paper",
      heading: o.heading || "Select Snowball Anchor Paper",
      sub: o.sub || "Browse Personal & Shared Zotero Libraries or collections without leaving OpenAlex & Snowballing.",
      closeTip: "Close paper browser (Esc)",
      initialMode: o.initialMode || "search",
      initialQuickFilter: o.initialQuickFilter || "all",
      sentApi,
      catalog: buildSentinelDestinationCatalog(false, true),
      allItems: allPapers,
      currentItemID: o.currentItemID != null ? Number(o.currentItemID) : null,
      currentKey: String(o.currentKey || ""),
      currentPaper: o.currentPaper || null,
      selectedPaneSeed: typeof sentApi.getSelectedZoteroSeedItem === "function" ? sentApi.getSelectedZoteroSeedItem() : null,
      onCommitItem: (picked) => {
        if (typeof o.onPick === "function") o.onPick(picked);
      },
    });
  }

  async function openSentinelHarvestSourceBrowserModal(opts) {
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    if (!document || !sentApi) return;
    const o = opts && typeof opts === "object" ? opts : {};
    let allSources = [];
    if (typeof sentApi.listHarvestableSources === "function") {
      try { allSources = (await sentApi.listHarvestableSources()) || []; } catch (_) {}
    } else if (typeof sentApi.listAnchorPaperItems === "function") {
      try { allSources = (await sentApi.listAnchorPaperItems()) || []; } catch (_) {}
    }
    if (!allSources.length) {
      allSources = mapCachedAuditItemsToScholarlyRows(sentApi);
    }
    mountUnifiedSentinelThreeModeBrowserModal({
      backdropId: "zls-harvest-source-modal-backdrop",
      browserKind: "harvest",
      heading: o.heading || "Whole-File Reference Harvester — 3-Mode Source Browser",
      sub:
        o.sub ||
        "Choose any Zotero PDF item, Zotero Note (@citekeys / DOIs / reference lists), or local .pdf / .md file from disk ($0.00 offline library match).",
      closeTip: "Close source browser (Esc)",
      initialMode: o.initialMode || "search",
      initialQuickFilter: o.initialQuickFilter || "all",
      sentApi,
      catalog: buildSentinelDestinationCatalog(false, true),
      allItems: allSources,
      currentItemID: o.currentItemID != null ? Number(o.currentItemID) : null,
      currentKey: String(o.currentKey || ""),
      currentPaper: o.currentPaper || null,
      currentLocalSource: o.currentLocalSource || null,
      onCommitItem: (srcItem) => {
        const fn = typeof o.onPickSource === "function" ? o.onPickSource : o.onPick;
        if (typeof fn === "function") fn(srcItem);
      },
      onPickLocalFile: () => {
        if (typeof o.onPickLocalFile === "function") o.onPickLocalFile();
        else if (typeof o.onPickLocalHarvestResult === "function") o.onPickLocalHarvestResult(null);
      },
    });
  }

  function openSentinelDestinationPickerModal(opts) {
    const core = window.LibrarySentinelCore;
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    if (!document || !core) return;
    const o = opts && typeof opts === "object" ? opts : {};
    const allowReadOnly = Boolean(o.allowReadOnly);
    const catalog = buildSentinelDestinationCatalog(o.includeInbox !== false, allowReadOnly);
    if (!catalog) return;
    const rawCurrentSel = o.currentDestId !== undefined ? o.currentDestId : o.currentSelection;
    const initialResolved = resolveSentinelDest(catalog, rawCurrentSel || state.frontierDestId || "inbox");
    const onSelectFn = typeof o.onSelectDest === "function" ? o.onSelectDest : o.onPick;
    mountUnifiedSentinelThreeModeBrowserModal({
      backdropId: "zls-dest-modal-backdrop",
      browserKind: "destination",
      heading: o.heading || "Choose Zotero Destination",
      sub: o.sub !== undefined ? o.sub : "Select Personal or Shared Zotero Group Libraries, _Frontier_Inbox staging, or any nested collection.",
      closeTip: "Close destination browser (Esc)",
      initialMode: o.initialMode || "tree",
      includeInbox: o.includeInbox !== false,
      allowReadOnly,
      allowLocalFolder: Boolean(o.allowLocalFolder !== false && !allowReadOnly),
      allowResetDefault: Boolean(o.allowResetDefault || typeof o.onResetDefault === "function"),
      globalDefaultLabel: String(o.globalDefaultLabel || "_Frontier_Inbox").trim(),
      sentApi,
      catalog,
      initialResolved,
      onCommitDest: (dest) => {
        if (typeof onSelectFn === "function") onSelectFn(dest);
      },
      onResetDefault: typeof o.onResetDefault === "function" ? o.onResetDefault : null,
    });
  }

  function renderPerCardDestinationSelector(doc, spec) {
    const sp = spec && typeof spec === "object" ? spec : {};
    const catalog = sp.catalog || buildSentinelDestinationCatalog(true, false);
    const globalDest = sp.globalDest || resolveSentinelDest(catalog, state.frontierDestId || "inbox");
    const globalShort = formatShortDestLabel(globalDest);
    const overrideDest = sp.overrideDestId ? resolveSentinelDest(catalog, sp.overrideDestId) : null;

    const openPickerForCard = (currentId) => {
      openSentinelDestinationPickerModal({
        heading: "Preselect Destination for Item & PDF",
        sub: sp.itemTitle ? ("Target for: " + String(sp.itemTitle).slice(0, 88)) : "",
        includeInbox: true,
        allowLocalFolder: true,
        currentDestId: currentId || "",
        allowResetDefault: true,
        globalDefaultLabel: globalShort,
        onSelectDest: (picked) => {
          if (picked && typeof sp.onPickOverride === "function") sp.onPickOverride(picked.destId);
          else if (!picked && typeof sp.onResetOverride === "function") sp.onResetOverride();
        },
        onResetDefault: () => {
          if (typeof sp.onResetOverride === "function") sp.onResetOverride();
        },
      });
    };

    if (!overrideDest) {
      const disp = formatLeafDestDisplay(globalDest);
      const toneCls = disp.isLocalFolder ? " is-local-folder-dest" : " is-zotero-dest-blue";
      const defBtn = el(doc, "button", "zls-btn zls-card-dest-btn" + toneCls);
      defBtn.setAttribute("type", "button");
      defBtn.setAttribute(
        "title",
        "Inherits global Import To (" + disp.fullPath + ") — click to preselect a Zotero Collection, Shared Library, or Local Disk Folder"
      );
      const icoSpan = el(doc, "span", "zls-card-dest-ico" + toneCls);
      icoSpan.appendChild(createZlsDestSvgIcon(doc, disp.svgKind || "folder", 12));
      defBtn.appendChild(icoSpan);
      defBtn.appendChild(el(doc, "span", "zls-card-dest-lbl", disp.leaf));
      defBtn.appendChild(el(doc, "span", "zls-card-dest-caret", "▾"));
      defBtn.addEventListener("click", () => openPickerForCard((globalDest && globalDest.destId) || ""));
      return defBtn;
    }

    const disp = formatLeafDestDisplay(overrideDest);
    const toneCls = disp.isLocalFolder ? " is-local-folder-dest" : " is-zotero-dest-blue";
    const wrap = el(doc, "span", "zls-card-dest-group is-overridden" + toneCls);
    const ovBtn = el(doc, "button", "zls-btn zls-card-dest-btn is-overridden" + toneCls);
    ovBtn.setAttribute("type", "button");
    ovBtn.setAttribute(
      "title",
      "Preselected destination: " + disp.fullPath + " — click to change in 3-Mode Destination & Local Folder Browser"
    );
    const ovIcoSpan = el(doc, "span", "zls-card-dest-ico" + toneCls);
    ovIcoSpan.appendChild(createZlsDestSvgIcon(doc, disp.svgKind || "folder", 12));
    ovBtn.appendChild(ovIcoSpan);
    ovBtn.appendChild(el(doc, "span", "zls-card-dest-lbl", disp.leaf));
    ovBtn.appendChild(el(doc, "span", "zls-card-dest-caret", "▾"));
    ovBtn.addEventListener("click", () => openPickerForCard(overrideDest.destId));
    wrap.appendChild(ovBtn);

    const rstBtn = el(doc, "button", "zls-card-dest-reset", "×");
    rstBtn.setAttribute("type", "button");
    rstBtn.setAttribute("title", "Reset to global Import To default (" + globalShort + ")");
    rstBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof sp.onResetOverride === "function") sp.onResetOverride();
    });
    wrap.appendChild(rstBtn);
    return wrap;
  }

  function parseTagInputTokens(raw) {
    return String(raw || "")
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function collectAvailableZoteroLibraryTags() {
    const counts = new Map();
    const items = getLibraryItemsForFrontierMatch();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const rawTags = it && Array.isArray(it.tags) ? it.tags : [];
      for (let ti = 0; ti < rawTags.length; ti++) {
        const entry = rawTags[ti];
        const tag = String(typeof entry === "string" ? entry : (entry && entry.tag) || "").trim();
        if (!tag) continue;
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    for (let gi = 0; gi < (state.globalImportTags || []).length; gi++) {
      const gt = String(state.globalImportTags[gi] || "").trim();
      if (gt && !counts.has(gt)) counts.set(gt, 0);
    }
    const list = [];
    counts.forEach((count, tag) => list.push({ tag, count }));
    list.sort((a, b) => (b.count - a.count) || a.tag.localeCompare(b.tag));
    return list;
  }

  function openZlsTagPickerPopover(doc, anchorBtn, spec) {
    const sp = spec && typeof spec === "object" ? spec : {};
    if (anchorBtn.getAttribute("aria-expanded") === "true") {
      closeZlsAvionicsPopover();
      return;
    }
    closeZlsAvionicsPopover();
    const hostRoot = doc.getElementById("zls-root") || doc.documentElement;
    if (!hostRoot) return;
    anchorBtn.setAttribute("aria-expanded", "true");
    anchorBtn.classList.add("is-open");

    const singlePickMode = typeof sp.onPickSingleTag === "function";
    const activeSlotTag = sp.slotCurrentTag ? String(sp.slotCurrentTag).trim() : "";
    let curTags = Array.from(
      new Set((typeof sp.getTags === "function" ? sp.getTags() : (sp.tags || [])).map((t) => String(t || "").trim()).filter(Boolean))
    );
    let dirty = false;
    const catalogTags = collectAvailableZoteroLibraryTags();
    let queryStr = "";

    const pop = el(doc, "div", "zls-avio-popover");
    pop.setAttribute("data-theme", state.theme);
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", sp.heading || "Assign Zotero Import Tags");

    const head = el(doc, "div", "zls-avio-pop-head");
    head.appendChild(el(doc, "span", "zls-avio-pop-kicker", String(sp.heading || "ASSIGN ZOTERO IMPORT TAGS").toUpperCase()));
    const countEl = el(doc, "span", "zls-avio-pop-count", curTags.length + " ACTIVE");
    head.appendChild(countEl);
    pop.appendChild(head);

    const searchWrap = el(doc, "div", "zls-avio-pop-search-wrap");
    const activeChipsBox = el(doc, "div", "zls-avio-pop-active-tags");
    if (!singlePickMode) {
      searchWrap.appendChild(activeChipsBox);
    }

    const sInp = el(doc, "input", "zls-input");
    sInp.setAttribute("type", "text");
    sInp.setAttribute("placeholder", "Filter Zotero tags or type new tag(s) + Enter…");
    searchWrap.appendChild(sInp);
    pop.appendChild(searchWrap);

    const listEl = el(doc, "div", "zls-avio-pop-list");
    pop.appendChild(listEl);

    const commitSinglePick = (tokensOrTag) => {
      const toks = Array.isArray(tokensOrTag)
        ? tokensOrTag.map((t) => String(t || "").trim()).filter(Boolean)
        : [String(tokensOrTag || "").trim()].filter(Boolean);
      if (!toks.length) return;
      sp.onPickSingleTag(toks);
      dirty = false;
      closeZlsAvionicsPopover();
      render();
    };

    const commitTags = (nextList) => {
      curTags = Array.from(new Set(nextList.map((t) => String(t || "").trim()).filter(Boolean)));
      dirty = true;
      countEl.textContent = curTags.length + " ACTIVE";
      if (typeof sp.onChangeTags === "function") {
        sp.onChangeTags(curTags.slice());
      }
    };

    const drawPopoverBody = () => {
      if (!singlePickMode) {
        activeChipsBox.textContent = "";
        if (curTags.length > 0) {
          for (let i = 0; i < curTags.length; i++) {
            const tg = curTags[i];
            const chip = el(doc, "span", "zls-import-tag-chip");
            chip.appendChild(el(doc, "span", "", tg));
            const rm = el(doc, "button", "zls-import-tag-chip-rm", "×");
            rm.setAttribute("type", "button");
            rm.setAttribute("title", "Remove tag \"" + tg + "\"");
            rm.addEventListener("click", (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              commitTags(curTags.filter((x) => x !== tg));
              drawPopoverBody();
            });
            chip.appendChild(rm);
            activeChipsBox.appendChild(chip);
          }
        }
      }

      listEl.textContent = "";
      const rawTyped = String(queryStr || "").trim();
      const typedTokens = parseTagInputTokens(rawTyped);
      const newTokens = typedTokens.filter((tok) => !curTags.includes(tok) || (singlePickMode && tok !== activeSlotTag));
      if (newTokens.length > 0) {
        const addRow = el(doc, "button", "zls-avio-opt is-active");
        addRow.setAttribute("type", "button");
        addRow.appendChild(el(doc, "span", "zls-avio-opt-led is-on"));
        const addCopy = el(doc, "span", "zls-avio-opt-copy");
        addCopy.appendChild(el(doc, "span", "zls-avio-opt-lbl", "+ Add " + newTokens.map((t) => "\"" + t + "\"").join(", ")));
        addCopy.appendChild(el(doc, "span", "zls-avio-opt-desc", "Assign custom Zotero tag on import"));
        addRow.appendChild(addCopy);
        addRow.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (singlePickMode) {
            commitSinglePick(newTokens);
            return;
          }
          commitTags(curTags.concat(newTokens));
          queryStr = "";
          sInp.value = "";
          drawPopoverBody();
        });
        listEl.appendChild(addRow);
      }

      const needle = rawTyped.toLowerCase();
      const filtered = needle
        ? catalogTags.filter((x) => x.tag.toLowerCase().includes(needle))
        : catalogTags;
      const cap = filtered.slice(0, 80);
      if (!cap.length && !newTokens.length) {
        listEl.appendChild(
          el(doc, "div", "zls-sub zls-dest-empty", "Type any tag name above (e.g. #to-read, seminar-2026) and press Enter.")
        );
        return;
      }
      for (let i = 0; i < cap.length; i++) {
        const item = cap[i];
        const isSel = singlePickMode ? (item.tag === activeSlotTag) : curTags.includes(item.tag);
        if (singlePickMode && !activeSlotTag && curTags.includes(item.tag)) {
          continue;
        }
        const row = el(doc, "button", "zls-avio-opt" + (isSel ? " is-active" : ""));
        row.setAttribute("type", "button");
        row.appendChild(el(doc, "span", "zls-avio-opt-led" + (isSel ? " is-on" : "")));
        const copyCol = el(doc, "span", "zls-avio-opt-copy");
        copyCol.appendChild(el(doc, "span", "zls-avio-opt-lbl", item.tag));
        if (item.count > 0) {
          copyCol.appendChild(el(doc, "span", "zls-avio-opt-desc", item.count + " item" + (item.count === 1 ? "" : "s") + " in Zotero"));
        }
        row.appendChild(copyCol);
        if (isSel) row.appendChild(el(doc, "span", "zls-avio-opt-check", "✓"));
        row.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (singlePickMode) {
            commitSinglePick([item.tag]);
            return;
          }
          if (isSel) commitTags(curTags.filter((x) => x !== item.tag));
          else commitTags(curTags.concat([item.tag]));
          drawPopoverBody();
        });
        listEl.appendChild(row);
      }
    };

    sInp.addEventListener("input", () => {
      queryStr = sInp.value;
      drawPopoverBody();
    });
    sInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        const toks = parseTagInputTokens(sInp.value);
        if (toks.length > 0) {
          if (singlePickMode) {
            commitSinglePick(toks);
            return;
          }
          commitTags(curTags.concat(toks));
          queryStr = "";
          sInp.value = "";
          drawPopoverBody();
        }
      }
    });

    drawPopoverBody();
    hostRoot.appendChild(pop);

    const rect = anchorBtn.getBoundingClientRect();
    const vw = window.innerWidth || 1000;
    const vh = window.innerHeight || 680;
    const minW = Math.max(270, Math.round(rect.width));
    pop.style.minWidth = minW + "px";
    const popRect = pop.getBoundingClientRect();
    const pw = Math.max(minW, Math.round(popRect.width || minW));
    const ph = Math.round(popRect.height || 260);
    let left = Math.round(rect.left);
    if (left + pw > vw - 10) left = Math.max(10, vw - pw - 10);
    let top = Math.round(rect.bottom + 5);
    if (top + ph > vh - 10 && rect.top > ph + 16) {
      top = Math.max(10, Math.round(rect.top - ph - 5));
    }
    pop.style.left = left + "px";
    pop.style.top = top + "px";
    setTimeout(() => { try { sInp.focus(); } catch (_) {} }, 10);

    const onKeyDown = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeZlsAvionicsPopover();
        render();
      }
    };
    const onPointerDown = (ev) => {
      const t = ev && ev.target;
      if (t && (pop.contains(t) || anchorBtn.contains(t))) return;
      closeZlsAvionicsPopover();
      render();
    };
    doc.addEventListener("pointerdown", onPointerDown, true);
    doc.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", closeZlsAvionicsPopover);

    _activeZlsPopoverCleanup = () => {
      anchorBtn.setAttribute("aria-expanded", "false");
      anchorBtn.classList.remove("is-open");
      doc.removeEventListener("pointerdown", onPointerDown, true);
      doc.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", closeZlsAvionicsPopover);
      if (pop.parentNode) pop.parentNode.removeChild(pop);
      if (dirty) {
        dirty = false;
        queueMicrotask(() => render());
      }
    };
  }

  function renderProgressiveTagSelectables(doc, spec) {
    const sp = spec && typeof spec === "object" ? spec : {};
    const tags = Array.from(
      new Set((Array.isArray(sp.tags) ? sp.tags : []).map((t) => String(t || "").trim()).filter(Boolean))
    );
    const baseHeading = sp.heading || "ASSIGN ZOTERO IMPORT TAGS";
    const strip = el(doc, "span", "zls-prog-tag-strip");

    for (let i = 0; i < tags.length; i++) {
      const tg = tags[i];
      const pill = el(doc, "span", "zls-card-dest-group is-tag-assigned zls-prog-tag-pill");
      const swapBtn = el(doc, "button", "zls-btn zls-card-dest-btn");
      swapBtn.setAttribute("type", "button");
      swapBtn.setAttribute("aria-haspopup", "dialog");
      swapBtn.setAttribute("aria-expanded", "false");
      swapBtn.setAttribute("title", "Tag \"" + tg + "\" — click to swap tag");
      swapBtn.appendChild(el(doc, "span", "zls-card-dest-ico", "🏷️"));
      swapBtn.appendChild(el(doc, "span", "zls-card-dest-lbl", tg));
      swapBtn.appendChild(el(doc, "span", "zls-card-dest-caret", "▾"));
      swapBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        openZlsTagPickerPopover(doc, swapBtn, {
          heading: "CHANGE TAG · " + tg,
          slotCurrentTag: tg,
          getTags: () => tags,
          onPickSingleTag: (pickedTokens) => {
            const next = tags.slice();
            next.splice(i, 1, ...pickedTokens);
            const deduped = Array.from(new Set(next.map((x) => String(x || "").trim()).filter(Boolean)));
            if (typeof sp.onChangeTags === "function") sp.onChangeTags(deduped, false);
          },
        });
      });
      pill.appendChild(swapBtn);

      const rmBtn = el(doc, "button", "zls-card-dest-reset", "×");
      rmBtn.setAttribute("type", "button");
      rmBtn.setAttribute("title", "Remove tag \"" + tg + "\"");
      rmBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const next = tags.filter((_, idx) => idx !== i);
        if (typeof sp.onChangeTags === "function") sp.onChangeTags(next, true);
      });
      pill.appendChild(rmBtn);
      strip.appendChild(pill);
    }

    const addBtn = el(doc, "button", "zls-btn zls-card-dest-btn zls-prog-tag-add");
    addBtn.setAttribute("type", "button");
    addBtn.setAttribute("aria-haspopup", "dialog");
    addBtn.setAttribute("aria-expanded", "false");
    addBtn.setAttribute(
      "title",
      tags.length > 0
        ? "Add another tag (" + tags.length + " assigned)"
        : (sp.addTooltip || "Assign Zotero tag(s) applied at time of import")
    );
    if (tags.length === 0) {
      addBtn.appendChild(el(doc, "span", "zls-card-dest-ico", "🏷️"));
    }
    addBtn.appendChild(el(doc, "span", "zls-card-dest-lbl", "+ Tag"));
    addBtn.appendChild(el(doc, "span", "zls-card-dest-caret", "▾"));
    addBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      openZlsTagPickerPopover(doc, addBtn, {
        heading: baseHeading,
        getTags: () => tags,
        onPickSingleTag: (pickedTokens) => {
          const deduped = Array.from(new Set(tags.concat(pickedTokens).map((x) => String(x || "").trim()).filter(Boolean)));
          if (typeof sp.onChangeTags === "function") sp.onChangeTags(deduped, false);
        },
      });
    });
    strip.appendChild(addBtn);
    return strip;
  }

  function renderPerCardImportTagSelector(doc, spec) {
    const sp = spec && typeof spec === "object" ? spec : {};
    const tags = Array.isArray(sp.itemTags) ? sp.itemTags.filter(Boolean) : [];
    const heading = sp.itemTitle
      ? ("ITEM TAGS · " + String(sp.itemTitle).slice(0, 38))
      : "ITEM-LEVEL ZOTERO IMPORT TAGS";
    return renderProgressiveTagSelectables(doc, {
      tags,
      heading,
      addTooltip: "Assign item-level Zotero tag(s) applied when importing this work",
      onChangeTags: sp.onChangeTags,
    });
  }

  function renderGlobalImportDestAndTagBox(doc, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const destBox = el(doc, "div", "zls-card zls-frontier-box is-import-dest is-parked-routing-card");
    const bar = el(doc, "div", "zls-parked-routing-bar");

    const destGroup = el(doc, "div", "zls-parked-routing-group");
    destGroup.appendChild(el(doc, "span", "zls-frontier-kicker is-teal", "IMPORT TO:"));
    destGroup.appendChild(
      renderZlsDestinationTriggerButton(doc, o.resolvedDest, () => {
        openSentinelDestinationPickerModal({
          heading: o.heading || "Select Zotero or Local Folder Destination",
          includeInbox: true,
          allowLocalFolder: true,
          currentDestId: o.currentDestId || (o.resolvedDest && o.resolvedDest.destId) || "",
          onSelectDest: o.onPickDest,
        });
      })
    );
    bar.appendChild(destGroup);

    bar.appendChild(el(doc, "span", "zls-parked-routing-sep", "·"));

    const tagGroup = el(doc, "div", "zls-parked-routing-group");
    tagGroup.appendChild(el(doc, "span", "zls-frontier-kicker", "🏷️ TAGS:"));
    tagGroup.appendChild(
      renderProgressiveTagSelectables(doc, {
        tags: Array.isArray(state.globalImportTags) ? state.globalImportTags : [],
        heading: "GLOBAL ZOTERO IMPORT TAGS",
        addTooltip: "Assign global Zotero tag(s) applied automatically to every imported or saved item",
        onChangeTags: (next, shouldRender) => {
          state.globalImportTags = next;
          if (shouldRender) render();
        },
      })
    );
    bar.appendChild(tagGroup);
    destBox.appendChild(bar);
    const stack = el(doc, "div", "zls-routing-session-stack is-parked-over-drawers");
    stack.appendChild(destBox);
    stack.appendChild(renderSessionAndFollowUpCockpitStrip(doc));
    return stack;
  }

  async function saveSentinelExportFile(defaultName, defaultExt, filterLabel, filterMask, payload) {
    const text = String(payload || "");
    if (!text.trim()) {
      state.statusMsg = "Nothing to export yet.";
      render();
      return;
    }
    const pgz = getPgzRuntime();
    if (pgz && typeof pgz.promptAndWriteZoteroSaveFile === "function") {
      try {
        const res = await pgz.promptAndWriteZoteroSaveFile(window, {
          title: "Save Library Sentinel Export",
          defaultName,
          defaultExt,
          filterLabel,
          filterMask,
          payload: text,
        });
        if (res && res.ok) {
          state.statusMsg = "Saved export to " + (res.path || defaultName) + ".";
          render();
          return;
        }
        if (res && res.cancelled) return;
      } catch (_) {}
    }
    copyStringSafeZls(text);
    state.statusMsg = "Copied " + defaultName + " to clipboard.";
    render();
  }

  function createZlsExportMenuButton(doc, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const items = Array.isArray(o.items) ? o.items : [];
    const btn = el(doc, "button", "zls-btn", o.label || "💾 Export ▾");
    btn.setAttribute("type", "button");
    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "false");
    if (o.title) btn.setAttribute("title", o.title);

    const openMenu = () => {
      if (btn.getAttribute("aria-expanded") === "true") {
        closeZlsAvionicsPopover();
        return;
      }
      closeZlsAvionicsPopover();
      const hostRoot = doc.getElementById("zls-root") || doc.documentElement;
      if (!hostRoot) return;
      btn.setAttribute("aria-expanded", "true");
      btn.classList.add("is-open");

      const pop = el(doc, "div", "zls-avio-popover");
      pop.setAttribute("data-theme", state.theme);
      pop.setAttribute("role", "menu");

      const head = el(doc, "div", "zls-avio-pop-head");
      head.appendChild(el(doc, "span", "zls-avio-pop-kicker", String(o.heading || "EXPORT & CITATION FORMATS").toUpperCase()));
      head.appendChild(el(doc, "span", "zls-avio-pop-count", String(items.length)));
      pop.appendChild(head);

      const listEl = el(doc, "div", "zls-avio-pop-list");
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const row = el(doc, "button", "zls-avio-opt");
        row.setAttribute("type", "button");
        row.setAttribute("role", "menuitem");
        row.appendChild(el(doc, "span", "zls-avio-opt-led is-on"));
        const copyCol = el(doc, "span", "zls-avio-opt-copy");
        copyCol.appendChild(el(doc, "span", "zls-avio-opt-lbl", it.label));
        if (it.desc) copyCol.appendChild(el(doc, "span", "zls-avio-opt-desc", it.desc));
        row.appendChild(copyCol);
        row.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          closeZlsAvionicsPopover();
          if (typeof it.onSelect === "function") it.onSelect();
        });
        listEl.appendChild(row);
      }
      pop.appendChild(listEl);
      hostRoot.appendChild(pop);

      const rect = btn.getBoundingClientRect();
      const vw = window.innerWidth || 1000;
      const vh = window.innerHeight || 680;
      const minW = Math.max(255, Math.round(rect.width));
      pop.style.minWidth = minW + "px";
      const popRect = pop.getBoundingClientRect();
      const pw = Math.max(minW, Math.round(popRect.width || minW));
      const ph = Math.round(popRect.height || 230);
      let left = Math.round(rect.left);
      if (left + pw > vw - 10) left = Math.max(10, vw - pw - 10);
      let top = Math.round(rect.bottom + 5);
      if (top + ph > vh - 10 && rect.top > ph + 16) {
        top = Math.max(10, Math.round(rect.top - ph - 5));
      }
      pop.style.left = left + "px";
      pop.style.top = top + "px";

      const onKeyDown = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          closeZlsAvionicsPopover();
          try { btn.focus(); } catch (_) {}
        }
      };
      const onPointerDown = (ev) => {
        const t = ev && ev.target;
        if (t && (pop.contains(t) || btn.contains(t))) return;
        closeZlsAvionicsPopover();
      };
      doc.addEventListener("pointerdown", onPointerDown, true);
      doc.addEventListener("keydown", onKeyDown, true);
      window.addEventListener("resize", closeZlsAvionicsPopover);

      _activeZlsPopoverCleanup = () => {
        btn.setAttribute("aria-expanded", "false");
        btn.classList.remove("is-open");
        doc.removeEventListener("pointerdown", onPointerDown, true);
        doc.removeEventListener("keydown", onKeyDown, true);
        window.removeEventListener("resize", closeZlsAvionicsPopover);
        if (pop.parentNode) pop.parentNode.removeChild(pop);
      };
    };

    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      openMenu();
    });
    return btn;
  }

  async function importSingleFrontierWork(cand, silentRender) {
    const z = getZotero();
    if (!z || !z.LibrarySentinel || !cand) return null;
    if (!silentRender) {
      state.frontierImportingUid = cand.uid;
      state.statusMsg = "Importing \"" + (cand.proposedApaTitle || cand.title).slice(0, 56) + "\" into Zotero…";
      render();
    }
    try {
      const catalog = buildSentinelDestinationCatalog(true, false);
      const overrideId = cand._targetDestId || state.frontierItemDestOverrides.get(cand.uid) || "";
      const resolvedDest = resolveSentinelDest(
        catalog,
        overrideId || state.frontierDestId || state.frontierTargetMode || "inbox"
      );
      const shortDest = formatShortDestLabel(resolvedDest);
      const itemTags = Array.isArray(cand._importTags)
        ? cand._importTags
        : (state.frontierItemTagOverrides.get(cand.uid) || []);
      const extraTags = Array.from(
        new Set(
          [
            ...(state.frontierStudyTag ? [state.frontierStudyTag] : []),
            ...(state.globalImportTags || []),
            ...itemTags,
          ]
            .map((t) => String(t || "").trim())
            .filter(Boolean)
        )
      );
      if (resolvedDest && resolvedDest.kind === "local-folder") {
        const localRec = await saveCandidateToLocalFolder(cand, resolvedDest, {
          applyApa7Title: Boolean(state.frontierApplyApa7),
          attachOaPdf: Boolean(state.frontierAttachOaPdf),
          extraTags,
          wasOverridden: Boolean(overrideId),
        });
        state.frontierImportedByUid.set(cand.uid, localRec);
        cand._importedReceipt = localRec;
        state.frontierSelectedUids.delete(cand.uid);
        recordSentinelImportAndAutoFollowUp(cand, localRec, {
          uid: cand.uid,
          destId: resolvedDest.destId || "",
          tags: extraTags,
          sourceTab: "openalex",
        });
        if (!silentRender) {
          const notes = ["Saved to folder " + localRec.leafName];
          if (localRec.attachedPdf) notes.push("OA PDF saved");
          else notes.push(".md + .bib saved");
          state.statusMsg = notes.join(" · ") + ".";
        }
        return localRec;
      }
      const targetOpts = destToImportOpts(resolvedDest);
      const res = await z.LibrarySentinel.importChasedReference(cand, {
        libraryID: targetOpts.libraryID,
        collectionID: targetOpts.collectionID,
        targetCollectionMode: targetOpts.targetCollectionMode,
        inboxCollectionName: targetOpts.inboxCollectionName,
        via: "openalex-discovery",
        applyApa7Title: Boolean(state.frontierApplyApa7),
        attachOaPdf: Boolean(state.frontierAttachOaPdf),
        linkDcRelation: false,
        extraTags,
      });
      if (res && res.ok) {
        const destName = res.collectionName || shortDest || (targetOpts.targetCollectionMode === "root" ? "My Library" : state.scopeLabel || "My Library");
        const rec = {
          itemID: res.itemID,
          itemKey: res.itemKey || "",
          libraryID: res.libraryID || targetOpts.libraryID,
          collectionID: res.collectionID || targetOpts.collectionID || null,
          attachmentID: res.attachmentID || null,
          attachedPdf: Boolean(res.attachedPdf),
          collectionName: destName,
          shortDest: destName,
          citekey: res.citekey || "",
          libraryScope: res.libraryScope || "users/0",
          wasOverridden: Boolean(overrideId),
        };
        state.frontierImportedByUid.set(cand.uid, rec);
        cand._importedReceipt = rec;
        state.frontierSelectedUids.delete(cand.uid);
        if (res.itemKey && res.itemID) {
          state.itemIdByKey.set(String(res.itemKey), res.itemID);
        }
        recordSentinelImportAndAutoFollowUp(cand, rec, {
          uid: cand.uid,
          destId: (resolvedDest && resolvedDest.destId) || "",
          tags: extraTags,
          sourceTab: "openalex",
        });
        if (!silentRender) {
          const notes = ["Imported into " + rec.collectionName];
          if (rec.attachedPdf) notes.push("OA PDF attached");
          else if (res.pdfError) notes.push("metadata + abstract saved (OA PDF unavailable)");
          else notes.push("metadata + abstract saved");
          state.statusMsg = notes.join(" · ") + ".";
        }
        return rec;
      } else if (!silentRender) {
        state.statusMsg = "Import failed: " + ((res && res.error) || "unknown error");
      }
    } catch (err) {
      if (!silentRender) {
        state.statusMsg = "Import failed: " + String((err && err.message) || err);
      }
    } finally {
      if (!silentRender) {
        state.frontierImportingUid = "";
        render();
      }
    }
    return null;
  }

  async function undoFrontierWorkImport(cand) {
    const z = getZotero();
    const rec = cand ? (state.frontierImportedByUid.get(cand.uid) || cand._importedReceipt) : null;
    if (!cand || !rec) return;
    if (rec.isLocalFolder) {
      state.frontierUndoingUid = cand.uid;
      render();
      try {
        const res = await undoLocalFolderBundle(rec);
        if (res && res.ok) {
          state.frontierImportedByUid.delete(cand.uid);
          cand._importedReceipt = null;
          revertSentinelImportAndAutoFollowUp(cand, rec, cand.uid);
          state.statusMsg = "Undo complete — removed saved files for \"" + String(cand.proposedApaTitle || cand.title || "item").slice(0, 48) + "\" from " + (rec.leafName || "folder") + ".";
        } else {
          state.statusMsg = "Could not remove saved folder files: " + ((res && res.error) || "unknown error");
        }
      } finally {
        state.frontierUndoingUid = "";
        render();
      }
      return;
    }
    if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.undoImportedItem !== "function") return;
    state.frontierUndoingUid = cand.uid;
    render();
    try {
      const res = await z.LibrarySentinel.undoImportedItem(rec.itemID || rec.itemKey, rec.libraryID);
      if (res && res.ok) {
        state.frontierImportedByUid.delete(cand.uid);
        cand._importedReceipt = null;
        if (rec.itemKey) state.itemIdByKey.delete(String(rec.itemKey));
        revertSentinelImportAndAutoFollowUp(cand, rec, cand.uid);
        state.statusMsg = "Undo complete — moved \"" + String(cand.proposedApaTitle || cand.title || "item").slice(0, 48) + "\" to Zotero Trash.";
      } else {
        state.statusMsg = "Could not undo import: " + ((res && res.error) || "unknown error");
      }
    } catch (err) {
      state.statusMsg = "Could not undo import: " + String((err && err.message) || err);
    } finally {
      state.frontierUndoingUid = "";
      render();
    }
  }

  async function runFrontierBatchBroadcastImport(targets) {
    const list = (Array.isArray(targets) ? targets : []).filter(
      (c) => c && !c.existingItem && !state.frontierImportedByUid.has(c.uid)
    );
    if (!list.length) return;
    state.frontierBatchImporting = true;
    let importedCount = 0;
    let pdfCount = 0;
    const destSet = new Set();
    let lastDest = "_Frontier_Inbox";
    render();
    try {
      for (let i = 0; i < list.length; i++) {
        state.statusMsg = "Broadcasting import " + (i + 1) + " of " + list.length + " into Zotero…";
        render();
        const rec = await importSingleFrontierWork(list[i], true);
        if (rec) {
          importedCount += 1;
          if (rec.attachedPdf) pdfCount += 1;
          if (rec.collectionName) {
            lastDest = rec.collectionName;
            destSet.add(rec.collectionName);
          }
        }
      }
      const destPhrase = destSet.size > 1
        ? ("across " + destSet.size + " Zotero destinations")
        : ("into " + lastDest);
      state.statusMsg =
        "Broadcast " +
        importedCount +
        " discovered work(s) " +
        destPhrase +
        (pdfCount ? (" (" + pdfCount + " Open-Access PDF" + (pdfCount === 1 ? "" : "s") + " attached).") : ".");
    } finally {
      state.frontierBatchImporting = false;
      state.frontierImportingUid = "";
      render();
    }
  }

  async function importSelectedFrontierWorks() {
    const selected = state.frontierResults.filter(
      (c) => c && state.frontierSelectedUids.has(c.uid) && !c.existingItem && !state.frontierImportedByUid.has(c.uid)
    );
    await runFrontierBatchBroadcastImport(selected);
  }

  function copyStringSafeZls(str) {
    const val = String(str || "");
    if (!val) return false;
    try {
      const ch = Components?.classes?.["@mozilla.org/widget/clipboardhelper;1"]?.getService(Components.interfaces.nsIClipboardHelper);
      if (ch) {
        ch.copyString(val);
        return true;
      }
    } catch (_) {}
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(val);
        return true;
      }
    } catch (_) {}
    return false;
  }

  function openExternalUrlZls(url) {
    const u = String(url || "").trim();
    if (!/^https?:\/\//i.test(u)) return;
    const z = getZotero();
    try {
      if (z && typeof z.launchURL === "function") {
        z.launchURL(u);
        return;
      }
    } catch (_) {}
    try {
      window.open(u, "_blank", "noopener");
    } catch (_) {}
  }

  function getPgzRuntime() {
    const z = getZotero();
    return (
      (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) ||
      (typeof window !== "undefined" && window.AporiaPipelineGuideZotero) ||
      (z && z.AporiaPipelineGuideZotero) ||
      null
    );
  }

  function isZlsShareKitStaged(assetId) {
    if (!assetId) return false;
    try {
      const pgz = getPgzRuntime();
      if (!pgz || typeof pgz.getZoteroShareKitCartStore !== "function") return false;
      const st = pgz.getZoteroShareKitCartStore(window);
      return Boolean(st && Array.isArray(st.items) && st.items.some((x) => x && x.id === assetId));
    } catch (_) {
      return false;
    }
  }

  async function toggleZlsShareKitAsset(assetObj) {
    if (!assetObj || !assetObj.id) return;
    const z = getZotero();
    const pgz = getPgzRuntime();
    const stageFn = z && z.TaxonomyTriage && z.TaxonomyTriage.api && z.TaxonomyTriage.api.stageAssetsInShareKit;
    if (isZlsShareKitStaged(assetObj.id)) {
      if (pgz && typeof pgz.unstageZoteroShareKitAssets === "function") {
        pgz.unstageZoteroShareKitAssets(window, [assetObj.id], {});
      }
      state.statusMsg = "Removed \"" + (assetObj.title || assetObj.id) + "\" from 🛒 Colleague Share Kit.";
      render();
      return;
    }
    if ((!pgz || typeof pgz.stageZoteroShareKitAssets !== "function") && typeof stageFn !== "function") {
      state.statusMsg = "Share Kit Cart runtime unavailable.";
      render();
      return;
    }
    try {
      if (pgz && typeof pgz.stageZoteroShareKitAssets === "function") {
        await pgz.stageZoteroShareKitAssets(window, [assetObj], {
          stageId: "l0",
          sourceLabel: assetObj.sourceLabel || "Library Sentinel · Discovery",
          openShareTab: false,
        });
      } else {
        await stageFn([assetObj], { parentWin: window, openShareTab: false });
      }
      state.statusMsg = "🎁 Staged \"" + (assetObj.title || assetObj.id).slice(0, 52) + "\" in 🛒 Colleague Share Kit.";
      render();
      if (pgz && typeof pgz.pulseZoteroShareCartButtons === "function") {
        pgz.pulseZoteroShareCartButtons(window);
      }
    } catch (e) {
      state.statusMsg = "Could not stage Share Kit asset: " + String((e && e.message) || e);
      render();
    }
  }

  function buildFrontierWorkShareAsset(cand) {
    const title = cand.proposedApaTitle || cand.title || "Discovered Work";
    const lines = [
      "# " + title,
      "",
      "- **Authors:** " + (cand.authorsLabel || formatCandidateCreators(cand.creators) || "Unknown"),
      "- **Year:** " + (cand.publicationDate || cand.year || "n.d."),
      "- **Venue:** " + (cand.publicationTitle || cand.venue || "Preprint / Working Paper"),
      cand.doi ? ("- **DOI:** https://doi.org/" + cand.doi) : "",
      cand.oaPdfUrl ? ("- **Open-Access PDF:** " + cand.oaPdfUrl) : (cand.url ? ("- **URL:** " + cand.url) : ""),
      "- **Citations (OpenAlex):** " + (cand.citedByCount || 0),
      "",
      "## Abstract",
      "",
      cand.abstractText || "_No abstract indexed on OpenAlex._",
      "",
    ].filter(Boolean);
    const uidSlug = String(cand.openAlexId || cand.uid || cand.doi || "Brief").replace(/[^A-Za-z0-9_-]+/g, "_");
    return {
      id: "frontier_" + uidSlug,
      title: "Discovery Brief: " + title.slice(0, 64),
      fileName: "Discovery_" + uidSlug + ".md",
      ext: ".md",
      stageId: "l0",
      sourceLabel: "Library Sentinel · Discovery",
      content: lines.join("\n"),
      tags: ["#living-frontier"],
    };
  }

  function buildChaserAuditShareAsset() {
    const core = window.LibrarySentinelCore;
    const dateISO = new Date().toISOString().slice(0, 10);
    const srcLabel = String(state.chaserHarvestedLabel || state.chaserCitingTitle || "Bibliography Chaser").trim();
    const slug = srcLabel.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 28) || "Chaser";
    const md = core && typeof core.formatChaserAuditMD === "function"
      ? core.formatChaserAuditMD(state.chaserQueue, {
          source: srcLabel,
          sourceCitekey: state.chaserCitingItemKey || "",
          date: dateISO,
        })
      : "";
    return {
      id: "chaser_audit_" + dateISO + "_" + slug,
      title: "Bibliography Coverage & Harvester Report (" + srcLabel.slice(0, 44) + ")",
      fileName: "Bibliography_Harvester_Report_" + dateISO + ".md",
      ext: ".md",
      stageId: "l0",
      sourceLabel: "Library Sentinel · Citation Chaser",
      content: md,
      tags: ["#library-sentinel", "#citation-chaser"],
    };
  }

  function buildFrontierDigestShareAsset() {
    const dateISO = new Date().toISOString().slice(0, 10);
    const qLabel = String(state.frontierQuery || state.frontierCitesLabel || state.frontierReferencedByLabel || "Discovery").trim() || "Discovery";
    const slug = qLabel.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 28) || "Discovery";
    return {
      id: "frontier_digest_" + dateISO + "_" + slug,
      title: "Literature Discovery Digest (" + qLabel.slice(0, 48) + ")",
      fileName: "Literature_Discovery_Digest_" + dateISO + ".md",
      ext: ".md",
      stageId: "l0",
      sourceLabel: "Library Sentinel · Discovery",
      content: state.frontierMd || "",
      tags: ["#living-frontier"],
    };
  }

  async function saveFrontierNote() {
    const z = getZotero();
    if (!z || !state.frontierMd) return;
    try {
      const targetOpts = resolveFrontierTargetImportOpts();
      const note = new z.Item("note");
      note.libraryID = targetOpts.libraryID || z.Libraries.userLibraryID;
      const escaped = state.frontierMd.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      note.setNote("<h1>Literature Discovery Digest</h1><pre>" + escaped + "</pre>");
      note.addTag("#living-frontier");
      if (targetOpts.collectionID && typeof note.addToCollection === "function") {
        try { note.addToCollection(targetOpts.collectionID); } catch (_) {}
      }
      await note.saveTx();
      state.statusMsg = "Saved Literature Discovery Digest as a Zotero Standalone Note.";
      render();
    } catch (err) {
      state.statusMsg = "Could not save note: " + String((err && err.message) || err);
      render();
    }
  }

  function renderSentinelLogoBentoSvg(theme) {
    const isLight = theme === "light";
    const bg = isLight ? "#f8fafc" : "#0b101b";
    const stroke = isLight ? "#cbd5e1" : "#24324a";
    const cell = isLight ? "#ffffff" : "#111827";
    const muted = isLight ? "#64748b" : "#94a3b8";
    const gid = "zls-bento-grad-" + (isLight ? "light" : "dark");
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 46" width="76" height="46" role="img" aria-label="Library Sentinel Bento logo">',
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#059669"/></linearGradient></defs>',
      '<rect x="0.5" y="0.5" width="75" height="45" rx="10" fill="' + bg + '" stroke="' + stroke + '" stroke-width="1"/>',
      '<rect x="5" y="5" width="28" height="36" rx="7" fill="url(#' + gid + ')"/>',
      '<path d="M19 13 L27.5 16.2 V22.5 C27.5 27.8 23.9 31.4 19 33 C14.1 31.4 10.5 27.8 10.5 22.5 V16.2 Z" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linejoin="round"/>',
      '<path d="M15 22.8 L17.8 25.6 L23.2 19.8" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
      '<path d="M33 15.5 C36.5 15.5 36.5 11.5 40 11.5 M33 23 L40 23 M33 30.5 C36.5 30.5 36.5 34.5 40 34.5" fill="none" stroke="#14b8a6" stroke-width="1.25" stroke-linecap="round" opacity="0.86"/>',
      '<circle cx="36.2" cy="23" r="1.4" fill="#14b8a6"/>',
      '<rect x="40" y="5" width="31" height="10.5" rx="3.5" fill="' + cell + '" stroke="#14b8a6" stroke-opacity="0.58"/>',
      '<rect x="43.5" y="9" width="16.5" height="2.6" rx="1.3" fill="' + muted + '" opacity="0.72"/>',
      '<circle cx="65.8" cy="10.25" r="2.2" fill="#34d399"/>',
      '<rect x="40" y="17.75" width="31" height="10.5" rx="3.5" fill="' + cell + '" stroke="#fbbf24" stroke-opacity="0.58"/>',
      '<rect x="43.5" y="21.75" width="14.5" height="2.6" rx="1.3" fill="#fbbf24" opacity="0.8"/>',
      '<circle cx="65.8" cy="23" r="2.2" fill="#fbbf24"/>',
      '<rect x="40" y="30.5" width="31" height="10.5" rx="3.5" fill="' + cell + '" stroke="#38bdf8" stroke-opacity="0.58"/>',
      '<rect x="43.5" y="34.5" width="18" height="2.6" rx="1.3" fill="#38bdf8" opacity="0.75"/>',
      '<circle cx="65.8" cy="35.75" r="2.2" fill="#14b8a6"/>',
      "</svg>",
    ].join("");
  }

  function mountSentinelLogoBento(doc, host, theme) {
    if (typeof DOMParser === "function") {
      try {
        const parsed = new DOMParser().parseFromString(renderSentinelLogoBentoSvg(theme), "image/svg+xml");
        const svgRoot = parsed && parsed.documentElement;
        if (svgRoot && String(svgRoot.nodeName || "").toLowerCase() === "svg") {
          host.appendChild(doc.importNode(svgRoot, true));
          return;
        }
      } catch (_) {}
    }
    const logo = doc.createElementNS(XHTML_NS, "img");
    logo.setAttribute("src", "chrome://library-sentinel/content/icons/logo-bento.svg");
    logo.setAttribute("alt", "Library Sentinel");
    host.appendChild(logo);
  }

  function renderImportedReceiptStamp(doc, importedRec, includeLinkedRelation) {
    const isLocal = Boolean(importedRec && importedRec.isLocalFolder);
    const stamp = el(
      doc,
      "span",
      "zls-frontier-stamp is-owned " + (isLocal ? "is-local-folder-dest" : "is-zotero-dest-blue")
    );
    stamp.appendChild(el(doc, "span", "", isLocal ? "✓ SAVED → " : "✓ IMPORTED → "));
    const ico = el(doc, "span", "zls-stamp-dest-ico " + (isLocal ? "is-local-folder-dest" : "is-zotero-dest-blue"));
    ico.appendChild(createZlsDestSvgIcon(doc, "folder", 11));
    stamp.appendChild(ico);
    const destName = isLocal ? (importedRec.leafName || "Folder") : (importedRec.collectionName || "Zotero");
    const suffix =
      (importedRec && importedRec.attachedPdf ? " · PDF" : "") +
      (includeLinkedRelation && importedRec && importedRec.linkedRelation ? " · LINKED" : "");
    stamp.appendChild(el(doc, "span", "", " " + destName + suffix));
    return stamp;
  }

  function resolveUvSkimStudyContext() {
    const z = getZotero();
    const core = window.LibrarySentinelCore;
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    const studyObjectives = [];
    const studyKeywords = [];

    try {
      const ttApi = z && z.TaxonomyTriage && z.TaxonomyTriage.api;
      if (ttApi && typeof ttApi.getCommandCenterWorkspaceState === "function") {
        const ws = ttApi.getCommandCenterWorkspaceState() || {};
        if (Array.isArray(ws.objectives)) {
          for (let i = 0; i < ws.objectives.length; i++) {
            if (ws.objectives[i]) studyObjectives.push(ws.objectives[i]);
          }
        }
        if (Array.isArray(ws.keywords)) {
          for (let ki = 0; ki < ws.keywords.length; ki++) {
            if (ws.keywords[ki]) studyKeywords.push(String(ws.keywords[ki]));
          }
        }
        if (ws.activeStudyPackId && typeof ttApi.getUnifiedStudyPacks === "function") {
          const packs = ttApi.getUnifiedStudyPacks() || [];
          const hit = packs.find((p) => p && p.id === ws.activeStudyPackId);
          if (hit) {
            if (Array.isArray(hit.keywords)) {
              for (let pk = 0; pk < hit.keywords.length; pk++) {
                if (hit.keywords[pk]) studyKeywords.push(String(hit.keywords[pk]));
              }
            } else if (typeof hit.keywords === "string" && hit.keywords.trim()) {
              studyKeywords.push(hit.keywords.trim());
            }
          }
        }
      }
    } catch (_) {}

    try {
      if (sentApi && typeof sentApi.getActiveStudyFrontierSeeds === "function") {
        const seedInfo = sentApi.getActiveStudyFrontierSeeds() || {};
        const rawSeeds = Array.isArray(seedInfo.seeds) ? seedInfo.seeds : [];
        const prefs = readFrontierSeedPrefs(sentApi);
        const mergedRes =
          core && typeof core.mergeActiveFrontierSeeds === "function"
            ? core.mergeActiveFrontierSeeds(rawSeeds, prefs)
            : rawSeeds;
        const mergedSeeds = Array.isArray(mergedRes)
          ? mergedRes
          : (mergedRes && Array.isArray(mergedRes.visibleSeeds) ? mergedRes.visibleSeeds : rawSeeds);
        for (let si = 0; si < mergedSeeds.length; si++) {
          const sd = mergedSeeds[si];
          if (!sd) continue;
          studyObjectives.push({
            label: String(sd.label || ""),
            keywords: sd.query ? [String(sd.query)] : [],
            armed: true,
          });
        }
      }
    } catch (_) {}

    return { studyObjectives, studyKeywords, codebookCodes: resolveUvSkimCodebookCodes() };
  }

  function resolveUvSkimCodebookCodes() {
    const out = [];
    try {
      const z = getZotero();
      const qsApi = z && z.QualitativeStudio && (z.QualitativeStudio.api || z.QualitativeStudio);
      if (qsApi && typeof qsApi.getActiveCodebookCodes === "function") {
        const cds = qsApi.getActiveCodebookCodes();
        if (Array.isArray(cds)) out.push(...cds);
      } else if (qsApi && qsApi.activeProject && Array.isArray(qsApi.activeProject.codes)) {
        out.push(...qsApi.activeProject.codes);
      }
    } catch (_) {}
    return out;
  }

  function renderZlsUvSkimAbstractBox(doc, abstractText, cardAnchorId) {
    const core = window.LibrarySentinelCore;
    const pgz = getSharedGuideApi();
    const guideCore = getSharedGuideCore();
    const anchorId = String(cardAnchorId || "");
    pullUvStateFromPortableStore();
    const uvOn = Boolean(state.uvSkimEnabled);
    const well = el(
      doc,
      "div",
      "zls-frontier-abstract zls-abstract zls-uv-abstract-well" + (uvOn ? " is-uv-on" : " is-uv-off")
    );
    well.setAttribute("data-theme", state.theme);
    if (pgz && typeof pgz.applyZoteroUvLensCssVars === "function") {
      pgz.applyZoteroUvLensCssVars(well, typeof window !== "undefined" ? window : null, state.theme === "light");
    }

    const hasSuiteUvCore = Boolean(
      guideCore &&
      typeof guideCore.extractSuiteUvSkimTerms === "function" &&
      typeof guideCore.segmentTextForUvSkim === "function"
    );
    const hasLegacyUvCore = Boolean(
      core &&
      typeof core.extractUvSkimTerms === "function" &&
      typeof core.segmentAbstractForUvSkim === "function"
    );
    if (!hasSuiteUvCore && !hasLegacyUvCore) {
      well.textContent = String(abstractText || "");
      return well;
    }

    const rerenderAnchored = () => {
      if (anchorId) state._pendingScrollAnchorId = anchorId;
      render();
    };

    const { studyObjectives, studyKeywords, codebookCodes } = resolveUvSkimStudyContext();
    const rawTag = String(state.frontierStudyTag || "").trim();
    const normTag = /^#+/.test(rawTag) ? rawTag.replace(/^#+/, "").replace(/[-_]+/g, " ").trim() : rawTag;
    const seedLabel = [
      state.frontierExecutedMeta && state.frontierExecutedMeta.seedLabel ? String(state.frontierExecutedMeta.seedLabel) : "",
      normTag,
    ].filter(Boolean).join(", ");
    const snowballTitle =
      state.frontierCitesLabel ||
      state.frontierReferencedByLabel ||
      state.chaserHarvestedLabel ||
      state.chaserCitingTitle ||
      "";

    const extracted = hasSuiteUvCore
      ? guideCore.extractSuiteUvSkimTerms({
          queryText: state.frontierQuery,
          seedLabel,
          localFilter: state.tab === "chaser" ? state.chaserLocalFilter : state.frontierLocalFilter,
          snowballTitle,
          customTerms: state.uvSkimCustomTerms,
          studyObjectives,
          studyKeywords,
          codebookCodes,
          dismissedAutoIds: state.uvSkimDismissedIds,
          mutedTermIds: state.uvSkimMutedIds,
          termEdits: state.uvSkimTermEdits,
        })
      : core.extractUvSkimTerms({
          queryText: state.frontierQuery,
          seedLabel,
          localFilter: state.tab === "chaser" ? state.chaserLocalFilter : state.frontierLocalFilter,
          snowballTitle,
          customTerms: state.uvSkimCustomTerms,
          studyObjectives,
          studyKeywords,
          dismissedAutoIds: state.uvSkimDismissedIds,
          mutedTermIds: state.uvSkimMutedIds,
          termEdits: state.uvSkimTermEdits,
        });

    const segRes = hasSuiteUvCore
      ? guideCore.segmentTextForUvSkim(abstractText, {
          uvEnabled: uvOn,
          channels: state.uvSkimChannels,
          terms: extracted.terms,
          mode: "abstract",
        })
      : core.segmentAbstractForUvSkim(abstractText, {
          uvEnabled: uvOn,
          channels: state.uvSkimChannels,
          terms: extracted.terms,
        });

    let fallbackImradCount = 0;
    if (!hasSuiteUvCore && Array.isArray(segRes.segments)) {
      for (let i = 0; i < segRes.segments.length; i++) {
        if (segRes.segments[i] && segRes.segments[i].kind === "imrad") fallbackImradCount++;
      }
    }

    const prose = el(doc, "div", "zls-uv-abstract-prose" + (uvOn ? " is-uv-on" : " is-uv-off"));
    const segs = Array.isArray(segRes.segments) && segRes.segments.length
      ? segRes.segments
      : [{ text: String(abstractText || ""), kind: "plain" }];
    const imradAllowed = state.uvSkimChannels.imrad !== false;
    for (let si = 0; si < segs.length; si++) {
      const seg = segs[si];
      if (!seg || !seg.text) continue;
      if (!uvOn || seg.kind === "plain" || (seg.kind === "imrad" && !imradAllowed)) {
        prose.appendChild(el(doc, "span", "zls-uv-plain", seg.text));
      } else {
        if (seg.kind === "imrad" && si > 0) {
          const prevTxt = String((segs[si - 1] && segs[si - 1].text) || "");
          if (prevTxt && !/\n\s*$/.test(prevTxt)) {
            prose.appendChild(el(doc, "span", "zls-uv-imrad-sep", /\s$/.test(prevTxt) ? "· " : " · "));
          }
        }
        const tok = el(doc, "span", "zls-uv-tok is-uv-" + seg.kind, seg.text);
        if (seg.termId) tok.setAttribute("data-uv-term-id", seg.termId);
        prose.appendChild(tok);
      }
    }
    well.appendChild(prose);

    // Bottom-of-Abstract Interactive UV Skim Tray
    const tray = el(doc, "div", "zls-uv-skim-tray" + (uvOn ? " is-uv-on" : " is-uv-off"));

    const uvRocker = el(doc, "button", "zls-uv-rocker" + (uvOn ? " is-on" : " is-off"));
    uvRocker.setAttribute("type", "button");
    uvRocker.setAttribute("aria-pressed", uvOn ? "true" : "false");
    uvRocker.setAttribute("title", "Toggle UV Skim fluorescent letter-only abstract illumination");
    uvRocker.appendChild(el(doc, "span", "zls-uv-rocker-led" + (uvOn ? " is-on" : ""), uvOn ? "●" : "○"));
    uvRocker.appendChild(el(doc, "span", "zls-uv-rocker-lbl", " UV"));
    uvRocker.appendChild(el(doc, "span", "zls-uv-rocker-sep", " | "));
    uvRocker.appendChild(el(doc, "span", "zls-uv-rocker-state", uvOn ? "ON" : "OFF"));
    uvRocker.addEventListener("click", () => {
      state.uvSkimEnabled = !state.uvSkimEnabled;
      pushUvStateToPortableStore();
      rerenderAnchored();
    });
    tray.appendChild(uvRocker);

    const chSpecs = [
      { id: "query", label: "Query", count: Number((segRes.channelCounts && segRes.channelCounts.query) || 0) },
      { id: "study", label: "Study", count: Number((segRes.channelCounts && segRes.channelCounts.study) || 0) },
      { id: "methods", label: "Methods & N=", count: Number((segRes.channelCounts && segRes.channelCounts.methods) || 0) },
      {
        id: "imrad",
        label: "Landmarks",
        count: Number(
          segRes.channelCounts && segRes.channelCounts.imrad != null
            ? segRes.channelCounts.imrad
            : fallbackImradCount
        ),
      },
    ];
    for (let ci = 0; ci < chSpecs.length; ci++) {
      const ch = chSpecs[ci];
      const chOn = state.uvSkimChannels[ch.id] !== false;
      const chBtn = el(
        doc,
        "button",
        "zls-uv-chan-btn is-chan-" + ch.id + (chOn && uvOn ? " is-on" : " is-off"),
        (chOn ? "● " : "○ ") + ch.label + " · " + ch.count
      );
      chBtn.setAttribute("type", "button");
      chBtn.setAttribute("data-uv-channel", ch.id);
      chBtn.setAttribute("aria-pressed", chOn ? "true" : "false");
      chBtn.setAttribute("title", (chOn ? "Mute " : "Enable ") + ch.label + " UV channel");
      chBtn.addEventListener("click", () => {
        state.uvSkimChannels[ch.id] = !chOn;
        if (state.uvSkimChannels[ch.id] && !state.uvSkimEnabled) {
          state.uvSkimEnabled = true;
        }
        pushUvStateToPortableStore();
        rerenderAnchored();
      });
      tray.appendChild(chBtn);
    }

    const colorsBtn = el(
      doc,
      "button",
      "zls-uv-colors-btn" + (state.uvSkimColorStudioOpen ? " is-active" : ""),
      "🎨 Colors"
    );
    colorsBtn.setAttribute("type", "button");
    colorsBtn.setAttribute("aria-expanded", state.uvSkimColorStudioOpen ? "true" : "false");
    colorsBtn.setAttribute("title", "Personalize portable UV Skim channel colors & unlit prose contrast");
    colorsBtn.addEventListener("click", () => {
      state.uvSkimColorStudioOpen = !state.uvSkimColorStudioOpen;
      rerenderAnchored();
    });
    tray.appendChild(colorsBtn);

    const termsList = Array.isArray(extracted.terms) ? extracted.terms : [];
    for (let ti = 0; ti < termsList.length; ti++) {
      const term = termsList[ti];
      const hits = Number((segRes.termCounts && segRes.termCounts[term.id]) || 0);
      const editKey = anchorId + "::" + term.id;

      if (state.uvSkimEditingKey === editKey) {
        const editWrap = el(doc, "span", "zls-uv-inline-form is-edit");
        const editInp = el(doc, "input", "zls-input zls-uv-inline-input");
        editInp.setAttribute("type", "text");
        editInp.setAttribute("data-uv-edit-input", "true");
        editInp.setAttribute("data-uv-term-id", term.id);
        editInp.value = state.uvSkimEditDraft;
        editInp.addEventListener("input", () => { state.uvSkimEditDraft = editInp.value; });

        const commitEdit = () => {
          const cleanNext = String(editInp.value !== undefined ? editInp.value : state.uvSkimEditDraft)
            .replace(/\s+/g, " ")
            .trim();
          state.uvSkimEditingKey = "";
          state.uvSkimEditDraft = "";
          if (cleanNext) {
            if (term.isCustom) {
              const targetOrig = String(term.originalLabel || term.label || "").trim().toLowerCase();
              let updated = false;
              state.uvSkimCustomTerms = (state.uvSkimCustomTerms || []).map((ct) => {
                const ctLbl = typeof ct === "string" ? ct : (ct && ct.label) || "";
                if (!updated && ctLbl.trim().toLowerCase() === targetOrig) {
                  updated = true;
                  return typeof ct === "string" ? cleanNext : Object.assign({}, ct, { label: cleanNext });
                }
                return ct;
              });
              state.uvSkimMutedIds.delete(term.id);
            } else if (cleanNext.toLowerCase() === String(term.originalLabel || "").toLowerCase()) {
              state.uvSkimTermEdits.delete(term.id);
            } else {
              state.uvSkimTermEdits.set(term.id, cleanNext);
            }
            pushUvStateToPortableStore();
          }
          rerenderAnchored();
        };
        const cancelEdit = () => {
          state.uvSkimEditingKey = "";
          state.uvSkimEditDraft = "";
          rerenderAnchored();
        };
        editInp.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            commitEdit();
          } else if (ev.key === "Escape") {
            ev.preventDefault();
            ev.stopPropagation();
            cancelEdit();
          }
        });
        editWrap.appendChild(editInp);

        const okBtn = el(doc, "button", "zls-uv-chip-act is-save", "✓");
        okBtn.setAttribute("type", "button");
        okBtn.setAttribute("title", "Save term edit (Enter)");
        okBtn.addEventListener("click", commitEdit);
        editWrap.appendChild(okBtn);

        const cxBtn = el(doc, "button", "zls-uv-chip-act is-cancel", "✕");
        cxBtn.setAttribute("type", "button");
        cxBtn.setAttribute("title", "Cancel edit (Esc)");
        cxBtn.addEventListener("click", cancelEdit);
        editWrap.appendChild(cxBtn);

        tray.appendChild(editWrap);
        setTimeout(() => { try { editInp.focus(); } catch (_) {} }, 10);
        continue;
      }

      const chipTone =
        " is-chan-" + (term.channel === "study" ? "study" : "query") +
        (term.muted ? " is-muted" : (hits > 0 && uvOn ? " is-lit" : " is-zero")) +
        (term.isCustom ? " is-custom" : "") +
        (term.isEdited ? " is-edited" : "");
      const chip = el(doc, "span", "zls-uv-term-chip" + chipTone);
      chip.setAttribute("data-uv-term-id", term.id);

      const startInlineEdit = (ev) => {
        if (ev) ev.stopPropagation();
        state.uvSkimEditingKey = editKey;
        state.uvSkimAddingForKey = "";
        state.uvSkimEditDraft = term.label;
        rerenderAnchored();
      };

      const togBtn = el(doc, "button", "zls-uv-term-toggle");
      togBtn.setAttribute("type", "button");
      togBtn.setAttribute("aria-pressed", term.muted ? "false" : "true");
      togBtn.setAttribute(
        "title",
        (term.muted ? "Unmute" : "Mute") + " \"" + term.label + "\" (double-click or click ✎ to edit)"
      );
      togBtn.appendChild(el(doc, "span", "zls-uv-term-dot", term.muted ? "○" : "●"));
      togBtn.appendChild(el(doc, "span", "zls-uv-term-lbl", " " + term.label + " · " + hits));
      togBtn.addEventListener("click", () => {
        if (term.muted) {
          state.uvSkimMutedIds.delete(term.id);
          state.uvSkimMutedIds.delete(term.normalized);
        } else {
          state.uvSkimMutedIds.add(term.id);
        }
        pushUvStateToPortableStore();
        rerenderAnchored();
      });
      togBtn.addEventListener("dblclick", startInlineEdit);
      chip.appendChild(togBtn);

      const edBtn = el(doc, "button", "zls-uv-term-edit", "✎");
      edBtn.setAttribute("type", "button");
      edBtn.setAttribute("title", "Edit UV term \"" + term.label + "\"");
      edBtn.addEventListener("click", startInlineEdit);
      chip.appendChild(edBtn);

      const rmBtn = el(doc, "button", "zls-uv-term-dismiss", "×");
      rmBtn.setAttribute("type", "button");
      rmBtn.setAttribute("title", term.isCustom ? ("Remove \"" + term.label + "\"") : ("Dismiss \"" + term.label + "\""));
      rmBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (term.isCustom) {
          const targetOrig = String(term.originalLabel || term.label || "").trim().toLowerCase();
          state.uvSkimCustomTerms = (state.uvSkimCustomTerms || []).filter((ct) => {
            const ctLbl = typeof ct === "string" ? ct : (ct && ct.label) || "";
            return ctLbl.trim().toLowerCase() !== targetOrig;
          });
        } else {
          state.uvSkimDismissedIds.add(term.id);
        }
        state.uvSkimMutedIds.delete(term.id);
        state.uvSkimTermEdits.delete(term.id);
        pushUvStateToPortableStore();
        rerenderAnchored();
      });
      chip.appendChild(rmBtn);
      tray.appendChild(chip);
    }

    const addKey = anchorId || "__uv_add__";
    if (state.uvSkimAddingForKey === addKey) {
      const addWrap = el(doc, "span", "zls-uv-inline-form is-add");
      const addInp = el(doc, "input", "zls-input zls-uv-inline-input");
      addInp.setAttribute("type", "text");
      addInp.setAttribute("data-uv-add-input", "true");
      addInp.setAttribute("placeholder", "Term or phrase + Enter…");
      addInp.value = state.uvSkimEditDraft;
      addInp.addEventListener("input", () => { state.uvSkimEditDraft = addInp.value; });

      const commitAdd = () => {
        const rawDraft = String(addInp.value !== undefined ? addInp.value : state.uvSkimEditDraft);
        const tokens = rawDraft
          .split(",")
          .map((s) => s.replace(/\s+/g, " ").trim())
          .filter((s) => s.length >= 2);
        state.uvSkimAddingForKey = "";
        state.uvSkimEditDraft = "";
        if (tokens.length) {
          const existingLower = new Set(
            (state.uvSkimCustomTerms || []).map((ct) =>
              String(typeof ct === "string" ? ct : (ct && ct.label) || "").trim().toLowerCase()
            )
          );
          for (let k = 0; k < tokens.length; k++) {
            const low = tokens[k].toLowerCase();
            if (!existingLower.has(low)) {
              existingLower.add(low);
              state.uvSkimCustomTerms.push(tokens[k]);
            }
          }
          state.uvSkimEnabled = true;
          pushUvStateToPortableStore();
        }
        rerenderAnchored();
      };
      const cancelAdd = () => {
        state.uvSkimAddingForKey = "";
        state.uvSkimEditDraft = "";
        rerenderAnchored();
      };
      addInp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          commitAdd();
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          cancelAdd();
        }
      });
      addWrap.appendChild(addInp);

      const addOkBtn = el(doc, "button", "zls-uv-chip-act is-save", "✓");
      addOkBtn.setAttribute("type", "button");
      addOkBtn.setAttribute("title", "Add UV term (Enter)");
      addOkBtn.addEventListener("click", commitAdd);
      addWrap.appendChild(addOkBtn);

      const addCxBtn = el(doc, "button", "zls-uv-chip-act is-cancel", "✕");
      addCxBtn.setAttribute("type", "button");
      addCxBtn.setAttribute("title", "Cancel (Esc)");
      addCxBtn.addEventListener("click", cancelAdd);
      addWrap.appendChild(addCxBtn);

      tray.appendChild(addWrap);
      setTimeout(() => { try { addInp.focus(); } catch (_) {} }, 10);
    } else {
      const addTermBtn = el(doc, "button", "zls-uv-add-term-btn", "+ Term");
      addTermBtn.setAttribute("type", "button");
      addTermBtn.setAttribute("title", "Add a custom UV Skim concept or phrase");
      addTermBtn.addEventListener("click", () => {
        state.uvSkimAddingForKey = addKey;
        state.uvSkimEditingKey = "";
        state.uvSkimEditDraft = "";
        rerenderAnchored();
      });
      tray.appendChild(addTermBtn);
    }

    const hasUvMods =
      state.uvSkimMutedIds.size > 0 ||
      state.uvSkimTermEdits.size > 0 ||
      state.uvSkimDismissedIds.size > 0 ||
      Boolean(extracted.hasDismissedAutoTerms);
    if (hasUvMods) {
      const restoreBtn = el(doc, "button", "zls-uv-restore-btn", "↺");
      restoreBtn.setAttribute("type", "button");
      restoreBtn.setAttribute("title", "Restore muted, edited, or dismissed UV Skim terms");
      restoreBtn.addEventListener("click", () => {
        state.uvSkimMutedIds.clear();
        state.uvSkimDismissedIds.clear();
        state.uvSkimTermEdits.clear();
        state.uvSkimEditingKey = "";
        state.uvSkimEditDraft = "";
        pushUvStateToPortableStore();
        rerenderAnchored();
      });
      tray.appendChild(restoreBtn);
    }

    well.appendChild(tray);
    if (state.uvSkimColorStudioOpen && pgz && typeof pgz.renderZoteroUvColorStudioPanel === "function") {
      pgz.renderZoteroUvColorStudioPanel(doc, well, typeof window !== "undefined" ? window : null, {
        onChanged: () => {
          pullUvStateFromPortableStore();
          rerenderAnchored();
        },
      });
    }
    return well;
  }

  let _sessionSaveTimer = null;
  let _bootHydrationPending = false;

  function buildSentinelSessionEnvelope() {
    const core = window.LibrarySentinelCore;
    if (!core || typeof core.serializeSentinelWorkingSession !== "function") return null;
    const nowIso = new Date().toISOString();
    const prunedSnaps = typeof core.pruneSentinelSessionSnapshots === "function"
      ? core.pruneSentinelSessionSnapshots(state.sessionSnapshots || [], 15)
      : (Array.isArray(state.sessionSnapshots) ? state.sessionSnapshots.slice(0, 15) : []);
    state.sessionSnapshots = prunedSnaps;
    return {
      schema: core.SENTINEL_SESSION_SCHEMA || "aporia-sentinel-session-v1",
      updatedAtISO: nowIso,
      working: core.serializeSentinelWorkingSession(state, { activeTab: state.tab, savedAtISO: nowIso, maxQueue: 500 }),
      snapshots: prunedSnaps,
    };
  }

  async function flushSentinelSessionSaveNow() {
    if (_sessionSaveTimer) {
      clearTimeout(_sessionSaveTimer);
      _sessionSaveTimer = null;
    }
    if (state._hydratingSession) return null;
    const core = window.LibrarySentinelCore;
    if (
      _bootHydrationPending &&
      !(core && typeof core.hasMeaningfulSentinelSession === "function" && core.hasMeaningfulSentinelSession(state)) &&
      (!Array.isArray(state.sessionSnapshots) || state.sessionSnapshots.length === 0)
    ) {
      return null;
    }
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    if (!sentApi || typeof sentApi.writePersistedSentinelSession !== "function") return null;
    const env = buildSentinelSessionEnvelope();
    if (!env) return null;
    try {
      return await sentApi.writePersistedSentinelSession(env);
    } catch (_) {
      return null;
    }
  }

  function scheduleSentinelSessionSave() {
    if (state._hydratingSession) return;
    const core = window.LibrarySentinelCore;
    if (
      _bootHydrationPending &&
      !(core && typeof core.hasMeaningfulSentinelSession === "function" && core.hasMeaningfulSentinelSession(state)) &&
      (!Array.isArray(state.sessionSnapshots) || state.sessionSnapshots.length === 0)
    ) {
      return;
    }
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    if (!sentApi || typeof sentApi.writePersistedSentinelSession !== "function") return;
    if (_sessionSaveTimer) clearTimeout(_sessionSaveTimer);
    _sessionSaveTimer = setTimeout(() => {
      _sessionSaveTimer = null;
      void flushSentinelSessionSaveNow();
    }, 350);
  }

  function applyHydratedWorkingSessionToState(hydrated, opts) {
    if (!hydrated || typeof hydrated !== "object") return;
    const o = opts && typeof opts === "object" ? opts : {};
    if (!o.preserveExplicitTab) {
      const mappedTab = hydrated.activeTab === "openalex" ? "frontier" : hydrated.activeTab;
      if (mappedTab === "frontier" || mappedTab === "chaser" || mappedTab === "hygiene") {
        state.tab = mappedTab;
      }
    }
    if (hydrated.category && !o.preserveExplicitChannel) {
      state.hygieneChannel = normalizeSentinelHygieneChannel(hydrated.category);
    }
    if (hydrated.hygieneScopeDestId && hydrated.hygieneScopeDestId !== "all") {
      state.scopeDestId = hydrated.hygieneScopeDestId;
    }

    state.frontierQuery = hydrated.frontierQuery;
    state.frontierStudyTag = hydrated.frontierStudyTag;
    state.frontierDays = hydrated.frontierDays;
    state.frontierSort = hydrated.frontierSort;
    state.frontierPeerReviewedOnly = hydrated.frontierPeerReviewedOnly;
    state.frontierOaOnly = hydrated.frontierOaOnly;
    state.frontierHideOwned = hydrated.frontierHideOwned;
    state.frontierLens = hydrated.frontierLens;
    state.frontierLocalFilter = hydrated.frontierLocalFilter;
    state.frontierActiveDrawer = hydrated.frontierActiveDrawer;
    state.frontierSnowballPaper = hydrated.frontierSnowballPaper;
    state.frontierSelectedPaper = hydrated.frontierSnowballPaper;
    state.frontierPaperCleared = hydrated.frontierSnowballCleared;
    state.frontierSnowballCleared = hydrated.frontierSnowballCleared;
    state.frontierCitesWorkId = hydrated.frontierCitesWorkId;
    state.frontierCitesLabel = hydrated.frontierCitesLabel;
    state.frontierCitesExpectedCount = hydrated.frontierCitesExpectedCount;
    state.frontierReferencedByWorkId = hydrated.frontierReferencedByWorkId;
    state.frontierReferencedByLabel = hydrated.frontierReferencedByLabel;
    state.frontierResults = Array.isArray(hydrated.frontierResults) ? hydrated.frontierResults.slice() : [];
    state.frontierPage = hydrated.frontierPage;
    state.frontierTotalCount = hydrated.frontierTotalCount;
    state.frontierHasMore = hydrated.frontierHasMore;
    state.frontierRawLoadedCount = state.frontierResults.length;
    state.frontierExecutedMeta = hydrated.frontierExecutedMeta;
    state.frontierActiveSnapshot = hydrated.frontierActiveSnapshot;
    state.frontierHistoryStack = Array.isArray(hydrated.frontierHistoryStack) ? hydrated.frontierHistoryStack.slice() : [];
    state.frontierExecutedParams =
      state.frontierResults.length > 0 || state.frontierQuery || state.frontierCitesWorkId || state.frontierReferencedByWorkId
        ? {
            query: state.frontierQuery,
            days: state.frontierDays,
            sort: state.frontierSort,
            peerReviewedOnly: state.frontierPeerReviewedOnly,
            oaOnly: state.frontierOaOnly,
            citesWorkId: state.frontierCitesWorkId,
            citesLabel: state.frontierCitesLabel,
            citesExpectedCount: state.frontierCitesExpectedCount,
            referencedByWorkId: state.frontierReferencedByWorkId,
            referencedByLabel: state.frontierReferencedByLabel,
            snowballPaper: state.frontierSnowballPaper,
            studyTag: state.frontierStudyTag,
          }
        : null;
    state.frontierDestId = hydrated.frontierDestId;
    state.frontierApplyApa7 = hydrated.frontierApplyApa7;
    state.frontierAttachOaPdf = hydrated.frontierAttachOaPdf;
    state.frontierMd = hydrated.frontierMd;
    state.frontierShowRawMd = hydrated.frontierShowRawMd;
    state.frontierSelectedUids = hydrated.frontierSelectedUids;
    state.frontierExpandedAbstracts = hydrated.frontierExpandedAbstracts;
    state.frontierItemDestOverrides = hydrated.frontierItemDestOverrides;
    state.frontierItemTagOverrides = hydrated.frontierItemTagOverrides;
    state.frontierLoading = false;
    state.frontierLoadingMore = false;
    state.frontierBatchImporting = false;

    state.chaserInput = hydrated.chaserInput;
    state.chaserText = hydrated.chaserText;
    state.chaserQueue = Array.isArray(hydrated.chaserQueue) ? hydrated.chaserQueue.slice() : [];
    state.chaserSourceKind = hydrated.chaserSourceKind;
    state.chaserHarvestedSource = hydrated.chaserHarvestedSource;
    state.chaserHarvestedLabel = hydrated.chaserHarvestedLabel;
    state.chaserHarvestMeta = hydrated.chaserHarvestMeta;
    state.chaserSelectedSource = hydrated.chaserSelectedSource;
    state.chaserSelectedPaper = hydrated.chaserSelectedPaper;
    state.chaserSourceCleared = hydrated.chaserSourceCleared;
    state.chaserPaperCleared = hydrated.chaserPaperCleared;
    state.chaserLocalFilePath = hydrated.chaserLocalFilePath;
    state.chaserCitedInTextTotal = hydrated.chaserCitedInTextTotal;
    state.chaserCitingItem = hydrated.chaserCitingItem;
    state.chaserCitingItemID = hydrated.chaserCitingItemID;
    state.chaserCitingItemKey = hydrated.chaserCitingItemKey;
    state.chaserCitingTitle = hydrated.chaserCitingTitle;
    state.chaserLinkDcRelation = hydrated.chaserLinkDcRelation;
    state.chaserAttachOaPdf = hydrated.chaserAttachOaPdf;
    state.chaserApplyApa7 = hydrated.chaserApplyApa7;
    state.chaserDestId = hydrated.chaserDestId;
    state.chaserSort = hydrated.chaserSort;
    state.chaserLens = hydrated.chaserLens;
    state.chaserHideOwned = hydrated.chaserHideOwned;
    state.chaserLocalFilter = hydrated.chaserLocalFilter;
    state.chaserActiveDrawer = hydrated.chaserActiveDrawer;
    state.chaserSelectedIds = hydrated.chaserSelectedIds;
    state.chaserExpandedAbstracts = hydrated.chaserExpandedAbstracts;
    state.chaserItemDestOverrides = hydrated.chaserItemDestOverrides;
    state.chaserItemTagOverrides = hydrated.chaserItemTagOverrides;
    state.chaserHarvesting = false;
    state.chaserBatchVerifying = false;
    state.chaserBatchImporting = false;
    state.chaserVerifyingId = "";
    state.chaserImportingId = "";
    state.chaserError = "";

    state.globalImportTags = Array.isArray(hydrated.globalImportTags) ? hydrated.globalImportTags.slice() : [];
    const pgzForHydrate = getSharedGuideApi();
    const portableStore =
      pgzForHydrate && typeof pgzForHydrate.getZoteroUvLensStore === "function"
        ? pgzForHydrate.getZoteroUvLensStore(typeof window !== "undefined" ? window : null)
        : null;
    if (portableStore && portableStore.lastWrittenJson && !o.fromSnapshotRestore) {
      pullUvStateFromPortableStore();
    } else {
      state.uvSkimEnabled = hydrated.uvSkimEnabled;
      state.uvSkimChannels = Object.assign(
        { query: true, study: true, methods: true, imrad: true },
        hydrated.uvSkimChannels || {}
      );
      state.uvSkimCustomTerms = Array.isArray(hydrated.uvSkimCustomTerms) ? hydrated.uvSkimCustomTerms.slice() : [];
      state.uvSkimMutedIds = hydrated.uvSkimMutedIds;
      state.uvSkimDismissedIds = hydrated.uvSkimDismissedIds;
      state.uvSkimTermEdits = hydrated.uvSkimTermEdits;
      if (portableStore) {
        pushUvStateToPortableStore();
      }
    }
    state.uvSkimAddingForKey = "";
    state.uvSkimEditingKey = "";
    state.uvSkimEditDraft = "";

    const coreForHydrate = window.LibrarySentinelCore;
    state.activeSessionLedger =
      coreForHydrate && typeof coreForHydrate.sanitizeSentinelSessionLedger === "function"
        ? coreForHydrate.sanitizeSentinelSessionLedger(hydrated.activeSessionLedger)
        : hydrated.activeSessionLedger || state.activeSessionLedger;
    state.archivedSessionLedgers = Array.isArray(hydrated.archivedSessionLedgers)
      ? hydrated.archivedSessionLedgers.slice()
      : [];
    state.followUpQueue = Array.isArray(hydrated.followUpQueue) ? hydrated.followUpQueue.slice() : [];
    state.skippedWorks = Array.isArray(hydrated.skippedWorks) ? hydrated.skippedWorks.slice() : [];
    state.hideSkippedWorks = hydrated.hideSkippedWorks !== false;
    state.autoQueueMissingPdfImports = hydrated.autoQueueMissingPdfImports !== false;
    if (hydrated.institutionalProxyPrefix) {
      setSentinelProxyPrefix(hydrated.institutionalProxyPrefix, false);
    } else {
      pullProxyPrefIntoStateIfEmpty();
    }

    const folderCandidates = [
      state.frontierDestId,
      state.chaserDestId,
      ...Array.from(state.frontierItemDestOverrides.values()),
      ...Array.from(state.chaserItemDestOverrides.values()),
    ];
    for (let fi = 0; fi < folderCandidates.length; fi++) {
      const fdId = String(folderCandidates[fi] || "");
      if (fdId.startsWith("folder::") && !state.localFolderDests.has(fdId)) {
        const fdObj = buildLocalFolderDestObject(fdId);
        if (fdObj) state.localFolderDests.set(fdId, fdObj);
      }
    }
  }

  function recordExternalChaserTextTrailIfNeeded() {
    if (!state._pendingExternalChaserTrail) return false;
    state._pendingExternalChaserTrail = false;
    const core = window.LibrarySentinelCore;
    if (!core || typeof core.recordSessionTrailEvent !== "function" || !state.chaserQueue.length) {
      return false;
    }
    const citeLbl = String(state.chaserCitingTitle || "").trim();
    const trailLbl = citeLbl
      ? ("Chased Selection — " + citeLbl.slice(0, 56) + " (" + state.chaserQueue.length + " refs)")
      : ("Chased Bibliography (" + state.chaserQueue.length + " refs)");
    state.activeSessionLedger = core.recordSessionTrailEvent(ensureActiveSessionLedger(), {
      kind: "paste-chaser",
      label: trailLbl,
      filtersLabel: "External Handoff ($0.00 Offline Parse)",
      items: state.chaserQueue,
      resultCount: state.chaserQueue.length,
    });
    return true;
  }

  async function hydratePersistedSessionOnBoot(rawArgs) {
    const a = rawArgs && typeof rawArgs === "object" ? rawArgs : {};
    const core = window.LibrarySentinelCore;
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    if (!core || !sentApi || typeof sentApi.readPersistedSentinelSession !== "function") {
      _bootHydrationPending = false;
      if (recordExternalChaserTextTrailIfNeeded()) {
        state._hydratingSession = true;
        try { render(); } finally { state._hydratingSession = false; }
      }
      return false;
    }
    _bootHydrationPending = true;
    try {
      const parsed = await sentApi.readPersistedSentinelSession();
      _bootHydrationPending = false;
      if (!parsed || typeof parsed !== "object") {
        if (recordExternalChaserTextTrailIfNeeded()) {
          state._hydratingSession = true;
          try { render(); } finally { state._hydratingSession = false; }
          scheduleSentinelSessionSave();
        }
        return false;
      }

      let didMutate = false;
      if (Array.isArray(parsed.snapshots) && parsed.snapshots.length) {
        const seenIds = new Set((state.sessionSnapshots || []).map((s) => s && s.id).filter(Boolean));
        const combined = (state.sessionSnapshots || []).slice();
        for (let si = 0; si < parsed.snapshots.length; si++) {
          const ps = parsed.snapshots[si];
          if (ps && ps.id && !seenIds.has(ps.id)) {
            seenIds.add(ps.id);
            combined.push(ps);
          }
        }
        state.sessionSnapshots = typeof core.pruneSentinelSessionSnapshots === "function"
          ? core.pruneSentinelSessionSnapshots(combined, 15)
          : combined.slice(0, 15);
        didMutate = true;
      }

      const hasExplicitOverride = Boolean(
        a.frontierQuery !== undefined ||
        a.chaserText !== undefined ||
        a.autoHarvestItemID ||
        a.snowballItem
      );
      const alreadyStartedInSession = Boolean(
        (Array.isArray(state.frontierResults) && state.frontierResults.length > 0) ||
        (Array.isArray(state.frontierHistoryStack) && state.frontierHistoryStack.length > 0) ||
        (Array.isArray(state.chaserQueue) && state.chaserQueue.length > 0) ||
        String(state.frontierQuery || "").trim() ||
        String(state.chaserInput || state.chaserText || "").trim()
      );

      if (!hasExplicitOverride && !alreadyStartedInSession && parsed.working && typeof core.hydrateSentinelWorkingSession === "function") {
        const hydrated = core.hydrateSentinelWorkingSession(parsed.working);
        if (hydrated) {
          state._hydratingSession = true;
          try {
            applyHydratedWorkingSessionToState(hydrated, {
              preserveExplicitTab: Boolean(a.tab !== undefined || a.initialTab !== undefined),
              preserveExplicitChannel: Boolean(a.channel !== undefined || a.hygieneChannel !== undefined),
            });
            render();
          } finally {
            state._hydratingSession = false;
          }
          if (state._pendingOpenFollowUpModal) {
            state._pendingOpenFollowUpModal = false;
            openSentinelFollowUpQueueModal();
          }
          if (state.tab === "hygiene" && !state.report && !state.scanning && !state.demoMode) {
            void runScan();
          }
          return true;
        }
      } else if (parsed.working && typeof core.hydrateSentinelWorkingSession === "function") {
        const hydratedPartial = core.hydrateSentinelWorkingSession(parsed.working);
        if (hydratedPartial) {
          if (
            (!state.activeSessionLedger ||
              ((!state.activeSessionLedger.trail || state.activeSessionLedger.trail.length === 0) &&
                (!state.activeSessionLedger.imports || state.activeSessionLedger.imports.length === 0))) &&
            hydratedPartial.activeSessionLedger
          ) {
            state.activeSessionLedger = core.sanitizeSentinelSessionLedger(hydratedPartial.activeSessionLedger);
            didMutate = true;
          }
          if ((!state.archivedSessionLedgers || !state.archivedSessionLedgers.length) && Array.isArray(hydratedPartial.archivedSessionLedgers) && hydratedPartial.archivedSessionLedgers.length) {
            state.archivedSessionLedgers = hydratedPartial.archivedSessionLedgers.slice();
            didMutate = true;
          }
          if ((!state.followUpQueue || !state.followUpQueue.length) && Array.isArray(hydratedPartial.followUpQueue) && hydratedPartial.followUpQueue.length) {
            state.followUpQueue = hydratedPartial.followUpQueue.slice();
            didMutate = true;
          }
          if ((!state.skippedWorks || !state.skippedWorks.length) && Array.isArray(hydratedPartial.skippedWorks) && hydratedPartial.skippedWorks.length) {
            state.skippedWorks = hydratedPartial.skippedWorks.slice();
            didMutate = true;
          }
          state.hideSkippedWorks = hydratedPartial.hideSkippedWorks !== false;
          state.autoQueueMissingPdfImports = hydratedPartial.autoQueueMissingPdfImports !== false;
          if (!state.institutionalProxyPrefix && hydratedPartial.institutionalProxyPrefix) {
            setSentinelProxyPrefix(hydratedPartial.institutionalProxyPrefix, false);
            didMutate = true;
          }
        }
      }

      if (recordExternalChaserTextTrailIfNeeded()) {
        didMutate = true;
      }

      if (didMutate) {
        state._hydratingSession = true;
        try { render(); } finally { state._hydratingSession = false; }
      }
      if (state._pendingOpenFollowUpModal) {
        state._pendingOpenFollowUpModal = false;
        openSentinelFollowUpQueueModal();
      }
      if (alreadyStartedInSession) {
        scheduleSentinelSessionSave();
      }
      return didMutate;
    } catch (_) {
      _bootHydrationPending = false;
      if (recordExternalChaserTextTrailIfNeeded()) {
        state._hydratingSession = true;
        try { render(); } finally { state._hydratingSession = false; }
      }
      if (state._pendingOpenFollowUpModal) {
        state._pendingOpenFollowUpModal = false;
        openSentinelFollowUpQueueModal();
      }
      return false;
    }
  }

  function formatShortSnapshotTimestamp(isoStr) {
    const raw = String(isoStr || "").trim();
    if (!raw) return "";
    try {
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) {
        const pad = (n) => (n < 10 ? "0" + n : String(n));
        return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
      }
    } catch (_) {}
    return raw.slice(0, 16).replace("T", " ");
  }

  function openZlsSessionSnapshotsPopover(doc, anchorBtn) {
    const core = window.LibrarySentinelCore;
    if (!core) return;
    if (anchorBtn.getAttribute("aria-expanded") === "true") {
      closeZlsAvionicsPopover();
      return;
    }
    closeZlsAvionicsPopover();
    const hostRoot = doc.getElementById("zls-root") || doc.documentElement;
    if (!hostRoot) return;

    anchorBtn.setAttribute("aria-expanded", "true");
    anchorBtn.classList.add("is-open");

    const syncTriggerLabel = () => {
      const cnt = Array.isArray(state.sessionSnapshots) ? state.sessionSnapshots.length : 0;
      anchorBtn.textContent = "";
      anchorBtn.appendChild(el(doc, "span", "", cnt > 0 ? ("📸 Snapshots (" + cnt + ")") : "📸 Snapshots"));
      anchorBtn.appendChild(el(doc, "span", "zls-avio-sel-caret", " ▾"));
    };

    const pop = el(doc, "div", "zls-avio-popover zls-snapshots-popover");
    pop.setAttribute("data-theme", state.theme);
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Session Snapshots");

    const head = el(doc, "div", "zls-avio-pop-head");
    head.appendChild(el(doc, "span", "zls-avio-pop-kicker", "SESSION SNAPSHOTS & AUTO-RESUME"));
    const countBadge = el(doc, "span", "zls-avio-pop-count", (state.sessionSnapshots.length || 0) + " SAVED");
    head.appendChild(countBadge);
    pop.appendChild(head);

    const hasMeaningful =
      typeof core.hasMeaningfulSentinelSession === "function" && core.hasMeaningfulSentinelSession(state);
    const defaultLabel = hasMeaningful && typeof core.summarizeSentinelSessionLabel === "function"
      ? core.summarizeSentinelSessionLabel(Object.assign({}, state, { activeTab: state.tab }))
      : "";

    const saveBar = el(doc, "div", "zls-snapshots-save-bar");
    const titleInp = el(doc, "input", "zls-input zls-snapshots-title-input");
    titleInp.setAttribute("type", "text");
    titleInp.setAttribute("placeholder", hasMeaningful ? "Snapshot title…" : "Run a search or harvest to save a snapshot…");
    titleInp.value = defaultLabel;
    saveBar.appendChild(titleInp);

    const saveBtn = el(doc, "button", "zls-btn is-primary zls-snapshots-save-btn", "+ Save");
    saveBtn.setAttribute("type", "button");
    saveBtn.disabled = !hasMeaningful;
    saveBtn.setAttribute("title", "Bookmark current discovery & bibliography session (up to 15 rolling + unlimited pinned)");
    saveBar.appendChild(saveBtn);
    pop.appendChild(saveBar);

    const listEl = el(doc, "div", "zls-avio-pop-list zls-snapshots-list");
    pop.appendChild(listEl);

    const paintList = () => {
      listEl.textContent = "";
      const snaps = Array.isArray(state.sessionSnapshots) ? state.sessionSnapshots : [];
      countBadge.textContent = snaps.length + " SAVED";
      syncTriggerLabel();

      if (!snaps.length) {
        listEl.appendChild(
          el(
            doc,
            "div",
            "zls-sub zls-snapshots-empty",
            "Auto-resume is active across window closes. Click + Save above to bookmark a named discovery or bibliography checkpoint."
          )
        );
        return;
      }

      for (let i = 0; i < snaps.length; i++) {
        const snap = snaps[i];
        if (!snap || !snap.id) continue;
        const row = el(doc, "div", "zls-snapshot-row" + (snap.pinned ? " is-pinned" : ""));
        row.setAttribute("data-snapshot-id", snap.id);

        const pinBtn = el(doc, "button", "zls-snapshot-pin-btn" + (snap.pinned ? " is-pinned" : ""), "📌");
        pinBtn.setAttribute("type", "button");
        pinBtn.setAttribute("aria-pressed", snap.pinned ? "true" : "false");
        pinBtn.setAttribute(
          "title",
          snap.pinned ? "Unpin snapshot (pinned snapshots never auto-prune)" : "Pin snapshot so it never auto-prunes"
        );
        pinBtn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          snap.pinned = !snap.pinned;
          state.sessionSnapshots = typeof core.pruneSentinelSessionSnapshots === "function"
            ? core.pruneSentinelSessionSnapshots(state.sessionSnapshots, 15)
            : state.sessionSnapshots;
          void flushSentinelSessionSaveNow();
          paintList();
        });
        row.appendChild(pinBtn);

        const mainBtn = el(doc, "button", "zls-snapshot-main-btn");
        mainBtn.setAttribute("type", "button");
        mainBtn.setAttribute("title", "Restore snapshot \"" + (snap.title || "Snapshot") + "\"");
        mainBtn.appendChild(el(doc, "span", "zls-snapshot-title", snap.title || "Saved Session"));

        const modeName = snap.activeTab === "chaser" ? "Chaser" : "Discovery";
        const worksN = Number(snap.worksCount) || 0;
        const hopsN = Number(snap.hopsCount) || 0;
        const refsN = Number(snap.refsCount) || 0;
        const statParts = ["[" + modeName + "]"];
        if (snap.activeTab === "chaser" || (refsN > 0 && worksN === 0)) {
          statParts.push(refsN + " ref" + (refsN === 1 ? "" : "s"));
          if (worksN > 0) statParts.push(worksN + " work" + (worksN === 1 ? "" : "s"));
        } else {
          statParts.push(worksN + " work" + (worksN === 1 ? "" : "s"));
          if (hopsN > 0) statParts.push(hopsN + " hop" + (hopsN === 1 ? "" : "s"));
          if (refsN > 0) statParts.push(refsN + " ref" + (refsN === 1 ? "" : "s"));
        }
        const tsShort = formatShortSnapshotTimestamp(snap.createdAtISO);
        if (tsShort) statParts.push(tsShort);
        mainBtn.appendChild(el(doc, "span", "zls-snapshot-meta", statParts.join(" · ")));

        mainBtn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof core.hydrateSentinelWorkingSession !== "function") return;
          const hydrated = core.hydrateSentinelWorkingSession(snap.session);
          if (!hydrated) return;
          closeZlsAvionicsPopover();
          state._hydratingSession = true;
          try {
            applyHydratedWorkingSessionToState(hydrated, {
              preserveExplicitTab: false,
              preserveExplicitChannel: false,
              fromSnapshotRestore: true,
            });
            const nextTab = snap.activeTab === "openalex" ? "frontier" : (snap.activeTab || hydrated.activeTab);
            state.tab = nextTab === "chaser" ? "chaser" : nextTab === "hygiene" ? "hygiene" : "frontier";
            state.statusMsg = "Restored snapshot \"" + (snap.title || "Saved Session") + "\".";
            render();
          } finally {
            state._hydratingSession = false;
          }
          void flushSentinelSessionSaveNow();
        });
        row.appendChild(mainBtn);

        const delBtn = el(doc, "button", "zls-snapshot-del-btn", "×");
        delBtn.setAttribute("type", "button");
        delBtn.setAttribute("title", "Delete snapshot \"" + (snap.title || "Snapshot") + "\"");
        delBtn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          state.sessionSnapshots = (state.sessionSnapshots || []).filter((x) => x && x.id !== snap.id);
          void flushSentinelSessionSaveNow();
          paintList();
        });
        row.appendChild(delBtn);
        listEl.appendChild(row);
      }
    };

    const doSaveSnapshot = () => {
      if (!hasMeaningful || typeof core.buildSentinelSessionSnapshot !== "function") return;
      const snap = core.buildSentinelSessionSnapshot(state, titleInp.value, { activeTab: state.tab });
      const nextList = [snap].concat(Array.isArray(state.sessionSnapshots) ? state.sessionSnapshots : []);
      state.sessionSnapshots = typeof core.pruneSentinelSessionSnapshots === "function"
        ? core.pruneSentinelSessionSnapshots(nextList, 15)
        : nextList.slice(0, 15);
      void flushSentinelSessionSaveNow();
      paintList();
    };
    saveBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      doSaveSnapshot();
    });
    titleInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && hasMeaningful) {
        ev.preventDefault();
        doSaveSnapshot();
      }
    });

    paintList();
    hostRoot.appendChild(pop);

    const rect = anchorBtn.getBoundingClientRect();
    const vw = window.innerWidth || 1000;
    const vh = window.innerHeight || 680;
    const pw = 368;
    let left = Math.round(rect.right - pw);
    if (left < 10) left = Math.max(10, Math.round(rect.left));
    if (left + pw > vw - 10) left = Math.max(10, vw - pw - 10);
    let top = Math.round(rect.bottom + 5);
    const popRect = pop.getBoundingClientRect();
    const ph = Math.round(popRect.height || 260);
    if (top + ph > vh - 10 && rect.top > ph + 16) {
      top = Math.max(10, Math.round(rect.top - ph - 5));
    }
    pop.style.left = left + "px";
    pop.style.top = top + "px";

    const onKeyDown = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeZlsAvionicsPopover();
        try { anchorBtn.focus(); } catch (_) {}
      }
    };
    const onPointerDown = (ev) => {
      const t = ev && ev.target;
      if (t && (pop.contains(t) || anchorBtn.contains(t))) return;
      closeZlsAvionicsPopover();
    };
    doc.addEventListener("pointerdown", onPointerDown, true);
    doc.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", closeZlsAvionicsPopover);

    _activeZlsPopoverCleanup = () => {
      anchorBtn.setAttribute("aria-expanded", "false");
      anchorBtn.classList.remove("is-open");
      doc.removeEventListener("pointerdown", onPointerDown, true);
      doc.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", closeZlsAvionicsPopover);
      if (pop.parentNode) pop.parentNode.removeChild(pop);
    };
  }

  function maybeRenderSentinelSnapshotsTrigger(doc, hostRow) {
    const core = window.LibrarySentinelCore;
    if (!core || !hostRow) return;
    const snapCount = Array.isArray(state.sessionSnapshots) ? state.sessionSnapshots.length : 0;
    const hasMeaningful =
      typeof core.hasMeaningfulSentinelSession === "function" && core.hasMeaningfulSentinelSession(state);
    if (!hasMeaningful && snapCount === 0) return;

    const snapBtn = el(doc, "button", "zls-frontier-mini-btn zls-snapshots-trigger-btn");
    snapBtn.setAttribute("type", "button");
    snapBtn.setAttribute("aria-haspopup", "dialog");
    snapBtn.setAttribute("aria-expanded", "false");
    snapBtn.setAttribute("title", "Save or restore deep-search, snowball & bibliography session snapshots");
    snapBtn.appendChild(el(doc, "span", "", snapCount > 0 ? ("📸 Snapshots (" + snapCount + ")") : "📸 Snapshots"));
    snapBtn.appendChild(el(doc, "span", "zls-avio-sel-caret", " ▾"));
    snapBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      openZlsSessionSnapshotsPopover(doc, snapBtn);
    });
    hostRow.appendChild(snapBtn);
  }

  function reconcileStateFollowUpQueueOffline() {
    const core = window.LibrarySentinelCore;
    if (!core || typeof core.reconcileFollowUpQueueWithLibrary !== "function") {
      return Array.isArray(state.followUpQueue) ? state.followUpQueue : [];
    }
    const libItems = getLibraryItemsForFrontierMatch();
    if (Array.isArray(libItems) && libItems.length > 0 && Array.isArray(state.followUpQueue) && state.followUpQueue.length > 0) {
      state.followUpQueue = core.reconcileFollowUpQueueWithLibrary(state.followUpQueue, libItems);
    }
    return Array.isArray(state.followUpQueue) ? state.followUpQueue : [];
  }

  function buildActiveSessionReportMarkdown() {
    const core = window.LibrarySentinelCore;
    if (!core || typeof core.formatSentinelSessionReportMD !== "function") return "";
    const ledger = ensureActiveSessionLedger();
    const queue = reconcileStateFollowUpQueueOffline();
    return core.formatSentinelSessionReportMD(ledger, {
      followUpQueue: queue,
      skippedWorks: Array.isArray(state.skippedWorks) ? state.skippedWorks : [],
      proxyPrefix: state.institutionalProxyPrefix || "",
    });
  }

  function buildSessionReportShareAsset() {
    const ledger = ensureActiveSessionLedger();
    const dateISO = new Date().toISOString().slice(0, 10);
    const slug =
      String(ledger.name || "Session")
        .replace(/[^A-Za-z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 36) || "Session";
    return {
      id: "sentinel_session_" + String(ledger.sessionId || dateISO),
      title: "Literature Discovery Session Report (" + String(ledger.name || "Session").slice(0, 48) + ")",
      fileName: "Literature_Session_Report_" + slug + "_" + dateISO + ".md",
      ext: ".md",
      stageId: "l0",
      sourceLabel: "Library Sentinel · Discovery Session",
      content: buildActiveSessionReportMarkdown(),
      tags: ["#aporia-atelier", "#literature-session"],
    };
  }

  function resolveCurrentDestCollectionAndLibrary() {
    const z = getZotero();
    const defaultLibID = (z && z.Libraries && z.Libraries.userLibraryID) || 1;
    try {
      const catalog = buildSentinelDestinationCatalog(true, false);
      const destId = state.tab === "chaser"
        ? (state.chaserDestId || state.frontierDestId || "inbox")
        : (state.frontierDestId || state.frontierTargetMode || "inbox");
      const dest = resolveSentinelDest(catalog, destId);
      if (dest && dest.kind !== "local-folder") {
        const opts = destToImportOpts(dest);
        return {
          libraryID: opts.libraryID || defaultLibID,
          collectionID: opts.collectionID || null,
        };
      }
    } catch (_) {}
    return { libraryID: state.libraryID || defaultLibID, collectionID: state.collectionID || null };
  }

  function positionZlsPopoverNearAnchor(pop, anchorBtn, minWidthPx, alignRight) {
    const rect = anchorBtn.getBoundingClientRect();
    const vw = window.innerWidth || 1000;
    const vh = window.innerHeight || 680;
    const minW = Math.max(minWidthPx || 240, Math.round(rect.width || 120));
    pop.style.minWidth = minW + "px";
    const popRect = pop.getBoundingClientRect();
    const pw = Math.max(minW, Math.round(popRect.width || minW));
    const ph = Math.round(popRect.height || 240);
    let left = alignRight ? Math.round(rect.right - pw) : Math.round(rect.left);
    if (left < 10) left = 10;
    if (left + pw > vw - 10) left = Math.max(10, vw - pw - 10);
    let top = Math.round(rect.bottom + 5);
    if (top + ph > vh - 10 && rect.top > ph + 16) {
      top = Math.max(10, Math.round(rect.top - ph - 5));
    }
    pop.style.left = left + "px";
    pop.style.top = top + "px";
  }

  function bindZlsPopoverDismiss(doc, pop, anchorBtn) {
    const onKeyDown = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeZlsAvionicsPopover();
        try { anchorBtn.focus(); } catch (_) {}
      }
    };
    const onPointerDown = (ev) => {
      const t = ev && ev.target;
      if (t && (pop.contains(t) || anchorBtn.contains(t))) return;
      closeZlsAvionicsPopover();
    };
    doc.addEventListener("pointerdown", onPointerDown, true);
    doc.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", closeZlsAvionicsPopover);

    _activeZlsPopoverCleanup = () => {
      anchorBtn.setAttribute("aria-expanded", "false");
      anchorBtn.classList.remove("is-open");
      doc.removeEventListener("pointerdown", onPointerDown, true);
      doc.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", closeZlsAvionicsPopover);
      if (pop.parentNode) pop.parentNode.removeChild(pop);
    };
  }

  function openZlsSessionLedgerPopover(doc, anchorBtn) {
    const core = window.LibrarySentinelCore;
    if (!core) return;
    if (anchorBtn.getAttribute("aria-expanded") === "true") {
      closeZlsAvionicsPopover();
      return;
    }
    closeZlsAvionicsPopover();
    const hostRoot = doc.getElementById("zls-root") || doc.documentElement;
    if (!hostRoot) return;

    anchorBtn.setAttribute("aria-expanded", "true");
    anchorBtn.classList.add("is-open");

    const ledger = ensureActiveSessionLedger();
    const archived = Array.isArray(state.archivedSessionLedgers) ? state.archivedSessionLedgers : [];

    const pop = el(doc, "div", "zls-avio-popover zls-session-ledger-popover");
    pop.setAttribute("data-theme", state.theme);
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Research Session Ledger");

    const head = el(doc, "div", "zls-avio-pop-head");
    head.appendChild(el(doc, "span", "zls-avio-pop-kicker", "ACTIVE RESEARCH SESSION LEDGER"));
    head.appendChild(
      el(
        doc,
        "span",
        "zls-avio-pop-count",
        (ledger.trail.length || 0) + " HOPS · " + (ledger.imports.length || 0) + " IMPORTS"
      )
    );
    pop.appendChild(head);

    const renameBar = el(doc, "div", "zls-snapshots-save-bar zls-session-rename-bar");
    const nameInp = el(doc, "input", "zls-input zls-session-rename-input");
    nameInp.setAttribute("type", "text");
    nameInp.setAttribute("placeholder", "Name this discovery session…");
    nameInp.value = ledger.name || "";
    renameBar.appendChild(nameInp);

    const commitRename = () => {
      const nextName = String(nameInp.value || "").trim().slice(0, 110);
      if (!nextName) return;
      ledger.name = nextName;
      ledger.updatedAtISO = new Date().toISOString();
      state.activeSessionLedger = core.sanitizeSentinelSessionLedger(ledger);
      state.statusMsg = "Renamed active session to \"" + nextName + "\".";
      closeZlsAvionicsPopover();
      render();
    };
    const renameBtn = el(doc, "button", "zls-btn is-primary zls-session-rename-save-btn", "Rename");
    renameBtn.setAttribute("type", "button");
    renameBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      commitRename();
    });
    nameInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        commitRename();
      }
    });
    renameBar.appendChild(renameBtn);
    pop.appendChild(renameBar);

    const listEl = el(doc, "div", "zls-avio-pop-list");
    const newBtn = el(doc, "button", "zls-avio-opt zls-session-new-btn");
    newBtn.setAttribute("type", "button");
    newBtn.appendChild(el(doc, "span", "zls-avio-opt-led is-on"));
    const newCopy = el(doc, "span", "zls-avio-opt-copy");
    newCopy.appendChild(el(doc, "span", "zls-avio-opt-lbl", "+ Start New Session"));
    newCopy.appendChild(
      el(doc, "span", "zls-avio-opt-desc", "Archive current session ledger & start a fresh PRISMA / import tally")
    );
    newBtn.appendChild(newCopy);
    newBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof core.archiveAndStartNewSession === "function") {
        const rotated = core.archiveAndStartNewSession(state.activeSessionLedger, state.archivedSessionLedgers);
        state.activeSessionLedger = rotated.activeLedger;
        state.archivedSessionLedgers = rotated.archivedLedgers;
      } else {
        state.activeSessionLedger = core.createSentinelSessionLedger();
      }
      state.statusMsg = "Started new session \"" + state.activeSessionLedger.name + "\".";
      closeZlsAvionicsPopover();
      render();
    });
    listEl.appendChild(newBtn);

    if (archived.length > 0) {
      listEl.appendChild(
        el(doc, "div", "zls-session-archive-kicker", "SWITCH ARCHIVED SESSIONS (" + archived.length + ")")
      );
      for (let i = 0; i < archived.length; i++) {
        const arc = core.sanitizeSentinelSessionLedger(archived[i]);
        const row = el(doc, "button", "zls-avio-opt zls-session-archive-opt");
        row.setAttribute("type", "button");
        row.appendChild(el(doc, "span", "zls-avio-opt-led"));
        const copyCol = el(doc, "span", "zls-avio-opt-copy");
        copyCol.appendChild(el(doc, "span", "zls-avio-opt-lbl", arc.name || "Archived Session"));
        copyCol.appendChild(
          el(
            doc,
            "span",
            "zls-avio-opt-desc",
            (arc.imports.length || 0) +
              " imported · " +
              (arc.screenedCount || 0) +
              " screened · " +
              (arc.trail.length || 0) +
              " hops · " +
              String(arc.updatedAtISO || arc.createdAtISO || "").slice(0, 10)
          )
        );
        row.appendChild(copyCol);
        row.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const prevCur = ensureActiveSessionLedger();
          const rest = archived.filter((a) => a && a.sessionId !== arc.sessionId);
          const prevHasActivity = prevCur.trail.length > 0 || prevCur.imports.length > 0 || prevCur.screenedCount > 0;
          state.archivedSessionLedgers = prevHasActivity ? [prevCur].concat(rest).slice(0, 25) : rest.slice(0, 25);
          state.activeSessionLedger = arc;
          state.statusMsg = "Switched active session to \"" + arc.name + "\".";
          closeZlsAvionicsPopover();
          render();
        });
        listEl.appendChild(row);
      }
    }

    pop.appendChild(listEl);
    hostRoot.appendChild(pop);
    positionZlsPopoverNearAnchor(pop, anchorBtn, 340, false);
    setTimeout(() => {
      try {
        nameInp.focus();
        nameInp.select();
      } catch (_) {}
    }, 10);
    bindZlsPopoverDismiss(doc, pop, anchorBtn);
  }

  function computeCurrentPrismaMetrics(includePastOverride) {
    const core = window.LibrarySentinelCore;
    if (!core || typeof core.computePrisma2020FlowMetrics !== "function") return null;
    const ledger = ensureActiveSessionLedger();
    const queue = reconcileStateFollowUpQueueOffline();
    const z = getZotero();
    const studySeeds =
      z && z.LibrarySentinel && typeof z.LibrarySentinel.getActiveStudyFrontierSeeds === "function"
        ? z.LibrarySentinel.getActiveStudyFrontierSeeds()
        : null;
    const studyName = String(ledger.studyName || (studySeeds && studySeeds.studyName) || "").trim();
    const includePast =
      includePastOverride !== undefined ? Boolean(includePastOverride) : Boolean(state.prismaIncludePastSessions);
    const hygDupes =
      state.report && state.report.summary && state.report.summary.duplicateGroupCount != null
        ? Number(state.report.summary.duplicateGroupCount) || 0
        : 0;
    return core.computePrisma2020FlowMetrics({
      activeLedger: ledger,
      archivedLedgers: Array.isArray(state.archivedSessionLedgers) ? state.archivedSessionLedgers : [],
      includeArchivedForStudy: includePast ? (studyName ? true : "all") : false,
      studyName,
      hygieneDuplicateCount: hygDupes,
      followUpQueue: queue,
      skippedWorks: Array.isArray(state.skippedWorks) ? state.skippedWorks : [],
    });
  }

  function formatPrisma2020FlowMarkdown(metrics) {
    const m = metrics || computeCurrentPrismaMetrics();
    if (!m) return "";
    const dateISO = new Date().toISOString().slice(0, 10);
    const lines = [
      "# PRISMA 2020 Literature Identification & Screening Flow",
      "",
      "- **Study / Session:** " + String(m.studyName || m.sessionName || "Discovery Session"),
      "- **Aggregated Sessions:** " + Number(m.sessionCount || 1) + " (" + dateISO + ")",
      "",
      "| PRISMA 2020 Stage | Metric | Count |",
      "|---|---|---:|",
      "| **1. Identification** | Databases, study seeds & structured imports | " + Number(m.databaseRecordsIdentified || 0) + " |",
      "| **1. Identification** | Citation snowballing & bibliography harvests | " + Number(m.citationSearchingIdentified || 0) + " |",
      "| **1. Identification** | Total candidate records identified | **" + Number(m.totalRecordsIdentified || 0) + "** |",
      "| **1. Identification** | Duplicates & already-owned library matches removed | " + Number(m.duplicatesRemoved || 0) + " |",
      "| **2. Screening** | Unique records screened | **" + Number(m.recordsScreened || 0) + "** |",
      "| **2. Screening** | Records excluded during screening | " + Number(m.recordsExcluded || 0) + " |",
      "| **3. Retrieval** | Reports sought for full-text retrieval | " + Number(m.reportsSoughtForRetrieval || 0) + " |",
      "| **3. Retrieval** | Full-text reports retrieved & assessed | **" + Number(m.reportsRetrievedFullText || 0) + "** |",
      "| **3. Retrieval** | Reports not retrieved (Follow-Up pending) | " + Number(m.reportsNotRetrieved || 0) + " |",
      "| **4. Included** | Studies included in synthesis / review | **" + Number(m.studiesIncludedInReview || 0) + "** |",
      "| **4. Included** | Full-text reports of included studies | " + Number(m.reportsOfIncludedStudies || 0) + " |",
    ];
    if (Array.isArray(m.exclusionReasons) && m.exclusionReasons.length > 0) {
      lines.push("", "## Screening Exclusion Reasons", "");
      for (let i = 0; i < m.exclusionReasons.length; i++) {
        const r = m.exclusionReasons[i];
        lines.push("- **" + String(r.label || r.id || "Excluded") + ":** n = " + Number(r.count || 0));
      }
    }
    lines.push("");
    return lines.join("\n");
  }

  function buildPrismaDiagramShareAsset(svgStr, metrics) {
    const m = metrics || computeCurrentPrismaMetrics() || {};
    const dateISO = new Date().toISOString().slice(0, 10);
    const slug =
      String(m.studyName || m.sessionName || "Session")
        .replace(/[^A-Za-z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 36) || "Session";
    return {
      id: "sentinel_prisma2020_" + slug + "_" + dateISO,
      title: "PRISMA 2020 Flow Diagram (" + String(m.studyName || m.sessionName || "Session").slice(0, 48) + ")",
      fileName: "PRISMA_2020_Flow_" + slug + "_" + dateISO + ".svg",
      ext: ".svg",
      stageId: "l0",
      sourceLabel: "Library Sentinel · PRISMA 2020",
      content: String(svgStr || ""),
      tags: ["#aporia-atelier", "#prisma-2020", "#literature-session"],
    };
  }

  async function exportPrismaSvgAs2xPng(svgStr, defaultFileName) {
    const doc = typeof document !== "undefined" ? document : null;
    if (!doc || !svgStr) return { ok: false, error: "Document unavailable for PNG export." };
    try {
      let chosenPath = "";
      if (typeof ChromeUtils !== "undefined" && typeof ChromeUtils.importESModule === "function") {
        try {
          const mod = ChromeUtils.importESModule("chrome://zotero/content/modules/filePicker.mjs");
          const FP = mod && mod.FilePicker;
          if (typeof FP === "function") {
            const fp = new FP();
            fp.init(window, "Export PRISMA 2020 Flow Diagram (2× PNG)", fp.modeSave);
            fp.defaultString = defaultFileName;
            fp.defaultExtension = "png";
            if (typeof fp.appendFilter === "function") fp.appendFilter("PNG Image (*.png)", "*.png");
            const rv = await fp.show();
            if (rv !== fp.returnOK && rv !== fp.returnReplace) return { ok: false, cancelled: true };
            chosenPath = fp.file ? (typeof fp.file === "string" ? fp.file : String(fp.file.path || "")) : "";
          }
        } catch (_) {}
      }
      if (!chosenPath && typeof Components !== "undefined" && Components.classes && Components.classes["@mozilla.org/filepicker;1"]) {
        const nsIFP = Components.interfaces.nsIFilePicker;
        const fp = Components.classes["@mozilla.org/filepicker;1"].createInstance(nsIFP);
        fp.init((window && window.browsingContext) || window, "Export PRISMA 2020 Flow Diagram (2× PNG)", nsIFP.modeSave);
        fp.defaultString = defaultFileName;
        fp.defaultExtension = "png";
        if (typeof fp.appendFilter === "function") fp.appendFilter("PNG Image (*.png)", "*.png");
        const rv = await new Promise((resolve) => fp.open(resolve));
        if ((rv !== nsIFP.returnOK && rv !== nsIFP.returnReplace) || !fp.file || !fp.file.path) {
          return { ok: false, cancelled: true };
        }
        chosenPath = String(fp.file.path);
      }
      if (!chosenPath) return { ok: false, error: "Save picker unavailable in this environment." };
      if (!/\.png$/i.test(chosenPath)) chosenPath += ".png";

      const canvas = doc.createElementNS(XHTML_NS, "canvas");
      canvas.width = 1760;
      canvas.height = 1240;
      const ctx2d = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
      if (!ctx2d || typeof Image !== "function") {
        return { ok: false, error: "2D canvas rasterizer unavailable in this environment." };
      }
      const svgDataUri = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgStr);
      await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          try {
            ctx2d.drawImage(img, 0, 0, 1760, 1240);
            resolve();
          } catch (e) {
            reject(e);
          }
        };
        img.onerror = () => reject(new Error("SVG image decode failed"));
        img.src = svgDataUri;
      });
      const dataUrl = canvas.toDataURL("image/png");
      const b64 = String(dataUrl || "").split(",")[1] || "";
      const binStr = typeof atob === "function" ? atob(b64) : "";
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
      const io = getIoUtilsRuntime();
      if (!io || typeof io.write !== "function") {
        return { ok: false, error: "IOUtils.write unavailable." };
      }
      await io.write(chosenPath, bytes);
      return { ok: true, path: chosenPath };
    } catch (err) {
      return { ok: false, error: "PNG export failed: " + String((err && err.message) || err) };
    }
  }

  function openSentinelPrismaFlowModal() {
    const doc = typeof document !== "undefined" ? document : null;
    const core = window.LibrarySentinelCore;
    if (!doc || !core || typeof core.renderPrisma2020FlowDiagramSVG !== "function") return null;
    closeZlsAvionicsPopover();

    const prev = doc.getElementById("zls-prisma-modal-backdrop");
    if (prev && typeof prev.__zlsRepaintPrismaModal === "function") {
      prev.__zlsRepaintPrismaModal();
      return prev;
    }

    const hostRoot = doc.getElementById("zls-root") || doc.body || doc.documentElement;
    if (!hostRoot) return null;

    if (!state.prismaDiagramTheme) {
      state.prismaDiagramTheme = state.theme === "light" ? "light" : "dark";
    }

    const backdrop = el(doc, "div", "zls-dest-modal-backdrop zls-followup-modal-backdrop zls-prisma-modal-backdrop");
    backdrop.setAttribute("id", "zls-prisma-modal-backdrop");
    backdrop.setAttribute("data-theme", state.theme);

    const dialog = el(doc, "div", "zls-dest-modal-dialog zls-followup-dialog zls-prisma-dialog");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", "PRISMA 2020 Flow Diagram");
    backdrop.appendChild(dialog);

    const closeModal = () => {
      doc.removeEventListener("keydown", onModalKey, true);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      render();
    };
    const onModalKey = (ev) => {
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
    doc.addEventListener("keydown", onModalKey, true);

    const paintPrismaModal = () => {
      backdrop.setAttribute("data-theme", state.theme);
      dialog.textContent = "";

      const metrics = computeCurrentPrismaMetrics(state.prismaIncludePastSessions);
      const diagTheme = state.prismaDiagramTheme || "dark";
      const svgStr = core.renderPrisma2020FlowDiagramSVG(metrics, diagTheme);
      const dateISO = new Date().toISOString().slice(0, 10);
      const slug =
        String((metrics && (metrics.studyName || metrics.sessionName)) || "Session")
          .replace(/[^A-Za-z0-9_-]+/g, "_")
          .replace(/^_+|_+$/g, "")
          .slice(0, 36) || "Session";

      const head = el(doc, "div", "zls-dest-modal-head zls-followup-modal-head zls-prisma-modal-head");
      const headLeft = el(doc, "div", "zls-followup-head-left");
      const logoHost = el(doc, "span", "zls-dest-bento");
      mountSentinelLogoBento(doc, logoHost, state.theme);
      headLeft.appendChild(logoHost);

      const titleCol = el(doc, "div", "zls-dest-modal-title-col");
      titleCol.appendChild(el(doc, "div", "zls-dest-modal-title", "📊 PRISMA 2020 Literature Identification & Screening Flow"));
      titleCol.appendChild(
        el(
          doc,
          "div",
          "zls-dest-modal-sub",
          String((metrics && (metrics.studyName || metrics.sessionName)) || "Discovery Session") +
            " · " +
            Number((metrics && metrics.sessionCount) || 1) +
            " session" +
            (Number((metrics && metrics.sessionCount) || 1) === 1 ? "" : "s") +
            " aggregated ($0.00 offline)"
        )
      );
      headLeft.appendChild(titleCol);
      head.appendChild(headLeft);

      const closeBtn = el(doc, "button", "zls-btn zls-dest-close-btn", "✕");
      closeBtn.setAttribute("type", "button");
      closeBtn.setAttribute("title", "Close PRISMA 2020 Flow Diagram (Esc)");
      closeBtn.addEventListener("click", closeModal);
      head.appendChild(closeBtn);
      dialog.appendChild(head);

      // Avionics Console Deck: Theme tabs + Include Past Study Sessions rocker + Action buttons
      const consoleDeck = el(doc, "div", "zls-followup-console-deck zls-prisma-console-deck");
      const ctrlRow = el(doc, "div", "zls-prisma-ctrl-row");

      const themeTabs = el(doc, "div", "zls-prisma-theme-tabs");
      themeTabs.setAttribute("role", "tablist");
      themeTabs.setAttribute("aria-label", "PRISMA Diagram Color Theme");
      const themeSpecs = [
        { id: "dark", label: "Slate (Dark)" },
        { id: "light", label: "Light" },
        { id: "paper", label: "Paper (Print)" },
      ];
      for (let ti = 0; ti < themeSpecs.length; ti++) {
        const ts = themeSpecs[ti];
        const isAct = diagTheme === ts.id;
        const tb = el(doc, "button", "zls-btn zls-prisma-theme-tab" + (isAct ? " is-active" : ""), ts.label);
        tb.setAttribute("type", "button");
        tb.setAttribute("role", "tab");
        tb.setAttribute("data-prisma-theme", ts.id);
        tb.setAttribute("aria-selected", isAct ? "true" : "false");
        tb.addEventListener("click", () => {
          state.prismaDiagramTheme = ts.id;
          paintPrismaModal();
        });
        themeTabs.appendChild(tb);
      }
      ctrlRow.appendChild(themeTabs);

      const pastRocker = appendZlsAvionicsRocker(
        doc,
        ctrlRow,
        "Include Past Study Sessions",
        Boolean(state.prismaIncludePastSessions),
        "Aggregate identification, screening, retrieval & inclusion tallies across archived sessions",
        () => {
          state.prismaIncludePastSessions = !state.prismaIncludePastSessions;
          paintPrismaModal();
        }
      );
      if (pastRocker) pastRocker.classList.add("zls-prisma-include-past-rocker");

      const actsGroup = el(doc, "div", "zls-prisma-actions-bar");

      const saveSvgBtn = el(doc, "button", "zls-btn is-primary zls-prisma-save-svg-btn", "💾 Save .svg");
      saveSvgBtn.setAttribute("type", "button");
      saveSvgBtn.setAttribute("title", "Save publication-grade vector PRISMA 2020 Flow Diagram (.svg) to disk");
      saveSvgBtn.addEventListener("click", async () => {
        await saveSentinelExportFile(
          "PRISMA_2020_Flow_" + slug + "_" + dateISO + ".svg",
          "svg",
          "SVG Vector Image",
          "*.svg",
          svgStr
        );
      });
      actsGroup.appendChild(saveSvgBtn);

      const pngBtn = el(doc, "button", "zls-btn zls-prisma-export-png-btn", "🖼️ Export 2× .png");
      pngBtn.setAttribute("type", "button");
      pngBtn.setAttribute("title", "Export high-DPI 2× (1760×1240) PNG raster diagram for manuscripts & slides");
      pngBtn.addEventListener("click", async () => {
        const res = await exportPrismaSvgAs2xPng(svgStr, "PRISMA_2020_Flow_" + slug + "_" + dateISO + ".png");
        if (res && res.ok) {
          state.statusMsg = "Exported 2× PRISMA 2020 PNG to " + res.path + ".";
        } else if (res && !res.cancelled && res.error) {
          state.statusMsg = res.error;
        }
      });
      actsGroup.appendChild(pngBtn);

      const copyMdBtn = el(doc, "button", "zls-btn zls-prisma-copy-md-btn", "📋 Copy PRISMA (.md)");
      copyMdBtn.setAttribute("type", "button");
      copyMdBtn.setAttribute("title", "Copy PRISMA 2020 Markdown stage table & exclusion breakdown to clipboard");
      copyMdBtn.addEventListener("click", () => {
        copyStringSafeZls(formatPrisma2020FlowMarkdown(metrics));
        state.statusMsg = "Copied PRISMA 2020 Flow Summary (.md) to clipboard.";
      });
      actsGroup.appendChild(copyMdBtn);

      const shareAsset = buildPrismaDiagramShareAsset(svgStr, metrics);
      const isStaged = isZlsShareKitStaged(shareAsset.id);
      const shareBtn = el(
        doc,
        "button",
        "zls-btn zls-prisma-share-kit-btn" + (isStaged ? " is-latched-emerald" : ""),
        isStaged ? "✓ Share Kit" : "🎁 + Share Kit"
      );
      shareBtn.setAttribute("type", "button");
      shareBtn.setAttribute("aria-pressed", isStaged ? "true" : "false");
      shareBtn.addEventListener("click", async () => {
        await toggleZlsShareKitAsset(shareAsset);
        paintPrismaModal();
      });
      actsGroup.appendChild(shareBtn);

      ctrlRow.appendChild(actsGroup);
      consoleDeck.appendChild(ctrlRow);
      dialog.appendChild(consoleDeck);

      // Safe DOMParser("image/svg+xml") SVG Stage (pure DOM node import)
      const stageWrap = el(doc, "div", "zls-prisma-svg-stage");
      stageWrap.setAttribute("data-prisma-theme", diagTheme);
      const mounted = mountSvgMarkupZls(doc, stageWrap, svgStr);
      if (!mounted) {
        const fallbackSvg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
        fallbackSvg.setAttribute("viewBox", "0 0 880 620");
        fallbackSvg.setAttribute("role", "img");
        fallbackSvg.setAttribute("aria-label", "PRISMA 2020 Flow Diagram");
        const fallbackTitle = doc.createElementNS("http://www.w3.org/2000/svg", "title");
        fallbackTitle.textContent = "PRISMA 2020 Flow Diagram - " + String((metrics && (metrics.studyName || metrics.sessionName)) || "Session");
        fallbackSvg.appendChild(fallbackTitle);
        stageWrap.appendChild(fallbackSvg);
      }
      dialog.appendChild(stageWrap);
    };

    backdrop.__zlsRepaintPrismaModal = paintPrismaModal;
    hostRoot.appendChild(backdrop);
    paintPrismaModal();
    return backdrop;
  }

  function openZlsSessionReportPopover(doc, anchorBtn) {
    const core = window.LibrarySentinelCore;
    if (!core) return;
    if (anchorBtn.getAttribute("aria-expanded") === "true") {
      closeZlsAvionicsPopover();
      return;
    }
    closeZlsAvionicsPopover();
    const hostRoot = doc.getElementById("zls-root") || doc.documentElement;
    if (!hostRoot) return;

    anchorBtn.setAttribute("aria-expanded", "true");
    anchorBtn.classList.add("is-open");

    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    const ledger = ensureActiveSessionLedger();
    const shareAsset = buildSessionReportShareAsset();
    const isStaged = isZlsShareKitStaged(shareAsset.id);
    const dateISO = new Date().toISOString().slice(0, 10);
    const slug =
      String(ledger.name || "Session")
        .replace(/[^A-Za-z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 36) || "Session";

    const menuItems = [
      {
        cls: "zls-report-opt-prisma-diagram",
        label: "📊 PRISMA 2020 Flow Diagram",
        desc: "Open publication-grade PRISMA 2020 SVG/PNG diagram lightbox (Dark, Light & Print Paper)",
        run: () => {
          openSentinelPrismaFlowModal();
        },
      },
      {
        cls: "zls-report-opt-zotero-note",
        label: "📝 Save Session Report as Zotero Note",
        desc: "Create an escaped HTML standalone Zotero Note tagged aporia-atelier & literature-session",
        run: async () => {
          const md = buildActiveSessionReportMarkdown();
          if (!sentApi || typeof sentApi.saveMarkdownAsZoteroSessionNote !== "function") {
            state.statusMsg = "Zotero Session Note bridge unavailable.";
            render();
            return;
          }
          const loc = resolveCurrentDestCollectionAndLibrary();
          const res = await sentApi.saveMarkdownAsZoteroSessionNote(
            md,
            "Literature Discovery Session — " + (ledger.name || "Discovery Session"),
            loc.collectionID,
            loc.libraryID
          );
          if (res && res.ok) {
            state.statusMsg = "Saved Session Report as Zotero Note (" + (res.key || "selected in Zotero") + ").";
          } else {
            state.statusMsg = "Could not save Session Note: " + ((res && res.error) || "unknown error");
          }
          render();
        },
      },
      {
        cls: "zls-report-opt-export-md",
        label: "💾 Export Session Report (.md)",
        desc: "Save full PRISMA tally, search trail, imported manifest & follow-up checklist to disk",
        run: async () => {
          const md = buildActiveSessionReportMarkdown();
          const fileName = "Literature_Session_Report_" + slug + "_" + dateISO + ".md";
          if (sentApi && typeof sentApi.saveTextFileViaZoteroPicker === "function") {
            const res = await sentApi.saveTextFileViaZoteroPicker(
              fileName,
              md,
              "Export Literature Discovery Session Report (.md)",
              window
            );
            if (res && res.ok) {
              state.statusMsg = "Exported Session Report to " + (res.path || fileName) + ".";
              render();
            } else if (res && !res.cancelled && res.error) {
              state.statusMsg = res.error;
              render();
            }
            return;
          }
          await saveSentinelExportFile(fileName, "md", "Markdown File", "*.md", md);
        },
      },
      {
        cls: "zls-report-opt-export-followup",
        label: "📌 Export Standalone Follow-Up Queue (.md)",
        desc: "Save pending proxy, ILL & verification retrieval checklist (.md) to disk",
        run: async () => {
          const queue = reconcileStateFollowUpQueueOffline();
          const md =
            typeof core.formatFollowUpQueueMD === "function"
              ? core.formatFollowUpQueueMD(queue, { proxyPrefix: state.institutionalProxyPrefix || "" })
              : "";
          const fileName = "Literature_FollowUp_Queue_" + dateISO + ".md";
          if (sentApi && typeof sentApi.saveTextFileViaZoteroPicker === "function") {
            const res = await sentApi.saveTextFileViaZoteroPicker(
              fileName,
              md,
              "Export Follow-Up & Manual Retrieval Queue (.md)",
              window
            );
            if (res && res.ok) {
              state.statusMsg = "Exported Follow-Up Queue to " + (res.path || fileName) + ".";
              render();
            } else if (res && !res.cancelled && res.error) {
              state.statusMsg = res.error;
              render();
            }
            return;
          }
          await saveSentinelExportFile(fileName, "md", "Markdown File", "*.md", md);
        },
      },
      {
        cls: "zls-report-opt-copy-md",
        label: "📋 Copy Session Report (.md)",
        desc: "Copy reproducible Markdown session report to clipboard",
        run: () => {
          const md = buildActiveSessionReportMarkdown();
          copyStringSafeZls(md);
          state.statusMsg = "Copied Session Report (.md) to clipboard.";
          render();
        },
      },
      {
        cls: "zls-report-opt-share-kit",
        label: isStaged ? "✓ Staged in Share Kit (Click to Unstage)" : "🎁 + Share Kit",
        desc: "Stage privacy-scrubbed Session Report (.md) in Colleague Share Kit Cart",
        run: () => {
          void toggleZlsShareKitAsset(buildSessionReportShareAsset());
        },
      },
    ];

    const pop = el(doc, "div", "zls-avio-popover zls-session-report-popover");
    pop.setAttribute("data-theme", state.theme);
    pop.setAttribute("role", "menu");

    const head = el(doc, "div", "zls-avio-pop-head");
    head.appendChild(el(doc, "span", "zls-avio-pop-kicker", "SESSION REPORT & FOLLOW-UP EXPORTS"));
    head.appendChild(el(doc, "span", "zls-avio-pop-count", String(menuItems.length)));
    pop.appendChild(head);

    const listEl = el(doc, "div", "zls-avio-pop-list");
    for (let i = 0; i < menuItems.length; i++) {
      const it = menuItems[i];
      const row = el(doc, "button", "zls-avio-opt " + it.cls);
      row.setAttribute("type", "button");
      row.setAttribute("role", "menuitem");
      row.appendChild(el(doc, "span", "zls-avio-opt-led is-on"));
      const copyCol = el(doc, "span", "zls-avio-opt-copy");
      copyCol.appendChild(el(doc, "span", "zls-avio-opt-lbl", it.label));
      if (it.desc) copyCol.appendChild(el(doc, "span", "zls-avio-opt-desc", it.desc));
      row.appendChild(copyCol);
      row.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        closeZlsAvionicsPopover();
        void it.run();
      });
      listEl.appendChild(row);
    }
    pop.appendChild(listEl);
    hostRoot.appendChild(pop);
    positionZlsPopoverNearAnchor(pop, anchorBtn, 320, true);
    bindZlsPopoverDismiss(doc, pop, anchorBtn);
  }

  function appendPairedRetrievalActionButton(doc, host, btnCls, label, targetUrl, articleTitle, workMeta) {
    if (!targetUrl) return null;
    const btn = el(doc, "button", "zls-btn " + btnCls, label);
    btn.setAttribute("type", "button");
    btn.setAttribute("title", targetUrl + " (Click ⧉ to open inside Zotero Desktop Article Browser)");
    btn.addEventListener("click", () => openExternalUrlZls(targetUrl));
    host.appendChild(btn);

    const pgz = getPgzRuntime();
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    const openInBrowser = () => {
      if (sentApi && typeof sentApi.openArticleBrowserWindow === "function") {
        sentApi.openArticleBrowserWindow(targetUrl, articleTitle || "Article Browser", window, {
          work: workMeta || null,
        });
      } else {
        openExternalUrlZls(targetUrl);
      }
    };
    if (pgz && typeof pgz.pairZoteroButtonWithPopout === "function" && sentApi && typeof sentApi.openArticleBrowserWindow === "function") {
      pgz.pairZoteroButtonWithPopout(doc, btn, openInBrowser, {
        winTip: "Open inside standalone Zotero Desktop Article Browser",
      });
    } else if (sentApi && typeof sentApi.openArticleBrowserWindow === "function") {
      const popBtn = el(doc, "button", "zls-btn zls-popout-fallback-btn", "⧉");
      popBtn.setAttribute("type", "button");
      popBtn.setAttribute("title", "Open inside standalone Zotero Desktop Article Browser");
      popBtn.addEventListener("click", openInBrowser);
      host.appendChild(popBtn);
    }
    return btn;
  }

  function syncOpenFollowUpModalIfPresent() {
    const doc = typeof document !== "undefined" ? document : null;
    const existing = doc && doc.getElementById("zls-followup-modal-backdrop");
    if (existing && typeof existing.__zlsRepaintModal === "function") {
      existing.__zlsRepaintModal();
    }
  }

  function openSentinelFollowUpQueueModal() {
    const doc = typeof document !== "undefined" ? document : null;
    const core = window.LibrarySentinelCore;
    if (!doc || !core) return null;
    closeZlsAvionicsPopover();

    const prev = doc.getElementById("zls-followup-modal-backdrop");
    if (prev && typeof prev.__zlsRepaintModal === "function") {
      prev.__zlsRepaintModal();
      return prev;
    }

    const hostRoot = doc.getElementById("zls-root") || doc.body || doc.documentElement;
    if (!hostRoot) return null;

    pullProxyPrefIntoStateIfEmpty();

    const backdrop = el(doc, "div", "zls-dest-modal-backdrop zls-followup-modal-backdrop");
    backdrop.setAttribute("id", "zls-followup-modal-backdrop");
    backdrop.setAttribute("data-theme", state.theme);

    const dialog = el(doc, "div", "zls-dest-modal-dialog zls-followup-dialog");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", "Follow-Up & Manual Retrieval Queue");
    backdrop.appendChild(dialog);

    const closeModal = () => {
      doc.removeEventListener("keydown", onModalKey, true);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      render();
    };
    const onModalKey = (ev) => {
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
    doc.addEventListener("keydown", onModalKey, true);

    const head = el(doc, "div", "zls-dest-modal-head zls-followup-modal-head");
    const headLeft = el(doc, "div", "zls-followup-head-left");
    const emblemStack = el(doc, "div", "zls-followup-emblem-stack");
    const svgNs = "http://www.w3.org/2000/svg";
    const mkSvg = (parentNode, tagName, attrs) => {
      const node =
        typeof doc.createElementNS === "function"
          ? doc.createElementNS(svgNs, tagName)
          : doc.createElement(tagName);
      const a = attrs && typeof attrs === "object" ? attrs : {};
      const keys = Object.keys(a);
      for (let ki = 0; ki < keys.length; ki++) {
        node.setAttribute(keys[ki], String(a[keys[ki]]));
      }
      parentNode.appendChild(node);
      return node;
    };
    const emblemBox = el(doc, "div", "zls-followup-shield-emblem");
    const shieldSvg = mkSvg(emblemBox, "svg", {
      viewBox: "0 0 24 24",
      width: "20",
      height: "20",
      fill: "none",
      class: "zls-followup-shield-svg",
      "aria-hidden": "true",
    });
    mkSvg(shieldSvg, "path", {
      d: "M12 2.4L4.2 5.7V11.4C4.2 16.5 7.5 20.9 12 22.1C16.5 20.9 19.8 16.5 19.8 11.4V5.7L12 2.4Z",
      class: "zls-followup-shield-body",
      "stroke-width": "1.6",
      "stroke-linejoin": "round",
    });
    mkSvg(shieldSvg, "path", {
      d: "M8.1 9.1C9.2 7.8 10.5 7.2 12 7.2C13.5 7.2 14.8 7.8 15.9 9.1",
      class: "zls-followup-shield-arc",
      "stroke-width": "1.35",
      "stroke-linecap": "round",
    });
    mkSvg(shieldSvg, "path", {
      d: "M8.8 12.9L11.1 15.2L15.5 10.5",
      class: "zls-followup-shield-check",
      "stroke-width": "1.85",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
    emblemStack.appendChild(emblemBox);
    emblemStack.appendChild(el(doc, "span", "zls-followup-stage-pill", "L0 SENTINEL"));
    headLeft.appendChild(emblemStack);

    const titleCol = el(doc, "div", "zls-dest-modal-title-col");
    titleCol.appendChild(el(doc, "div", "zls-dest-modal-title", "📌 Follow-Up & Manual Retrieval Queue"));
    const subLine = el(doc, "div", "zls-dest-modal-sub", "");
    titleCol.appendChild(subLine);
    headLeft.appendChild(titleCol);
    head.appendChild(headLeft);

    const headActs = el(doc, "div", "zls-followup-head-acts");

    const expBtn = el(doc, "button", "zls-btn zls-followup-export-btn", "💾 Export (.md)");
    expBtn.setAttribute("type", "button");
    expBtn.setAttribute("title", "Export Follow-Up & Manual Retrieval Queue as Markdown (.md)");
    expBtn.addEventListener("click", async () => {
      const z = getZotero();
      const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
      const queue = reconcileStateFollowUpQueueOffline();
      const md = core.formatFollowUpQueueMD(queue, { proxyPrefix: state.institutionalProxyPrefix || "" });
      const fileName = "Literature_FollowUp_Queue_" + new Date().toISOString().slice(0, 10) + ".md";
      if (sentApi && typeof sentApi.saveTextFileViaZoteroPicker === "function") {
        const res = await sentApi.saveTextFileViaZoteroPicker(
          fileName,
          md,
          "Export Follow-Up & Manual Retrieval Queue (.md)",
          window
        );
        if (res && res.ok) {
          state.statusMsg = "Exported Follow-Up Queue to " + (res.path || fileName) + ".";
        }
      } else {
        copyStringSafeZls(md);
        state.statusMsg = "Copied Follow-Up Queue (.md) to clipboard.";
      }
    });
    headActs.appendChild(expBtn);

    const pgzModal = getPgzRuntime();
    if (pgzModal && typeof pgzModal.openStudioGuideDialog === "function") {
      const helpBtn = el(doc, "button", "zls-dest-modal-close zls-followup-guide-btn", "?");
      helpBtn.setAttribute("type", "button");
      helpBtn.setAttribute("title", "Open Library Sentinel Visual Guide");
      helpBtn.addEventListener("click", () => {
        pgzModal.openStudioGuideDialog(doc, "library-sentinel", {
          initialTab: "preprints-frontier",
        });
      });
      headActs.appendChild(helpBtn);
    }

    const closeBtn = el(doc, "button", "zls-dest-modal-close", "✕");
    closeBtn.setAttribute("type", "button");
    closeBtn.setAttribute("title", "Close Follow-Up Queue (Esc)");
    closeBtn.addEventListener("click", closeModal);
    headActs.appendChild(closeBtn);
    head.appendChild(headActs);
    dialog.appendChild(head);

    // Recessed Avionics Control Console Deck
    const consoleDeck = el(doc, "div", "zls-followup-console-deck");
    const consoleHead = el(doc, "div", "zls-followup-console-head");
    consoleHead.appendChild(
      el(
        doc,
        "span",
        "zls-followup-console-kicker",
        "RETRIEVAL FILTER & INSTITUTIONAL PROXY CONSOLE · $0.00 LOCAL ZOTERO SYNC"
      )
    );
    const consoleRight = el(doc, "div", "zls-followup-console-right");
    const proxyStatusBadge = el(doc, "span", "zls-followup-proxy-status-badge", "○ PROXY OPTIONAL");
    const syncProxyStatusBadge = () => {
      const armed = Boolean(String(state.institutionalProxyPrefix || "").trim());
      proxyStatusBadge.classList.toggle("is-armed", armed);
      proxyStatusBadge.classList.toggle("is-optional", !armed);
      proxyStatusBadge.textContent = armed ? "● PROXY ARMED" : "○ PROXY OPTIONAL";
    };
    syncProxyStatusBadge();
    consoleRight.appendChild(proxyStatusBadge);

    const resolveArrivedHost = el(doc, "span", "zls-followup-arrived-host");
    consoleRight.appendChild(resolveArrivedHost);
    consoleHead.appendChild(consoleRight);
    consoleDeck.appendChild(consoleHead);

    const filterBar = el(doc, "div", "zls-followup-filter-bar");
    consoleDeck.appendChild(filterBar);

    // Inline Institutional Proxy Sub-Dock (persists live without losing focus)
    const proxyBar = el(doc, "div", "zls-followup-proxy-bar");
    proxyBar.appendChild(el(doc, "span", "zls-followup-proxy-lbl", "🏛️ University Proxy Prefix:"));
    const proxyInp = el(doc, "input", "zls-input zls-followup-proxy-input");
    proxyInp.setAttribute("type", "text");
    proxyInp.setAttribute(
      "placeholder",
      "https://ezproxy.university.edu/login?url=  (or ...?qurl={url} / https://doi-org.proxy.edu/{doi})"
    );
    proxyInp.value = state.institutionalProxyPrefix || "";
    proxyBar.appendChild(proxyInp);
    consoleDeck.appendChild(proxyBar);
    dialog.appendChild(consoleDeck);

    const secDivider = el(doc, "div", "zls-followup-section-divider");
    const secDividerLbl = el(doc, "span", "zls-followup-section-divider-lbl", "QUEUED LITERATURE · 0 SHOWN");
    secDivider.appendChild(secDividerLbl);
    dialog.appendChild(secDivider);

    const listBody = el(doc, "div", "zls-followup-list");
    dialog.appendChild(listBody);

    const paintQueueContents = () => {
      backdrop.setAttribute("data-theme", state.theme);
      const queue = reconcileStateFollowUpQueueOffline();
      const pending = queue.filter((q) => q && !q.resolved);
      const resolved = queue.filter((q) => q && q.resolved);
      const arrivedPending = pending.filter((q) => Boolean(q.pdfNowInLibrary));

      subLine.textContent =
        pending.length +
        " pending · " +
        resolved.length +
        " resolved" +
        (arrivedPending.length > 0 ? (" · ✓ " + arrivedPending.length + " PDF now in Zotero ($0.00 reconciled)") : " · $0.00 offline Zotero PDF reconciliation");

      resolveArrivedHost.textContent = "";
      if (arrivedPending.length > 0) {
        const resAllBtn = el(
          doc,
          "button",
          "zls-btn zls-followup-resolve-arrived-btn",
          "✓ Resolve All With PDF (" + arrivedPending.length + ")"
        );
        resAllBtn.setAttribute("type", "button");
        resAllBtn.setAttribute("title", "Mark all items whose full-text PDF has arrived in Zotero as Resolved");
        resAllBtn.addEventListener("click", () => {
          state.followUpQueue = queue.map((q) =>
            q && !q.resolved && q.pdfNowInLibrary
              ? Object.assign({}, q, { resolved: true, updatedAtISO: new Date().toISOString() })
              : q
          );
          state.statusMsg = "Marked " + arrivedPending.length + " Follow-Up item(s) with attached Zotero PDFs as Resolved.";
          scheduleSentinelSessionSave();
          paintQueueContents();
        });
        resolveArrivedHost.appendChild(resAllBtn);
      }

      const filterSpecs = [
        { id: "all", label: "All Pending", count: pending.length },
        { id: "needs-pdf", label: "🔒 Needs PDF", count: pending.filter((q) => (q.reason || "needs-pdf") === "needs-pdf").length },
        { id: "book-ill", label: "📕 Book / ILL", count: pending.filter((q) => q.reason === "book-ill").length },
        { id: "verify-source", label: "🔎 Verify", count: pending.filter((q) => q.reason === "verify-source").length },
        { id: "skim-later", label: "⏳ Skim Later", count: pending.filter((q) => q.reason === "skim-later").length },
        { id: "resolved", label: "✓ Resolved", count: resolved.length },
      ];
      filterBar.textContent = "";
      const activeFilt = state.followUpModalFilter || "all";
      for (let fi = 0; fi < filterSpecs.length; fi++) {
        const fs = filterSpecs[fi];
        const isOn = activeFilt === fs.id;
        const isResTab = fs.id === "resolved";
        const fBtn = el(
          doc,
          "button",
          "zls-followup-filter-pill" + (isResTab ? " is-resolved-tab" : "") + (isOn ? " is-active" : "")
        );
        fBtn.setAttribute("type", "button");
        fBtn.setAttribute("data-followup-filter", fs.id);
        fBtn.setAttribute("aria-pressed", isOn ? "true" : "false");
        const fLed = el(doc, "span", "zls-followup-filter-led");
        fLed.setAttribute("aria-hidden", "true");
        fBtn.appendChild(fLed);
        fBtn.appendChild(el(doc, "span", "zls-followup-filter-lbl", fs.label + " "));
        fBtn.appendChild(el(doc, "span", "zls-followup-filter-cnt", String(fs.count)));
        fBtn.addEventListener("click", () => {
          state.followUpModalFilter = fs.id;
          paintQueueContents();
        });
        filterBar.appendChild(fBtn);
      }

      const visibleEntries =
        activeFilt === "resolved"
          ? resolved
          : activeFilt === "all"
          ? pending
          : pending.filter((q) => (q.reason || "needs-pdf") === activeFilt);

      secDividerLbl.textContent = "QUEUED LITERATURE · " + visibleEntries.length + " SHOWN";

      listBody.textContent = "";
      if (!visibleEntries.length) {
        const emptyEl = el(
          doc,
          "div",
          "zls-followup-empty",
          activeFilt === "resolved"
            ? "No resolved follow-up items yet."
            : queue.length === 0
            ? "Your Follow-Up & Manual Retrieval Queue is empty. Click \"📌 + Follow-Up\" on any discovery or chaser card — or enable Auto-Queue Imports Missing PDF — to track paywalled PDFs, books/ILL requests, and citations to verify."
            : "No pending items in this category."
        );
        listBody.appendChild(emptyEl);
        return;
      }

      const reasonSpecs = Array.isArray(core.FOLLOWUP_REASON_SPECS) ? core.FOLLOWUP_REASON_SPECS : [];
      for (let idx = 0; idx < visibleEntries.length; idx++) {
        const entry = visibleEntries[idx];
        if (!entry) continue;
        const curReasonSpec =
          typeof core.getFollowUpReasonSpec === "function"
            ? core.getFollowUpReasonSpec(entry.reason || "needs-pdf")
            : { id: entry.reason || "needs-pdf", icon: "🔒", shortLabel: "Needs PDF" };
        const curReasonId = curReasonSpec.id || "needs-pdf";
        const card = el(
          doc,
          "div",
          "zls-card zls-followup-card" +
            (entry.resolved ? " is-resolved" : "") +
            (entry.pdfNowInLibrary ? " has-pdf-arrived" : "")
        );
        card.setAttribute("data-followup-id", entry.queueId || entry.trackingKey || String(idx));
        card.setAttribute("data-fu-reason", curReasonId);

        const topRow = el(doc, "div", "zls-followup-card-top");
        const reasonStrip = el(doc, "div", "zls-followup-reason-switcher");
        for (let ri = 0; ri < reasonSpecs.length; ri++) {
          const rsp = reasonSpecs[ri];
          const isCurReason = curReasonId === rsp.id;
          const rBtn = el(
            doc,
            "button",
            "zls-followup-reason-chip" + (isCurReason ? " is-selected" : ""),
            rsp.icon + " " + rsp.shortLabel
          );
          rBtn.setAttribute("type", "button");
          rBtn.setAttribute("aria-pressed", isCurReason ? "true" : "false");
          rBtn.setAttribute("title", "Set follow-up reason: " + rsp.label);
          rBtn.addEventListener("click", () => {
            const up = core.upsertFollowUpQueueItem(state.followUpQueue, entry, { reason: rsp.id });
            state.followUpQueue = up.queue;
            scheduleSentinelSessionSave();
            paintQueueContents();
          });
          reasonStrip.appendChild(rBtn);
        }
        topRow.appendChild(reasonStrip);

        const badgesRight = el(doc, "div", "zls-followup-badges");
        const catCorner = el(
          doc,
          "span",
          "zls-followup-cat-corner-pill",
          curReasonSpec.icon + " " + String(curReasonSpec.shortLabel || curReasonId).toUpperCase()
        );
        catCorner.setAttribute("data-fu-cat", curReasonId);
        badgesRight.appendChild(catCorner);
        if (entry.pdfNowInLibrary) {
          badgesRight.appendChild(el(doc, "span", "zls-followup-arrived-badge", "✓ PDF Now in Library"));
        }
        if (entry.citekey) {
          badgesRight.appendChild(el(doc, "span", "zls-followup-citekey-badge", "@" + entry.citekey));
        }
        if (entry.sessionName) {
          badgesRight.appendChild(el(doc, "span", "zls-followup-session-badge", entry.sessionName));
        }
        topRow.appendChild(badgesRight);
        card.appendChild(topRow);

        card.appendChild(el(doc, "div", "zls-followup-title", entry.title || "Untitled Work"));
        const metaBits = [
          entry.authorsLabel || entry.firstAuthor,
          entry.year,
          entry.venue,
          entry.doi ? ("doi:" + entry.doi) : "",
          entry.isbn ? ("ISBN " + entry.isbn) : "",
        ].filter(Boolean);
        if (metaBits.length) {
          card.appendChild(el(doc, "div", "zls-sub zls-followup-meta", metaBits.join(" · ")));
        }

        const memoRow = el(doc, "div", "zls-followup-memo-row");
        const memoInp = el(doc, "input", "zls-input zls-followup-memo-input");
        memoInp.setAttribute("type", "text");
        memoInp.setAttribute("placeholder", "1-line memo (e.g., Request Ch. 3 scan via ILL, check institutional archive)…");
        memoInp.value = entry.memo || "";
        memoInp.addEventListener("change", () => {
          const up = core.upsertFollowUpQueueItem(state.followUpQueue, entry, { memo: memoInp.value });
          state.followUpQueue = up.queue;
          scheduleSentinelSessionSave();
        });
        memoInp.addEventListener("input", () => {
          entry.memo = String(memoInp.value || "").slice(0, 240);
          scheduleSentinelSessionSave();
        });
        memoRow.appendChild(memoInp);
        card.appendChild(memoRow);

        const links = core.buildExternalRetrievalLinks(entry, {
          proxyPrefix: state.institutionalProxyPrefix || "",
        });
        const actRow = el(doc, "div", "zls-row zls-followup-card-acts");
        if (links.proxyUrl) {
          appendPairedRetrievalActionButton(
            doc,
            actRow,
            "zls-followup-proxy-link-btn",
            "🏛️ Library Proxy",
            links.proxyUrl,
            entry.title,
            entry
          );
        }
        if (links.publisherUrl) {
          appendPairedRetrievalActionButton(
            doc,
            actRow,
            "zls-followup-doi-link-btn",
            "↗ DOI / Publisher",
            links.publisherUrl,
            entry.title,
            entry
          );
        }
        if (links.scholarUrl) {
          appendPairedRetrievalActionButton(
            doc,
            actRow,
            "zls-followup-scholar-link-btn",
            "↗ Google Scholar",
            links.scholarUrl,
            entry.title,
            entry
          );
        }
        if (links.worldCatUrl) {
          appendPairedRetrievalActionButton(
            doc,
            actRow,
            "zls-followup-worldcat-link-btn",
            "↗ WorldCat / ILL",
            links.worldCatUrl,
            entry.title,
            entry
          );
        }

        const illBtn = el(doc, "button", "zls-btn zls-followup-ill-copy-btn", "📋 Copy ILL Request");
        illBtn.setAttribute("type", "button");
        illBtn.setAttribute("title", "Copy formatted Interlibrary Loan (ILL) request details to clipboard");
        illBtn.addEventListener("click", () => {
          const freshLinks = core.buildExternalRetrievalLinks(entry, {
            proxyPrefix: state.institutionalProxyPrefix || "",
          });
          copyStringSafeZls(freshLinks.illRequestText);
          illBtn.textContent = "✓ Copied ILL";
          setTimeout(() => {
            if (illBtn.isConnected) illBtn.textContent = "📋 Copy ILL Request";
          }, 1400);
        });
        actRow.appendChild(illBtn);

        const resBtn = el(
          doc,
          "button",
          "zls-btn zls-followup-resolve-btn" + (entry.resolved ? "" : " is-primary"),
          entry.resolved ? "↺ Reopen" : "✓ Mark Resolved"
        );
        resBtn.setAttribute("type", "button");
        resBtn.addEventListener("click", () => {
          const up = core.upsertFollowUpQueueItem(state.followUpQueue, entry, {
            resolved: !entry.resolved,
          });
          state.followUpQueue = up.queue;
          scheduleSentinelSessionSave();
          paintQueueContents();
        });
        actRow.appendChild(resBtn);

        const rmBtn = el(doc, "button", "zls-btn zls-followup-remove-btn", "✕ Remove");
        rmBtn.setAttribute("type", "button");
        rmBtn.addEventListener("click", () => {
          const rm = core.removeFollowUpQueueItem(state.followUpQueue, entry);
          state.followUpQueue = rm.queue;
          scheduleSentinelSessionSave();
          paintQueueContents();
        });
        actRow.appendChild(rmBtn);

        card.appendChild(actRow);
        listBody.appendChild(card);
      }
    };

    proxyInp.addEventListener("input", () => {
      setSentinelProxyPrefix(proxyInp.value, true);
      syncProxyStatusBadge();
      paintQueueContents();
    });

    backdrop.__zlsRepaintModal = () => {
      if (proxyInp.value !== (state.institutionalProxyPrefix || "")) {
        proxyInp.value = state.institutionalProxyPrefix || "";
      }
      syncProxyStatusBadge();
      paintQueueContents();
    };

    paintQueueContents();
    hostRoot.appendChild(backdrop);
    return backdrop;
  }

  function openZlsCardFollowUpPopover(doc, anchorBtn, rawWork, fuEntry) {
    const core = window.LibrarySentinelCore;
    if (!core || !fuEntry) return;
    if (anchorBtn.getAttribute("aria-expanded") === "true") {
      closeZlsAvionicsPopover();
      return;
    }
    closeZlsAvionicsPopover();
    const hostRoot = doc.getElementById("zls-root") || doc.documentElement;
    if (!hostRoot) return;

    anchorBtn.setAttribute("aria-expanded", "true");
    anchorBtn.classList.add("is-open");

    const pop = el(doc, "div", "zls-avio-popover zls-card-followup-popover");
    pop.setAttribute("data-theme", state.theme);
    pop.setAttribute("role", "dialog");

    const head = el(doc, "div", "zls-avio-pop-head");
    head.appendChild(el(doc, "span", "zls-avio-pop-kicker", "QUEUED FOR FOLLOW-UP"));
    head.appendChild(el(doc, "span", "zls-avio-pop-count", core.getFollowUpReasonSpec(fuEntry.reason).shortLabel));
    pop.appendChild(head);

    const memoBar = el(doc, "div", "zls-snapshots-save-bar");
    const memoInp = el(doc, "input", "zls-input zls-card-followup-memo-input");
    memoInp.setAttribute("type", "text");
    memoInp.setAttribute("placeholder", "Add 1-line retrieval memo…");
    memoInp.value = fuEntry.memo || "";
    memoInp.addEventListener("input", () => {
      const up = core.upsertFollowUpQueueItem(state.followUpQueue, rawWork, { memo: memoInp.value });
      state.followUpQueue = up.queue;
      scheduleSentinelSessionSave();
    });
    memoBar.appendChild(memoInp);
    pop.appendChild(memoBar);

    const listEl = el(doc, "div", "zls-avio-pop-list");
    const specs = Array.isArray(core.FOLLOWUP_REASON_SPECS) ? core.FOLLOWUP_REASON_SPECS : [];
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const isCur = (fuEntry.reason || "needs-pdf") === sp.id;
      const row = el(doc, "button", "zls-avio-opt" + (isCur ? " is-selected" : ""));
      row.setAttribute("type", "button");
      row.appendChild(el(doc, "span", "zls-avio-opt-led" + (isCur ? " is-on" : "")));
      const copyCol = el(doc, "span", "zls-avio-opt-copy");
      copyCol.appendChild(el(doc, "span", "zls-avio-opt-lbl", sp.icon + " " + sp.label));
      row.appendChild(copyCol);
      if (isCur) row.appendChild(el(doc, "span", "zls-avio-opt-check", "✓"));
      row.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const up = core.upsertFollowUpQueueItem(state.followUpQueue, rawWork, {
          reason: sp.id,
          memo: memoInp.value,
          resolved: false,
        });
        state.followUpQueue = up.queue;
        closeZlsAvionicsPopover();
        render();
      });
      listEl.appendChild(row);
    }

    const openQueueRow = el(doc, "button", "zls-avio-opt");
    openQueueRow.setAttribute("type", "button");
    openQueueRow.appendChild(el(doc, "span", "zls-avio-opt-led is-on"));
    const oqCopy = el(doc, "span", "zls-avio-opt-copy");
    oqCopy.appendChild(el(doc, "span", "zls-avio-opt-lbl", "📌 Open Full Follow-Up Queue…"));
    openQueueRow.appendChild(oqCopy);
    openQueueRow.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      closeZlsAvionicsPopover();
      openSentinelFollowUpQueueModal();
    });
    listEl.appendChild(openQueueRow);

    const rmRow = el(doc, "button", "zls-avio-opt zls-card-followup-remove-opt");
    rmRow.setAttribute("type", "button");
    rmRow.appendChild(el(doc, "span", "zls-avio-opt-led"));
    const rmCopy = el(doc, "span", "zls-avio-opt-copy");
    rmCopy.appendChild(el(doc, "span", "zls-avio-opt-lbl", "✕ Remove from Follow-Up Queue"));
    rmRow.appendChild(rmCopy);
    rmRow.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      state.followUpQueue = core.removeFollowUpQueueItem(state.followUpQueue, rawWork).queue;
      state.statusMsg = "Removed item from Follow-Up Queue.";
      closeZlsAvionicsPopover();
      render();
    });
    listEl.appendChild(rmRow);

    pop.appendChild(listEl);
    hostRoot.appendChild(pop);
    positionZlsPopoverNearAnchor(pop, anchorBtn, 270, false);
    bindZlsPopoverDismiss(doc, pop, anchorBtn);
  }

  function openZlsSkipReasonPopover(doc, anchorBtn, rawWork) {
    const core = window.LibrarySentinelCore;
    if (!core) return;
    if (anchorBtn.getAttribute("aria-expanded") === "true") {
      closeZlsAvionicsPopover();
      return;
    }
    closeZlsAvionicsPopover();
    const hostRoot = doc.getElementById("zls-root") || doc.documentElement;
    if (!hostRoot) return;

    anchorBtn.setAttribute("aria-expanded", "true");
    anchorBtn.classList.add("is-open");

    const pop = el(doc, "div", "zls-avio-popover zls-skip-reason-popover");
    pop.setAttribute("data-theme", state.theme);
    pop.setAttribute("role", "menu");

    const head = el(doc, "div", "zls-avio-pop-head");
    head.appendChild(el(doc, "span", "zls-avio-pop-kicker", "EXCLUDE / SKIP WORK (SCREENING MEMORY)"));
    const specs = Array.isArray(core.SKIP_REASON_SPECS) ? core.SKIP_REASON_SPECS : [];
    head.appendChild(el(doc, "span", "zls-avio-pop-count", String(specs.length)));
    pop.appendChild(head);

    const listEl = el(doc, "div", "zls-avio-pop-list");
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const row = el(doc, "button", "zls-avio-opt zls-skip-reason-opt");
      row.setAttribute("type", "button");
      row.setAttribute("role", "menuitem");
      row.setAttribute("data-skip-reason", sp.id);
      row.appendChild(el(doc, "span", "zls-avio-opt-led is-on"));
      const copyCol = el(doc, "span", "zls-avio-opt-copy");
      copyCol.appendChild(el(doc, "span", "zls-avio-opt-lbl", "✕ " + sp.label));
      row.appendChild(copyCol);
      row.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const ledger = ensureActiveSessionLedger();
        const res = core.upsertSkippedWork(state.skippedWorks, rawWork, sp.id, {
          sessionId: ledger.sessionId,
        });
        state.skippedWorks = res.skippedWorks;
        state.statusMsg =
          "Skipped \"" +
          String((res.entry && res.entry.title) || "work").slice(0, 48) +
          "\" (" +
          sp.label +
          ").";
        closeZlsAvionicsPopover();
        render();
      });
      listEl.appendChild(row);
    }
    pop.appendChild(listEl);
    hostRoot.appendChild(pop);
    positionZlsPopoverNearAnchor(pop, anchorBtn, 250, true);
    bindZlsPopoverDismiss(doc, pop, anchorBtn);
  }

  function appendCardFollowUpProxyAndSkipControls(doc, cActs, cCard, rawWork, cardAnchorId) {
    const core = window.LibrarySentinelCore;
    if (!core || !cActs || !rawWork) return;

    const fields =
      typeof core.extractNormalizedWorkFields === "function"
        ? core.extractNormalizedWorkFields(rawWork)
        : { title: "Article", oaPdfUrl: "" };
    const fuEntry =
      typeof core.findFollowUpQueueEntry === "function"
        ? core.findFollowUpQueueEntry(state.followUpQueue, rawWork)
        : null;
    const isQueuedPending = Boolean(fuEntry && !fuEntry.resolved);

    if (isQueuedPending) {
      const rSpec = core.getFollowUpReasonSpec(fuEntry.reason);
      const qBtn = el(
        doc,
        "button",
        "zls-btn zls-card-followup-btn is-queued",
        "● ✓ Queued (" + rSpec.shortLabel + ") ▾"
      );
      qBtn.setAttribute("type", "button");
      qBtn.setAttribute("aria-haspopup", "dialog");
      qBtn.setAttribute("aria-expanded", "false");
      qBtn.setAttribute("title", "Queued for Follow-Up (" + rSpec.label + ") — click to change reason, memo, or remove");
      qBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        openZlsCardFollowUpPopover(doc, qBtn, rawWork, fuEntry);
      });
      cActs.appendChild(qBtn);
    } else {
      const addFuBtn = el(doc, "button", "zls-btn zls-card-followup-btn", "📌 + Follow-Up");
      addFuBtn.setAttribute("type", "button");
      addFuBtn.setAttribute("title", "Add to Follow-Up & Manual Retrieval Queue (Library Proxy, ILL, Verify, or Skim Later)");
      addFuBtn.addEventListener("click", () => {
        const ledger = ensureActiveSessionLedger();
        const res = core.upsertFollowUpQueueItem(state.followUpQueue, rawWork, {
          sessionId: ledger.sessionId,
          sessionName: ledger.name,
          resolved: false,
          autoQueuedFromImport: false,
        });
        state.followUpQueue = res.queue;
        const rSpec = core.getFollowUpReasonSpec(res.entry && res.entry.reason);
        state.statusMsg = "Queued \"" + String(fields.title || "work").slice(0, 48) + "\" under " + rSpec.label + ".";
        if (cardAnchorId) state._pendingScrollAnchorId = cardAnchorId;
        render();
      });
      cActs.appendChild(addFuBtn);
    }

    if (state.institutionalProxyPrefix && !fields.oaPdfUrl && typeof core.buildExternalRetrievalLinks === "function") {
      const links = core.buildExternalRetrievalLinks(rawWork, {
        proxyPrefix: state.institutionalProxyPrefix,
      });
      if (links && links.proxyUrl) {
        appendPairedRetrievalActionButton(
          doc,
          cActs,
          "zls-card-proxy-btn",
          "🏛️ Proxy",
          links.proxyUrl,
          fields.title || "Article",
          rawWork
        );
      }
    }

    const isSkipped =
      typeof core.isWorkInSkippedList === "function" && core.isWorkInSkippedList(state.skippedWorks, rawWork);
    if (isSkipped) {
      if (cCard && cCard.classList) cCard.classList.add("is-skipped-work");
      const unskipBtn = el(doc, "button", "zls-btn zls-card-skip-btn is-skipped", "↺ Unskip");
      unskipBtn.setAttribute("type", "button");
      unskipBtn.setAttribute("title", "Restore this excluded work back into active screening");
      unskipBtn.addEventListener("click", () => {
        state.skippedWorks = core.removeSkippedWork(state.skippedWorks, rawWork).skippedWorks;
        state.statusMsg = "Restored \"" + String(fields.title || "work").slice(0, 48) + "\" to active screening.";
        if (cardAnchorId) state._pendingScrollAnchorId = cardAnchorId;
        render();
      });
      cActs.appendChild(unskipBtn);
    } else {
      const skipBtn = el(doc, "button", "zls-btn zls-card-skip-btn", "✕ Skip");
      skipBtn.setAttribute("type", "button");
      skipBtn.setAttribute("aria-haspopup", "menu");
      skipBtn.setAttribute("aria-expanded", "false");
      skipBtn.setAttribute("title", "Exclude / skip this work with a PRISMA screening reason");
      skipBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        openZlsSkipReasonPopover(doc, skipBtn, rawWork);
      });
      cActs.appendChild(skipBtn);
    }
  }

  function appendZlsAvionicsRocker(doc, hostBar, label, isOn, tip, onToggle) {
    const sw = el(doc, "button", "zls-rocker-switch" + (isOn ? " is-on" : ""));
    sw.setAttribute("type", "button");
    sw.setAttribute("aria-pressed", isOn ? "true" : "false");
    sw.setAttribute("title", tip);
    sw.appendChild(el(doc, "span", "zls-rocker-led"));
    sw.appendChild(el(doc, "span", "zls-rocker-lbl", label));
    sw.appendChild(el(doc, "span", "zls-rocker-state", isOn ? "ON" : "OFF"));
    sw.addEventListener("click", onToggle);
    hostBar.appendChild(sw);
    return sw;
  }

  function appendSessionAndProxyIntakeRules(doc, dBody, rockBar) {
    if (rockBar) {
      appendZlsAvionicsRocker(
        doc,
        rockBar,
        "Auto-Queue Imports Missing PDF",
        Boolean(state.autoQueueMissingPdfImports),
        "Automatically add newly imported metadata-only items (without an attached PDF) to your Follow-Up & Manual Retrieval Queue",
        () => {
          state.autoQueueMissingPdfImports = !state.autoQueueMissingPdfImports;
          render();
        }
      );
    }
    const proxySec = el(doc, "div", "zls-drawer-section");
    proxySec.appendChild(
      el(doc, "span", "zls-frontier-kicker is-teal", "🏛️ UNIVERSITY LIBRARY PROXY PREFIX (OPTIONAL)")
    );
    proxySec.appendChild(
      el(
        doc,
        "span",
        "zls-frontier-box-hint",
        "Adds 1-click [🏛️ Proxy | ⧉] buttons on paywalled papers and in your Follow-Up Queue (supports EZproxy /login?url= or {url} / {doi} templates)."
      )
    );
    const pInp = el(doc, "input", "zls-input zls-intake-proxy-input");
    pInp.setAttribute("type", "text");
    pInp.setAttribute("placeholder", "https://ezproxy.university.edu/login?url=");
    pInp.value = state.institutionalProxyPrefix || "";
    pInp.addEventListener("change", () => {
      setSentinelProxyPrefix(pInp.value, true);
      render();
    });
    pInp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        setSentinelProxyPrefix(pInp.value, true);
        render();
      }
    });
    proxySec.appendChild(pInp);
    dBody.appendChild(proxySec);
  }

  function renderSessionAndFollowUpCockpitStrip(doc) {
    const core = window.LibrarySentinelCore;
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    const ledger = ensureActiveSessionLedger();
    const queue = reconcileStateFollowUpQueueOffline();
    const imports = Array.isArray(ledger.imports) ? ledger.imports : [];
    const pdfCount = imports.filter((x) => x && x.hasFullTextPdf).length;
    const metaCount = Math.max(0, imports.length - pdfCount);
    const pendingFollowUpCount = queue.filter((q) => q && !q.resolved).length;
    const skippedCount = Array.isArray(state.skippedWorks) ? state.skippedWorks.length : 0;

    const strip = el(doc, "div", "zls-card zls-frontier-box zls-session-cockpit-strip");
    const bar = el(doc, "div", "zls-session-cockpit-bar");

    const left = el(doc, "div", "zls-session-strip-left");
    const sLed = el(doc, "span", "zls-session-led");
    sLed.setAttribute("aria-hidden", "true");
    left.appendChild(sLed);
    left.appendChild(el(doc, "span", "zls-session-kicker", "SESSION:"));

    const pickerBtn = el(doc, "button", "zls-btn zls-session-picker-btn");
    pickerBtn.setAttribute("type", "button");
    pickerBtn.setAttribute("aria-haspopup", "dialog");
    pickerBtn.setAttribute("aria-expanded", "false");
    pickerBtn.setAttribute(
      "title",
      "Rename active research session, start a new session, or switch archived sessions"
    );
    pickerBtn.appendChild(el(doc, "span", "zls-session-picker-lbl", ledger.name || "Discovery Session"));
    pickerBtn.appendChild(el(doc, "span", "zls-avio-sel-caret", "▾"));
    pickerBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      openZlsSessionLedgerPopover(doc, pickerBtn);
    });
    left.appendChild(pickerBtn);

    const tallyPill = el(doc, "span", "zls-session-tally-pill");
    tallyPill.setAttribute(
      "title",
      imports.length +
        " imported in active session (" +
        pdfCount +
        " with full-text PDF · " +
        metaCount +
        " metadata-only)"
    );
    tallyPill.appendChild(el(doc, "span", "zls-session-tally-main", "📥 " + imports.length + " Imported"));
    tallyPill.appendChild(
      el(doc, "span", "zls-session-tally-sub", " · " + pdfCount + " PDF · " + metaCount + " Meta")
    );
    left.appendChild(tallyPill);

    const fuBtn = el(
      doc,
      "button",
      "zls-btn zls-followup-pill-btn" + (pendingFollowUpCount > 0 ? " has-pending" : ""),
      "📌 " + pendingFollowUpCount + " Follow-Up"
    );
    fuBtn.setAttribute("type", "button");
    fuBtn.setAttribute(
      "title",
      "Open Follow-Up & Manual Retrieval Queue (" +
        pendingFollowUpCount +
        " pending · " +
        queue.length +
        " total)"
    );
    fuBtn.addEventListener("click", () => {
      openSentinelFollowUpQueueModal();
    });
    left.appendChild(fuBtn);

    bar.appendChild(left);

    const right = el(doc, "div", "zls-session-strip-right");
    if (skippedCount > 0) {
      appendZlsAvionicsRocker(
        doc,
        right,
        "Hide Skipped (" + skippedCount + ")",
        Boolean(state.hideSkippedWorks),
        "Toggle visibility of works marked Skip during screening (" + skippedCount + " excluded)",
        () => {
          state.hideSkippedWorks = !state.hideSkippedWorks;
          render();
        }
      );
    }
    const triageBtn = el(
      doc,
      "button",
      "zls-btn zls-triage-session-cta",
      "▶ Triage Session (" + imports.length + ")"
    );
    triageBtn.setAttribute("type", "button");
    triageBtn.disabled = imports.length === 0;
    triageBtn.setAttribute(
      "title",
      imports.length > 0
        ? "Select this session's imported items in Zotero and launch Taxonomy Triage batch PDF workspace"
        : "Import 1 or more papers in this session to batch-launch Taxonomy Triage"
    );
    triageBtn.addEventListener("click", async () => {
      if (!sentApi || typeof sentApi.triageSessionCohortInTaxonomyTriage !== "function") {
        state.statusMsg = "Taxonomy Triage bridge unavailable.";
        render();
        return;
      }
      const res = await sentApi.triageSessionCohortInTaxonomyTriage(imports, ledger.name);
      if (res && res.launchedBatch) {
        state.statusMsg =
          "Launched Taxonomy Triage batch dialog for " + res.count + " session PDF" + (res.count === 1 ? "" : "s") + ".";
      } else if (res && (res.message || res.error)) {
        state.statusMsg = res.message || res.error;
      }
      render();
    });
    right.appendChild(triageBtn);

    const prismaBtn = el(doc, "button", "zls-btn zls-session-prisma-btn", "📊 PRISMA");
    prismaBtn.setAttribute("type", "button");
    prismaBtn.setAttribute("title", "Open PRISMA 2020 Literature Identification & Screening Flow Diagram (SVG / 2× PNG / Markdown)");
    prismaBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      openSentinelPrismaFlowModal();
    });
    right.appendChild(prismaBtn);

    const reportBtn = el(doc, "button", "zls-btn zls-session-report-btn", "📄 Session Report ▾");
    reportBtn.setAttribute("type", "button");
    reportBtn.setAttribute("aria-haspopup", "menu");
    reportBtn.setAttribute("aria-expanded", "false");
    reportBtn.setAttribute(
      "title",
      "Save Session Report as Zotero Note, export .md to disk, export Follow-Up Queue, copy, or stage in Share Kit"
    );
    reportBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      openZlsSessionReportPopover(doc, reportBtn);
    });
    right.appendChild(reportBtn);

    bar.appendChild(right);
    strip.appendChild(bar);
    return strip;
  }

  function render() {
    closeZlsAvionicsPopover();
    const doc = document;
    const root = doc.getElementById("zls-root");
    if (!root) return;

    const shouldResetScroll = Boolean(state._resetScrollOnNextRender);
    state._resetScrollOnNextRender = false;
    const prevRootScrollTop = !shouldResetScroll && typeof root.scrollTop === "number" ? root.scrollTop : 0;
    let anchorCardId = String(state._pendingScrollAnchorId || "");
    state._pendingScrollAnchorId = "";
    let prevAnchorViewportTop = null;
    if (!shouldResetScroll) {
      if (!anchorCardId && doc.activeElement && typeof doc.activeElement.closest === "function") {
        const activeCard = doc.activeElement.closest("[data-sentinel-card-id]");
        if (activeCard && typeof activeCard.getAttribute === "function") {
          anchorCardId = String(activeCard.getAttribute("data-sentinel-card-id") || "");
        }
      }
      if (anchorCardId && typeof root.querySelectorAll === "function") {
        const cards = root.querySelectorAll("[data-sentinel-card-id]");
        for (let ci = 0; ci < cards.length; ci++) {
          if (cards[ci].getAttribute("data-sentinel-card-id") === anchorCardId && typeof cards[ci].getBoundingClientRect === "function") {
            prevAnchorViewportTop = cards[ci].getBoundingClientRect().top;
            break;
          }
        }
      }
    }

    renderSentinelBodyInner(doc, root);

    if (!shouldResetScroll && (prevRootScrollTop > 0 || (anchorCardId && prevAnchorViewportTop !== null))) {
      root.scrollTop = prevRootScrollTop;
      if (anchorCardId && prevAnchorViewportTop !== null && typeof root.querySelectorAll === "function") {
        let newAnchor = null;
        const nextCards = root.querySelectorAll("[data-sentinel-card-id]");
        for (let ci = 0; ci < nextCards.length; ci++) {
          if (nextCards[ci].getAttribute("data-sentinel-card-id") === anchorCardId) {
            newAnchor = nextCards[ci];
            break;
          }
        }
        if (newAnchor && typeof newAnchor.getBoundingClientRect === "function") {
          const deltaY = newAnchor.getBoundingClientRect().top - prevAnchorViewportTop;
          if (Math.abs(deltaY) > 0.5) {
            root.scrollTop = Math.max(0, root.scrollTop + deltaY);
          }
        }
      }
    }

    if (!state._hydratingSession) {
      scheduleSentinelSessionSave();
    }
  }

  function renderSentinelBodyInner(doc, root) {
    const zForTheme = getZotero();
    const activeFolderAccent = resolveLocalFolderAccentSpec(zForTheme && zForTheme.LibrarySentinel);
    root.setAttribute("data-theme", state.theme);
    root.setAttribute("data-folder-accent", activeFolderAccent.id);
    if (doc.documentElement) {
      doc.documentElement.setAttribute("data-theme", state.theme);
      doc.documentElement.style.background = state.theme === "light" ? "#f8fafc" : "#05070a";
      doc.documentElement.style.colorScheme = state.theme;
    }
    root.textContent = "";

    const header = el(doc, "div", "zls-header");
    const brand = el(doc, "div", "zls-brand aa-uhead is-workspace");
    brand.setAttribute("data-aa-tone", "sentinel");
    const logoHost = el(doc, "span", "zls-logo aa-uhead-bento");
    mountSentinelLogoBento(doc, logoHost, state.theme);
    brand.appendChild(logoHost);

    const titleStack = el(doc, "div", "aa-zws-title-stack aa-uhead-stack");
    const titleEl = el(doc, "h2", "zls-title aa-zws-title aa-uhead-title", "LIBRARY SENTINEL");
    const subEl = el(doc, "div", "zls-sub aa-uhead-sub zls-masthead-sub", "Literature Discovery & Hygiene");
    titleStack.appendChild(titleEl);
    titleStack.appendChild(subEl);
    brand.appendChild(titleStack);

    if (window.AporiaPipelineGuideZotero) {
      if (typeof window.AporiaPipelineGuideZotero.recordZoteroWorkspaceNav === "function") {
        const curTab = state.tab;
        const curChan = state.hygieneChannel || "apa";
        window.AporiaPipelineGuideZotero.recordZoteroWorkspaceNav(
          doc,
          curTab === "hygiene" ? ("tab:hygiene:" + curChan) : ("tab:" + curTab),
          () => {
            state.tab = curTab;
            state.hygieneChannel = curChan;
            render();
          }
        );
      }
      if (typeof window.AporiaPipelineGuideZotero.bindF4DoctorShortcut === "function") {
        window.AporiaPipelineGuideZotero.bindF4DoctorShortcut(doc, {
          stageId: "l0",
          sourcePluginId: "zotero-library-sentinel@asstrole",
          sourcePluginName: "Library Sentinel (Zotero)",
        });
      }
      window.AporiaPipelineGuideZotero.stackWorkspaceTitleAndStagePill(doc, titleEl, "l0-sentinel", {
        tone: "sentinel",
        selfTarget: "library-sentinel",
        microLabel: "SENTINEL",
        showWorkspaceRow: true,
      });
    }

    const openSentinelStudioGuide = () => {
      if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.openStudioGuideDialog === "function") {
        AporiaPipelineGuideZotero.openStudioGuideDialog(doc, "library-sentinel", {
          initialTab: resolveSentinelGuideInitialTab(),
          actions: [
            {
              label: "🧪 Load Sample Audit",
              accent: true,
              closeOnClick: true,
              onClick: () => {
                state.tab = "hygiene";
                loadSampleAuditDemo();
              },
            },
            {
              label: "↻ Scan Library",
              closeOnClick: true,
              onClick: () => {
                state.tab = "hygiene";
                void runScan();
              },
            },
          ],
        });
        return;
      }
      state.showGuide = !state.showGuide;
      render();
    };
    const guideBtn = (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero.createGuideIconButton)
      ? AporiaPipelineGuideZotero.createGuideIconButton(doc, {
          active: Boolean(state.showGuide),
          title: "Open Library Sentinel — Literature Discovery, Citation Chaser & Hygiene Visual Guide",
          onClick: openSentinelStudioGuide,
        })
      : el(doc, "button", `aa-guide-icon-btn${state.showGuide ? " is-active" : ""}`, "?");
    if (typeof AporiaPipelineGuideZotero === "undefined" || !AporiaPipelineGuideZotero.createGuideIconButton) {
      guideBtn.setAttribute("title", "Open Library Sentinel — Visual Guide");
      guideBtn.addEventListener("click", openSentinelStudioGuide);
    }
    const brandRight = el(doc, "span", "zls-brand-right");
    const dualPdfLaunchBtn = el(doc, "button", "zls-btn zls-dual-pdf-launch-btn", "⚖️ Dual-PDF");
    dualPdfLaunchBtn.setAttribute("type", "button");
    dualPdfLaunchBtn.setAttribute(
      "title",
      "Open 2-Document Side-by-Side Dual-PDF Comparison Stage (Sync Scroll + Shared UV Skim Optical Lens)"
    );
    dualPdfLaunchBtn.addEventListener("click", () => {
      const z = getZotero();
      if (z && z.LibrarySentinel && typeof z.LibrarySentinel.openDualPdfComparison === "function") {
        z.LibrarySentinel.openDualPdfComparison({ parentWin: window });
      }
    });
    brandRight.appendChild(dualPdfLaunchBtn);
    if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.createBetaBadge === "function") {
      brandRight.appendChild(AporiaPipelineGuideZotero.createBetaBadge(doc, {
        stageId: "l0",
        sourcePluginId: "zotero-library-sentinel@asstrole",
        sourcePluginName: "Library Sentinel (Zotero)",
      }));
    }
    if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.createCaptureCartButton === "function") {
      brandRight.appendChild(AporiaPipelineGuideZotero.createCaptureCartButton(doc));
    }
    if (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero.createDoctorIconButton) {
      brandRight.appendChild(AporiaPipelineGuideZotero.createDoctorIconButton(doc, {
        stageId: "l0",
        sourcePluginId: "zotero-library-sentinel@asstrole",
        sourcePluginName: "Library Sentinel (Zotero)",
      }));
    }
    brandRight.appendChild(guideBtn);
    const openSentCc = () => {
      try {
        const z = getZotero();
        const cc = z && z.TaxonomyTriage && z.TaxonomyTriage.api && z.TaxonomyTriage.api.openCommandCenterWindow;
        if (typeof cc === "function") {
          cc({ parentWin: window, tab: "objectives" });
        } else {
          state.statusMsg = "Aporia Atelier — install Taxonomy Triage to open Command Center.";
          render();
        }
      } catch (_) {}
    };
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
    aaSeal.addEventListener("click", openSentCc);
    aaPair.appendChild(aaSeal);
    brandRight.appendChild(aaPair);

    const headerTop = el(doc, "div", "zls-header-top");
    headerTop.appendChild(brand);
    headerTop.appendChild(brandRight);
    header.appendChild(headerTop);

    if (String(state.chaserText || "").trim() && !state.chaserQueue.length) {
      rebuildChaserQueueOffline();
    }

    const primaryTabs = el(doc, "div", "zls-tabs zls-primary-tabs is-active-" + state.tab);
    primaryTabs.setAttribute("role", "tablist");
    primaryTabs.setAttribute("aria-label", "Library Sentinel Workspaces");
    const primaryTabDefs = [
      {
        id: "frontier",
        cls: "is-tab-frontier",
        label: "OpenAlex & Snowballing" + (state.frontierResults.length > 0 ? (" (" + state.frontierResults.length + ")") : ""),
        tip: "OpenAlex & Snowballing — Topic search, Study Seeds, Cited By / References snowballing, and multi-collection broadcast import (Ctrl+1)",
      },
      {
        id: "chaser",
        cls: "is-tab-chaser",
        label: "Citation & Bibliography Chaser" + (state.chaserQueue.length > 0 ? (" (" + state.chaserQueue.length + ")") : ""),
        tip: "Citation & Bibliography Chaser — Whole-file PDF/Note harvester & Crossref/OpenAlex verifier (Ctrl+2)",
      },
      {
        id: "hygiene",
        cls: "is-tab-hygiene",
        label: "Library Hygiene",
        tip: "Library Hygiene — 7-channel offline APA 7, Preprints, Full Text PDFs, Duplicates, Tag Case, PDF Filenames & Metadata Gaps cockpit (Ctrl+3)",
      },
    ];
    for (let ti = 0; ti < primaryTabDefs.length; ti++) {
      const td = primaryTabDefs[ti];
      const isAct = state.tab === td.id;
      const tb = el(doc, "button", "zls-channel-tab zls-primary-tab " + td.cls + (isAct ? " is-active" : ""));
      tb.setAttribute("type", "button");
      tb.setAttribute("role", "tab");
      tb.setAttribute("data-tab", td.id);
      tb.setAttribute("aria-selected", isAct ? "true" : "false");
      tb.setAttribute("tabindex", isAct ? "0" : "-1");
      tb.setAttribute("title", td.tip);
      tb.appendChild(el(doc, "span", "zls-tab-led"));
      tb.appendChild(el(doc, "span", "zls-tab-lbl", td.label));
      tb.addEventListener("click", () => {
        if (state.tab !== td.id) state._resetScrollOnNextRender = true;
        state.tab = td.id;
        render();
        if (td.id === "hygiene" && !state.report && !state.scanning && !state.demoMode) {
          void runScan();
        }
      });
      primaryTabs.appendChild(tb);
    }
    header.appendChild(primaryTabs);
    root.appendChild(header);

    if (state.statusMsg) {
      root.appendChild(el(doc, "div", "zls-sub", state.statusMsg));
    }

    if (state.showGuide) {
      const guideBox = el(doc, "div", "zls-card");
      guideBox.appendChild(el(doc, "strong", "", "Library Sentinel — Literature Discovery, Citation Chaser & Hygiene Guide"));
      guideBox.appendChild(el(doc, "div", "zls-sub", "1. OpenAlex & Snowballing: Query OpenAlex topics, click Study Seeds, or trace Cited By (forward) and References (backward) snowballing with $0.00 local lens filtering and 1-click Zotero + OA PDF import."));
      guideBox.appendChild(el(doc, "div", "zls-sub", "2. Citation & Bibliography Chaser: Harvest any Zotero PDF's References section offline ($0.00) or paste bibliography lines — matching owned Zotero items immediately before verifying unowned works via Crossref & OpenAlex and linking dc:relation."));
      guideBox.appendChild(el(doc, "div", "zls-sub", "3. Library Hygiene: 100% offline 7-channel audit across APA 7 sentence-case titles, preprint journal upgrades, missing full-text PDFs, duplicate DOI/title clusters, tag case-collisions, opaque PDF filenames, and metadata gaps."));
      root.appendChild(guideBox);
    }

    const s = (state.report && state.report.summary) || { healthScore: 100, totalItems: 0, apaCount: 0, metadataGapCount: 0, preprintCount: 0, missingPdfCount: 0, duplicateGroupCount: 0, tagCollisionCount: 0, attachmentRenameCount: 0 };
    const core = window.LibrarySentinelCore;

    if (state.tab === "frontier") {
      const destCatalogForTop = buildSentinelDestinationCatalog(true, false);
      const resolvedTopFrontierDest = resolveSentinelDest(destCatalogForTop, state.frontierDestId || state.frontierTargetMode || "inbox");
      if (resolvedTopFrontierDest && !state.frontierDestId) {
        state.frontierDestId = resolvedTopFrontierDest.destId;
      }

      if (core && typeof core.summarizeFrontierTelemetry === "function") {
        const tel = core.summarizeFrontierTelemetry(state.frontierResults || []);
        const bezelCard = el(doc, "div", "zls-annun-bezel");
        const annunHead = el(doc, "div", "zls-annun-head");
        annunHead.appendChild(el(doc, "span", "zls-annun-kicker", "LITERATURE DISCOVERY TELEMETRY DECK · CLICK ANY LENS TO FILTER RESULTS ($0.00)"));
        annunHead.appendChild(
          el(
            doc,
            "span",
            "zls-annun-readout",
            tel.total > 0 ? (tel.oaPdfCount + "/" + tel.total + " OA PDF · " + tel.newToLibraryCount + " NEW") : "STANDBY"
          )
        );
        bezelCard.appendChild(annunHead);

        const telDeck = el(doc, "div", "zls-frontier-tel-deck");
        const gPod = el(doc, "div", "zls-frontier-gauge-pod");
        const gHost = el(doc, "span", "zls-gauge-svg");
        if (typeof core.renderFrontierTelemetryGaugeSVG === "function") {
          mountSvgMarkupZls(doc, gHost, core.renderFrontierTelemetryGaugeSVG(tel, state.theme));
        }
        gPod.appendChild(gHost);
        const gCopy = el(doc, "span", "zls-gauge-copy");
        gCopy.appendChild(el(doc, "span", "zls-gauge-kicker", "OA FULL TEXT"));
        gCopy.appendChild(el(doc, "span", "zls-gauge-val", tel.total > 0 ? (tel.oaPct + "%") : "—"));
        gPod.appendChild(gCopy);
        telDeck.appendChild(gPod);

        const corpusLabel =
          state.frontierTotalCount > tel.total
            ? (tel.total + " / " + state.frontierTotalCount.toLocaleString() + " WORKS")
            : (tel.total + " WORK" + (tel.total === 1 ? "" : "S"));
        const lensSpecs = [
          { id: "all", kicker: "LOADED CORPUS", val: corpusLabel, tone: tel.total > 0 ? "is-cyan" : "" },
          { id: "oa", kicker: "OA PDF READY", val: tel.oaPdfCount + " FULL TEXT", tone: tel.oaPdfCount > 0 ? "is-ok" : "" },
          { id: "new", kicker: "NEW TO LIBRARY", val: tel.newToLibraryCount + " UNOWNED", tone: tel.newToLibraryCount > 0 ? "is-ok" : "" },
          { id: "impact", kicker: "HIGH-IMPACT 10+", val: tel.highImpactCount + " CITED 10+", tone: tel.highImpactCount > 0 ? "is-violet" : "" },
        ];
        const lensGrid = el(doc, "div", "zls-frontier-lens-grid");
        for (let li = 0; li < lensSpecs.length; li++) {
          const lp = lensSpecs[li];
          const isPressed = state.frontierLens === lp.id;
          const lampBtn = el(
            doc,
            "button",
            "zls-annun-lamp" + (lp.tone === "is-ok" ? " is-ok" : "") + (isPressed ? " is-selected" : "")
          );
          lampBtn.setAttribute("type", "button");
          lampBtn.setAttribute("aria-pressed", isPressed ? "true" : "false");
          const lTop = el(doc, "div", "zls-annun-lamp-top");
          lTop.appendChild(el(doc, "span", "zls-annun-led" + (lp.tone ? (" " + lp.tone) : "")));
          lTop.appendChild(el(doc, "span", "zls-annun-lamp-kicker", lp.kicker));
          lampBtn.appendChild(lTop);
          lampBtn.appendChild(el(doc, "div", "zls-annun-lamp-val", lp.val));
          lampBtn.addEventListener("click", () => {
            state.frontierLens = isPressed && lp.id !== "all" ? "all" : lp.id;
            render();
          });
          lensGrid.appendChild(lampBtn);
        }
        telDeck.appendChild(lensGrid);
        bezelCard.appendChild(telDeck);
        root.appendChild(bezelCard);
      }

      root.appendChild(
        renderGlobalImportDestAndTagBox(doc, {
          heading: "Import Discovered Works Into Zotero or Local Folder",
          resolvedDest: resolvedTopFrontierDest,
          currentDestId: state.frontierDestId || (resolvedTopFrontierDest && resolvedTopFrontierDest.destId) || "",
          onPickDest: (picked) => {
            if (!picked) return;
            state.frontierDestId = picked.destId;
            state.chaserDestId = picked.destId;
            state.frontierTargetMode = picked.kind === "inbox"
              ? "inbox"
              : picked.kind === "root"
              ? "root"
              : picked.kind === "local-folder"
              ? picked.destId
              : ("col:" + picked.collectionId);
            render();
          },
        })
      );
    } else if (state.tab === "chaser") {
      const chaserCatalogForTop = buildSentinelDestinationCatalog(true, false);
      const chaserTopDest = resolveSentinelDest(
        chaserCatalogForTop,
        state.chaserDestId || state.frontierDestId || (state.collectionID ? "active" : "inbox")
      );
      if (chaserTopDest && !state.chaserDestId) state.chaserDestId = chaserTopDest.destId;

      const qTotal = state.chaserQueue.length;
      const qOwned = state.chaserQueue.filter((e) => Boolean(e.existingItem || (e.verifiedCandidate && e.verifiedCandidate.existingItem) || state.chaserImportedById.has(e.id))).length;
      const qVerified = state.chaserQueue.filter((e) => Boolean(e.verifiedCandidate && !e.existingItem && !e.verifiedCandidate.existingItem && !state.chaserImportedById.has(e.id))).length;
      const qNew = Math.max(0, qTotal - qOwned);
      const qOwnedPct = qTotal > 0 ? Math.round((qOwned / qTotal) * 100) : 0;
      const activeChaserLens = state.chaserHideOwned ? "new" : (state.chaserLens || "all");
      const bezelCard = el(doc, "div", "zls-annun-bezel");
      const annunHead = el(doc, "div", "zls-annun-head");
      annunHead.appendChild(el(doc, "span", "zls-annun-kicker", "CITATION CHASER TELEMETRY DECK · CLICK ANY LENS TO FILTER REFERENCES ($0.00)"));
      const citedReadout = state.chaserCitedInTextTotal > 0 ? (" · " + state.chaserCitedInTextTotal + " IN-TEXT CITES") : "";
      annunHead.appendChild(
        el(
          doc,
          "span",
          "zls-annun-readout",
          qTotal > 0 ? (qTotal + " PARSED · " + qOwned + " IN LIBRARY · " + qVerified + " VERIFIED" + citedReadout) : "STANDBY"
        )
      );
      bezelCard.appendChild(annunHead);

      const telDeck = el(doc, "div", "zls-frontier-tel-deck");
      const gPod = el(doc, "div", "zls-frontier-gauge-pod");
      const gSvgWrap = el(doc, "span", "zls-gauge-svg");
      if (core && typeof core.renderFrontierTelemetryGaugeSVG === "function") {
        mountSvgMarkupZls(
          doc,
          gSvgWrap,
          core.renderFrontierTelemetryGaugeSVG(
            { total: qTotal, oaPct: qOwnedPct, mode: "chaser", count: qOwned },
            state.theme,
            { mode: "chaser", count: qOwned }
          )
        );
      }
      gPod.appendChild(gSvgWrap);
      const gCopy = el(doc, "span", "zls-gauge-copy");
      gCopy.appendChild(el(doc, "span", "zls-gauge-kicker", "IN LIBRARY"));
      gCopy.appendChild(el(doc, "span", "zls-gauge-val", qTotal > 0 ? (qOwnedPct + "%") : "—"));
      gPod.appendChild(gCopy);
      telDeck.appendChild(gPod);

      const chaserLensSpecs = [
        { id: "all", kicker: "PARSED QUEUE", val: qTotal + " REF" + (qTotal === 1 ? "" : "S"), tone: qTotal > 0 ? "is-cyan" : "" },
        { id: "owned", kicker: "IN LIBRARY ($0.00)", val: qOwned + " OWNED", tone: qOwned > 0 ? "is-ok" : "" },
        { id: "new", kicker: "NEW TO LIBRARY", val: qNew + " UNOWNED", tone: qNew > 0 ? "is-ok" : "" },
        { id: "verified", kicker: "VERIFIED READY", val: qVerified + " VERIFIED", tone: qVerified > 0 ? "is-violet" : "" },
      ];
      const chaserLensGrid = el(doc, "div", "zls-frontier-lens-grid");
      for (let cli = 0; cli < chaserLensSpecs.length; cli++) {
        const clp = chaserLensSpecs[cli];
        const isPressed = activeChaserLens === clp.id;
        const lampBtn = el(
          doc,
          "button",
          "zls-annun-lamp" + (clp.tone === "is-ok" ? " is-ok" : "") + (isPressed ? " is-selected" : "")
        );
        lampBtn.setAttribute("type", "button");
        lampBtn.setAttribute("aria-pressed", isPressed ? "true" : "false");
        const lTop = el(doc, "div", "zls-annun-lamp-top");
        lTop.appendChild(el(doc, "span", "zls-annun-led" + (clp.tone ? (" " + clp.tone) : "")));
        lTop.appendChild(el(doc, "span", "zls-annun-lamp-kicker", clp.kicker));
        lampBtn.appendChild(lTop);
        lampBtn.appendChild(el(doc, "div", "zls-annun-lamp-val", clp.val));
        lampBtn.addEventListener("click", () => {
          const nextLens = isPressed && clp.id !== "all" ? "all" : clp.id;
          state.chaserLens = nextLens;
          state.chaserHideOwned = nextLens === "new";
          render();
        });
        chaserLensGrid.appendChild(lampBtn);
      }
      telDeck.appendChild(chaserLensGrid);
      bezelCard.appendChild(telDeck);
      root.appendChild(bezelCard);

      root.appendChild(
        renderGlobalImportDestAndTagBox(doc, {
          heading: "Citation & Bibliography Chaser — Select Zotero or Local Folder Destination",
          resolvedDest: chaserTopDest,
          currentDestId: state.chaserDestId || (chaserTopDest && chaserTopDest.destId) || "",
          onPickDest: (picked) => {
            if (!picked) return;
            state.chaserDestId = picked.destId;
            state.frontierDestId = picked.destId;
            render();
          },
        })
      );
    } else {
      // Tab 3: Library Hygiene Cockpit + 6-Lamp Clickable HYGIENE TELEMETRY ANNUNCIATOR (Zero Nested Sub-Tabs)
      const cockpit = el(doc, "div", "zls-hygiene-cockpit");
      const cockpitLeft = el(doc, "div", "zls-hygiene-cockpit-left");
      const hasReport = Boolean(state.report && state.report.summary);
      const hScore = hasReport ? Math.max(0, Math.min(100, Number(state.report.summary.healthScore) || 0)) : 100;
      const hTone = !hasReport ? "is-ok" : hScore >= 85 ? "is-ok" : hScore >= 60 ? "is-warn" : "is-bad";
      const pod = el(doc, "div", "zls-score zls-gauge-pod " + hTone);
      const svgHost = el(doc, "span", "zls-gauge-svg");
      const NS = "http://www.w3.org/2000/svg";
      const gSvg = doc.createElementNS(NS, "svg");
      gSvg.setAttribute("viewBox", "0 0 42 26");
      gSvg.setAttribute("width", "38");
      gSvg.setAttribute("height", "23");
      gSvg.setAttribute("aria-hidden", "true");
      const gTrack = doc.createElementNS(NS, "path");
      gTrack.setAttribute("d", "M 5 22 A 16 16 0 0 1 37 22");
      gTrack.setAttribute("fill", "none");
      gTrack.setAttribute("stroke", "currentColor");
      gTrack.setAttribute("stroke-opacity", "0.2");
      gTrack.setAttribute("stroke-width", "3.3");
      gTrack.setAttribute("stroke-linecap", "round");
      gSvg.appendChild(gTrack);
      const gArc = doc.createElementNS(NS, "path");
      gArc.setAttribute("d", "M 5 22 A 16 16 0 0 1 37 22");
      gArc.setAttribute("fill", "none");
      gArc.setAttribute("stroke", "currentColor");
      gArc.setAttribute("stroke-width", "3.3");
      gArc.setAttribute("stroke-linecap", "round");
      gArc.setAttribute("stroke-dasharray", "50.27");
      gArc.setAttribute("stroke-dashoffset", (50.27 * (1 - (hasReport ? hScore : 0) / 100)).toFixed(2));
      gSvg.appendChild(gArc);
      const gAng = Math.PI * (1 - (hasReport ? hScore : 0) / 100);
      const gNeedle = doc.createElementNS(NS, "line");
      gNeedle.setAttribute("x1", "21");
      gNeedle.setAttribute("y1", "22");
      gNeedle.setAttribute("x2", (21 + 11.5 * Math.cos(gAng)).toFixed(2));
      gNeedle.setAttribute("y2", (22 - 11.5 * Math.sin(gAng)).toFixed(2));
      gNeedle.setAttribute("stroke", "currentColor");
      gNeedle.setAttribute("stroke-width", "1.5");
      gNeedle.setAttribute("stroke-linecap", "round");
      gSvg.appendChild(gNeedle);
      const gHub = doc.createElementNS(NS, "circle");
      gHub.setAttribute("cx", "21");
      gHub.setAttribute("cy", "22");
      gHub.setAttribute("r", "2.1");
      gHub.setAttribute("fill", "currentColor");
      gSvg.appendChild(gHub);
      svgHost.appendChild(gSvg);
      pod.appendChild(svgHost);
      const gCopy = el(doc, "span", "zls-gauge-copy");
      gCopy.appendChild(el(doc, "span", "zls-gauge-kicker", "HYGIENE INDEX"));
      gCopy.appendChild(el(doc, "span", "zls-gauge-val", hasReport ? (hScore + "/100") : (state.scanning ? "SCAN…" : "—/100")));
      pod.appendChild(gCopy);
      cockpitLeft.appendChild(pod);

      cockpitLeft.appendChild(
        el(
          doc,
          "span",
          "zls-lcd-readout",
          hasReport
            ? ((state.report.summary.totalItems ?? 0) + " ITEMS · " + (state.demoMode ? "SAMPLE DEMO" : "0 NETWORK CALLS"))
            : (state.scanning ? "SCANNING OFFLINE…" : "OFFLINE READY")
        )
      );
      cockpit.appendChild(cockpitLeft);

      const cockpitRight = el(doc, "div", "zls-hygiene-cockpit-right");
      const scopeCatalog = buildSentinelDestinationCatalog(false, true);
      const zForScope = getZotero();
      const defLibID = Number(state.libraryID) || ((zForScope && zForScope.Libraries && zForScope.Libraries.userLibraryID) || 1);
      const curScopeSel = state.scopeDestId
        || (state.collectionID ? ("lib:" + defLibID + "::col:" + state.collectionID) : ("lib:" + defLibID + "::root"));
      const resolvedScopeDest = scopeCatalog ? resolveSentinelDest(scopeCatalog, curScopeSel) : null;
      cockpitRight.appendChild(el(doc, "span", "zls-frontier-kicker", "SCOPE:"));
      cockpitRight.appendChild(
        renderZlsDestinationTriggerButton(
          doc,
          resolvedScopeDest,
          () => {
            openSentinelDestinationPickerModal({
              heading: "Library Sentinel — Choose Audit Library or Collection Scope",
              includeInbox: false,
              allowReadOnly: true,
              currentSelection: (resolvedScopeDest && resolvedScopeDest.destId) || curScopeSel,
              onPick: (picked) => {
                state.scopeDestId = picked.destId;
                state.libraryID = Number(picked.libraryID) || null;
                state.collectionID = picked.kind === "collection" && picked.collectionId ? Number(picked.collectionId) : null;
                state.scopeLabel = picked.kind === "collection"
                  ? (picked.isGroup ? (picked.libraryName + " / " + (picked.pathLabel || picked.targetLabel)) : (picked.pathLabel || picked.targetLabel))
                  : picked.libraryName;
                void runScan();
              },
            });
          },
          { scopeMode: true, title: "Choose Personal or Shared Zotero Library or nested collection to audit (3-Mode Browser)" }
        )
      );

      const scanBtn = el(doc, "button", "zls-btn is-primary", state.scanning ? "Scanning…" : "Scan Library");
      scanBtn.setAttribute("type", "button");
      scanBtn.disabled = Boolean(state.scanning);
      scanBtn.addEventListener("click", () => { void runScan(); });
      cockpitRight.appendChild(scanBtn);

      const demoBtn = el(doc, "button", "zls-btn" + (state.demoMode ? " is-active" : ""), state.demoMode ? "Exit Demo" : "🧪 Sample Audit");
      demoBtn.setAttribute("type", "button");
      demoBtn.setAttribute("title", state.demoMode ? "Return to live Zotero library scan" : "Load read-only 6-item Sample Hygiene Audit (zero Zotero edits)");
      demoBtn.addEventListener("click", () => {
        if (state.demoMode) {
          state.demoMode = false;
          state.scopeLabel = "My Library";
          void runScan();
        } else {
          loadSampleAuditDemo();
        }
      });
      cockpitRight.appendChild(demoBtn);

      const buildHygieneMarkdownReport = () => {
        const rep = state.report || {};
        const sum = rep.summary || {};
        const dateStr = new Date().toISOString().slice(0, 10);
        const lines = [
          `# Library Sentinel Hygiene Audit — ${state.scopeLabel || "My Library"} (${dateStr})`,
          "",
          `- **Hygiene Index:** ${sum.healthScore ?? 100}/100 (${sum.totalItems ?? 0} items scanned)`,
          `- **APA 7 Title Issues:** ${sum.apaCount || 0}`,
          `- **Preprint Upgrades:** ${sum.preprintCount || 0}`,
          `- **Missing PDFs:** ${sum.missingPdfCount || 0}`,
          `- **Duplicate Groups:** ${sum.duplicateGroupCount || 0}`,
          `- **Tag Case Collisions:** ${sum.tagCollisionCount || 0}`,
          `- **Opaque PDF Filenames:** ${sum.attachmentRenameCount || 0}`,
          `- **Metadata Gaps:** ${sum.metadataGapCount || 0}`,
          "",
        ];
        if (Array.isArray(rep.apaIssues) && rep.apaIssues.length) {
          lines.push("## Proposed APA 7 Title Repairs", "");
          for (const it of rep.apaIssues.slice(0, 25)) {
            lines.push(`- \`${it.citekey || it.key || "item"}\`: "${it.title}" -> "${it.proposedTitle}"`);
          }
          lines.push("");
        }
        if (Array.isArray(rep.metadataGaps) && rep.metadataGaps.length) {
          lines.push("## Metadata Gaps", "");
          for (const mg of rep.metadataGaps.slice(0, 25)) {
            lines.push(`- \`${mg.citekey || mg.key || "item"}\` (${(mg.metadataGaps || []).join(", ")}): "${mg.title}"`);
          }
          lines.push("");
        }
        if (Array.isArray(rep.tagCollisions) && rep.tagCollisions.length) {
          lines.push("## Tag Case-Collisions", "");
          for (const tc of rep.tagCollisions.slice(0, 25)) {
            const vars = Array.isArray(tc.variants) ? tc.variants.map((v) => `${v.tag} (${v.count})`).join(", ") : "";
            const canonName = String(tc.canonicalTag || tc.canonical || "").trim();
            lines.push(`- **Canonical \`${canonName}\`**: ${vars}`);
          }
          lines.push("");
        }
        return lines.join("\n");
      };

      const appendBtnSvg = (btn, paths, labelText) => {
        const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("width", "12");
        svg.setAttribute("height", "12");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "2");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.style.marginRight = "4px";
        svg.style.verticalAlign = "-1.5px";
        for (const d of paths) {
          const p = doc.createElementNS("http://www.w3.org/2000/svg", "path");
          p.setAttribute("d", d);
          svg.appendChild(p);
        }
        btn.appendChild(svg);
        btn.appendChild(doc.createTextNode(labelText));
      };

      const copyReportBtn = el(doc, "button", "zls-btn");
      copyReportBtn.setAttribute("type", "button");
      appendBtnSvg(
        copyReportBtn,
        ["M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2", "M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z"],
        "Copy Report (.md)"
      );
      copyReportBtn.setAttribute("title", "Copy Library Sentinel hygiene audit summary as Markdown");
      copyReportBtn.addEventListener("click", () => {
        try {
          const md = buildHygieneMarkdownReport();
          const pgzRef = typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null;
          const safeMd = pgzRef && typeof pgzRef.scrubZoteroText === "function" ? pgzRef.scrubZoteroText(md) : md;
          copyStringSafeZls(safeMd);
          state.statusMsg = "Copied Library Sentinel hygiene report as Markdown.";
          render();
        } catch (_) {}
      });
      cockpitRight.appendChild(copyReportBtn);

      const hygDateISO = new Date().toISOString().slice(0, 10);
      const hygAssetId = "ext_sentinel_hygiene_" + hygDateISO;
      const isHygStaged = isZlsShareKitStaged(hygAssetId);
      const shareKitBtn = el(doc, "button", "zls-btn" + (isHygStaged ? " is-latched-emerald" : ""));
      shareKitBtn.setAttribute("type", "button");
      shareKitBtn.setAttribute("aria-pressed", isHygStaged ? "true" : "false");
      if (isHygStaged) {
        shareKitBtn.appendChild(el(doc, "span", "zls-latched-led"));
        shareKitBtn.appendChild(doc.createTextNode("✓ Share Kit"));
      } else {
        appendBtnSvg(
          shareKitBtn,
          ["M20 12v10H4V12", "M2 7h20v5H2z", "M12 22V7", "M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z", "M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"],
          "Share Kit"
        );
      }
      shareKitBtn.setAttribute(
        "title",
        isHygStaged
          ? "Hygiene Report staged in 🛒 Colleague Share Kit — click again to unload"
          : "Stage privacy-scrubbed Hygiene Audit Report (.md) into the Colleague Share Kit Cart"
      );
      shareKitBtn.addEventListener("click", () => {
        const md = buildHygieneMarkdownReport();
        void toggleZlsShareKitAsset({
          id: hygAssetId,
          title: "Library Sentinel Hygiene Report (" + (state.scopeLabel || "Library") + ")",
          fileName: "Sentinel_Hygiene_Report_" + hygDateISO + ".md",
          ext: ".md",
          stageId: "l0",
          sourceLabel: "Library Sentinel",
          content: md,
          tags: ["#library-sentinel", "#hygiene-audit"],
        });
      });
      cockpitRight.appendChild(shareKitBtn);
      cockpit.appendChild(cockpitRight);
      root.appendChild(cockpit);

      const activeHygChan = state.hygieneChannel || "apa";
      const bezelCard = el(doc, "div", "zls-annun-bezel");
      const annunHead = el(doc, "div", "zls-annun-head");
      annunHead.appendChild(
        el(doc, "span", "zls-annun-kicker", "HYGIENE TELEMETRY ANNUNCIATOR · " + String(state.scopeLabel || "MY LIBRARY").toUpperCase())
      );
      const lampSpecs = [
        { id: "apa", kicker: "APA 7 TITLES", count: s.apaCount || 0, okTxt: "CLEAN", warnTxt: (s.apaCount || 0) + " FIX" + ((s.apaCount || 0) === 1 ? "" : "ES") },
        { id: "preprints", kicker: "PREPRINTS", count: s.preprintCount || 0, okTxt: "PUBLISHED", warnTxt: (s.preprintCount || 0) + " PREPRINT" + ((s.preprintCount || 0) === 1 ? "" : "S") },
        { id: "missing-pdf", kicker: "FULL TEXT PDF", count: (s.missingPdfCount || 0) + (s.brokenLinkCount || 0) + (s.scannedPdfCount || 0), okTxt: "ATTACHED", warnTxt: ((s.missingPdfCount || 0) + (s.brokenLinkCount || 0) + (s.scannedPdfCount || 0)) + " ISSUE" + (((s.missingPdfCount || 0) + (s.brokenLinkCount || 0) + (s.scannedPdfCount || 0)) === 1 ? "" : "S") },
        { id: "duplicates", kicker: "DUPLICATES", count: s.duplicateGroupCount || 0, okTxt: "0 DUPES", warnTxt: (s.duplicateGroupCount || 0) + " GROUP" + ((s.duplicateGroupCount || 0) === 1 ? "" : "S") },
        { id: "tags", kicker: "TAG CASE", count: (s.tagCollisionCount || 0) + (s.fuzzyTagClusterCount || 0) + (s.publisherAutoTagCount || 0), okTxt: "UNIFIED", warnTxt: ((s.tagCollisionCount || 0) + (s.fuzzyTagClusterCount || 0) + (s.publisherAutoTagCount || 0)) + " COLLISION" + (((s.tagCollisionCount || 0) + (s.fuzzyTagClusterCount || 0) + (s.publisherAutoTagCount || 0)) === 1 ? "" : "S") },
        { id: "filenames", kicker: "PDF FILENAMES", count: s.attachmentRenameCount || 0, okTxt: "CLEAN", warnTxt: (s.attachmentRenameCount || 0) + " OPAQUE" },
        { id: "gaps", kicker: "METADATA GAPS", count: s.metadataGapCount || 0, okTxt: "COMPLETE", warnTxt: (s.metadataGapCount || 0) + " GAP" + ((s.metadataGapCount || 0) === 1 ? "" : "S") },
      ];
      const cleanLampCount = lampSpecs.filter((l) => l.count === 0).length;
      const meterRight = el(doc, "div", "zls-annun-meter-wrap");
      const segTrack = el(doc, "div", "zls-annun-segs");
      for (let si = 0; si < lampSpecs.length; si++) {
        segTrack.appendChild(el(doc, "span", "zls-annun-seg " + (lampSpecs[si].count === 0 ? "is-ok" : "is-warn")));
      }
      meterRight.appendChild(segTrack);
      meterRight.appendChild(
        el(doc, "span", "zls-annun-readout", cleanLampCount + "/7 CLEAN · " + (hasReport ? (s.healthScore ?? 100) + "/100" : "STANDBY"))
      );
      annunHead.appendChild(meterRight);
      bezelCard.appendChild(annunHead);

      const lampGrid = el(doc, "div", "zls-annun-grid");
      for (let li = 0; li < lampSpecs.length; li++) {
        const lp = lampSpecs[li];
        const tone = lp.count === 0 ? "is-ok" : "is-warn";
        const isSelected = activeHygChan === lp.id;
        const lampBtn = el(doc, "button", "zls-annun-lamp " + tone + (isSelected ? " is-selected" : ""));
        lampBtn.setAttribute("type", "button");
        lampBtn.setAttribute("data-channel", lp.id);
        lampBtn.setAttribute("aria-pressed", isSelected ? "true" : "false");
        lampBtn.setAttribute("title", "Click to inspect " + lp.kicker);
        const lTop = el(doc, "div", "zls-annun-lamp-top");
        lTop.appendChild(el(doc, "span", "zls-annun-led " + tone));
        lTop.appendChild(el(doc, "span", "zls-annun-lamp-kicker", lp.kicker));
        lampBtn.appendChild(lTop);
        lampBtn.appendChild(el(doc, "div", "zls-annun-lamp-val", lp.count === 0 ? lp.okTxt : lp.warnTxt));
        lampBtn.addEventListener("click", () => {
          state.hygieneChannel = lp.id;
          state.hygieneVisibleLimit = 60;
          render();
        });
        lampGrid.appendChild(lampBtn);
      }
      bezelCard.appendChild(lampGrid);
      root.appendChild(bezelCard);
    }

    const makeZlsRockerInto = (hostBar, label, isOn, tip, onToggle) => {
      const sw = el(doc, "button", "zls-rocker-switch" + (isOn ? " is-on" : ""));
      sw.setAttribute("type", "button");
      sw.setAttribute("aria-pressed", isOn ? "true" : "false");
      sw.setAttribute("title", tip);
      sw.appendChild(el(doc, "span", "zls-rocker-led"));
      sw.appendChild(el(doc, "span", "zls-rocker-lbl", label));
      sw.appendChild(el(doc, "span", "zls-rocker-state", isOn ? "ON" : "OFF"));
      sw.addEventListener("click", onToggle);
      hostBar.appendChild(sw);
      return sw;
    };

    const listOpenZoteroReaderPdfTabs = () => {
      const z = getZotero();
      const readers = z && z.Reader && Array.isArray(z.Reader._readers) ? z.Reader._readers : [];
      const out = [];
      const seen = new Set();
      for (let i = 0; i < readers.length; i++) {
        const r = readers[i];
        if (!r || !r.itemID || r._isTabClosed) continue;
        const att = z.Items && typeof z.Items.get === "function" ? z.Items.get(r.itemID) : null;
        if (att && att.deleted) continue;
        const parent = att && att.parentID && z.Items && typeof z.Items.get === "function" ? z.Items.get(att.parentID) : null;
        const target = parent && !parent.deleted ? parent : att;
        const targetId = target && target.id ? Number(target.id) : Number(r.itemID);
        if (seen.has(targetId)) continue;
        seen.add(targetId);
        let title = String(r.title || "");
        try {
          if (target && typeof target.getField === "function") {
            const ft = String(target.getField("title") || "").trim();
            if (ft) title = ft;
          }
        } catch (_) {}
        if (!title) title = "Open Reader PDF #" + targetId;
        out.push({
          itemID: targetId,
          attachmentID: Number(r.itemID),
          key: String((target && target.key) || ""),
          title,
          displayTitle: title,
        });
      }
      return out;
    };

    const renderWorkbenchDrawerShell = (cfg) => {
      const shell = el(doc, "div", "zls-workbench-shell");
      const railStack = el(doc, "div", "zls-drawer-rail-stack");
      const rails = Array.isArray(cfg.rails) ? cfg.rails : [];
      for (let ri = 0; ri < rails.length; ri++) {
        const rl = rails[ri];
        const isOpen = cfg.activeDrawerId === rl.id;
        const railNode = el(
          doc,
          "div",
          "zls-drawer-rail " +
            (rl.toneCls || "is-rail-teal") +
            (isOpen ? " is-open" : "") +
            (rl.isModeActive ? " is-mode-active" : "")
        );
        railNode.setAttribute("data-drawer", rl.id);
        railNode.setAttribute("role", "button");
        railNode.setAttribute("tabindex", "0");
        railNode.setAttribute("aria-expanded", isOpen ? "true" : "false");
        if (rl.tip) railNode.setAttribute("title", rl.tip);

        const expBtn = el(doc, "button", "zls-drawer-expand-btn", isOpen ? "◀" : "▶");
        expBtn.setAttribute("type", "button");
        expBtn.setAttribute("tabindex", "-1");
        expBtn.setAttribute("aria-hidden", "true");
        railNode.appendChild(expBtn);
        railNode.appendChild(el(doc, "span", "zls-drawer-rail-led"));
        railNode.appendChild(el(doc, "span", "zls-drawer-vlabel", rl.vlabel));

        const toggleThis = (ev) => {
          if (ev) {
            ev.preventDefault();
            ev.stopPropagation();
          }
          cfg.onToggle(isOpen ? "" : rl.id);
        };
        railNode.addEventListener("click", toggleThis);
        railNode.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") toggleThis(ev);
        });
        railStack.appendChild(railNode);
      }
      shell.appendChild(railStack);

      const stage = el(doc, "div", "zls-workbench-stage");
      const openRail = rails.find((r) => r.id === cfg.activeDrawerId) || null;
      if (openRail) {
        const openDrawer = el(doc, "div", "zls-open-drawer " + (openRail.drawerToneCls || "is-drawer-teal"));
        openDrawer.setAttribute("data-open-drawer", openRail.id);
        const dHead = el(doc, "div", "zls-open-drawer-head");
        dHead.appendChild(el(doc, "span", "zls-open-drawer-title", openRail.title || openRail.vlabel));
        const foldBtn = el(doc, "button", "zls-btn zls-drawer-fold-btn", "◀ Fold");
        foldBtn.setAttribute("type", "button");
        foldBtn.setAttribute("title", "Fold drawer flush into the 36px left rail");
        foldBtn.addEventListener("click", () => cfg.onToggle(""));
        dHead.appendChild(foldBtn);
        openDrawer.appendChild(dHead);

        const dBody = el(doc, "div", "zls-open-drawer-body");
        if (typeof openRail.renderBody === "function") openRail.renderBody(dBody);
        openDrawer.appendChild(dBody);
        stage.appendChild(openDrawer);
      }

      stage.appendChild(cfg.resultsMain);
      shell.appendChild(stage);
      return shell;
    };

    const renderMultiSelectBatchBar = (cfg) => {
      const bar = el(doc, "div", "zls-selection-batch-bar");
      bar.appendChild(el(doc, "span", "zls-sel-batch-count", cfg.count + " selected:"));

      const setDestBtn = el(doc, "button", "zls-btn zls-batch-set-dest-btn is-zotero-dest-blue");
      setDestBtn.setAttribute("type", "button");
      setDestBtn.setAttribute("title", "Assign a Zotero Collection, Shared Library, or Local Disk Folder to all " + cfg.count + " checked items");
      const setDestIco = el(doc, "span", "zls-card-dest-ico is-zotero-dest-blue");
      setDestIco.appendChild(createZlsDestSvgIcon(doc, "folder", 12));
      setDestBtn.appendChild(setDestIco);
      setDestBtn.appendChild(el(doc, "span", "", "Set Destination (" + cfg.count + ") ▾"));
      setDestBtn.addEventListener("click", () => {
        openSentinelDestinationPickerModal({
          heading: "Set Destination for " + cfg.count + " Selected Items",
          includeInbox: true,
          allowLocalFolder: true,
          allowResetDefault: true,
          globalDefaultLabel: cfg.globalShortLabel || "_Frontier_Inbox",
          currentDestId: cfg.currentGlobalDestId || "",
          onSelectDest: (picked) => cfg.onSetDestination(picked ? picked.destId : ""),
          onResetDefault: () => cfg.onSetDestination(""),
        });
      });
      bar.appendChild(setDestBtn);

      const addTagBtn = el(doc, "button", "zls-btn", "🏷️ Add Tag (" + cfg.count + ") ▾");
      addTagBtn.setAttribute("type", "button");
      addTagBtn.setAttribute("aria-haspopup", "dialog");
      addTagBtn.setAttribute("aria-expanded", "false");
      addTagBtn.setAttribute("title", "Add Zotero import tag(s) to all " + cfg.count + " checked items");
      addTagBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        openZlsTagPickerPopover(doc, addTagBtn, {
          heading: "ADD TAG TO " + cfg.count + " SELECTED ITEMS",
          getTags: () => [],
          onPickSingleTag: (pickedTokens) => {
            cfg.onAddTags(pickedTokens);
          },
        });
      });
      bar.appendChild(addTagBtn);

      const impSelBtn = el(
        doc,
        "button",
        "zls-btn is-import-violet",
        cfg.busy ? "Broadcasting…" : ("+ Import Selected (" + cfg.count + ")")
      );
      impSelBtn.setAttribute("type", "button");
      impSelBtn.disabled = Boolean(cfg.busy);
      impSelBtn.addEventListener("click", () => cfg.onImportSelected());
      bar.appendChild(impSelBtn);

      const clrSelBtn = el(doc, "button", "zls-btn", "Clear ✓");
      clrSelBtn.setAttribute("type", "button");
      clrSelBtn.addEventListener("click", () => cfg.onClearSelection());
      bar.appendChild(clrSelBtn);
      return bar;
    };

    const list = el(doc, "div", "zls-list");
    if (state.tab === "chaser") {
      const z = getZotero();
      const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
      const hasTriage = Boolean(z && z.TaxonomyTriage && z.TaxonomyTriage.api);
      const chaserDestCatalog = buildSentinelDestinationCatalog(true, false);
      const chaserGlobalDest = resolveSentinelDest(
        chaserDestCatalog,
        state.chaserDestId || state.frontierDestId || (state.collectionID ? "active" : "inbox")
      );
      const chaserGlobalShort = formatShortDestLabel(chaserGlobalDest);
      const selectedSeed = sentApi && typeof sentApi.getSelectedZoteroSeedItem === "function"
        ? sentApi.getSelectedZoteroSeedItem()
        : null;

      if (String(state.chaserText || "").trim() && !state.chaserQueue.length) {
        rebuildChaserQueueOffline();
      }
      if (state.chaserActiveDrawer === undefined) {
        state.chaserActiveDrawer = state.chaserQueue.length > 0 ? "" : "harvest";
      }
      if (state.chaserActiveDrawer === "import") {
        state.chaserActiveDrawer = "rules";
      }

      const unverifiedNewCount = state.chaserQueue.filter(
        (e) => !e.verifiedCandidate && !e.existingItem && !state.chaserImportedById.has(e.id)
      ).length;
      const ownedOfflineCount = state.chaserQueue.filter((e) => Boolean(e.existingItem || (e.verifiedCandidate && e.verifiedCandidate.existingItem) || state.chaserImportedById.has(e.id))).length;
      const ownedNoPdfCount = state.chaserQueue.filter((e) => {
        const cand = e.verifiedCandidate || null;
        const impRec = state.chaserImportedById.get(e.id) || null;
        const exRec = (cand && cand.existingItem) || e.existingItem || null;
        if (!impRec && !exRec) return false;
        const libSt = e.libraryStatus || buildLocalEntryLibraryStatus(exRec);
        const hasPdf = Boolean((impRec && impRec.attachedPdf) || (libSt && libSt.hasPdf) || (exRec && exRec.hasPdf));
        return !hasPdf;
      }).length;
      const qTotal = state.chaserQueue.length;
      const activeChaserLens = state.chaserHideOwned ? "new" : (state.chaserLens || "all");
      const rawLineCount = state.chaserText
        ? state.chaserText.split(/\r?\n/).filter((ln) => ln.trim()).length
        : state.chaserQueue.length;
      const openReaderTabs = listOpenZoteroReaderPdfTabs();

      const runZlsWholeFileHarvest = async (paperObj) => {
        if (!paperObj || !paperObj.itemID || !sentApi || typeof sentApi.harvestBibliographyFromItem !== "function") return;
        state.chaserSelectedPaper = paperObj;
        state.chaserPaperCleared = false;
        state.chaserHarvesting = true;
        state.chaserError = "";
        render();
        try {
          if (!getLibraryItemsForFrontierMatch().length && typeof sentApi.auditLibrary === "function") {
            try { await sentApi.auditLibrary(); } catch (_) {}
          }
          const res = await sentApi.harvestBibliographyFromItem(paperObj.itemID);
          if (!res || !res.ok || (!res.sectionText && !(Array.isArray(res.entries) && res.entries.length))) {
            state.chaserHarvestedLabel = "";
            state.chaserError = (res && res.error) || "Could not detect references or citations in this PDF or Note.";
            return;
          }
          applyStructuredHarvestToChaserState(res, paperObj);
          const ownedNow = state.chaserQueue.filter((q) => Boolean(q.existingItem)).length;
          state.statusMsg =
            "Harvested " +
            state.chaserQueue.length +
            " reference(s) from " +
            (state.chaserHarvestedLabel || "document") +
            (ownedNow ? (" · " + ownedNow + " already in Zotero ($0.00)") : "") +
            (state.chaserCitedInTextTotal > 0 ? (" · " + state.chaserCitedInTextTotal + " in-text citation(s)") : "") +
            ".";
        } finally {
          state.chaserHarvesting = false;
          render();
        }
      };

      const runZlsLocalFileHarvest = async (preloadedRes) => {
        if (!sentApi) return;
        state.chaserHarvesting = true;
        state.chaserError = "";
        render();
        try {
          if (!getLibraryItemsForFrontierMatch().length && typeof sentApi.auditLibrary === "function") {
            try { await sentApi.auditLibrary(); } catch (_) {}
          }
          const res = preloadedRes || (typeof sentApi.pickAndHarvestLocalFile === "function" ? await sentApi.pickAndHarvestLocalFile(window) : null);
          if (!res || res.cancelled) return;
          if (!res.ok) {
            state.chaserError = res.error || "Could not harvest references from local file.";
            return;
          }
          state.chaserSelectedPaper = {
            itemID: null,
            key: "",
            isLocalFile: true,
            sourceType: "local",
            localPath: String(res.localPath || res.filePath || state.chaserLocalFilePath || ""),
            title: res.sourceTitle || "Local File",
            displayTitle: res.sourceTitle || "Local File",
            label: res.sourceTitle || "Local File",
          };
          state.chaserPaperCleared = false;
          applyStructuredHarvestToChaserState(res, {
            displayTitle: res.sourceTitle || "Local File",
            title: res.sourceTitle || "Local File",
          });
          const ownedNow = state.chaserQueue.filter((q) => Boolean(q.existingItem)).length;
          state.statusMsg =
            "Harvested " +
            state.chaserQueue.length +
            " reference(s) from local file " +
            (res.sourceTitle || "") +
            (ownedNow ? (" · " + ownedNow + " already in Zotero ($0.00)") : "") +
            ".";
        } finally {
          state.chaserHarvesting = false;
          render();
        }
      };

      if (state.chaserPendingHarvestItemID && !state.chaserHarvesting) {
        const pendingItemId = state.chaserPendingHarvestItemID;
        state.chaserPendingHarvestItemID = null;
        setTimeout(() => {
          void runZlsWholeFileHarvest({ itemID: pendingItemId, title: "Selected Zotero Item" });
        }, 15);
      }

      const currentHarvPaper = state.chaserSelectedPaper || (!state.chaserPaperCleared ? selectedSeed : null) || null;
      const isCurrentHarvLocal = Boolean(
        currentHarvPaper &&
        (currentHarvPaper.isLocalFile ||
          currentHarvPaper.sourceType === "local" ||
          (!currentHarvPaper.itemID && !currentHarvPaper.key && (state.chaserLocalFilePath || currentHarvPaper.title)))
      );
      const currentHarvDisplay = currentHarvPaper
        ? stripLeadingSourceEmoji(currentHarvPaper.displayTitle || currentHarvPaper.title || currentHarvPaper.label || "Selected Source")
        : "";
      const isCurrentZlsHarvested = Boolean(
        state.chaserHarvestedLabel &&
        ((currentHarvPaper && currentHarvPaper.itemID && Number(state.chaserCitingItemID) === Number(currentHarvPaper.itemID)) ||
          (state.chaserLocalFilePath && currentHarvPaper && !currentHarvPaper.itemID))
      );

      const runZlsVerifyTargets = async (maxBatch) => {
        if (!state.chaserQueue.length) rebuildChaserQueueOffline();
        if (!state.chaserQueue.length) {
          state.chaserError = "Harvest a PDF / Note / .md file or paste bibliography lines in the left drawer first (or click 🧪 Load Sample (4)).";
          render();
          return;
        }
        state.chaserError = "";
        const unverified = state.chaserQueue.filter((e) => !e.verifiedCandidate && !e.existingItem && !state.chaserImportedById.has(e.id));
        let targets = unverified.length > 0 ? unverified : state.chaserQueue.slice();
        if (maxBatch && targets.length > maxBatch) targets = targets.slice(0, maxBatch);
        state.chaserBatchVerifying = true;
        state.chaserBatchCancel = false;
        state.chaserBatchDone = 0;
        state.chaserBatchTotal = targets.length;
        render();
        try {
          for (let ti = 0; ti < targets.length; ti++) {
            if (state.chaserBatchCancel) break;
            await verifySingleZlsChaserEntry(targets[ti]);
            state.chaserBatchDone = ti + 1;
            render();
          }
          if (core && typeof core.recordSessionTrailEvent === "function" && state.chaserQueue.length > 0) {
            const isHarv = state.chaserSourceKind === "harvest";
            state.activeSessionLedger = core.recordSessionTrailEvent(ensureActiveSessionLedger(), {
              kind: isHarv ? "harvest-file" : "paste-chaser",
              label: isHarv
                ? (state.chaserHarvestedLabel || "Harvested Document")
                : state.chaserSourceKind === "sample"
                ? "Sample Bibliography (4 refs)"
                : ("Pasted Bibliography (" + state.chaserQueue.length + " refs)"),
              filtersLabel: "Crossref + OpenAlex Verified",
              items: state.chaserQueue,
              resultCount: state.chaserQueue.length,
            });
          }
        } finally {
          state.chaserBatchVerifying = false;
          state.chaserBatchCancel = false;
          render();
        }
      };

      const runChaserBatchBroadcastImport = async (targets) => {
        const listToImport = (Array.isArray(targets) ? targets : []).filter((e) => {
          if (!e) return false;
          const cand = e.verifiedCandidate || null;
          const exRec = (cand && cand.existingItem) || e.existingItem || null;
          return !exRec && !state.chaserImportedById.has(e.id);
        });
        if (!listToImport.length) return;
        state.chaserBatchImporting = true;
        render();
        let count = 0;
        let pdfs = 0;
        let rels = 0;
        const destSet = new Set();
        let lastDest = "_Frontier_Inbox";
        try {
          for (let ti = 0; ti < listToImport.length; ti++) {
            state.statusMsg = "Broadcasting reference " + (ti + 1) + " of " + listToImport.length + "…";
            render();
            const rec = await importSingleZlsChaserEntry(listToImport[ti], true, { allowFallback: true });
            if (rec) {
              count++;
              if (rec.attachedPdf) pdfs++;
              if (rec.linkedRelation) rels++;
              if (rec.collectionName) {
                lastDest = rec.collectionName;
                destSet.add(rec.collectionName);
              }
            }
          }
          const destSummary = destSet.size > 1
            ? ("across " + destSet.size + " destinations")
            : ("into " + lastDest);
          state.statusMsg =
            "Broadcast " +
            count +
            " chased reference(s) " +
            destSummary +
            (pdfs ? (" · " + pdfs + " OA PDF" + (pdfs === 1 ? "" : "s") + " attached") : "") +
            (rels ? (" · " + rels + " dc:relation linked") : "") +
            ".";
        } finally {
          state.chaserBatchImporting = false;
          render();
        }
      };

      const appendVerifyButtonsInto = (hostRow) => {
        if (state.chaserBatchVerifying) {
          const stopBtn = el(
            doc,
            "button",
            "zls-btn is-active",
            "✕ Stop (" + state.chaserBatchDone + "/" + state.chaserBatchTotal + ")"
          );
          stopBtn.setAttribute("type", "button");
          stopBtn.addEventListener("click", () => { state.chaserBatchCancel = true; });
          hostRow.appendChild(stopBtn);
        } else if (unverifiedNewCount > 25) {
          const verPair = el(doc, "span", "zls-verify-pair");
          const ver25Btn = el(doc, "button", "zls-btn is-primary is-verify-primary", "Verify Next 25 New");
          ver25Btn.setAttribute("type", "button");
          ver25Btn.addEventListener("click", () => { void runZlsVerifyTargets(25); });
          verPair.appendChild(ver25Btn);

          const verAllLargeBtn = el(doc, "button", "zls-btn is-verify-secondary", "Verify All New (" + unverifiedNewCount + ")");
          verAllLargeBtn.setAttribute("type", "button");
          verAllLargeBtn.addEventListener("click", () => { void runZlsVerifyTargets(0); });
          verPair.appendChild(verAllLargeBtn);
          hostRow.appendChild(verPair);
        } else if (qTotal > 0) {
          const verAllLabel = unverifiedNewCount > 0
            ? ("Verify All New (" + unverifiedNewCount + ")")
            : ("Re-Verify All (" + state.chaserQueue.length + ")");
          const verAllBtn = el(doc, "button", "zls-btn is-primary is-verify-primary", verAllLabel);
          verAllBtn.setAttribute("type", "button");
          verAllBtn.addEventListener("click", () => { void runZlsVerifyTargets(0); });
          hostRow.appendChild(verAllBtn);
        }
      };

      const clearChaserWorkspace = (wipeGlobalTags) => {
        state.chaserText = "";
        state.chaserQueue = [];
        state.chaserSelectedIds = new Set();
        state.chaserHarvestedLabel = "";
        state.chaserSelectedPaper = null;
        state.chaserPaperCleared = true;
        state.chaserSourceKind = "";
        state.chaserStructuredFormat = "";
        state.chaserStructuredFilename = "";
        state.chaserHarvestMode = "";
        state.chaserLocalFilePath = "";
        state.chaserCitedInTextTotal = 0;
        state.chaserCitingItemID = null;
        state.chaserCitingItemKey = "";
        state.chaserCitingTitle = "";
        state.chaserLinkDcRelation = false;
        state.chaserItemDestOverrides = new Map();
        state.chaserItemTagOverrides = new Map();
        state.chaserImportedById = new Map();
        state.chaserLinkedItemIds = new Set();
        state.chaserExpandedAbstracts = new Set();
        state.chaserEditingId = "";
        state.chaserEditDraft = "";
        state.chaserRawDrawerOpen = false;
        state.chaserLocalFilter = "";
        state.chaserLens = "all";
        state.chaserHideOwned = false;
        state.chaserError = "";
        if (wipeGlobalTags === true) {
          state.globalImportTags = [];
        }
        if (!state.chaserActiveDrawer) state.chaserActiveDrawer = "harvest";
        render();
      };

      // ── Tab 2 Left-Folding 4-Rail Stack ──
      const chaserRails = [
        {
          id: "harvest",
          vlabel: state.chaserSourceKind === "harvest" && qTotal > 0 ? ("● Harvest (" + qTotal + ")") : "Harvest File",
          title: "Harvest File",
          toneCls: "is-rail-teal",
          drawerToneCls: "is-drawer-teal",
          isModeActive: state.chaserSourceKind === "harvest" && qTotal > 0,
          tip: "Whole-File PDF, Zotero Note & Local File Harvester ($0.00 offline library match)",
          renderBody: (dBody) => {
            const sec = el(doc, "div", "zls-drawer-section");
            sec.appendChild(el(doc, "span", "zls-frontier-kicker is-teal", "WHOLE-FILE PDF, NOTE & LOCAL HARVESTER"));
            sec.appendChild(
              el(
                doc,
                "span",
                "zls-frontier-box-hint",
                isCurrentZlsHarvested
                  ? ("Harvested from " + state.chaserHarvestedLabel)
                  : "Pick any Zotero PDF, Zotero Note (@citekeys / DOIs / refs), or local .pdf / .md file."
              )
            );
            const openHarvesterModal = (extraOpts) => {
              const eo = extraOpts && typeof extraOpts === "object" ? extraOpts : {};
              void openSentinelHarvestSourceBrowserModal({
                heading: eo.heading || "Whole-File Reference Harvester — 3-Mode Source Browser",
                initialMode: eo.initialMode || "search",
                initialQuickFilter: eo.initialQuickFilter || "all",
                currentItemID: !isCurrentHarvLocal ? ((currentHarvPaper && currentHarvPaper.itemID) || state.chaserCitingItemID) : null,
                currentKey: !isCurrentHarvLocal ? ((currentHarvPaper && currentHarvPaper.key) || state.chaserCitingItemKey) : "",
                currentPaper: !isCurrentHarvLocal ? currentHarvPaper : null,
                currentLocalSource: isCurrentHarvLocal ? currentHarvPaper : null,
                onPickSource: (picked) => {
                  if (!picked) {
                    state.chaserSelectedPaper = null;
                    state.chaserLocalFilePath = "";
                    state.chaserHarvestedLabel = "";
                    state.chaserPaperCleared = true;
                    render();
                    return;
                  }
                  state.chaserSelectedPaper = picked;
                  state.chaserLocalFilePath = "";
                  state.chaserPaperCleared = false;
                  void runZlsWholeFileHarvest(picked);
                },
                onPickLocalHarvestResult: (localRes) => {
                  void runZlsLocalFileHarvest(localRes);
                },
              });
            };
            const harvPicker = renderSentinelSourcePickerTrigger(doc, {
              hasSelection: Boolean(currentHarvPaper),
              isLocal: isCurrentHarvLocal,
              isGroup: Boolean(currentHarvPaper && currentHarvPaper.isGroup),
              disabled: Boolean(state.chaserHarvesting),
              title: "Open 3-Mode Harvester Source Browser (Search All · Zotero Collections · Local File & Active)",
              displayText: state.chaserHarvesting
                ? ("Harvesting references from " + (currentHarvDisplay || "source") + "…")
                : (currentHarvDisplay || "Browse Source (PDF / Note / Local File)…"),
              pillText: state.chaserHarvesting ? "Reading…" : "3-Mode Browser ▾",
              onOpen: () => openHarvesterModal(),
            });
            sec.appendChild(harvPicker);

            const btnRow = el(doc, "div", "zls-row");
            const harvExecBtn = el(doc, "button", "zls-btn is-primary", state.chaserHarvesting ? "Harvesting…" : "📚 Harvest Whole File");
            harvExecBtn.setAttribute("type", "button");
            harvExecBtn.disabled = (!currentHarvPaper || !currentHarvPaper.itemID) || Boolean(state.chaserHarvesting);
            harvExecBtn.setAttribute(
              "title",
              currentHarvPaper && currentHarvPaper.itemID
                ? ("Harvest whole PDF / Note references & in-text citation counts ($0.00 offline) from \"" + currentHarvDisplay + "\"")
                : "Choose a Zotero PDF or Note in the 3-Mode Source Browser (or click Local PDF / .md…)"
            );
            harvExecBtn.addEventListener("click", () => {
              if (currentHarvPaper && currentHarvPaper.itemID) void runZlsWholeFileHarvest(currentHarvPaper);
            });
            btnRow.appendChild(harvExecBtn);

            const localPickBtn = el(doc, "button", "zls-btn zls-local-folder-choose-btn is-local-folder-dest");
            localPickBtn.setAttribute("type", "button");
            localPickBtn.disabled = Boolean(state.chaserHarvesting);
            localPickBtn.setAttribute("title", "Pick an unimported .pdf or .md manuscript file from disk to harvest its references before importing");
            localPickBtn.appendChild(createZlsDestSvgIcon(doc, "folder", 12));
            localPickBtn.appendChild(el(doc, "span", "", "Local PDF / .md…"));
            localPickBtn.addEventListener("click", () => { void runZlsLocalFileHarvest(null); });
            btnRow.appendChild(localPickBtn);

            const loadBibBtn = el(doc, "button", "zls-btn zls-load-structured-bib-btn", "📂 Load .ris / .bib / .nbib…");
            loadBibBtn.setAttribute("type", "button");
            loadBibBtn.disabled = Boolean(state.chaserHarvesting);
            loadBibBtn.setAttribute(
              "title",
              "Pre-Import Screening Sandbox: load up to 500 records from a .ris, .bib, or PubMed .nbib export ($0.00 offline library match + instant UV Skim abstracts, 0 HTTP calls)"
            );
            loadBibBtn.addEventListener("click", async () => {
              if (!sentApi || typeof sentApi.pickAndReadStructuredBibFile !== "function") return;
              state.chaserHarvesting = true;
              state.chaserError = "";
              render();
              try {
                if (!getLibraryItemsForFrontierMatch().length && typeof sentApi.auditLibrary === "function") {
                  try { await sentApi.auditLibrary(); } catch (_) {}
                }
                const picked = await sentApi.pickAndReadStructuredBibFile(window);
                if (!picked || picked.cancelled) return;
                if (!picked.ok) {
                  state.chaserError = picked.error || "Could not read .ris / .bib / .nbib file.";
                  return;
                }
                state.chaserStructuredFilename = String(picked.filename || "export.ris");
                state.chaserText = String(picked.text || "");
                state.chaserHarvestedLabel = state.chaserStructuredFilename;
                state.chaserLocalFilePath = String(picked.path || "");
                state.chaserCitingItemID = null;
                state.chaserCitingItemKey = "";
                state.chaserCitingTitle = "";
                state.chaserLinkDcRelation = false;
                state.chaserSelectedIds = new Set();
                state.chaserImportedById = new Map();
                state.chaserItemDestOverrides = new Map();
                state.chaserItemTagOverrides = new Map();
                state.chaserSourceKind = "pasted";
                rebuildChaserQueueOffline();
                if (!state.chaserQueue.length) {
                  state.chaserError = "No valid .ris, .bib, or .nbib bibliographic records found in \"" + state.chaserStructuredFilename + "\".";
                  return;
                }
                state.chaserActiveDrawer = "";
                const ownedNow = state.chaserQueue.filter((q) => Boolean(q.existingItem)).length;
                if (core && typeof core.recordSessionTrailEvent === "function") {
                  state.activeSessionLedger = core.recordSessionTrailEvent(ensureActiveSessionLedger(), {
                    kind: "ris-bib-import",
                    label: "Screened " + state.chaserStructuredFilename + " (" + state.chaserQueue.length + " records)",
                    filtersLabel: "$0.00 Pre-Import Sandbox (" + String(state.chaserStructuredFormat || "bib").toUpperCase() + ")",
                    items: state.chaserQueue,
                    resultCount: state.chaserQueue.length,
                  });
                }
                state.statusMsg =
                  "Loaded " +
                  state.chaserQueue.length +
                  " " +
                  String(state.chaserStructuredFormat || "bibliographic").toUpperCase() +
                  " record(s) from " +
                  state.chaserStructuredFilename +
                  (ownedNow ? (" · " + ownedNow + " already in Zotero ($0.00)") : "") +
                  " · 0 HTTP calls.";
              } finally {
                state.chaserHarvesting = false;
                render();
              }
            });
            btnRow.appendChild(loadBibBtn);
            sec.appendChild(btnRow);
            dBody.appendChild(sec);
          },
        },
        {
          id: "reader",
          vlabel: "PDF Reader",
          title: "PDF Reader",
          toneCls: "is-rail-sky",
          drawerToneCls: "is-drawer-sky",
          isModeActive: openReaderTabs.length > 0,
          tip: "Open or chase directly from Zotero 11 PDF Reader tabs",
          renderBody: (dBody) => {
            const sec = el(doc, "div", "zls-drawer-section");
            sec.appendChild(el(doc, "span", "zls-frontier-kicker is-sky", "OPEN / CHASE FROM ZOTERO PDF READER"));
            sec.appendChild(
              el(
                doc,
                "span",
                "zls-frontier-box-hint",
                "Click 📚 Harvest Refs in the PDF Reader top toolbar, or highlight any reference to click 🔎 Chase."
              )
            );
            sec.appendChild(
              renderSentinelSourcePickerTrigger(doc, {
                hasSelection: Boolean(currentHarvPaper),
                isLocal: isCurrentHarvLocal,
                isGroup: Boolean(currentHarvPaper && currentHarvPaper.isGroup),
                disabled: Boolean(state.chaserHarvesting),
                title: "Open 3-Mode PDF & Source Browser (Search All · Zotero Collections · Local File & Active)",
                displayText: currentHarvDisplay || "Browse Zotero PDF or Local File…",
                pillText: "3-Mode Browser ▾",
                onOpen: () => {
                  void openSentinelHarvestSourceBrowserModal({
                    heading: "PDF Reader & Reference Harvester — 3-Mode Source Browser",
                    initialQuickFilter: "pdf",
                    currentItemID: !isCurrentHarvLocal ? ((currentHarvPaper && currentHarvPaper.itemID) || state.chaserCitingItemID) : null,
                    currentKey: !isCurrentHarvLocal ? ((currentHarvPaper && currentHarvPaper.key) || state.chaserCitingItemKey) : "",
                    currentPaper: !isCurrentHarvLocal ? currentHarvPaper : null,
                    currentLocalSource: isCurrentHarvLocal ? currentHarvPaper : null,
                    onPickSource: (picked) => {
                      if (!picked) {
                        state.chaserSelectedPaper = null;
                        state.chaserLocalFilePath = "";
                        state.chaserHarvestedLabel = "";
                        state.chaserPaperCleared = true;
                        render();
                        return;
                      }
                      state.chaserSelectedPaper = picked;
                      state.chaserLocalFilePath = "";
                      state.chaserPaperCleared = false;
                      void runZlsWholeFileHarvest(picked);
                    },
                    onPickLocalHarvestResult: (localRes) => {
                      void runZlsLocalFileHarvest(localRes);
                    },
                  });
                },
              })
            );
            if (openReaderTabs.length > 0) {
              const rList = el(doc, "div", "zls-drawer-reader-list");
              for (let ri = 0; ri < openReaderTabs.length; ri++) {
                const rt = openReaderTabs[ri];
                const rCard = el(doc, "div", "zls-drawer-reader-item");
                rCard.appendChild(el(doc, "div", "zls-drawer-reader-title", "📖 " + rt.displayTitle));
                const rActs = el(doc, "div", "zls-row");
                const hBtn = el(doc, "button", "zls-btn is-primary", "📚 Harvest Refs");
                hBtn.setAttribute("type", "button");
                hBtn.addEventListener("click", () => {
                  void runZlsWholeFileHarvest({ itemID: rt.itemID, key: rt.key, title: rt.title, displayTitle: rt.displayTitle });
                });
                rActs.appendChild(hBtn);
                if (sentApi && typeof sentApi.openItemPdfInReader === "function") {
                  const fBtn = el(doc, "button", "zls-btn", "Focus PDF");
                  fBtn.setAttribute("type", "button");
                  fBtn.addEventListener("click", () => {
                    void sentApi.openItemPdfInReader(rt.itemID, rt.attachmentID, { openInWindow: false });
                  });
                  rActs.appendChild(fBtn);
                }
                rCard.appendChild(rActs);
                rList.appendChild(rCard);
              }
              sec.appendChild(rList);
            }
            const openTargetId =
              (currentHarvPaper && currentHarvPaper.itemID) ||
              state.chaserCitingItemID ||
              (!state.chaserPaperCleared && selectedSeed && selectedSeed.itemID) ||
              null;
            if (openTargetId && sentApi && typeof sentApi.openItemPdfInReader === "function") {
              const openRow = el(doc, "div", "zls-row");
              const openPdfTabBtn = el(doc, "button", "zls-btn", "📖 Open Selected PDF");
              openPdfTabBtn.setAttribute("type", "button");
              openPdfTabBtn.setAttribute("title", "Open selected paper's PDF in Zotero Reader alongside Library Sentinel");
              openPdfTabBtn.addEventListener("click", () => {
                void sentApi.openItemPdfInReader(openTargetId, null, { openInWindow: false });
              });
              openRow.appendChild(openPdfTabBtn);

              const openPdfWinBtn = el(doc, "button", "zls-btn", "⧉ PDF Window");
              openPdfWinBtn.setAttribute("type", "button");
              openPdfWinBtn.setAttribute("title", "Open PDF in a standalone Zotero Reader window");
              openPdfWinBtn.addEventListener("click", () => {
                void sentApi.openItemPdfInReader(openTargetId, null, { openInWindow: true });
              });
              openRow.appendChild(openPdfWinBtn);
              sec.appendChild(openRow);
            } else if (!openReaderTabs.length) {
              sec.appendChild(
                el(doc, "div", "zls-sub", "No PDF tabs are open in Zotero Reader yet — select an item with a PDF in Zotero to open it in 1 click.")
              );
            }
            dBody.appendChild(sec);
          },
        },
        {
          id: "paste",
          vlabel: state.chaserSourceKind !== "harvest" && rawLineCount > 0 ? ("● Raw (" + rawLineCount + ")") : "Paste Lines",
          title: "Paste Lines",
          toneCls: "is-rail-amber",
          drawerToneCls: "is-drawer-amber",
          isModeActive: state.chaserSourceKind !== "harvest" && rawLineCount > 0,
          tip: "Paste or edit raw reference lines ($0.00 offline library match)",
          renderBody: (dBody) => {
            const sec = el(doc, "div", "zls-drawer-section");
            sec.appendChild(el(doc, "span", "zls-frontier-kicker", "PASTE OR EDIT RAW REFERENCE LINES"));
              sec.appendChild(
                el(doc, "span", "zls-frontier-box-hint", "Paste 1–250 numbered, APA/Chicago, @citekey, arXiv, or DOI lines — or paste up to 500 .ris, .bib, or PubMed .nbib records ($0.00 offline match).")
              );
              const ta = el(doc, "textarea", "zls-input zls-textarea zls-chaser-hero-textarea");
              ta.setAttribute("rows", "6");
              ta.setAttribute(
                "placeholder",
                "1. Sweller, J. (1988). Cognitive load during problem solving. https://doi.org/10.1207/s15516709cog1202_4\n2. Kahneman, D., & Tversky, A. (1979). Prospect theory. https://doi.org/10.2307/1914185"
              );
              ta.value = state.chaserText;
              ta.addEventListener("input", () => {
                state.chaserText = ta.value;
                state.chaserHarvestedLabel = "";
                state.chaserStructuredFilename = "";
                state.chaserSourceKind = "pasted";
                rebuildChaserQueueOffline();
              });
              sec.appendChild(ta);

              const actRow = el(doc, "div", "zls-row");
              const parseBtn = el(doc, "button", "zls-btn is-primary", "Parse Lines");
              parseBtn.setAttribute("type", "button");
              parseBtn.addEventListener("click", async () => {
                if (!getLibraryItemsForFrontierMatch().length && sentApi && typeof sentApi.auditLibrary === "function") {
                  try { await sentApi.auditLibrary(); } catch (_) {}
                }
                state.chaserStructuredFilename = "";
                state.chaserSourceKind = "pasted";
                rebuildChaserQueueOffline();
                if (state.chaserQueue.length > 0) {
                  state.chaserActiveDrawer = "";
                  if (core && typeof core.recordSessionTrailEvent === "function") {
                    const isStruct = Boolean(state.chaserStructuredFormat);
                    state.activeSessionLedger = core.recordSessionTrailEvent(ensureActiveSessionLedger(), {
                      kind: isStruct ? "ris-bib-import" : "paste-chaser",
                      label: isStruct
                        ? ("Screened " + state.chaserStructuredFormat.toUpperCase() + " Export (" + state.chaserQueue.length + " records)")
                        : ("Pasted Bibliography (" + state.chaserQueue.length + " refs)"),
                      filtersLabel: "$0.00 Offline Parse",
                      items: state.chaserQueue,
                      resultCount: state.chaserQueue.length,
                    });
                  }
                }
                render();
              });
            actRow.appendChild(parseBtn);

            const sampleBtn = el(doc, "button", "zls-btn", "🧪 Load Sample (4)");
            sampleBtn.setAttribute("type", "button");
            sampleBtn.setAttribute("title", "Load a 4-reference mixed bibliography block to test instant $0.00 offline parsing & verification");
            sampleBtn.addEventListener("click", () => {
              state.chaserText = [
                "1. Sweller, J. (1988). Cognitive load during problem solving: Effects on learning. Cognitive Science, 12(2), 257–285. https://doi.org/10.1207/s15516709cog1202_4",
                "2. Kahneman, D., & Tversky, A. (1979). Prospect theory: An analysis of decision under risk. Econometrica, 47(2), 263–291. https://doi.org/10.2307/1914185",
                "3. Ostrom, E. (1990). Governing the commons: The evolution of institutions for collective action. Cambridge University Press.",
                "4. Vaswani, A., Shazeer, N., Parmar, N., et al. (2017). Attention is all you need. Advances in Neural Information Processing Systems, 30. arXiv:1706.03762",
              ].join("\n");
              state.chaserHarvestedLabel = "";
              state.chaserSourceKind = "sample";
              state.chaserCitingItemID = null;
              state.chaserCitingItemKey = "";
              state.chaserCitingTitle = "";
              state.chaserLinkDcRelation = false;
              state.chaserSelectedPaper = null;
              state.chaserPaperCleared = true;
              state.chaserLocalFilePath = "";
              state.chaserError = "";
              state.chaserLens = "all";
              state.chaserHideOwned = false;
              rebuildChaserQueueOffline();
              if (state.chaserQueue.length > 0) {
                state.chaserActiveDrawer = "";
              }
              render();
            });
            actRow.appendChild(sampleBtn);

            if (state.chaserText || state.chaserQueue.length || state.chaserCitingItemID || currentHarvPaper) {
              const clrBtn = el(doc, "button", "zls-btn", "Clear");
              clrBtn.setAttribute("type", "button");
              clrBtn.addEventListener("click", () => clearChaserWorkspace(false));
              actRow.appendChild(clrBtn);
            }
            sec.appendChild(actRow);
            dBody.appendChild(sec);
          },
        },
        {
          id: "rules",
          vlabel: state.chaserCitingItemID ? "● Intake Rules" : "Intake Rules",
          title: "Intake Rules",
          toneCls: "is-rail-violet",
          drawerToneCls: "is-drawer-violet",
          isModeActive: Boolean(state.chaserCitingItemID),
          tip: "OA PDF, APA 7 title casing, and optional Zotero 'Related' source paper link",
          renderBody: (dBody) => {
            const citeSec = el(doc, "div", "zls-drawer-section");
            citeSec.appendChild(el(doc, "span", "zls-frontier-kicker is-violet", "🔗 LINK TO SOURCE PAPER IN ZOTERO (OPTIONAL)"));
            citeSec.appendChild(
              el(
                doc,
                "span",
                "zls-frontier-box-hint",
                "When harvesting references from a paper in your Zotero library, optionally connect newly imported items to that source paper under Zotero's 'Related' tab (also shown as citation links in Taxonomy Constellation)."
              )
            );
            const openCitingPaperBrowser = () => {
              void openSentinelPaperPickerModal({
                heading: "Link to Source Paper in Zotero (Optional)",
                sub: "Connect newly imported items to this source paper under Zotero's 'Related' tab.",
                currentItemID: state.chaserCitingItemID,
                currentKey: state.chaserCitingItemKey,
                currentPaper: state.chaserCitingItemID
                  ? {
                      itemID: state.chaserCitingItemID,
                      key: state.chaserCitingItemKey,
                      title: String(state.chaserCitingTitle || state.chaserCitingItemKey || "Selected Zotero Item"),
                    }
                  : null,
                onPick: (picked) => {
                  if (!picked) {
                    state.chaserCitingItemID = null;
                    state.chaserCitingItemKey = "";
                    state.chaserCitingTitle = "";
                    state.chaserLinkDcRelation = false;
                  } else {
                    state.chaserCitingItemID = picked.itemID || null;
                    state.chaserCitingItemKey = picked.key || "";
                    state.chaserCitingTitle = picked.title || picked.label || "";
                    state.chaserLinkDcRelation = true;
                  }
                  render();
                },
              });
            };
            const hasCitingPaper = Boolean(state.chaserCitingItemID);
            const srcTitleFull = hasCitingPaper
              ? stripLeadingSourceEmoji(state.chaserCitingTitle || state.chaserCitingItemKey || "Selected Zotero Item")
              : "";
            if (!hasCitingPaper) {
              citeSec.appendChild(
                el(doc, "div", "zls-source-link-empty", "None — standalone import (no Zotero Related link)")
              );
            }
            const citingPickerCard = renderSentinelSourcePickerTrigger(doc, {
              hasSelection: hasCitingPaper,
              isLocal: false,
              title: hasCitingPaper
                ? ("Selected source paper: " + srcTitleFull + " — click to change in 3-Mode Zotero Paper Browser")
                : "Open 3-Mode Zotero Paper Browser (Search All · Zotero Collections · Active & Shared)",
              displayText: hasCitingPaper ? srcTitleFull : "Pick Source Paper in Zotero…",
              pillText: "3-Mode Browser ▾",
              onOpen: openCitingPaperBrowser,
            });
            citeSec.appendChild(citingPickerCard);

            const citeRow = el(doc, "div", "zls-row");
            if (hasCitingPaper) {
              const unlinkBtn = el(doc, "button", "zls-btn zls-unlink-source-btn", "✕ Unlink");
              unlinkBtn.setAttribute("type", "button");
              unlinkBtn.setAttribute("title", "Unlink source paper and return to standalone import (no Zotero Related link)");
              unlinkBtn.addEventListener("click", () => {
                state.chaserCitingItemID = null;
                state.chaserCitingItemKey = "";
                state.chaserCitingTitle = "";
                state.chaserLinkDcRelation = false;
                render();
              });
              citeRow.appendChild(unlinkBtn);
            }
            if (selectedSeed && selectedSeed.itemID && Number(selectedSeed.itemID) !== Number(state.chaserCitingItemID)) {
              const useSelBtn = el(doc, "button", "zls-btn", "Use Selected Zotero Item");
              useSelBtn.setAttribute("type", "button");
              useSelBtn.addEventListener("click", () => {
                state.chaserCitingItemID = selectedSeed.itemID;
                state.chaserCitingItemKey = selectedSeed.key || "";
                state.chaserCitingTitle = selectedSeed.title || selectedSeed.label || "Selected Item";
                state.chaserLinkDcRelation = true;
                render();
              });
              citeRow.appendChild(useSelBtn);
            }
            if (citeRow.children.length > 0) {
              citeSec.appendChild(citeRow);
            }
            dBody.appendChild(citeSec);

            const rockSec = el(doc, "div", "zls-drawer-section");
            rockSec.appendChild(el(doc, "span", "zls-frontier-kicker", "IMPORT & HYGIENE ROCKERS"));
            const rockBar = el(doc, "div", "zls-rocker-bar");
            makeZlsRockerInto(
              rockBar,
              "Attach OA PDF",
              Boolean(state.chaserAttachOaPdf),
              "Resolve & attach Open-Access PDFs via OpenAlex + Unpaywall on import",
              () => { state.chaserAttachOaPdf = !state.chaserAttachOaPdf; render(); }
            );
            makeZlsRockerInto(
              rockBar,
              "APA 7 Title",
              Boolean(state.chaserApplyApa7),
              "Auto-clean chased titles to APA 7 sentence case on import",
              () => { state.chaserApplyApa7 = !state.chaserApplyApa7; render(); }
            );
            makeZlsRockerInto(
              rockBar,
              "Add Zotero \"Related\" Link",
              Boolean(state.chaserLinkDcRelation && state.chaserCitingItemID),
              "Connect newly imported items to the selected source paper under Zotero's 'Related' tab",
              () => {
                state.chaserLinkDcRelation = !state.chaserLinkDcRelation;
                render();
              }
            );
            rockSec.appendChild(rockBar);
            dBody.appendChild(rockSec);
            appendSessionAndProxyIntakeRules(doc, dBody, rockBar);
          },
        },
      ];

      // ── Tab 2 Main Results Console Starting at Pixel 1 ──
      const resultsMain = el(doc, "div", "zls-results-main");

      const unownedChaserList = state.chaserQueue.filter((e) => {
        if (
          state.hideSkippedWorks &&
          core &&
          typeof core.isWorkInSkippedList === "function" &&
          core.isWorkInSkippedList(state.skippedWorks, e)
        ) {
          return false;
        }
        const cand = e.verifiedCandidate || null;
        const exRec = (cand && cand.existingItem) || e.existingItem || null;
        return !exRec && !state.chaserImportedById.has(e.id);
      });
      const preselectedChaserList = unownedChaserList.filter((e) => {
        const hasDest = Boolean(e.targetDestId || state.chaserItemDestOverrides.get(e.id));
        const tgs = Array.isArray(e.importTags) ? e.importTags : (state.chaserItemTagOverrides.get(e.id) || []);
        return hasDest || tgs.length > 0;
      });
      const chaserSelectedEntries = unownedChaserList.filter((e) => state.chaserSelectedIds.has(e.id));

      // Pixel-1 Active Operation & Queue Deck
      const sourceTargetDrawer =
        state.chaserSourceKind === "pasted" ||
        state.chaserSourceKind === "sample" ||
        (!state.chaserStructuredFilename && String(state.chaserSourceKind || "").startsWith("structured-"))
          ? "paste"
          : "harvest";
      const chaserModeInfo = (() => {
        if (state.chaserHarvesting) {
          return {
            active: true,
            tone: "is-violet",
            label: "📚 HARVESTING · " + (state.chaserHarvestedLabel || "Extracting References…"),
          };
        }
        if (qTotal > 0) {
          if (String(state.chaserSourceKind || "").startsWith("structured-") || state.chaserStructuredFormat) {
            const fmtUpper = String(state.chaserStructuredFormat || "BIB").toUpperCase();
            return {
              active: true,
              tone: "is-ok",
              label:
                "📂 " +
                fmtUpper +
                " SCREENING SANDBOX · " +
                (state.chaserStructuredFilename ? (state.chaserStructuredFilename + " · ") : "") +
                qTotal +
                " record" +
                (qTotal === 1 ? "" : "s"),
            };
          }
          if (state.chaserSourceKind === "harvest" || state.chaserHarvestedLabel) {
            return {
              active: true,
              tone: "is-violet",
              label: "📚 WHOLE-FILE HARVEST · " + (state.chaserHarvestedLabel || "Document") + " · " + qTotal + " ref" + (qTotal === 1 ? "" : "s"),
            };
          }
          if (state.chaserSourceKind === "sample") {
            return {
              active: true,
              tone: "is-ok",
              label: "🧪 SAMPLE BIBLIOGRAPHY · " + qTotal + " refs",
            };
          }
          return {
            active: true,
            tone: "is-sky",
            label: "📋 PASTED REFERENCES · " + qTotal + " ref" + (qTotal === 1 ? "" : "s"),
          };
        }
        return {
          active: false,
          tone: "is-standby",
          label: "STANDBY · Open a left drawer to harvest a PDF/Note or paste reference lines",
        };
      })();

      const chOpBar = el(
        doc,
        "div",
        "zls-frontier-showing-lamp " + chaserModeInfo.tone + (chaserModeInfo.active ? " is-active" : " is-standby")
      );
      const chOpLeft = el(doc, "div", "zls-frontier-showing-left");
      chOpLeft.appendChild(el(doc, "span", "zls-annun-led " + (chaserModeInfo.tone === "is-sky" ? "is-cyan" : chaserModeInfo.tone)));
      chOpLeft.appendChild(
        el(
          doc,
          "span",
          "zls-annun-lamp-kicker zls-frontier-showing-kicker",
          state.chaserHarvesting ? "HARVESTING FILE:" : "SHOWING RESULTS FOR:"
        )
      );

      const modePillBtn = el(doc, "button", "zls-console-pill-btn" + (chaserModeInfo.tone === "is-violet" ? " is-violet-pill" : chaserModeInfo.tone === "is-sky" ? " is-sky-pill" : ""));
      modePillBtn.setAttribute("type", "button");
      modePillBtn.setAttribute("title", "Click to unfold or fold the active source drawer (" + (sourceTargetDrawer === "paste" ? "Paste Lines" : "Harvest File") + ")");
      modePillBtn.appendChild(el(doc, "span", "zls-console-pill-trunc", chaserModeInfo.label));
      modePillBtn.appendChild(el(doc, "span", "", "✎"));
      modePillBtn.addEventListener("click", () => {
        state.chaserActiveDrawer = state.chaserActiveDrawer === sourceTargetDrawer ? "" : sourceTargetDrawer;
        render();
      });
      chOpLeft.appendChild(modePillBtn);

      if (state.chaserCitingItemID && state.chaserQueue.length > 0) {
        const citePill = el(doc, "button", "zls-console-pill-btn is-violet-pill");
        citePill.setAttribute("type", "button");
        citePill.setAttribute("title", "Linked source paper in Zotero (Related link) — click to open Intake Rules drawer");
        citePill.appendChild(
          el(doc, "span", "zls-console-pill-trunc", "🔗 Source: " + String(state.chaserCitingTitle || state.chaserCitingItemKey || "Item").slice(0, 28))
        );
        citePill.addEventListener("click", () => {
          state.chaserActiveDrawer = state.chaserActiveDrawer === "rules" ? "" : "rules";
          render();
        });
        chOpLeft.appendChild(citePill);

        const topUnlinkBtn = el(doc, "button", "zls-frontier-mini-btn zls-unlink-source-btn", "✕ Unlink");
        topUnlinkBtn.setAttribute("type", "button");
        topUnlinkBtn.setAttribute("title", "Unlink source paper so imports run standalone without a Zotero Related link");
        topUnlinkBtn.addEventListener("click", () => {
          state.chaserCitingItemID = null;
          state.chaserCitingItemKey = "";
          state.chaserCitingTitle = "";
          state.chaserLinkDcRelation = false;
          render();
        });
        chOpLeft.appendChild(topUnlinkBtn);
      }
      chOpBar.appendChild(chOpLeft);

      const chOpRight = el(doc, "div", "zls-frontier-showing-right");
      appendVerifyButtonsInto(chOpRight);

      if (preselectedChaserList.length > 0 && preselectedChaserList.length < unownedChaserList.length) {
        const impPreBtn = el(
          doc,
          "button",
          "zls-btn is-import-violet",
          state.chaserBatchImporting ? "Broadcasting…" : ("📡 Import Preselected (" + preselectedChaserList.length + ")")
        );
        impPreBtn.setAttribute("type", "button");
        impPreBtn.disabled = state.chaserBatchImporting || state.chaserBatchVerifying;
        impPreBtn.setAttribute("title", "Broadcast only unowned references with preselected per-item collections or tags");
        impPreBtn.addEventListener("click", () => { void runChaserBatchBroadcastImport(preselectedChaserList); });
        chOpRight.appendChild(impPreBtn);
      }

      if (unownedChaserList.length > 0) {
        const impAllNewBtn = el(
          doc,
          "button",
          "zls-btn is-import-violet",
          state.chaserBatchImporting ? "Broadcasting…" : ("📥 Import All New (" + unownedChaserList.length + ")")
        );
        impAllNewBtn.setAttribute("type", "button");
        impAllNewBtn.disabled = state.chaserBatchImporting || state.chaserBatchVerifying;
        impAllNewBtn.setAttribute("title", "Broadcast all unowned references (and Open-Access PDFs) to their preselected destinations or global Import To target");
        impAllNewBtn.addEventListener("click", () => { void runChaserBatchBroadcastImport(unownedChaserList); });
        chOpRight.appendChild(impAllNewBtn);
      }

      const hasChaserResettableState = Boolean(
        qTotal > 0 ||
        String(state.chaserText || "").trim() ||
        currentHarvPaper ||
        state.chaserSelectedPaper ||
        state.chaserCitingItemID ||
        state.chaserHarvestedLabel ||
        state.chaserLocalFilePath ||
        String(state.chaserLocalFilter || "").trim() ||
        state.chaserLens !== "all" ||
        state.chaserHideOwned ||
        state.chaserSelectedIds.size > 0 ||
        state.chaserItemDestOverrides.size > 0 ||
        state.chaserItemTagOverrides.size > 0 ||
        (Array.isArray(state.globalImportTags) && state.globalImportTags.length > 0) ||
        state.chaserError
      );
      maybeRenderSentinelSnapshotsTrigger(doc, chOpRight);
      if (hasChaserResettableState && !state.chaserHarvesting) {
        const rstChBtn = el(doc, "button", "zls-frontier-mini-btn zls-reset-clean-btn", "↺ Reset");
        rstChBtn.setAttribute("type", "button");
        rstChBtn.setAttribute("title", "Reset Citation & Bibliography Chaser to a 100% clean slate with nothing preselected");
        rstChBtn.addEventListener("click", () => {
          state.statusMsg = "Reset Citation & Bibliography Chaser to a clean slate.";
          clearChaserWorkspace(true);
        });
        chOpRight.appendChild(rstChBtn);
      }
      chOpBar.appendChild(chOpRight);
      resultsMain.appendChild(chOpBar);

      if (state.chaserError) {
        resultsMain.appendChild(el(doc, "div", "zls-diff-old", state.chaserError));
      }

      if (chaserSelectedEntries.length > 0) {
        resultsMain.appendChild(
          renderMultiSelectBatchBar({
            count: chaserSelectedEntries.length,
            busy: state.chaserBatchImporting,
            globalShortLabel: chaserGlobalShort,
            currentGlobalDestId: (chaserGlobalDest && chaserGlobalDest.destId) || "",
            onSetDestination: (destId) => {
              for (let si = 0; si < chaserSelectedEntries.length; si++) {
                const ent = chaserSelectedEntries[si];
                ent.targetDestId = destId || "";
                if (destId) state.chaserItemDestOverrides.set(ent.id, destId);
                else state.chaserItemDestOverrides.delete(ent.id);
              }
              render();
            },
            onAddTags: (newTags) => {
              for (let si = 0; si < chaserSelectedEntries.length; si++) {
                const ent = chaserSelectedEntries[si];
                const cur = Array.isArray(ent.importTags) ? ent.importTags : (state.chaserItemTagOverrides.get(ent.id) || []);
                const merged = Array.from(new Set(cur.concat(newTags).map((x) => String(x || "").trim()).filter(Boolean)));
                ent.importTags = merged;
                if (merged.length) state.chaserItemTagOverrides.set(ent.id, merged);
                else state.chaserItemTagOverrides.delete(ent.id);
              }
            },
            onImportSelected: () => {
              void runChaserBatchBroadcastImport(chaserSelectedEntries);
            },
            onClearSelection: () => {
              state.chaserSelectedIds = new Set();
              render();
            },
          })
        );
      }

      const chaseNeedle = String(state.chaserLocalFilter || "").trim().toLowerCase();
      const filteredChaserQueue = state.chaserQueue.filter((entry) => {
        if (
          state.hideSkippedWorks &&
          core &&
          typeof core.isWorkInSkippedList === "function" &&
          core.isWorkInSkippedList(state.skippedWorks, entry)
        ) {
          return false;
        }
        const cand = entry.verifiedCandidate || null;
        const importedRec = state.chaserImportedById.get(entry.id) || null;
        const existingRec = (cand && cand.existingItem) || entry.existingItem || null;
        const isOwned = Boolean(importedRec || existingRec);
        const libSt = entry.libraryStatus || buildLocalEntryLibraryStatus(existingRec);
        const hasPdf = Boolean((importedRec && importedRec.attachedPdf) || (libSt && libSt.hasPdf) || (existingRec && existingRec.hasPdf));
        if (activeChaserLens === "owned" && !isOwned) return false;
        if (activeChaserLens === "owned-no-pdf" && (!isOwned || hasPdf)) return false;
        if (activeChaserLens === "new" && isOwned) return false;
        if (activeChaserLens === "verified" && (isOwned || !cand)) return false;
        if (chaseNeedle) {
          const hay = (
            (entry.raw || "") + " " +
            (entry.cleaned || "") + " " +
            (libSt ? ((libSt.citekey || "") + " " + (libSt.readingTier || "")) : "") + " " +
            (cand ? ((cand.title || "") + " " + (cand.authorsLabel || "") + " " + (cand.doi || "")) : "")
          ).toLowerCase();
          if (!hay.includes(chaseNeedle)) return false;
        }
        return true;
      });

      const sortedChaserQueue = filteredChaserQueue.slice().sort((a, b) => {
        const sortMode = state.chaserSort || "order";
        const idxA = Number(a.index) || 0;
        const idxB = Number(b.index) || 0;
        if (sortMode === "cited-intext") {
          const ca = Number(a.inTextCount) || 0;
          const cb = Number(b.inTextCount) || 0;
          if (cb !== ca) return cb - ca;
          return idxA - idxB;
        }
        const ownA = Boolean(a.existingItem || (a.verifiedCandidate && a.verifiedCandidate.existingItem) || state.chaserImportedById.has(a.id));
        const ownB = Boolean(b.existingItem || (b.verifiedCandidate && b.verifiedCandidate.existingItem) || state.chaserImportedById.has(b.id));
        if (sortMode === "new-first") {
          if (ownA !== ownB) return ownA ? 1 : -1;
          return idxA - idxB;
        }
        if (sortMode === "owned-first") {
          if (ownA !== ownB) return ownA ? -1 : 1;
          return idxA - idxB;
        }
        if (sortMode === "year-desc") {
          const ya = Number((a.verifiedCandidate && a.verifiedCandidate.year) || a.year) || 0;
          const yb = Number((b.verifiedCandidate && b.verifiedCandidate.year) || b.year) || 0;
          if (yb !== ya) return yb - ya;
          return idxA - idxB;
        }
        return idxA - idxB;
      });

      if (state.chaserQueue.length > 0) {
        // Compact 1-Row Filter, Sort & Export Bar
        const fBox = el(doc, "div", "zls-card zls-frontier-box");
        const fRow = el(doc, "div", "zls-row");
        const fInp = el(doc, "input", "zls-input");
        fInp.setAttribute("placeholder", "Instant $0.00 filter across parsed references (author, year, title, @citekey, DOI)…");
        fInp.value = state.chaserLocalFilter || "";
        fInp.addEventListener("input", () => {
          state.chaserLocalFilter = fInp.value;
          const pos = fInp.selectionStart;
          clearTimeout(window._zlsChaseLocTimer);
          window._zlsChaseLocTimer = setTimeout(() => {
            state._pendingChaseLocFocus = pos;
            render();
          }, 80);
        });
        fRow.appendChild(fInp);
        fRow.appendChild(
          el(doc, "span", "zls-lens-readout", "SHOWING " + sortedChaserQueue.length + " / " + state.chaserQueue.length)
        );
        fRow.appendChild(
          createZlsAvionicsSelect(doc, {
            kicker: "⇅ SORT",
            heading: "Chaser Queue Sort Order",
            title: "Sort harvested or pasted references",
            value: state.chaserSort || "order",
            options: [
              { value: "order", label: "Document Order", desc: "Original bibliography numbering / sequence" },
              { value: "cited-intext", label: "Most Cited in Text", desc: "Rank by Cited N× in-text frequency" },
              { value: "new-first", label: "New / Unowned First", desc: "Show papers missing from your Zotero library first" },
              { value: "owned-first", label: "In Library First", desc: "Show owned Zotero library items first" },
              { value: "year-desc", label: "Year (Newest)", desc: "Sort by publication year descending" },
            ],
            onChange: (val) => {
              state.chaserSort = val || "order";
              render();
            },
          })
        );

        if (unownedChaserList.length > 0) {
          const allChSel = chaserSelectedEntries.length === unownedChaserList.length;
          const selAllChBtn = el(
            doc,
            "button",
            "zls-btn",
            allChSel ? "Clear Selection" : ("Select All New (" + unownedChaserList.length + ")")
          );
          selAllChBtn.setAttribute("type", "button");
          selAllChBtn.addEventListener("click", () => {
            state.chaserSelectedIds = allChSel ? new Set() : new Set(unownedChaserList.map((e) => e.id));
            render();
          });
          fRow.appendChild(selAllChBtn);
        }

        if (ownedOfflineCount > 0) {
          makeZlsRockerInto(
            fRow,
            "Hide In-Library (" + ownedOfflineCount + ")",
            activeChaserLens === "new",
            "Hide references already matched in your Zotero library",
            () => {
              const nextHide = activeChaserLens !== "new";
              state.chaserHideOwned = nextHide;
              state.chaserLens = nextHide ? "new" : "all";
              render();
            }
          );
        }
        if (ownedNoPdfCount > 0) {
          const noPdfActive = activeChaserLens === "owned-no-pdf";
          const noPdfBtn = el(
            doc,
            "button",
            "zls-btn" + (noPdfActive ? " is-active" : ""),
            "⚠ OWNED: NO PDF (" + ownedNoPdfCount + ")"
          );
          noPdfBtn.setAttribute("type", "button");
          noPdfBtn.setAttribute("aria-pressed", noPdfActive ? "true" : "false");
          noPdfBtn.setAttribute("title", "Filter owned Zotero library items that are missing attached full-text PDFs");
          noPdfBtn.addEventListener("click", () => {
            state.chaserHideOwned = false;
            state.chaserLens = noPdfActive ? "all" : "owned-no-pdf";
            render();
          });
          fRow.appendChild(noPdfBtn);
        }
        if (activeChaserLens !== "all" || state.chaserLocalFilter) {
          const rstBtn = el(doc, "button", "zls-frontier-mini-btn", "Reset Filter");
          rstBtn.setAttribute("type", "button");
          rstBtn.addEventListener("click", () => {
            state.chaserLens = "all";
            state.chaserHideOwned = false;
            state.chaserLocalFilter = "";
            render();
          });
          fRow.appendChild(rstBtn);
        }

        if (state.chaserCitingItemID && sentApi && typeof sentApi.linkItemsInZotero === "function") {
          const linkableOwned = [];
          for (let li = 0; li < state.chaserQueue.length; li++) {
            const qe = state.chaserQueue[li];
            const cand = qe.verifiedCandidate || null;
            const impRec = state.chaserImportedById.get(qe.id) || null;
            const exRec = (cand && cand.existingItem) || qe.existingItem || null;
            const tid = (impRec && impRec.itemID) || getItemId(exRec);
            if (!tid || Number(tid) === Number(state.chaserCitingItemID)) continue;
            const alreadyLinked =
              state.chaserLinkedItemIds.has(Number(tid)) ||
              Boolean(impRec && impRec.linkedRelation) ||
              (typeof sentApi.areItemsLinkedInZotero === "function" && sentApi.areItemsLinkedInZotero(state.chaserCitingItemID, tid));
            if (!alreadyLinked) linkableOwned.push(Number(tid));
          }
          const uniqueLinkIds = Array.from(new Set(linkableOwned));
          if (uniqueLinkIds.length > 0) {
            const linkAllBtn = el(
              doc,
              "button",
              "zls-btn",
              state.chaserBatchLinking ? "Linking…" : ("🔗 Link All Owned (" + uniqueLinkIds.length + ")")
            );
            linkAllBtn.setAttribute("type", "button");
            linkAllBtn.disabled = Boolean(state.chaserBatchLinking);
            linkAllBtn.setAttribute("title", "Bidirectionally link all owned/imported references to the active Citing Paper via Zotero dc:relation");
            linkAllBtn.addEventListener("click", async () => {
              state.chaserBatchLinking = true;
              render();
              let linked = 0;
              try {
                for (let k = 0; k < uniqueLinkIds.length; k++) {
                  const res = await sentApi.linkItemsInZotero(state.chaserCitingItemID, uniqueLinkIds[k]);
                  if (res && res.ok) {
                    state.chaserLinkedItemIds.add(uniqueLinkIds[k]);
                    linked++;
                  }
                }
                state.statusMsg = "Linked " + linked + " owned reference(s) to citing paper via Zotero dc:relation.";
              } finally {
                state.chaserBatchLinking = false;
                render();
              }
            });
            fRow.appendChild(linkAllBtn);
          }
        }

        const buildChaserExportCandidates = () => {
          const out = [];
          for (let i = 0; i < sortedChaserQueue.length; i++) {
            const e = sortedChaserQueue[i];
            if (e.verifiedCandidate) out.push(e.verifiedCandidate);
            else if (core && typeof core.buildFallbackCandidateFromParsedEntry === "function") {
              const fb = core.buildFallbackCandidateFromParsedEntry(e, { applyApa7Title: Boolean(state.chaserApplyApa7) });
              if (fb) out.push(fb);
            }
          }
          return out;
        };
        const chaserDateISO = new Date().toISOString().slice(0, 10);
        const buildChaserMd = () =>
          core && typeof core.formatChaserAuditMD === "function"
            ? core.formatChaserAuditMD(state.chaserQueue, {
                source: state.chaserHarvestedLabel || state.chaserCitingTitle || "Citation & Bibliography Chaser",
                sourceCitekey: state.chaserCitingItemKey || "",
                date: chaserDateISO,
              })
            : "";

        fRow.appendChild(
          createZlsExportMenuButton(doc, {
            label: "💾 Export ▾",
            heading: "EXPORT HARVESTER & CHASER AUDIT",
            title: "Export harvested / verified bibliography as Markdown Audit, BibTeX, RIS, or APA 7",
            items: [
              {
                label: "Copy Markdown Audit (.md)",
                desc: "Coverage summary, in-text counts, owned @citekeys & unowned works",
                onSelect: () => {
                  copyStringSafeZls(buildChaserMd());
                  state.statusMsg = "Copied Citation Chaser Markdown Audit to clipboard.";
                  render();
                },
              },
              {
                label: "Copy BibTeX (.bib)",
                desc: "BibTeX entries for verified & parsed references",
                onSelect: () => {
                  const bib = core && typeof core.formatCandidatesBibtex === "function" ? core.formatCandidatesBibtex(buildChaserExportCandidates()) : "";
                  copyStringSafeZls(bib);
                  state.statusMsg = "Copied BibTeX (.bib) to clipboard.";
                  render();
                },
              },
              {
                label: "Copy RIS (.ris)",
                desc: "RIS bibliographic records for reference managers",
                onSelect: () => {
                  const ris = core && typeof core.formatCandidatesRis === "function" ? core.formatCandidatesRis(buildChaserExportCandidates()) : "";
                  copyStringSafeZls(ris);
                  state.statusMsg = "Copied RIS (.ris) to clipboard.";
                  render();
                },
              },
              {
                label: "Copy APA 7 References",
                desc: "Formatted APA 7 reference list",
                onSelect: () => {
                  const apa = core && typeof core.formatCandidatesApa7 === "function" ? core.formatCandidatesApa7(buildChaserExportCandidates()) : "";
                  copyStringSafeZls(apa);
                  state.statusMsg = "Copied APA 7 reference list to clipboard.";
                  render();
                },
              },
              {
                label: "Save Markdown Audit (.md)…",
                desc: "Write Markdown audit file to disk",
                onSelect: () => {
                  void saveSentinelExportFile("Bibliography_Harvester_Audit_" + chaserDateISO + ".md", "md", "Markdown File", "*.md", buildChaserMd());
                },
              },
              {
                label: "Save BibTeX (.bib)…",
                desc: "Write BibTeX file to disk",
                onSelect: () => {
                  const bib = core && typeof core.formatCandidatesBibtex === "function" ? core.formatCandidatesBibtex(buildChaserExportCandidates()) : "";
                  void saveSentinelExportFile("Bibliography_Harvester_" + chaserDateISO + ".bib", "bib", "BibTeX File", "*.bib", bib);
                },
              },
            ],
          })
        );

        const chaserShareAsset = buildChaserAuditShareAsset();
        const isChaserStaged = isZlsShareKitStaged(chaserShareAsset.id);
        const skChaserBtn = el(doc, "button", "zls-btn" + (isChaserStaged ? " is-latched-emerald" : ""));
        skChaserBtn.setAttribute("type", "button");
        skChaserBtn.setAttribute("aria-pressed", isChaserStaged ? "true" : "false");
        if (isChaserStaged) {
          skChaserBtn.appendChild(el(doc, "span", "zls-latched-led"));
          skChaserBtn.appendChild(doc.createTextNode("✓ Share Kit"));
        } else {
          skChaserBtn.textContent = "🎁 + Share Kit";
        }
        skChaserBtn.setAttribute(
          "title",
          isChaserStaged
            ? "Bibliography Harvester Report staged in 🛒 Share Kit — click again to unload"
            : "Stage Bibliography Coverage & Harvester Report (.md) into Colleague Share Kit Cart"
        );
        skChaserBtn.addEventListener("click", () => void toggleZlsShareKitAsset(chaserShareAsset));
        fRow.appendChild(skChaserBtn);

        fBox.appendChild(fRow);
        resultsMain.appendChild(fBox);
        if (state._pendingChaseLocFocus != null) {
          const p = state._pendingChaseLocFocus;
          state._pendingChaseLocFocus = null;
          setTimeout(() => {
            try {
              fInp.focus();
              fInp.setSelectionRange(p, p);
            } catch (_) {}
          }, 5);
        }
      } else if (!state.chaserHarvesting && !state.chaserError) {
        const emptyBox = el(doc, "div", "zls-card zls-frontier-empty-state");
        emptyBox.appendChild(el(doc, "div", "zls-frontier-empty-title", "Ready for Whole-File PDF, Zotero Note & Manuscript Reference Harvesting"));
        emptyBox.appendChild(
          el(
            doc,
            "div",
            "zls-sub",
            "Use the left drawer rails to harvest any Zotero PDF, Zotero Note, or local .pdf / .md file ($0.00 offline library match), open a PDF in Zotero Reader, or paste raw reference lines."
          )
        );
        resultsMain.appendChild(emptyBox);
      }

      const resolveOwnedChaserAbstractText = (entryObj, existingObj, importedObj, itemIDVal) => {
        if (entryObj && entryObj.verifiedCandidate && entryObj.verifiedCandidate.abstractText) {
          return String(entryObj.verifiedCandidate.abstractText).trim();
        }
        if (existingObj && (existingObj.abstractNote || existingObj.abstractText)) {
          const directAbs = String(existingObj.abstractNote || existingObj.abstractText || "").trim();
          if (directAbs) return directAbs;
        }
        try {
          if (z && z.Items) {
            let zItem = itemIDVal && typeof z.Items.get === "function" ? z.Items.get(itemIDVal) : null;
            if (!zItem) {
              const targetKey = String((existingObj && existingObj.key) || (importedObj && importedObj.itemKey) || "").trim();
              const targetLib = Number(
                (existingObj && existingObj.libraryID) ||
                (importedObj && importedObj.libraryID) ||
                (z.Libraries && z.Libraries.userLibraryID) ||
                1
              );
              if (targetKey && typeof z.Items.getByLibraryAndKey === "function") {
                zItem = z.Items.getByLibraryAndKey(targetLib, targetKey);
              }
            }
            if (zItem) {
              const fieldAbs =
                typeof zItem.getField === "function"
                  ? zItem.getField("abstractNote")
                  : (zItem.abstractNote || "");
              if (fieldAbs && String(fieldAbs).trim()) {
                return String(fieldAbs).trim();
              }
            }
          }
          const cachedItems = getLibraryItemsForFrontierMatch();
          if (Array.isArray(cachedItems) && cachedItems.length) {
            const wantKey = String((existingObj && existingObj.key) || (importedObj && importedObj.itemKey) || "").trim();
            const hit = cachedItems.find(
              (it) =>
                it &&
                ((itemIDVal && Number(it.itemID) === Number(itemIDVal)) ||
                  (wantKey && String(it.key || "") === wantKey))
            );
            if (hit && (hit.abstractNote || hit.abstractText)) {
              return String(hit.abstractNote || hit.abstractText || "").trim();
            }
          }
        } catch (_) {}
        return "";
      };

      const cardList = el(doc, "div", "zls-list");
      for (let fqi = 0; fqi < sortedChaserQueue.length; fqi++) {
        const entry = sortedChaserQueue[fqi];
        const qi = entry.index ? (entry.index - 1) : state.chaserQueue.indexOf(entry);
        const cand = entry.verifiedCandidate || null;
        const importedRec = state.chaserImportedById.get(entry.id) || null;
        const existingRec = (cand && cand.existingItem) || entry.existingItem || null;
        const isOwned = Boolean(importedRec || existingRec);
        const isChecked = state.chaserSelectedIds.has(entry.id);
        const libStatus = entry.libraryStatus || buildLocalEntryLibraryStatus(existingRec);
        const isVerifying = state.chaserVerifyingId === entry.id || entry.verifyStatus === "verifying";
        const resolvedItemID = (importedRec && importedRec.itemID) || getItemId(existingRec);
        const hasPdfReady = Boolean((importedRec && importedRec.attachedPdf) || (libStatus && libStatus.hasPdf) || (existingRec && existingRec.hasPdf));
        const resolvedAbstractText = String(
          (cand && cand.abstractText) ||
          entry.abstractText ||
          (isOwned ? resolveOwnedChaserAbstractText(entry, existingRec, importedRec, resolvedItemID) : "") ||
          ""
        ).trim();

        const entryOverrideId = entry.targetDestId || state.chaserItemDestOverrides.get(entry.id) || "";
        const entryEffectiveDest = entryOverrideId
          ? resolveSentinelDest(chaserDestCatalog, entryOverrideId)
          : chaserGlobalDest;
        const isLocalDest = Boolean(entryEffectiveDest && entryEffectiveDest.kind === "local-folder");

        const cCard = el(
          doc,
          "div",
          "zls-card zls-frontier-card " +
            (isOwned
              ? "is-owned"
              : cand
              ? (cand.oaPdfUrl ? "is-tier-oa-journal" : "is-tier-journal")
              : "is-tier-repo")
        );
        const chaserCardAnchorId = String(entry.id || ("c-" + fqi));
        cCard.setAttribute("data-sentinel-card-id", chaserCardAnchorId);
        const headRow = el(doc, "div", "zls-frontier-telemetry-strip");
        if (!isOwned) {
          const cb = el(doc, "input", "zls-frontier-cb");
          cb.setAttribute("type", "checkbox");
          cb.checked = isChecked;
          cb.setAttribute("title", "Select reference for batch destination, tag, or import");
          cb.addEventListener("change", () => {
            if (cb.checked) state.chaserSelectedIds.add(entry.id);
            else state.chaserSelectedIds.delete(entry.id);
            state._pendingScrollAnchorId = String(entry.id || ("c-" + fqi));
            render();
          });
          headRow.appendChild(cb);
        }
        headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-journal", "#" + (qi + 1)));

        if (Number(entry.inTextCount) > 0) {
          headRow.appendChild(
            el(doc, "span", "zls-chaser-intext-badge", "Cited " + Number(entry.inTextCount) + "× in text")
          );
        }

        if (importedRec) {
          headRow.appendChild(renderImportedReceiptStamp(doc, importedRec, true));
        } else if (existingRec) {
          const ckey = (libStatus && libStatus.citekey) || existingRec.citekey || "";
          headRow.appendChild(
            el(
              doc,
              "span",
              "zls-frontier-stamp is-owned",
              "✓ IN LIBRARY" + (ckey ? (" · @" + String(ckey).replace(/^@+/, "")) : "")
            )
          );
          const pdfDiagBtn = el(
            doc,
            "button",
            "zls-chaser-diag-badge " + (hasPdfReady ? "is-pdf-ok" : "is-pdf-miss") + (resolvedItemID ? " is-clickable" : ""),
            hasPdfReady ? "📄 PDF Ready" : "⚠ Missing PDF"
          );
          pdfDiagBtn.setAttribute("type", "button");
          pdfDiagBtn.setAttribute(
            "title",
            hasPdfReady
              ? "Full-text PDF attached — click to reveal item in Zotero"
              : "Owned in Zotero without an attached PDF — click to reveal item in Zotero"
          );
          if (resolvedItemID) {
            pdfDiagBtn.addEventListener("click", () => selectInZotero(resolvedItemID));
          }
          headRow.appendChild(pdfDiagBtn);

          const tierTag = (libStatus && libStatus.readingTier) || existingRec.readingTier || "";
          if (tierTag) {
            const normTier = String(tierTag).startsWith("#") ? String(tierTag) : ("#" + tierTag);
            headRow.appendChild(el(doc, "span", "zls-chaser-diag-badge is-tier", normTier));
          }
        }

        if (cand) {
          headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
          headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-oa", "✓ VERIFIED (" + String(cand.source || "API").toUpperCase() + ")"));
          headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
          if (cand.oaPdfUrl) {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-oa", "OA PDF READY"));
          } else if (cand.isOa || cand.oaLandingUrl) {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-muted", "OA WEB"));
          } else {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-muted", "METADATA ONLY"));
          }
          if (resolvedAbstractText) {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-journal", "ABSTRACT"));
          }
          if (cand.citedByCount > 0) {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-cites", "★ " + cand.citedByCount + " CITES"));
          }
          if (typeof cand.fwci === "number" && cand.fwci >= 1.5) {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
            const chFwci = el(doc, "span", "zls-frontier-tel-seg is-fwci", "⚡ " + cand.fwci.toFixed(1) + "× FWCI");
            chFwci.setAttribute(
              "title",
              "Field-Weighted Citation Impact (" +
                cand.fwci.toFixed(2) +
                "×): cited " +
                cand.fwci.toFixed(1) +
                "× more than the world average for this year & discipline"
            );
            headRow.appendChild(chFwci);
          }
          if (state.chaserApplyApa7 && cand.titleChanged) {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-apa", "APA 7 CLEANED"));
          }
        } else {
          if (resolvedAbstractText) {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-journal", "ABSTRACT"));
          }
          const offlineToks = [
            entry.doi ? ("DOI " + entry.doi) : "",
            entry.arxivId ? ("ARXIV " + entry.arxivId) : "",
            entry.firstAuthor ? entry.firstAuthor.toUpperCase() : "",
            entry.year ? String(entry.year) : "",
          ].filter(Boolean);
          if (offlineToks.length) {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg", offlineToks.join(" · ")));
          }
          if (entry.verifyStatus === "unmatched" || entry.verifyStatus === "error") {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-repo", entry.verifyError || "NO EXACT MATCH"));
          }
        }
        {
          const chVenue = String(
            (cand && (cand.publicationTitle || cand.venue)) ||
              (existingRec && existingRec.publicationTitle) ||
              ""
          ).trim();
          const chYear = String((cand && cand.year) || (existingRec && existingRec.year) || entry.year || "").trim();
          const chIsRetr = Boolean(cand && cand.isRetracted);
          const chIsPeer = !chIsRetr && Boolean(cand ? cand.isPeerReviewed : (chVenue && !entry.arxivId));
          const chIsPrep = !chIsRetr && !chIsPeer && Boolean(cand ? cand.isPreprintOrRepo : entry.arxivId);
          if (chIsRetr) cCard.classList.add("has-pr-corner-retracted");
          else if (chIsPeer) cCard.classList.add("has-pr-corner-reviewed");
          else if (chIsPrep) cCard.classList.add("has-pr-corner-preprint");

          if (chVenue || /^\d{4}$/.test(chYear) || chIsRetr || chIsPeer || chIsPrep) {
            const chRight = el(doc, "div", "zls-card-tel-right");
            if (chVenue) {
              const isVenueFilt = String(state.chaserLocalFilter || "").trim().toLowerCase() === chVenue.toLowerCase();
              const vBtn = el(
                doc,
                "button",
                "zls-card-venue-pill" + (isVenueFilt ? " is-active-filter" : ""),
                chVenue
              );
              vBtn.setAttribute("type", "button");
              vBtn.setAttribute(
                "title",
                chVenue +
                  (cand && cand.publisher ? (" — Publisher: " + cand.publisher) : "") +
                  (isVenueFilt
                    ? " — Click to clear venue filter ($0.00)"
                    : " — Click to filter harvested references to this venue ($0.00)")
              );
              vBtn.addEventListener("click", () => {
                state.chaserLocalFilter = isVenueFilt ? "" : chVenue;
                render();
              });
              chRight.appendChild(vBtn);
            }
            if (/^\d{4}$/.test(chYear)) {
              chRight.appendChild(el(doc, "span", "zls-card-year-pill", chYear));
            }
            if (chIsRetr || chIsPeer || chIsPrep) {
              const prCls = chIsRetr ? "is-retracted" : chIsPeer ? "is-peer-reviewed" : "is-preprint";
              const prFlag = el(doc, "span", "zls-card-pr-flag " + prCls);
              const prLed = el(doc, "span", "zls-card-pr-led");
              prLed.setAttribute("aria-hidden", "true");
              prFlag.appendChild(prLed);
              prFlag.appendChild(
                el(doc, "span", "zls-card-pr-txt", chIsRetr ? "⚠ RETRACTED" : chIsPeer ? "✓ PEER-REVIEWED" : "PREPRINT")
              );
              prFlag.setAttribute(
                "title",
                chIsRetr
                  ? "⚠ RETRACTED WORK — Indexed as retracted in OpenAlex / Crossref. Verify retraction notice before citing."
                  : chIsPeer
                  ? "Peer-Reviewed Venue — Published in an indexed journal or peer-reviewed conference proceedings" +
                    (chVenue ? (" (" + chVenue + ")") : "")
                  : "Preprint / Repository Deposit — Not yet a peer-reviewed journal version of record"
              );
              chRight.appendChild(prFlag);
            }
            headRow.appendChild(chRight);
          }
        }
        cCard.appendChild(headRow);

        const cardTitleForDest = cand
          ? (state.chaserApplyApa7 ? (cand.proposedApaTitle || cand.title) : cand.title)
          : (entry.titleQuery || entry.cleaned || "Reference");

        if (cand) {
          cCard.appendChild(el(doc, "div", "zls-frontier-title", cardTitleForDest || "(Untitled work)"));
          const byline = [
            cand.authorsLabel || formatCandidateCreators(cand.creators),
            cand.year,
            cand.publicationTitle || cand.venue,
            formatVolIssuePagesZls(cand.volume, cand.issue, cand.pages),
            cand.doi ? ("doi:" + cand.doi) : "",
          ].filter(Boolean).join(" · ");
          if (byline) cCard.appendChild(el(doc, "div", "zls-sub zls-frontier-meta", byline));
        } else {
          cCard.appendChild(el(doc, "div", "zls-frontier-title", entry.titleQuery || entry.cleaned || "Unparsed reference"));
          if (entry.titleQuery && entry.cleaned && entry.titleQuery !== entry.cleaned) {
            const fullRawLine = String(entry.cleaned || "");
            const isLongRaw = fullRawLine.length > 280;
            const isRawExpanded = Boolean(entry._expandLongRaw);
            const rawDiv = el(
              doc,
              "div",
              "zls-sub zls-frontier-meta",
              isLongRaw && !isRawExpanded ? fullRawLine.slice(0, 260) + "…" : fullRawLine
            );
            if (isLongRaw) {
              const rawTog = el(
                doc,
                "button",
                "zls-btn zls-raw-clamp-toggle",
                isRawExpanded ? "▴ Collapse" : "▾ Show full line"
              );
              rawTog.setAttribute("type", "button");
              rawTog.addEventListener("click", () => {
                entry._expandLongRaw = !entry._expandLongRaw;
                state._pendingScrollAnchorId = chaserCardAnchorId;
                render();
              });
              rawDiv.appendChild(rawTog);
            }
            cCard.appendChild(rawDiv);
          }
        }
        if (state.chaserExpandedAbstracts.has(entry.id) && resolvedAbstractText) {
          cCard.appendChild(renderZlsUvSkimAbstractBox(doc, resolvedAbstractText, chaserCardAnchorId));
        }

        if (!isOwned && state.chaserEditingId === entry.id) {
          const editBox = el(doc, "div", "zls-chaser-inline-edit");
          const editInp = el(doc, "textarea", "zls-input zls-textarea");
          editInp.setAttribute("rows", "2");
          editInp.value = state.chaserEditDraft;
          editInp.addEventListener("input", () => { state.chaserEditDraft = editInp.value; });
          editBox.appendChild(editInp);
          const editBtns = el(doc, "div", "zls-row");
          const saveEditBtn = el(doc, "button", "zls-btn is-primary", "Save & Re-Verify");
          saveEditBtn.setAttribute("type", "button");
          saveEditBtn.addEventListener("click", async () => {
            const updatedLine = String(state.chaserEditDraft || "").trim();
            if (!updatedLine) return;
            const reparsed = core && typeof core.parseSelectedReferenceText === "function"
              ? core.parseSelectedReferenceText(updatedLine)
              : { raw: updatedLine, cleaned: updatedLine, titleQuery: updatedLine };
            Object.assign(entry, reparsed, {
              raw: updatedLine,
              cleaned: (reparsed && reparsed.cleaned) || updatedLine,
              verifiedCandidate: null,
              verifyStatus: "standby",
              verifyError: "",
            });
            state.chaserText = state.chaserQueue.map((q) => q.raw || q.cleaned).join("\n");
            state.chaserEditingId = "";
            state.chaserEditDraft = "";
            state.chaserVerifyingId = entry.id;
            render();
            try {
              await verifySingleZlsChaserEntry(entry);
            } finally {
              state.chaserVerifyingId = "";
              render();
            }
          });
          editBtns.appendChild(saveEditBtn);
          const cancelEditBtn = el(doc, "button", "zls-btn", "Cancel");
          cancelEditBtn.setAttribute("type", "button");
          cancelEditBtn.addEventListener("click", () => {
            state.chaserEditingId = "";
            state.chaserEditDraft = "";
            render();
          });
          editBtns.appendChild(cancelEditBtn);
          editBox.appendChild(editBtns);
          cCard.appendChild(editBox);
        }

        const cActs = el(doc, "div", "zls-row zls-frontier-acts");
        if (!isOwned) {
          const isImp = state.chaserImportingId === entry.id;
          if (cand) {
            const impBtn = el(
              doc,
              "button",
              "zls-btn is-import-violet",
              isImp ? (isLocalDest ? "Saving…" : "Importing…") : (isLocalDest ? "+ Save to Folder" : "+ Import to Zotero")
            );
            impBtn.setAttribute("type", "button");
            impBtn.disabled = isImp || state.chaserBatchImporting;
            impBtn.addEventListener("click", () => importSingleZlsChaserEntry(entry, false));
            cActs.appendChild(impBtn);
          } else {
            const impFallbackBtn = el(
              doc,
              "button",
              "zls-btn is-import-violet",
              isImp ? (isLocalDest ? "Saving…" : "Importing…") : (isLocalDest ? "+ Save to Folder" : "+ Import Parsed Metadata")
            );
            impFallbackBtn.setAttribute("type", "button");
            impFallbackBtn.disabled = isImp || state.chaserBatchImporting;
            impFallbackBtn.setAttribute(
              "title",
              isLocalDest
                ? "Save parsed citation metadata (.md + .bib) directly into the chosen local folder"
                : "Import parsed author, year, title & identifier metadata directly into Zotero"
            );
            impFallbackBtn.addEventListener("click", () => importSingleZlsChaserEntry(entry, false, { allowFallback: true }));
            cActs.appendChild(impFallbackBtn);

            if (state.chaserEditingId !== entry.id) {
              const editLineBtn = el(doc, "button", "zls-btn", "✎ Edit Line");
              editLineBtn.setAttribute("type", "button");
              editLineBtn.setAttribute("title", "Edit OCR or reference formatting inline and re-verify via Crossref & OpenAlex");
              editLineBtn.addEventListener("click", () => {
                state.chaserEditingId = entry.id;
                state.chaserEditDraft = entry.raw || entry.cleaned || "";
                render();
              });
              cActs.appendChild(editLineBtn);
            }
          }

          cActs.appendChild(
            renderPerCardDestinationSelector(doc, {
              catalog: chaserDestCatalog,
              globalDest: chaserGlobalDest,
              overrideDestId: entryOverrideId,
              itemTitle: cardTitleForDest,
              onPickOverride: (destId) => {
                entry.targetDestId = destId;
                state.chaserItemDestOverrides.set(entry.id, destId);
                render();
              },
              onResetOverride: () => {
                entry.targetDestId = "";
                state.chaserItemDestOverrides.delete(entry.id);
                render();
              },
            })
          );

          cActs.appendChild(
            renderPerCardImportTagSelector(doc, {
              itemTags: entry.importTags || state.chaserItemTagOverrides.get(entry.id) || [],
              itemTitle: cardTitleForDest,
              onChangeTags: (nextTags, shouldRender) => {
                entry.importTags = nextTags;
                if (nextTags.length) state.chaserItemTagOverrides.set(entry.id, nextTags);
                else state.chaserItemTagOverrides.delete(entry.id);
                if (shouldRender) render();
              },
            })
          );
        } else {
          if (importedRec) {
            const isUndoing = state.chaserUndoingId === entry.id;
            const undoLabel = isUndoing
              ? "Undoing…"
              : importedRec.isLocalFolder
              ? ("✓ In Folder · " + (importedRec.leafName || importedRec.shortDest || "Folder"))
              : ("✓ Imported · " + (importedRec.shortDest || importedRec.collectionName || "Zotero"));
            const undoBtn = el(doc, "button", "zls-btn zls-imported-undo-btn", undoLabel);
            undoBtn.setAttribute("type", "button");
            undoBtn.setAttribute("aria-pressed", "true");
            undoBtn.disabled = isUndoing;
            undoBtn.setAttribute(
              "title",
              importedRec.isLocalFolder
                ? ("Saved to local folder (" + (importedRec.folderPath || "") + ") — click again to Undo and remove saved files")
                : ("Imported to Zotero (" + (importedRec.collectionName || "Zotero") + ") — click again to Undo and move item & PDF to Zotero Trash")
            );
            undoBtn.addEventListener("click", () => { void undoChaserEntryImport(entry); });
            cActs.appendChild(undoBtn);
          }

          if (resolvedItemID) {
            const selBtn = el(doc, "button", "zls-btn" + (importedRec ? "" : " is-primary"), "Select in Zotero");
            selBtn.setAttribute("type", "button");
            selBtn.addEventListener("click", () => selectInZotero(resolvedItemID, importedRec));
            cActs.appendChild(selBtn);
            if (hasPdfReady && sentApi && typeof sentApi.openItemPdfInReader === "function") {
              const pdfBtn = el(doc, "button", "zls-btn", "Open PDF");
              pdfBtn.setAttribute("type", "button");
              pdfBtn.addEventListener("click", () => sentApi.openItemPdfInReader(resolvedItemID, importedRec && importedRec.attachmentID));
              cActs.appendChild(pdfBtn);
              const pgz = getPgzRuntime();
              if (pgz && typeof pgz.pairZoteroButtonWithPopout === "function") {
                pgz.pairZoteroButtonWithPopout(
                  doc,
                  pdfBtn,
                  () => sentApi.openItemPdfInReader(resolvedItemID, importedRec && importedRec.attachmentID, { openInWindow: true }),
                  { title: "Open PDF in a standalone Zotero Reader window" }
                );
              }
            }
            if (hasPdfReady && hasTriage && sentApi && typeof sentApi.openItemInTaxonomyTriage === "function") {
              const triBtn = el(doc, "button", "zls-btn", "🧠 Triage PDF");
              triBtn.setAttribute("type", "button");
              triBtn.addEventListener("click", () => sentApi.openItemInTaxonomyTriage(resolvedItemID));
              cActs.appendChild(triBtn);
            }

            if (
              state.chaserCitingItemID &&
              Number(resolvedItemID) !== Number(state.chaserCitingItemID) &&
              sentApi &&
              typeof sentApi.linkItemsInZotero === "function"
            ) {
              const isLinked =
                state.chaserLinkedItemIds.has(Number(resolvedItemID)) ||
                Boolean(importedRec && importedRec.linkedRelation) ||
                (typeof sentApi.areItemsLinkedInZotero === "function" && sentApi.areItemsLinkedInZotero(state.chaserCitingItemID, resolvedItemID));
              const isLinkingThis = state.chaserLinkingId === entry.id;
              const linkBtn = el(
                doc,
                "button",
                "zls-btn" + (isLinked ? " is-latched-emerald" : ""),
                isLinkingThis ? "Linking…" : isLinked ? "✓ Linked to Citing" : "🔗 Link to Citing Paper"
              );
              linkBtn.setAttribute("type", "button");
              linkBtn.disabled = isLinked || isLinkingThis || state.chaserBatchLinking;
              linkBtn.setAttribute(
                "title",
                isLinked
                  ? "Bidirectional Zotero dc:relation link active with Citing Paper"
                  : "Create bidirectional Zotero dc:relation link between this item and the Citing Paper"
              );
              linkBtn.addEventListener("click", async () => {
                state.chaserLinkingId = entry.id;
                render();
                try {
                  const res = await sentApi.linkItemsInZotero(state.chaserCitingItemID, resolvedItemID);
                  if (res && res.ok) {
                    state.chaserLinkedItemIds.add(Number(resolvedItemID));
                    if (importedRec) importedRec.linkedRelation = true;
                    state.statusMsg = "Linked item to citing paper via Zotero dc:relation.";
                  } else {
                    state.statusMsg = "Could not link items: " + ((res && res.error) || "unknown error");
                  }
                } finally {
                  state.chaserLinkingId = "";
                  render();
                }
              });
              cActs.appendChild(linkBtn);
            }
          }
        }

        const verOneBtn = el(
          doc,
          "button",
          "zls-btn" + (!cand && !isOwned ? " is-primary" : ""),
          isVerifying ? "Verifying…" : (cand ? "↻ Re-Verify" : "Verify")
        );
        verOneBtn.setAttribute("type", "button");
        verOneBtn.disabled = isVerifying || state.chaserBatchVerifying;
        verOneBtn.addEventListener("click", async () => {
          state.chaserVerifyingId = entry.id;
          render();
          try {
            await verifySingleZlsChaserEntry(entry);
          } finally {
            state.chaserVerifyingId = "";
            render();
          }
        });
        cActs.appendChild(verOneBtn);

        if (cand) {
          const pgzForChaserCard = getPgzRuntime();
          if ((pgzForChaserCard && typeof pgzForChaserCard.stageZoteroShareKitAssets === "function") || hasTriage) {
            const chCardAsset = buildFrontierWorkShareAsset(cand);
            const isChCardStaged = isZlsShareKitStaged(chCardAsset.id);
            const chCartBtn = el(doc, "button", "zls-btn" + (isChCardStaged ? " is-latched-emerald" : ""));
            chCartBtn.setAttribute("type", "button");
            chCartBtn.setAttribute("aria-pressed", isChCardStaged ? "true" : "false");
            if (isChCardStaged) {
              chCartBtn.appendChild(el(doc, "span", "zls-latched-led"));
              chCartBtn.appendChild(doc.createTextNode("✓ Share Kit"));
            } else {
              chCartBtn.textContent = "🎁 + Share Kit";
            }
            chCartBtn.addEventListener("click", () => void toggleZlsShareKitAsset(chCardAsset));
            cActs.appendChild(chCartBtn);
          }
        }

        if (resolvedAbstractText) {
          const isOpen = state.chaserExpandedAbstracts.has(entry.id);
          const absBtn = el(doc, "button", "zls-btn", isOpen ? "▴ Hide Abstract" : "▾ Abstract");
          absBtn.setAttribute("type", "button");
          absBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
          absBtn.setAttribute(
            "title",
            !cand && isOwned
              ? "Inspect owned Zotero library abstract with UV Skim ($0.00 offline)"
              : "Inspect abstract with UV Skim"
          );
          absBtn.addEventListener("click", () => {
            if (isOpen) state.chaserExpandedAbstracts.delete(entry.id);
            else state.chaserExpandedAbstracts.add(entry.id);
            state._pendingScrollAnchorId = chaserCardAnchorId;
            render();
          });
          cActs.appendChild(absBtn);
        } else if (!cand) {
          const fetchAbsBtn = el(
            doc,
            "button",
            "zls-btn zls-fetch-abstract-btn",
            isVerifying ? "Fetching…" : "▾ Fetch Abstract"
          );
          fetchAbsBtn.setAttribute("type", "button");
          fetchAbsBtn.disabled = isVerifying || state.chaserBatchVerifying;
          fetchAbsBtn.setAttribute(
            "title",
            "Verify via Crossref, OpenAlex, EuropePMC & Semantic Scholar and open UV Skim abstract"
          );
          fetchAbsBtn.addEventListener("click", async () => {
            state.chaserVerifyingId = entry.id;
            state._pendingScrollAnchorId = chaserCardAnchorId;
            render();
            try {
              const verified = await verifySingleZlsChaserEntry(entry, { probeLandingMeta: true });
              const fetchedAbs = String(
                (verified && verified.abstractText) ||
                (isOwned ? resolveOwnedChaserAbstractText(entry, existingRec, importedRec, resolvedItemID) : "") ||
                ""
              ).trim();
              if (fetchedAbs) {
                state.chaserExpandedAbstracts.add(entry.id);
                state.statusMsg = "Fetched abstract and opened UV Skim.";
              } else if (verified) {
                state.statusMsg = "Verified reference metadata (no abstract indexed in OpenAlex, Crossref, EuropePMC, or Semantic Scholar).";
              } else {
                state.statusMsg = entry.verifyError || "Could not verify reference to fetch abstract.";
              }
            } finally {
              state.chaserVerifyingId = "";
              state._pendingScrollAnchorId = chaserCardAnchorId;
              render();
            }
          });
          cActs.appendChild(fetchAbsBtn);
        }

        if (cand && cand.openAlexId) {
          const shortLbl = ((cand.authorsLabel || "").split(",")[0] || (cand.title || "").slice(0, 20)) + (cand.year ? (" (" + cand.year + ")") : "");
          const fullCardLbl = [shortLbl, (cand.title || "").slice(0, 72)].filter(Boolean).join(" — ");
          if (cand.citedByCount > 0) {
            const fwB = el(doc, "button", "zls-btn", "🔗 Cited By (" + cand.citedByCount + ")");
            fwB.setAttribute("type", "button");
            fwB.addEventListener("click", () => {
              state.tab = "frontier";
              state.frontierCitesWorkId = cand.openAlexId;
              state.frontierCitesLabel = shortLbl;
              state.frontierCitesExpectedCount = typeof cand.citedByCount === "number" ? cand.citedByCount : null;
              state.frontierReferencedByWorkId = "";
              state.frontierReferencedByLabel = "";
              state.frontierQuery = "";
              state.frontierDays = 0;
              runFrontierLookup({ kind: "forward", paperLabel: fullCardLbl });
            });
            cActs.appendChild(fwB);
          }
          const bwB = el(doc, "button", "zls-btn", "📚 References");
          bwB.setAttribute("type", "button");
          bwB.addEventListener("click", () => {
            state.tab = "frontier";
            state.frontierReferencedByWorkId = cand.openAlexId;
            state.frontierReferencedByLabel = shortLbl;
            state.frontierCitesWorkId = "";
            state.frontierCitesLabel = "";
            state.frontierQuery = "";
            state.frontierDays = 0;
            runFrontierLookup({ kind: "backward", paperLabel: fullCardLbl });
          });
          cActs.appendChild(bwB);
        }

        const activeDoi = (cand && cand.doi) || entry.doi || "";
        if (activeDoi) {
          const cpDoi = el(doc, "button", "zls-btn", "Copy DOI");
          cpDoi.setAttribute("type", "button");
          cpDoi.addEventListener("click", () => {
            copyStringSafeZls(activeDoi);
            state.statusMsg = "Copied DOI: " + activeDoi;
            render();
          });
          cActs.appendChild(cpDoi);
        }

        if (!cand && !isOwned) {
          const coreRef = window.LibrarySentinelCore;
          const oaPivotQ =
            coreRef && typeof coreRef.sanitizeSearchQueryText === "function"
              ? coreRef.sanitizeSearchQueryText(entry.titleQuery || entry.bibliographicQuery || entry.cleaned || "")
              : String(entry.titleQuery || entry.cleaned || "").trim();
          if (oaPivotQ.length >= 6) {
            const oaPivotBtn = el(doc, "button", "zls-btn", "🧭 OpenAlex");
            oaPivotBtn.setAttribute("type", "button");
            oaPivotBtn.setAttribute(
              "title",
              "Search OpenAlex & Snowballing for \"" + oaPivotQ.slice(0, 72) + "\" to inspect editions, preprints, or citing works"
            );
            oaPivotBtn.addEventListener("click", () => {
              state.tab = "frontier";
              state.frontierCitesWorkId = "";
              state.frontierCitesLabel = "";
              state.frontierReferencedByWorkId = "";
              state.frontierReferencedByLabel = "";
              state.frontierQuery = oaPivotQ.slice(0, 160);
              state.frontierDays = 0;
              state.frontierActiveDrawer = "";
              runFrontierLookup({ kind: "search", paperLabel: oaPivotQ });
            });
            cActs.appendChild(oaPivotBtn);
          }
        }

        const chFallbackScholarQ = String(
          (cand && cand.title) ||
            (existingRec && existingRec.title) ||
            entry.titleQuery ||
            entry.bibliographicQuery ||
            ""
        ).trim();
        const chExtUrl =
          (cand && (cand.oaPdfUrl || cand.oaLandingUrl || cand.url)) ||
          (activeDoi ? ("https://doi.org/" + activeDoi) : "") ||
          (chFallbackScholarQ.length >= 8
            ? ("https://scholar.google.com/scholar?q=" + encodeURIComponent(chFallbackScholarQ + (entry.firstAuthor ? (" " + entry.firstAuthor) : "")))
            : "");
        if (chExtUrl) {
          const isScholarFallback = !cand && !activeDoi && chExtUrl.indexOf("scholar.google.com") !== -1;
          const chWebBtn = el(
            doc,
            "button",
            "zls-btn",
            cand && cand.oaPdfUrl ? "↗ OA PDF" : isScholarFallback ? "↗ Scholar" : "↗ Web"
          );
          chWebBtn.setAttribute("type", "button");
          chWebBtn.setAttribute("title", chExtUrl + " (Click ⧉ to open inside Zotero Desktop Article Browser)");
          chWebBtn.addEventListener("click", () => openExternalUrlZls(chExtUrl));
          cActs.appendChild(chWebBtn);
          const pgzForWeb = getPgzRuntime();
          const zForWeb = getZotero();
          if (
            pgzForWeb &&
            typeof pgzForWeb.pairZoteroButtonWithPopout === "function" &&
            zForWeb &&
            zForWeb.LibrarySentinel &&
            typeof zForWeb.LibrarySentinel.openArticleBrowserWindow === "function"
          ) {
            pgzForWeb.pairZoteroButtonWithPopout(
              doc,
              chWebBtn,
              () =>
                zForWeb.LibrarySentinel.openArticleBrowserWindow(chExtUrl, cardTitleForDest, window, {
                  work: cand || entry,
                }),
              { winTip: "Open article in a standalone Zotero Desktop Browser Window" }
            );
          }
        }

        appendCardFollowUpProxyAndSkipControls(doc, cActs, cCard, entry, chaserCardAnchorId);

        cCard.appendChild(cActs);
        cardList.appendChild(cCard);
      }
      resultsMain.appendChild(cardList);

      root.appendChild(
        renderWorkbenchDrawerShell({
          activeDrawerId: state.chaserActiveDrawer,
          rails: chaserRails,
          onToggle: (nextId) => {
            state.chaserActiveDrawer = nextId;
            render();
          },
          resultsMain,
        })
      );
      return;
    }

    if (state.tab === "frontier") {
      if (state.frontierPendingSnowball && !state.frontierLoading) {
        const ps = state.frontierPendingSnowball;
        state.frontierPendingSnowball = null;
        setTimeout(() => {
          void runFrontierSnowballFromSeed(ps.item, ps.direction || "cites");
        }, 15);
      }
      if (state.frontierPendingAutoFetch && !state.frontierLoading) {
        state.frontierPendingAutoFetch = false;
        setTimeout(() => {
          void runFrontierLookup({ kind: "topic" });
        }, 15);
      }
      if (state.frontierActiveDrawer === undefined) {
        state.frontierActiveDrawer = state.frontierResults.length > 0 ? "" : "search";
      }
      if (state.frontierActiveDrawer === "import") {
        state.frontierActiveDrawer = "rules";
      }

      const z = getZotero();
      const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
      const studySeedInfo = sentApi && typeof sentApi.getActiveStudyFrontierSeeds === "function"
        ? sentApi.getActiveStudyFrontierSeeds()
        : { studyName: "", seeds: [] };
      const selectedSeedItem = sentApi && typeof sentApi.getSelectedZoteroSeedItem === "function"
        ? sentApi.getSelectedZoteroSeedItem()
        : null;
      const hasTriage = Boolean(z && z.TaxonomyTriage && z.TaxonomyTriage.api);
      const core = window.LibrarySentinelCore;
      const seedPrefs = readFrontierSeedPrefs(sentApi);
      const mergedSeeds = core && typeof core.mergeActiveFrontierSeeds === "function"
        ? core.mergeActiveFrontierSeeds(studySeedInfo.seeds || [], seedPrefs)
        : { visibleSeeds: studySeedInfo.seeds || [], dismissedCount: 0, totalObjectiveCount: (studySeedInfo.seeds || []).length };
      const visibleSeeds = mergedSeeds.visibleSeeds || [];
      const isForwardActive = Boolean(state.frontierCitesWorkId);
      const isBackwardActive = Boolean(state.frontierReferencedByWorkId);
      const isSeedExecuted = Boolean(state.frontierExecutedMeta && state.frontierExecutedMeta.kind === "seed" && state.frontierResults.length > 0);
      const anchorPaper = state.frontierSnowballPaper || (!state.frontierPaperCleared ? selectedSeedItem : null) || null;

      // ── Tab 1 Left-Folding 3-Rail Stack ──
      const frontierRails = [
        {
          id: "search",
          vlabel: isForwardActive
            ? "● Cited By"
            : isBackwardActive
            ? "● References"
            : (state.frontierResults.length > 0 && !isSeedExecuted ? ("● Search (" + state.frontierResults.length + ")") : "Search & Snowball"),
          title: "Search & Snowball",
          toneCls: "is-rail-teal",
          drawerToneCls: "is-drawer-teal",
          isModeActive: Boolean(isForwardActive || isBackwardActive || (state.frontierResults.length > 0 && !isSeedExecuted)),
          tip: "OpenAlex Topic / DOI / Author search + Bidirectional Cited By / References snowballing",
          renderBody: (dBody) => {
            const qSec = el(doc, "div", "zls-drawer-section");
            const queryKicker = isForwardActive
              ? "FILTER WITHIN CITING PAPERS"
              : isBackwardActive
              ? "FILTER WITHIN REFERENCED WORKS"
              : "OPENALEX TOPIC, DOI OR AUTHOR";
            qSec.appendChild(el(doc, "span", "zls-frontier-kicker is-sky", queryKicker));

            const heroWrap = el(doc, "div", "zls-frontier-hero-input-wrap");
            const inp = el(doc, "input", "zls-frontier-hero-input");
            inp.setAttribute("type", "text");
            inp.setAttribute(
              "placeholder",
              isForwardActive
                ? "Optional keyword filter within citing papers…"
                : isBackwardActive
                ? "Optional keyword filter within referenced works…"
                : "Topic, construct, DOI, or author…"
            );
            inp.value = state.frontierQuery;
            inp.addEventListener("input", () => { state.frontierQuery = inp.value; });
            inp.addEventListener("keydown", (ev) => {
              if (ev.key === "Enter") {
                ev.preventDefault();
                runFrontierLookup({ kind: "topic" });
              }
            });
            heroWrap.appendChild(inp);

            if (String(state.frontierQuery || "").length > 0) {
              const clrInp = el(doc, "button", "zls-frontier-hero-clear", "×");
              clrInp.setAttribute("type", "button");
              clrInp.setAttribute("title", "Clear query text");
              clrInp.addEventListener("click", () => {
                state.frontierQuery = "";
                render();
              });
              heroWrap.appendChild(clrInp);
            }
            qSec.appendChild(heroWrap);

            const selRow = el(doc, "div", "zls-row");
            selRow.appendChild(
              createZlsAvionicsSelect(doc, {
                cls: "zls-frontier-hero-select",
                kicker: "⏱ WINDOW",
                heading: "Publication Time Window",
                title: "Publication date window",
                value: String(state.frontierReferencedByWorkId ? 0 : Number(state.frontierDays)),
                options: [
                  { value: "14", label: "Last 14 days", desc: "Ultra-recent preprints & journal releases" },
                  { value: "30", label: "Last 30 days", desc: "Monthly rolling frontier watch" },
                  { value: "90", label: "Last 90 days", desc: "Quarterly literature sweep" },
                  { value: "365", label: "Last 1 year", desc: "Annual horizon & forward citations" },
                  { value: "1095", label: "Last 3 years", desc: "3-year recent literature window" },
                  { value: "1825", label: "Last 5 years", desc: "Default 5-year scholarly discovery window" },
                  { value: "3650", label: "Last 10 years", desc: "Decade-wide disciplinary sweep" },
                  { value: "0", label: "All time", desc: "Foundational classics & full citation graph" },
                ],
                onChange: (val) => {
                  state.frontierDays = Number(val);
                  if (state.frontierResults.length || state.frontierCitesWorkId || state.frontierReferencedByWorkId) {
                    runFrontierLookup();
                  } else {
                    render();
                  }
                },
              })
            );
            selRow.appendChild(
              createZlsAvionicsSelect(doc, {
                cls: "zls-frontier-hero-select",
                kicker: "⇅ SORT",
                heading: "OpenAlex Ranking Order",
                title: "OpenAlex result sort order",
                value: state.frontierSort || "relevance",
                options: [
                  { value: "relevance", label: "Relevance", desc: "OpenAlex lexical & concept relevance score" },
                  { value: "date", label: "Newest First", desc: "Sort by publication_date descending" },
                  { value: "cited", label: "Most Cited", desc: "Sort by total OpenAlex cited_by_count" },
                ],
                onChange: (val) => {
                  state.frontierSort = val || "relevance";
                  if (state.frontierResults.length || state.frontierCitesWorkId || state.frontierReferencedByWorkId) {
                    runFrontierLookup();
                  } else {
                    render();
                  }
                },
              })
            );
            qSec.appendChild(selRow);

            const go = el(doc, "button", "zls-btn is-primary zls-frontier-fetch-cta", state.frontierLoading ? "Searching…" : "Search OpenAlex");
            go.setAttribute("type", "button");
            go.disabled = state.frontierLoading;
            go.addEventListener("click", () => runFrontierLookup({ kind: "topic" }));
            qSec.appendChild(go);

            const filterRow = el(doc, "div", "zls-rocker-bar");
            makeZlsRockerInto(
              filterRow,
              "Peer-Reviewed Only",
              Boolean(state.frontierPeerReviewedOnly),
              "Exclude Zenodo/repository uploads, preprints, and non-journal records",
              () => {
                state.frontierPeerReviewedOnly = !state.frontierPeerReviewedOnly;
                if (String(state.frontierQuery || "").trim() || state.frontierCitesWorkId || state.frontierReferencedByWorkId) runFrontierLookup();
                else render();
              }
            );
            makeZlsRockerInto(
              filterRow,
              "OA Only",
              Boolean(state.frontierOaOnly),
              "Only return Open-Access works",
              () => {
                state.frontierOaOnly = !state.frontierOaOnly;
                if (String(state.frontierQuery || "").trim() || state.frontierCitesWorkId || state.frontierReferencedByWorkId) runFrontierLookup();
                else render();
              }
            );
            makeZlsRockerInto(
              filterRow,
              "Hide Owned",
              state.frontierLens === "new",
              "Hide papers already matched in your Zotero library",
              () => {
                state.frontierLens = state.frontierLens === "new" ? "all" : "new";
                render();
              }
            );
            qSec.appendChild(filterRow);
            dBody.appendChild(qSec);

            // Snowball Anchor Controls
            const snowSec = el(doc, "div", "zls-drawer-section");
            const snowHead = el(doc, "div", "zls-frontier-box-head");
            snowHead.appendChild(el(doc, "span", "zls-frontier-kicker is-violet", "SNOWBALL ZOTERO PAPER"));
            if (isForwardActive || isBackwardActive) {
              const exitSnowBtn = el(doc, "button", "zls-frontier-mini-btn is-exit", "✕ Exit Snowball");
              exitSnowBtn.setAttribute("type", "button");
              exitSnowBtn.addEventListener("click", () => {
                state.frontierCitesWorkId = "";
                state.frontierCitesLabel = "";
                state.frontierReferencedByWorkId = "";
                state.frontierReferencedByLabel = "";
                if (state.frontierDays === 0) state.frontierDays = 1825;
                if (String(state.frontierQuery || "").trim()) runFrontierLookup();
                else render();
              });
              snowHead.appendChild(exitSnowBtn);
            }
            snowSec.appendChild(snowHead);

            const anchorDisplay = anchorPaper
              ? ((anchorPaper.authorYear || anchorPaper.label || "")
                  ? ((anchorPaper.authorYear || anchorPaper.label) + " — " + (anchorPaper.title || ""))
                  : (anchorPaper.displayTitle || anchorPaper.title || "Selected Paper"))
              : "Choose Zotero anchor paper…";
            const pickerBtn = renderSentinelSourcePickerTrigger(doc, {
              hasSelection: Boolean(anchorPaper),
              isLocal: Boolean(anchorPaper && anchorPaper.isLocalFile),
              isGroup: Boolean(anchorPaper && anchorPaper.isGroup),
              title: "Open 3-Mode Zotero Paper Browser (Search All · Zotero Collections · Active & Shared)",
              displayText: anchorDisplay,
              pillText: "3-Mode Browser ▾",
              onOpen: () => {
                void openSentinelPaperPickerModal({
                  heading: "Select Snowball Anchor Paper",
                  currentItemID: anchorPaper && anchorPaper.itemID ? anchorPaper.itemID : null,
                  currentKey: anchorPaper && anchorPaper.key ? anchorPaper.key : "",
                  currentPaper: anchorPaper || null,
                  onPick: (picked) => {
                    state.frontierSnowballPaper = picked || null;
                    state.frontierPaperCleared = !picked;
                    if (!picked) {
                      state.frontierCitesWorkId = "";
                      state.frontierCitesLabel = "";
                      state.frontierReferencedByWorkId = "";
                      state.frontierReferencedByLabel = "";
                    }
                    render();
                  },
                });
              },
            });
            snowSec.appendChild(pickerBtn);

            const dirRow = el(doc, "div", "zls-row");
            const fwBtn = el(doc, "button", "zls-frontier-dir-btn" + (isForwardActive ? " is-active-forward" : ""));
            fwBtn.setAttribute("type", "button");
            fwBtn.disabled = !anchorPaper || state.frontierLoading;
            fwBtn.appendChild(el(doc, "span", "zls-frontier-seed-led" + (isForwardActive ? " is-on is-violet" : "")));
            fwBtn.appendChild(el(doc, "span", "", "Cited By"));
            fwBtn.addEventListener("click", () => {
              if (anchorPaper) void runFrontierSnowballFromSeed(anchorPaper, "cites");
            });
            dirRow.appendChild(fwBtn);

            const bwBtn = el(doc, "button", "zls-frontier-dir-btn" + (isBackwardActive ? " is-active-backward" : ""));
            bwBtn.setAttribute("type", "button");
            bwBtn.disabled = !anchorPaper || state.frontierLoading;
            bwBtn.appendChild(el(doc, "span", "zls-frontier-seed-led" + (isBackwardActive ? " is-on is-sky" : "")));
            bwBtn.appendChild(el(doc, "span", "", "References"));
            bwBtn.addEventListener("click", () => {
              if (anchorPaper) void runFrontierSnowballFromSeed(anchorPaper, "references");
            });
            dirRow.appendChild(bwBtn);
            snowSec.appendChild(dirRow);
            dBody.appendChild(snowSec);

            // [B-2] Missing From Collection Co-Citation Frequency Ranker
            const gapSec = el(doc, "div", "zls-drawer-section zls-cocitation-drawer-sec");
            gapSec.appendChild(el(doc, "span", "zls-frontier-kicker is-violet", "COLLECTION CO-CITATION GAP RANKER"));
            gapSec.appendChild(
              el(
                doc,
                "span",
                "zls-frontier-box-hint",
                "Inspect up to 20 owned papers in a Zotero Collection (OpenAlex + $0.00 local PDF bibliography fallback) to rank unowned foundational works co-cited across your cohort."
              )
            );
            const gapScopeRow = el(doc, "div", "zls-row");
            const pickColBtn = el(
              doc,
              "button",
              "zls-btn zls-cocitation-scope-btn"
            );
            pickColBtn.setAttribute("type", "button");
            pickColBtn.appendChild(createZlsDestSvgIcon(doc, "folder", 12));
            pickColBtn.appendChild(
              el(doc, "span", "", (state.coCitationScopeLabel || state.scopeLabel || "Active Scope") + " ▾")
            );
            pickColBtn.setAttribute("title", "Choose a Zotero Collection or Library scope for Co-Citation Gap Ranking");
            pickColBtn.addEventListener("click", () => {
              openSentinelDestinationPickerModal({
                heading: "Missing From Collection — Choose Zotero Collection Scope",
                includeInbox: false,
                allowReadOnly: true,
                currentSelection: state.coCitationScopeDestId || state.scopeDestId || "",
                onPick: (picked) => {
                  if (!picked) return;
                  const lbl =
                    picked.kind === "collection"
                      ? (picked.pathLabel || picked.targetLabel || picked.name)
                      : (picked.libraryName || "My Library");
                  void runMissingFromCollectionCoCitationRanker({
                    destId: picked.destId,
                    libraryID: Number(picked.libraryID) || null,
                    collectionID: picked.kind === "collection" && picked.collectionId ? Number(picked.collectionId) : null,
                    scopeLabel: lbl,
                  });
                },
              });
            });
            gapScopeRow.appendChild(pickColBtn);

            const missingColBtn = el(
              doc,
              "button",
              "zls-btn is-primary zls-missing-from-collection-btn",
              state.frontierLoading ? "Ranking…" : "🕳️ Missing From Collection"
            );
            missingColBtn.setAttribute("type", "button");
            missingColBtn.disabled = Boolean(state.frontierLoading);
            missingColBtn.setAttribute(
              "title",
              "Rank unowned works co-cited across up to 20 owned papers in the selected Zotero Collection"
            );
            missingColBtn.addEventListener("click", () => {
              void runMissingFromCollectionCoCitationRanker();
            });
            gapScopeRow.appendChild(missingColBtn);
            gapSec.appendChild(gapScopeRow);
            dBody.appendChild(gapSec);
          },
        },
        {
          id: "seeds",
          vlabel: isSeedExecuted ? "● Study Seeds" : "Study Seeds",
          title: "Study Seeds",
          toneCls: "is-rail-sky",
          drawerToneCls: "is-drawer-sky",
          isModeActive: isSeedExecuted,
          tip: "Quick-fill topic preset chips — click through seeds smoothly while keeping the drawer open",
          renderBody: (dBody) => {
            const sec = el(doc, "div", "zls-drawer-section");
            sec.appendChild(
              el(doc, "span", "zls-frontier-box-hint", "Quick-fill topic presets — click one to query OpenAlex and click through seeds, or × to remove.")
            );
            const seedsActions = el(doc, "div", "zls-row");
            if (mergedSeeds.dismissedCount > 0) {
              const restoreBtn = el(doc, "button", "zls-frontier-mini-btn", "↺ Restore (" + mergedSeeds.dismissedCount + ")");
              restoreBtn.setAttribute("type", "button");
              restoreBtn.addEventListener("click", () => {
                writeFrontierSeedPrefs(sentApi, { dismissedIds: [] });
                render();
              });
              seedsActions.appendChild(restoreBtn);
            }
            const addSeedBtn = el(doc, "button", "zls-frontier-mini-btn", "+ Add Seed");
            addSeedBtn.setAttribute("type", "button");
            addSeedBtn.addEventListener("click", () => {
              if (state.frontierEditingSeed && state.frontierEditingSeed.isNew) {
                state.frontierEditingSeed = null;
              } else {
                state.frontierEditingSeed = {
                  id: "custom_" + Date.now(),
                  label: "",
                  query: String(state.frontierQuery || "").trim(),
                  studyTag: "",
                  isCustom: true,
                  isNew: true,
                };
              }
              render();
            });
            seedsActions.appendChild(addSeedBtn);

            if (visibleSeeds.length > 0) {
              const clearAllBtn = el(doc, "button", "zls-frontier-mini-btn", "Clear All");
              clearAllBtn.setAttribute("type", "button");
              clearAllBtn.addEventListener("click", () => {
                const allObjIds = (studySeedInfo.seeds || []).map((sd) => sd.id);
                writeFrontierSeedPrefs(sentApi, { customSeeds: [], dismissedIds: allObjIds });
                state.frontierEditingSeed = null;
                render();
              });
              seedsActions.appendChild(clearAllBtn);
            }
            sec.appendChild(seedsActions);

            if (visibleSeeds.length > 0) {
              const chipsRow = el(doc, "div", "zls-frontier-seed-chips");
              let activeSeedObj = null;
              for (let si = 0; si < visibleSeeds.length; si++) {
                const sd = visibleSeeds[si];
                const isSeedActive =
                  !state.frontierCitesWorkId &&
                  !state.frontierReferencedByWorkId &&
                  String(state.frontierQuery || "").trim().toLowerCase() === String(sd.query || "").trim().toLowerCase() &&
                  Boolean(sd.query);
                if (isSeedActive) activeSeedObj = sd;

                const chip = el(doc, "div", "zls-frontier-seed-chip" + (isSeedActive ? " is-active" : ""));
                const mainBtn = el(doc, "button", "zls-frontier-seed-main");
                mainBtn.setAttribute("type", "button");
                mainBtn.setAttribute("title", "Click to query OpenAlex: " + sd.query);
                mainBtn.appendChild(el(doc, "span", "zls-frontier-seed-led" + (isSeedActive ? " is-on" : "")));
                mainBtn.appendChild(el(doc, "span", "zls-frontier-seed-lbl", sd.label));
                mainBtn.addEventListener("click", () => {
                  state.frontierQuery = sd.query;
                  state.frontierStudyTag = sd.studyTag || "";
                  state.frontierCitesWorkId = "";
                  state.frontierReferencedByWorkId = "";
                  state.frontierActiveDrawer = "seeds";
                  runFrontierLookup({ kind: "seed", seedLabel: sd.label });
                });
                chip.appendChild(mainBtn);

                const rmBtn = el(doc, "button", "zls-frontier-seed-remove", "×");
                rmBtn.setAttribute("type", "button");
                rmBtn.setAttribute("title", "Remove \"" + sd.label + "\" seed");
                rmBtn.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  const cur = readFrontierSeedPrefs(sentApi);
                  if (sd.isCustom) {
                    writeFrontierSeedPrefs(sentApi, {
                      customSeeds: cur.customSeeds.filter((c) => c && c.id !== sd.id),
                    });
                  } else {
                    const nextDis = cur.dismissedIds.includes(sd.id) ? cur.dismissedIds : cur.dismissedIds.concat([sd.id]);
                    writeFrontierSeedPrefs(sentApi, { dismissedIds: nextDis });
                  }
                  if (isSeedActive) {
                    state.frontierQuery = "";
                    state.frontierStudyTag = "";
                  }
                  if (state.frontierEditingSeed && state.frontierEditingSeed.id === sd.id) {
                    state.frontierEditingSeed = null;
                  }
                  render();
                });
                chip.appendChild(rmBtn);
                chipsRow.appendChild(chip);
              }
              if (activeSeedObj && !state.frontierEditingSeed) {
                const editActBtn = el(doc, "button", "zls-frontier-mini-btn", "✎ Edit Active Seed");
                editActBtn.setAttribute("type", "button");
                editActBtn.addEventListener("click", () => {
                  state.frontierEditingSeed = Object.assign({}, activeSeedObj, { isNew: false });
                  render();
                });
                chipsRow.appendChild(editActBtn);
              }
              sec.appendChild(chipsRow);
            } else if (!state.frontierEditingSeed) {
              sec.appendChild(
                el(doc, "div", "zls-frontier-empty-inline", "No Study Seeds pinned. Click + Add Seed to save a reusable OpenAlex topic preset.")
              );
            }

            if (state.frontierEditingSeed) {
              const ed = state.frontierEditingSeed;
              const edRow = el(doc, "div", "zls-frontier-seed-editor");
              const lblInp = el(doc, "input", "zls-input zls-frontier-seed-inp");
              lblInp.setAttribute("type", "text");
              lblInp.setAttribute("placeholder", "Seed label (e.g., Working Memory & Load)");
              lblInp.value = ed.label || "";
              lblInp.addEventListener("input", () => { ed.label = lblInp.value; });
              edRow.appendChild(lblInp);

              const qInp = el(doc, "input", "zls-input zls-frontier-seed-inp is-wide");
              qInp.setAttribute("type", "text");
              qInp.setAttribute("placeholder", "OpenAlex query (e.g., cognitive load OR working memory)");
              qInp.value = ed.query || "";
              qInp.addEventListener("input", () => { ed.query = qInp.value; });
              edRow.appendChild(qInp);

              const saveSeedBtn = el(doc, "button", "zls-btn is-primary", "Save Seed");
              saveSeedBtn.setAttribute("type", "button");
              saveSeedBtn.addEventListener("click", () => {
                const cleanQ = String(ed.query || "").trim();
                const cleanL = String(ed.label || cleanQ).trim().slice(0, 44);
                if (!cleanQ) return;
                const cur = readFrontierSeedPrefs(sentApi);
                if (ed.isCustom) {
                  const existingIdx = cur.customSeeds.findIndex((c) => c && c.id === ed.id);
                  const rec = { id: ed.id, label: cleanL, query: cleanQ, studyTag: ed.studyTag || "" };
                  const nextCustom = cur.customSeeds.slice();
                  if (existingIdx >= 0) nextCustom[existingIdx] = rec;
                  else nextCustom.push(rec);
                  writeFrontierSeedPrefs(sentApi, { customSeeds: nextCustom });
                } else {
                  const nextOv = Object.assign({}, cur.overrides);
                  nextOv[ed.id] = { label: cleanL, query: cleanQ };
                  writeFrontierSeedPrefs(sentApi, { overrides: nextOv });
                }
                state.frontierEditingSeed = null;
                state.frontierQuery = cleanQ;
                render();
              });
              edRow.appendChild(saveSeedBtn);

              const cancelSeedBtn = el(doc, "button", "zls-btn", "Cancel");
              cancelSeedBtn.setAttribute("type", "button");
              cancelSeedBtn.addEventListener("click", () => {
                state.frontierEditingSeed = null;
                render();
              });
              edRow.appendChild(cancelSeedBtn);
              sec.appendChild(edRow);
            }
            dBody.appendChild(sec);
          },
        },
        {
          id: "rules",
          vlabel: "Intake Rules",
          title: "Intake Rules",
          toneCls: "is-rail-violet",
          drawerToneCls: "is-drawer-violet",
          isModeActive: false,
          tip: "Open-Access PDF attachment and APA 7 sentence-case title rules on import",
          renderBody: (dBody) => {
            const sec = el(doc, "div", "zls-drawer-section");
            sec.appendChild(el(doc, "span", "zls-frontier-kicker is-violet", "IMPORT & HYGIENE ROCKERS"));
            const rockBar = el(doc, "div", "zls-rocker-bar");
            makeZlsRockerInto(
              rockBar,
              "Attach OA PDF",
              Boolean(state.frontierAttachOaPdf),
              "Download & attach Open-Access PDFs (OpenAlex + Unpaywall fallback) on Zotero import or folder save",
              () => { state.frontierAttachOaPdf = !state.frontierAttachOaPdf; render(); }
            );
            makeZlsRockerInto(
              rockBar,
              "APA 7 Title",
              Boolean(state.frontierApplyApa7),
              "Auto-clean imported titles to APA 7 sentence case while preserving proper nouns & acronyms",
              () => { state.frontierApplyApa7 = !state.frontierApplyApa7; render(); }
            );
            sec.appendChild(rockBar);
            dBody.appendChild(sec);
            appendSessionAndProxyIntakeRules(doc, dBody, rockBar);
          },
        },
      ];

      // ── Tab 1 Main Results Console Starting at Pixel 1 ──
      const resultsMain = el(doc, "div", "zls-results-main");
      const frontierDestCatalog = buildSentinelDestinationCatalog(true, false);
      const frontierGlobalDest = resolveSentinelDest(frontierDestCatalog, state.frontierDestId || state.frontierTargetMode || "inbox");
      const frontierGlobalShort = formatShortDestLabel(frontierGlobalDest);

      const totalLoaded = state.frontierResults.length;
      const showingInfo = (() => {
        if (state.frontierLoading) {
          const pm = state.frontierPendingMeta || {};
          return {
            active: true,
            tone: pm.tone || (state.frontierCitesWorkId || state.frontierReferencedByWorkId ? "is-violet" : "is-sky"),
            kicker: "FETCHING RESULTS FOR:",
            badge: pm.badge || (state.frontierCitesWorkId ? "SNOWBALL · CITED BY" : state.frontierReferencedByWorkId ? "SNOWBALL · REFERENCES" : "OPENALEX SEARCH"),
            subject: pm.subject || state.frontierCitesLabel || state.frontierReferencedByLabel || (state.frontierQuery ? ("\"" + state.frontierQuery + "\"") : "OpenAlex…"),
            meta: pm.meta || "Querying OpenAlex…",
          };
        }
        if (totalLoaded > 0) {
          const ex = state.frontierExecutedMeta || null;
          if (ex && ex.subject) {
            return {
              active: true,
              tone: ex.tone || "is-sky",
              kicker: "SHOWING RESULTS FOR:",
              badge: ex.badge || "OPENALEX SEARCH",
              subject: ex.subject,
              meta: ex.meta || "",
            };
          }
          return {
            active: true,
            tone: state.frontierCitesWorkId || state.frontierReferencedByWorkId ? "is-violet" : "is-sky",
            kicker: "SHOWING RESULTS FOR:",
            badge: state.frontierCitesWorkId ? "SNOWBALL · CITED BY" : state.frontierReferencedByWorkId ? "SNOWBALL · REFERENCES" : "OPENALEX SEARCH",
            subject: state.frontierCitesLabel || state.frontierReferencedByLabel || ("\"" + String(state.frontierQuery || "Loaded discovery results").trim() + "\""),
            meta: [formatZlsWindowLabel(state.frontierReferencedByWorkId ? 0 : state.frontierDays), formatZlsSortLabel(state.frontierSort)].join(" · "),
          };
        }
        return {
          active: false,
          tone: "is-standby",
          kicker: "SHOWING RESULTS FOR:",
          badge: "STANDBY",
          subject: "No results loaded yet — use Search & Snowball or Study Seeds in the left drawer",
          meta: "",
        };
      })();

      const showLamp = el(doc, "div", "zls-frontier-showing-lamp " + showingInfo.tone + (showingInfo.active ? " is-active" : " is-standby"));
      const showLeft = el(doc, "div", "zls-frontier-showing-left");
      showLeft.appendChild(el(doc, "span", "zls-annun-led " + (showingInfo.tone === "is-sky" ? "is-cyan" : showingInfo.tone)));
      showLeft.appendChild(el(doc, "span", "zls-annun-lamp-kicker zls-frontier-showing-kicker", showingInfo.kicker));
      showLeft.appendChild(el(doc, "span", "zls-frontier-showing-badge " + showingInfo.tone, showingInfo.badge));
      showLeft.appendChild(el(doc, "span", "zls-frontier-showing-subject", showingInfo.subject));
      showLamp.appendChild(showLeft);

      const showRight = el(doc, "div", "zls-frontier-showing-right");
      const quickGapBtn = el(
        doc,
        "button",
        "zls-console-pill-btn is-violet-pill zls-missing-from-collection-pill",
        "🕳️ Missing From Collection"
      );
      quickGapBtn.setAttribute("type", "button");
      quickGapBtn.disabled = Boolean(state.frontierLoading);
      quickGapBtn.setAttribute(
        "title",
        "Rank unowned works co-cited across up to 20 owned papers in your active Zotero Collection (OpenAlex + $0.00 local PDF bibliography fallback)"
      );
      quickGapBtn.addEventListener("click", () => {
        void runMissingFromCollectionCoCitationRanker();
      });
      showRight.appendChild(quickGapBtn);

      const refineBtn = el(doc, "button", "zls-console-pill-btn is-sky-pill", "✎ Refine Search");
      refineBtn.setAttribute("type", "button");
      refineBtn.setAttribute("title", "Unfold or fold the Search & Snowball left drawer");
      refineBtn.addEventListener("click", () => {
        state.frontierActiveDrawer = state.frontierActiveDrawer === "search" ? "" : "search";
        render();
      });
      showRight.appendChild(refineBtn);

      if (state.frontierHistoryStack.length > 0 && !state.frontierLoading) {
        const backBtn = el(doc, "button", "zls-frontier-mini-btn", "← Back");
        backBtn.setAttribute("type", "button");
        backBtn.setAttribute("title", "Return to previous OpenAlex / Snowball discovery results ($0.00)");
        backBtn.addEventListener("click", restoreFrontierHistorySnapshot);
        showRight.appendChild(backBtn);
      }
      if (showingInfo.meta) {
        showRight.appendChild(el(doc, "span", "zls-frontier-showing-meta", showingInfo.meta));
      }
      const hasFrontierResettableState = Boolean(
        totalLoaded > 0 ||
        String(state.frontierQuery || "").trim() ||
        state.frontierCitesWorkId ||
        state.frontierReferencedByWorkId ||
        anchorPaper ||
        String(state.frontierLocalFilter || "").trim() ||
        state.frontierLens !== "all" ||
        state.frontierPeerReviewedOnly ||
        state.frontierOaOnly ||
        state.frontierStudyTag ||
        state.frontierSelectedUids.size > 0 ||
        state.frontierItemDestOverrides.size > 0 ||
        state.frontierItemTagOverrides.size > 0 ||
        (Array.isArray(state.globalImportTags) && state.globalImportTags.length > 0) ||
        state.frontierHistoryStack.length > 0
      );
      maybeRenderSentinelSnapshotsTrigger(doc, showRight);
      if (hasFrontierResettableState && !state.frontierLoading) {
        const rstShowBtn = el(doc, "button", "zls-frontier-mini-btn zls-reset-clean-btn", "↺ Reset");
        rstShowBtn.setAttribute("type", "button");
        rstShowBtn.setAttribute("title", "Reset OpenAlex & Snowballing to a 100% clean slate with nothing preselected");
        rstShowBtn.addEventListener("click", () => {
          state.frontierQuery = "";
          state.frontierDays = 1825;
          state.frontierSort = "relevance";
          state.frontierLens = "all";
          state.frontierLocalFilter = "";
          state.frontierPeerReviewedOnly = false;
          state.frontierOaOnly = false;
          state.frontierCitesWorkId = "";
          state.frontierCitesLabel = "";
          state.frontierCitesExpectedCount = null;
          state.frontierReferencedByWorkId = "";
          state.frontierReferencedByLabel = "";
          state.frontierSnowballPaper = null;
          state.frontierPaperCleared = true;
          state.frontierEditingSeed = null;
          state.frontierStudyTag = "";
          state.frontierResults = [];
          state.frontierPage = 1;
          state.frontierTotalCount = 0;
          state.frontierHasMore = false;
          state.frontierRawLoadedCount = 0;
          state.frontierHistoryStack = [];
          state.frontierExecutedMeta = null;
          state.frontierExecutedParams = null;
          state.frontierPendingMeta = null;
          state.frontierSelectedUids = new Set();
          state.frontierExpandedAbstracts = new Set();
          state.frontierItemDestOverrides = new Map();
          state.frontierItemTagOverrides = new Map();
          state.globalImportTags = [];
          state.frontierMd = "";
          if (!state.frontierActiveDrawer) state.frontierActiveDrawer = "search";
          state.statusMsg = "Reset OpenAlex & Snowballing workspace to a clean slate.";
          render();
        });
        showRight.appendChild(rstShowBtn);
      }
      showLamp.appendChild(showRight);
      resultsMain.appendChild(showLamp);

      const baseVisibleResults = core && typeof core.filterFrontierResultsByLens === "function"
        ? core.filterFrontierResultsByLens(state.frontierResults || [], state.frontierLens || "all", state.frontierLocalFilter || "")
        : (state.frontierResults || []);
      const visibleResults =
        state.hideSkippedWorks && core && typeof core.isWorkInSkippedList === "function"
          ? baseVisibleResults.filter((c) => !core.isWorkInSkippedList(state.skippedWorks, c))
          : baseVisibleResults;
      const unownedVisible = visibleResults.filter((c) => c && !c.existingItem && !state.frontierImportedByUid.has(c.uid));
      const selectedFrontierWorks = (state.frontierResults || []).filter(
        (c) =>
          c &&
          state.frontierSelectedUids.has(c.uid) &&
          !c.existingItem &&
          !state.frontierImportedByUid.has(c.uid) &&
          !(state.hideSkippedWorks && core && typeof core.isWorkInSkippedList === "function" && core.isWorkInSkippedList(state.skippedWorks, c))
      );

      if (selectedFrontierWorks.length > 0) {
        resultsMain.appendChild(
          renderMultiSelectBatchBar({
            count: selectedFrontierWorks.length,
            busy: state.frontierBatchImporting,
            globalShortLabel: frontierGlobalShort,
            currentGlobalDestId: (frontierGlobalDest && frontierGlobalDest.destId) || "",
            onSetDestination: (destId) => {
              for (let si = 0; si < selectedFrontierWorks.length; si++) {
                const w = selectedFrontierWorks[si];
                w._targetDestId = destId || "";
                if (destId) state.frontierItemDestOverrides.set(w.uid, destId);
                else state.frontierItemDestOverrides.delete(w.uid);
              }
              render();
            },
            onAddTags: (newTags) => {
              for (let si = 0; si < selectedFrontierWorks.length; si++) {
                const w = selectedFrontierWorks[si];
                const cur = Array.isArray(w._importTags) ? w._importTags : (state.frontierItemTagOverrides.get(w.uid) || []);
                const merged = Array.from(new Set(cur.concat(newTags).map((x) => String(x || "").trim()).filter(Boolean)));
                w._importTags = merged;
                if (merged.length) state.frontierItemTagOverrides.set(w.uid, merged);
                else state.frontierItemTagOverrides.delete(w.uid);
              }
            },
            onImportSelected: importSelectedFrontierWorks,
            onClearSelection: () => {
              state.frontierSelectedUids = new Set();
              render();
            },
          })
        );
      }

      if (state.frontierResults.length > 0) {
        const ctrlCard = el(doc, "div", "zls-card zls-frontier-ctrl");
        const destBar = el(doc, "div", "zls-frontier-dest-bar");
        const localRow = el(doc, "div", "zls-row");
        const locInp = el(doc, "input", "zls-input");
        locInp.setAttribute("placeholder", "Instant $0.00 filter across loaded works (author, venue, keyword, DOI)…");
        locInp.value = state.frontierLocalFilter || "";
        locInp.addEventListener("input", () => {
          state.frontierLocalFilter = locInp.value;
          const pos = locInp.selectionStart;
          clearTimeout(window._zlsLocTimer);
          window._zlsLocTimer = setTimeout(() => {
            state._pendingLocFocus = pos;
            render();
          }, 90);
        });
        localRow.appendChild(locInp);
        localRow.appendChild(el(doc, "span", "zls-lens-readout", "SHOWING " + visibleResults.length + " / " + state.frontierResults.length));
        if (state.frontierLens !== "all" || state.frontierLocalFilter) {
          const resetBtn = el(doc, "button", "zls-btn", "Reset Filter");
          resetBtn.addEventListener("click", () => {
            state.frontierLens = "all";
            state.frontierLocalFilter = "";
            render();
          });
          localRow.appendChild(resetBtn);
        }
        destBar.appendChild(localRow);
        if (state._pendingLocFocus != null) {
          const p = state._pendingLocFocus;
          state._pendingLocFocus = null;
          setTimeout(() => {
            try {
              locInp.focus();
              locInp.setSelectionRange(p, p);
            } catch (_) {}
          }, 5);
        }

        const preselectedVisible = unownedVisible.filter((c) => {
          const hasDest = Boolean(c._targetDestId || state.frontierItemDestOverrides.get(c.uid));
          const tgs = Array.isArray(c._importTags) ? c._importTags : (state.frontierItemTagOverrides.get(c.uid) || []);
          return hasDest || tgs.length > 0;
        });
        const importableUids = unownedVisible.map((c) => c.uid);
        const selCount = importableUids.filter((u) => state.frontierSelectedUids.has(u)).length;

        const actRow = el(doc, "div", "zls-row");
        if (importableUids.length > 0) {
          const allSel = selCount === importableUids.length && selCount > 0;
          const toggleAllBtn = el(doc, "button", "zls-btn", allSel ? "Clear Selection" : ("Select All New (" + importableUids.length + ")"));
          toggleAllBtn.setAttribute("type", "button");
          toggleAllBtn.addEventListener("click", () => {
            state.frontierSelectedUids = allSel ? new Set() : new Set(importableUids);
            render();
          });
          actRow.appendChild(toggleAllBtn);

          if (preselectedVisible.length > 0 && preselectedVisible.length < unownedVisible.length) {
            const impPreBtn = el(
              doc,
              "button",
              "zls-btn is-import-violet",
              state.frontierBatchImporting ? "Broadcasting…" : ("📡 Import Preselected (" + preselectedVisible.length + ")")
            );
            impPreBtn.setAttribute("type", "button");
            impPreBtn.disabled = state.frontierBatchImporting;
            impPreBtn.setAttribute("title", "Broadcast only unowned works with preselected per-item collections or tags");
            impPreBtn.addEventListener("click", () => { void runFrontierBatchBroadcastImport(preselectedVisible); });
            actRow.appendChild(impPreBtn);
          }

          const impAllNewBtn = el(
            doc,
            "button",
            "zls-btn is-import-violet",
            state.frontierBatchImporting ? "Broadcasting…" : ("📥 Import All New (" + unownedVisible.length + ")")
          );
          impAllNewBtn.setAttribute("type", "button");
          impAllNewBtn.disabled = state.frontierBatchImporting;
          impAllNewBtn.setAttribute("title", "Broadcast all visible unowned works (and Open-Access PDFs) to their preselected destinations or global Import To target");
          impAllNewBtn.addEventListener("click", () => { void runFrontierBatchBroadcastImport(unownedVisible); });
          actRow.appendChild(impAllNewBtn);
        }

        const frontierDateISO = new Date().toISOString().slice(0, 10);
        actRow.appendChild(
          createZlsExportMenuButton(doc, {
            label: "💾 Export ▾",
            heading: "EXPORT DISCOVERED WORKS",
            title: "Export loaded OpenAlex & Snowballing works as Markdown Digest, BibTeX, RIS, or APA 7",
            items: [
              {
                label: "Copy Markdown Digest (.md)",
                desc: "Full Literature Discovery Digest Markdown",
                onSelect: () => {
                  copyStringSafeZls(state.frontierMd);
                  state.statusMsg = "Copied Literature Discovery Digest Markdown.";
                  render();
                },
              },
              {
                label: "Copy BibTeX (.bib)",
                desc: "BibTeX entries for visible discovered works",
                onSelect: () => {
                  const bib = core && typeof core.formatCandidatesBibtex === "function" ? core.formatCandidatesBibtex(visibleResults) : "";
                  copyStringSafeZls(bib);
                  state.statusMsg = "Copied BibTeX (.bib) for " + visibleResults.length + " work(s).";
                  render();
                },
              },
              {
                label: "Copy RIS (.ris)",
                desc: "RIS bibliographic records for visible works",
                onSelect: () => {
                  const ris = core && typeof core.formatCandidatesRis === "function" ? core.formatCandidatesRis(visibleResults) : "";
                  copyStringSafeZls(ris);
                  state.statusMsg = "Copied RIS (.ris) for " + visibleResults.length + " work(s).";
                  render();
                },
              },
              {
                label: "Copy APA 7 References",
                desc: "Formatted APA 7 reference list",
                onSelect: () => {
                  const apa = core && typeof core.formatCandidatesApa7 === "function" ? core.formatCandidatesApa7(visibleResults) : "";
                  copyStringSafeZls(apa);
                  state.statusMsg = "Copied APA 7 reference list to clipboard.";
                  render();
                },
              },
              {
                label: "Save Markdown Digest (.md)…",
                desc: "Write Literature Discovery Digest to disk",
                onSelect: () => {
                  void saveSentinelExportFile("Literature_Discovery_Digest_" + frontierDateISO + ".md", "md", "Markdown File", "*.md", state.frontierMd);
                },
              },
              {
                label: "Save BibTeX (.bib)…",
                desc: "Write BibTeX file to disk",
                onSelect: () => {
                  const bib = core && typeof core.formatCandidatesBibtex === "function" ? core.formatCandidatesBibtex(visibleResults) : "";
                  void saveSentinelExportFile("OpenAlex_Discovery_" + frontierDateISO + ".bib", "bib", "BibTeX File", "*.bib", bib);
                },
              },
            ],
          })
        );

        const saveBtn = el(doc, "button", "zls-btn", "Save Digest Note");
        saveBtn.addEventListener("click", saveFrontierNote);
        actRow.appendChild(saveBtn);

        const digestAsset = buildFrontierDigestShareAsset();
        const isDigestStaged = isZlsShareKitStaged(digestAsset.id);
        const skDigestBtn = el(doc, "button", "zls-btn" + (isDigestStaged ? " is-latched-emerald" : ""));
        skDigestBtn.setAttribute("aria-pressed", isDigestStaged ? "true" : "false");
        if (isDigestStaged) {
          skDigestBtn.appendChild(el(doc, "span", "zls-latched-led"));
          skDigestBtn.appendChild(doc.createTextNode("✓ Share Kit"));
        } else {
          skDigestBtn.textContent = "🎁 + Share Kit";
        }
        skDigestBtn.setAttribute(
          "title",
          isDigestStaged
            ? "Literature Discovery Digest staged in 🛒 Share Kit — click again to unload"
            : "Stage privacy-scrubbed Literature Discovery Digest (.md) in Colleague Share Kit Cart"
        );
        skDigestBtn.addEventListener("click", () => void toggleZlsShareKitAsset(digestAsset));
        actRow.appendChild(skDigestBtn);

        const rawToggleBtn = el(doc, "button", "zls-btn" + (state.frontierShowRawMd ? " is-active" : ""), state.frontierShowRawMd ? "▴ Hide .md" : "▾ Raw .md");
        rawToggleBtn.addEventListener("click", () => {
          state.frontierShowRawMd = !state.frontierShowRawMd;
          render();
        });
        actRow.appendChild(rawToggleBtn);
        destBar.appendChild(actRow);
        ctrlCard.appendChild(destBar);

        if (state.frontierShowRawMd && state.frontierMd) {
          ctrlCard.appendChild(el(doc, "pre", "zls-card zls-pre-wrap", state.frontierMd));
        }
        resultsMain.appendChild(ctrlCard);
      } else if (!state.frontierLoading) {
        const emptyCard = el(doc, "div", "zls-card zls-frontier-empty-state");
        emptyCard.appendChild(el(doc, "div", "zls-frontier-empty-title", "Ready for OpenAlex Discovery & Bidirectional Snowballing"));
        emptyCard.appendChild(
          el(
            doc,
            "div",
            "zls-sub",
            "Use the Search & Snowball or Study Seeds drawer on the left to query OpenAlex or trace Cited By (forward) and References (backward) — results appear right here at the top of the console."
          )
        );
        resultsMain.appendChild(emptyCard);
      }

      const cardList = el(doc, "div", "zls-list");
      for (let i = 0; i < visibleResults.length; i++) {
        const cand = visibleResults[i];
        if (!cand) continue;
        const importedRec = state.frontierImportedByUid.get(cand.uid) || null;
        const existingRec = cand.existingItem || null;
        const isOwned = Boolean(importedRec || existingRec);
        const isChecked = state.frontierSelectedUids.has(cand.uid);
        const isAbsOpen = state.frontierExpandedAbstracts.has(cand.uid);
        const displayTitle = state.frontierApplyApa7 ? (cand.proposedApaTitle || cand.title) : cand.title;

        const cardOverrideId = cand._targetDestId || state.frontierItemDestOverrides.get(cand.uid) || "";
        const cardEffectiveDest = cardOverrideId
          ? resolveSentinelDest(frontierDestCatalog, cardOverrideId)
          : frontierGlobalDest;
        const isLocalDest = Boolean(cardEffectiveDest && cardEffectiveDest.kind === "local-folder");

        const tierCls = cand.isJournalArticle
          ? (cand.oaPdfUrl ? " is-tier-oa-journal" : " is-tier-journal")
          : " is-tier-repo";
        const frontierCardAnchorId = String(cand.uid || ("f-" + i));
        const cCard = el(doc, "div", "zls-card zls-frontier-card" + tierCls + (isOwned ? " is-owned" : ""));
        cCard.setAttribute("data-sentinel-card-id", frontierCardAnchorId);
        const headRow = el(doc, "div", "zls-frontier-telemetry-strip");

        if (!isOwned) {
          const cb = el(doc, "input", "zls-frontier-cb");
          cb.setAttribute("type", "checkbox");
          cb.checked = isChecked;
          cb.setAttribute("title", "Select for batch destination, tag, or import");
          cb.addEventListener("change", () => {
            if (cb.checked) state.frontierSelectedUids.add(cand.uid);
            else state.frontierSelectedUids.delete(cand.uid);
            state._pendingScrollAnchorId = String(cand.uid || ("f-" + i));
            render();
          });
          headRow.appendChild(cb);
        }

        if (importedRec) {
          headRow.appendChild(renderImportedReceiptStamp(doc, importedRec, false));
        } else if (existingRec) {
          headRow.appendChild(
            el(
              doc,
              "span",
              "zls-frontier-stamp is-owned",
              "✓ IN LIBRARY" + (existingRec.citekey ? (" · @" + existingRec.citekey) : "")
            )
          );
        }

        if (typeof cand.coCitedCount === "number" && cand.coCitedCount > 0) {
          const cohortTotal = Math.max(cand.coCitedCount, Number(cand.totalCohortSize) || cand.coCitedCount);
          const coBadge = el(
            doc,
            "span",
            "zls-cocited-gap-badge",
            "🕳️ Cited by " + cand.coCitedCount + "/" + cohortTotal + " in collection"
          );
          if (Array.isArray(cand.citingSources) && cand.citingSources.length > 0) {
            const citers = cand.citingSources
              .map((s) => (s.citekey ? ("@" + s.citekey) : (s.title || s.key || "paper")))
              .slice(0, 8)
              .join(", ");
            coBadge.setAttribute("title", "Co-cited by owned collection papers: " + citers);
          }
          headRow.appendChild(coBadge);
        }

        const addZlsTelSeg = (txt, toneCls, withSep) => {
          if (withSep) headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
          headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg" + (toneCls ? (" " + toneCls) : ""), txt));
        };
        addZlsTelSeg(
          cand.isJournalArticle
            ? "JOURNAL"
            : cand.isConferencePaper
            ? "CONFERENCE"
            : cand.isPreprintOrRepo
            ? "PREPRINT / REPO"
            : "WORK",
          cand.isJournalArticle || cand.isConferencePaper ? "is-journal" : "is-repo",
          false
        );
        if (cand.oaPdfUrl) addZlsTelSeg("OA PDF READY", "is-oa", true);
        else if (cand.isOa) addZlsTelSeg("OA LANDING PAGE", "is-muted", true);
        else addZlsTelSeg("METADATA" + (cand.abstractText ? " + ABSTRACT" : ""), "is-muted", true);
        if (cand.citedByCount > 0) addZlsTelSeg("★ " + cand.citedByCount + " CITE" + (cand.citedByCount === 1 ? "" : "S"), "is-cites", true);
        if (typeof cand.fwci === "number" && cand.fwci >= 1.5) {
          headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
          const fwEl = el(doc, "span", "zls-frontier-tel-seg is-fwci", "⚡ " + cand.fwci.toFixed(1) + "× FWCI");
          fwEl.setAttribute(
            "title",
            "Field-Weighted Citation Impact (" +
              cand.fwci.toFixed(2) +
              "×): cited " +
              cand.fwci.toFixed(1) +
              "× more than the world average for this year & discipline (1.0× = world average)"
          );
          headRow.appendChild(fwEl);
        }
        if (state.frontierApplyApa7 && cand.titleChanged) addZlsTelSeg("APA 7 CLEANED", "is-apa", true);
        {
          const cardVenue = String(cand.publicationTitle || cand.venue || "").trim();
          const cardYear = String(cand.year || (cand.publicationDate || "").slice(0, 4) || "").trim();
          const isRetr = Boolean(cand.isRetracted);
          const isPeer = !isRetr && Boolean(cand.isPeerReviewed);
          const isPrep = !isRetr && !isPeer && Boolean(cand.isPreprintOrRepo);
          if (isRetr) cCard.classList.add("has-pr-corner-retracted");
          else if (isPeer) cCard.classList.add("has-pr-corner-reviewed");
          else if (isPrep) cCard.classList.add("has-pr-corner-preprint");

          if (cardVenue || /^\d{4}$/.test(cardYear) || isRetr || isPeer || isPrep) {
            const rightStrip = el(doc, "div", "zls-card-tel-right");
            if (cardVenue) {
              const isVenueFilt = String(state.frontierLocalFilter || "").trim().toLowerCase() === cardVenue.toLowerCase();
              const vBtn = el(
                doc,
                "button",
                "zls-card-venue-pill" + (isVenueFilt ? " is-active-filter" : ""),
                cardVenue
              );
              vBtn.setAttribute("type", "button");
              const tipBits = [
                cardVenue,
                cand.publisher ? ("Publisher: " + cand.publisher) : "",
                formatVolIssuePagesZls(cand.volume, cand.issue, cand.pages),
                isVenueFilt ? "Click to clear venue filter ($0.00)" : "Click to filter loaded results to this venue ($0.00)",
              ].filter(Boolean);
              vBtn.setAttribute("title", tipBits.join(" — "));
              vBtn.addEventListener("click", () => {
                state.frontierLocalFilter = isVenueFilt ? "" : cardVenue;
                render();
              });
              rightStrip.appendChild(vBtn);
            }
            if (/^\d{4}$/.test(cardYear)) {
              const yrEl = el(doc, "span", "zls-card-year-pill", cardYear);
              if (cand.publicationDate && cand.publicationDate.length > 4) {
                yrEl.setAttribute("title", "Published: " + cand.publicationDate);
              }
              rightStrip.appendChild(yrEl);
            }
            if (isRetr || isPeer || isPrep) {
              const prCls = isRetr ? "is-retracted" : isPeer ? "is-peer-reviewed" : "is-preprint";
              const prFlag = el(doc, "span", "zls-card-pr-flag " + prCls);
              const prLed = el(doc, "span", "zls-card-pr-led");
              prLed.setAttribute("aria-hidden", "true");
              prFlag.appendChild(prLed);
              prFlag.appendChild(
                el(doc, "span", "zls-card-pr-txt", isRetr ? "⚠ RETRACTED" : isPeer ? "✓ PEER-REVIEWED" : "PREPRINT")
              );
              prFlag.setAttribute(
                "title",
                isRetr
                  ? "⚠ RETRACTED WORK — Indexed as retracted in OpenAlex / Crossref. Verify retraction notice before citing."
                  : isPeer
                  ? "Peer-Reviewed Venue — Published in an indexed journal or peer-reviewed conference proceedings" +
                    (cardVenue ? (" (" + cardVenue + ")") : "")
                  : "Preprint / Repository Deposit — Not yet a peer-reviewed journal version of record"
              );
              rightStrip.appendChild(prFlag);
            }
            headRow.appendChild(rightStrip);
          }
        }
        cCard.appendChild(headRow);

        cCard.appendChild(el(doc, "div", "zls-frontier-title", displayTitle));
        const metaParts = [
          cand.authorsLabel,
          cand.publicationDate || cand.year,
          cand.publicationTitle,
          formatVolIssuePagesZls(cand.volume, cand.issue, cand.pages),
        ].filter(Boolean);
        if (metaParts.length) {
          cCard.appendChild(el(doc, "div", "zls-sub zls-frontier-meta", metaParts.join(" · ")));
        }

        if (isAbsOpen && cand.abstractText) {
          cCard.appendChild(renderZlsUvSkimAbstractBox(doc, cand.abstractText, frontierCardAnchorId));
        }

        const cActs = el(doc, "div", "zls-row zls-frontier-acts");
        if (!isOwned) {
          const isImpThis = state.frontierImportingUid === cand.uid;
          const impBtn = el(
            doc,
            "button",
            "zls-btn is-import-violet",
            isImpThis ? (isLocalDest ? "Saving…" : "Importing…") : (isLocalDest ? "+ Save to Folder" : "+ Import to Zotero")
          );
          impBtn.setAttribute("type", "button");
          impBtn.disabled = isImpThis || state.frontierBatchImporting;
          impBtn.addEventListener("click", () => importSingleFrontierWork(cand, false));
          cActs.appendChild(impBtn);

          cActs.appendChild(
            renderPerCardDestinationSelector(doc, {
              catalog: frontierDestCatalog,
              globalDest: frontierGlobalDest,
              overrideDestId: cardOverrideId,
              itemTitle: displayTitle,
              onPickOverride: (destId) => {
                cand._targetDestId = destId;
                state.frontierItemDestOverrides.set(cand.uid, destId);
                render();
              },
              onResetOverride: () => {
                cand._targetDestId = "";
                state.frontierItemDestOverrides.delete(cand.uid);
                render();
              },
            })
          );

          cActs.appendChild(
            renderPerCardImportTagSelector(doc, {
              itemTags: cand._importTags || state.frontierItemTagOverrides.get(cand.uid) || [],
              itemTitle: displayTitle,
              onChangeTags: (nextTags, shouldRender) => {
                cand._importTags = nextTags;
                if (nextTags.length) state.frontierItemTagOverrides.set(cand.uid, nextTags);
                else state.frontierItemTagOverrides.delete(cand.uid);
                if (shouldRender) render();
              },
            })
          );
        } else {
          if (importedRec) {
            const isUndoingThis = state.frontierUndoingUid === cand.uid;
            const undoLabel = isUndoingThis
              ? "Undoing…"
              : importedRec.isLocalFolder
              ? ("✓ In Folder · " + (importedRec.leafName || importedRec.shortDest || "Folder"))
              : ("✓ Imported · " + (importedRec.shortDest || importedRec.collectionName || "Zotero"));
            const undoBtn = el(doc, "button", "zls-btn zls-imported-undo-btn", undoLabel);
            undoBtn.setAttribute("type", "button");
            undoBtn.setAttribute("aria-pressed", "true");
            undoBtn.disabled = isUndoingThis;
            undoBtn.setAttribute(
              "title",
              importedRec.isLocalFolder
                ? ("Saved to local folder (" + (importedRec.folderPath || "") + ") — click again to Undo and remove saved files")
                : ("Imported to Zotero (" + (importedRec.collectionName || "Zotero") + ") — click again to Undo and move item & PDF to Zotero Trash")
            );
            undoBtn.addEventListener("click", () => { void undoFrontierWorkImport(cand); });
            cActs.appendChild(undoBtn);
          }

          const resolvedItemID = (importedRec && importedRec.itemID) || getItemId(existingRec);
          const hasPdfReady = Boolean((importedRec && importedRec.attachedPdf) || (existingRec && existingRec.hasPdf));
          if (resolvedItemID) {
            const selBtn = el(doc, "button", "zls-btn" + (importedRec ? "" : " is-primary"), "Select in Zotero");
            selBtn.setAttribute("type", "button");
            selBtn.addEventListener("click", () => selectInZotero(resolvedItemID, importedRec));
            cActs.appendChild(selBtn);
            if (hasPdfReady && sentApi && typeof sentApi.openItemPdfInReader === "function") {
              const pdfBtn = el(doc, "button", "zls-btn", "Open PDF");
              pdfBtn.addEventListener("click", () => sentApi.openItemPdfInReader(resolvedItemID, importedRec && importedRec.attachmentID));
              cActs.appendChild(pdfBtn);
              const pgz = getPgzRuntime();
              if (pgz && typeof pgz.pairZoteroButtonWithPopout === "function") {
                pgz.pairZoteroButtonWithPopout(
                  doc,
                  pdfBtn,
                  () => sentApi.openItemPdfInReader(resolvedItemID, importedRec && importedRec.attachmentID, { openInWindow: true }),
                  { title: "Open PDF in a standalone Zotero Reader window" }
                );
              }
            }
            if (hasPdfReady && hasTriage && sentApi && typeof sentApi.openItemInTaxonomyTriage === "function") {
              const triBtn = el(doc, "button", "zls-btn", "🧠 Triage PDF");
              triBtn.setAttribute("title", "Open this paper in Taxonomy Triage");
              triBtn.addEventListener("click", () => sentApi.openItemInTaxonomyTriage(resolvedItemID));
              cActs.appendChild(triBtn);
            }
          }
        }

        if (cand.abstractText) {
          const absBtn = el(doc, "button", "zls-btn", isAbsOpen ? "▴ Hide Abstract" : "▾ Abstract");
          absBtn.setAttribute("type", "button");
          absBtn.setAttribute("aria-expanded", isAbsOpen ? "true" : "false");
          absBtn.addEventListener("click", () => {
            if (isAbsOpen) state.frontierExpandedAbstracts.delete(cand.uid);
            else state.frontierExpandedAbstracts.add(cand.uid);
            state._pendingScrollAnchorId = frontierCardAnchorId;
            render();
          });
          cActs.appendChild(absBtn);
        }

        if (cand.openAlexId) {
          const shortCardLbl = (cand.authorsLabel ? cand.authorsLabel.split(",")[0] : displayTitle.slice(0, 24)) + (cand.year ? (" (" + cand.year + ")") : "");
          const fullCardLbl = [shortCardLbl, displayTitle.slice(0, 74)].filter(Boolean).join(" — ");
          if (cand.citedByCount > 0) {
            const citeByBtn = el(doc, "button", "zls-btn", "🔗 Cited By (" + cand.citedByCount + ")");
            citeByBtn.setAttribute("title", "Forward Snowball: fetch OpenAlex papers citing this work");
            citeByBtn.addEventListener("click", () => {
              state.frontierCitesWorkId = cand.openAlexId;
              state.frontierCitesLabel = shortCardLbl;
              state.frontierCitesExpectedCount = typeof cand.citedByCount === "number" ? cand.citedByCount : null;
              state.frontierReferencedByWorkId = "";
              state.frontierReferencedByLabel = "";
              state.frontierQuery = "";
              if (state.frontierDays === 14 || state.frontierDays === 30) state.frontierDays = 1825;
              runFrontierLookup({ kind: "forward", paperLabel: fullCardLbl });
            });
            cActs.appendChild(citeByBtn);
          }

          const refsBtn = el(doc, "button", "zls-btn", "📚 References");
          refsBtn.setAttribute("title", "Backward Snowball: fetch foundational works cited by this paper");
          refsBtn.addEventListener("click", () => {
            state.frontierReferencedByWorkId = cand.openAlexId;
            state.frontierReferencedByLabel = shortCardLbl;
            state.frontierCitesWorkId = "";
            state.frontierCitesLabel = "";
            state.frontierQuery = "";
            state.frontierDays = 0;
            runFrontierLookup({ kind: "backward", paperLabel: fullCardLbl });
          });
          cActs.appendChild(refsBtn);
        }

        const pgzForCard = getPgzRuntime();
        if ((pgzForCard && typeof pgzForCard.stageZoteroShareKitAssets === "function") || hasTriage) {
          const cardAsset = buildFrontierWorkShareAsset(cand);
          const isCardStaged = isZlsShareKitStaged(cardAsset.id);
          const cartBtn = el(doc, "button", "zls-btn" + (isCardStaged ? " is-latched-emerald" : ""));
          cartBtn.setAttribute("aria-pressed", isCardStaged ? "true" : "false");
          if (isCardStaged) {
            cartBtn.appendChild(el(doc, "span", "zls-latched-led"));
            cartBtn.appendChild(doc.createTextNode("✓ Share Kit"));
          } else {
            cartBtn.textContent = "🎁 + Share Kit";
          }
          cartBtn.setAttribute(
            "title",
            isCardStaged
              ? "Discovery Brief staged in 🛒 Share Kit — click again to unload"
              : "Stage citation & abstract brief in Colleague Share Kit Cart"
          );
          cartBtn.addEventListener("click", () => void toggleZlsShareKitAsset(cardAsset));
          cActs.appendChild(cartBtn);
        }

        if (cand.doi) {
          const cpDoiBtn = el(doc, "button", "zls-btn", "Copy DOI");
          cpDoiBtn.addEventListener("click", () => {
            copyStringSafeZls(cand.doi);
            state.statusMsg = "Copied DOI: " + cand.doi;
            render();
          });
          cActs.appendChild(cpDoiBtn);
        }

        const extUrl = cand.oaPdfUrl || cand.oaLandingUrl || cand.url || (cand.doi ? ("https://doi.org/" + cand.doi) : "");
        if (extUrl) {
          const webBtn = el(doc, "button", "zls-btn", cand.oaPdfUrl ? "↗ OA PDF" : "↗ Web");
          webBtn.setAttribute("title", extUrl + " (Click ⧉ to open inside Zotero Desktop Article Browser)");
          webBtn.addEventListener("click", () => openExternalUrlZls(extUrl));
          cActs.appendChild(webBtn);
          const pgzForOaWeb = getPgzRuntime();
          const zForOaWeb = getZotero();
          if (
            pgzForOaWeb &&
            typeof pgzForOaWeb.pairZoteroButtonWithPopout === "function" &&
            zForOaWeb &&
            zForOaWeb.LibrarySentinel &&
            typeof zForOaWeb.LibrarySentinel.openArticleBrowserWindow === "function"
          ) {
            pgzForOaWeb.pairZoteroButtonWithPopout(
              doc,
              webBtn,
              () =>
                zForOaWeb.LibrarySentinel.openArticleBrowserWindow(
                  extUrl,
                  cand.proposedApaTitle || cand.title || "Article",
                  window,
                  { work: cand }
                ),
              { winTip: "Open article in a standalone Zotero Desktop Browser Window" }
            );
          }
        }

        appendCardFollowUpProxyAndSkipControls(doc, cActs, cCard, cand, frontierCardAnchorId);

        cCard.appendChild(cActs);
        cardList.appendChild(cCard);
      }

      if (state.frontierResults.length > 0 && state.frontierHasMore) {
        const moreBar = el(doc, "div", "zls-load-more-bar");
        const loadedN = state.frontierResults.length;
        const totalN = Math.max(loadedN, Number(state.frontierTotalCount) || loadedN);
        const moreBtn = el(
          doc,
          "button",
          "zls-btn is-primary",
          state.frontierLoadingMore
            ? "Loading Next 25…"
            : ("+ Load Next 25 (" + loadedN + " of " + totalN.toLocaleString() + ")")
        );
        moreBtn.setAttribute("type", "button");
        moreBtn.disabled = Boolean(state.frontierLoadingMore || state.frontierLoading);
        moreBtn.addEventListener("click", () => {
          void runFrontierLookup(null, { appendPage: true });
        });
        moreBar.appendChild(moreBtn);
        cardList.appendChild(moreBar);
      }
      resultsMain.appendChild(cardList);

      root.appendChild(
        renderWorkbenchDrawerShell({
          activeDrawerId: state.frontierActiveDrawer,
          rails: frontierRails,
          onToggle: (nextId) => {
            state.frontierActiveDrawer = nextId;
            render();
          },
          resultsMain,
        })
      );
      return;
    }

    const activeChan = state.hygieneChannel || "apa";
    const channelHeadingMap = {
      apa: "ACTIVE CHANNEL · APA 7 SENTENCE-CASE TITLES" + (state.report ? (" (" + (state.report.apaIssues || []).length + ")") : ""),
      preprints: "ACTIVE CHANNEL · PREPRINT JOURNAL UPGRADES" + (state.report ? (" (" + (state.report.preprints || []).length + ")") : ""),
      "missing-pdf": "ACTIVE CHANNEL · MISSING FULL-TEXT PDFS" + (state.report ? (" (" + (state.report.missingPdfs || []).length + ")") : ""),
      duplicates:
        "ACTIVE CHANNEL · DUPLICATE DOI & TITLE+YEAR CLUSTERS" +
        (state.report
          ? (" (" + (((state.report.duplicateDois || []).length) + ((state.report.duplicateTitleYears || []).length)) + ")")
          : ""),
      tags: "ACTIVE CHANNEL · TAG CASE-COLLISION MERGER" + (state.report ? (" (" + ((state.report.tagCollisions || []).length) + ")") : ""),
      filenames: "ACTIVE CHANNEL · OPAQUE PDF ATTACHMENT FILENAMES" + (state.report ? (" (" + ((state.report.attachmentRenames || []).length) + ")") : ""),
      gaps: "ACTIVE CHANNEL · METADATA GAPS (MISSING YEAR / AUTHORS / VENUE / DOI)" + (state.report ? (" (" + ((state.report.metadataGaps || []).length) + ")") : ""),
    };
    list.appendChild(
      el(doc, "div", "zls-engraved-section-head", channelHeadingMap[activeChan] || "ACTIVE CHANNEL · LIBRARY HYGIENE")
    );

    if (!state.report) {
      list.appendChild(
        el(
          doc,
          "div",
          "zls-card",
          state.scanning ? "Scanning library offline…" : "Click Scan Library (or 🧪 Sample Audit) above to run an offline hygiene audit."
        )
      );
      root.appendChild(list);
      return;
    }

    const channelFilterLabelMap = {
      apa: "APA 7 Titles",
      preprints: "Preprints",
      "missing-pdf": "Missing PDFs",
      duplicates: "Duplicates",
      tags: "Tag Collisions",
      filenames: "PDF Filenames",
      gaps: "Metadata Gaps",
    };
    const hygNeedle = String(state.hygieneFilter || "").trim().toLowerCase();
    const hygCap = Math.max(60, Number(state.hygieneVisibleLimit) || 60);

    const hygFilterCard = el(doc, "div", "zls-card zls-frontier-box");
    const hygFilterRow = el(doc, "div", "zls-row");
    const hygInp = el(doc, "input", "zls-input");
    hygInp.setAttribute("type", "text");
    hygInp.setAttribute(
      "placeholder",
      "Filter " + (channelFilterLabelMap[activeChan] || "Hygiene") + " by title, @citekey, DOI, venue, or tag…"
    );
    hygInp.value = state.hygieneFilter || "";
    hygInp.addEventListener("input", () => {
      state.hygieneFilter = hygInp.value;
      state.hygieneVisibleLimit = 60;
      const pos = hygInp.selectionStart;
      clearTimeout(window._zlsHygFilterTimer);
      window._zlsHygFilterTimer = setTimeout(() => {
        state._pendingHygFocus = pos;
        render();
      }, 75);
    });
    hygFilterRow.appendChild(hygInp);
    if (state.hygieneFilter) {
      const clrHygBtn = el(doc, "button", "zls-frontier-mini-btn", "✕ Clear");
      clrHygBtn.setAttribute("type", "button");
      clrHygBtn.addEventListener("click", () => {
        state.hygieneFilter = "";
        state.hygieneVisibleLimit = 60;
        render();
      });
      hygFilterRow.appendChild(clrHygBtn);
    }
    hygFilterCard.appendChild(hygFilterRow);
    list.appendChild(hygFilterCard);
    if (state._pendingHygFocus != null) {
      const p = state._pendingHygFocus;
      state._pendingHygFocus = null;
      setTimeout(() => {
        try {
          hygInp.focus();
          hygInp.setSelectionRange(p, p);
        } catch (_) {}
      }, 5);
    }

    const appendHygienePaginationBar = (shownCount, totalCount) => {
      if (totalCount <= shownCount) return;
      const pBar = el(doc, "div", "zls-load-more-bar");
      const nextBtn = el(
        doc,
        "button",
        "zls-btn is-primary",
        "+ Show Next 60 (" + shownCount + " of " + totalCount + ")"
      );
      nextBtn.setAttribute("type", "button");
      nextBtn.addEventListener("click", () => {
        state.hygieneVisibleLimit = hygCap + 60;
        render();
      });
      pBar.appendChild(nextBtn);
      list.appendChild(pBar);
    };

    if (activeChan === "apa") {
      const allApa = (state.report.apaIssues || []).filter((it) => {
        if (!hygNeedle) return true;
        const hay = [it.citekey, it.key, it.title, it.proposedTitle, it.creators, it.year].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(hygNeedle);
      });
      const totalApa = allApa.length;
      const arr = allApa.slice(0, hygCap);
      if (!arr.length) {
        list.appendChild(el(doc, "div", "zls-card", hygNeedle ? "No APA 7 title issues match your filter." : "All scholarly titles follow APA 7 sentence case."));
      } else {
        const visPending = arr.filter((x) => !state.fixedIds.has(x.id)).length;
        if (totalApa > arr.length || visPending > 0) {
          const sumBar = el(doc, "div", "zls-results-summary-bar");
          const sumText = totalApa > arr.length
            ? ("Showing " + arr.length + " of " + totalApa + " title issues.")
            : (totalApa + " APA 7 sentence-case title issue" + (totalApa === 1 ? "" : "s") + " ready to review.");
          sumBar.appendChild(el(doc, "span", "zls-sub", sumText));
          if (visPending > 0) {
            const batchBtn = el(doc, "button", "zls-btn is-primary zls-summary-batch-btn", "Apply Visible Fixes (" + visPending + ")");
            batchBtn.setAttribute("type", "button");
            batchBtn.addEventListener("click", applyVisibleApaFixes);
            sumBar.appendChild(batchBtn);
          }
          list.appendChild(sumBar);
        }
        for (const it of arr) {
          const isFixed = state.fixedIds.has(it.id);
          const c = el(doc, "div", "zls-card");
          c.appendChild(el(doc, "div", "zls-sub", (it.citekey || it.key) + " · " + it.titleIssues.join(", ") + (isFixed ? " · Applied" : "")));
          c.appendChild(el(doc, "div", "zls-diff-old", it.title));
          c.appendChild(el(doc, "div", "zls-diff-new", it.proposedTitle));
          const acts = el(doc, "div", "zls-row");
          const fixBtn = el(doc, "button", "zls-btn is-primary", isFixed ? "Applied" : "Apply Fix");
          fixBtn.setAttribute("type", "button");
          fixBtn.disabled = isFixed || !getItemId(it);
          fixBtn.addEventListener("click", () => applySingleApaFix(it));
          const selBtn = el(doc, "button", "zls-btn", "Select in Zotero");
          selBtn.setAttribute("type", "button");
          selBtn.disabled = !getItemId(it);
          selBtn.addEventListener("click", () => selectInZotero(it));
          acts.appendChild(fixBtn);
          acts.appendChild(selBtn);
          c.appendChild(acts);
          list.appendChild(c);
        }
        appendHygienePaginationBar(arr.length, totalApa);
      }
    } else if (activeChan === "preprints") {
      const allPreprints = (state.report.preprints || []).filter((pp) => {
        if (!hygNeedle) return true;
        const upg = state.upgrades.get(pp.id);
        const hay = [
          pp.citekey,
          pp.key,
          pp.title,
          pp.creators,
          pp.year,
          pp.server,
          pp.preprintId,
          pp.doi,
          upg && upg.candidate ? (upg.candidate.publicationTitle + " " + upg.candidate.doi) : "",
        ].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(hygNeedle);
      });
      const totalPp = allPreprints.length;
      const arr = allPreprints.slice(0, hygCap);

      const ppBatchCard = el(doc, "div", "zls-card");
      const ppBatchRow = el(doc, "div", "zls-row");
      ppBatchRow.appendChild(
        el(doc, "span", "zls-sub", "Offline scan — Crossref is queried only on demand (" + totalPp + " preprint" + (totalPp === 1 ? "" : "s") + ").")
      );
      if (state.preprintBatchChecking) {
        const cancelPpBtn = el(
          doc,
          "button",
          "zls-btn is-active",
          "✕ Cancel (" + state.preprintBatchDone + "/" + state.preprintBatchTotal + ")"
        );
        cancelPpBtn.setAttribute("type", "button");
        cancelPpBtn.addEventListener("click", () => { state.preprintBatchCancel = true; });
        ppBatchRow.appendChild(cancelPpBtn);
      } else if (allPreprints.length > 0) {
        const batchCandidates = allPreprints.filter((p) => getItemId(p) && !state.upgrades.has(p.id));
        const targetsToScan = batchCandidates.length > 0 ? batchCandidates : allPreprints.filter((p) => getItemId(p));
        if (targetsToScan.length > 0) {
          const batchChkBtn = el(doc, "button", "zls-btn is-primary", "Batch Check Crossref (" + targetsToScan.length + ")");
          batchChkBtn.setAttribute("type", "button");
          batchChkBtn.addEventListener("click", async () => {
            const z = getZotero();
            if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.checkPreprintUpgrade !== "function") return;
            state.preprintBatchChecking = true;
            state.preprintBatchCancel = false;
            state.preprintBatchDone = 0;
            state.preprintBatchTotal = targetsToScan.length;
            render();
            let foundMatches = 0;
            try {
              for (let i = 0; i < targetsToScan.length; i++) {
                if (state.preprintBatchCancel) break;
                const pp = targetsToScan[i];
                const zItem = z.Items.get(getItemId(pp));
                if (zItem) {
                  try {
                    const res = await z.LibrarySentinel.checkPreprintUpgrade(zItem);
                    state.upgrades.set(pp.id, res);
                    if (res && res.candidate) foundMatches++;
                  } catch (e) {
                    state.upgrades.set(pp.id, { error: "Crossref lookup failed: " + String((e && e.message) || e) });
                  }
                }
                state.preprintBatchDone = i + 1;
                render();
              }
              state.statusMsg = "Checked " + state.preprintBatchDone + " preprint(s) on Crossref — " + foundMatches + " published journal match(es) found.";
            } finally {
              state.preprintBatchChecking = false;
              state.preprintBatchCancel = false;
              render();
            }
          });
          ppBatchRow.appendChild(batchChkBtn);
        }

        const copyPpMapBtn = el(doc, "button", "zls-btn", "Copy Mapping (.md)");
        copyPpMapBtn.setAttribute("type", "button");
        copyPpMapBtn.setAttribute("title", "Copy Preprint → Published Journal Markdown mapping table to clipboard");
        copyPpMapBtn.addEventListener("click", () => {
          const rows = [
            "| Citekey / Key | Preprint Server & ID | Title | Published Venue (Crossref) | Published DOI | Status |",
            "|---|---|---|---|---|---|",
          ];
          for (const pp of allPreprints) {
            const upg = state.upgrades.get(pp.id);
            const venue = upg && upg.candidate ? (upg.candidate.publicationTitle || "Published") : "—";
            const pDoi = upg && upg.candidate && upg.candidate.doi ? upg.candidate.doi : (pp.doi || "—");
            const st = upg ? (upg.applied ? "Upgraded" : upg.candidate ? "Match Ready" : "Preprint Only") : "Unchecked";
            const esc = (s) => String(s || "").replace(/\|/g, "\\|");
            rows.push(
              `| \`${esc(pp.citekey || pp.key || pp.id)}\` | ${esc(pp.server + (pp.preprintId ? " " + pp.preprintId : ""))} | ${esc(pp.title)} | ${esc(venue)} | ${esc(pDoi)} | ${st} |`
            );
          }
          copyStringSafeZls(rows.join("\n"));
          state.statusMsg = "Copied Preprints Markdown mapping table (" + allPreprints.length + " rows).";
          render();
        });
        ppBatchRow.appendChild(copyPpMapBtn);
      }
      ppBatchCard.appendChild(ppBatchRow);
      list.appendChild(ppBatchCard);

      if (totalPp > arr.length) list.appendChild(el(doc, "div", "zls-sub", "Showing " + arr.length + " of " + totalPp + " preprints."));
      if (!arr.length) list.appendChild(el(doc, "div", "zls-card", hygNeedle ? "No preprints match your filter." : "No preprints detected."));
      for (const pp of arr) {
        const c = el(doc, "div", "zls-card");
        c.appendChild(el(doc, "div", "zls-sub", [pp.citekey || pp.key, pp.server + (pp.preprintId ? " · " + pp.preprintId : "")].filter(Boolean).join(" · ")));
        c.appendChild(el(doc, "div", "", pp.title));
        const upg = state.upgrades.get(pp.id);
        if (upg && upg.applied) {
          c.appendChild(el(doc, "div", "zls-diff-new", "Upgraded non-destructively (notes, annotations, tags & collections preserved)."));
        } else if (upg && upg.error) {
          c.appendChild(el(doc, "div", "zls-sub", upg.error));
        } else if (upg && upg.candidate) {
          c.appendChild(el(doc, "div", "zls-diff-new", "Match: " + upg.candidate.publicationTitle + (upg.candidate.year ? " (" + upg.candidate.year + ")" : "") + (upg.candidate.doi ? " · " + upg.candidate.doi : "")));
          if (upg.plan && upg.plan.summary) c.appendChild(el(doc, "div", "zls-sub", upg.plan.summary));
        } else if (upg && !upg.candidate) {
          c.appendChild(el(doc, "div", "zls-sub", "No published journal match found on Crossref yet."));
        }
        const acts = el(doc, "div", "zls-row");
        const chkBtn = el(doc, "button", "zls-btn", "Check Upgrade (Crossref)");
        chkBtn.setAttribute("type", "button");
        chkBtn.disabled = !getItemId(pp) || state.preprintBatchChecking;
        chkBtn.addEventListener("click", () => checkPreprintItem(pp));
        acts.appendChild(chkBtn);
        if (upg && upg.plan && !upg.applied) {
          const apBtn = el(doc, "button", "zls-btn is-primary", "Apply Upgrade (Keep Notes & Annotations)");
          apBtn.setAttribute("type", "button");
          apBtn.addEventListener("click", () => applyPreprintUpgrade(pp, upg.plan));
          acts.appendChild(apBtn);
        }
        const selBtn = el(doc, "button", "zls-btn", "Select in Zotero");
        selBtn.setAttribute("type", "button");
        selBtn.disabled = !getItemId(pp);
        selBtn.addEventListener("click", () => selectInZotero(pp));
        acts.appendChild(selBtn);
        c.appendChild(acts);
        list.appendChild(c);
      }
      appendHygienePaginationBar(arr.length, totalPp);
    } else if (activeChan === "missing-pdf") {
      // [B-3] Broken Linked Files (N) + Dry-Run Path Prefix Relinker
      const rawBroken = Array.isArray(state.report.brokenLinkedAttachments)
        ? state.report.brokenLinkedAttachments
        : [];
      const filteredBroken = rawBroken.filter((b) => {
        if (!hygNeedle) return true;
        const hay = [b.parentCitekey, b.parentKey, b.parentTitle, b.linkedPath, b.filename].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(hygNeedle);
      });
      if (rawBroken.length > 0) {
        const brokenPanel = el(doc, "div", "zls-card zls-hygiene-subpanel zls-broken-links-panel");
        const bHead = el(doc, "div", "zls-hygiene-subpanel-head");
        bHead.appendChild(el(doc, "strong", "zls-hygiene-subpanel-title", "🔗 Broken Linked Files (" + filteredBroken.length + ")"));
        bHead.appendChild(
          el(doc, "span", "zls-sub", "Dry-Run Path Prefix Relinker — verifies each target file exists on disk before saving")
        );
        brokenPanel.appendChild(bHead);

        const suggestions =
          Array.isArray(state.report.brokenPathSuggestions) && state.report.brokenPathSuggestions.length > 0
            ? state.report.brokenPathSuggestions
            : core && typeof core.inferBrokenPathPrefixSuggestions === "function"
            ? core.inferBrokenPathPrefixSuggestions(rawBroken)
            : [];
        if (!state.relinkFindPrefix && suggestions.length > 0) {
          state.relinkFindPrefix = suggestions[0].findPrefix || suggestions[0].prefix || "";
        }
        const sugChipEls = [];
        if (suggestions.length > 0) {
          const sugRow = el(doc, "div", "zls-row zls-relink-suggestions-row");
          sugRow.appendChild(el(doc, "span", "zls-sub", "Detected old roots:"));
          for (let si = 0; si < suggestions.length; si++) {
            const sg = suggestions[si];
            const chip = el(
              doc,
              "button",
              "zls-btn zls-relink-sug-chip" + (state.relinkFindPrefix === sg.findPrefix ? " is-active" : ""),
              sg.findPrefix + " (" + sg.count + ")"
            );
            chip.setAttribute("type", "button");
            chip.setAttribute("data-find-prefix", sg.findPrefix || "");
            sugChipEls.push(chip);
            sugRow.appendChild(chip);
          }
          brokenPanel.appendChild(sugRow);
        }

        const inpRow = el(doc, "div", "zls-row zls-relink-inputs-row");
        const findInp = el(doc, "input", "zls-input zls-relink-find-input");
        findInp.setAttribute("type", "text");
        findInp.setAttribute("placeholder", "Old path prefix (e.g. /mnt/old_drive/PDFs/ or D:\\Archive\\PDFs\\)");
        findInp.value = state.relinkFindPrefix || "";
        inpRow.appendChild(findInp);

        const repInp = el(doc, "input", "zls-input zls-relink-replace-input");
        repInp.setAttribute("type", "text");
        repInp.setAttribute("placeholder", "New local folder prefix (e.g. /mnt/storage/ZoteroPDFs/)");
        repInp.value = state.relinkReplacePrefix || "";
        inpRow.appendChild(repInp);

        const browseDirBtn = el(doc, "button", "zls-btn", "📂 Browse…");
        browseDirBtn.setAttribute("type", "button");
        inpRow.appendChild(browseDirBtn);
        brokenPanel.appendChild(inpRow);

        const previewBox = el(doc, "div", "zls-relink-preview-box");
        brokenPanel.appendChild(previewBox);

        const syncSugChipsActive = () => {
          for (let ci = 0; ci < sugChipEls.length; ci++) {
            sugChipEls[ci].classList.toggle(
              "is-active",
              (sugChipEls[ci].getAttribute("data-find-prefix") || "") === (state.relinkFindPrefix || "")
            );
          }
        };

        const renderZlsRelinkPreviewBox = () => {
          previewBox.textContent = "";
          const preview =
            core && typeof core.previewLinkedAttachmentPathRelink === "function"
              ? core.previewLinkedAttachmentPathRelink(rawBroken, state.relinkFindPrefix, state.relinkReplacePrefix)
              : { totalBroken: rawBroken.length, matchedCount: 0, previews: [] };
          const changedPreviews = (preview.previews || []).filter((p) => p && p.changed);

          const actBar = el(doc, "div", "zls-row zls-relink-action-bar");
          actBar.appendChild(
            el(
              doc,
              "span",
              "zls-sub",
              "Dry-run preview: " + preview.matchedCount + " of " + preview.totalBroken + " broken linked path(s) match prefix."
            )
          );
          const relinkBtn = el(
            doc,
            "button",
            "zls-btn is-primary zls-relink-apply-btn",
            state.relinkApplying
              ? "Relinking…"
              : ("⚡ Relink Verified Paths (" + changedPreviews.length + ")")
          );
          relinkBtn.setAttribute("type", "button");
          relinkBtn.disabled = state.relinkApplying || changedPreviews.length === 0;
          relinkBtn.addEventListener("click", async () => {
            const z = getZotero();
            if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.relinkLinkedAttachments !== "function") return;
            state.relinkApplying = true;
            renderZlsRelinkPreviewBox();
            try {
              const mappings = changedPreviews.map((p) => ({
                attachmentKey: p.attachmentKey,
                attachmentId: p.attachmentId,
                libraryID: state.libraryID || (z.Libraries && z.Libraries.userLibraryID) || 1,
                newPath: p.newPath,
              }));
              const res = await z.LibrarySentinel.relinkLinkedAttachments(mappings);
              state.statusMsg =
                "Relinked " +
                (res.relinkedCount || 0) +
                " verified attachment(s)" +
                (res.skippedMissingOnDisk ? (" · " + res.skippedMissingOnDisk + " skipped (missing at target path)") : "") +
                ".";
              await runScan();
            } finally {
              state.relinkApplying = false;
              render();
            }
          });
          actBar.appendChild(relinkBtn);
          previewBox.appendChild(actBar);

          for (let bi = 0; bi < Math.min(20, filteredBroken.length); bi++) {
            const brk = filteredBroken[bi];
            const pMatch = (preview.previews || []).find(
              (p) => (brk.attachmentKey && p.attachmentKey === brk.attachmentKey) || (brk.linkedPath && p.oldPath === brk.linkedPath)
            );
            const bRow = el(doc, "div", "zls-hygiene-subitem");
            bRow.appendChild(
              el(doc, "div", "zls-sub", [brk.parentCitekey ? ("@" + brk.parentCitekey) : brk.parentKey, brk.parentTitle].filter(Boolean).join(" · "))
            );
            bRow.appendChild(el(doc, "div", "zls-diff-old", "Missing: " + brk.linkedPath));
            if (pMatch && pMatch.changed) {
              bRow.appendChild(el(doc, "div", "zls-diff-new", "Dry-Run Target → " + pMatch.newPath));
            }
            previewBox.appendChild(bRow);
          }
        };

        for (let ci = 0; ci < sugChipEls.length; ci++) {
          sugChipEls[ci].addEventListener("click", () => {
            state.relinkFindPrefix = sugChipEls[ci].getAttribute("data-find-prefix") || "";
            findInp.value = state.relinkFindPrefix;
            syncSugChipsActive();
            renderZlsRelinkPreviewBox();
          });
        }
        findInp.addEventListener("input", () => {
          state.relinkFindPrefix = findInp.value;
          syncSugChipsActive();
          renderZlsRelinkPreviewBox();
        });
        repInp.addEventListener("input", () => {
          state.relinkReplacePrefix = repInp.value;
          renderZlsRelinkPreviewBox();
        });
        browseDirBtn.addEventListener("click", async () => {
          const pickedDir = await pickLocalDiskFolderDestination();
          if (pickedDir && pickedDir.folderPath) {
            state.relinkReplacePrefix = pickedDir.folderPath;
            repInp.value = state.relinkReplacePrefix;
            renderZlsRelinkPreviewBox();
          }
        });
        renderZlsRelinkPreviewBox();
        list.appendChild(brokenPanel);
      }

      // [B-4] Scanned / No Text Layer PDFs (M)
      const rawScanned = Array.isArray(state.report.scannedPdfItems)
        ? state.report.scannedPdfItems
        : [];
      const filteredScanned = rawScanned.filter((sc) => {
        if (!hygNeedle) return true;
        const hay = [sc.citekey, sc.key, sc.title, sc.creators, sc.year, sc.filename].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(hygNeedle);
      });
      if (rawScanned.length > 0) {
        const scannedPanel = el(doc, "div", "zls-card zls-hygiene-subpanel zls-scanned-pdfs-panel");
        const scHead = el(doc, "div", "zls-hygiene-subpanel-head");
        scHead.appendChild(
          el(doc, "strong", "zls-hygiene-subpanel-title", "⚠ Scanned / No Text Layer PDFs (" + filteredScanned.length + ")")
        );
        scHead.appendChild(
          el(doc, "span", "zls-sub", "Image-only PDFs missing a searchable OCR text layer ($0.00 SQLite telemetry)")
        );
        scannedPanel.appendChild(scHead);

        for (let si = 0; si < Math.min(30, filteredScanned.length); si++) {
          const sc = filteredScanned[si];
          const scKey = String(sc.attachmentKey || sc.attachmentId || sc.key || si);
          const isRunningOcr = state.ocrRunningKey === scKey;
          const ocrNote = state.ocrStatusByKey.get(scKey) || "";
          const scCard = el(doc, "div", "zls-hygiene-subitem zls-scanned-pdf-item");
          const teleBits = [
            sc.citekey ? ("@" + sc.citekey) : sc.key,
            sc.filename,
            sc.pageCount != null ? (sc.pageCount + " pages") : "",
            sc.extractedCharCount != null ? (sc.extractedCharCount + " chars indexed") : "no text layer",
          ].filter(Boolean);
          scCard.appendChild(el(doc, "div", "zls-sub", teleBits.join(" · ")));
          scCard.appendChild(el(doc, "div", "", sc.title || sc.filename || "Scanned PDF"));
          if (ocrNote) {
            scCard.appendChild(el(doc, "div", "zls-sub zls-ocr-status-msg", ocrNote));
          }
          const scActs = el(doc, "div", "zls-row");
          const ocrBtn = el(
            doc,
            "button",
            "zls-btn is-primary zls-ocr-inplace-btn",
            isRunningOcr ? "🔍 Running ocrmypdf…" : "🔍 Run ocrmypdf In-Place"
          );
          ocrBtn.setAttribute("type", "button");
          ocrBtn.disabled = Boolean(state.ocrRunningKey);
          ocrBtn.addEventListener("click", async () => {
            const z = getZotero();
            if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.ocrAttachmentInPlace !== "function") return;
            state.ocrRunningKey = scKey;
            state.ocrStatusByKey.set(scKey, "Running ocrmypdf --skip-text and backing up original PDF…");
            render();
            try {
              const res = await z.LibrarySentinel.ocrAttachmentInPlace({
                attachmentId: sc.attachmentId,
                attachmentKey: sc.attachmentKey,
                libraryID: state.libraryID || (z.Libraries && z.Libraries.userLibraryID) || 1,
              });
              if (res && res.ok) {
                state.ocrStatusByKey.set(scKey, "✓ In-place OCR complete & Zotero fulltext re-indexed.");
                state.statusMsg = "Completed in-place ocrmypdf + Zotero fulltext re-index for " + (sc.filename || sc.title) + ".";
                await runScan();
              } else {
                const msg = (res && (res.installHint || res.error)) || "ocrmypdf failed.";
                state.ocrStatusByKey.set(scKey, msg);
                state.statusMsg = msg;
              }
            } finally {
              state.ocrRunningKey = "";
              render();
            }
          });
          scActs.appendChild(ocrBtn);

          const visBtn = el(doc, "button", "zls-btn zls-vision-triage-btn", "🧠 Vision Triage in L2");
          visBtn.setAttribute("type", "button");
          visBtn.addEventListener("click", async () => {
            const z = getZotero();
            const targetId = getItemId(sc) || sc.attachmentId;
            if (z && z.LibrarySentinel && typeof z.LibrarySentinel.openItemInTaxonomyTriage === "function" && targetId) {
              const opened = await z.LibrarySentinel.openItemInTaxonomyTriage(targetId);
              if (!opened) {
                state.statusMsg = "Enable Taxonomy Triage (L2) to run Vision PDF Triage on scanned items.";
                render();
              }
            }
          });
          scActs.appendChild(visBtn);

          const selBtn = el(doc, "button", "zls-btn", "Select in Zotero");
          selBtn.setAttribute("type", "button");
          selBtn.disabled = !(getItemId(sc) || sc.attachmentId);
          selBtn.addEventListener("click", () => selectInZotero(getItemId(sc) || sc.attachmentId));
          scActs.appendChild(selBtn);

          scCard.appendChild(scActs);
          scannedPanel.appendChild(scCard);
        }
        list.appendChild(scannedPanel);
      }

      const allMiss = (state.report.missingPdfs || []).filter((it) => {
        if (!hygNeedle) return true;
        const hay = [it.citekey, it.key, it.title, it.creators, it.year, it.doi, it.itemType].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(hygNeedle);
      });
      const totalMiss = allMiss.length;
      const arr = allMiss.slice(0, hygCap);
      if (totalMiss > arr.length) list.appendChild(el(doc, "div", "zls-sub", "Showing " + arr.length + " of " + totalMiss + " items missing PDFs."));
      if (!arr.length && !rawBroken.length && !rawScanned.length) {
        list.appendChild(el(doc, "div", "zls-card", hygNeedle ? "No missing-PDF items match your filter." : "All scholarly items have PDFs."));
      }
      for (const it of arr) {
        const c = el(doc, "div", "zls-card");
        c.appendChild(el(doc, "div", "zls-sub", [it.citekey || it.key, it.creators, it.year, it.itemType].filter(Boolean).join(" · ")));
        c.appendChild(el(doc, "div", "", it.title));
        const acts = el(doc, "div", "zls-row");
        const selBtn = el(doc, "button", "zls-btn", "Select in Zotero");
        selBtn.setAttribute("type", "button");
        selBtn.disabled = !getItemId(it);
        selBtn.addEventListener("click", () => selectInZotero(it));
        acts.appendChild(selBtn);
        c.appendChild(acts);
        list.appendChild(c);
      }
      appendHygienePaginationBar(arr.length, totalMiss);
    } else if (activeChan === "duplicates") {
      const allGroups = [
        ...(state.report.duplicateDois || []).map((g) => ({ kind: "DOI", label: g.doi, items: g.items })),
        ...(state.report.duplicateTitleYears || []).map((g) => ({ kind: "Title+Year", label: g.title + " (" + g.year + ")", items: g.items })),
      ].filter((g) => {
        if (!hygNeedle) return true;
        const memberHay = (g.items || []).map((m) => [m.citekey, m.key, m.title, m.creators, m.year, m.doi].filter(Boolean).join(" ")).join(" ");
        return (g.label + " " + memberHay).toLowerCase().includes(hygNeedle);
      });
      const groups = allGroups.slice(0, hygCap);
      if (!groups.length) list.appendChild(el(doc, "div", "zls-card", hygNeedle ? "No duplicate clusters match your filter." : "No duplicates detected."));
      for (const g of groups) {
        const c = el(doc, "div", "zls-card");
        c.appendChild(el(doc, "div", "zls-sub", g.kind + " ×" + g.items.length));
        c.appendChild(el(doc, "div", "", g.label));
        const acts = el(doc, "div", "zls-row");
        for (const member of g.items) {
          const selBtn = el(doc, "button", "zls-btn", "Select " + (member.citekey || member.key));
          selBtn.setAttribute("type", "button");
          selBtn.disabled = !getItemId(member);
          selBtn.addEventListener("click", () => selectInZotero(member));
          acts.appendChild(selBtn);
        }
        c.appendChild(acts);
        list.appendChild(c);
      }
      appendHygienePaginationBar(groups.length, allGroups.length);
    } else if (activeChan === "tags") {
      const allCollisions = ((state.report && state.report.tagCollisions) || []).filter((grp) => {
        if (!hygNeedle) return true;
        const hay = [grp.canonicalTag, ...(grp.variants || []).map((v) => v.tag), ...(grp.itemKeys || [])].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(hygNeedle);
      });
      const collisions = allCollisions.slice(0, hygCap);
      if (!collisions.length) {
        list.appendChild(el(doc, "div", "zls-card", hygNeedle ? "No tag case-collision groups match your filter." : "No case-collision tag groups detected (e.g. #llm vs #LLM)."));
      } else {
        const batchBar = el(doc, "div", "zls-card");
        const bRow = el(doc, "div", "zls-row");
        bRow.appendChild(el(doc, "span", "zls-sub", allCollisions.length + " case-collision tag group(s) ready to unify."));
        const mergeAllBtn = el(doc, "button", "zls-btn is-primary", "Merge All Canonical (" + allCollisions.length + ")");
        mergeAllBtn.setAttribute("type", "button");
        mergeAllBtn.addEventListener("click", async () => {
          const z = getZotero();
          if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.mergeTagCollisionGroup !== "function") return;
          let scope = undefined;
          if (state.collectionID && z.Collections) scope = z.Collections.get(state.collectionID) || undefined;
          let totalUpdated = 0;
          for (const g of allCollisions) {
            const res = await z.LibrarySentinel.mergeTagCollisionGroup(g.variants, g.canonicalTag, scope);
            totalUpdated += (res && res.updatedItems) || 0;
          }
          state.statusMsg = "Batch-merged " + allCollisions.length + " tag group(s) across " + totalUpdated + " item update(s).";
          await runScan();
        });
        bRow.appendChild(mergeAllBtn);

        const copyTagMapBtn = el(doc, "button", "zls-btn", "Copy Mapping (.md)");
        copyTagMapBtn.setAttribute("type", "button");
        copyTagMapBtn.setAttribute("title", "Copy Tag Case-Collision Markdown mapping table to clipboard");
        copyTagMapBtn.addEventListener("click", () => {
          const rows = [
            "| Canonical Tag | Variants (Uses) | Total Uses | Affected Items |",
            "|---|---|---|---|",
          ];
          const esc = (s) => String(s || "").replace(/\|/g, "\\|");
          for (const grp of allCollisions) {
            const vars = (grp.variants || []).map((v) => `${v.tag} (${v.count})`).join(", ");
            rows.push(`| \`${esc(grp.canonicalTag)}\` | ${esc(vars)} | ${grp.totalUses || 0} | ${(grp.itemKeys || []).length} |`);
          }
          copyStringSafeZls(rows.join("\n"));
          state.statusMsg = "Copied Tag Collisions Markdown mapping table (" + allCollisions.length + " rows).";
          render();
        });
        bRow.appendChild(copyTagMapBtn);

        batchBar.appendChild(bRow);
        list.appendChild(batchBar);
      }
      for (const grp of collisions) {
        const c = el(doc, "div", "zls-card");
        c.appendChild(el(doc, "div", "zls-sub", "Variants (" + grp.totalUses + " total uses across " + grp.itemKeys.length + " item(s))"));
        c.appendChild(el(doc, "div", "zls-diff-old", grp.variants.map((v) => v.tag + " (" + v.count + ")").join("  ·  ")));
        c.appendChild(el(doc, "div", "zls-diff-new", "Canonical target → " + grp.canonicalTag));
        const acts = el(doc, "div", "zls-row");
        for (const v of grp.variants) {
          const mergeBtn = el(doc, "button", "zls-btn" + (v.tag === grp.canonicalTag ? " is-primary" : ""), "Merge all → " + v.tag);
          mergeBtn.setAttribute("type", "button");
          mergeBtn.addEventListener("click", async () => {
            const z = getZotero();
            if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.mergeTagCollisionGroup !== "function") return;
            let scope = undefined;
            if (state.collectionID && z.Collections) scope = z.Collections.get(state.collectionID) || undefined;
            const res = await z.LibrarySentinel.mergeTagCollisionGroup(grp.variants, v.tag, scope);
            state.statusMsg = "Merged variants into " + v.tag + " across " + (res.updatedItems || 0) + " item(s).";
            await runScan();
          });
          acts.appendChild(mergeBtn);
        }
        c.appendChild(acts);
        list.appendChild(c);
      }
      appendHygienePaginationBar(collisions.length, allCollisions.length);

      // [B-6] Fuzzy Tag Variants (N) + 1-click Merge
      const allFuzzy = ((state.report && state.report.fuzzyTagClusters) || []).filter((cl) => {
        if (!hygNeedle) return true;
        const hay = [cl.canonicalTag, ...(cl.variants || []).map((v) => v.tag), ...(cl.itemKeys || [])].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(hygNeedle);
      });
      if (allFuzzy.length > 0) {
        const fuzzyPanel = el(doc, "div", "zls-card zls-hygiene-subpanel zls-fuzzy-tags-panel");
        const fHead = el(doc, "div", "zls-hygiene-subpanel-head");
        fHead.appendChild(el(doc, "strong", "zls-hygiene-subpanel-title", "🧬 Fuzzy Tag Variants (" + allFuzzy.length + ")"));
        const mergeAllFuzzyBtn = el(doc, "button", "zls-btn is-primary zls-fuzzy-merge-all-btn", "1-click Merge All (" + allFuzzy.length + ")");
        mergeAllFuzzyBtn.setAttribute("type", "button");
        mergeAllFuzzyBtn.addEventListener("click", async () => {
          const z = getZotero();
          if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.mergeTagCollisionGroup !== "function") return;
          let scope = undefined;
          if (state.collectionID && z.Collections) scope = z.Collections.get(state.collectionID) || undefined;
          let totalUpdated = 0;
          for (const cl of allFuzzy) {
            const r = await z.LibrarySentinel.mergeTagCollisionGroup(cl.variants, cl.canonicalTag, scope);
            totalUpdated += (r && r.updatedItems) || 0;
          }
          state.statusMsg = "Consolidated " + allFuzzy.length + " fuzzy tag cluster(s) across " + totalUpdated + " item(s).";
          await runScan();
        });
        fHead.appendChild(mergeAllFuzzyBtn);
        fuzzyPanel.appendChild(fHead);

        for (let fi = 0; fi < Math.min(hygCap, allFuzzy.length); fi++) {
          const cl = allFuzzy[fi];
          const fc = el(doc, "div", "zls-hygiene-subitem zls-fuzzy-cluster-card");
          fc.appendChild(
            el(doc, "div", "zls-sub", "Plural / punctuation / spacing variants (" + cl.totalUses + " uses across " + (cl.itemKeys || []).length + " item(s))")
          );
          fc.appendChild(el(doc, "div", "zls-diff-old", (cl.variants || []).map((v) => v.tag + " (" + v.count + ")").join("  ·  ")));
          fc.appendChild(el(doc, "div", "zls-diff-new", "Canonical slug → " + cl.canonicalTag));
          const fActs = el(doc, "div", "zls-row");
          const oneClickBtn = el(doc, "button", "zls-btn is-primary zls-fuzzy-merge-btn", "1-click Merge → " + cl.canonicalTag);
          oneClickBtn.setAttribute("type", "button");
          oneClickBtn.addEventListener("click", async () => {
            const z = getZotero();
            if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.mergeTagCollisionGroup !== "function") return;
            let scope = undefined;
            if (state.collectionID && z.Collections) scope = z.Collections.get(state.collectionID) || undefined;
            const res = await z.LibrarySentinel.mergeTagCollisionGroup(cl.variants, cl.canonicalTag, scope);
            state.statusMsg = "Merged fuzzy variants into " + cl.canonicalTag + " across " + ((res && res.updatedItems) || 0) + " item(s).";
            await runScan();
          });
          fActs.appendChild(oneClickBtn);
          fc.appendChild(fActs);
          fuzzyPanel.appendChild(fc);
        }
        list.appendChild(fuzzyPanel);
      }

      // [B-6] Publisher Auto-Tags (M) — Preview & Bulk Purge type=1 tags
      const allAutoTags = ((state.report && state.report.publisherAutoTags) || []).filter((at) => {
        if (!hygNeedle) return true;
        return String(at.tag || "").toLowerCase().includes(hygNeedle);
      });
      if (allAutoTags.length > 0) {
        const autoPanel = el(doc, "div", "zls-card zls-hygiene-subpanel zls-auto-tags-panel");
        const aHead = el(doc, "div", "zls-hygiene-subpanel-head");
        aHead.appendChild(
          el(doc, "strong", "zls-hygiene-subpanel-title", "🏷️ Publisher Auto-Tags (" + allAutoTags.length + ")")
        );
        aHead.appendChild(
          el(doc, "span", "zls-sub", "Imported publisher/database tags (type = 1) — manual tags (type = 0) are 100% preserved")
        );
        autoPanel.appendChild(aHead);

        const aBar = el(doc, "div", "zls-row");
        const previewBtn = el(
          doc,
          "button",
          "zls-btn zls-autotag-preview-btn" + (state.autoTagPreviewOpen ? " is-active" : ""),
          state.autoTagPreviewOpen ? "▴ Hide Preview" : ("▾ Preview Auto-Tags (" + allAutoTags.length + ")")
        );
        previewBtn.setAttribute("type", "button");
        previewBtn.addEventListener("click", () => {
          state.autoTagPreviewOpen = !state.autoTagPreviewOpen;
          render();
        });
        aBar.appendChild(previewBtn);

        const purgeBtn = el(
          doc,
          "button",
          "zls-btn is-primary zls-purge-autotags-btn",
          state.autoTagPurging ? "Purging…" : ("🗑️ Bulk Purge type=1 Auto-Tags (" + allAutoTags.length + ")")
        );
        purgeBtn.setAttribute("type", "button");
        purgeBtn.disabled = Boolean(state.autoTagPurging);
        purgeBtn.addEventListener("click", async () => {
          const z = getZotero();
          if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.purgePublisherAutoTags !== "function") return;
          state.autoTagPurging = true;
          render();
          try {
            const res = await z.LibrarySentinel.purgePublisherAutoTags({
              tags: allAutoTags.map((a) => a.tag),
              libraryID: state.libraryID,
              collectionID: state.collectionID,
            });
            state.statusMsg =
              "Purged " +
              (res.removedTagOccurrences || 0) +
              " publisher auto-tag occurrence(s) across " +
              (res.updatedItems || 0) +
              " item(s) (all manual tags preserved).";
            await runScan();
          } finally {
            state.autoTagPurging = false;
            render();
          }
        });
        aBar.appendChild(purgeBtn);
        autoPanel.appendChild(aBar);

        const visibleAuto = state.autoTagPreviewOpen ? allAutoTags.slice(0, 80) : allAutoTags.slice(0, 12);
        const chipsWrap = el(doc, "div", "zls-row zls-autotag-chips-wrap");
        for (let ai = 0; ai < visibleAuto.length; ai++) {
          const at = visibleAuto[ai];
          const chip = el(
            doc,
            "button",
            "zls-btn zls-autotag-chip",
            at.tag + " (" + at.itemCount + ")" + (at.alsoManualCount > 0 ? " · +manual kept" : "") + " ×"
          );
          chip.setAttribute("type", "button");
          chip.setAttribute("title", "Click to purge automatic tag \"" + at.tag + "\" (type=1 only)");
          chip.addEventListener("click", async () => {
            const z = getZotero();
            if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.purgePublisherAutoTags !== "function") return;
            const res = await z.LibrarySentinel.purgePublisherAutoTags({
              tags: [at.tag],
              libraryID: state.libraryID,
              collectionID: state.collectionID,
            });
            state.statusMsg = "Purged automatic tag \"" + at.tag + "\" from " + (res.updatedItems || 0) + " item(s).";
            await runScan();
          });
          chipsWrap.appendChild(chip);
        }
        autoPanel.appendChild(chipsWrap);
        list.appendChild(autoPanel);
      }
    } else if (activeChan === "filenames") {
      const allRenames = ((state.report && state.report.attachmentRenames) || []).filter((rn) => {
        if (!hygNeedle) return true;
        const hay = [rn.citekey, rn.key, rn.title, rn.creators, rn.year, rn.currentFilename, rn.proposedFilename].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(hygNeedle);
      });
      const renames = allRenames.slice(0, hygCap);
      if (!renames.length) {
        list.appendChild(el(doc, "div", "zls-card", hygNeedle ? "No PDF filenames match your filter." : "No opaque publisher/arXiv PDF filenames detected."));
      } else {
        const eligible = renames.filter((r) => r.id && !state.fixedIds.has("att:" + r.id));
        const batchBar = el(doc, "div", "zls-card");
        const bRow = el(doc, "div", "zls-row");
        bRow.appendChild(el(doc, "span", "zls-sub", allRenames.length + " PDF filename(s) queued for scholarly rename."));
        const renAllBtn = el(doc, "button", "zls-btn is-primary", "Rename All Visible PDFs (" + eligible.length + ")");
        renAllBtn.setAttribute("type", "button");
        renAllBtn.disabled = !eligible.length;
        renAllBtn.addEventListener("click", async () => {
          const z = getZotero();
          if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.applyAttachmentFilename !== "function") return;
          let renamedCount = 0;
          for (const rn of eligible) {
            const res = await z.LibrarySentinel.applyAttachmentFilename(rn.id, rn.proposedFilename);
            if (res && res.renamed) {
              state.fixedIds.add("att:" + rn.id);
              renamedCount++;
            }
          }
          state.statusMsg = "Batch-renamed " + renamedCount + " PDF attachment(s).";
          await runScan();
        });
        bRow.appendChild(renAllBtn);

        const copyFnMapBtn = el(doc, "button", "zls-btn", "Copy Mapping (.md)");
        copyFnMapBtn.setAttribute("type", "button");
        copyFnMapBtn.setAttribute("title", "Copy Opaque → Scholarly PDF Filename Markdown mapping table to clipboard");
        copyFnMapBtn.addEventListener("click", () => {
          const rows = [
            "| Citekey / Item | Current PDF Filename | Proposed Scholarly Filename |",
            "|---|---|---|",
          ];
          const esc = (s) => String(s || "").replace(/\|/g, "\\|");
          for (const rn of allRenames) {
            const itemLbl = rn.citekey || [rn.creators, rn.year].filter(Boolean).join(" ") || rn.key || rn.id || "item";
            rows.push(`| \`${esc(itemLbl)}\` | \`${esc(rn.currentFilename)}\` | \`${esc(rn.proposedFilename)}\` |`);
          }
          copyStringSafeZls(rows.join("\n"));
          state.statusMsg = "Copied PDF Filenames Markdown mapping table (" + allRenames.length + " rows).";
          render();
        });
        bRow.appendChild(copyFnMapBtn);

        batchBar.appendChild(bRow);
        list.appendChild(batchBar);
      }
      for (const rn of renames) {
        const c = el(doc, "div", "zls-card");
        c.appendChild(el(doc, "div", "zls-sub", [rn.citekey || rn.key, rn.creators, rn.year, rn.title].filter(Boolean).join(" · ")));
        c.appendChild(el(doc, "div", "zls-diff-old", "Current: " + rn.currentFilename));
        c.appendChild(el(doc, "div", "zls-diff-new", "Proposed: " + rn.proposedFilename));
        const acts = el(doc, "div", "zls-row");
        const applyBtn = el(doc, "button", "zls-btn is-primary", "Rename PDF");
        applyBtn.setAttribute("type", "button");
        applyBtn.disabled = !rn.id || state.fixedIds.has("att:" + rn.id);
        applyBtn.addEventListener("click", async () => {
          const z = getZotero();
          if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.applyAttachmentFilename !== "function") return;
          const res = await z.LibrarySentinel.applyAttachmentFilename(rn.id, rn.proposedFilename);
          if (res && res.renamed) {
            state.fixedIds.add("att:" + rn.id);
            state.statusMsg = "Renamed PDF → " + rn.proposedFilename;
            await runScan();
          }
        });
        acts.appendChild(applyBtn);
        c.appendChild(acts);
        list.appendChild(c);
      }
      appendHygienePaginationBar(renames.length, allRenames.length);
    } else if (activeChan === "gaps") {
      const gapLabelMap = {
        "missing-year": "⚠ Missing Year",
        "missing-creators": "⚠ Missing Authors",
        "missing-venue": "⚠ Missing Venue",
        "missing-doi": "⚠ Missing DOI",
      };
      const allGaps = ((state.report && state.report.metadataGaps) || []).filter((it) => {
        if (!hygNeedle) return true;
        const hay = [it.citekey, it.key, it.title, it.creators, it.year, it.itemType, ...(it.metadataGaps || [])].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(hygNeedle);
      });
      const gapsSlice = allGaps.slice(0, hygCap);
      if (!gapsSlice.length) {
        list.appendChild(
          el(doc, "div", "zls-card", hygNeedle ? "No metadata-gap items match your filter." : "All scholarly items have complete core metadata (year, authors, venue, and identifier).")
        );
      } else {
        if (allGaps.length > gapsSlice.length) {
          list.appendChild(el(doc, "div", "zls-sub", "Showing " + gapsSlice.length + " of " + allGaps.length + " items with metadata gaps."));
        }
        for (const it of gapsSlice) {
          const c = el(doc, "div", "zls-card");
          c.appendChild(
            el(doc, "div", "zls-sub", [it.citekey || it.key, it.creators || "Unknown author", it.year || "n.d.", it.itemType].filter(Boolean).join(" · "))
          );
          c.appendChild(el(doc, "div", "", it.title || "(Untitled item)"));
          const badgeRow = el(doc, "div", "zls-row");
          badgeRow.style.marginTop = "4px";
          for (const gKey of (it.metadataGaps || [])) {
            badgeRow.appendChild(el(doc, "span", "zls-gap-badge", gapLabelMap[gKey] || gKey));
          }
          c.appendChild(badgeRow);

          const gl = state.gapLookups.get(it.id);
          if (gl && gl.applied) {
            c.appendChild(el(doc, "div", "zls-diff-new", "Filled missing fields (" + (gl.filledFields || []).join(", ") + ") non-destructively."));
          } else if (gl && gl.error) {
            c.appendChild(el(doc, "div", "zls-sub", gl.error));
          } else if (gl && gl.candidate) {
            const gc = gl.candidate;
            c.appendChild(
              el(
                doc,
                "div",
                "zls-diff-new",
                "Found: " + [gc.authorsLabel, gc.year, gc.publicationTitle || gc.venue, gc.doi ? ("doi:" + gc.doi) : ""].filter(Boolean).join(" · ")
              )
            );
          }

          const acts = el(doc, "div", "zls-row");
          const revBtn = el(doc, "button", "zls-btn", "Reveal in Zotero");
          revBtn.setAttribute("type", "button");
          revBtn.disabled = !getItemId(it);
          revBtn.addEventListener("click", () => selectInZotero(it));
          acts.appendChild(revBtn);

          const chkGapBtn = el(doc, "button", "zls-btn", gl && gl.loading ? "Checking…" : "Check Crossref / DOI");
          chkGapBtn.setAttribute("type", "button");
          chkGapBtn.disabled = Boolean((gl && gl.loading) || !it.title);
          chkGapBtn.addEventListener("click", async () => {
            const z = getZotero();
            if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.searchCitationChaser !== "function") return;
            state.gapLookups.set(it.id, { loading: true });
            render();
            try {
              const queryStr = [it.creators, it.year ? ("(" + it.year + ")") : "", it.title].filter(Boolean).join(" ");
              const res = await z.LibrarySentinel.searchCitationChaser(queryStr);
              const best = (res && res.best) || (res && Array.isArray(res.candidates) && res.candidates[0]) || null;
              if (best) {
                state.gapLookups.set(it.id, { candidate: best });
                state.statusMsg = "Found Crossref / OpenAlex metadata match for " + (it.citekey || it.key || "item") + ".";
              } else {
                state.gapLookups.set(it.id, { error: "No exact Crossref / OpenAlex match returned." });
                state.statusMsg = "No exact Crossref / OpenAlex match returned.";
              }
            } catch (e) {
              state.gapLookups.set(it.id, { error: "Lookup failed: " + String((e && e.message) || e) });
            }
            render();
          });
          acts.appendChild(chkGapBtn);

          if (gl && gl.candidate && !gl.applied && getItemId(it)) {
            const fillBtn = el(doc, "button", "zls-btn is-primary", "Apply Missing Fields");
            fillBtn.setAttribute("type", "button");
            fillBtn.addEventListener("click", async () => {
              const z = getZotero();
              if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.applyMetadataGapFillToItem !== "function") return;
              const zItem = z.Items.get(getItemId(it));
              if (!zItem) return;
              const res = await z.LibrarySentinel.applyMetadataGapFillToItem(zItem, gl.candidate);
              if (res && res.updated) {
                state.gapLookups.set(it.id, { candidate: gl.candidate, applied: true, filledFields: res.filledFields });
                state.statusMsg = "Filled " + res.filledFields.join(", ") + " for " + (it.citekey || it.key) + ".";
                await runScan();
              } else {
                state.statusMsg = "No empty Zotero fields needed updating.";
                render();
              }
            });
            acts.appendChild(fillBtn);
          }

          if (gl && gl.candidate && gl.candidate.doi) {
            const cpGapDoiBtn = el(doc, "button", "zls-btn", "Copy DOI");
            cpGapDoiBtn.setAttribute("type", "button");
            cpGapDoiBtn.addEventListener("click", () => {
              copyStringSafeZls(gl.candidate.doi);
              state.statusMsg = "Copied DOI: " + gl.candidate.doi;
              render();
            });
            acts.appendChild(cpGapDoiBtn);
          }
          c.appendChild(acts);
          list.appendChild(c);
        }
        appendHygienePaginationBar(gapsSlice.length, allGaps.length);
      }
    }

    root.appendChild(list);
  }

  function appendChaserChips(doc, host, parsed) {
    if (!parsed || !parsed.cleaned) {
      host.appendChild(el(doc, "span", "zls-sub", "No reference parsed yet."));
      return;
    }
    const items = [];
    if (parsed.doi) items.push("DOI: " + parsed.doi);
    if (parsed.arxivId) items.push("arXiv: " + parsed.arxivId);
    if (parsed.pmid) items.push("PMID: " + parsed.pmid);
    if (parsed.isbn) items.push("ISBN: " + parsed.isbn);
    if (parsed.year) items.push("Year: " + parsed.year);
    if (parsed.firstAuthor) items.push("Author: " + parsed.firstAuthor);
    if (!items.length) items.push("Bibliographic text query ready");
    for (let i = 0; i < items.length; i++) {
      host.appendChild(el(doc, "span", "zls-chip", items[i]));
    }
  }

  function applyArgsInternal(args) {
    const a = args && typeof args === "object" ? args : {};
    if (a.theme === "light" || a.theme === "dark") state.theme = a.theme;
    else if (!state._userToggledTheme) state.theme = detectInitialSentinelTheme();
    if (a.scopeLabel !== undefined) state.scopeLabel = a.scopeLabel || "My Library";
    if (a.libraryID !== undefined) state.libraryID = a.libraryID || null;
    if (a.collectionID !== undefined) state.collectionID = a.collectionID || null;

    const rawTab = a.tab !== undefined ? a.tab : a.initialTab;
    const rawChan = a.channel !== undefined ? a.channel : a.hygieneChannel;
    const routed = normalizeSentinelRoute(rawTab, rawChan);
    if (routed) {
      state.tab = routed.tab;
      if (routed.channel) state.hygieneChannel = routed.channel;
    }

    if (a.snowballItem) {
      state.tab = "frontier";
      state.frontierSnowballPaper = a.snowballItem;
      state.frontierPaperCleared = false;
      state.frontierPendingSnowball = {
        item: a.snowballItem,
        direction: a.snowballDirection === "references" ? "references" : "cites",
      };
    }
    if (a.frontierQuery !== undefined) {
      state.tab = "frontier";
      state.frontierQuery = String(a.frontierQuery || "").trim();
      state.frontierStudyTag = "";
      state.frontierCitesWorkId = "";
      state.frontierCitesLabel = "";
      state.frontierReferencedByWorkId = "";
      state.frontierReferencedByLabel = "";
      if (Number(state.frontierDays) === 14 || Number(state.frontierDays) === 30) {
        state.frontierDays = 0;
      }
      if (a.autoFetchFrontier && state.frontierQuery) {
        state.frontierPendingAutoFetch = true;
      }
    }
    if (a.citingItemID !== undefined) state.chaserCitingItemID = a.citingItemID || null;
    if (a.citingItemKey !== undefined) state.chaserCitingItemKey = String(a.citingItemKey || "");
    if (a.citingTitle !== undefined) state.chaserCitingTitle = String(a.citingTitle || "");
    if (a.chaserText !== undefined) {
      if (!routed) state.tab = "chaser";
      state.chaserText = String(a.chaserText || "");
      state.chaserHarvestedLabel = "";
      state.chaserSourceKind = "pasted";
      state.chaserQueue = [];
      state.chaserSelectedIds = new Set();
      state.chaserError = "";
      if (a.citingItemID || a.citingItemKey) {
        state.chaserLinkDcRelation = true;
      }
      rebuildChaserQueueOffline();
      if (state.chaserQueue.length > 0) {
        state.chaserActiveDrawer = "";
        state._pendingExternalChaserTrail = true;
      }
    }
    if (a.autoHarvestItemID) {
      state.tab = "chaser";
      state.chaserPendingHarvestItemID = a.autoHarvestItemID;
      state.chaserPaperCleared = false;
      state.chaserError = "";
    }
    if (a.openFollowUpModal || a.openFollowUpQueue) {
      if (state.tab === "hygiene") state.tab = "frontier";
      state._pendingOpenFollowUpModal = true;
    }
    if (a.openPrismaModal || a.openPrismaFlowDiagram) {
      if (state.tab === "hygiene") state.tab = "frontier";
      state._pendingOpenPrismaModal = true;
    }
    pullProxyPrefIntoStateIfEmpty();
    if (a.showGuide) {
      if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.openStudioGuideDialog === "function") {
        state.showGuide = false;
        queueMicrotask(() => {
          AporiaPipelineGuideZotero.openStudioGuideDialog(document, "library-sentinel", {
            initialTab: resolveSentinelGuideInitialTab(),
            actions: [
              {
                label: "🧪 Load Sample Audit",
                accent: true,
                closeOnClick: true,
                onClick: () => {
                  state.tab = "hygiene";
                  loadSampleAuditDemo();
                },
              },
              {
                label: "↻ Scan Library",
                closeOnClick: true,
                onClick: () => {
                  state.tab = "hygiene";
                  void runScan();
                },
              },
            ],
          });
        });
      } else {
        state.showGuide = true;
      }
    }
  }

  function maybeOpenDoctor(args) {
    const a = args && typeof args === "object" ? args : {};
    if (a.openDoctor && typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.openSuiteDoctorDialog === "function") {
      AporiaPipelineGuideZotero.openSuiteDoctorDialog(document, {
        stageId: a.stageId || "l0",
        sourcePluginId: a.sourcePluginId || "zotero-library-sentinel@asstrole",
        sourcePluginName: a.sourcePluginName || "Library Sentinel (Zotero)",
        activeTab: state.tab === "hygiene" ? (state.hygieneChannel || "hygiene") : state.tab,
      });
    }
  }

  const sentinelUiApi = {
    normalizeSentinelHygieneChannel,
    normalizeSentinelRoute,
    resolveSentinelGuideInitialTab,
    _getStateForTest: () => state,
    flushSessionSave: flushSentinelSessionSaveNow,
    hydratePersistedSession: hydratePersistedSessionOnBoot,
    openFollowUpModal: openSentinelFollowUpQueueModal,
    openPrismaFlowModal: openSentinelPrismaFlowModal,
    runMissingFromCollection: runMissingFromCollectionCoCitationRanker,
    getWorkingSessionSnapshot() {
      const core = window.LibrarySentinelCore;
      if (!core || typeof core.serializeSentinelWorkingSession !== "function") return null;
      return core.serializeSentinelWorkingSession(state, { activeTab: state.tab, maxQueue: 500 });
    },
    syncExternalFollowUpQueue(nextQueue) {
      state.followUpQueue = Array.isArray(nextQueue) ? nextQueue.slice() : [];
      render();
      syncOpenFollowUpModalIfPresent();
    },
    syncExternalSentinelSync(mergedPayload) {
      if (!mergedPayload || typeof mergedPayload !== "object") return;
      if (Array.isArray(mergedPayload.followUpQueue)) {
        state.followUpQueue = mergedPayload.followUpQueue.slice();
      }
      if (Array.isArray(mergedPayload.skippedWorks)) {
        state.skippedWorks = mergedPayload.skippedWorks.slice();
      }
      if (typeof mergedPayload.institutionalProxyPrefix === "string" && mergedPayload.institutionalProxyPrefix) {
        state.institutionalProxyPrefix = mergedPayload.institutionalProxyPrefix;
      }
      if (mergedPayload.uvChannelColors && typeof mergedPayload.uvChannelColors === "object") {
        state.uvSkimChannelColors = Object.assign({}, state.uvSkimChannelColors || {}, mergedPayload.uvChannelColors);
      }
      if (mergedPayload.uvDimStrength) {
        state.uvSkimDimStrength = String(mergedPayload.uvDimStrength);
      }
      if (Array.isArray(mergedPayload.uvCustomTerms)) {
        state.uvSkimCustomTerms = mergedPayload.uvCustomTerms.slice();
      }
      render();
      syncOpenFollowUpModalIfPresent();
    },
    init() {
      const args = window.arguments && window.arguments[0] ? window.arguments[0] : {};
      pullUvStateFromPortableStore();
      bindPortableUvLensSubscription();
      applyArgsInternal(args);
      if (!window._zlsSessionUnloadBound) {
        window._zlsSessionUnloadBound = true;
        window.addEventListener("unload", () => {
          void flushSentinelSessionSaveNow();
        });
      }
      if (!window._zlsHotkeysBound) {
        window._zlsHotkeysBound = true;
        const tabOrder = ["frontier", "chaser", "hygiene"];
        window.addEventListener("keydown", (ev) => {
          if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey) {
            const idx = parseInt(String(ev.key || ""), 10);
            if (idx >= 1 && idx <= tabOrder.length) {
              ev.preventDefault();
              const nextTab = tabOrder[idx - 1];
              state.tab = nextTab;
              render();
              if (nextTab === "hygiene" && !state.report && !state.scanning && !state.demoMode) {
                void runScan();
              }
            }
          }
        });
        try {
          if (window.matchMedia) {
            const mql = window.matchMedia("(prefers-color-scheme: light)");
            const onSysTheme = () => {
              const next = detectInitialSentinelTheme();
              if (next !== state.theme) {
                state.theme = next;
                render();
              }
            };
            if (typeof mql.addEventListener === "function") mql.addEventListener("change", onSysTheme);
            window.addEventListener("unload", () => {
              try {
                if (typeof mql.removeEventListener === "function") mql.removeEventListener("change", onSysTheme);
              } catch (_) {}
            }, { once: true });
          }
        } catch (_) {}
      }
      state._hydratingSession = true;
      try {
        render();
      } finally {
        state._hydratingSession = false;
      }
      void hydratePersistedSessionOnBoot(args).then(() => {
        if (state._pendingOpenFollowUpModal) {
          state._pendingOpenFollowUpModal = false;
          openSentinelFollowUpQueueModal();
        }
        if (state._pendingOpenPrismaModal) {
          state._pendingOpenPrismaModal = false;
          openSentinelPrismaFlowModal();
        }
      });
      if (!window._zlsThemeWatcherBound && typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.bindZoteroThemeWatcher === "function") {
        window._zlsThemeWatcherBound = true;
        AporiaPipelineGuideZotero.bindZoteroThemeWatcher(
          document,
          (nextTheme) => {
            if ((nextTheme === "light" || nextTheme === "dark") && nextTheme !== state.theme) {
              state.theme = nextTheme;
              render();
            }
          },
          document.getElementById("zls-root"),
          { persistent: true }
        );
      }
      maybeOpenDoctor(args);
      if (state.tab === "hygiene") {
        void runScan();
      }
    },
    applyArgs(args) {
      pullUvStateFromPortableStore();
      bindPortableUvLensSubscription();
      applyArgsInternal(args);
      state._hydratingSession = true;
      try {
        render();
      } finally {
        state._hydratingSession = false;
      }
      void hydratePersistedSessionOnBoot(args).then(() => {
        if (state._pendingOpenFollowUpModal) {
          state._pendingOpenFollowUpModal = false;
          openSentinelFollowUpQueueModal();
        }
        if (state._pendingOpenPrismaModal) {
          state._pendingOpenPrismaModal = false;
          openSentinelPrismaFlowModal();
        }
      });
      if (!window._zlsThemeWatcherBound && typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.bindZoteroThemeWatcher === "function") {
        window._zlsThemeWatcherBound = true;
        AporiaPipelineGuideZotero.bindZoteroThemeWatcher(
          document,
          (nextTheme) => {
            if ((nextTheme === "light" || nextTheme === "dark") && nextTheme !== state.theme) {
              state.theme = nextTheme;
              render();
            }
          },
          document.getElementById("zls-root"),
          { persistent: true }
        );
      }
      maybeOpenDoctor(args);
      if (state.tab === "hygiene") {
        void runScan();
      }
    },
    applyScope(scopeLabel, collectionID) {
      applyArgsInternal({
        scopeLabel: scopeLabel || "My Library",
        collectionID: collectionID || null,
        tab: "hygiene",
        channel: state.hygieneChannel || "apa",
      });
      render();
      void runScan();
    },
  };

  if (typeof window !== "undefined") {
    window.LibrarySentinelUI = sentinelUiApi;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = sentinelUiApi;
  }
})();
