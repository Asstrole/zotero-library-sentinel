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
      return (window.opener && window.opener.Zotero) || (typeof Zotero !== "undefined" ? Zotero : null);
    } catch (_) {
      return typeof Zotero !== "undefined" ? Zotero : null;
    }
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
    } catch (_) {}
    if (typeof window !== "undefined" && window && window.AporiaPipelineGuideZotero) {
      return window.AporiaPipelineGuideZotero;
    }
    if (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) {
      return AporiaPipelineGuideZotero;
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
    tab: "apa",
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
    frontierDays: 30,
    frontierSort: "date",
    frontierLens: "all",
    frontierLocalFilter: "",
    frontierPeerReviewedOnly: false,
    frontierOaOnly: false,
    frontierCitesWorkId: "",
    frontierCitesLabel: "",
    frontierCitesExpectedCount: null,
    frontierReferencedByWorkId: "",
    frontierReferencedByLabel: "",
    frontierPendingSnowball: null,
    frontierStudyTag: "",
    frontierDestId: "",
    frontierTargetMode: "inbox",
    frontierAttachOaPdf: true,
    frontierApplyApa7: true,
    frontierLoading: false,
    frontierImportingUid: "",
    frontierBatchImporting: false,
    frontierResults: [],
    frontierSelectedUids: new Set(),
    frontierExpandedAbstracts: new Set(),
    frontierImportedByUid: new Map(),
    frontierShowRawMd: false,
    frontierMd: "",
    chaserText: "",
    chaserQueue: [],
    chaserCitingItemID: null,
    chaserCitingItemKey: "",
    chaserCitingTitle: "",
    chaserAttachOaPdf: true,
    chaserApplyApa7: true,
    chaserLinkDcRelation: true,
    chaserDestId: "",
    chaserVerifyingId: "",
    chaserBatchVerifying: false,
    chaserBatchDone: 0,
    chaserBatchTotal: 0,
    chaserBatchCancel: false,
    chaserImportingId: "",
    chaserBatchImporting: false,
    chaserImportedById: new Map(),
    chaserExpandedAbstracts: new Set(),
    chaserError: "",
  };

  function rebuildChaserQueueOffline() {
    const core = window.LibrarySentinelCore;
    if (!core || typeof core.parseBibliographyBlock !== "function") {
      state.chaserQueue = [];
      return;
    }
    const prevByClean = new Map();
    for (let i = 0; i < state.chaserQueue.length; i++) {
      const q = state.chaserQueue[i];
      if (q && q.cleaned) prevByClean.set(q.cleaned.toLowerCase(), q);
    }
    const parsedList = core.parseBibliographyBlock(state.chaserText || "", {
      libraryItems: getLibraryItemsForFrontierMatch(),
      maxItems: 25,
    });
    state.chaserQueue = parsedList.map((entry, idx) => {
      const prev = prevByClean.get(String(entry.cleaned || "").toLowerCase());
      return Object.assign({}, entry, {
        id: (prev && prev.id) || ("zchase_" + (idx + 1) + "_" + Math.abs(String(entry.cleaned || "").length)),
        verifiedCandidate: prev ? prev.verifiedCandidate || null : null,
        verifyStatus: prev ? prev.verifyStatus || "standby" : "standby",
        verifyError: prev ? prev.verifyError || "" : "",
      });
    });
  }

  async function verifySingleZlsChaserEntry(entry) {
    const z = getZotero();
    if (!entry || !z || !z.LibrarySentinel || typeof z.LibrarySentinel.searchCitationChaser !== "function") {
      return null;
    }
    entry.verifyStatus = "verifying";
    entry.verifyError = "";
    try {
      const res = await z.LibrarySentinel.searchCitationChaser(entry.raw || entry.cleaned);
      const best = Array.isArray(res && res.candidates) && res.candidates.length ? res.candidates[0] : null;
      if (best) {
        if (!best.existingItem && entry.existingItem) best.existingItem = entry.existingItem;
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

  async function importSingleZlsChaserEntry(entry, silentRender) {
    const z = getZotero();
    const cand = entry && entry.verifiedCandidate;
    if (!z || !z.LibrarySentinel || !cand) return null;
    if (!silentRender) {
      state.chaserImportingId = entry.id;
      state.statusMsg = "Importing \"" + (cand.proposedApaTitle || cand.title || "reference").slice(0, 52) + "\" into Zotero…";
      render();
    }
    try {
      const destCatalog = buildSentinelDestinationCatalog(true, false);
      const chaserDest = resolveSentinelDest(
        destCatalog,
        state.chaserDestId || state.frontierDestId || (state.collectionID ? "active" : "inbox")
      );
      const targetOpts = destToImportOpts(chaserDest);
      const res = await z.LibrarySentinel.importChasedReference(cand, {
        libraryID: targetOpts.libraryID,
        collectionID: targetOpts.collectionID,
        targetCollectionMode: targetOpts.targetCollectionMode,
        inboxCollectionName: targetOpts.inboxCollectionName,
        via: "citation-chaser",
        citingItemID: state.chaserCitingItemID || null,
        applyApa7Title: Boolean(state.chaserApplyApa7),
        attachOaPdf: Boolean(state.chaserAttachOaPdf),
        linkDcRelation: Boolean(state.chaserLinkDcRelation && state.chaserCitingItemID),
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
          collectionName: res.collectionName || "My Library",
        };
        state.chaserImportedById.set(entry.id, rec);
        if (res.itemKey && res.itemID) state.itemIdByKey.set(String(res.itemKey), res.itemID);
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

  async function runScan() {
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
    state.statusMsg = "Scanning " + (state.scopeLabel || "My Library") + " offline…";
    render();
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
    render();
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
    const pending = state.report.apaIssues.slice(0, 60).filter((it) => !state.fixedIds.has(it.id) && getItemId(it));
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

  async function runFrontierLookup() {
    const z = getZotero();
    const core = window.LibrarySentinelCore;
    if (!z || !core) return;
    const cleanQ = String(state.frontierQuery || "").trim();
    if (!cleanQ && !state.frontierCitesWorkId && !state.frontierReferencedByWorkId) {
      state.statusMsg = "Enter a topic query, click an Active Study seed, or pick Cited By / References on a paper first.";
      render();
      return;
    }
    state.frontierLoading = true;
    state.statusMsg = state.frontierCitesWorkId
      ? ("Querying OpenAlex for works citing " + (state.frontierCitesLabel || state.frontierCitesWorkId) + "…")
      : state.frontierReferencedByWorkId
      ? ("Querying OpenAlex for foundational works cited by " + (state.frontierReferencedByLabel || state.frontierReferencedByWorkId) + "…")
      : "Querying OpenAlex for frontier works…";
    render();
    try {
      if (!getLibraryItemsForFrontierMatch().length && z.LibrarySentinel && typeof z.LibrarySentinel.auditLibrary === "function") {
        try {
          await z.LibrarySentinel.auditLibrary();
        } catch (_) {}
      }
      const mailto = z.LibrarySentinel.getPref("mailto", "");
      const fetchFrontierRaw = async (daysVal) => {
        const u = core.buildOpenAlexFrontierUrl(cleanQ, {
          days: daysVal,
          sort: state.frontierSort,
          peerReviewedOnly: Boolean(state.frontierPeerReviewedOnly),
          oaOnly: Boolean(state.frontierOaOnly),
          citesWorkId: state.frontierCitesWorkId || "",
          referencedByWorkId: state.frontierReferencedByWorkId || "",
          perPage: 25,
          mailto,
        });
        const resp = await z.HTTP.request("GET", u, {
          responseType: "json",
          headers: { Accept: "application/json" },
        });
        return (resp && resp.response && Array.isArray(resp.response.results)) ? resp.response.results : [];
      };
      let rawResults = await fetchFrontierRaw(state.frontierDays);
      let widenedToAllTime = false;
      if (
        !rawResults.length &&
        state.frontierCitesWorkId &&
        !cleanQ &&
        state.frontierDays === 365 &&
        (state.frontierCitesExpectedCount == null || state.frontierCitesExpectedCount > 0)
      ) {
        state.frontierDays = 0;
        rawResults = await fetchFrontierRaw(0);
        widenedToAllTime = true;
      }
      const extraProperNouns = z.LibrarySentinel.getPref("extraProperNouns", "");
      const normalized = typeof core.normalizeFrontierResults === "function"
        ? core.normalizeFrontierResults(rawResults, {
            libraryItems: getLibraryItemsForFrontierMatch(),
            extraProperNouns,
            deduplicate: true,
            hideBareIssues: true,
          })
        : rawResults;
      state.frontierResults = normalized;
      state.frontierLens = "all";
      state.frontierSelectedUids = new Set();
      state.frontierExpandedAbstracts = new Set();
      const queryDesc = [
        cleanQ,
        state.frontierCitesWorkId ? ("cites:" + (state.frontierCitesLabel || state.frontierCitesWorkId)) : "",
        state.frontierReferencedByWorkId ? ("references-of:" + (state.frontierReferencedByLabel || state.frontierReferencedByWorkId)) : "",
      ].filter(Boolean).join(" · ");
      state.frontierMd = core.formatFrontierDigestMD(normalized, {
        query: queryDesc || "Frontier",
        includeAbstracts: false,
      });
      const inLibCount = normalized.filter((c) => c && c.existingItem).length;
      const oaCount = normalized.filter((c) => c && (c.oaPdfUrl || c.isOa)).length;
      const suppressedCount = Math.max(0, rawResults.length - normalized.length);
      const parts = ["Fetched " + normalized.length + " OpenAlex work(s)"];
      if (widenedToAllTime) parts.push("widened window to All time");
      if (oaCount) parts.push(oaCount + " Open-Access");
      if (inLibCount) parts.push(inLibCount + " already in Zotero");
      if (suppressedCount) parts.push(suppressedCount + " duplicate/paratext record(s) collapsed");
      state.statusMsg = parts.join(" · ") + ".";
    } catch (err) {
      state.statusMsg = "OpenAlex lookup failed: " + String((err && err.message) || err);
    } finally {
      state.frontierLoading = false;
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
    state.frontierLoading = true;
    state.statusMsg = "Resolving " + (seed.label || seed.title) + " on OpenAlex…";
    render();
    try {
      const resolved = await z.LibrarySentinel.resolveOpenAlexWorkForItem(seed);
      if (!resolved || !resolved.openAlexId) {
        state.frontierLoading = false;
        state.statusMsg = "Could not match \"" + (seed.title || "selected item") + "\" to an OpenAlex Work ID.";
        render();
        return;
      }
      state.frontierQuery = "";
      if (direction === "references") {
        state.frontierReferencedByWorkId = resolved.openAlexId;
        state.frontierReferencedByLabel = seed.label || resolved.title.slice(0, 36);
        state.frontierCitesWorkId = "";
        state.frontierCitesLabel = "";
        state.frontierDays = 0;
      } else {
        state.frontierCitesWorkId = resolved.openAlexId;
        state.frontierCitesLabel = seed.label || resolved.title.slice(0, 36);
        state.frontierCitesExpectedCount = typeof resolved.citedByCount === "number" ? resolved.citedByCount : null;
        state.frontierReferencedByWorkId = "";
        state.frontierReferencedByLabel = "";
        if (state.frontierDays === 14 || state.frontierDays === 30) {
          state.frontierDays = 365;
        }
      }
      await runFrontierLookup();
    } catch (err) {
      state.frontierLoading = false;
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
    const parts = core && typeof core.formatDestinationButtonParts === "function"
      ? core.formatDestinationButtonParts(dest)
      : { scopeBadge: "My Library", isGroup: false, kind: "inbox", targetText: "_Frontier_Inbox (auto-create)", autoCreate: true, tooltip: "Choose Zotero destination" };
    const btn = el(
      doc,
      "button",
      "zls-dest-trigger-btn" + (parts.isGroup ? " is-group-dest" : " is-personal-dest")
    );
    btn.setAttribute("type", "button");
    btn.setAttribute("title", o.title || parts.tooltip);

    const scopeTag = el(doc, "span", "zls-dest-scope-tag" + (parts.isGroup ? " is-group" : ""));
    scopeTag.appendChild(createZlsDestSvgIcon(doc, parts.isGroup ? "users" : "landmark", 12));
    scopeTag.appendChild(el(doc, "span", "", parts.isGroup ? (parts.scopeBadge + " · Shared") : parts.scopeBadge));
    btn.appendChild(scopeTag);

    btn.appendChild(el(doc, "span", "zls-dest-sep", "▸"));

    const targetWrap = el(doc, "span", "zls-dest-target-wrap");
    targetWrap.appendChild(createZlsDestSvgIcon(doc, parts.kind === "inbox" ? "inbox" : parts.kind === "root" ? "library" : "folder", 12));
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

  function openSentinelDestinationPickerModal(opts) {
    const doc = document;
    const core = window.LibrarySentinelCore;
    const z = getZotero();
    const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
    if (!doc || !core) return;

    const existing = doc.getElementById("zls-dest-modal-backdrop");
    if (existing) {
      if (typeof existing.__aaClose === "function") existing.__aaClose();
      else if (existing.parentNode) existing.parentNode.removeChild(existing);
    }

    const o = opts && typeof opts === "object" ? opts : {};
    const allowReadOnly = Boolean(o.allowReadOnly);
    let catalog = buildSentinelDestinationCatalog(o.includeInbox !== false, allowReadOnly);
    if (!catalog) return;
    const initialResolved = resolveSentinelDest(catalog, o.currentSelection || state.frontierDestId || "inbox");

    const modalState = {
      mode: o.initialMode || "tree",
      selectedDestId: initialResolved ? initialResolved.destId : "",
      selectedScopeId: (initialResolved && initialResolved.scopeId) || (catalog.personalLibraries[0] && catalog.personalLibraries[0].scopeId) || "lib:1",
      query: "",
      expandedCols: new Set(),
      allExpanded: false,
      creatingNewCol: false,
      newColName: "",
      focusedIdx: 0,
    };

    if (initialResolved && initialResolved.kind === "collection") {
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

    const backdrop = el(doc, "div", "zls-dest-backdrop");
    backdrop.setAttribute("id", "zls-dest-modal-backdrop");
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
      if (typeof o.onPick === "function") o.onPick(dest);
    }

    function renderZlsDestRow(host, dest, rowOpts) {
      const ro = rowOpts && typeof rowOpts === "object" ? rowOpts : {};
      const isSel = dest.destId === modalState.selectedDestId;
      const row = el(
        doc,
        "button",
        "zls-dest-item-row" +
          (isSel ? " is-active-row" : "") +
          (ro.kbFocus ? " is-kb-focus" : "") +
          (dest.isGroup ? " is-group-row" : "")
      );
      row.setAttribute("type", "button");

      if (!ro.hideScopeBadge) {
        const sBadge = el(doc, "span", "zls-dest-row-lib" + (dest.isGroup ? " is-group" : ""));
        sBadge.appendChild(createZlsDestSvgIcon(doc, dest.isGroup ? "users" : "landmark", 11));
        sBadge.appendChild(el(doc, "span", "", dest.libraryName));
        row.appendChild(sBadge);
      }

      const icoSpan = el(
        doc,
        "span",
        "zls-dest-row-ico " + (dest.kind === "inbox" ? "is-inbox" : dest.kind === "root" ? "is-root" : "is-folder")
      );
      icoSpan.appendChild(createZlsDestSvgIcon(doc, dest.kind === "inbox" ? "inbox" : dest.kind === "root" ? "library" : "folder", 13));
      row.appendChild(icoSpan);

      const titleTxt = dest.kind === "inbox"
        ? dest.inboxName
        : dest.kind === "root"
        ? (allowReadOnly ? (dest.libraryName + " — Entire Library") : (dest.libraryName + " — Library Root (Unfiled)"))
        : (dest.pathLabel || dest.targetLabel);
      row.appendChild(el(doc, "span", "zls-dest-row-title", titleTxt));

      const stamps = el(doc, "span", "zls-dest-row-stamps");
      if (dest.isGroup && !ro.hideSharedStamp) {
        stamps.appendChild(el(doc, "span", "zls-dest-stamp is-shared", "SHARED"));
      }
      if (dest.kind === "inbox") {
        stamps.appendChild(
          el(doc, "span", "zls-dest-stamp " + (dest.autoCreate ? "is-inbox-auto" : "is-inbox"), dest.autoCreate ? "AUTO-CREATE" : "STAGING INBOX")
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
      if (dest.kind !== "inbox" || dest.inboxExists) {
        stamps.appendChild(el(doc, "span", "zls-dest-row-count", String(dest.itemCount || 0)));
      }
      row.appendChild(stamps);
      row.addEventListener("click", () => commitDest(dest));
      host.appendChild(row);
    }

    function paintModal(focusSearch) {
      backdrop.setAttribute("data-theme", state.theme);
      dialog.textContent = "";

      const mHead = el(doc, "div", "zls-dest-modal-head");
      const mBrand = el(doc, "div", "zls-dest-brand");
      const logoSpan = el(doc, "span", "zls-dest-bento");
      mountSentinelLogoBento(doc, logoSpan, state.theme);
      mBrand.appendChild(logoSpan);
      const titleCol = el(doc, "div", "zls-dest-title-col");
      titleCol.appendChild(el(doc, "div", "zls-dest-modal-title", o.heading || "Choose Zotero Destination"));
      titleCol.appendChild(el(doc, "div", "zls-sub", "Select Personal or Shared Zotero Group Libraries, _Frontier_Inbox staging, or any nested collection."));
      mBrand.appendChild(titleCol);
      mHead.appendChild(mBrand);

      const closeBtn = el(doc, "button", "zls-btn zls-dest-close-btn", "✕");
      closeBtn.setAttribute("type", "button");
      closeBtn.setAttribute("title", "Close destination browser (Esc)");
      closeBtn.addEventListener("click", closeModal);
      mHead.appendChild(closeBtn);
      dialog.appendChild(mHead);

      // Mode Switcher Bar
      const curDest = resolveSentinelDest(catalog, modalState.selectedDestId);
      const modeBar = el(doc, "div", "zls-dest-header-row");
      const curReadout = el(doc, "div", "zls-dest-current-readout");
      curReadout.appendChild(el(doc, "span", "zls-dest-readout-kicker", "ACTIVE TARGET"));
      if (curDest) {
        const parts = core.formatDestinationButtonParts(curDest);
        curReadout.appendChild(
          el(doc, "span", "zls-dest-mini-scope" + (parts.isGroup ? " is-group" : ""), parts.isGroup ? (parts.scopeBadge + " (Shared)") : parts.scopeBadge)
        );
        curReadout.appendChild(el(doc, "span", "zls-dest-sep", "▸"));
        curReadout.appendChild(el(doc, "span", "zls-dest-readout-target", parts.targetText));
      }
      modeBar.appendChild(curReadout);

      const modeBtns = el(doc, "div", "zls-dest-mode-btns");
      const sharedCount = catalog.groupLibraries.length;
      const modes = [
        { id: "search", icon: "search", label: "Search All", tip: "Search across Personal & Shared Zotero Libraries and all collections" },
        { id: "tree", icon: "library", label: "Library Tree", tip: "Browse Personal & Shared Zotero Libraries and expandable collection hierarchy" },
        {
          id: "shared",
          icon: "users",
          label: sharedCount > 0 ? ("Shared & Quick (" + sharedCount + ")") : "Shared & Quick",
          tip: "Quick-pick Shared / Group Zotero Libraries, _Frontier_Inbox targets & Recent destinations",
        },
      ];
      for (let i = 0; i < modes.length; i++) {
        const m = modes[i];
        const mb = el(doc, "button", "zls-btn zls-dest-mode-btn" + (modalState.mode === m.id ? " is-active" : ""));
        mb.setAttribute("type", "button");
        mb.setAttribute("title", m.tip);
        mb.appendChild(createZlsDestSvgIcon(doc, m.icon, 12));
        mb.appendChild(el(doc, "span", "", m.label));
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
          const fRes = core.filterImportDestinations(catalog, { mode: "search", query: modalState.query });
          visItems = fRes.items || [];
          if (modalState.focusedIdx >= visItems.length) modalState.focusedIdx = Math.max(0, visItems.length - 1);
          if (!visItems.length) {
            listBox.appendChild(el(doc, "div", "zls-sub zls-dest-empty", "No collections or Shared Libraries match \"" + modalState.query + "\"."));
            return;
          }
          const cap = Math.min(160, visItems.length);
          for (let i = 0; i < cap; i++) {
            renderZlsDestRow(listBox, visItems[i], { kbFocus: i === modalState.focusedIdx });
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
        dialog.appendChild(pane);
        if (focusSearch) setTimeout(() => { try { sInp.focus(); } catch (_) {} }, 15);
        return;
      }

      if (modalState.mode === "tree") {
        const split = el(doc, "div", "zls-dest-tree-split");
        const leftRail = el(doc, "div", "zls-dest-lib-rail zls-dest-scroll");
        const rightCol = el(doc, "div", "zls-dest-col-pane");

        const drawLeftRail = () => {
          leftRail.textContent = "";
          if (catalog.personalLibraries.length > 0) {
            leftRail.appendChild(el(doc, "div", "zls-dest-sec-kicker", "PERSONAL LIBRARY"));
            for (let i = 0; i < catalog.personalLibraries.length; i++) {
              const lib = catalog.personalLibraries[i];
              const lBtn = el(doc, "button", "zls-dest-rail-row" + (modalState.selectedScopeId === lib.scopeId ? " is-active" : ""));
              lBtn.setAttribute("type", "button");
              lBtn.appendChild(createZlsDestSvgIcon(doc, "landmark", 12));
              lBtn.appendChild(el(doc, "span", "zls-dest-rail-lbl", lib.name));
              lBtn.appendChild(el(doc, "span", "zls-dest-row-count", String(lib.collectionCount || 0)));
              lBtn.addEventListener("click", () => {
                modalState.selectedScopeId = lib.scopeId;
                modalState.creatingNewCol = false;
                drawLeftRail();
                drawRightCol(false);
              });
              leftRail.appendChild(lBtn);
            }
          }

          leftRail.appendChild(el(doc, "div", "zls-dest-sec-kicker is-mt", "SHARED / GROUP LIBRARIES (" + catalog.groupLibraries.length + ")"));
          if (!catalog.groupLibraries.length) {
            leftRail.appendChild(el(doc, "div", "zls-sub zls-dest-empty", "No Shared Zotero Group Libraries found in this Zotero profile."));
          } else {
            for (let i = 0; i < catalog.groupLibraries.length; i++) {
              const glib = catalog.groupLibraries[i];
              const gBtn = el(
                doc,
                "button",
                "zls-dest-rail-row is-group" +
                  (modalState.selectedScopeId === glib.scopeId ? " is-active" : "") +
                  (!glib.editable ? " is-readonly" : "")
              );
              gBtn.setAttribute("type", "button");
              gBtn.appendChild(createZlsDestSvgIcon(doc, glib.editable ? "users" : "lock", 12));
              gBtn.appendChild(el(doc, "span", "zls-dest-rail-lbl", glib.name));
              gBtn.appendChild(el(doc, "span", "zls-dest-row-count", glib.editable ? String(glib.collectionCount || 0) : "RO"));
              gBtn.addEventListener("click", () => {
                modalState.selectedScopeId = glib.scopeId;
                modalState.creatingNewCol = false;
                drawLeftRail();
                drawRightCol(false);
              });
              leftRail.appendChild(gBtn);
            }
          }
        };

        const drawRightCol = (focusFilter) => {
          rightCol.textContent = "";
          const treeRes = core.filterImportDestinations(catalog, {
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
                this.catalog = buildSentinelDestinationCatalog(o.includeInbox !== false, allowReadOnly);
                catalog = this.catalog;
                const freshLib = catalog.libraries.find((l) => l.scopeId === selLib.scopeId);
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
          if (!selLib.editable) {
            treeScroll.appendChild(el(doc, "div", "zls-sub zls-dest-empty", "\"" + selLib.name + "\" is a read-only Zotero Group Library."));
            rightCol.appendChild(treeScroll);
            return;
          }

          const drawTreeRows = () => {
            treeScroll.textContent = "";
            const curRes = core.filterImportDestinations(catalog, {
              mode: "tree",
              selectedScopeId: modalState.selectedScopeId,
              query: modalState.query,
            });
            const qTrim = modalState.query.trim().toLowerCase();
            if (selLib.inboxDest && (!qTrim || selLib.inboxDest._searchHay.indexOf(qTrim) !== -1)) {
              renderZlsDestRow(treeScroll, selLib.inboxDest, { hideScopeBadge: true, hideSharedStamp: true, hideRecentStamp: true });
            }
            if (selLib.rootDest && (!qTrim || "library root unfiled".indexOf(qTrim) !== -1 || selLib.name.toLowerCase().indexOf(qTrim) !== -1)) {
              renderZlsDestRow(treeScroll, selLib.rootDest, { hideScopeBadge: true, hideSharedStamp: true, hideRecentStamp: true });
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
                const destObj = catalog.byDestId.get(n.destId);
                const isSel = Boolean(destObj && destObj.destId === modalState.selectedDestId);

                const row = el(doc, "div", "zls-dest-tree-node" + (isSel ? " is-active" : ""));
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

                const fIco = el(doc, "span", "zls-dest-row-ico is-folder");
                fIco.appendChild(createZlsDestSvgIcon(doc, "folder", 13));
                row.appendChild(fIco);
                row.appendChild(el(doc, "span", "zls-dest-row-title", n.name));
                const stamps = el(doc, "span", "zls-dest-row-stamps");
                if (n.isActiveScope) stamps.appendChild(el(doc, "span", "zls-dest-stamp is-active-scope", "ACTIVE"));
                if (isSel) stamps.appendChild(el(doc, "span", "zls-dest-stamp is-selected", "✓"));
                stamps.appendChild(el(doc, "span", "zls-dest-row-count", String(n.totalCount || 0)));
                row.appendChild(stamps);

                row.addEventListener("click", () => {
                  if (destObj) commitDest(destObj);
                });
                treeScroll.appendChild(row);

                const kidsToDraw = Array.isArray(entry.children)
                  ? entry.children
                  : origKids.map((c) => ({ node: c, children: null, autoExpand: false }));
                if (hasKids && isExp && kidsToDraw.length > 0) {
                  renderNodes(kidsToDraw, depth + 1);
                }
              }
            };
            renderNodes(entries, 0);
          };

          fInp.addEventListener("input", () => {
            modalState.query = fInp.value;
            drawTreeRows();
          });
          drawTreeRows();
          rightCol.appendChild(treeScroll);
          if (focusFilter) setTimeout(() => { try { fInp.focus(); } catch (_) {} }, 15);
        };

        drawLeftRail();
        drawRightCol(!modalState.creatingNewCol && focusSearch);
        split.appendChild(leftRail);
        split.appendChild(rightCol);
        dialog.appendChild(split);
        return;
      }

      // Mode 3: Shared / Group Libraries & Quick Staging Targets
      const sharedPane = el(doc, "div", "zls-dest-single-pane zls-dest-scroll");
      const sRes = core.filterImportDestinations(catalog, { mode: "shared" });

      sharedPane.appendChild(el(doc, "div", "zls-dest-sec-kicker", "SHARED / GROUP ZOTERO LIBRARIES (" + sRes.sharedCards.length + ")"));
      if (!sRes.sharedCards.length) {
        sharedPane.appendChild(el(doc, "div", "zls-sub zls-dest-empty", "No Shared Zotero Group Libraries detected in this Zotero profile."));
      } else {
        const grid = el(doc, "div", "zls-dest-shared-grid");
        for (let i = 0; i < sRes.sharedCards.length; i++) {
          const sc = sRes.sharedCards[i];
          const card = el(doc, "div", "zls-dest-shared-card" + (!sc.editable ? " is-readonly" : ""));
          const top = el(doc, "div", "zls-dest-shared-top");
          const nameWrap = el(doc, "div", "zls-dest-shared-title-wrap");
          const gIco = el(doc, "span", "zls-dest-row-ico is-root");
          gIco.appendChild(createZlsDestSvgIcon(doc, sc.editable ? "users" : "lock", 13));
          nameWrap.appendChild(gIco);
          nameWrap.appendChild(el(doc, "span", "zls-dest-shared-name", sc.name));
          top.appendChild(nameWrap);
          top.appendChild(el(doc, "span", "zls-dest-stamp " + (sc.editable ? "is-shared" : ""), sc.editable ? "SHARED · WRITABLE" : "READ-ONLY"));
          card.appendChild(top);
          card.appendChild(
            el(doc, "div", "zls-sub", sc.collectionCount + " collection" + (sc.collectionCount === 1 ? "" : "s") + (sc.filesEditable === false ? " · Metadata only" : " · PDF storage enabled"))
          );

          if (sc.editable) {
            const acts = el(doc, "div", "zls-row");
            if (sc.inboxDest) {
              const bInb = el(
                doc,
                "button",
                "zls-btn is-primary zls-dest-mode-btn" + (sc.inboxDest.destId === modalState.selectedDestId ? " is-active" : "")
              );
              bInb.setAttribute("type", "button");
              bInb.appendChild(createZlsDestSvgIcon(doc, "inbox", 12));
              bInb.appendChild(el(doc, "span", "", sc.inboxDest.inboxName + (sc.inboxDest.autoCreate ? " (auto)" : "")));
              bInb.addEventListener("click", () => commitDest(sc.inboxDest));
              acts.appendChild(bInb);
            }
            if (sc.rootDest) {
              const bRoot = el(
                doc,
                "button",
                "zls-btn zls-dest-mode-btn" + (sc.rootDest.destId === modalState.selectedDestId ? " is-active" : "")
              );
              bRoot.setAttribute("type", "button");
              bRoot.appendChild(createZlsDestSvgIcon(doc, "library", 12));
              bRoot.appendChild(el(doc, "span", "", "Library Root"));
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
          renderZlsDestRow(sharedPane, sRes.quickTargets[i]);
        }
      }
      if (sRes.recentTargets.length > 0) {
        sharedPane.appendChild(el(doc, "div", "zls-dest-sec-kicker is-mt", "RECENT DESTINATIONS"));
        for (let i = 0; i < sRes.recentTargets.length; i++) {
          renderZlsDestRow(sharedPane, sRes.recentTargets[i]);
        }
      }
      dialog.appendChild(sharedPane);
    }

    const hostRoot = doc.getElementById("zls-root") || doc.documentElement;
    hostRoot.appendChild(backdrop);
    paintModal(true);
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
      const targetOpts = resolveFrontierTargetImportOpts();
      const extraTags = [];
      if (state.frontierStudyTag) extraTags.push(state.frontierStudyTag);
      const res = await z.LibrarySentinel.importChasedReference(cand, {
        libraryID: targetOpts.libraryID,
        collectionID: targetOpts.collectionID,
        targetCollectionMode: targetOpts.targetCollectionMode,
        inboxCollectionName: targetOpts.inboxCollectionName,
        via: "living-frontier",
        applyApa7Title: Boolean(state.frontierApplyApa7),
        attachOaPdf: Boolean(state.frontierAttachOaPdf),
        linkDcRelation: false,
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
          collectionName: res.collectionName || (targetOpts.targetCollectionMode === "root" ? "My Library" : state.scopeLabel || "My Library"),
        };
        state.frontierImportedByUid.set(cand.uid, rec);
        state.frontierSelectedUids.delete(cand.uid);
        if (res.itemKey && res.itemID) {
          state.itemIdByKey.set(String(res.itemKey), res.itemID);
        }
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

  async function importSelectedFrontierWorks() {
    const selected = state.frontierResults.filter(
      (c) => c && state.frontierSelectedUids.has(c.uid) && !c.existingItem && !state.frontierImportedByUid.has(c.uid)
    );
    if (!selected.length) return;
    state.frontierBatchImporting = true;
    let importedCount = 0;
    let pdfCount = 0;
    let lastDest = "_Frontier_Inbox";
    render();
    try {
      for (let i = 0; i < selected.length; i++) {
        state.statusMsg = "Batch-importing " + (i + 1) + " of " + selected.length + " into Zotero…";
        render();
        const rec = await importSingleFrontierWork(selected[i], true);
        if (rec) {
          importedCount += 1;
          if (rec.attachedPdf) pdfCount += 1;
          if (rec.collectionName) lastDest = rec.collectionName;
        }
      }
      state.statusMsg =
        "Imported " +
        importedCount +
        " frontier work(s) into " +
        lastDest +
        (pdfCount ? " (" + pdfCount + " Open-Access PDF" + (pdfCount === 1 ? "" : "s") + " attached)." : ".");
    } finally {
      state.frontierBatchImporting = false;
      state.frontierImportingUid = "";
      render();
    }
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
          sourceLabel: assetObj.sourceLabel || "Living Frontier",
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
    const title = cand.proposedApaTitle || cand.title || "Frontier Work";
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
      title: "Frontier Brief: " + title.slice(0, 64),
      fileName: "Frontier_" + uidSlug + ".md",
      ext: ".md",
      stageId: "l0",
      sourceLabel: "Living Frontier",
      content: lines.join("\n"),
      tags: ["#living-frontier"],
    };
  }

  function buildFrontierDigestShareAsset() {
    const dateISO = new Date().toISOString().slice(0, 10);
    const qLabel = String(state.frontierQuery || state.frontierCitesLabel || state.frontierReferencedByLabel || "Discovery").trim() || "Discovery";
    const slug = qLabel.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 28) || "Discovery";
    return {
      id: "frontier_digest_" + dateISO + "_" + slug,
      title: "Living Frontier Digest (" + qLabel.slice(0, 48) + ")",
      fileName: "Living_Frontier_Digest_" + dateISO + ".md",
      ext: ".md",
      stageId: "l0",
      sourceLabel: "Living Frontier",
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
      note.setNote("<h1>Living Literature Frontier Digest</h1><pre>" + escaped + "</pre>");
      note.addTag("#living-frontier");
      if (targetOpts.collectionID && typeof note.addToCollection === "function") {
        try { note.addToCollection(targetOpts.collectionID); } catch (_) {}
      }
      await note.saveTx();
      state.statusMsg = "Saved Living Frontier Digest as a Zotero Standalone Note.";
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

  function render() {
    closeZlsAvionicsPopover();
    const doc = document;
    const root = doc.getElementById("zls-root");
    if (!root) return;
    root.setAttribute("data-theme", state.theme);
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

    const titleEl = el(doc, "h2", "zls-title aa-zws-title aa-uhead-title", "Library Sentinel");
    brand.appendChild(titleEl);
    if (window.AporiaPipelineGuideZotero) {
      if (typeof window.AporiaPipelineGuideZotero.recordZoteroWorkspaceNav === "function") {
        const curTab = state.tab;
        window.AporiaPipelineGuideZotero.recordZoteroWorkspaceNav(doc, `tab:${curTab}`, () => {
          state.tab = curTab;
          render();
        });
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
        showWorkspaceRow: true,
      });
    }
    header.appendChild(brand);

    const right = el(doc, "div", "zls-row");
    const scopeCatalog = buildSentinelDestinationCatalog(false, true);
    const zForScope = getZotero();
    const defLibID = Number(state.libraryID) || ((zForScope && zForScope.Libraries && zForScope.Libraries.userLibraryID) || 1);
    const curScopeSel = state.scopeDestId
      || (state.collectionID ? ("lib:" + defLibID + "::col:" + state.collectionID) : ("lib:" + defLibID + "::root"));
    const resolvedScopeDest = scopeCatalog ? resolveSentinelDest(scopeCatalog, curScopeSel) : null;
    right.appendChild(el(doc, "span", "zls-frontier-kicker", "SCOPE:"));
    right.appendChild(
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
              runScan();
            },
          });
        },
        { scopeMode: true, title: "Choose Personal or Shared Zotero Library or nested collection to audit (3-Mode Browser)" }
      )
    );
    if (state.report && state.report.summary) {
      const hScore = Math.max(0, Math.min(100, Number(state.report.summary.healthScore) || 0));
      const hTone = hScore >= 85 ? "is-ok" : hScore >= 60 ? "is-warn" : "is-bad";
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
      gArc.setAttribute("stroke-dashoffset", (50.27 * (1 - hScore / 100)).toFixed(2));
      gSvg.appendChild(gArc);
      const gAng = Math.PI * (1 - hScore / 100);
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
      gCopy.appendChild(el(doc, "span", "zls-gauge-kicker", String(state.scopeLabel || "MY LIBRARY").toUpperCase()));
      gCopy.appendChild(el(doc, "span", "zls-gauge-val", hScore + "/100"));
      pod.appendChild(gCopy);
      right.appendChild(pod);
    }
    const scanBtn = el(doc, "button", "zls-btn is-primary", "Scan Library");
    scanBtn.addEventListener("click", runScan);
    right.appendChild(scanBtn);

    const demoBtn = el(doc, "button", "zls-btn" + (state.demoMode ? " is-active" : ""), state.demoMode ? "Exit Demo" : "Sample Audit");
    demoBtn.setAttribute("title", state.demoMode ? "Return to live Zotero library scan" : "Load read-only 6-item Sample Hygiene Audit (zero Zotero edits)");
    demoBtn.addEventListener("click", () => {
      if (state.demoMode) {
        state.demoMode = false;
        state.scopeLabel = "My Library";
        runScan();
      } else {
        loadSampleAuditDemo();
      }
    });
    right.appendChild(demoBtn);

    const buildHygieneMarkdownReport = () => {
      const rep = state.report || {};
      const sum = rep.summary || {};
      const dateStr = new Date().toISOString().slice(0, 10);
      const lines = [
        `# Library Sentinel Hygiene Audit — ${state.scopeLabel || "My Library"} (${dateStr})`,
        "",
        `- **Health Score:** ${sum.healthScore ?? 100}/100 (${sum.totalItems ?? 0} items scanned)`,
        `- **APA 7 Title Issues:** ${sum.apaCount || 0}`,
        `- **Preprint Upgrades:** ${sum.preprintCount || 0}`,
        `- **Missing PDFs:** ${sum.missingPdfCount || 0}`,
        `- **Duplicate Groups:** ${sum.duplicateGroupCount || 0}`,
        `- **Tag Case Collisions:** ${sum.tagCollisionCount || 0}`,
        `- **Opaque PDF Filenames:** ${sum.attachmentRenameCount || 0}`,
        "",
      ];
      if (Array.isArray(rep.apaIssues) && rep.apaIssues.length) {
        lines.push("## Proposed APA 7 Title Repairs", "");
        for (const it of rep.apaIssues.slice(0, 25)) {
          lines.push(`- \`${it.citekey || it.key || "item"}\`: "${it.title}" -> "${it.proposedTitle}"`);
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
    appendBtnSvg(
      copyReportBtn,
      ["M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2", "M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z"],
      "Copy Report"
    );
    copyReportBtn.setAttribute("title", "Copy Library Sentinel hygiene audit summary as Markdown");
    copyReportBtn.addEventListener("click", () => {
      try {
        const md = buildHygieneMarkdownReport();
        const pgzRef = typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null;
        const safeMd = pgzRef && typeof pgzRef.scrubZoteroText === "function" ? pgzRef.scrubZoteroText(md) : md;
        const ch = Components?.classes?.["@mozilla.org/widget/clipboardhelper;1"]?.getService(Components.interfaces.nsIClipboardHelper);
        if (ch) ch.copyString(safeMd);
        else if (navigator.clipboard?.writeText) navigator.clipboard.writeText(safeMd);
        state.statusMsg = "Copied Library Sentinel hygiene report as Markdown.";
        render();
      } catch (_) {}
    });
    right.appendChild(copyReportBtn);

    const hygDateISO = new Date().toISOString().slice(0, 10);
    const hygAssetId = "ext_sentinel_hygiene_" + hygDateISO;
    const isHygStaged = isZlsShareKitStaged(hygAssetId);
    const shareKitBtn = el(doc, "button", "zls-btn" + (isHygStaged ? " is-latched-emerald" : ""));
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
    right.appendChild(shareKitBtn);

    const openSentinelStudioGuide = () => {
      if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.openStudioGuideDialog === "function") {
        AporiaPipelineGuideZotero.openStudioGuideDialog(doc, "library-sentinel", {
          initialTab: state.tab || state.activeTab || "hygiene-overview",
          actions: [
            {
              label: "🧪 Load Sample Audit",
              accent: true,
              closeOnClick: true,
              onClick: () => loadSampleAuditDemo(),
            },
            {
              label: "↻ Scan Library",
              closeOnClick: true,
              onClick: () => runScan(),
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
          title: "Open Library Sentinel — 5-Tab Hygiene, Frontier & Citation Chaser Visual Guide",
          onClick: openSentinelStudioGuide,
        })
      : el(doc, "button", `aa-guide-icon-btn${state.showGuide ? " is-active" : ""}`, "?");
    if (typeof AporiaPipelineGuideZotero === "undefined" || !AporiaPipelineGuideZotero.createGuideIconButton) {
      guideBtn.setAttribute("title", "Open Library Sentinel — 5-Tab Visual Guide");
      guideBtn.addEventListener("click", openSentinelStudioGuide);
    }
    const brandRight = el(doc, "span", "zls-brand-right");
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
    if (brand.parentNode === header) header.removeChild(brand);
    headerTop.appendChild(brand);
    headerTop.appendChild(brandRight);
    header.appendChild(headerTop);
    header.appendChild(right);
    root.appendChild(header);

    if (state.statusMsg) {
      root.appendChild(el(doc, "div", "zls-sub", state.statusMsg));
    }

    if (state.showGuide) {
      const guideBox = el(doc, "div", "zls-card");
      guideBox.appendChild(el(doc, "strong", "", "Library Sentinel — 60-Second Hygiene & Citation Chaser Guide"));
      guideBox.appendChild(el(doc, "div", "zls-sub", "1. Offline Hygiene (APA 7 · Missing PDFs · Duplicates): Runs 100% locally. Preview before/after APA 7 sentence-case fixes (preserving acronyms, proper nouns, and colons) before applying."));
      guideBox.appendChild(el(doc, "div", "zls-sub", "2. Preprint Upgrades & Living Frontier: Opt-in DOI/title lookup on Crossref & OpenAlex to upgrade arXiv/bioRxiv/PsyArXiv/SSRN preprints non-destructively or generate a Markdown frontier checklist."));
      guideBox.appendChild(el(doc, "div", "zls-sub", "3. In-Reader Citation Chaser: Paste bibliography lines in the Citation Chaser tab — or select any reference string (12+ chars) inside Zotero's PDF Reader and right-click → Chase Cited Reference — to resolve DOIs, attach Open-Access PDFs, and link bidirectional dc:relation."));
      guideBox.appendChild(el(doc, "div", "zls-sub", "4. Tag Case-Collisions & PDF Filenames: Preview case-variant tag collisions (e.g. #llm vs #LLM) and opaque publisher PDF filenames before applying 1-click merges or standardized {{authorYear}} - {{title}}.pdf renames."));
      root.appendChild(guideBox);
    }

    const s = (state.report && state.report.summary) || { healthScore: 100, apaCount: 0, preprintCount: 0, missingPdfCount: 0, duplicateGroupCount: 0, tagCollisionCount: 0, attachmentRenameCount: 0 };
    const core = window.LibrarySentinelCore;

    if (state.tab === "frontier" && core && typeof core.summarizeFrontierTelemetry === "function") {
      const tel = core.summarizeFrontierTelemetry(state.frontierResults || []);
      const bezelCard = el(doc, "div", "zls-annun-bezel");
      const annunHead = el(doc, "div", "zls-annun-head");
      annunHead.appendChild(el(doc, "span", "zls-annun-kicker", "LIVING FRONTIER TELEMETRY DECK · CLICK ANY LENS TO FILTER RESULTS ($0.00)"));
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

      const lensSpecs = [
        { id: "all", kicker: "LOADED CORPUS", val: tel.total + " WORK" + (tel.total === 1 ? "" : "S"), tone: tel.total > 0 ? "is-cyan" : "" },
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
    } else if (state.tab === "chaser") {
      if (String(state.chaserText || "").trim() && !state.chaserQueue.length) {
        rebuildChaserQueueOffline();
      }
      const qTotal = state.chaserQueue.length;
      const qOwned = state.chaserQueue.filter((e) => Boolean(e.existingItem || (e.verifiedCandidate && e.verifiedCandidate.existingItem) || state.chaserImportedById.has(e.id))).length;
      const qVerified = state.chaserQueue.filter((e) => Boolean(e.verifiedCandidate && !e.existingItem && !e.verifiedCandidate.existingItem && !state.chaserImportedById.has(e.id))).length;
      const bezelCard = el(doc, "div", "zls-annun-bezel");
      const annunHead = el(doc, "div", "zls-annun-head");
      annunHead.appendChild(el(doc, "span", "zls-annun-kicker", "CITATION & BIBLIOGRAPHY CHASER TELEMETRY · $0.00 OFFLINE LIBRARY MATCHER"));
      annunHead.appendChild(el(doc, "span", "zls-annun-readout", qTotal + " PARSED · " + qOwned + " IN LIBRARY · " + qVerified + " VERIFIED"));
      bezelCard.appendChild(annunHead);
      root.appendChild(bezelCard);
    } else {
      // 6-Lamp Avionics Hygiene Telemetry Annunciator Bezel (1:1 parity with Obsidian LibrarySentinelSidebarView)
      const bezelCard = el(doc, "div", "zls-annun-bezel");
      const annunHead = el(doc, "div", "zls-annun-head");
      annunHead.appendChild(el(doc, "span", "zls-annun-kicker", "HYGIENE TELEMETRY ANNUNCIATOR · " + String(state.scopeLabel || "MY LIBRARY").toUpperCase()));
      const lampSpecs = [
        { id: "apa", kicker: "APA 7 TITLES", count: s.apaCount || 0, okTxt: "CLEAN", warnTxt: (s.apaCount || 0) + " FIX" + ((s.apaCount || 0) === 1 ? "" : "ES") },
        { id: "preprints", kicker: "PREPRINTS", count: s.preprintCount || 0, okTxt: "PUBLISHED", warnTxt: (s.preprintCount || 0) + " PREPRINT" + ((s.preprintCount || 0) === 1 ? "" : "S") },
        { id: "missing-pdf", kicker: "FULL TEXT PDF", count: s.missingPdfCount || 0, okTxt: "ATTACHED", warnTxt: (s.missingPdfCount || 0) + " MISSING" },
        { id: "duplicates", kicker: "DUPLICATES", count: s.duplicateGroupCount || 0, okTxt: "0 DUPES", warnTxt: (s.duplicateGroupCount || 0) + " GROUP" + ((s.duplicateGroupCount || 0) === 1 ? "" : "S") },
        { id: "tags", kicker: "TAG CASE", count: s.tagCollisionCount || 0, okTxt: "UNIFIED", warnTxt: (s.tagCollisionCount || 0) + " COLLISION" + ((s.tagCollisionCount || 0) === 1 ? "" : "S") },
        { id: "filenames", kicker: "PDF FILENAMES", count: s.attachmentRenameCount || 0, okTxt: "CLEAN", warnTxt: (s.attachmentRenameCount || 0) + " OPAQUE" },
      ];
      const cleanLampCount = lampSpecs.filter((l) => l.count === 0).length;
      const meterRight = el(doc, "div", "zls-annun-meter-wrap");
      const segTrack = el(doc, "div", "zls-annun-segs");
      for (let si = 0; si < lampSpecs.length; si++) {
        segTrack.appendChild(el(doc, "span", "zls-annun-seg " + (lampSpecs[si].count === 0 ? "is-ok" : "is-warn")));
      }
      meterRight.appendChild(segTrack);
      meterRight.appendChild(el(doc, "span", "zls-annun-readout", cleanLampCount + "/6 CLEAN · " + (s.healthScore ?? 100) + "/100"));
      annunHead.appendChild(meterRight);
      bezelCard.appendChild(annunHead);

      const lampGrid = el(doc, "div", "zls-annun-grid");
      for (let li = 0; li < lampSpecs.length; li++) {
        const lp = lampSpecs[li];
        const tone = lp.count === 0 ? "is-ok" : "is-warn";
        const lampBtn = el(doc, "button", "zls-annun-lamp " + tone + (state.tab === lp.id ? " is-selected" : ""));
        lampBtn.setAttribute("type", "button");
        lampBtn.setAttribute("title", "Click to inspect " + lp.kicker);
        const lTop = el(doc, "div", "zls-annun-lamp-top");
        lTop.appendChild(el(doc, "span", "zls-annun-led " + tone));
        lTop.appendChild(el(doc, "span", "zls-annun-lamp-kicker", lp.kicker));
        lampBtn.appendChild(lTop);
        lampBtn.appendChild(el(doc, "div", "zls-annun-lamp-val", lp.count === 0 ? lp.okTxt : lp.warnTxt));
        lampBtn.addEventListener("click", () => {
          state.tab = lp.id;
          render();
        });
        lampGrid.appendChild(lampBtn);
      }
      bezelCard.appendChild(lampGrid);
      root.appendChild(bezelCard);
    }

    const tabs = el(doc, "div", "zls-tabs is-channel-bar");
    const hygTabDefs = [
      ["apa", "APA 7 Titles (" + s.apaCount + ")"],
      ["preprints", "Preprints (" + s.preprintCount + ")"],
      ["missing-pdf", "Missing PDFs (" + s.missingPdfCount + ")"],
      ["duplicates", "Duplicates (" + s.duplicateGroupCount + ")"],
      ["tags", "Tag Collisions (" + (s.tagCollisionCount || 0) + ")"],
      ["filenames", "PDF Filenames (" + (s.attachmentRenameCount || 0) + ")"],
    ];
    for (let i = 0; i < hygTabDefs.length; i++) {
      const id = hygTabDefs[i][0];
      const isAct = state.tab === id;
      const tb = el(
        doc,
        "button",
        "zls-channel-tab" + (isAct ? " is-active" : ""),
        hygTabDefs[i][1]
      );
      tb.setAttribute("type", "button");
      tb.setAttribute("aria-pressed", isAct ? "true" : "false");
      tb.addEventListener("click", () => { state.tab = id; render(); });
      tabs.appendChild(tb);
    }
    const discCluster = el(doc, "div", "zls-discovery-cluster");
    const discDefs = [
      ["frontier", "🧭 Living Frontier" + (state.frontierResults.length ? (" (" + state.frontierResults.length + ")") : "")],
      ["chaser", "🔎 Citation Chaser" + (state.chaserQueue.length ? (" (" + state.chaserQueue.length + ")") : "")],
    ];
    for (let di = 0; di < discDefs.length; di++) {
      const did = discDefs[di][0];
      const isDiscAct = state.tab === did;
      const dtb = el(
        doc,
        "button",
        "zls-channel-tab is-discovery" + (isDiscAct ? " is-active" : ""),
        discDefs[di][1]
      );
      dtb.setAttribute("type", "button");
      dtb.setAttribute("aria-pressed", isDiscAct ? "true" : "false");
      dtb.addEventListener("click", () => { state.tab = did; render(); });
      discCluster.appendChild(dtb);
    }
    tabs.appendChild(discCluster);
    root.appendChild(tabs);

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

    const list = el(doc, "div", "zls-list");
    if (state.tab === "chaser") {
      const z = getZotero();
      const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
      const hasTriage = Boolean(z && z.TaxonomyTriage && z.TaxonomyTriage.api);
      const selectedSeed = sentApi && typeof sentApi.getSelectedZoteroSeedItem === "function"
        ? sentApi.getSelectedZoteroSeedItem()
        : null;
      const chaserCatalog = buildSentinelDestinationCatalog(true, false);
      const chaserDest = resolveSentinelDest(
        chaserCatalog,
        state.chaserDestId || state.frontierDestId || (state.collectionID ? "active" : "inbox")
      );
      if (chaserDest && !state.chaserDestId) state.chaserDestId = chaserDest.destId;

      if (String(state.chaserText || "").trim() && !state.chaserQueue.length) {
        rebuildChaserQueueOffline();
      }
      const unverifiedNewCount = state.chaserQueue.filter(
        (e) => !e.verifiedCandidate && !e.existingItem && !state.chaserImportedById.has(e.id)
      ).length;
      const verifiedNewCount = state.chaserQueue.filter(
        (e) => e.verifiedCandidate && !e.existingItem && !e.verifiedCandidate.existingItem && !state.chaserImportedById.has(e.id)
      ).length;

      const card = el(doc, "div", "zls-card");
      card.appendChild(
        el(
          doc,
          "div",
          "zls-sub",
          "Paste 1–25 numbered, APA/Chicago, or DOI bibliography lines — or highlight references inside Zotero's PDF Reader and right-click → Chase Cited Reference(s). Owned papers match offline ($0.00) before any API lookup."
        )
      );

      // Intake Destination + Avionics LED Rockers + Citing Paper Link Chip
      const intakeBar = el(doc, "div", "zls-rocker-bar");
      intakeBar.appendChild(el(doc, "span", "zls-frontier-kicker", "IMPORT TO:"));
      intakeBar.appendChild(
        renderZlsDestinationTriggerButton(doc, chaserDest, () => {
          openSentinelDestinationPickerModal({
            heading: "Citation Chaser — Select Zotero Destination",
            includeInbox: true,
            currentSelection: state.chaserDestId || (chaserDest && chaserDest.destId) || "",
            onPick: (picked) => {
              state.chaserDestId = picked.destId;
              state.frontierDestId = picked.destId;
              render();
            },
          });
        })
      );
      makeZlsRockerInto(
        intakeBar,
        "Attach OA PDF",
        Boolean(state.chaserAttachOaPdf),
        "Resolve & attach Open-Access PDFs via OpenAlex + Unpaywall on import",
        () => { state.chaserAttachOaPdf = !state.chaserAttachOaPdf; render(); }
      );
      makeZlsRockerInto(
        intakeBar,
        "APA 7 Title",
        Boolean(state.chaserApplyApa7),
        "Auto-clean chased titles to APA 7 sentence case on import",
        () => { state.chaserApplyApa7 = !state.chaserApplyApa7; render(); }
      );
      makeZlsRockerInto(
        intakeBar,
        "Link Citing Paper (dc:relation)",
        Boolean(state.chaserLinkDcRelation),
        "Link imported references bidirectionally to the citing paper via Zotero dc:relation",
        () => { state.chaserLinkDcRelation = !state.chaserLinkDcRelation; render(); }
      );

      if (state.chaserCitingItemID) {
        const cChip = el(
          doc,
          "button",
          "zls-frontier-cites-chip",
          "📎 Citing: " + String(state.chaserCitingTitle || state.chaserCitingItemKey || "Item").slice(0, 28) + " ✕"
        );
        cChip.setAttribute("type", "button");
        cChip.setAttribute("title", "Clear citing paper link");
        cChip.addEventListener("click", () => {
          state.chaserCitingItemID = null;
          state.chaserCitingItemKey = "";
          state.chaserCitingTitle = "";
          render();
        });
        intakeBar.appendChild(cChip);
      } else if (selectedSeed && selectedSeed.itemID) {
        const useSeedBtn = el(
          doc,
          "button",
          "zls-frontier-seed-pill",
          "📎 Use Citing Paper: " + selectedSeed.label
        );
        useSeedBtn.setAttribute("type", "button");
        useSeedBtn.setAttribute("title", "Link imported references to \"" + selectedSeed.title + "\" via Zotero dc:relation");
        useSeedBtn.addEventListener("click", () => {
          state.chaserCitingItemID = selectedSeed.itemID;
          state.chaserCitingItemKey = selectedSeed.key || "";
          state.chaserCitingTitle = selectedSeed.title || selectedSeed.label;
          render();
        });
        intakeBar.appendChild(useSeedBtn);
      }
      card.appendChild(intakeBar);

      const ta = el(doc, "textarea", "zls-input zls-textarea");
      ta.setAttribute("rows", "5");
      ta.setAttribute(
        "placeholder",
        "1. Locher, P., Krupinski, E. A., & Schaefer, A. (2015). Art and authenticity: Behavioral and eye-movement analyses. Psychology of Aesthetics, Creativity, and the Arts, 9(4), 356–367. doi:10.1037/aca0000026\n2. Newman, G. E., & Bloom, P. (2012). Art and authenticity: The importance of originals in judgments of value..."
      );
      ta.value = state.chaserText;
      ta.addEventListener("input", () => {
        state.chaserText = ta.value;
        rebuildChaserQueueOffline();
      });
      card.appendChild(ta);

      const actRow = el(doc, "div", "zls-row");
      const parseBtn = el(doc, "button", "zls-btn", "Parse Bibliography ($0.00)");
      parseBtn.addEventListener("click", () => {
        rebuildChaserQueueOffline();
        render();
      });
      actRow.appendChild(parseBtn);

      if (state.chaserBatchVerifying) {
        const stopBtn = el(
          doc,
          "button",
          "zls-btn is-active",
          "✕ Stop (" + state.chaserBatchDone + "/" + state.chaserBatchTotal + ")"
        );
        stopBtn.addEventListener("click", () => { state.chaserBatchCancel = true; });
        actRow.appendChild(stopBtn);
      } else {
        const verAllLabel = unverifiedNewCount > 0
          ? ("Verify All New (" + unverifiedNewCount + ")")
          : state.chaserQueue.length > 0
          ? ("Re-Verify All (" + state.chaserQueue.length + ")")
          : "Verify via Crossref / OpenAlex";
        const verAllBtn = el(doc, "button", "zls-btn is-primary", verAllLabel);
        verAllBtn.addEventListener("click", async () => {
          rebuildChaserQueueOffline();
          if (!state.chaserQueue.length) {
            state.chaserError = "Paste one or more bibliography lines or DOIs first (or click 🧪 Sample Bibliography).";
            render();
            return;
          }
          state.chaserError = "";
          const targets = unverifiedNewCount > 0
            ? state.chaserQueue.filter((e) => !e.verifiedCandidate && !e.existingItem && !state.chaserImportedById.has(e.id))
            : state.chaserQueue.slice();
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
          } finally {
            state.chaserBatchVerifying = false;
            state.chaserBatchCancel = false;
            render();
          }
        });
        actRow.appendChild(verAllBtn);
      }

      if (verifiedNewCount > 0) {
        const impAllBtn = el(
          doc,
          "button",
          "zls-btn is-primary",
          state.chaserBatchImporting ? "Importing…" : ("+ Import All Verified (" + verifiedNewCount + ")")
        );
        impAllBtn.disabled = state.chaserBatchImporting || state.chaserBatchVerifying;
        impAllBtn.addEventListener("click", async () => {
          const targets = state.chaserQueue.filter(
            (e) => e.verifiedCandidate && !e.existingItem && !e.verifiedCandidate.existingItem && !state.chaserImportedById.has(e.id)
          );
          if (!targets.length) return;
          state.chaserBatchImporting = true;
          render();
          let count = 0;
          let pdfs = 0;
          let rels = 0;
          let destName = "_Frontier_Inbox";
          try {
            for (let ti = 0; ti < targets.length; ti++) {
              const rec = await importSingleZlsChaserEntry(targets[ti], true);
              if (rec) {
                count++;
                if (rec.attachedPdf) pdfs++;
                if (rec.linkedRelation) rels++;
                if (rec.collectionName) destName = rec.collectionName;
              }
            }
            state.statusMsg =
              "Imported " +
              count +
              " chased reference(s) into " +
              destName +
              (pdfs ? (" · " + pdfs + " OA PDF") : "") +
              (rels ? (" · " + rels + " dc:relation linked") : "") +
              ".";
          } finally {
            state.chaserBatchImporting = false;
            render();
          }
        });
        actRow.appendChild(impAllBtn);
      }

      const sampleBtn = el(doc, "button", "zls-btn", "🧪 Sample Bibliography");
      sampleBtn.setAttribute("title", "Load a 3-reference mixed bibliography block to test instant $0.00 offline parsing & verification");
      sampleBtn.addEventListener("click", () => {
        state.chaserText = [
          "1. Newman, G. E., & Bloom, P. (2012). Art and authenticity: The importance of originals in judgments of value. Journal of Experimental Psychology: General, 141(3), 558–569. https://doi.org/10.1037/a0026035",
          "2. Locher, P., Krupinski, E. A., & Schaefer, A. (2015). Art and authenticity: Behavioral and eye-movement analyses. Psychology of Aesthetics, Creativity, and the Arts, 9(4), 356–367. doi:10.1037/aca0000026",
          "3. Benjamin, W. (1935). The Work of Art in the Age of Mechanical Reproduction.",
        ].join("\n");
        state.chaserError = "";
        rebuildChaserQueueOffline();
        render();
      });
      actRow.appendChild(sampleBtn);

      if (state.chaserText || state.chaserQueue.length) {
        const clrBtn = el(doc, "button", "zls-btn", "Clear");
        clrBtn.addEventListener("click", () => {
          state.chaserText = "";
          state.chaserQueue = [];
          state.chaserError = "";
          render();
        });
        actRow.appendChild(clrBtn);
      }
      card.appendChild(actRow);
      if (state.chaserError) {
        card.appendChild(el(doc, "div", "zls-diff-old", state.chaserError));
      }
      list.appendChild(card);

      for (let qi = 0; qi < state.chaserQueue.length; qi++) {
        const entry = state.chaserQueue[qi];
        const cand = entry.verifiedCandidate || null;
        const importedRec = state.chaserImportedById.get(entry.id) || null;
        const existingRec = (cand && cand.existingItem) || entry.existingItem || null;
        const isOwned = Boolean(importedRec || existingRec);
        const isVerifying = state.chaserVerifyingId === entry.id || entry.verifyStatus === "verifying";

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
        const headRow = el(doc, "div", "zls-frontier-telemetry-strip");
        headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-journal", "#" + (qi + 1)));

        if (importedRec) {
          headRow.appendChild(
            el(
              doc,
              "span",
              "zls-frontier-stamp is-owned",
              "✓ IMPORTED → " +
                (importedRec.collectionName || "Zotero") +
                (importedRec.attachedPdf ? " · PDF" : "") +
                (importedRec.linkedRelation ? " · LINKED" : "")
            )
          );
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

        if (cand) {
          headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
          headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-oa", "✓ VERIFIED (" + String(cand.source || "API").toUpperCase() + ")"));
          if (cand.oaPdfUrl) {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-oa", "OA PDF READY"));
          }
          if (cand.citedByCount > 0) {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-cites", "★ " + cand.citedByCount + " CITES"));
          }
          if (state.chaserApplyApa7 && cand.titleChanged) {
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
            headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg is-apa", "APA 7 CLEANED"));
          }
        } else {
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
        cCard.appendChild(headRow);

        if (cand) {
          const dispTitle = state.chaserApplyApa7 ? (cand.proposedApaTitle || cand.title) : cand.title;
          cCard.appendChild(el(doc, "div", "zls-frontier-title", dispTitle || "(Untitled work)"));
          const byline = [
            cand.authorsLabel || formatCandidateCreators(cand.creators),
            cand.year,
            cand.publicationTitle || cand.venue,
            formatVolIssuePagesZls(cand.volume, cand.issue, cand.pages),
            cand.doi ? ("doi:" + cand.doi) : "",
          ].filter(Boolean).join(" · ");
          if (byline) cCard.appendChild(el(doc, "div", "zls-sub zls-frontier-meta", byline));
          if (state.chaserExpandedAbstracts.has(entry.id) && cand.abstractText) {
            cCard.appendChild(el(doc, "div", "zls-frontier-abstract", cand.abstractText));
          }
        } else {
          cCard.appendChild(el(doc, "div", "zls-frontier-title", entry.titleQuery || entry.cleaned || "Unparsed reference"));
          if (entry.titleQuery && entry.cleaned && entry.titleQuery !== entry.cleaned) {
            cCard.appendChild(el(doc, "div", "zls-sub zls-frontier-meta", entry.cleaned));
          }
        }

        const cActs = el(doc, "div", "zls-row zls-frontier-acts");
        if (!isOwned && cand) {
          const isImp = state.chaserImportingId === entry.id;
          const impBtn = el(doc, "button", "zls-btn is-primary", isImp ? "Importing…" : "+ Import to Zotero");
          impBtn.disabled = isImp || state.chaserBatchImporting;
          impBtn.addEventListener("click", () => importSingleZlsChaserEntry(entry, false));
          cActs.appendChild(impBtn);
        } else if (isOwned) {
          const resolvedItemID = (importedRec && importedRec.itemID) || getItemId(existingRec);
          const hasPdfReady = Boolean((importedRec && importedRec.attachedPdf) || (existingRec && existingRec.hasPdf));
          if (resolvedItemID) {
            const selBtn = el(doc, "button", "zls-btn is-primary", "Select in Zotero");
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
              triBtn.addEventListener("click", () => sentApi.openItemInTaxonomyTriage(resolvedItemID));
              cActs.appendChild(triBtn);
            }
          }
        }

        const verOneBtn = el(
          doc,
          "button",
          "zls-btn" + (!cand && !isOwned ? " is-primary" : ""),
          isVerifying ? "Verifying…" : (cand ? "↻ Re-Verify" : "Verify")
        );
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

        if (cand && cand.abstractText) {
          const isOpen = state.chaserExpandedAbstracts.has(entry.id);
          const absBtn = el(doc, "button", "zls-btn", isOpen ? "▴ Hide Abstract" : "▾ Abstract");
          absBtn.addEventListener("click", () => {
            if (isOpen) state.chaserExpandedAbstracts.delete(entry.id);
            else state.chaserExpandedAbstracts.add(entry.id);
            render();
          });
          cActs.appendChild(absBtn);
        }

        if (cand && cand.openAlexId) {
          const shortLbl = ((cand.authorsLabel || "").split(",")[0] || (cand.title || "").slice(0, 20)) + (cand.year ? (" (" + cand.year + ")") : "");
          if (cand.citedByCount > 0) {
            const fwB = el(doc, "button", "zls-btn", "🔗 Cited By (" + cand.citedByCount + ")");
            fwB.addEventListener("click", () => {
              state.tab = "frontier";
              state.frontierCitesWorkId = cand.openAlexId;
              state.frontierCitesLabel = shortLbl;
              state.frontierReferencedByWorkId = "";
              state.frontierQuery = "";
              state.frontierDays = 0;
              runFrontierLookup();
            });
            cActs.appendChild(fwB);
          }
          const bwB = el(doc, "button", "zls-btn", "📚 References");
          bwB.addEventListener("click", () => {
            state.tab = "frontier";
            state.frontierReferencedByWorkId = cand.openAlexId;
            state.frontierReferencedByLabel = shortLbl;
            state.frontierCitesWorkId = "";
            state.frontierQuery = "";
            state.frontierDays = 0;
            runFrontierLookup();
          });
          cActs.appendChild(bwB);
        }

        const activeDoi = (cand && cand.doi) || entry.doi || "";
        if (activeDoi) {
          const cpDoi = el(doc, "button", "zls-btn", "Copy DOI");
          cpDoi.addEventListener("click", () => {
            copyStringSafeZls(activeDoi);
            state.statusMsg = "Copied DOI: " + activeDoi;
            render();
          });
          cActs.appendChild(cpDoi);
        }

        cCard.appendChild(cActs);
        list.appendChild(cCard);
      }

      root.appendChild(list);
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
      const z = getZotero();
      const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
      const studySeedInfo = sentApi && typeof sentApi.getActiveStudyFrontierSeeds === "function"
        ? sentApi.getActiveStudyFrontierSeeds()
        : { studyName: "", seeds: [] };
      const selectedSeedItem = sentApi && typeof sentApi.getSelectedZoteroSeedItem === "function"
        ? sentApi.getSelectedZoteroSeedItem()
        : null;
      const destCatalog = buildSentinelDestinationCatalog(true, false);
      const resolvedFrontierDest = resolveSentinelDest(destCatalog, state.frontierDestId || state.frontierTargetMode || "inbox");
      if (resolvedFrontierDest && !state.frontierDestId) {
        state.frontierDestId = resolvedFrontierDest.destId;
      }
      const hasTriage = Boolean(z && z.TaxonomyTriage && z.TaxonomyTriage.api);

      const ctrlCard = el(doc, "div", "zls-card zls-frontier-ctrl");
      const topNote = el(doc, "div", "zls-frontier-head-row");
      topNote.appendChild(
        el(
          doc,
          "div",
          "zls-sub",
          "Opt-in OpenAlex discovery & bidirectional snowballing — preview reconstructed abstracts, filter repository spam, and import straight into Personal or Shared _Frontier_Inbox collections with Open-Access PDFs and APA 7 sentence-case titles."
        )
      );
      ctrlCard.appendChild(topNote);

      // 1. Active Study Objective Seeds & Bidirectional Paper Snowballing
      if ((studySeedInfo.seeds && studySeedInfo.seeds.length) || selectedSeedItem || state.frontierCitesWorkId || state.frontierReferencedByWorkId) {
        const seedRow = el(doc, "div", "zls-frontier-seed-row");
        if (studySeedInfo.seeds && studySeedInfo.seeds.length) {
          seedRow.appendChild(el(doc, "span", "zls-frontier-kicker", "STUDY SEEDS:"));
          for (let si = 0; si < studySeedInfo.seeds.length; si++) {
            const sd = studySeedInfo.seeds[si];
            const isSeedActive = String(state.frontierQuery || "").trim().toLowerCase() === sd.query.toLowerCase();
            const sBtn = el(doc, "button", "zls-frontier-seed-pill" + (isSeedActive ? " is-active" : ""), "🎯 " + sd.label);
            sBtn.setAttribute("type", "button");
            sBtn.setAttribute("title", "Query OpenAlex for study objective: " + sd.query);
            sBtn.addEventListener("click", () => {
              state.frontierQuery = sd.query;
              state.frontierStudyTag = sd.studyTag || "";
              state.frontierCitesWorkId = "";
              state.frontierReferencedByWorkId = "";
              runFrontierLookup();
            });
            seedRow.appendChild(sBtn);
          }
        }
        if (selectedSeedItem) {
          seedRow.appendChild(el(doc, "span", "zls-frontier-kicker", "SNOWBALL:"));
          const fwBtn = el(doc, "button", "zls-frontier-seed-pill is-forward", "🔗 Cited By: " + selectedSeedItem.label);
          fwBtn.setAttribute("type", "button");
          fwBtn.setAttribute("title", "Forward Snowball — find newer OpenAlex works citing \"" + selectedSeedItem.title + "\"");
          fwBtn.addEventListener("click", () => runFrontierSnowballFromSeed(selectedSeedItem, "cites"));
          seedRow.appendChild(fwBtn);

          const bwBtn = el(doc, "button", "zls-frontier-seed-pill is-backward", "📚 References: " + selectedSeedItem.label);
          bwBtn.setAttribute("type", "button");
          bwBtn.setAttribute("title", "Backward Snowball — inspect foundational works cited by \"" + selectedSeedItem.title + "\"");
          bwBtn.addEventListener("click", () => runFrontierSnowballFromSeed(selectedSeedItem, "references"));
          seedRow.appendChild(bwBtn);
        }
        if (state.frontierCitesWorkId) {
          const activeCiteChip = el(
            doc,
            "button",
            "zls-frontier-cites-chip",
            "🔗 Citing: " + (state.frontierCitesLabel || state.frontierCitesWorkId) + " ✕"
          );
          activeCiteChip.setAttribute("type", "button");
          activeCiteChip.setAttribute("title", "Click to clear forward Cited-By filter");
          activeCiteChip.addEventListener("click", () => {
            state.frontierCitesWorkId = "";
            state.frontierCitesLabel = "";
            if (String(state.frontierQuery || "").trim()) runFrontierLookup();
            else render();
          });
          seedRow.appendChild(activeCiteChip);
        }
        if (state.frontierReferencedByWorkId) {
          const activeRefChip = el(
            doc,
            "button",
            "zls-frontier-cites-chip is-backward-chip",
            "📚 Referenced by: " + (state.frontierReferencedByLabel || state.frontierReferencedByWorkId) + " ✕"
          );
          activeRefChip.setAttribute("type", "button");
          activeRefChip.setAttribute("title", "Click to clear backward References filter");
          activeRefChip.addEventListener("click", () => {
            state.frontierReferencedByWorkId = "";
            state.frontierReferencedByLabel = "";
            if (state.frontierDays === 0) state.frontierDays = 30;
            if (String(state.frontierQuery || "").trim()) runFrontierLookup();
            else render();
          });
          seedRow.appendChild(activeRefChip);
        }
        ctrlCard.appendChild(seedRow);
      }

      // 2. Main Search Input + Avionics Window & Sort Popovers (Zero native <select>)
      const qRow = el(doc, "div", "zls-row zls-frontier-query-row");
      const inp = el(doc, "input", "zls-input");
      inp.setAttribute(
        "placeholder",
        state.frontierCitesWorkId
          ? "Optional keyword filter within citing papers…"
          : state.frontierReferencedByWorkId
          ? "Optional keyword filter within referenced works…"
          : "Topic or keywords, e.g., NFT authenticity OR digital provenance"
      );
      inp.value = state.frontierQuery;
      inp.addEventListener("input", () => { state.frontierQuery = inp.value; });
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          runFrontierLookup();
        }
      });
      qRow.appendChild(inp);

      qRow.appendChild(
        createZlsAvionicsSelect(doc, {
          kicker: "⏱ WINDOW",
          heading: "Publication Time Window",
          title: "Publication date window",
          value: String(state.frontierReferencedByWorkId ? 0 : Number(state.frontierDays)),
          options: [
            { value: "14", label: "Last 14 days", desc: "Ultra-recent preprints & journal releases" },
            { value: "30", label: "Last 30 days", desc: "Monthly rolling frontier watch" },
            { value: "90", label: "Last 90 days", desc: "Quarterly literature sweep" },
            { value: "365", label: "Last 1 year", desc: "Annual horizon & forward citations" },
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

      qRow.appendChild(
        createZlsAvionicsSelect(doc, {
          kicker: "⇅ SORT",
          heading: "OpenAlex Ranking Order",
          title: "OpenAlex result sort order",
          value: state.frontierSort || "date",
          options: [
            { value: "date", label: "Newest First", desc: "Sort by publication_date descending" },
            { value: "cited", label: "Most Cited", desc: "Sort by total OpenAlex cited_by_count" },
            { value: "relevance", label: "Relevance", desc: "OpenAlex lexical & concept relevance score" },
          ],
          onChange: (val) => {
            state.frontierSort = val || "date";
            if (state.frontierResults.length || state.frontierCitesWorkId || state.frontierReferencedByWorkId) {
              runFrontierLookup();
            } else {
              render();
            }
          },
        })
      );

      const go = el(doc, "button", "zls-btn is-primary", state.frontierLoading ? "Searching…" : "Fetch Frontier");
      go.disabled = state.frontierLoading;
      go.addEventListener("click", runFrontierLookup);
      qRow.appendChild(go);
      ctrlCard.appendChild(qRow);

      // 3. 3-Mode Import Destination + 4 Avionics LED Rocker Switches (Zero raw checkboxes)
      const filterRow = el(doc, "div", "zls-rocker-bar zls-frontier-filter-row");
      filterRow.appendChild(el(doc, "span", "zls-frontier-kicker", "IMPORT TO:"));
      filterRow.appendChild(
        renderZlsDestinationTriggerButton(doc, resolvedFrontierDest, () => {
          openSentinelDestinationPickerModal({
            heading: "Import Frontier Works Into Zotero",
            includeInbox: true,
            currentSelection: state.frontierDestId || (resolvedFrontierDest && resolvedFrontierDest.destId) || "",
            onPick: (picked) => {
              state.frontierDestId = picked.destId;
              state.chaserDestId = picked.destId;
              state.frontierTargetMode = picked.kind === "inbox" ? "inbox" : picked.kind === "root" ? "root" : ("col:" + picked.collectionId);
              render();
            },
          });
        })
      );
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
        "Open-Access Only",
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
        "Attach OA PDF",
        Boolean(state.frontierAttachOaPdf),
        "Download & attach Open-Access PDFs (OpenAlex + Unpaywall fallback) on Zotero import",
        () => { state.frontierAttachOaPdf = !state.frontierAttachOaPdf; render(); }
      );
      makeZlsRockerInto(
        filterRow,
        "APA 7 Title",
        Boolean(state.frontierApplyApa7),
        "Auto-clean imported titles to APA 7 sentence case while preserving proper nouns & acronyms",
        () => { state.frontierApplyApa7 = !state.frontierApplyApa7; render(); }
      );
      ctrlCard.appendChild(filterRow);

      const visibleResults = core && typeof core.filterFrontierResultsByLens === "function"
        ? core.filterFrontierResultsByLens(state.frontierResults || [], state.frontierLens || "all", state.frontierLocalFilter || "")
        : (state.frontierResults || []);

      if (state.frontierResults.length > 0) {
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

        const importableUids = visibleResults
          .filter((c) => c && !c.existingItem && !state.frontierImportedByUid.has(c.uid))
          .map((c) => c.uid);
        const selCount = importableUids.filter((u) => state.frontierSelectedUids.has(u)).length;

        const actRow = el(doc, "div", "zls-row");
        if (importableUids.length > 0) {
          const allSel = selCount === importableUids.length && selCount > 0;
          const toggleAllBtn = el(doc, "button", "zls-btn", allSel ? "Clear Selection" : ("Select All New (" + importableUids.length + ")"));
          toggleAllBtn.addEventListener("click", () => {
            state.frontierSelectedUids = allSel ? new Set() : new Set(importableUids);
            render();
          });
          actRow.appendChild(toggleAllBtn);

          const batchImpBtn = el(
            doc,
            "button",
            "zls-btn is-primary",
            state.frontierBatchImporting ? "Importing…" : ("+ Import Selected (" + selCount + ")")
          );
          batchImpBtn.disabled = selCount === 0 || state.frontierBatchImporting;
          batchImpBtn.addEventListener("click", importSelectedFrontierWorks);
          actRow.appendChild(batchImpBtn);
        }

        const cpBtn = el(doc, "button", "zls-btn", "Copy Digest (.md)");
        cpBtn.addEventListener("click", () => {
          copyStringSafeZls(state.frontierMd);
          state.statusMsg = "Copied Frontier Digest Markdown.";
          render();
        });
        actRow.appendChild(cpBtn);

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
            ? "Frontier Digest staged in 🛒 Share Kit — click again to unload"
            : "Stage privacy-scrubbed Living Frontier Digest (.md) in Colleague Share Kit Cart"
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
      }
      list.appendChild(ctrlCard);

      // 4. Interactive Candidate Cards
      for (let i = 0; i < visibleResults.length; i++) {
        const cand = visibleResults[i];
        if (!cand) continue;
        const importedRec = state.frontierImportedByUid.get(cand.uid) || null;
        const existingRec = cand.existingItem || null;
        const isOwned = Boolean(importedRec || existingRec);
        const isChecked = state.frontierSelectedUids.has(cand.uid);
        const isAbsOpen = state.frontierExpandedAbstracts.has(cand.uid);
        const displayTitle = state.frontierApplyApa7 ? (cand.proposedApaTitle || cand.title) : cand.title;

        const tierCls = cand.isJournalArticle
          ? (cand.oaPdfUrl ? " is-tier-oa-journal" : " is-tier-journal")
          : " is-tier-repo";
        const cCard = el(doc, "div", "zls-card zls-frontier-card" + tierCls + (isOwned ? " is-owned" : ""));
        const headRow = el(doc, "div", "zls-frontier-telemetry-strip");

        if (!isOwned) {
          const cb = el(doc, "input", "zls-frontier-cb");
          cb.setAttribute("type", "checkbox");
          cb.checked = isChecked;
          cb.setAttribute("title", "Select for batch Zotero import");
          cb.addEventListener("change", () => {
            if (cb.checked) state.frontierSelectedUids.add(cand.uid);
            else state.frontierSelectedUids.delete(cand.uid);
            render();
          });
          headRow.appendChild(cb);
        }

        if (importedRec) {
          headRow.appendChild(
            el(
              doc,
              "span",
              "zls-frontier-stamp is-owned",
              "✓ IMPORTED → " + (importedRec.collectionName || "Zotero") + (importedRec.attachedPdf ? " · PDF" : "")
            )
          );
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

        const addZlsTelSeg = (txt, toneCls, withSep) => {
          if (withSep) headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
          headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg" + (toneCls ? (" " + toneCls) : ""), txt));
        };
        addZlsTelSeg(
          cand.isJournalArticle ? "JOURNAL" : (cand.isPreprintOrRepo ? "PREPRINT / REPO" : "WORK"),
          cand.isJournalArticle ? "is-journal" : "is-repo",
          false
        );
        if (cand.oaPdfUrl) addZlsTelSeg("OA PDF READY", "is-oa", true);
        else if (cand.isOa) addZlsTelSeg("OA LANDING PAGE", "is-muted", true);
        else addZlsTelSeg("METADATA" + (cand.abstractText ? " + ABSTRACT" : ""), "is-muted", true);
        if (cand.citedByCount > 0) addZlsTelSeg("★ " + cand.citedByCount + " CITE" + (cand.citedByCount === 1 ? "" : "S"), "is-cites", true);
        if (state.frontierApplyApa7 && cand.titleChanged) addZlsTelSeg("APA 7 CLEANED", "is-apa", true);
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
          cCard.appendChild(el(doc, "div", "zls-frontier-abstract", cand.abstractText));
        }

        const cActs = el(doc, "div", "zls-row zls-frontier-acts");
        if (!isOwned) {
          const isImpThis = state.frontierImportingUid === cand.uid;
          const impBtn = el(doc, "button", "zls-btn is-primary", isImpThis ? "Importing…" : "+ Import to Zotero");
          impBtn.disabled = isImpThis || state.frontierBatchImporting;
          impBtn.addEventListener("click", () => importSingleFrontierWork(cand, false));
          cActs.appendChild(impBtn);
        } else {
          const resolvedItemID = (importedRec && importedRec.itemID) || getItemId(existingRec);
          const hasPdfReady = Boolean((importedRec && importedRec.attachedPdf) || (existingRec && existingRec.hasPdf));
          if (resolvedItemID) {
            const selBtn = el(doc, "button", "zls-btn is-primary", "Select in Zotero");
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
          absBtn.addEventListener("click", () => {
            if (isAbsOpen) state.frontierExpandedAbstracts.delete(cand.uid);
            else state.frontierExpandedAbstracts.add(cand.uid);
            render();
          });
          cActs.appendChild(absBtn);
        }

        if (cand.openAlexId) {
          const shortCardLbl = (cand.authorsLabel ? cand.authorsLabel.split(",")[0] : displayTitle.slice(0, 24)) + (cand.year ? (" (" + cand.year + ")") : "");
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
              if (state.frontierDays === 14 || state.frontierDays === 30) state.frontierDays = 365;
              runFrontierLookup();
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
            runFrontierLookup();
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
              ? "Frontier Brief staged in 🛒 Share Kit — click again to unload"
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
          webBtn.setAttribute("title", extUrl);
          webBtn.addEventListener("click", () => openExternalUrlZls(extUrl));
          cActs.appendChild(webBtn);
        }

        cCard.appendChild(cActs);
        list.appendChild(cCard);
      }

      root.appendChild(list);
      return;
    }

    if (!state.report) {
      list.appendChild(el(doc, "div", "zls-card", "Click Scan Library to run an offline hygiene audit."));
      root.appendChild(list);
      return;
    }

    if (state.tab === "apa") {
      const totalApa = state.report.apaIssues.length;
      const arr = state.report.apaIssues.slice(0, 60);
      if (!arr.length) {
        list.appendChild(el(doc, "div", "zls-card", "All scholarly titles follow APA 7 sentence case."));
      } else {
        const visPending = arr.filter((x) => !state.fixedIds.has(x.id)).length;
        if (totalApa > arr.length || visPending > 0) {
          const sumBar = el(doc, "div", "zls-results-summary-bar");
          const sumText = totalApa > arr.length
            ? ("Showing first " + arr.length + " of " + totalApa + " title issues.")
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
          fixBtn.disabled = isFixed || !getItemId(it);
          fixBtn.addEventListener("click", () => applySingleApaFix(it));
          const selBtn = el(doc, "button", "zls-btn", "Select in Zotero");
          selBtn.disabled = !getItemId(it);
          selBtn.addEventListener("click", () => selectInZotero(it));
          acts.appendChild(fixBtn);
          acts.appendChild(selBtn);
          c.appendChild(acts);
          list.appendChild(c);
        }
      }
    } else if (state.tab === "preprints") {
      list.appendChild(el(doc, "div", "zls-sub", "Offline scan — Crossref is queried only when you click Check Upgrade."));
      const totalPp = state.report.preprints.length;
      const arr = state.report.preprints.slice(0, 60);
      if (totalPp > arr.length) list.appendChild(el(doc, "div", "zls-sub", "Showing first " + arr.length + " of " + totalPp + " preprints."));
      if (!arr.length) list.appendChild(el(doc, "div", "zls-card", "No preprints detected."));
      for (const pp of arr) {
        const c = el(doc, "div", "zls-card");
        c.appendChild(el(doc, "div", "zls-sub", pp.server + (pp.preprintId ? " · " + pp.preprintId : "")));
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
        chkBtn.disabled = !getItemId(pp);
        chkBtn.addEventListener("click", () => checkPreprintItem(pp));
        acts.appendChild(chkBtn);
        if (upg && upg.plan && !upg.applied) {
          const apBtn = el(doc, "button", "zls-btn is-primary", "Apply Upgrade (Keep Notes & Annotations)");
          apBtn.addEventListener("click", () => applyPreprintUpgrade(pp, upg.plan));
          acts.appendChild(apBtn);
        }
        const selBtn = el(doc, "button", "zls-btn", "Select in Zotero");
        selBtn.disabled = !getItemId(pp);
        selBtn.addEventListener("click", () => selectInZotero(pp));
        acts.appendChild(selBtn);
        c.appendChild(acts);
        list.appendChild(c);
      }
    } else if (state.tab === "missing-pdf") {
      const totalMiss = state.report.missingPdfs.length;
      const arr = state.report.missingPdfs.slice(0, 60);
      if (totalMiss > arr.length) list.appendChild(el(doc, "div", "zls-sub", "Showing first " + arr.length + " of " + totalMiss + " items missing PDFs."));
      if (!arr.length) list.appendChild(el(doc, "div", "zls-card", "All scholarly items have PDFs."));
      for (const it of arr) {
        const c = el(doc, "div", "zls-card");
        c.appendChild(el(doc, "div", "zls-sub", [it.creators, it.year, it.itemType].filter(Boolean).join(" · ")));
        c.appendChild(el(doc, "div", "", it.title));
        const acts = el(doc, "div", "zls-row");
        const selBtn = el(doc, "button", "zls-btn", "Select in Zotero");
        selBtn.disabled = !getItemId(it);
        selBtn.addEventListener("click", () => selectInZotero(it));
        acts.appendChild(selBtn);
        c.appendChild(acts);
        list.appendChild(c);
      }
    } else if (state.tab === "duplicates") {
      const groups = [
        ...state.report.duplicateDois.map((g) => ({ kind: "DOI", label: g.doi, items: g.items })),
        ...state.report.duplicateTitleYears.map((g) => ({ kind: "Title+Year", label: g.title + " (" + g.year + ")", items: g.items })),
      ];
      if (!groups.length) list.appendChild(el(doc, "div", "zls-card", "No duplicates detected."));
      for (const g of groups) {
        const c = el(doc, "div", "zls-card");
        c.appendChild(el(doc, "div", "zls-sub", g.kind + " ×" + g.items.length));
        c.appendChild(el(doc, "div", "", g.label));
        const acts = el(doc, "div", "zls-row");
        for (const member of g.items) {
          const selBtn = el(doc, "button", "zls-btn", "Select " + (member.citekey || member.key));
          selBtn.disabled = !getItemId(member);
          selBtn.addEventListener("click", () => selectInZotero(member));
          acts.appendChild(selBtn);
        }
        c.appendChild(acts);
        list.appendChild(c);
      }
    } else if (state.tab === "tags") {
      const collisions = (state.report && state.report.tagCollisions) || [];
      if (!collisions.length) {
        list.appendChild(el(doc, "div", "zls-card", "No case-collision tag groups detected (e.g. #llm vs #LLM)."));
      } else {
        const batchBar = el(doc, "div", "zls-card");
        const bRow = el(doc, "div", "zls-row");
        bRow.appendChild(el(doc, "span", "zls-sub", collisions.length + " case-collision tag group(s) ready to unify."));
        const mergeAllBtn = el(doc, "button", "zls-btn is-primary", "Merge All Canonical (" + collisions.length + ")");
        mergeAllBtn.addEventListener("click", async () => {
          const z = getZotero();
          if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.mergeTagCollisionGroup !== "function") return;
          let scope = undefined;
          if (state.collectionID && z.Collections) scope = z.Collections.get(state.collectionID) || undefined;
          let totalUpdated = 0;
          for (const g of collisions) {
            const res = await z.LibrarySentinel.mergeTagCollisionGroup(g.variants, g.canonicalTag, scope);
            totalUpdated += (res && res.updatedItems) || 0;
          }
          state.statusMsg = "Batch-merged " + collisions.length + " tag group(s) across " + totalUpdated + " item update(s).";
          await runScan();
        });
        bRow.appendChild(mergeAllBtn);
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
    } else if (state.tab === "filenames") {
      const renames = (state.report && state.report.attachmentRenames) || [];
      if (!renames.length) {
        list.appendChild(el(doc, "div", "zls-card", "No opaque publisher/arXiv PDF filenames detected."));
      } else {
        const eligible = renames.filter((r) => r.id && !state.fixedIds.has("att:" + r.id));
        const batchBar = el(doc, "div", "zls-card");
        const bRow = el(doc, "div", "zls-row");
        bRow.appendChild(el(doc, "span", "zls-sub", eligible.length + " PDF filename(s) queued for scholarly rename."));
        const renAllBtn = el(doc, "button", "zls-btn is-primary", "Rename All Visible PDFs (" + eligible.length + ")");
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
        batchBar.appendChild(bRow);
        list.appendChild(batchBar);
      }
      for (const rn of renames) {
        const c = el(doc, "div", "zls-card");
        c.appendChild(el(doc, "div", "zls-sub", [rn.creators, rn.year, rn.title].filter(Boolean).join(" · ")));
        c.appendChild(el(doc, "div", "zls-diff-old", "Current: " + rn.currentFilename));
        c.appendChild(el(doc, "div", "zls-diff-new", "Proposed: " + rn.proposedFilename));
        const acts = el(doc, "div", "zls-row");
        const applyBtn = el(doc, "button", "zls-btn is-primary", "Rename PDF");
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
    if (a.tab) state.tab = a.tab === "missing" ? "missing-pdf" : a.tab;
    if (a.snowballItem) {
      state.tab = "frontier";
      state.frontierPendingSnowball = {
        item: a.snowballItem,
        direction: a.snowballDirection === "references" ? "references" : "cites",
      };
    }
    if (a.chaserText !== undefined) {
      state.chaserText = String(a.chaserText || "");
      state.chaserQueue = [];
      state.chaserError = "";
      rebuildChaserQueueOffline();
    }
    if (a.citingItemID !== undefined) state.chaserCitingItemID = a.citingItemID || null;
    if (a.citingItemKey !== undefined) state.chaserCitingItemKey = String(a.citingItemKey || "");
    if (a.citingTitle !== undefined) state.chaserCitingTitle = String(a.citingTitle || "");
    if (a.showGuide) {
      if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.openStudioGuideDialog === "function") {
        state.showGuide = false;
        queueMicrotask(() => {
          AporiaPipelineGuideZotero.openStudioGuideDialog(document, "library-sentinel", {
            initialTab: state.tab || state.activeTab || "hygiene-overview",
            actions: [
              {
                label: "🧪 Load Sample Audit",
                accent: true,
                closeOnClick: true,
                onClick: () => loadSampleAuditDemo(),
              },
              {
                label: "↻ Scan Library",
                closeOnClick: true,
                onClick: () => runScan(),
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
        activeTab: state.tab,
      });
    }
  }

  window.LibrarySentinelUI = {
    init() {
      const args = window.arguments && window.arguments[0] ? window.arguments[0] : {};
      applyArgsInternal(args);
      if (!window._zlsHotkeysBound) {
        window._zlsHotkeysBound = true;
        const tabOrder = ["apa", "preprints", "missing-pdf", "duplicates", "tags", "filenames", "frontier", "chaser"];
        window.addEventListener("keydown", (ev) => {
          if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey) {
            const idx = parseInt(String(ev.key || ""), 10);
            if (idx >= 1 && idx <= tabOrder.length) {
              ev.preventDefault();
              state.tab = tabOrder[idx - 1];
              render();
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
      render();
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
      if (state.tab !== "chaser") {
        runScan();
      }
    },
    applyArgs(args) {
      applyArgsInternal(args);
      render();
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
      if (state.tab !== "chaser") {
        runScan();
      }
    },
    applyScope(scopeLabel, collectionID) {
      applyArgsInternal({ scopeLabel: scopeLabel || "My Library", collectionID: collectionID || null, tab: state.tab === "chaser" ? "apa" : state.tab });
      render();
      runScan();
    },
  };
})();
