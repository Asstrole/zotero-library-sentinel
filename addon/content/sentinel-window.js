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

  const state = {
    tab: "apa",
    theme: detectInitialSentinelTheme(),
    showGuide: false,
    scopeLabel: "My Library",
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
    frontierPeerReviewedOnly: false,
    frontierOaOnly: false,
    frontierCitesWorkId: "",
    frontierCitesLabel: "",
    frontierStudyTag: "",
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
    chaserCitingItemID: null,
    chaserCitingItemKey: "",
    chaserCitingTitle: "",
    chaserParsed: null,
    chaserCandidates: [],
    chaserSelectedIdx: 0,
    chaserAttachOaPdf: true,
    chaserLinkDcRelation: true,
    chaserSearching: false,
    chaserImportResult: null,
    chaserError: "",
  };

  function updateChaserParsed() {
    const core = window.LibrarySentinelCore;
    if (!core || typeof core.parseSelectedReferenceText !== "function") {
      state.chaserParsed = null;
      return;
    }
    state.chaserParsed = core.parseSelectedReferenceText(state.chaserText);
  }

  async function runCitationChaserSearch() {
    const z = getZotero();
    if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.searchCitationChaser !== "function") {
      state.chaserError = "Library Sentinel host API unavailable.";
      render();
      return;
    }
    updateChaserParsed();
    if (!state.chaserParsed || !state.chaserParsed.cleaned) {
      state.chaserError = "Paste or select a reference, DOI, or arXiv ID first.";
      render();
      return;
    }
    state.chaserSearching = true;
    state.chaserError = "";
    state.chaserImportResult = null;
    state.chaserCandidates = [];
    state.chaserSelectedIdx = 0;
    state.statusMsg = "Querying Crossref & OpenAlex (user-triggered)…";
    render();
    try {
      const res = await z.LibrarySentinel.searchCitationChaser(state.chaserText);
      state.chaserParsed = res.parsed || state.chaserParsed;
      state.chaserCandidates = Array.isArray(res.candidates) ? res.candidates : [];
      if (res.errors && res.errors.length && !state.chaserCandidates.length) {
        state.chaserError = res.errors.join(" · ");
      }
      state.statusMsg = state.chaserCandidates.length
        ? "Found " + state.chaserCandidates.length + " candidate(s). Review before importing."
        : "No matching work returned by Crossref or OpenAlex.";
    } catch (err) {
      state.chaserError = "Lookup failed: " + String((err && err.message) || err);
      state.statusMsg = "Citation lookup failed.";
    } finally {
      state.chaserSearching = false;
      render();
    }
  }

  async function runCitationChaserImport() {
    const z = getZotero();
    const cand = state.chaserCandidates[state.chaserSelectedIdx];
    if (!z || !z.LibrarySentinel || !cand) return;
    state.statusMsg = "Importing reference into Zotero…";
    state.chaserError = "";
    render();
    try {
      const res = await z.LibrarySentinel.importChasedReference(cand, {
        collectionID: state.collectionID || null,
        citingItemID: state.chaserCitingItemID || null,
        attachOaPdf: Boolean(state.chaserAttachOaPdf && cand.oaPdfUrl),
        linkDcRelation: Boolean(state.chaserLinkDcRelation && state.chaserCitingItemID),
      });
      if (res && res.ok) {
        state.chaserImportResult = res;
        const notes = ["Imported " + (res.itemKey || "item")];
        if (res.attachedPdf) notes.push("OA PDF attached");
        else if (res.pdfError) notes.push("metadata saved (PDF download failed)");
        if (res.linkedRelation) notes.push("dc:relation linked");
        state.statusMsg = notes.join(" · ");
      } else {
        state.chaserError = (res && res.error) || "Import failed.";
        state.statusMsg = "Import failed.";
      }
    } catch (err) {
      state.chaserError = "Import failed: " + String((err && err.message) || err);
      state.statusMsg = "Import failed.";
    }
    render();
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

  function selectInZotero(entryOrId) {
    const z = getZotero();
    const itemID = typeof entryOrId === "object" ? getItemId(entryOrId) : entryOrId;
    if (!z || !itemID) return;
    try {
      const pane = z.getActiveZoteroPane();
      if (pane && typeof pane.selectItem === "function") pane.selectItem(itemID);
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
    let scope = undefined;
    if (state.collectionID && z.Collections && typeof z.Collections.get === "function") {
      scope = z.Collections.get(state.collectionID) || undefined;
    }
    state.statusMsg = "Scanning " + (state.scopeLabel || "My Library") + " offline…";
    render();
    const map = new Map();
    try {
      const all = scope && typeof scope.getChildItems === "function"
        ? (scope.getChildItems() || [])
        : await z.Items.getAll(z.Libraries.userLibraryID, true, false);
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
    if (!cleanQ && !state.frontierCitesWorkId) {
      state.statusMsg = "Enter a topic query, click an Active Study seed, or pick Cited By Selected Paper first.";
      render();
      return;
    }
    state.frontierLoading = true;
    state.statusMsg = state.frontierCitesWorkId
      ? "Querying OpenAlex for works citing " + (state.frontierCitesLabel || state.frontierCitesWorkId) + "…"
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
      state.frontierSelectedUids = new Set();
      state.frontierExpandedAbstracts = new Set();
      const queryDesc = [
        cleanQ,
        state.frontierCitesWorkId ? ("cites:" + (state.frontierCitesLabel || state.frontierCitesWorkId)) : "",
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

  async function runFrontierForwardChaseFromSelected() {
    const z = getZotero();
    if (!z || !z.LibrarySentinel || typeof z.LibrarySentinel.getSelectedZoteroSeedItem !== "function") return;
    const seed = z.LibrarySentinel.getSelectedZoteroSeedItem();
    if (!seed) {
      state.statusMsg = "Select a scholarly paper in the main Zotero window first to chase works citing it.";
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
      state.frontierCitesWorkId = resolved.openAlexId;
      state.frontierCitesLabel = seed.label || resolved.title.slice(0, 36);
      state.frontierCitesExpectedCount = typeof resolved.citedByCount === "number" ? resolved.citedByCount : null;
      state.frontierQuery = "";
      if (state.frontierDays === 14 || state.frontierDays === 30) {
        state.frontierDays = 365;
      }
      await runFrontierLookup();
    } catch (err) {
      state.frontierLoading = false;
      state.statusMsg = "OpenAlex Cited-By lookup failed: " + String((err && err.message) || err);
      render();
    }
  }

  function resolveFrontierTargetImportOpts() {
    const mode = String(state.frontierTargetMode || "inbox");
    if (mode === "inbox") {
      return { collectionID: null, targetCollectionMode: "inbox", inboxCollectionName: "_Frontier_Inbox" };
    }
    if (mode === "active") {
      return { collectionID: state.collectionID || null, targetCollectionMode: "active" };
    }
    if (mode === "root") {
      return { collectionID: null, targetCollectionMode: "root" };
    }
    if (mode.indexOf("col:") === 0) {
      const cid = Number(mode.slice(4));
      return { collectionID: Number.isFinite(cid) && cid > 0 ? cid : null, targetCollectionMode: "custom" };
    }
    return { collectionID: null, targetCollectionMode: "inbox", inboxCollectionName: "_Frontier_Inbox" };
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

  async function stageFrontierWorkInShareKit(cand) {
    const z = getZotero();
    const pgz =
      (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) ||
      (typeof window !== "undefined" && window.AporiaPipelineGuideZotero) ||
      (z && z.AporiaPipelineGuideZotero);
    const stageFn = z && z.TaxonomyTriage && z.TaxonomyTriage.api && z.TaxonomyTriage.api.stageAssetsInShareKit;
    if ((!pgz || typeof pgz.stageZoteroShareKitAssets !== "function") && typeof stageFn !== "function") {
      state.statusMsg = "Share Kit Cart runtime unavailable.";
      render();
      return;
    }
    const title = cand.proposedApaTitle || cand.title || "Frontier Work";
    const lines = [
      "# " + title,
      "",
      "- **Authors:** " + (cand.authorsLabel || "Unknown"),
      "- **Year:** " + (cand.publicationDate || cand.year || "n.d."),
      "- **Venue:** " + (cand.publicationTitle || "Preprint / Working Paper"),
      cand.doi ? "- **DOI:** https://doi.org/" + cand.doi : "",
      cand.oaPdfUrl ? "- **Open-Access PDF:** " + cand.oaPdfUrl : (cand.url ? "- **URL:** " + cand.url : ""),
      "- **Citations (OpenAlex):** " + (cand.citedByCount || 0),
      "",
      "## Abstract",
      "",
      cand.abstractText || "_No abstract indexed on OpenAlex._",
      "",
    ].filter((l) => l !== null);
    const payload = [
      {
        id: "frontier_" + (cand.openAlexId || cand.uid),
        title: "Frontier Brief: " + title.slice(0, 64),
        fileName: "Frontier_" + (cand.openAlexId || "Brief") + ".md",
        ext: ".md",
        stageId: "l0",
        sourceLabel: "Living Frontier",
        content: lines.join("\n"),
        tags: ["#living-frontier"],
      },
    ];
    try {
      if (pgz && typeof pgz.stageZoteroShareKitAssets === "function") {
        await pgz.stageZoteroShareKitAssets(window, payload, {
          stageId: "l0",
          sourceLabel: "Living Frontier",
          openShareTab: false,
        });
      } else {
        await stageFn(payload, { parentWin: window, openShareTab: false });
      }
      state.statusMsg = "🎁 Staged \"" + title.slice(0, 48) + "\" brief in 🛒 Colleague Share Kit.";
      render();
      if (pgz && typeof pgz.pulseZoteroShareCartButtons === "function") {
        pgz.pulseZoteroShareCartButtons(window);
      }
    } catch (e) {
      state.statusMsg = "Could not stage brief: " + String((e && e.message) || e);
      render();
    }
  }

  async function stageFrontierDigestInShareKit() {
    if (!state.frontierMd) return;
    const z = getZotero();
    const pgz =
      (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) ||
      (typeof window !== "undefined" && window.AporiaPipelineGuideZotero) ||
      (z && z.AporiaPipelineGuideZotero);
    const stageFn = z && z.TaxonomyTriage && z.TaxonomyTriage.api && z.TaxonomyTriage.api.stageAssetsInShareKit;
    if ((!pgz || typeof pgz.stageZoteroShareKitAssets !== "function") && typeof stageFn !== "function") {
      state.statusMsg = "Share Kit Cart runtime unavailable.";
      render();
      return;
    }
    const dateISO = new Date().toISOString().slice(0, 10);
    const qLabel = String(state.frontierQuery || state.frontierCitesLabel || "Discovery").trim() || "Discovery";
    const payload = [
      {
        id: `frontier_digest_${dateISO}_${qLabel.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 24)}`,
        title: `Living Frontier Digest (${qLabel.slice(0, 48)})`,
        fileName: `Living_Frontier_Digest_${dateISO}.md`,
        ext: ".md",
        stageId: "l0",
        sourceLabel: "Living Frontier",
        content: state.frontierMd,
        tags: ["#living-frontier"],
      },
    ];
    try {
      if (pgz && typeof pgz.stageZoteroShareKitAssets === "function") {
        await pgz.stageZoteroShareKitAssets(window, payload, {
          stageId: "l0",
          sourceLabel: "Living Frontier",
          openShareTab: false,
        });
      } else {
        await stageFn(payload, { parentWin: window, openShareTab: false });
      }
      state.statusMsg = "🎁 Staged Living Frontier Digest (.md) into 🛒 Colleague Share Kit.";
      render();
      if (pgz && typeof pgz.pulseZoteroShareCartButtons === "function") {
        pgz.pulseZoteroShareCartButtons(window);
      }
    } catch (e) {
      state.statusMsg = "Could not stage Frontier Digest: " + String((e && e.message) || e);
      render();
    }
  }

  async function saveFrontierNote() {
    const z = getZotero();
    if (!z || !state.frontierMd) return;
    try {
      const note = new z.Item("note");
      note.libraryID = z.Libraries.userLibraryID;
      const escaped = state.frontierMd.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      note.setNote("<h1>Living Literature Frontier Digest</h1><pre>" + escaped + "</pre>");
      note.addTag("#living-frontier");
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
    if (state.collectionID) {
      const fullBtn = el(doc, "button", "zls-btn", "Full Library");
      fullBtn.addEventListener("click", () => {
        state.scopeLabel = "My Library";
        state.collectionID = null;
        runScan();
      });
      right.appendChild(fullBtn);
    }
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

    const themeBtn = el(doc, "button", "zls-btn", state.theme === "dark" ? "Light" : "Dark");
    themeBtn.addEventListener("click", () => {
      state._userToggledTheme = true;
      state.theme = state.theme === "dark" ? "light" : "dark";
      render();
    });
    right.appendChild(themeBtn);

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

    const shareKitBtn = el(doc, "button", "zls-btn");
    appendBtnSvg(
      shareKitBtn,
      ["M20 12v10H4V12", "M2 7h20v5H2z", "M12 22V7", "M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z", "M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"],
      "Share Kit"
    );
    shareKitBtn.setAttribute("title", "Stage privacy-scrubbed Hygiene Audit Report (.md) into the Colleague Share Kit Cart");
    shareKitBtn.addEventListener("click", async () => {
      try {
        const z = getZotero();
        const pgz =
          (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) ||
          (typeof window !== "undefined" && window.AporiaPipelineGuideZotero) ||
          (z && z.AporiaPipelineGuideZotero);
        const stageFn = z && z.TaxonomyTriage && z.TaxonomyTriage.api && z.TaxonomyTriage.api.stageAssetsInShareKit;
        if ((!pgz || typeof pgz.stageZoteroShareKitAssets !== "function") && typeof stageFn !== "function") {
          state.statusMsg = "Share Kit Cart runtime unavailable.";
          render();
          return;
        }
        const dateISO = new Date().toISOString().slice(0, 10);
        const md = buildHygieneMarkdownReport();
        const payload = [
          {
            id: `ext_sentinel_hygiene_${dateISO}`,
            title: `Library Sentinel Hygiene Report (${state.scopeLabel || "Library"})`,
            fileName: `Sentinel_Hygiene_Report_${dateISO}.md`,
            ext: ".md",
            stageId: "l0",
            sourceLabel: "Library Sentinel",
            content: md,
            tags: ["#library-sentinel", "#hygiene-audit"],
          },
        ];
        if (pgz && typeof pgz.stageZoteroShareKitAssets === "function") {
          await pgz.stageZoteroShareKitAssets(window, payload, {
            stageId: "l0",
            sourceLabel: "Library Sentinel",
            openShareTab: false,
          });
        } else {
          await stageFn(payload, { parentWin: window, openShareTab: false });
        }
        state.statusMsg = "🎁 Staged Hygiene Report (.md) into 🛒 Colleague Share Kit.";
        render();
        if (pgz && typeof pgz.pulseZoteroShareCartButtons === "function") {
          pgz.pulseZoteroShareCartButtons(window);
        }
      } catch (e) {
        state.statusMsg = "Share Kit staging failed: " + (e.message || e);
        render();
      }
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

    const tabs = el(doc, "div", "zls-tabs is-channel-bar");
    const tabDefs = [
      ["apa", "APA 7 Titles (" + s.apaCount + ")", false],
      ["preprints", "Preprints (" + s.preprintCount + ")", false],
      ["missing-pdf", "Missing PDFs (" + s.missingPdfCount + ")", false],
      ["duplicates", "Duplicates (" + s.duplicateGroupCount + ")", false],
      ["tags", "Tag Collisions (" + (s.tagCollisionCount || 0) + ")", false],
      ["filenames", "PDF Filenames (" + (s.attachmentRenameCount || 0) + ")", false],
      ["frontier", "Living Frontier" + (state.frontierResults.length ? " (" + state.frontierResults.length + ")" : ""), true],
      ["chaser", "Citation Chaser", true],
    ];
    for (let i = 0; i < tabDefs.length; i++) {
      const id = tabDefs[i][0];
      const isDisc = tabDefs[i][2];
      const tb = el(
        doc,
        "button",
        "zls-channel-tab" + (isDisc ? " is-discovery" : "") + (state.tab === id ? " is-active" : ""),
        tabDefs[i][1]
      );
      tb.setAttribute("type", "button");
      tb.addEventListener("click", () => { state.tab = id; render(); });
      tabs.appendChild(tb);
    }
    if (state.tab === "apa" && state.report && Array.isArray(state.report.apaIssues) && state.report.apaIssues.length) {
      const visPending = state.report.apaIssues.slice(0, 60).filter((x) => !state.fixedIds.has(x.id)).length;
      if (visPending > 0) {
        const batchBtn = el(doc, "button", "zls-btn is-primary zls-tab-batch-btn", "Apply Visible Fixes (" + visPending + ")");
        batchBtn.addEventListener("click", applyVisibleApaFixes);
        tabs.appendChild(batchBtn);
      }
    }
    root.appendChild(tabs);

    const list = el(doc, "div", "zls-list");
    if (state.tab === "chaser") {
      const card = el(doc, "div", "zls-card");
      card.appendChild(el(doc, "div", "zls-sub", "Offline parser active — Crossref, OpenAlex, and Unpaywall are queried only when you click Search."));
      if (state.chaserCitingTitle) {
        card.appendChild(el(doc, "div", "zls-diff-new", "Citing paper: " + state.chaserCitingTitle + (state.chaserCitingItemKey ? " (" + state.chaserCitingItemKey + ")" : "")));
      }
      const ta = el(doc, "textarea", "zls-input zls-textarea");
      ta.setAttribute("rows", "4");
      ta.setAttribute("placeholder", "Paste a bibliography line, DOI, arXiv ID, or selected PDF reference…");
      ta.value = state.chaserText;
      ta.addEventListener("input", () => {
        state.chaserText = ta.value;
        updateChaserParsed();
        const chipHost = doc.getElementById("zls-chaser-chips");
        if (chipHost) {
          chipHost.textContent = "";
          appendChaserChips(doc, chipHost, state.chaserParsed);
        }
      });
      card.appendChild(ta);

      const chips = el(doc, "div", "zls-row");
      chips.setAttribute("id", "zls-chaser-chips");
      appendChaserChips(doc, chips, state.chaserParsed);
      card.appendChild(chips);

      const actRow = el(doc, "div", "zls-row");
      const searchBtn = el(doc, "button", "zls-btn is-primary", state.chaserSearching ? "Searching…" : "Search Crossref & OpenAlex");
      searchBtn.disabled = state.chaserSearching;
      searchBtn.addEventListener("click", runCitationChaserSearch);
      actRow.appendChild(searchBtn);
      if (state.chaserText) {
        const clrBtn = el(doc, "button", "zls-btn", "Clear");
        clrBtn.addEventListener("click", () => {
          state.chaserText = "";
          state.chaserParsed = null;
          state.chaserCandidates = [];
          state.chaserError = "";
          state.chaserImportResult = null;
          render();
        });
        actRow.appendChild(clrBtn);
      }
      card.appendChild(actRow);
      if (state.chaserError) {
        card.appendChild(el(doc, "div", "zls-diff-old", state.chaserError));
      }
      list.appendChild(card);

      if (state.chaserCandidates.length) {
        if (state.chaserCandidates.length > 1) {
          const pickRow = el(doc, "div", "zls-row");
          state.chaserCandidates.forEach((cand, idx) => {
            const pBtn = el(doc, "button", "zls-btn" + (state.chaserSelectedIdx === idx ? " is-active" : ""), cand.source.toUpperCase() + (cand.year ? " · " + cand.year : ""));
            pBtn.addEventListener("click", () => { state.chaserSelectedIdx = idx; render(); });
            pickRow.appendChild(pBtn);
          });
          list.appendChild(pickRow);
        }
        const cand = state.chaserCandidates[state.chaserSelectedIdx] || state.chaserCandidates[0];
        const cCard = el(doc, "div", "zls-card");
        const metaRow = el(doc, "div", "zls-row");
        metaRow.appendChild(el(doc, "span", "zls-chip", cand.source.toUpperCase()));
        metaRow.appendChild(el(doc, "span", "zls-chip " + (cand.oaPdfUrl ? "is-oa" : "is-meta"), cand.oaPdfUrl ? "Open-Access PDF Ready" + (cand.oaSource ? " (" + cand.oaSource + ")" : "") : "Metadata Only"));
        cCard.appendChild(metaRow);
        cCard.appendChild(el(doc, "div", "zls-title", cand.title || "(Untitled work)"));
        const byline = [
          formatCandidateCreators(cand.creators),
          cand.year,
          cand.publicationTitle,
          formatVolIssuePagesZls(cand.volume, cand.issue, cand.pages),
        ].filter(Boolean).join(" · ");
        if (byline) cCard.appendChild(el(doc, "div", "zls-sub", byline));
        if (cand.doi) cCard.appendChild(el(doc, "div", "zls-sub", "DOI: " + cand.doi));

        const optRow = el(doc, "div", "zls-row");
        const pdfLbl = el(doc, "label", "zls-check-lbl");
        const pdfCb = el(doc, "input");
        pdfCb.setAttribute("type", "checkbox");
        pdfCb.checked = Boolean(state.chaserAttachOaPdf && cand.oaPdfUrl);
        pdfCb.disabled = !cand.oaPdfUrl;
        pdfCb.addEventListener("change", () => { state.chaserAttachOaPdf = pdfCb.checked; });
        pdfLbl.appendChild(pdfCb);
        pdfLbl.appendChild(doc.createTextNode(" Attach Open-Access PDF"));
        optRow.appendChild(pdfLbl);

        const relLbl = el(doc, "label", "zls-check-lbl");
        const relCb = el(doc, "input");
        relCb.setAttribute("type", "checkbox");
        relCb.checked = Boolean(state.chaserLinkDcRelation && state.chaserCitingItemID);
        relCb.disabled = !state.chaserCitingItemID;
        relCb.addEventListener("change", () => { state.chaserLinkDcRelation = relCb.checked; });
        relLbl.appendChild(relCb);
        relLbl.appendChild(doc.createTextNode(" Link dc:relation to citing paper"));
        optRow.appendChild(relLbl);
        cCard.appendChild(optRow);

        const impRow = el(doc, "div", "zls-row");
        const impBtn = el(doc, "button", "zls-btn is-primary", "Import into Zotero");
        impBtn.addEventListener("click", runCitationChaserImport);
        impRow.appendChild(impBtn);
        if (state.chaserImportResult && state.chaserImportResult.itemID) {
          const selBtn = el(doc, "button", "zls-btn", "Select Imported Item");
          selBtn.addEventListener("click", () => selectInZotero(state.chaserImportResult.itemID));
          impRow.appendChild(selBtn);
        }
        cCard.appendChild(impRow);
        list.appendChild(cCard);
      }

      root.appendChild(list);
      return;
    }

    if (state.tab === "frontier") {
      const z = getZotero();
      const sentApi = z && z.LibrarySentinel ? z.LibrarySentinel : null;
      const studySeedInfo = sentApi && typeof sentApi.getActiveStudyFrontierSeeds === "function"
        ? sentApi.getActiveStudyFrontierSeeds()
        : { studyName: "", seeds: [] };
      const selectedSeedItem = sentApi && typeof sentApi.getSelectedZoteroSeedItem === "function"
        ? sentApi.getSelectedZoteroSeedItem()
        : null;
      const editableCols = sentApi && typeof sentApi.listEditableCollections === "function"
        ? sentApi.listEditableCollections()
        : [];
      const hasTriage = Boolean(z && z.TaxonomyTriage && z.TaxonomyTriage.api);

      const ctrlCard = el(doc, "div", "zls-card zls-frontier-ctrl");
      const topNote = el(doc, "div", "zls-frontier-head-row");
      topNote.appendChild(
        el(
          doc,
          "div",
          "zls-sub",
          "Opt-in OpenAlex discovery — preview reconstructed abstracts, filter out repository spam, and import straight into _Frontier_Inbox with Open-Access PDFs and APA 7 sentence-case titles."
        )
      );
      ctrlCard.appendChild(topNote);

      // 1. Active Study Objective Seeds & Selected Zotero Paper Forward-Citation Snowballing
      if ((studySeedInfo.seeds && studySeedInfo.seeds.length) || selectedSeedItem || state.frontierCitesWorkId) {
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
              runFrontierLookup();
            });
            seedRow.appendChild(sBtn);
          }
        }
        if (selectedSeedItem) {
          const fwBtn = el(
            doc,
            "button",
            "zls-frontier-seed-pill is-forward",
            "🔗 Cited By: " + selectedSeedItem.label
          );
          fwBtn.setAttribute("type", "button");
          fwBtn.setAttribute(
            "title",
            "Forward Citation Chase — find works on OpenAlex that cite \"" + selectedSeedItem.title + "\""
          );
          fwBtn.addEventListener("click", runFrontierForwardChaseFromSelected);
          seedRow.appendChild(fwBtn);
        }
        if (state.frontierCitesWorkId) {
          const activeCiteChip = el(
            doc,
            "button",
            "zls-frontier-cites-chip",
            "Citing: " + (state.frontierCitesLabel || state.frontierCitesWorkId) + " ✕"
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
        ctrlCard.appendChild(seedRow);
      }

      // 2. Main Search Input + Window + Sort + Signal Filter Pills
      const qRow = el(doc, "div", "zls-row zls-frontier-query-row");
      const inp = el(doc, "input", "zls-input");
      inp.setAttribute(
        "placeholder",
        state.frontierCitesWorkId
          ? "Optional keyword filter within citing papers…"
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

      const daysSel = el(doc, "select", "zls-select");
      daysSel.setAttribute("title", "Publication date window");
      const dayOpts = [
        [14, "Last 14 days"],
        [30, "Last 30 days"],
        [90, "Last 90 days"],
        [365, "Last 1 year"],
        [0, "All time"],
      ];
      for (let di = 0; di < dayOpts.length; di++) {
        const opt = el(doc, "option", "", dayOpts[di][1]);
        opt.setAttribute("value", String(dayOpts[di][0]));
        if (Number(state.frontierDays) === dayOpts[di][0]) opt.selected = true;
        daysSel.appendChild(opt);
      }
      daysSel.addEventListener("change", () => {
        state.frontierDays = Number(daysSel.value);
        if (state.frontierResults.length || state.frontierCitesWorkId) runFrontierLookup();
      });
      qRow.appendChild(daysSel);

      const sortSel = el(doc, "select", "zls-select");
      sortSel.setAttribute("title", "OpenAlex result sort order");
      const sortOpts = [
        ["date", "Sort: Newest"],
        ["cited", "Sort: Most Cited"],
        ["relevance", "Sort: Relevance"],
      ];
      for (let si = 0; si < sortOpts.length; si++) {
        const opt = el(doc, "option", "", sortOpts[si][1]);
        opt.setAttribute("value", sortOpts[si][0]);
        if (state.frontierSort === sortOpts[si][0]) opt.selected = true;
        sortSel.appendChild(opt);
      }
      sortSel.addEventListener("change", () => {
        state.frontierSort = sortSel.value || "date";
        if (state.frontierResults.length || state.frontierCitesWorkId) runFrontierLookup();
      });
      qRow.appendChild(sortSel);

      const go = el(doc, "button", "zls-btn is-primary", state.frontierLoading ? "Searching…" : "Fetch Frontier");
      go.disabled = state.frontierLoading;
      go.addEventListener("click", runFrontierLookup);
      qRow.appendChild(go);
      ctrlCard.appendChild(qRow);

      // Signal Filter Avionics LED Rocker Switches
      const filterRow = el(doc, "div", "zls-rocker-bar zls-frontier-filter-row");
      filterRow.appendChild(el(doc, "span", "zls-frontier-kicker", "SIGNAL FILTERS:"));
      const makeZlsRocker = (label, isOn, tip, onToggle) => {
        const sw = el(doc, "button", "zls-rocker-switch" + (isOn ? " is-on" : ""));
        sw.setAttribute("type", "button");
        sw.setAttribute("aria-pressed", isOn ? "true" : "false");
        sw.setAttribute("title", tip);
        sw.appendChild(el(doc, "span", "zls-rocker-led"));
        sw.appendChild(el(doc, "span", "zls-rocker-lbl", label));
        sw.appendChild(el(doc, "span", "zls-rocker-state", isOn ? "ON" : "OFF"));
        sw.addEventListener("click", onToggle);
        filterRow.appendChild(sw);
      };
      makeZlsRocker(
        "Peer-Reviewed Journals Only",
        Boolean(state.frontierPeerReviewedOnly),
        "Exclude Zenodo/repository uploads, preprints, and non-journal records",
        () => {
          state.frontierPeerReviewedOnly = !state.frontierPeerReviewedOnly;
          if (String(state.frontierQuery || "").trim() || state.frontierCitesWorkId) runFrontierLookup();
          else render();
        }
      );
      makeZlsRocker(
        "Open-Access Only",
        Boolean(state.frontierOaOnly),
        "Only return Open-Access works",
        () => {
          state.frontierOaOnly = !state.frontierOaOnly;
          if (String(state.frontierQuery || "").trim() || state.frontierCitesWorkId) runFrontierLookup();
          else render();
        }
      );
      ctrlCard.appendChild(filterRow);

      // 3. Target Collection Routing & Batch Import Toolbar (when results are loaded)
      if (state.frontierResults.length > 0) {
        const destBar = el(doc, "div", "zls-frontier-dest-bar");
        const destLeft = el(doc, "div", "zls-row");
        destLeft.appendChild(el(doc, "span", "zls-frontier-kicker", "IMPORT TO:"));
        const targetSel = el(doc, "select", "zls-select");
        targetSel.setAttribute("title", "Destination Zotero collection for imported Frontier works");
        const optInbox = el(doc, "option", "", "📥 _Frontier_Inbox (auto-create)");
        optInbox.setAttribute("value", "inbox");
        if (state.frontierTargetMode === "inbox") optInbox.selected = true;
        targetSel.appendChild(optInbox);
        if (state.collectionID) {
          const optActive = el(doc, "option", "", "📂 Active Scope (" + (state.scopeLabel || "Collection") + ")");
          optActive.setAttribute("value", "active");
          if (state.frontierTargetMode === "active") optActive.selected = true;
          targetSel.appendChild(optActive);
        }
        const optRoot = el(doc, "option", "", "📚 My Library (root)");
        optRoot.setAttribute("value", "root");
        if (state.frontierTargetMode === "root") optRoot.selected = true;
        targetSel.appendChild(optRoot);
        for (let ci = 0; ci < editableCols.length; ci++) {
          const col = editableCols[ci];
          if (String(col.name || "").toLowerCase() === "_frontier_inbox") continue;
          const optCol = el(doc, "option", "", "📁 " + col.pathLabel);
          const val = "col:" + col.id;
          optCol.setAttribute("value", val);
          if (state.frontierTargetMode === val) optCol.selected = true;
          targetSel.appendChild(optCol);
        }
        targetSel.addEventListener("change", () => {
          state.frontierTargetMode = targetSel.value || "inbox";
        });
        destLeft.appendChild(targetSel);

        const oaLbl = el(doc, "label", "zls-check-lbl");
        const oaCb = el(doc, "input");
        oaCb.setAttribute("type", "checkbox");
        oaCb.checked = Boolean(state.frontierAttachOaPdf);
        oaCb.addEventListener("change", () => { state.frontierAttachOaPdf = oaCb.checked; });
        oaLbl.appendChild(oaCb);
        oaLbl.appendChild(doc.createTextNode(" Attach OA PDF"));
        destLeft.appendChild(oaLbl);

        const apaLbl = el(doc, "label", "zls-check-lbl");
        const apaCb = el(doc, "input");
        apaCb.setAttribute("type", "checkbox");
        apaCb.checked = Boolean(state.frontierApplyApa7);
        apaCb.addEventListener("change", () => { state.frontierApplyApa7 = apaCb.checked; });
        apaLbl.appendChild(apaCb);
        apaLbl.appendChild(doc.createTextNode(" Auto-clean APA 7 title"));
        destLeft.appendChild(apaLbl);
        destBar.appendChild(destLeft);

        const importableUids = state.frontierResults
          .filter((c) => c && !c.existingItem && !state.frontierImportedByUid.has(c.uid))
          .map((c) => c.uid);
        const selCount = importableUids.filter((u) => state.frontierSelectedUids.has(u)).length;

        const actRow = el(doc, "div", "zls-row");
        if (importableUids.length > 0) {
          const allSel = selCount === importableUids.length && selCount > 0;
          const toggleAllBtn = el(doc, "button", "zls-btn", allSel ? "Clear Selection" : "Select All New (" + importableUids.length + ")");
          toggleAllBtn.addEventListener("click", () => {
            if (allSel) {
              state.frontierSelectedUids = new Set();
            } else {
              state.frontierSelectedUids = new Set(importableUids);
            }
            render();
          });
          actRow.appendChild(toggleAllBtn);

          const batchImpBtn = el(
            doc,
            "button",
            "zls-btn is-primary",
            state.frontierBatchImporting
              ? "Importing…"
              : "+ Import Selected (" + selCount + ")"
          );
          batchImpBtn.disabled = selCount === 0 || state.frontierBatchImporting;
          batchImpBtn.addEventListener("click", importSelectedFrontierWorks);
          actRow.appendChild(batchImpBtn);
        }

        const cpBtn = el(doc, "button", "zls-btn", "Copy Markdown");
        cpBtn.addEventListener("click", () => {
          copyStringSafeZls(state.frontierMd);
          state.statusMsg = "Copied Frontier Digest Markdown.";
          render();
        });
        actRow.appendChild(cpBtn);

        const saveBtn = el(doc, "button", "zls-btn", "Save Digest Note");
        saveBtn.addEventListener("click", saveFrontierNote);
        actRow.appendChild(saveBtn);

        const skDigestBtn = el(doc, "button", "zls-btn", "🎁 + Share Kit");
        skDigestBtn.setAttribute("title", "Stage privacy-scrubbed Living Frontier Digest (.md) in Colleague Share Kit Cart");
        skDigestBtn.addEventListener("click", () => stageFrontierDigestInShareKit());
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
      for (let i = 0; i < state.frontierResults.length; i++) {
        const cand = state.frontierResults[i];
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
              "✓ IN LIBRARY" + (existingRec.citekey ? " · @" + existingRec.citekey : "")
            )
          );
        }

        const addZlsTelSeg = (txt, toneCls, withSep) => {
          if (withSep) headRow.appendChild(el(doc, "span", "zls-frontier-tel-sep", "·"));
          headRow.appendChild(el(doc, "span", "zls-frontier-tel-seg" + (toneCls ? " " + toneCls : ""), txt));
        };
        addZlsTelSeg(
          cand.isJournalArticle ? "JOURNAL" : (cand.isPreprintOrRepo ? "PREPRINT / REPO" : "WORK"),
          cand.isJournalArticle ? "is-journal" : "is-repo",
          false
        );
        if (cand.oaPdfUrl) {
          addZlsTelSeg("OA PDF READY", "is-oa", true);
        } else if (cand.isOa) {
          addZlsTelSeg("OA LANDING PAGE", "is-muted", true);
        } else {
          addZlsTelSeg("METADATA" + (cand.abstractText ? " + ABSTRACT" : ""), "is-muted", true);
        }
        if (cand.citedByCount > 0) {
          addZlsTelSeg("★ " + cand.citedByCount + " CITE" + (cand.citedByCount === 1 ? "" : "S"), "is-cites", true);
        }
        if (state.frontierApplyApa7 && cand.titleChanged) {
          addZlsTelSeg("APA 7 CLEANED", "is-apa", true);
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
            selBtn.addEventListener("click", () => selectInZotero(resolvedItemID));
            cActs.appendChild(selBtn);
            if (hasPdfReady && sentApi && typeof sentApi.openItemPdfInReader === "function") {
              const pdfBtn = el(doc, "button", "zls-btn", "Open PDF");
              pdfBtn.addEventListener("click", () => sentApi.openItemPdfInReader(resolvedItemID, importedRec && importedRec.attachmentID));
              cActs.appendChild(pdfBtn);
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

        if (cand.openAlexId && cand.citedByCount > 0) {
          const citeByBtn = el(doc, "button", "zls-btn", "🔗 Cited By (" + cand.citedByCount + ")");
          citeByBtn.setAttribute("title", "Snowball forward: fetch OpenAlex papers citing this work");
          citeByBtn.addEventListener("click", () => {
            state.frontierCitesWorkId = cand.openAlexId;
            state.frontierCitesLabel = (cand.authorsLabel ? cand.authorsLabel.split(",")[0] : displayTitle.slice(0, 24)) + (cand.year ? " (" + cand.year + ")" : "");
            state.frontierCitesExpectedCount = typeof cand.citedByCount === "number" ? cand.citedByCount : null;
            state.frontierQuery = "";
            if (state.frontierDays === 14 || state.frontierDays === 30) state.frontierDays = 365;
            runFrontierLookup();
          });
          cActs.appendChild(citeByBtn);
        }

        const pgzForCard = (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) || window.AporiaPipelineGuideZotero || (z && z.AporiaPipelineGuideZotero);
        if ((pgzForCard && typeof pgzForCard.stageZoteroShareKitAssets === "function") || hasTriage) {
          const cartBtn = el(doc, "button", "zls-btn", "🎁 + Share Kit");
          cartBtn.setAttribute("title", "Stage citation & abstract brief in Colleague Share Kit Cart");
          cartBtn.addEventListener("click", () => stageFrontierWorkInShareKit(cand));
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

        const extUrl = cand.oaPdfUrl || cand.oaLandingUrl || cand.url || (cand.doi ? "https://doi.org/" + cand.doi : "");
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
        if (totalApa > arr.length) {
          list.appendChild(el(doc, "div", "zls-sub", "Showing first " + arr.length + " of " + totalApa + " title issues."));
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
    if (a.collectionID !== undefined) state.collectionID = a.collectionID || null;
    if (a.tab) state.tab = a.tab === "missing" ? "missing-pdf" : a.tab;
    if (a.chaserText !== undefined) {
      state.chaserText = String(a.chaserText || "");
      state.chaserCandidates = [];
      state.chaserImportResult = null;
      state.chaserError = "";
      updateChaserParsed();
    }
    if (a.citingItemID !== undefined) state.chaserCitingItemID = a.citingItemID || null;
    if (a.citingItemKey !== undefined) state.chaserCitingItemKey = String(a.citingItemKey || "");
    if (a.citingTitle !== undefined) state.chaserCitingTitle = String(a.citingTitle || "");
    if (a.showGuide) {
      if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.openStudioGuideDialog === "function") {
        state.showGuide = false;
        queueMicrotask(() => {
          AporiaPipelineGuideZotero.openStudioGuideDialog(document, "library-sentinel", {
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
              if (state._userToggledTheme) return;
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
            if (state._userToggledTheme) return;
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
            if (state._userToggledTheme) return;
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
