/* Library Sentinel for Zotero 7–11 — Host Adapter & Suite Registry Integration (MIT)
 * Dual-mode: exports pure helpers via module.exports for Node tests, and initializes
 * Zotero.LibrarySentinel when loaded by addon/bootstrap.js.
 */
/* global Zotero, Services, rootURI, addonID, addonVersion, LibrarySentinelCore */
(function (root) {
  "use strict";

  const PREF_PREFIX = "extensions.zotero.library-sentinel.";
  const PLUGIN_ID = "zotero-library-sentinel";
  const DEFAULT_VERSION = "1.3.14";
  const XHTML_NS = "http://www.w3.org/1999/xhtml";
  const MENU_CLASS = "zls-injected-menu";
  const PANE_SECTION_ID = "library-sentinel-pane";

  // ── Pure Host Helpers (unit-testable outside Zotero) ─────────────────────

  function safeGetField(item, fieldName) {
    if (!item) return "";
    if (typeof item.getField === "function") {
      try {
        const v = item.getField(fieldName, false, true);
        if (v !== undefined && v !== null) return String(v);
      } catch (_) {
        try {
          const v2 = item.getField(fieldName);
          if (v2 !== undefined && v2 !== null) return String(v2);
        } catch (__) {
          return "";
        }
      }
    }
    if (item[fieldName] !== undefined && item[fieldName] !== null) {
      return String(item[fieldName]);
    }
    return "";
  }

  function formatItemCreators(item) {
    if (!item) return "";
    if (typeof item.getCreators === "function") {
      try {
        const cs = item.getCreators() || [];
        return cs
          .map((c) => c.lastName || c.name || [c.firstName, c.lastName].filter(Boolean).join(" "))
          .filter(Boolean)
          .join(", ");
      } catch (_) {}
    }
    if (Array.isArray(item.creators)) {
      return item.creators
        .map((c) => (typeof c === "string" ? c : c.lastName || c.name || ""))
        .filter(Boolean)
        .join(", ");
    }
    return typeof item.creators === "string" ? item.creators : "";
  }

  function isLibraryEditable(libraryID, zotero) {
    const z = zotero || (typeof Zotero !== "undefined" ? Zotero : null);
    if (!z || !z.Libraries) return true;
    const lid = libraryID || z.Libraries.userLibraryID;
    if (!lid) return true;
    try {
      const lib = typeof z.Libraries.get === "function" ? z.Libraries.get(lid) : null;
      if (!lib) return true;
      if (lib.libraryType === "feed") return false;
      if (lib.editable === false) return false;
    } catch (_) {}
    return true;
  }

  function resolveLibraryScope(libraryID, zotero) {
    const z = zotero || (typeof Zotero !== "undefined" ? Zotero : null);
    const lid = Number(libraryID || 0);
    if (!lid || !z) return "users/0";
    try {
      if (z.Libraries && typeof z.Libraries.get === "function") {
        const lib = z.Libraries.get(lid);
        if (lib && lib.libraryType === "group") {
          const gid = Number(lib.groupID || lib.id || 0);
          if (gid > 0) return "groups/" + gid;
        }
      }
      if (z.Groups && typeof z.Groups.getGroupIDFromLibraryID === "function") {
        const gid = Number(z.Groups.getGroupIDFromLibraryID(lid) || 0);
        if (gid > 0) return "groups/" + gid;
      }
    } catch (_) {}
    return "users/0";
  }

  function ensureResearcherSuiteRegistry(hostObj, propName = "ResearcherSuiteRegistry") {
    const host = hostObj && (typeof hostObj === "object" || typeof hostObj === "function") ? hostObj : {};
    if (host[propName] && typeof host[propName].registerPlugin === "function") {
      const existing = host[propName];
      const extraListeners = new Set();
      const isDeadFn = (fn) => {
        try {
          return typeof Components !== "undefined" && Components.utils && typeof Components.utils.isDeadWrapper === "function" && Components.utils.isDeadWrapper(fn);
        } catch (_) {
          return false;
        }
      };
      const notifyExtra = (event, detail) => {
        for (const fn of [...extraListeners]) {
          if (isDeadFn(fn)) {
            extraListeners.delete(fn);
            continue;
          }
          try {
            fn(event, detail);
          } catch (e) {
            if (/dead object/i.test(String((e && e.message) || e || "")) || isDeadFn(fn)) {
              extraListeners.delete(fn);
            }
          }
        }
      };
      if (typeof existing.subscribe !== "function" && typeof existing.onChange !== "function") {
        const polyListeners = new Set();
        const notifyPoly = (event, detail) => {
          for (const fn of [...polyListeners]) {
            if (isDeadFn(fn)) {
              polyListeners.delete(fn);
              continue;
            }
            try {
              fn(event, detail);
            } catch (e) {
              if (/dead object/i.test(String((e && e.message) || e || "")) || isDeadFn(fn)) {
                polyListeners.delete(fn);
              }
            }
          }
        };
        existing.subscribe = function (listener) {
          if (typeof listener !== "function") return () => {};
          polyListeners.add(listener);
          extraListeners.add(listener);
          return () => {
            polyListeners.delete(listener);
            extraListeners.delete(listener);
          };
        };
        existing.onChange = existing.subscribe;
        if (!existing._aporiaNotifyingWrapped && !existing._ccNotifyingWrapped) {
          existing._aporiaNotifyingWrapped = true;
          const rawReg = existing.registerPlugin;
          const origRegister = rawReg.bind(existing);
          existing.registerPlugin = function (descriptor) {
            const res = origRegister(descriptor);
            if (res && typeof res === "object" && descriptor && typeof descriptor === "object") {
              try {
                for (const k of Object.keys(descriptor)) {
                  if (!(k in res)) res[k] = descriptor[k];
                }
              } catch (_) {}
            }
            notifyPoly("register", res || descriptor);
            return res;
          };
          if (existing.register === rawReg) existing.register = existing.registerPlugin;
          if (typeof existing.unregisterPlugin === "function") {
            const rawUnreg = existing.unregisterPlugin;
            const origUnregister = rawUnreg.bind(existing);
            existing.unregisterPlugin = function (id) {
              const res = origUnregister(id);
              notifyPoly("unregister", { id: String(id || "").trim() });
              return res;
            };
            if (existing.unregister === rawUnreg) existing.unregister = existing.unregisterPlugin;
          }
        }
      } else {
        if (typeof existing.subscribe !== "function" && typeof existing.onChange === "function") {
          existing.subscribe = existing.onChange;
        }
        if (typeof existing.onChange !== "function" && typeof existing.subscribe === "function") {
          existing.onChange = existing.subscribe;
        }
        if (!existing._aporiaExtraSubWrapped && !existing._ccExtraSubWrapped && typeof existing.subscribe === "function") {
          existing._aporiaExtraSubWrapped = true;
          const origSub = existing.subscribe.bind(existing);
          const wrappedSub = function (listener) {
            if (typeof listener !== "function") return () => {};
            extraListeners.add(listener);
            const unsubOrig = origSub(listener);
            return () => {
              extraListeners.delete(listener);
              if (typeof unsubOrig === "function") unsubOrig();
            };
          };
          existing.subscribe = wrappedSub;
          existing.onChange = wrappedSub;
        }
        if (!existing._aporiaCapPreservedWrapped && !existing._ccCapPreservedWrapped) {
          existing._aporiaCapPreservedWrapped = true;
          const rawReg = existing.registerPlugin;
          const origRegister = rawReg.bind(existing);
          existing.registerPlugin = function (descriptor) {
            const res = origRegister(descriptor);
            if (res && typeof res === "object" && descriptor && typeof descriptor === "object") {
              try {
                for (const k of Object.keys(descriptor)) {
                  if (!(k in res)) res[k] = descriptor[k];
                }
              } catch (_) {}
            }
            return res;
          };
          if (existing.register === rawReg) existing.register = existing.registerPlugin;
        }
      }
      if (typeof existing.getPlugin !== "function") {
        existing.getPlugin = function (id) {
          const cleanId = String(id || "").trim();
          const list = typeof existing.listPlugins === "function" ? existing.listPlugins() : [];
          return list.find((p) => p && String(p.id || "").trim() === cleanId) || null;
        };
      }
      if (typeof existing.registerAssetFolder !== "function" || typeof existing.listAssetFolders !== "function") {
        const extraFolders = new Map();
        if (typeof existing.registerAssetFolder !== "function") {
          existing.registerAssetFolder = function (folderPath, meta = {}) {
            const clean = String(folderPath || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").trim();
            if (!clean) return false;
            extraFolders.set(clean.toLowerCase(), Object.assign({ path: clean }, meta || {}));
            notifyExtra("registerAssetFolder", { path: clean });
            return true;
          };
        }
        if (typeof existing.listAssetFolders !== "function") {
          existing.listAssetFolders = function () {
            const out = new Map();
            for (const [k, v] of extraFolders.entries()) out.set(k, v);
            for (const p of typeof existing.listPlugins === "function" ? existing.listPlugins() : []) {
              const folders = [];
              if (Array.isArray(p.assetFolders)) folders.push(...p.assetFolders);
              if (typeof p.getAssetFolders === "function") {
                try {
                  const dyn = p.getAssetFolders();
                  if (Array.isArray(dyn)) folders.push(...dyn);
                } catch (_) {}
              }
              for (const f of folders) {
                const rawPath = typeof f === "string" ? f : f && f.path;
                const clean = String(rawPath || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").trim();
                if (!clean) continue;
                const key = clean.toLowerCase();
                if (!out.has(key)) {
                  out.set(key, {
                    path: clean,
                    pluginId: p.id,
                    category: typeof f === "object" && f ? String(f.category || "") : "",
                  });
                }
              }
            }
            return [...out.values()];
          };
        }
      }
      if (typeof existing.getEgoNeighbors !== "function") {
        existing.getEgoNeighbors = function (keyOrPath, opts = {}) {
          const list = typeof existing.listPlugins === "function" ? existing.listPlugins() : [];
          for (const p of list) {
            if (p && typeof p.getEgoNeighbors === "function") {
              try {
                const res = p.getEgoNeighbors(keyOrPath, opts);
                if (Array.isArray(res) && res.length) return res;
              } catch (_) {}
            }
          }
          return [];
        };
      }
      if (typeof existing.focusPaper !== "function") {
        existing.focusPaper = function (keyOrPath, opts = {}) {
          const list = typeof existing.listPlugins === "function" ? existing.listPlugins() : [];
          for (const p of list) {
            if (p && typeof p.focusPaper === "function") {
              try {
                return p.focusPaper(keyOrPath, opts);
              } catch (_) {}
            }
          }
          return false;
        };
      }
      return existing;
    }

    const plugins = new Map();
    const extraAssetFolders = new Map();
    const listeners = new Set();
    const notify = (event, detail) => {
      for (const fn of [...listeners]) {
        try {
          if (typeof Components !== "undefined" && Components.utils && typeof Components.utils.isDeadWrapper === "function" && Components.utils.isDeadWrapper(fn)) {
            listeners.delete(fn);
            continue;
          }
          fn(event, detail);
        } catch (e) {
          if (/dead object/i.test(String((e && e.message) || e || ""))) {
            listeners.delete(fn);
          }
        }
      }
    };
    const registerPlugin = function (descriptor) {
      if (!descriptor || typeof descriptor !== "object" || !descriptor.id) {
        throw new Error("Suite plugin descriptor requires a non-empty id");
      }
      const id = String(descriptor.id).trim();
      const entry = Object.assign({}, descriptor, {
        id,
        name: String(descriptor.name || id).trim(),
        layer: Number.isFinite(Number(descriptor.layer)) ? Number(descriptor.layer) : 99,
        version: String(descriptor.version || "").trim(),
        assetFolders: Array.isArray(descriptor.assetFolders) ? descriptor.assetFolders.slice() : [],
        registeredAt: new Date().toISOString(),
      });
      plugins.set(id, entry);
      notify("register", entry);
      return entry;
    };
    const unregisterPlugin = function (id) {
      const key = String(id || "").trim();
      if (!plugins.has(key)) return false;
      const prev = plugins.get(key);
      plugins.delete(key);
      notify("unregister", prev);
      return true;
    };
    const getPlugin = function (id) {
      return plugins.get(String(id || "").trim()) || null;
    };
    const listPlugins = function () {
      return [...plugins.values()].sort((a, b) => a.layer - b.layer || a.name.localeCompare(b.name));
    };
    const subscribe = function (fn) {
      if (typeof fn !== "function") return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    };
    const registry = {
      version: "1.3",
      plugins,
      registerPlugin,
      unregisterPlugin,
      getPlugin,
      listPlugins,
      register: registerPlugin,
      unregister: unregisterPlugin,
      list: listPlugins,
      subscribe,
      onChange: subscribe,
      registerAssetFolder(folderPath, meta = {}) {
        const clean = String(folderPath || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").trim();
        if (!clean) return false;
        extraAssetFolders.set(clean.toLowerCase(), Object.assign({ path: clean }, meta || {}));
        notify("registerAssetFolder", { path: clean });
        return true;
      },
      listAssetFolders() {
        const out = new Map();
        for (const [k, v] of extraAssetFolders.entries()) out.set(k, v);
        for (const p of plugins.values()) {
          const folders = [];
          if (Array.isArray(p.assetFolders)) folders.push(...p.assetFolders);
          if (typeof p.getAssetFolders === "function") {
            try {
              const dyn = p.getAssetFolders();
              if (Array.isArray(dyn)) folders.push(...dyn);
            } catch (_) {}
          }
          for (const f of folders) {
            const rawPath = typeof f === "string" ? f : f && f.path;
            const clean = String(rawPath || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").trim();
            if (!clean) continue;
            const k = clean.toLowerCase();
            if (!out.has(k)) {
              out.set(k, {
                path: clean,
                pluginId: p.id,
                category: typeof f === "object" && f ? String(f.category || "") : "",
              });
            }
          }
        }
        return [...out.values()];
      },
      getEgoNeighbors(keyOrPath, opts = {}) {
        for (const p of listPlugins()) {
          if (p && typeof p.getEgoNeighbors === "function") {
            try {
              const res = p.getEgoNeighbors(keyOrPath, opts);
              if (Array.isArray(res) && res.length) return res;
            } catch (_) {}
          }
        }
        return [];
      },
      focusPaper(keyOrPath, opts = {}) {
        for (const p of listPlugins()) {
          if (p && typeof p.focusPaper === "function") {
            try {
              return p.focusPaper(keyOrPath, opts);
            } catch (_) {}
          }
        }
        return false;
      },
    };
    host[propName] = registry;
    return registry;
  }

  function normalizeZoteroItem(item, zotero, preloadedAttachments) {
    if (!item) return null;
    const itemType = (typeof item.itemType === "string" && item.itemType)
      || (zotero && zotero.ItemTypes && typeof zotero.ItemTypes.getName === "function" && item.itemTypeID
        ? zotero.ItemTypes.getName(item.itemTypeID)
        : "");
    const skip = itemType === "attachment" || itemType === "note" || itemType === "annotation";
    if (skip) return null;

    let hasPdf = Boolean(item.hasPdf);
    if (!hasPdf && typeof item.getAttachments === "function" && (preloadedAttachments || (zotero && zotero.Items))) {
      try {
        const attIds = item.getAttachments() || [];
        for (let i = 0; i < attIds.length; i++) {
          const att = preloadedAttachments ? preloadedAttachments.get(attIds[i]) : zotero.Items.get(attIds[i]);
          if (att && !att.deleted && typeof att.isPDFAttachment === "function" && att.isPDFAttachment()) {
            hasPdf = true;
            break;
          }
        }
      } catch (_) {}
    }

    const extra = safeGetField(item, "extra");
    const ckMatch = /^\s*(?:Citation Key|tex\.ids)\s*:\s*([^\s,;]+)/im.exec(extra);
    const citekey = safeGetField(item, "citationKey") || (ckMatch ? ckMatch[1] : "");
    const rawDate = safeGetField(item, "date");
    const yrMatch = /\b(1[5-9]\d{2}|20\d{2})\b/.exec(rawDate);

    let rawTags = [];
    if (typeof item.getTags === "function" && (typeof item.isDataLoaded !== "function" || item.isDataLoaded("tags"))) {
      try {
        rawTags = item.getTags() || [];
      } catch (_) {}
    } else if (Array.isArray(item.tags)) {
      rawTags = item.tags;
    }

    const resolvedLibID = item.libraryID || (zotero && zotero.Libraries && zotero.Libraries.userLibraryID) || 1;
    return {
      id: String(item.libraryID || 0) + ":" + String(item.key || item.id || ""),
      itemID: item.id || null,
      key: String(item.key || ""),
      libraryID: resolvedLibID,
      libraryScope: resolveLibraryScope(resolvedLibID, zotero),
      itemType: itemType || "document",
      title: safeGetField(item, "title"),
      creators: formatItemCreators(item),
      year: yrMatch ? yrMatch[1] : "",
      date: rawDate,
      doi: safeGetField(item, "DOI") || safeGetField(item, "doi"),
      url: safeGetField(item, "url"),
      publicationTitle: safeGetField(item, "publicationTitle") || safeGetField(item, "bookTitle") || safeGetField(item, "proceedingsTitle"),
      publisher: safeGetField(item, "publisher"),
      volume: safeGetField(item, "volume"),
      issue: safeGetField(item, "issue"),
      pages: safeGetField(item, "pages"),
      extra,
      citekey,
      hasPdf,
      tags: rawTags,
    };
  }

  function appendExtraLineNonDestructive(existingExtra, newLine) {
    const cur = String(existingExtra || "").trim();
    const line = String(newLine || "").trim();
    if (!line) return cur;
    if (cur.toLowerCase().indexOf(line.toLowerCase()) !== -1) return cur;
    return cur ? cur + "\n" + line : line;
  }

  function buildApplyUpgradePreview(item, mergePlan, zotero) {
    const norm = normalizeZoteroItem(item, zotero) || {};
    const fields = Object.assign({}, (mergePlan && mergePlan.updates) || {});
    const extraAfter = mergePlan && mergePlan.extraLine
      ? appendExtraLineNonDestructive(norm.extra, mergePlan.extraLine)
      : norm.extra;
    return {
      itemKey: norm.key || "",
      fieldsToSet: fields,
      extraAfter,
      preserved: (mergePlan && mergePlan.preserved) || ["notes", "annotations", "attachments", "tags", "collections"],
    };
  }

  const pureExports = {
    PLUGIN_ID,
    PREF_PREFIX,
    DEFAULT_VERSION,
    isLibraryEditable,
    resolveLibraryScope,
    ensureResearcherSuiteRegistry,
    normalizeZoteroItem,
    appendExtraLineNonDestructive,
    buildApplyUpgradePreview,
  };

  if (typeof module === "object" && module && module.exports) {
    module.exports = pureExports;
  }

  // Stop here when loaded under Node tests without Zotero host globals.
  if (typeof Zotero === "undefined") return;

  // ── Zotero 7–11 Runtime Lifecycle ────────────────────────────────────────

  const core = typeof LibrarySentinelCore !== "undefined" ? LibrarySentinelCore : null;
  const _registeredMenus = [];
  const _registeredMenuIds = [];
  let _usingMenuManager = false;
  let _menusConsolidated = false;
  let _unsubSuiteRegistry = null;
  let _sentinelWin = null;
  let _paneRegisteredID = null;
  let _prefPaneID = null;
  let _customColumnID = null;
  let _readerMenuHandler = null;

  function isMenuConsolidated() {
    try {
      return Boolean(
        Zotero.ResearcherSuiteRegistry &&
        typeof Zotero.ResearcherSuiteRegistry.isMenuConsolidated === "function" &&
        Zotero.ResearcherSuiteRegistry.isMenuConsolidated()
      );
    } catch (_) {
      return false;
    }
  }

  function getPref(key, fallback) {
    try {
      const val = Zotero.Prefs.get(PREF_PREFIX + key, true);
      return val !== undefined ? val : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function setPref(key, value) {
    try {
      Zotero.Prefs.set(PREF_PREFIX + key, value, true);
    } catch (_) {}
  }

  function notify(title, body) {
    try {
      const pw = new Zotero.ProgressWindow({ closeOnClick: true });
      pw.changeHeadline(title);
      if (body) new pw.ItemProgress("", body);
      pw.show();
      pw.startCloseTimer(4000);
    } catch (_) {}
  }

  async function batchLoadAttachmentsMap(rawItems) {
    const attIdSet = new Set();
    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      if (!it || (typeof it.isRegularItem === "function" && !it.isRegularItem())) continue;
      if (typeof it.getAttachments !== "function") continue;
      try {
        const ids = it.getAttachments() || [];
        for (let j = 0; j < ids.length; j++) {
          if (ids[j] != null) attIdSet.add(ids[j]);
        }
      } catch (_) {}
    }
    const map = new Map();
    const allAttIds = [...attIdSet];
    if (!allAttIds.length || !Zotero.Items) return map;
    if (typeof Zotero.Items.getAsync === "function") {
      try {
        const loaded = (await Zotero.Items.getAsync(allAttIds)) || [];
        for (let i = 0; i < loaded.length; i++) {
          const att = loaded[i];
          if (att && att.id != null) map.set(att.id, att);
        }
        return map;
      } catch (_) {}
    }
    for (let i = 0; i < allAttIds.length; i++) {
      try {
        const att = Zotero.Items.get(allAttIds[i]);
        if (att && att.id != null) map.set(att.id, att);
      } catch (_) {}
    }
    return map;
  }

  function resolveScopeLibraryID(scope) {
    if (scope && typeof scope === "object" && !Array.isArray(scope) && scope.libraryID) {
      return scope.libraryID;
    }
    try {
      const zp = Zotero.getActiveZoteroPane?.();
      if (zp && typeof zp.getSelectedLibraryIDs === "function") {
        const selLibs = zp.getSelectedLibraryIDs();
        if (Array.isArray(selLibs) && selLibs.length && selLibs[0]) return selLibs[0];
      }
      if (zp && typeof zp.getSelectedLibraryID === "function") {
        const selLib = zp.getSelectedLibraryID();
        if (selLib) return selLib;
      }
    } catch (_) {}
    return Zotero.Libraries.userLibraryID;
  }

  async function collectItemsForScope(scope) {
    let rawItems = [];
    if (scope && typeof scope.getChildItems === "function") {
      rawItems = scope.getChildItems() || [];
    } else if (Array.isArray(scope)) {
      rawItems = scope;
    } else {
      const libID = resolveScopeLibraryID(scope);
      rawItems = await Zotero.Items.getAll(libID, true, false);
    }
    const attMap = await batchLoadAttachmentsMap(rawItems);
    const out = [];
    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      if (!it || it.deleted || (typeof it.isRegularItem === "function" && !it.isRegularItem())) continue;
      const norm = normalizeZoteroItem(it, Zotero, attMap);
      if (norm) out.push(norm);
    }
    return { rows: out, rawItems, attMap };
  }

  let _cachedAuditItems = [];
  let _lastAuditReport = null;
  let _lazyPaneAuditInFlight = false;

  async function auditLibrary(scope) {
    if (!core) return null;
    const { rows, rawItems, attMap } = await collectItemsForScope(scope);
    _cachedAuditItems = Array.isArray(rows) ? rows.slice() : [];
    const extraProperNouns = getPref("extraProperNouns", "");
    const mailto = getPref("mailto", "");
    const baseReport = core.auditLibraryHygiene(rows, { extraProperNouns, mailto });
    const tagCollisions = typeof core.detectTagCaseCollisions === "function" ? core.detectTagCaseCollisions(rows) : [];
    const parentById = new Map();
    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      if (it && it.id != null) parentById.set(it.id, it);
    }
    const attachments = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r.itemID || !Zotero.Items) continue;
      const parent = parentById.get(r.itemID) || Zotero.Items.get(r.itemID);
      if (!parent || typeof parent.getAttachments !== "function") continue;
      const attIds = parent.getAttachments() || [];
      for (let a = 0; a < attIds.length; a++) {
        const att = attMap.get(attIds[a]) || Zotero.Items.get(attIds[a]);
        if (!att || att.deleted || typeof att.isPDFAttachment !== "function" || !att.isPDFAttachment()) continue;
        let fn = "";
        try {
          fn = att.attachmentFilename || "";
        } catch (_) {
          // Cross-OS linked file paths (e.g. Windows B:\... on Linux) throw NS_ERROR_FILE_UNRECOGNIZED_PATH
          fn = "";
        }
        if (!fn) continue;
        attachments.push({
          id: att.id,
          key: att.key,
          parentKey: r.key,
          filename: fn,
          title: r.title,
          creators: r.creators,
          year: r.year,
          citekey: r.citekey,
        });
      }
    }
    const renamePattern = String(getPref("attachmentRenamePattern", "{{authorYear}} - {{title}}") || "{{authorYear}} - {{title}}");
    const attachmentRenames = typeof core.lintAttachmentFilenames === "function"
      ? core.lintAttachmentFilenames(attachments, { pattern: renamePattern, onlyOpaque: true })
      : [];
    const finalReport = Object.assign({}, baseReport, {
      tagCollisions,
      attachmentRenames,
      summary: Object.assign({}, baseReport.summary, {
        tagCollisionCount: tagCollisions.length,
        attachmentRenameCount: attachmentRenames.length,
      }),
    });
    _lastAuditReport = finalReport;
    try {
      setPref("lastAuditSummaryJson", JSON.stringify(finalReport.summary || {}));
    } catch (_) {}
    return finalReport;
  }

  async function mergeTagCollisionGroup(variants, canonicalTag, scope) {
    const canon = String(canonicalTag || "").trim();
    const varList = (Array.isArray(variants) ? variants : []).map((v) => String(typeof v === "string" ? v : (v && v.tag) || "").trim()).filter((t) => t && t !== canon);
    if (!canon || !varList.length) return { updatedItems: 0, skippedReadOnly: 0 };
    let rawItems = [];
    if (scope && typeof scope.getChildItems === "function") rawItems = scope.getChildItems() || [];
    else if (Array.isArray(scope)) rawItems = scope;
    else rawItems = await Zotero.Items.getAll(resolveScopeLibraryID(scope), true, false);
    let updatedItems = 0;
    let skippedReadOnly = 0;
    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      if (!it || it.deleted || typeof it.getTags !== "function" || typeof it.removeTag !== "function" || typeof it.addTag !== "function") continue;
      if (!isLibraryEditable(it.libraryID, Zotero)) {
        skippedReadOnly++;
        continue;
      }
      const curTags = (it.getTags() || []).map((t) => (typeof t === "string" ? t : t.tag));
      let touched = false;
      for (let v = 0; v < varList.length; v++) {
        if (curTags.includes(varList[v])) {
          it.removeTag(varList[v]);
          touched = true;
        }
      }
      if (touched) {
        it.addTag(canon);
        await it.saveTx();
        updatedItems++;
      }
    }
    return { updatedItems, skippedReadOnly, canonicalTag: canon };
  }

  async function applyAttachmentFilename(attID, proposedFilename) {
    const nextName = String(proposedFilename || "").trim();
    if (!attID || !nextName || !Zotero.Items) return { renamed: false };
    // Reject path traversal, path separators, NUL/control characters, leading dots, and OS-reserved names (B3-W2-FA-42)
    if (
      /[/\\:\0-\x1f]/.test(nextName) ||
      nextName.includes("..") ||
      nextName.startsWith(".") ||
      /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(nextName)
    ) {
      return { renamed: false, reason: "unsafe-filename" };
    }
    const att = (typeof Zotero.Items.getAsync === "function" ? await Zotero.Items.getAsync(attID) : null) || Zotero.Items.get(attID);
    if (!att || att.deleted) return { renamed: false };
    if (!isLibraryEditable(att.libraryID, Zotero)) {
      return { renamed: false, skippedReadOnly: true };
    }
    const isEligibleFile = Boolean(att.isImportedAttachment?.() || att.isLinkedFileAttachment?.());
    if (!isEligibleFile) {
      return { renamed: false, reason: "not-local-file-attachment" };
    }
    const filePath = typeof att.getFilePathAsync === "function" ? await att.getFilePathAsync() : "";
    if (!filePath) {
      return { renamed: false, reason: "file-not-available" };
    }
    if (typeof att.renameAttachmentFile !== "function") {
      return { renamed: false, reason: "rename-unsupported" };
    }
    const res = await att.renameAttachmentFile(nextName);
    if (res === true || res === 0) {
      att.setField("title", nextName);
      await att.saveTx();
      return { renamed: true, filename: nextName };
    }
    return { renamed: false, reason: "rename-failed" };
  }

  async function registerPrefPane() {
    if (_prefPaneID || !Zotero.PreferencePanes || typeof Zotero.PreferencePanes.register !== "function") return;
    try {
      _prefPaneID = await Zotero.PreferencePanes.register({
        pluginID: addonID || "zotero-library-sentinel@asstrole",
        src: rootURI + "content/preferences.xhtml",
        scripts: [
          rootURI + "content/pipeline-guide-core.js",
          rootURI + "content/pipeline-guide-zotero.js",
          rootURI + "content/preferences.js",
        ],
        stylesheets: [rootURI + "content/pipeline-guide-zotero.css"],
        label: "Library Sentinel",
        image: rootURI + "content/icons/icon.svg",
      });
    } catch (_) {}
  }

  function unregisterPrefPane() {
    if (_prefPaneID && Zotero.PreferencePanes && typeof Zotero.PreferencePanes.unregister === "function") {
      try {
        Zotero.PreferencePanes.unregister(_prefPaneID);
      } catch (_) {}
      _prefPaneID = null;
    }
  }

  async function syncCustomColumn() {
    const colMgr =
      (Zotero.ItemTreeColumns && typeof Zotero.ItemTreeColumns.register === "function")
        ? {
            register: (opts) => Zotero.ItemTreeColumns.register(opts),
            unregister: (id) => (typeof Zotero.ItemTreeColumns.unregister === "function" ? Zotero.ItemTreeColumns.unregister(id) : undefined),
            isModern: true,
          }
        : (Zotero.ItemTreeManager && typeof Zotero.ItemTreeManager.registerColumn === "function")
        ? {
            register: (opts) => Zotero.ItemTreeManager.registerColumn(opts),
            unregister: (id) => (typeof Zotero.ItemTreeManager.unregisterColumn === "function" ? Zotero.ItemTreeManager.unregisterColumn(id) : undefined),
            isModern: false,
          }
        : null;
    if (!colMgr) return;
    const enabled = getPref("enableCustomColumn", true) !== false;
    if (!enabled && _customColumnID) {
      try {
        await colMgr.unregister(_customColumnID);
      } catch (_) {}
      _customColumnID = null;
      return;
    }
    if (enabled && !_customColumnID) {
      try {
        const zMajor = (Zotero && Zotero.version) ? (parseInt(String(Zotero.version), 10) || 0) : 0;
        const colOpts = {
          dataKey: "zls-hygiene-status",
          label: "Hygiene",
          pluginID: addonID || "zotero-library-sentinel@asstrole",
          enabledTreeIDs: ["main"],
          showInColumnPicker: true,
          columnPickerSubMenu: false,
          zoteroPersist: ["width", "hidden", "sortDirection"],
          dataProvider: (() => {
            const colCache = new Map();
            let cachedExtra = null;
            return (item) => {
              try {
                if (!core || !item || !item.isRegularItem || !item.isRegularItem()) return "";
                const extra = getPref("extraProperNouns", "");
                if (extra !== cachedExtra) {
                  colCache.clear();
                  cachedExtra = extra;
                }
                const attIds = typeof item.getAttachments === "function" ? item.getAttachments() || [] : [];
                const sig = `${item.dateModified || ""}|${item.version || 0}|${attIds.join(",")}`;
                const hit = colCache.get(item.id);
                if (hit && hit.sig === sig) return hit.val;
                const title = String(item.getField?.("title") || "");
                const itemType = String(item.itemType || "");
                const lint = core.lintApa7Title({ title, itemType }, { extraProperNouns: extra });
                let val = "OK";
                if (lint && lint.titleChanged) {
                  val = "APA 7";
                } else {
                  let hasPdf = false;
                  for (let i = 0; i < attIds.length; i++) {
                    const att = Zotero.Items.get(attIds[i]);
                    if (att && !att.deleted && typeof att.isPDFAttachment === "function" && att.isPDFAttachment()) {
                      hasPdf = true;
                      break;
                    }
                  }
                  if (!hasPdf) val = "No PDF";
                }
                if (colCache.size > 5000) colCache.clear();
                colCache.set(item.id, { sig, val });
                return val;
              } catch (_) {
                return "";
              }
            };
          })(),
        };
        if (!colMgr.isModern && zMajor > 0 && zMajor < 8) {
          colOpts.defaultIn = ["default"];
        }
        _customColumnID = await colMgr.register(colOpts);
      } catch (_) {}
    }
  }

  async function applyApa7TitleToItem(item) {
    if (!core || !item || (typeof item.isRegularItem === "function" && !item.isRegularItem())) return { changed: false };
    if (!isLibraryEditable(item.libraryID, Zotero)) return { changed: false, skippedReadOnly: true };
    const norm = normalizeZoteroItem(item, Zotero);
    if (!norm) return { changed: false };
    const res = core.toApa7SentenceCase(norm.title, { extraProperNouns: getPref("extraProperNouns", "") });
    if (!res.changed) return { changed: false, title: norm.title };
    item.setField("title", res.proposed);
    await item.saveTx();
    return { changed: true, from: res.original, to: res.proposed };
  }

  async function checkPreprintUpgrade(item) {
    if (!core || !item) return { isPreprint: false };
    const norm = normalizeZoteroItem(item, Zotero);
    if (!norm) return { isPreprint: false };
    const pp = core.detectPreprintSource(norm, { mailto: getPref("mailto", "") });
    if (!pp.isPreprint || !pp.lookupUrl) return { isPreprint: false };
    const xhr = await Zotero.HTTP.request("GET", pp.lookupUrl, {
      responseType: "json",
      headers: { Accept: "application/json" },
    });
    const json = xhr && xhr.response ? xhr.response : {};
    const cand = core.parsePublishedUpgradeCandidate(json, "crossref", pp);
    if (!cand) return { isPreprint: true, preprint: pp, candidate: null, plan: null };
    const plan = core.planPreprintUpgradeMerge(norm, cand);
    return { isPreprint: true, preprint: pp, candidate: cand, plan };
  }

  async function applyPreprintUpgradeToItem(item, mergePlan) {
    if (!item || !mergePlan || !mergePlan.updates) return false;
    if (!isLibraryEditable(item.libraryID, Zotero)) return false;
    const prev = buildApplyUpgradePreview(item, mergePlan, Zotero);
    if (prev.fieldsToSet.itemType && Zotero.ItemTypes && typeof Zotero.ItemTypes.getID === "function") {
      const tid = Zotero.ItemTypes.getID(prev.fieldsToSet.itemType);
      if (tid) item.setType(tid);
    }
    const keys = Object.keys(prev.fieldsToSet);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === "itemType") continue;
      const zField = k === "doi" ? "DOI" : k;
      try {
        item.setField(zField, prev.fieldsToSet[k]);
      } catch (_) {}
    }
    if (prev.extraAfter !== undefined && mergePlan.extraLine) {
      item.setField("extra", prev.extraAfter);
    }
    await item.saveTx();
    return true;
  }

  async function searchCitationChaser(rawText) {
    if (!core) return { parsed: null, candidates: [], errors: ["LibrarySentinelCore unavailable."] };
    const parsed = core.parseSelectedReferenceText(rawText);
    if (!parsed.cleaned) return { parsed, candidates: [], errors: ["Paste or select a reference to search."] };
    const mailto = getPref("mailto", "");
    const extraProperNouns = getPref("extraProperNouns", "");
    const parseOpts = {
      libraryItems: _cachedAuditItems,
      extraProperNouns,
    };
    const urls = core.buildCitationChaserLookupUrls(parsed, { mailto });
    const candidates = [];
    const errors = [];

    const fetchJson = async (url) => {
      const xhr = await Zotero.HTTP.request("GET", url, {
        responseType: "json",
        headers: { Accept: "application/json" },
      });
      return xhr && xhr.response ? xhr.response : null;
    };

    if (urls.crossrefUrl) {
      try {
        const crJson = await fetchJson(urls.crossrefUrl);
        const crCand = core.parseCitationChaserCandidate(crJson, "crossref", parseOpts);
        if (crCand) candidates.push(crCand);
      } catch (e) {
        errors.push("Crossref: " + String((e && e.message) || e));
      }
    }

    if (urls.openAlexUrl) {
      try {
        const oaJson = await fetchJson(urls.openAlexUrl);
        const oaCand = core.parseCitationChaserCandidate(oaJson, "openalex", parseOpts);
        if (oaCand) {
          const dupIdx = oaCand.doi
            ? candidates.findIndex((c) => c.doi && c.doi.toLowerCase() === oaCand.doi.toLowerCase())
            : candidates.findIndex(
                (c) =>
                  !c.doi &&
                  String(c.title || "").slice(0, 32).toLowerCase() === String(oaCand.title || "").slice(0, 32).toLowerCase()
              );
          if (dupIdx !== -1) {
            const target = candidates[dupIdx];
            target.source = "crossref+openalex";
            if (!target.oaPdfUrl && oaCand.oaPdfUrl) {
              target.oaPdfUrl = oaCand.oaPdfUrl;
              target.oaSource = oaCand.oaSource || "openalex";
            }
            if (!target.openAlexId && oaCand.openAlexId) target.openAlexId = oaCand.openAlexId;
            if (!target.openAlexUrl && oaCand.openAlexUrl) target.openAlexUrl = oaCand.openAlexUrl;
            if (!target.abstractText && oaCand.abstractText) target.abstractText = oaCand.abstractText;
            if ((oaCand.citedByCount || 0) > (target.citedByCount || 0)) target.citedByCount = oaCand.citedByCount;
            if (!target.existingItem && oaCand.existingItem) target.existingItem = oaCand.existingItem;
          } else {
            candidates.push(oaCand);
          }
        }
      } catch (e) {
        errors.push("OpenAlex: " + String((e && e.message) || e));
      }
    }

    if (mailto) {
      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        if (!c.doi || c.oaPdfUrl) continue;
        const upUrl = core.buildUnpaywallLookupUrl(c.doi, mailto);
        if (!upUrl) continue;
        try {
          const upJson = await fetchJson(upUrl);
          const pdfUrl = core.extractUnpaywallPdfUrl(upJson);
          if (pdfUrl) {
            c.oaPdfUrl = pdfUrl;
            c.oaSource = "unpaywall";
          }
        } catch (_) {}
      }
    }

    return { parsed, candidates, errors, urls };
  }

  async function importChasedReference(candidate, opts) {
    if (!core || !candidate) return { ok: false, error: "No candidate selected." };
    const o = opts || {};
    const libID = o.libraryID || Zotero.Libraries.userLibraryID;
    if (!isLibraryEditable(libID, Zotero)) {
      return { ok: false, skippedReadOnly: true, error: "Target Zotero library is read-only." };
    }
    let citingItem = null;
    let citingItemUri = "";
    if (o.citingItemID && Zotero.Items) {
      try {
        citingItem = await (typeof Zotero.Items.getAsync === "function"
          ? Zotero.Items.getAsync(o.citingItemID)
          : Zotero.Items.get(o.citingItemID));
        if (citingItem && Zotero.URI && typeof Zotero.URI.getItemURI === "function") {
          citingItemUri = Zotero.URI.getItemURI(citingItem) || "";
        }
      } catch (_) {}
    }

    const plan = core.planZoteroImportItem(candidate, {
      citingItemUri,
      linkDcRelation: o.linkDcRelation !== false,
      via: o.via || "",
      applyApa7Title: o.applyApa7Title === true,
      extraProperNouns: getPref("extraProperNouns", ""),
      extraTags: Array.isArray(o.extraTags) ? o.extraTags : [],
    });

    // Secondary Unpaywall OA-PDF lookup when OpenAlex/Crossref lacked a direct PDF link
    if (o.attachOaPdf !== false && !plan.oaPdfUrl && plan.fields && plan.fields.DOI) {
      const mailto = getPref("mailto", "");
      const upUrl = mailto ? core.buildUnpaywallLookupUrl(plan.fields.DOI, mailto) : "";
      if (upUrl) {
        try {
          const xhr = await Zotero.HTTP.request("GET", upUrl, {
            responseType: "json",
            headers: { Accept: "application/json" },
          });
          const upPdf = core.extractUnpaywallPdfUrl(xhr && xhr.response ? xhr.response : null);
          if (upPdf) {
            plan.oaPdfUrl = upPdf;
            plan.oaSource = "unpaywall";
          }
        } catch (_) {}
      }
    }

    const libObj = Zotero.Libraries && typeof Zotero.Libraries.get === "function" ? Zotero.Libraries.get(libID) : null;
    const isGroupLib = Boolean(libObj && libObj.libraryType === "group");
    const libName = String((libObj && libObj.name) || (libID === Zotero.Libraries.userLibraryID ? "My Library" : "Shared Library"));
    const canAttachFiles = Boolean(!libObj || libObj.filesEditable !== false);

    let resolvedCollectionID = o.collectionID || null;
    let resolvedCollectionName = "";
    if (!resolvedCollectionID && o.targetCollectionMode === "inbox") {
      const inboxRes = await ensureFrontierInboxCollection(o.inboxCollectionName || "_Frontier_Inbox", libID);
      if (inboxRes && inboxRes.id) {
        resolvedCollectionID = inboxRes.id;
        resolvedCollectionName = inboxRes.name || "_Frontier_Inbox";
      }
    } else if (resolvedCollectionID && Zotero.Collections && typeof Zotero.Collections.get === "function") {
      try {
        const colObj = Zotero.Collections.get(resolvedCollectionID);
        if (colObj && colObj.name) resolvedCollectionName = colObj.name;
      } catch (_) {}
    }
    const displayCollectionName = isGroupLib
      ? (resolvedCollectionName ? (libName + " / " + resolvedCollectionName) : (libName + " (Root)"))
      : (resolvedCollectionName || libName);

    const newItem = new Zotero.Item(plan.itemType || "journalArticle");
    newItem.libraryID = libID;
    const fieldKeys = Object.keys(plan.fields || {});
    for (let i = 0; i < fieldKeys.length; i++) {
      const k = fieldKeys[i];
      const v = plan.fields[k];
      if (!v) continue;
      if (k === "publicationTitle") {
        if (plan.itemType === "bookSection") {
          try { newItem.setField("bookTitle", v); } catch (_) {}
          continue;
        }
        if (plan.itemType === "conferencePaper") {
          try { newItem.setField("proceedingsTitle", v); } catch (_) {}
          continue;
        }
        if (plan.itemType === "preprint") {
          try { newItem.setField("repository", v); } catch (_) {}
          continue;
        }
        if (plan.itemType === "report") {
          try { newItem.setField("institution", v); } catch (_) {}
          continue;
        }
        if (plan.itemType === "thesis") {
          try { newItem.setField("university", v); } catch (_) {}
          continue;
        }
        if (plan.itemType === "webpage") {
          try { newItem.setField("websiteTitle", v); } catch (_) {}
          continue;
        }
      }
      if ((k === "publicationTitle" || k === "volume" || k === "issue") && plan.itemType === "book") {
        continue;
      }
      try { newItem.setField(k, v); } catch (_) {}
    }
    if (Array.isArray(plan.creators) && plan.creators.length && typeof newItem.setCreators === "function") {
      try { newItem.setCreators(plan.creators); } catch (_) {}
    }
    if (Array.isArray(plan.tags)) {
      for (let i = 0; i < plan.tags.length; i++) {
        try { newItem.addTag(plan.tags[i]); } catch (_) {}
      }
    }
    if (resolvedCollectionID && typeof newItem.addToCollection === "function") {
      try { newItem.addToCollection(resolvedCollectionID); } catch (_) {}
    }
    try {
      await newItem.saveTx();
    } catch (e) {
      return { ok: false, error: "Could not save imported reference: " + String((e && e.message) || e) };
    }

    let attachedPdf = false;
    let attachmentID = null;
    let pdfError = "";
    if (o.attachOaPdf !== false && plan.oaPdfUrl && !canAttachFiles) {
      pdfError = "Target shared library does not permit file attachments.";
    } else if (o.attachOaPdf !== false && canAttachFiles && plan.oaPdfUrl && Zotero.Attachments && typeof Zotero.Attachments.importFromURL === "function") {
      try {
        const createdAtt = await Zotero.Attachments.importFromURL({
          url: plan.oaPdfUrl,
          parentItemID: newItem.id,
          contentType: "application/pdf",
          title: "Open-Access PDF (" + (plan.oaSource || "OA") + ")",
        });
        attachedPdf = true;
        attachmentID = (createdAtt && createdAtt.id) || null;
      } catch (e) {
        pdfError = String((e && e.message) || e);
      }
    }

    let linkedRelation = false;
    if (o.linkDcRelation !== false && citingItem && typeof newItem.addRelatedItem === "function") {
      try {
        newItem.addRelatedItem(citingItem);
        await newItem.saveTx();
        if (typeof citingItem.addRelatedItem === "function") {
          citingItem.addRelatedItem(newItem);
          await citingItem.saveTx();
        }
        linkedRelation = true;
      } catch (_) {}
    }

    try {
      const normImported = normalizeZoteroItem(newItem, Zotero);
      if (normImported) {
        if (attachedPdf) normImported.hasPdf = true;
        const existingIdx = _cachedAuditItems.findIndex((x) => x && (x.itemID === newItem.id || (newItem.key && x.key === newItem.key)));
        if (existingIdx >= 0) _cachedAuditItems[existingIdx] = normImported;
        else _cachedAuditItems.push(normImported);
      }
    } catch (_) {}

    return {
      ok: true,
      itemID: newItem.id,
      itemKey: newItem.key || "",
      libraryID: libID,
      libraryName: libName,
      isGroupLibrary: isGroupLib,
      collectionID: resolvedCollectionID,
      collectionName: displayCollectionName,
      attachedPdf,
      attachmentID,
      pdfError,
      linkedRelation,
    };
  }

  function listEditableCollections(libraryID) {
    const out = [];
    try {
      const libID = libraryID || resolveScopeLibraryID();
      if (!isLibraryEditable(libID, Zotero)) return out;
      if (!Zotero.Collections || typeof Zotero.Collections.getByLibrary !== "function") return out;
      const cols = Zotero.Collections.getByLibrary(libID, true) || [];
      const byKey = new Map();
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (c && !c.deleted && c.key) byKey.set(c.key, c);
      }
      const buildPath = (col) => {
        const parts = [];
        let cur = col;
        let guard = 0;
        while (cur && guard++ < 12) {
          parts.unshift(String(cur.name || ""));
          const pk = cur.parentKey;
          cur = pk && byKey.has(pk) ? byKey.get(pk) : null;
        }
        return parts.filter(Boolean).join(" / ");
      };
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (!c || c.deleted || !c.id) continue;
        out.push({
          id: c.id,
          key: String(c.key || ""),
          name: String(c.name || ""),
          pathLabel: buildPath(c) || String(c.name || ""),
        });
      }
      out.sort((a, b) => a.pathLabel.localeCompare(b.pathLabel));
    } catch (_) {}
    return out;
  }

  function listDestinationLibraries(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const forceAllowReadOnly = Boolean(o.allowReadOnly);
    const libsOut = [];
    try {
      const buildLibEntry = (libID, name, isGroup, groupID) => {
        if (!libID) return;
        const libObj = Zotero.Libraries && typeof Zotero.Libraries.get === "function" ? Zotero.Libraries.get(libID) : null;
        const editable = forceAllowReadOnly ? true : isLibraryEditable(libID, Zotero);
        const realEditable = isLibraryEditable(libID, Zotero);
        const filesEditable = Boolean(!libObj || libObj.filesEditable !== false);
        const rawCols = Zotero.Collections && typeof Zotero.Collections.getByLibrary === "function"
          ? (Zotero.Collections.getByLibrary(libID, true) || [])
          : [];
        const cols = [];
        let approxTotal = 0;
        for (let i = 0; i < rawCols.length; i++) {
          const c = rawCols[i];
          if (!c || c.deleted || !c.id) continue;
          let itemCount = 0;
          try {
            if (typeof c.getChildItems === "function") {
              const childIds = c.getChildItems(true);
              itemCount = Array.isArray(childIds) ? childIds.length : 0;
            }
          } catch (_) {}
          approxTotal += itemCount;
          cols.push({
            id: Number(c.id),
            key: String(c.key || ""),
            name: String(c.name || ""),
            parentKey: c.parentKey ? String(c.parentKey) : "",
            itemCount,
          });
        }
        libsOut.push({
          scopeId: "lib:" + Number(libID),
          libraryID: Number(libID),
          groupID: groupID != null ? Number(groupID) : null,
          name: String(name || (libObj && libObj.name) || (isGroup ? ("Group " + libID) : "My Library")),
          type: isGroup ? "group" : "user",
          editable: Boolean(editable),
          realEditable: Boolean(realEditable),
          filesEditable,
          itemCount: approxTotal,
          collections: cols,
        });
      };

      const userLibID = Zotero.Libraries ? Zotero.Libraries.userLibraryID : 1;
      buildLibEntry(userLibID, "My Library", false, null);

      const groups = Zotero.Groups && typeof Zotero.Groups.getAll === "function" ? (Zotero.Groups.getAll() || []) : [];
      for (let gi = 0; gi < groups.length; gi++) {
        const g = groups[gi];
        if (!g || !g.libraryID) continue;
        buildLibEntry(g.libraryID, g.name, true, g.id != null ? g.id : null);
      }
    } catch (_) {}
    return JSON.parse(JSON.stringify(libsOut));
  }

  async function createCollectionInLibrary(libraryID, name, parentKey) {
    const cleanName = String(name || "").trim();
    const libID = Number(libraryID) || resolveScopeLibraryID();
    if (!cleanName || !isLibraryEditable(libID, Zotero) || !Zotero.Collection) {
      return { ok: false, error: "Cannot create collection in target library." };
    }
    try {
      const col = new Zotero.Collection();
      col.libraryID = libID;
      col.name = cleanName;
      if (parentKey) col.parentKey = String(parentKey);
      await col.saveTx();
      return {
        ok: true,
        id: Number(col.id),
        key: String(col.key || ""),
        name: cleanName,
        libraryID: Number(libID),
      };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  }

  function getRecentImportDestinations() {
    try {
      const raw = String(getPref("recentDestinationsJson", "[]") || "[]");
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.map((x) => String(x || "").trim()).filter(Boolean) : [];
    } catch (_) {
      return [];
    }
  }

  function recordRecentImportDestination(destId) {
    const clean = String(destId || "").trim();
    if (!clean) return;
    try {
      const prev = getRecentImportDestinations();
      const next = [clean].concat(prev.filter((x) => x && x !== clean)).slice(0, 8);
      setPref("recentDestinationsJson", JSON.stringify(next));
      setPref("lastFrontierDestId", clean);
    } catch (_) {}
  }

  async function ensureFrontierInboxCollection(inboxName, libraryID) {
    const targetName = String(inboxName || getPref("frontierInboxCollection", "_Frontier_Inbox") || "_Frontier_Inbox").trim() || "_Frontier_Inbox";
    const libID = libraryID || resolveScopeLibraryID();
    if (!isLibraryEditable(libID, Zotero) || !Zotero.Collections || !Zotero.Collection) return null;
    try {
      const existingCols = typeof Zotero.Collections.getByLibrary === "function"
        ? (Zotero.Collections.getByLibrary(libID, true) || [])
        : [];
      const targetLow = targetName.toLowerCase();
      for (let i = 0; i < existingCols.length; i++) {
        const c = existingCols[i];
        if (c && !c.deleted && String(c.name || "").trim().toLowerCase() === targetLow) {
          return { id: c.id, key: String(c.key || ""), name: String(c.name || targetName), created: false };
        }
      }
      const col = new Zotero.Collection();
      col.libraryID = libID;
      col.name = targetName;
      await col.saveTx();
      return { id: col.id, key: String(col.key || ""), name: targetName, created: true };
    } catch (_) {
      return null;
    }
  }

  function getActiveStudyFrontierSeeds() {
    try {
      if (!core || typeof core.extractFrontierSeedsFromObjectives !== "function") {
        return { studyName: "", seeds: [] };
      }
      const ttApi = Zotero.TaxonomyTriage && Zotero.TaxonomyTriage.api;
      if (!ttApi || typeof ttApi.getCommandCenterWorkspaceState !== "function") {
        return { studyName: "", seeds: [] };
      }
      const ws = ttApi.getCommandCenterWorkspaceState() || {};
      const seeds = core.extractFrontierSeedsFromObjectives(ws.objectives || []);
      let studyName = "";
      if (ws.activeStudyPackId && typeof ttApi.getUnifiedStudyPacks === "function") {
        const packs = ttApi.getUnifiedStudyPacks() || [];
        const hit = packs.find((p) => p && p.id === ws.activeStudyPackId);
        if (hit && hit.name) studyName = String(hit.name);
      }
      return { studyName: studyName || (seeds.length ? "Active Study Objectives" : ""), seeds };
    } catch (_) {
      return { studyName: "", seeds: [] };
    }
  }

  function getSelectedZoteroSeedItem() {
    try {
      const zp = Zotero.getActiveZoteroPane?.();
      const items = (zp && typeof zp.getSelectedItems === "function" && zp.getSelectedItems()) || [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (!it || it.deleted || (typeof it.isRegularItem === "function" && !it.isRegularItem())) continue;
        const norm = normalizeZoteroItem(it, Zotero);
        if (!norm || (!norm.doi && !norm.title)) continue;
        const firstCreator = norm.creators ? String(norm.creators).split(",")[0].trim() : "";
        const shortLabel = [firstCreator || norm.title.slice(0, 24), norm.year ? "(" + norm.year + ")" : ""].filter(Boolean).join(" ");
        return {
          itemID: it.id,
          key: norm.key,
          title: norm.title,
          year: norm.year,
          doi: norm.doi,
          creators: norm.creators,
          label: shortLabel || norm.title.slice(0, 30),
        };
      }
    } catch (_) {}
    return null;
  }

  async function resolveOpenAlexWorkForItem(seedItem) {
    if (!core || !seedItem) return null;
    const url = core.buildOpenAlexResolveWorkUrl(seedItem, { mailto: getPref("mailto", "") });
    if (!url) return null;
    const xhr = await Zotero.HTTP.request("GET", url, {
      responseType: "json",
      headers: { Accept: "application/json" },
    });
    const json = xhr && xhr.response ? xhr.response : null;
    if (!json) return null;
    const w = Array.isArray(json.results) ? (json.results[0] || null) : json;
    if (!w || typeof w !== "object") return null;
    const openAlexId = core.normalizeOpenAlexWorkId(w.id);
    if (!openAlexId) return null;
    return {
      openAlexId,
      title: String(w.display_name || w.title || seedItem.title || "").trim(),
      year: w.publication_year ? String(w.publication_year) : String(seedItem.year || ""),
      citedByCount: typeof w.cited_by_count === "number" ? w.cited_by_count : 0,
    };
  }

  async function openItemPdfInReader(itemID, preferredAttachmentID, opts = {}) {
    const openInWin = Boolean(opts && opts.openInWindow);
    const openAtt = async (attId) => {
      if (!attId) return false;
      const pgz = Zotero.AporiaPipelineGuideZotero || null;
      if (openInWin && pgz && typeof pgz.openZoteroPdfTarget === "function") {
        return await pgz.openZoteroPdfTarget(attId, { openInWindow: true });
      }
      if (Zotero.Reader && typeof Zotero.Reader.open === "function") {
        await Zotero.Reader.open(attId, undefined, openInWin ? { openInWindow: true } : undefined);
        return true;
      }
      return false;
    };
    try {
      if (preferredAttachmentID && await openAtt(preferredAttachmentID)) {
        return true;
      }
      if (!itemID || !Zotero.Items) return false;
      const item = typeof Zotero.Items.getAsync === "function"
        ? await Zotero.Items.getAsync(itemID)
        : Zotero.Items.get(itemID);
      if (!item || typeof item.getAttachments !== "function") return false;
      const attIds = item.getAttachments() || [];
      for (let i = 0; i < attIds.length; i++) {
        const att = typeof Zotero.Items.getAsync === "function"
          ? await Zotero.Items.getAsync(attIds[i])
          : Zotero.Items.get(attIds[i]);
        if (att && !att.deleted && typeof att.isPDFAttachment === "function" && att.isPDFAttachment()) {
          if (await openAtt(att.id)) {
            return true;
          }
        }
      }
    } catch (_) {}
    return false;
  }

  async function openItemInTaxonomyTriage(itemID) {
    try {
      const ttApi = Zotero.TaxonomyTriage && Zotero.TaxonomyTriage.api;
      if (!ttApi || !itemID || !Zotero.Items) return false;
      const item = typeof Zotero.Items.getAsync === "function"
        ? await Zotero.Items.getAsync(itemID)
        : Zotero.Items.get(itemID);
      if (!item) return false;
      try {
        const zp = Zotero.getActiveZoteroPane?.();
        if (zp && typeof zp.selectItem === "function") await zp.selectItem(itemID);
      } catch (_) {}
      if (typeof ttApi.openSinglePdfWorkspace === "function") {
        await ttApi.openSinglePdfWorkspace(item);
        return true;
      }
    } catch (_) {}
    return false;
  }

  function openWindow(scopeLabel, collectionID, extraOpts) {
    let opts;
    const isWindowLike = Boolean(
      scopeLabel &&
      typeof scopeLabel === "object" &&
      (scopeLabel.document || scopeLabel.location || scopeLabel.ZoteroPane || typeof scopeLabel.openDialog === "function")
    );
    if (isWindowLike) {
      opts = Object.assign(
        {
          parentWin: scopeLabel,
          scopeLabel: typeof collectionID === "string" ? collectionID : "My Library",
          collectionID: typeof collectionID === "number" ? collectionID : null,
        },
        extraOpts && typeof extraOpts === "object" ? extraOpts : {}
      );
      if (opts.initialTab && !opts.tab) opts.tab = opts.initialTab;
    } else if (scopeLabel && typeof scopeLabel === "object") {
      opts = Object.assign({ scopeLabel: "My Library", collectionID: null }, scopeLabel);
      if (opts.initialTab && !opts.tab) opts.tab = opts.initialTab;
    } else {
      opts = Object.assign(
        { scopeLabel: scopeLabel || "My Library", collectionID: collectionID || null },
        extraOpts && typeof extraOpts === "object" ? extraOpts : {}
      );
      if (opts.initialTab && !opts.tab) opts.tab = opts.initialTab;
    }
    const existing = Services.wm.getMostRecentWindow("zls-sentinel-window");
    if (existing) {
      _sentinelWin = existing;
      existing.focus();
      if (existing.LibrarySentinelUI && typeof existing.LibrarySentinelUI.applyArgs === "function") {
        existing.LibrarySentinelUI.applyArgs(opts);
      } else if (existing.LibrarySentinelUI && typeof existing.LibrarySentinelUI.applyScope === "function") {
        existing.LibrarySentinelUI.applyScope(opts.scopeLabel, opts.collectionID);
      }
      return existing;
    }
    const win = (opts.parentWin && typeof opts.parentWin.openDialog === "function" ? opts.parentWin : null) || Zotero.getMainWindow?.();
    if (!win || typeof win.openDialog !== "function") return null;
    _sentinelWin = win.openDialog(
      "chrome://library-sentinel/content/sentinel-window.xhtml",
      "zls-sentinel-window",
      "chrome,dialog=no,resizable=yes,centerscreen,width=1020,height=680",
      opts
    );
    return _sentinelWin;
  }

  function registerReaderMenu() {
    if (!Zotero.Reader || typeof Zotero.Reader.registerEventListener !== "function") return;
    if (_readerMenuHandler) return;
    _readerMenuHandler = (event) => {
      try {
        const { reader, params, append } = event || {};
        const selected = params && typeof params.text === "string" ? params.text.trim() : "";
        if (!selected || selected.length < 12 || typeof append !== "function") return;
        // Plain string label ONLY (zero icon string) for Zotero 10 React <ContextMenu> safety.
        append({
          label: "🔎 Chase Cited Reference(s) (Library Sentinel)…",
          onCommand: async () => {
            let citingItemID = null;
            let citingItemKey = "";
            let citingTitle = "";
            let collectionID = null;
            try {
              const att = reader && reader.itemID && Zotero.Items
                ? await (typeof Zotero.Items.getAsync === "function"
                  ? Zotero.Items.getAsync(reader.itemID)
                  : Zotero.Items.get(reader.itemID))
                : null;
              if (att && att.parentID) {
                const parent = await (typeof Zotero.Items.getAsync === "function"
                  ? Zotero.Items.getAsync(att.parentID)
                  : Zotero.Items.get(att.parentID));
                if (parent) {
                  citingItemID = parent.id || null;
                  citingItemKey = String(parent.key || "");
                  citingTitle = safeGetField(parent, "title");
                  if (typeof parent.getCollections === "function") {
                    const cols = parent.getCollections() || [];
                    if (cols.length) collectionID = cols[0];
                  }
                }
              }
            } catch (_) {}
            openWindow("My Library", collectionID, {
              tab: "chaser",
              chaserText: selected,
              citingItemID,
              citingItemKey,
              citingTitle,
            });
          },
        });
      } catch (_) {}
    };
    Zotero.Reader.registerEventListener("createViewContextMenu", _readerMenuHandler, typeof addonID === "string" ? addonID : PLUGIN_ID);
  }

  function unregisterReaderMenu() {
    if (!_readerMenuHandler) return;
    if (Zotero.Reader && typeof Zotero.Reader.unregisterEventListener === "function") {
      try { Zotero.Reader.unregisterEventListener("createViewContextMenu", _readerMenuHandler); } catch (_) {}
    }
    _readerMenuHandler = null;
  }

  function unregisterMenusViaManager() {
    while (_registeredMenuIds.length) {
      const id = _registeredMenuIds.pop();
      try {
        if (Zotero.MenuManager && typeof Zotero.MenuManager.unregisterMenu === "function") {
          Zotero.MenuManager.unregisterMenu(id);
        }
      } catch (_) {}
    }
    _usingMenuManager = false;
  }

  function registerMenusViaManager() {
    if (!Zotero.MenuManager || typeof Zotero.MenuManager.registerMenu !== "function") {
      return false;
    }
    try {
      const iconUrl = (typeof rootURI === "string" ? rootURI : "") + "content/icons/icon.svg";
      const pid = typeof addonID === "string" ? addonID : PLUGIN_ID;
      const runApaBatch = async () => {
        const zp = Zotero.getActiveZoteroPane?.();
        if (!zp) return;
        const items = zp.getSelectedItems() || [];
        let fixed = 0;
        let skippedRO = 0;
        for (const it of items) {
          try {
            const res = await applyApa7TitleToItem(it);
            if (res && res.changed) fixed += 1;
            else if (res && res.skippedReadOnly) skippedRO += 1;
          } catch (_) {}
        }
        const suffix = skippedRO ? ` (${skippedRO} skipped in read-only library)` : "";
        notify("Library Sentinel", "Updated " + fixed + " title(s) to APA 7 sentence case." + suffix);
      };
      const runPreprintCheck = async () => {
        const zp = Zotero.getActiveZoteroPane?.();
        if (!zp) return;
        const items = zp.getSelectedItems() || [];
        if (!items.length) return;
        try {
          const res = await checkPreprintUpgrade(items[0]);
          if (!res.isPreprint) notify("Library Sentinel", "Selected item is not detected as a preprint.");
          else if (!res.candidate) notify("Library Sentinel", "No published journal match found on Crossref.");
          else notify("Library Sentinel — Upgrade Found", res.candidate.publicationTitle + " (" + res.candidate.year + ") — open Hygiene Workspace to review.");
        } catch (e) {
          notify("Library Sentinel", "Lookup failed: " + String((e && e.message) || e));
        }
      };
      const toolsMenuId = Zotero.MenuManager.registerMenu({
        menuID: "zls-tools-menu",
        pluginID: pid,
        target: "main/menubar/tools",
        menus: [
          {
            menuType: "menuitem",
            l10nID: "library-sentinel-tools-open",
            icon: iconUrl,
            onCommand: () => openWindow("My Library"),
          },
        ],
      });
      if (toolsMenuId) _registeredMenuIds.push(toolsMenuId);

      if (!_menusConsolidated && !isMenuConsolidated()) {
        const itemMenuId = Zotero.MenuManager.registerMenu({
          menuID: "zls-item-menu",
          pluginID: pid,
          target: "main/library/item",
          menus: [
            { menuType: "menuitem", l10nID: "library-sentinel-item-apa7", icon: iconUrl, onCommand: runApaBatch },
            { menuType: "menuitem", l10nID: "library-sentinel-item-preprint", icon: iconUrl, onCommand: runPreprintCheck },
          ],
        });
        if (itemMenuId) _registeredMenuIds.push(itemMenuId);

        const colMenuId = Zotero.MenuManager.registerMenu({
          menuID: "zls-collection-menu",
          pluginID: pid,
          target: "main/library/collection",
          menus: [
            {
              menuType: "menuitem",
              l10nID: "library-sentinel-collection-audit",
              icon: iconUrl,
              onCommand: () => {
                const zp = Zotero.getActiveZoteroPane?.();
                if (!zp) return;
                const col = typeof zp.getSelectedCollections === "function" ? (zp.getSelectedCollections()?.[0] || null) : zp.getSelectedCollection?.();
                openWindow(col ? col.name : "My Library", col ? col.id : null);
              },
            },
          ],
        });
        if (colMenuId) _registeredMenuIds.push(colMenuId);
        if (!itemMenuId || !colMenuId) {
          unregisterMenusViaManager();
          return false;
        }
      }

      if (!toolsMenuId) {
        unregisterMenusViaManager();
        return false;
      }
      _usingMenuManager = true;
      return true;
    } catch (_) {
      unregisterMenusViaManager();
      return false;
    }
  }

  function registerMenusOnWindow(win) {
    if (!win || !win.document || _usingMenuManager) return;
    const doc = win.document;
    const consolidated = _menusConsolidated || isMenuConsolidated();

    // Clean XUL menuitem fallback (Zotero 7 or when MenuManager is unavailable)
    const addXulMenu = (parentId, id, label, onCmd) => {
      const parent = doc.getElementById(parentId);
      if (!parent || doc.getElementById(id)) return;
      const mi = doc.createXULElement("menuitem");
      mi.id = id;
      mi.className = MENU_CLASS;
      mi.setAttribute("label", label);
      mi.addEventListener("command", onCmd);
      parent.appendChild(mi);
      _registeredMenus.push({ doc, el: mi });
    };

    addXulMenu("menu_ToolsPopup", "zls-tools-open", "Library Sentinel: Open Hygiene Workspace…", () => openWindow("My Library"));
    if (consolidated) return;
    addXulMenu("menu_ToolsPopup", "zls-tools-frontier", "Library Sentinel: Open Living Frontier & Citation Chaser…", () =>
      openWindow("My Library", null, { tab: "frontier" })
    );
    addXulMenu("zotero-itemmenu", "zls-item-snowball-cites", "Living Frontier: Snowball Citing Papers (Cited By)…", () => {
      const seed = getSelectedZoteroSeedItem();
      openWindow("My Library", null, { tab: "frontier", snowballItem: seed, snowballDirection: "cites" });
    });
    addXulMenu("zotero-itemmenu", "zls-item-snowball-refs", "Living Frontier: Snowball Referenced Works (References)…", () => {
      const seed = getSelectedZoteroSeedItem();
      openWindow("My Library", null, { tab: "frontier", snowballItem: seed, snowballDirection: "references" });
    });
    addXulMenu("zotero-itemmenu", "zls-item-apa7", "Library Sentinel: Apply APA 7 Sentence Case", async () => {
      const zp = Zotero.getActiveZoteroPane?.();
      if (!zp) return;
      const items = zp.getSelectedItems() || [];
      let fixed = 0;
      let skippedRO = 0;
      for (const it of items) {
        try {
          const res = await applyApa7TitleToItem(it);
          if (res && res.changed) fixed += 1;
          else if (res && res.skippedReadOnly) skippedRO += 1;
        } catch (_) {}
      }
      const suffix = skippedRO ? ` (${skippedRO} skipped in read-only library)` : "";
      notify("Library Sentinel", "Updated " + fixed + " title(s) to APA 7 sentence case." + suffix);
    });
    addXulMenu("zotero-itemmenu", "zls-item-preprint", "Library Sentinel: Check Preprint Upgrade (Crossref)…", async () => {
      const zp = Zotero.getActiveZoteroPane?.();
      if (!zp) return;
      const items = zp.getSelectedItems() || [];
      if (!items.length) return;
      try {
        const res = await checkPreprintUpgrade(items[0]);
        if (!res.isPreprint) notify("Library Sentinel", "Selected item is not detected as a preprint.");
        else if (!res.candidate) notify("Library Sentinel", "No published journal match found on Crossref.");
        else notify("Library Sentinel — Upgrade Found", res.candidate.publicationTitle + " (" + res.candidate.year + ") — open Hygiene Workspace to review.");
      } catch (e) {
        notify("Library Sentinel", "Lookup failed: " + String((e && e.message) || e));
      }
    });
    addXulMenu("zotero-collectionmenu", "zls-col-audit", "Library Sentinel: Audit Collection Hygiene…", () => {
      const zp = Zotero.getActiveZoteroPane?.();
      if (!zp) return;
      const col = typeof zp.getSelectedCollections === "function" ? (zp.getSelectedCollections()?.[0] || null) : zp.getSelectedCollection?.();
      openWindow(col ? col.name : "My Library", col ? col.id : null);
    });
  }

  function formatItemByline(item) {
    const norm = normalizeZoteroItem(item, Zotero);
    if (!norm) return "";
    const parts = [];
    if (norm.creators) {
      const list = norm.creators.split(",").map((s) => s.trim()).filter(Boolean);
      parts.push(list.length > 2 ? list[0] + " et al." : list.join(" & "));
    }
    if (norm.year) parts.push(norm.year);
    return parts.join(" · ");
  }

  function copyPlainTextZls(text) {
    const val = String(text || "").trim();
    if (!val) return false;
    try {
      const ch = Components.classes["@mozilla.org/widget/clipboardhelper;1"].getService(Components.interfaces.nsIClipboardHelper);
      ch.copyString(val);
      return true;
    } catch (_) {
      return false;
    }
  }

  function collectItemPdfAttachmentsForLint(item, norm) {
    const out = [];
    if (!item || typeof item.getAttachments !== "function" || !Zotero.Items) return out;
    try {
      const attIds = item.getAttachments() || [];
      for (let i = 0; i < attIds.length; i++) {
        const att = Zotero.Items.get(attIds[i]);
        if (!att || att.deleted || typeof att.isPDFAttachment !== "function" || !att.isPDFAttachment()) continue;
        let fn = "";
        try {
          fn = att.attachmentFilename || "";
        } catch (_) {
          fn = "";
        }
        if (!fn) continue;
        out.push({
          id: att.id,
          key: att.key,
          parentKey: norm.key,
          filename: fn,
          title: norm.title,
          creators: norm.creators,
          year: norm.year,
          citekey: norm.citekey,
        });
      }
    } catch (_) {}
    return out;
  }

  function ensureItemPaneStyle(doc) {
    if (!doc) return;
    const existing = doc.getElementById("zls-pane-style");
    if (existing && (typeof existing.getAttribute === "function" ? existing.getAttribute("data-aa-rev") === "4" : existing._aaRev === "4")) return;
    const style = existing || doc.createElementNS(XHTML_NS, "style");
    style.id = "zls-pane-style";
    style._aaRev = "4";
    if (typeof style.setAttribute === "function") style.setAttribute("data-aa-rev", "4");
    style.textContent = [
      ".zotero-view-item-main { min-width:0; }",
      'item-pane-custom-section[data-pane="' + PANE_SECTION_ID + '"], collapsible-section[data-pane="' + PANE_SECTION_ID + '"], collapsible-section[data-pane="' + PANE_SECTION_ID + '"] > .body, .zls-pane-body { min-width:0; max-width:100%; width:100%; box-sizing:border-box; }',
      ".zls-pane { display:flex; flex-direction:column; gap:6px; padding:3px 6px 6px 2px; font-size:11.5px; width:100%; max-width:100%; min-width:0; box-sizing:border-box; overflow-x:clip; overflow-y:visible; contain:inline-size; }",
      ".zls-pane-head { position:relative; display:flex; align-items:flex-start; justify-content:space-between; gap:6px; padding:6px 7px; border-radius:8px; border:1px solid rgba(5,150,105,0.28); border-left:2.5px solid #059669; background:linear-gradient(180deg, #ffffff 0%, #f8fafc 100%); box-shadow:inset 0 1px 0 rgba(255,255,255,0.9), 0 1px 2px rgba(15,23,42,0.04); width:100%; max-width:100%; min-width:0; box-sizing:border-box; overflow:visible; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-head { border-color:rgba(20,184,166,0.32); border-left-color:#34d399; background:linear-gradient(180deg, rgba(15,23,42,0.76) 0%, rgba(9,14,26,0.90) 100%); box-shadow:inset 0 1px 0 rgba(255,255,255,0.045); } }",
      ".zls-pane-brand { display:flex; align-items:flex-start; gap:7px; min-width:0; flex:1 1 0; width:0; overflow:hidden; }",
      ".zls-pane-logo-col { display:flex; flex-direction:column; align-items:center; gap:2.5px; flex:0 0 48px; }",
      ".zls-pane-logo { width:48px; height:30px; flex:0 0 30px; display:block; border-radius:6px; }",
      ".zls-pane-micro-pill { appearance:none; box-sizing:border-box; margin:0; width:48px; height:11.5px; padding:0 2px; border-radius:4px; border:1px solid rgba(16,185,129,0.45); background:rgba(16,185,129,0.13); color:#047857; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:6.4px; font-weight:800; letter-spacing:0.02em; line-height:1; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; white-space:nowrap; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-micro-pill { color:#34d399; } }",
      ".zls-pane-titles { display:flex; flex-direction:column; gap:2.5px; min-width:0; flex:1 1 0; width:0; overflow:hidden; }",
      ".zls-pane-title-row { display:flex; align-items:center; justify-content:space-between; gap:4px; min-width:0; width:100%; }",
      ".zls-pane-title { font-family:'Roboto Condensed','Inter Tight','Noto Sans Condensed',system-ui,sans-serif; font-stretch:semi-condensed; font-size:10.4px; font-weight:800; letter-spacing:0.045em; text-transform:uppercase; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; color:#047857; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-title { color:#34d399; } }",
      ".zls-pane-sub { font-size:10.2px; opacity:0.78; line-height:1.35; padding-bottom:1px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }",
      ".zls-pane-right { display:inline-flex; align-items:center; gap:2px; flex:0 0 auto; }",
      ".zls-pane-icon-btn { appearance:none; box-sizing:border-box; margin:0; display:inline-flex; align-items:center; justify-content:center; width:18px; height:18px; min-width:18px; padding:0; border-radius:5px; border:1px solid rgba(148,163,184,0.32); background:rgba(148,163,184,0.1); color:inherit; flex:0 0 18px; cursor:pointer; }",
      ".zls-pane-doc-btn { appearance:none; box-sizing:border-box; margin:0; display:inline-flex; align-items:center; justify-content:center; width:18px; height:18px; min-width:18px; padding:0; border-radius:5px; border:1px solid rgba(16,185,129,0.48); background:rgba(16,185,129,0.14); color:#059669; flex:0 0 18px; cursor:pointer; }",
      ".zls-pane-doc-btn:hover { background:rgba(16,185,129,0.26); border-color:rgba(16,185,129,0.82); }",
      ".zls-pane-help-btn { appearance:none; box-sizing:border-box; margin:0; display:inline-flex; align-items:center; justify-content:center; width:18px; height:18px; min-width:18px; padding:0; border-radius:5px; border:1px solid rgba(124,58,237,0.45); background:rgba(124,58,237,0.12); color:#6d28d9; flex:0 0 18px; cursor:pointer; }",
      ".zls-pane-help-btn:hover { background:rgba(124,58,237,0.24); border-color:rgba(139,92,246,0.82); }",
      "@media (prefers-color-scheme: dark) { .zls-pane-doc-btn { color:#34d399; } .zls-pane-help-btn { color:#c4b5fd; } }",
      ".zls-pane-aa-mark { appearance:none; box-sizing:border-box; margin:0; display:inline-flex; align-items:center; justify-content:center; width:19px; height:19px; min-width:19px; padding:0; border-radius:999px; border:1px solid rgba(124,58,237,0.38); background:rgba(124,58,237,0.11); flex:0 0 19px; cursor:pointer; }",
      ".zls-pane-aa-mark:hover { background:rgba(124,58,237,0.22); border-color:rgba(139,92,246,0.72); }",
      ".zls-pane-dock { display:flex; align-items:center; gap:2px; flex-wrap:wrap; min-width:0; }",
      ".zls-pane-dock-btn { appearance:none; box-sizing:border-box; margin:0; width:18px; height:18px; min-width:18px; padding:0; border-radius:4.5px; border:1px solid rgba(148,163,184,0.24); background:rgba(15,23,42,0.08); display:inline-flex; align-items:center; justify-content:center; cursor:pointer; flex:0 0 18px; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-dock-btn { background:rgba(15,23,42,0.38); } }",
      ".zls-pane-dock-btn:hover { border-color:currentColor; }",
      ".zls-pane-annun-top { display:flex; align-items:center; justify-content:space-between; gap:5px; min-width:0; width:100%; box-sizing:border-box; }",
      ".zls-pane-kicker { font-size:8.6px; font-weight:800; letter-spacing:0.06em; text-transform:uppercase; opacity:0.72; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }",
      ".zls-pane-meter-wrap { display:inline-flex; align-items:center; gap:4px; flex:0 0 auto; }",
      ".zls-pane-seg-meter { display:inline-flex; align-items:center; gap:1.5px; padding:1.5px 2.5px; border-radius:4px; background:rgba(15,23,42,0.12); border:1px solid rgba(148,163,184,0.24); }",
      "@media (prefers-color-scheme: dark) { .zls-pane-seg-meter { background:rgba(8,12,20,0.58); } }",
      ".zls-pane-seg { width:4.5px; height:7.5px; border-radius:1.5px; background:rgba(148,163,184,0.3); }",
      ".zls-pane-seg.is-ok { background:#059669; }",
      ".zls-pane-seg.is-warn { background:#d97706; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-seg.is-ok { background:#34d399; box-shadow:0 0 4px rgba(52,211,153,0.55); } .zls-pane-seg.is-warn { background:#fbbf24; box-shadow:0 0 4px rgba(251,191,36,0.55); } }",
      ".zls-pane-meter-lbl { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:8.8px; font-weight:800; font-variant-numeric:tabular-nums; white-space:nowrap; flex-shrink:0; }",
      ".zls-pane-meter-lbl.is-ok { color:#047857; } .zls-pane-meter-lbl.is-warn { color:#b45309; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-meter-lbl.is-ok { color:#34d399; } .zls-pane-meter-lbl.is-warn { color:#fbbf24; } }",
      ".zls-pane-bezel { display:flex; flex-direction:column; gap:4px; padding:5px; border-radius:8px; border:1px solid rgba(5,150,105,0.26); border-left:2.5px solid #059669; background:linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%); box-shadow:inset 0 1px 2px rgba(15,23,42,0.04); box-sizing:border-box; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-bezel { border-color:rgba(20,184,166,0.28); border-left-color:#14b8a6; background:linear-gradient(180deg, rgba(8,13,23,0.76) 0%, rgba(15,23,38,0.64) 100%); box-shadow:inset 0 1px 3px rgba(0,0,0,0.44); } }",
      ".zls-pane-lamp-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:3.5px; }",
      ".zls-pane-lamp { display:flex; flex-direction:column; align-items:flex-start; justify-content:space-between; gap:2.5px; min-width:0; min-height:33px; padding:3.5px 5px 4px; border-radius:5.5px; border:1px solid rgba(148,163,184,0.24); background:#ffffff; color:inherit; cursor:pointer; text-align:left; overflow:hidden; }",
      ".zls-pane-lamp.is-ok { border-color:rgba(5,150,105,0.38); background:linear-gradient(180deg, #ecfdf5, #ffffff); }",
      ".zls-pane-lamp.is-warn { border-color:rgba(217,119,6,0.46); background:linear-gradient(180deg, #fffbeb, #ffffff); }",
      ".zls-pane-lamp.is-miss { opacity:0.82; background:#f8fafc; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-lamp { background:rgba(20,28,44,0.84); border-color:rgba(148,163,184,0.22); } .zls-pane-lamp.is-ok { border-color:rgba(52,211,153,0.36); background:linear-gradient(180deg, rgba(6,78,59,0.28), rgba(15,23,38,0.88)); } .zls-pane-lamp.is-warn { border-color:rgba(251,191,36,0.48); background:linear-gradient(180deg, rgba(120,53,15,0.34), rgba(15,23,38,0.9)); } .zls-pane-lamp.is-miss { background:rgba(15,23,36,0.52); } }",
      ".zls-pane-lamp:hover { border-color:rgba(16,185,129,0.75); }",
      ".zls-pane-lamp-top { display:flex; align-items:center; gap:3.5px; width:100%; min-width:0; }",
      ".zls-pane-led { width:6px; height:6px; border-radius:50%; flex:0 0 6px; background:rgba(148,163,184,0.45); }",
      ".zls-pane-led.is-ok { background:#059669; } .zls-pane-led.is-warn { background:#d97706; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-led.is-ok { background:#34d399; box-shadow:0 0 5px rgba(52,211,153,0.8); } .zls-pane-led.is-warn { background:#fbbf24; box-shadow:0 0 5px rgba(251,191,36,0.85); } }",
      ".zls-pane-lamp-kicker { font-size:7.4px; font-weight:800; letter-spacing:0.05em; text-transform:uppercase; opacity:0.74; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }",
      ".zls-pane-lamp-val { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:9px; font-weight:750; line-height:1.1; width:100%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }",
      ".zls-pane-lamp.is-ok .zls-pane-lamp-val { color:#047857; } .zls-pane-lamp.is-warn .zls-pane-lamp-val { color:#b45309; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-lamp.is-ok .zls-pane-lamp-val { color:#6ee7b7; } .zls-pane-lamp.is-warn .zls-pane-lamp-val { color:#fcd34d; } }",
      ".zls-pane-fault { display:flex; align-items:center; gap:4px; width:100%; padding:2px 5px; border-radius:4.5px; border:1px solid rgba(245,158,11,0.45); background:rgba(245,158,11,0.13); color:#b45309; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:8.6px; font-weight:700; cursor:pointer; text-align:left; min-width:0; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-fault { color:#fcd34d; } }",
      ".zls-pane-console { display:flex; flex-direction:column; gap:3px; padding:4px 5px; border-radius:6px; border:1px solid rgba(245,158,11,0.34); border-left:2.5px solid #f59e0b; background:rgba(245,158,11,0.08); min-width:0; }",
      ".zls-pane-console-row { display:flex; align-items:center; gap:4px; min-width:0; }",
      ".zls-pane-console-tag { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:7.8px; font-weight:800; padding:1px 3.5px; border-radius:3px; background:rgba(245,158,11,0.2); color:#92400e; flex:0 0 auto; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-console-tag { color:#fde68a; } }",
      ".zls-pane-console-val { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:9.3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; flex:1 1 0; min-width:0; }",
      ".zls-pane-console-btn { height:17px; padding:0 5px; border-radius:4px; border:1px solid rgba(245,158,11,0.45); background:rgba(245,158,11,0.16); color:inherit; font-size:8.8px; font-weight:700; cursor:pointer; flex:0 0 auto; }",
      ".zls-pane-pulse { display:flex; flex-direction:column; gap:4.5px; padding:5.5px 6.5px; border-radius:7.5px; border:1px solid rgba(5,150,105,0.24); border-left:2.5px solid rgba(5,150,105,0.65); background:linear-gradient(180deg, #ffffff 0%, #f8fafc 100%); box-shadow:inset 0 1px 0 rgba(255,255,255,0.85); }",
      "@media (prefers-color-scheme: dark) { .zls-pane-pulse { border-color:rgba(20,184,166,0.26); border-left-color:#14b8a6; background:linear-gradient(180deg, rgba(15,23,42,0.58) 0%, rgba(9,14,26,0.74) 100%); box-shadow:inset 0 1px 0 rgba(255,255,255,0.04); } }",
      ".zls-pane-pulse-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:3.5px; }",
      ".zls-pane-pulse-btn { display:flex; flex-direction:column; align-items:center; justify-content:center; padding:3.5px 2px; border-radius:5px; border:1px solid rgba(148,163,184,0.26); background:#ffffff; color:inherit; cursor:pointer; min-width:0; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-pulse-btn { border-color:rgba(148,163,184,0.2); background:rgba(15,23,42,0.72); } }",
      ".zls-pane-pulse-btn.has-hits { border-color:rgba(245,158,11,0.48); background:rgba(245,158,11,0.11); }",
      "@media (prefers-color-scheme: dark) { .zls-pane-pulse-btn.has-hits { border-color:rgba(251,191,36,0.46); background:linear-gradient(180deg, rgba(120,53,15,0.3), rgba(15,23,38,0.84)); } }",
      ".zls-pane-pulse-btn:hover { border-color:rgba(16,185,129,0.72); }",
      ".zls-pane-pulse-val { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:10px; font-weight:800; font-variant-numeric:tabular-nums; line-height:1.1; }",
      ".zls-pane-pulse-btn.has-hits .zls-pane-pulse-val { color:#b45309; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-pulse-btn.has-hits .zls-pane-pulse-val { color:#fcd34d; } }",
      ".zls-pane-pulse-lbl { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:7.4px; font-weight:700; letter-spacing:0.03em; text-transform:uppercase; opacity:0.78; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%; }",
      ".zls-pane-acts { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:4px; min-width:0; }",
      ".zls-pane-btn { font-size:10px; font-weight:650; padding:3.5px 6px; border-radius:5.5px; border:1px solid rgba(148,163,184,0.34); background:linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%); color:inherit; cursor:pointer; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }",
      ".zls-pane-btn.is-wide { grid-column:1 / -1; }",
      ".zls-pane-btn.is-demo-on { border-color:rgba(52,211,153,0.58); background:rgba(16,185,129,0.18); }",
      ".zls-pane-acts .zls-pane-btn:first-child { border-color:rgba(5,150,105,0.44); background:rgba(16,185,129,0.12); color:#047857; }",
      "@media (prefers-color-scheme: dark) { .zls-pane-btn { border-color:rgba(148,163,184,0.26); background:rgba(15,23,42,0.72); } .zls-pane-acts .zls-pane-btn:first-child { border-color:rgba(52,211,153,0.44); background:rgba(16,185,129,0.16); color:#6ee7b7; } }",
      ".zls-pane-btn:hover { background:rgba(16,185,129,0.22); border-color:rgba(16,185,129,0.68); }",
      ".zls-pane-demo-banner { display:flex; align-items:center; justify-content:space-between; gap:5px; padding:3.5px 6px; border-radius:5.5px; border:1px solid rgba(16,185,129,0.42); background:rgba(16,185,129,0.12); font-size:9.6px; font-weight:650; }",
      ".zls-pane-muted { font-size:10.5px; opacity:0.78; line-height:1.35; overflow-wrap:anywhere; }",
    ].join("\n");
    if (!existing) (doc.head || doc.documentElement).appendChild(style);
  }

  const _paneRenderSeq = new WeakMap();
  let _paneDemoMode = false;

  function registerItemPaneSection() {
    if (!Zotero.ItemPaneManager || typeof Zotero.ItemPaneManager.registerSection !== "function") return;
    try { ((typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) || Zotero.AporiaPipelineGuideZotero)?.seedCalmItemPaneDefault?.(Zotero, addonID || PLUGIN_ID, PANE_SECTION_ID, false); } catch (_) {}
    _paneRegisteredID = Zotero.ItemPaneManager.registerSection({
      paneID: PANE_SECTION_ID,
      pluginID: addonID || PLUGIN_ID,
      header: { l10nID: "library-sentinel-pane-header", icon: rootURI + "content/icons/sentinel-sidenav.svg" },
      sidenav: { l10nID: "library-sentinel-pane-sidenav", icon: rootURI + "content/icons/sentinel-sidenav.svg" },
      bodyXHTML: '<div xmlns="' + XHTML_NS + '" class="zls-pane-body" id="zls-pane-content"></div>',
      onInit({ doc }) {
        ensureItemPaneStyle(doc);
      },
      onItemChange({ item, setEnabled, setSectionSummary }) {
        const eligible = Boolean(item && !item.deleted && item.isRegularItem && item.isRegularItem());
        if (typeof setEnabled === "function") setEnabled(eligible);
        if (eligible && typeof setSectionSummary === "function" && core) {
          const norm = normalizeZoteroItem(item, Zotero);
          const lint = norm ? core.lintApa7Title(norm, { extraProperNouns: getPref("extraProperNouns", "") }) : null;
          const pp = norm ? core.detectPreprintSource(norm, { mailto: getPref("mailto", "") }) : null;
          const summary = (lint && lint.titleChanged) ? "APA 7 Fix" : (pp && pp.isPreprint) ? "Preprint" : "OK";
          setSectionSummary(summary);
        }
        return eligible;
      },
      onRender({ doc, body, item }) {
        const targetDoc = doc || body.ownerDocument;
        const win = targetDoc.defaultView || (typeof Zotero !== "undefined" && Zotero.getMainWindow && Zotero.getMainWindow());
        ensureItemPaneStyle(targetDoc);
        const host = body.querySelector("#zls-pane-content") || body;
        const renderSeq = (_paneRenderSeq.get(body) || 0) + 1;
        _paneRenderSeq.set(body, renderSeq);
        const paintPane = () => {
          if (_paneRenderSeq.get(body) !== renderSeq) return;
          while (host.firstChild) host.removeChild(host.firstChild);
          const mk = (tag, cls, text) => {
            const el = targetDoc.createElementNS(XHTML_NS, tag);
            if (cls) el.className = cls;
            if (text != null) el.textContent = String(text);
            return el;
          };
          if (!core || !item || !item.isRegularItem || !item.isRegularItem()) {
            host.appendChild(mk("div", "zls-pane-muted", "Select a scholarly item to inspect APA 7 case, preprint status, PDF filenames, and metadata health."));
            return;
          }
          const pgZot = (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) || (typeof Zotero !== "undefined" && Zotero.AporiaPipelineGuideZotero) || null;
          const isDark = pgZot && typeof pgZot.detectTheme === "function"
            ? pgZot.detectTheme(targetDoc) === "dark"
            : Boolean(
                targetDoc.documentElement?.getAttribute("data-color-scheme") === "dark" ||
                win?.matchMedia?.("(prefers-color-scheme: dark)")?.matches
              );
          const demoBundle = _paneDemoMode && typeof core.buildSampleHygieneAudit === "function"
            ? core.buildSampleHygieneAudit()
            : null;
          const isDemoActive = Boolean(demoBundle && Array.isArray(demoBundle.items) && demoBundle.items.length);
          const norm = isDemoActive ? demoBundle.items[0] : normalizeZoteroItem(item, Zotero);
          const lint = core.lintApa7Title(norm, { extraProperNouns: getPref("extraProperNouns", "") });
          const pp = core.detectPreprintSource(norm, { mailto: getPref("mailto", "") });
          const pdfAtts = isDemoActive
            ? (Array.isArray(norm.attachments) ? norm.attachments : [])
            : collectItemPdfAttachmentsForLint(item, norm);
          const renamePattern = String(getPref("attachmentRenamePattern", "{{authorYear}} - {{title}}") || "{{authorYear}} - {{title}}");
          const fnIssues = typeof core.lintAttachmentFilenames === "function"
            ? core.lintAttachmentFilenames(pdfAtts, { pattern: renamePattern, onlyOpaque: true })
            : [];
          let persistedSummaryReport = null;
          if (!isDemoActive && !_lastAuditReport) {
            try {
              const rawSum = String(getPref("lastAuditSummaryJson", "") || "");
              if (rawSum) {
                const parsedSum = JSON.parse(rawSum);
                if (parsedSum && typeof parsedSum === "object") {
                  persistedSummaryReport = { summary: parsedSum, tagCollisions: [], attachmentRenames: [] };
                }
              }
            } catch (_) {}
          }
          const activeReport = isDemoActive
            ? Object.assign({}, demoBundle.report, {
                tagCollisions: demoBundle.tagCollisions || [],
                attachmentRenames: demoBundle.filenameIssues || [],
                summary: Object.assign({}, (demoBundle.report && demoBundle.report.summary) || {}, {
                  tagCollisionCount: (demoBundle.tagCollisions || []).length,
                  attachmentRenameCount: (demoBundle.filenameIssues || []).length,
                }),
              })
            : (_lastAuditReport || persistedSummaryReport);
          const cachedCols = (activeReport && Array.isArray(activeReport.tagCollisions)) ? activeReport.tagCollisions : [];
          const itemTagSet = new Set((Array.isArray(norm.tags) ? norm.tags : []).map((t) => String(typeof t === "string" ? t : (t && t.tag) || "").toLowerCase()).filter(Boolean));
          const itemTagCollisions = cachedCols.filter((c) => {
            if (!c) return false;
            const colKey = String(c.lowerKey || c.canonicalTag || c.canonical || "").toLowerCase();
            if (colKey && itemTagSet.has(colKey)) return true;
            if (Array.isArray(c.itemKeys) && norm.key && c.itemKeys.includes(norm.key)) return true;
            return false;
          });

          const wrap = mk("div", "zls-pane");
          const SVG_NS = "http://www.w3.org/2000/svg";
          const mkSvgEl = (tag, attrs) => {
            const el = targetDoc.createElementNS(SVG_NS, tag);
            for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
            return el;
          };

          // Unified Sidebar Header: Left Bento + Micro Pill | Right ALL-CAPS Emerald Title + Actions + Suite Dock + Byline
          const head = mk("div", "zls-pane-head");
          const brand = mk("div", "zls-pane-brand");
          const logoCol = mk("div", "zls-pane-logo-col");
          const logoSvg = mkSvgEl("svg", { viewBox: "0 0 48 30", width: 48, height: 30, class: "zls-pane-logo", "aria-hidden": "true" });
          logoSvg.appendChild(mkSvgEl("rect", { x: 0.75, y: 0.75, width: 46.5, height: 28.5, rx: 6.5, fill: isDark ? "#0b111c" : "#f8fafc", stroke: isDark ? "#1e3a34" : "#cbd5e1", "stroke-width": 1.1 }));
          logoSvg.appendChild(mkSvgEl("rect", { x: 3.5, y: 3.5, width: 18.5, height: 23, rx: 4.5, fill: isDark ? "#059669" : "#10b981" }));
          logoSvg.appendChild(mkSvgEl("path", { d: "M12.7 7.5L18 9.7V14.2C18 17.5 15.5 19.9 12.7 21C9.9 19.9 7.5 17.5 7.5 14.2V9.7L12.7 7.5Z", fill: "rgba(255,255,255,0.18)", stroke: "#ffffff", "stroke-width": 1.35, "stroke-linejoin": "round" }));
          logoSvg.appendChild(mkSvgEl("path", { d: "M10.4 14.1L12.1 15.8L15.4 12.2", fill: "none", stroke: "#ffffff", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round" }));
          logoSvg.appendChild(mkSvgEl("rect", { x: 25, y: 4.2, width: 19, height: 6.2, rx: 2.2, fill: isDark ? "#111827" : "#ffffff", stroke: "#10b981", "stroke-opacity": 0.6 }));
          logoSvg.appendChild(mkSvgEl("rect", { x: 27.5, y: 6.5, width: 9.5, height: 1.7, rx: 0.85, fill: "#34d399" }));
          logoSvg.appendChild(mkSvgEl("circle", { cx: 41, cy: 7.3, r: 1.3, fill: "#34d399" }));
          logoSvg.appendChild(mkSvgEl("rect", { x: 25, y: 11.9, width: 19, height: 6.2, rx: 2.2, fill: isDark ? "#111827" : "#ffffff", stroke: "#f59e0b", "stroke-opacity": 0.52 }));
          logoSvg.appendChild(mkSvgEl("rect", { x: 27.5, y: 14.2, width: 8, height: 1.7, rx: 0.85, fill: "#fbbf24" }));
          logoSvg.appendChild(mkSvgEl("circle", { cx: 41, cy: 15, r: 1.3, fill: "#fbbf24" }));
          logoSvg.appendChild(mkSvgEl("rect", { x: 25, y: 19.6, width: 19, height: 6.2, rx: 2.2, fill: isDark ? "#111827" : "#ffffff", stroke: "#38bdf8", "stroke-opacity": 0.5 }));
          logoSvg.appendChild(mkSvgEl("rect", { x: 27.5, y: 21.9, width: 10, height: 1.7, rx: 0.85, fill: "#38bdf8" }));
          logoSvg.appendChild(mkSvgEl("circle", { cx: 41, cy: 22.7, r: 1.3, fill: "#38bdf8" }));
          logoCol.appendChild(logoSvg);
          const microPill = mk("button", "zls-pane-micro-pill", "L0 LIBRARY");
          microPill.setAttribute("type", "button");
          microPill.setAttribute("title", "L0 · Library Hygiene & Citation Chaser — Click to open Hygiene Workspace");
          microPill.addEventListener("click", () => openWindow("My Library"));
          logoCol.appendChild(microPill);
          brand.appendChild(logoCol);

          const titles = mk("div", "zls-pane-titles");
          const titleRow = mk("div", "zls-pane-title-row");
          titleRow.appendChild(mk("div", "zls-pane-title", "Library Sentinel"));

          const rightCluster = mk("div", "zls-pane-right");
          const mkSvgIcon = (kind) => {
            const svg = targetDoc.createElementNS(SVG_NS, "svg");
            svg.setAttribute("width", "11");
            svg.setAttribute("height", "11");
            svg.setAttribute("aria-hidden", "true");
            if (kind === "doctor") {
              svg.setAttribute("viewBox", "0 0 24 24");
              svg.setAttribute("fill", "none");
              svg.setAttribute("stroke", "currentColor");
              svg.setAttribute("stroke-width", "2.15");
              svg.setAttribute("stroke-linecap", "round");
              svg.setAttribute("stroke-linejoin", "round");
              svg.appendChild(mkSvgEl("path", { d: "M3.5 3.5h2.5 M12 3.5h2.5 M4.8 3.5v4.7a4.2 4.2 0 0 0 8.4 0V3.5" }));
              svg.appendChild(mkSvgEl("path", { d: "M9 12.4v3.1a4.8 4.8 0 0 0 9.6 0v-2.7" }));
              svg.appendChild(mkSvgEl("circle", { cx: 18.6, cy: 10.2, r: 2.3 }));
            } else if (kind === "refresh") {
              svg.setAttribute("viewBox", "0 0 24 24");
              svg.setAttribute("fill", "none");
              svg.setAttribute("stroke", "currentColor");
              svg.setAttribute("stroke-width", "2.2");
              svg.setAttribute("stroke-linecap", "round");
              svg.setAttribute("stroke-linejoin", "round");
              svg.appendChild(mkSvgEl("path", { d: "M21 12a9 9 0 1 1-2.64-6.36" }));
              svg.appendChild(mkSvgEl("polyline", { points: "21 3 21 9 15 9" }));
            } else {
              svg.setAttribute("viewBox", "0 0 16 16");
              const txt = mkSvgEl("text", { x: 8, y: 12.5, "text-anchor": "middle", "font-family": "Inter, system-ui, sans-serif", "font-size": 13, "font-weight": 900, fill: "currentColor" });
              txt.textContent = "?";
              svg.appendChild(txt);
            }
            return svg;
          };

          const refBtn = mk("button", "zls-pane-icon-btn");
          refBtn.setAttribute("type", "button");
          refBtn.setAttribute("title", "Refresh item & Library Hygiene Pulse");
          refBtn.appendChild(mkSvgIcon("refresh"));
          refBtn.addEventListener("click", async () => {
            try { await auditLibrary(); } catch (_) {}
            paintPane();
          });
          rightCluster.appendChild(refBtn);

          const docBtn = mk("button", "zls-pane-doc-btn");
          docBtn.setAttribute("type", "button");
          docBtn.setAttribute("title", "Organon Suite Doctor (F4) — Troubleshoot Library Sentinel or report a privacy-scrubbed GitHub issue");
          docBtn.setAttribute("aria-label", "Organon Suite Doctor");
          docBtn.appendChild(mkSvgIcon("doctor"));
          docBtn.addEventListener("click", () => {
            if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.openSuiteDoctorDialog === "function") {
              AporiaPipelineGuideZotero.openSuiteDoctorDialog(targetDoc, {
                cssUri: (typeof rootURI === "string" ? rootURI : "chrome://library-sentinel/content/") + "content/pipeline-guide-zotero.css",
                stageId: "l0",
                sourcePluginId: "zotero-library-sentinel@asstrole",
                sourcePluginName: "Library Sentinel (Zotero)",
              });
            } else {
              openWindow("My Library", null, { openDoctor: true, stageId: "l0", sourcePluginId: "zotero-library-sentinel@asstrole", sourcePluginName: "Library Sentinel (Zotero)" });
            }
          });
          rightCluster.appendChild(docBtn);

          const helpBtn = mk("button", "zls-pane-help-btn");
          helpBtn.setAttribute("type", "button");
          helpBtn.setAttribute("title", "Open Library Sentinel — 5-Tab Hygiene & Citation Chaser Visual Guide");
          helpBtn.setAttribute("aria-label", "Library Sentinel Quick Guide");
          helpBtn.appendChild(mkSvgIcon("help"));
          helpBtn.addEventListener("click", () => {
            if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.openStudioGuideDialog === "function") {
              AporiaPipelineGuideZotero.openStudioGuideDialog(targetDoc, "library-sentinel", {
                cssUri: (typeof rootURI === "string" ? rootURI : "chrome://library-sentinel/content/") + "content/pipeline-guide-zotero.css",
                actions: [
                  {
                    label: "🛡️ Open Hygiene Workspace",
                    accent: true,
                    closeOnClick: true,
                    onClick: () => openWindow("My Library"),
                  },
                ],
              });
            } else {
              openWindow("My Library", null, { showGuide: true });
            }
          });
          rightCluster.appendChild(helpBtn);

          const pgZlsOrb = (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) || Zotero?.AporiaPipelineGuideZotero || null;
          const unifiedOrbTip = (pgZlsOrb && pgZlsOrb.ZOTERO_UNIFIED_ORB_TIP) || "Aporia Atelier — Click for Suite Cockpit & Plugins · Right-click for Organon Suite Doctor";
          const aaMark = mk("button", "zls-pane-aa-mark");
          aaMark.setAttribute("type", "button");
          aaMark.setAttribute("title", unifiedOrbTip);
          aaMark.setAttribute("aria-label", unifiedOrbTip);
          const onZlsOrb = (ev) => {
            if (ev && ev.defaultPrevented) return;
            const pg = pgZlsOrb || Zotero?.AporiaPipelineGuideZotero;
            if (pg && pg.handleZoteroAporiaOrbActivation) return pg.handleZoteroAporiaOrbActivation(win, targetDoc, aaMark, ev);
            const cc = Zotero.TaxonomyTriage?.api?.openCommandCenterWindow;
            if (typeof cc === "function") cc({ parentWin: win, tab: "cockpit" });
            else openWindow("My Library");
          };
          aaMark.addEventListener("click", onZlsOrb);
          aaMark.addEventListener("contextmenu", onZlsOrb);
          const aaSvg = mkSvgEl("svg", { viewBox: "0 0 28 28", width: 13, height: 13, "aria-hidden": "true" });
          aaSvg.appendChild(mkSvgEl("path", { d: "M 19.8 4.2 A 11.4 11.4 0 1 0 23.8 8.2", fill: "none", stroke: isDark ? "#818cf8" : "#4f46e5", "stroke-width": 1.9, "stroke-linecap": "round" }));
          aaSvg.appendChild(mkSvgEl("circle", { cx: 22.3, cy: 5.7, r: 1.6, fill: isDark ? "#c4b5fd" : "#7c3aed" }));
          aaSvg.appendChild(mkSvgEl("path", { d: "M 8.6 20.4 L 14 7.0 L 19.4 20.4", fill: "none", stroke: isDark ? "#a78bfa" : "#6d28d9", "stroke-width": 2.05, "stroke-linecap": "round", "stroke-linejoin": "round" }));
          aaSvg.appendChild(mkSvgEl("line", { x1: 10.6, y1: 15.8, x2: 17.4, y2: 15.8, stroke: "#7c3aed", "stroke-width": 1.5, "stroke-linecap": "round" }));
          aaSvg.appendChild(mkSvgEl("circle", { cx: 14, cy: 15.8, r: 1.75, fill: "#7c3aed", stroke: "#ddd6fe", "stroke-width": 0.9 }));
          aaMark.appendChild(aaSvg);
          rightCluster.appendChild(aaMark);
          titleRow.appendChild(rightCluster);
          titles.appendChild(titleRow);

          // Row-2 Canonical Zotero Suite Companion Dock (L1 -> L5)
          const dockDefs = [
            {
              ok: Boolean(Zotero.TaxonomyNotetaker),
              color: isDark ? "#f59e0b" : "#d97706",
              tip: "L1 · Taxonomy Note-Taker — Open Nested Tag Tree Explorer",
              path: "M12 3l7 7-8.5 8.5H4v-6.5L12 3z M4 21h16",
              run: () => {
                const api = Zotero.TaxonomyNotetaker && (Zotero.TaxonomyNotetaker.api || Zotero.TaxonomyNotetaker);
                if (api && typeof api.openNestedTagTreeWindow === "function") api.openNestedTagTreeWindow({ win });
                else if (api && typeof api.openDigestForCollectionOrLibrary === "function") api.openDigestForCollectionOrLibrary(null, { win });
              },
            },
            {
              ok: Boolean(Zotero.QualitativeStudio),
              color: isDark ? "#e879f9" : "#a21caf",
              tip: "L1.5 · Qualitative Studio — Open CAQDAS, Transcripts & REFI-QDA",
              path: "M9 5H2v7l6.29 6.29c.94.94 2.48.94 3.42 0l3.58-3.58c.94-.94.94-2.48 0-3.42L9 5Z M6 9.01V9 M15 5l6.3 6.3a2.4 2.4 0 0 1 0 3.4L17 19",
              run: () => {
                const api = Zotero.QualitativeStudio && (Zotero.QualitativeStudio.openWindow ? Zotero.QualitativeStudio : Zotero.QualitativeStudio.api);
                if (api && typeof api.openWindow === "function") api.openWindow({ parentWin: win });
              },
            },
            {
              ok: Boolean(Zotero.TaxonomyTriage && Zotero.TaxonomyTriage.api && Zotero.TaxonomyTriage.api.openCommandCenterWindow),
              color: isDark ? "#38bdf8" : "#0284c7",
              tip: "Aporia Atelier Command Center",
              path: "M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z",
              run: () => Zotero.TaxonomyTriage.api.openCommandCenterWindow({ parentWin: win, tab: "objectives" }),
            },
            {
              ok: Boolean(Zotero.TaxonomyConstellation),
              color: isDark ? "#a78bfa" : "#6d28d9",
              tip: "L3 · Taxonomy Constellation — Open Epistemic Graph",
              path: "M12 3l2.2 5.3L19.5 10.5l-5.3 2.2L12 18l-2.2-5.3L4.5 10.5l5.3-2.2z",
              run: () => {
                const api = Zotero.TaxonomyConstellation && (Zotero.TaxonomyConstellation.api || Zotero.TaxonomyConstellation);
                if (api && typeof api.openWindow === "function") api.openWindow({ parentWin: win });
                else if (api && typeof api.openConstellationWindow === "function") api.openConstellationWindow(win);
              },
            },
            {
              ok: Boolean(Zotero.EvidenceLoom),
              color: isDark ? "#fb923c" : "#c2410c",
              tip: "L3.5 · Evidence Loom — Open Manuscript Outliner & R&R Studio",
              path: "M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z M22 17.65l-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65 M22 12.65l-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65",
              run: () => {
                const api = Zotero.EvidenceLoom && (Zotero.EvidenceLoom.openWindow ? Zotero.EvidenceLoom : Zotero.EvidenceLoom.api);
                if (api && typeof api.openWindow === "function") api.openWindow({ parentWin: win });
              },
            },
            {
              ok: Boolean(Zotero.CitationProvenance),
              color: isDark ? "#fbbf24" : "#b45309",
              tip: "L4 · Citation Provenance — Open Quote & Retraction Auditor",
              path: "M12 2.8L19 5.8v5.8c0 4.6-3.1 7.9-7 9.4-3.9-1.5-7-4.8-7-9.4V5.8L12 2.8z M9.2 12.2l2 2 3.8-4",
              run: () => {
                const api = Zotero.CitationProvenance && (Zotero.CitationProvenance.api || Zotero.CitationProvenance);
                if (api && typeof api.openAuditWindow === "function") api.openAuditWindow({ tab: "findings" });
                else if (api && typeof api.openWindow === "function") api.openWindow();
              },
            },
            {
              ok: Boolean(Zotero.AtelierOrganon),
              color: isDark ? "#c084fc" : "#7e22ce",
              tip: "L5 · Atelier Organon — Open Multi-Model AI Workbench",
              path: "M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19z M15.8 8.2l-2.2 5.4-5.4 2.2 2.2-5.4z",
              run: () => {
                const api = Zotero.AtelierOrganon && (Zotero.AtelierOrganon.api || Zotero.AtelierOrganon);
                if (api && typeof api.openWorkbenchWindow === "function") api.openWorkbenchWindow({ parentWin: win });
                else if (api && typeof api.openWindow === "function") api.openWindow(win);
              },
            },
          ].filter((d) => d.ok);
          let sentinelDockEl = null;
          if (dockDefs.length) {
            const dock = mk("div", "zls-pane-dock");
            for (const d of dockDefs) {
              const b = mk("button", "zls-pane-dock-btn");
              b.setAttribute("type", "button");
              b.setAttribute("title", d.tip);
              b.style.color = d.color;
              const sv = mkSvgEl("svg", { viewBox: "0 0 24 24", width: 11, height: 11, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
              sv.appendChild(mkSvgEl("path", { d: d.path }));
              b.appendChild(sv);
              b.addEventListener("click", () => { try { d.run(); } catch (_) {} });
              dock.appendChild(b);
            }
            sentinelDockEl = dock;
            titles.appendChild(dock);
          }

          titles.appendChild(
            mk(
              "div",
              "zls-pane-sub",
              isDemoActive
                ? "🧪 Sample Item · " + ([norm.creators, norm.year].filter(Boolean).join(" · ") || "Read-Only")
                : (formatItemByline(item) || norm.itemType || "Scholarly item")
            )
          );
          brand.appendChild(titles);
          head.appendChild(brand);
          if (
            sentinelDockEl &&
            typeof AporiaPipelineGuideZotero !== "undefined" &&
            typeof AporiaPipelineGuideZotero.attachZoteroPaneFloatingAppsBar === "function"
          ) {
            AporiaPipelineGuideZotero.attachZoteroPaneFloatingAppsBar(targetDoc, {
              headEl: head,
              rightClusterEl: rightCluster,
              dockEl: sentinelDockEl,
              isDark,
              accentDark: "#34d399",
              accentLight: "#047857",
            });
          }
          wrap.appendChild(head);

          if (isDemoActive) {
            const dBar = mk("div", "zls-pane-demo-banner");
            dBar.appendChild(mk("span", "", "🧪 Sample Hygiene Audit (6 synthetic items · read-only)"));
            const exBtn = mk("button", "zls-pane-console-btn", "Exit");
            exBtn.setAttribute("type", "button");
            exBtn.addEventListener("click", () => {
              _paneDemoMode = false;
              paintPane();
            });
            dBar.appendChild(exBtn);
            wrap.appendChild(dBar);
          }

          // 6-Lamp Avionics Hardware Annunciator Dashboard
          const canEdit = !isDemoActive && isLibraryEditable(item.libraryID, Zotero);
          const hasPdf = Boolean(norm.hasPdf || pdfAtts.length > 0);
          const rawDoi = String(norm.doi || "").trim();
          const rawCite = String(norm.citekey || "").replace(/^@/, "").trim();
          const hasFnIssue = hasPdf && fnIssues.length > 0;
          const lamps = [
            {
              kicker: "APA 7",
              state: lint.titleChanged ? "warn" : "ok",
              value: lint.titleChanged ? "FIX CASE" : "CLEAN",
              tip: lint.titleChanged
                ? "Proposed APA 7 sentence case:\n" + lint.proposedTitle + "\n(Click to apply in Zotero)"
                : "Title passes APA 7 sentence-case & proper-noun check",
              onClick: async () => {
                if (lint.titleChanged && canEdit) {
                  const res = await applyApa7TitleToItem(item);
                  if (res && res.changed) notify("Library Sentinel", "Updated title to APA 7 sentence case.");
                  paintPane();
                } else {
                  openWindow("My Library", null, { tab: "apa" });
                }
              },
            },
            {
              kicker: "VENUE",
              state: pp.isPreprint ? "warn" : "ok",
              value: pp.isPreprint ? String(pp.server || "PREPRINT").toUpperCase().slice(0, 9) : "JOURNAL",
              tip: pp.isPreprint
                ? "Preprint (" + pp.server + ") — click to check Crossref for published journal upgrade"
                : "Published / standard venue — click to open Preprints tab",
              onClick: async () => {
                if (pp.isPreprint) {
                  const res = await checkPreprintUpgrade(item);
                  if (!res.candidate) notify("Library Sentinel", "No published journal match found on Crossref yet.");
                  else notify("Library Sentinel — Upgrade Found", res.candidate.publicationTitle + " (" + res.candidate.year + ")");
                } else {
                  openWindow("My Library", null, { tab: "preprints" });
                }
              },
            },
            {
              kicker: "FULL TEXT",
              state: hasPdf ? "ok" : "miss",
              value: hasPdf ? "PDF READY" : "NO PDF",
              tip: hasPdf ? "PDF attached — click to open in Zotero Reader" : "No PDF attached — click to open Hygiene Workspace",
              onClick: () => {
                if (hasPdf && pdfAtts[0] && pdfAtts[0].id && Zotero.Reader && typeof Zotero.Reader.open === "function") {
                  try { Zotero.Reader.open(pdfAtts[0].id); return; } catch (_) {}
                }
                openWindow("My Library", null, { tab: "missing-pdf" });
              },
            },
            {
              kicker: "DOI",
              state: rawDoi ? "ok" : "miss",
              value: rawDoi ? "VERIFIED" : "NO DOI",
              tip: rawDoi ? "DOI: " + rawDoi + " (Click to copy DOI)" : "No DOI recorded — click to open Hygiene Workspace",
              onClick: () => {
                if (rawDoi && copyPlainTextZls(rawDoi)) notify("Library Sentinel", "Copied DOI: " + rawDoi);
                else openWindow("My Library");
              },
            },
            {
              kicker: "CITEKEY",
              state: rawCite ? "ok" : "miss",
              value: rawCite ? ("@" + (rawCite.length > 8 ? rawCite.slice(0, 7) + "…" : rawCite)) : "NO KEY",
              tip: rawCite ? "Citekey: @" + rawCite + " (Click to copy [@" + rawCite + "])" : "No citekey found",
              onClick: () => {
                if (rawCite && copyPlainTextZls("[@" + rawCite + "]")) notify("Library Sentinel", "Copied [@" + rawCite + "]");
              },
            },
            {
              kicker: "PDF FILE",
              state: !hasPdf ? "miss" : hasFnIssue ? "warn" : "ok",
              value: !hasPdf ? "N/A" : hasFnIssue ? "OPAQUE" : "CLEAN",
              tip: !hasPdf
                ? "No PDF attachment to lint"
                : hasFnIssue
                ? "Opaque PDF filename — Suggested: " + fnIssues[0].proposedFilename + (canEdit ? " (Click to rename)" : "")
                : "PDF filename follows clean Author_Year_Title convention",
              onClick: async () => {
                if (hasFnIssue && canEdit && fnIssues[0] && fnIssues[0].id) {
                  const res = await applyAttachmentFilename(fnIssues[0].id, fnIssues[0].proposedFilename);
                  if (res && res.renamed) notify("Library Sentinel", "Renamed PDF to " + fnIssues[0].proposedFilename);
                  paintPane();
                } else {
                  openWindow("My Library", null, { tab: "filenames" });
                }
              },
            },
          ];

          const cleanCount = lamps.filter((l) => l.state === "ok").length;
          const warnCount = lamps.filter((l) => l.state === "warn").length + (itemTagCollisions.length > 0 ? 1 : 0);

          const annunTop = mk("div", "zls-pane-annun-top");
          annunTop.appendChild(mk("span", "zls-pane-kicker", "ITEM TELEMETRY"));
          const meterWrap = mk("div", "zls-pane-meter-wrap");
          const segMeter = mk("div", "zls-pane-seg-meter");
          for (const lp of lamps) {
            segMeter.appendChild(mk("span", "zls-pane-seg is-" + lp.state));
          }
          meterWrap.appendChild(segMeter);
          meterWrap.appendChild(mk("span", "zls-pane-meter-lbl " + (cleanCount === 6 && warnCount === 0 ? "is-ok" : warnCount > 0 ? "is-warn" : ""), cleanCount + "/6 CLEAN"));
          annunTop.appendChild(meterWrap);
          wrap.appendChild(annunTop);

          const bezel = mk("div", "zls-pane-bezel");
          const grid = mk("div", "zls-pane-lamp-grid");
          for (const lp of lamps) {
            const cell = mk("button", "zls-pane-lamp is-" + lp.state);
            cell.setAttribute("type", "button");
            cell.setAttribute("title", lp.tip);
            const top = mk("div", "zls-pane-lamp-top");
            top.appendChild(mk("span", "zls-pane-led is-" + lp.state));
            top.appendChild(mk("span", "zls-pane-lamp-kicker", lp.kicker));
            cell.appendChild(top);
            cell.appendChild(mk("div", "zls-pane-lamp-val", lp.value));
            cell.addEventListener("click", () => lp.onClick());
            grid.appendChild(cell);
          }
          bezel.appendChild(grid);

          if (itemTagCollisions.length > 0) {
            const sample = itemTagCollisions.slice(0, 2).map((c) => (c.variants || []).map((v) => v.tag).join(" vs ")).join(" · ");
            const fBtn = mk("button", "zls-pane-fault", itemTagCollisions.length + " TAG COLLISION · " + sample);
            fBtn.setAttribute("type", "button");
            fBtn.setAttribute("title", "Case-variant tags detected — click to merge in Hygiene Workspace");
            fBtn.addEventListener("click", () => openWindow("My Library", null, { tab: "tags" }));
            bezel.appendChild(fBtn);
          }
          wrap.appendChild(bezel);

          // Recessed 1-Line Suggestion Micro-Console
          if (lint.titleChanged || hasFnIssue) {
            const cBox = mk("div", "zls-pane-console");
            if (lint.titleChanged && lint.proposedTitle) {
              const r = mk("div", "zls-pane-console-row");
              r.appendChild(mk("span", "zls-pane-console-tag", "APA 7"));
              const v = mk("span", "zls-pane-console-val", lint.proposedTitle);
              v.setAttribute("title", lint.proposedTitle);
              r.appendChild(v);
              const ab = mk("button", "zls-pane-console-btn", canEdit ? "Apply" : "Copy");
              ab.setAttribute("type", "button");
              ab.addEventListener("click", async () => {
                if (canEdit) {
                  const res = await applyApa7TitleToItem(item);
                  if (res && res.changed) notify("Library Sentinel", "Updated title to APA 7 sentence case.");
                  paintPane();
                } else if (copyPlainTextZls(lint.proposedTitle)) {
                  notify("Library Sentinel", "Copied proposed APA 7 title.");
                }
              });
              r.appendChild(ab);
              cBox.appendChild(r);
            }
            if (hasFnIssue && fnIssues[0] && fnIssues[0].proposedFilename) {
              const propFn = fnIssues[0].proposedFilename;
              const r = mk("div", "zls-pane-console-row");
              r.appendChild(mk("span", "zls-pane-console-tag", "PDF"));
              const v = mk("span", "zls-pane-console-val", propFn);
              v.setAttribute("title", propFn);
              r.appendChild(v);
              const rb = mk("button", "zls-pane-console-btn", canEdit ? "Rename" : "Copy");
              rb.setAttribute("type", "button");
              rb.addEventListener("click", async () => {
                if (canEdit && fnIssues[0].id) {
                  const res = await applyAttachmentFilename(fnIssues[0].id, propFn);
                  if (res && res.renamed) notify("Library Sentinel", "Renamed PDF to " + propFn);
                  paintPane();
                } else if (copyPlainTextZls(propFn)) {
                  notify("Library Sentinel", "Copied suggested PDF filename.");
                }
              });
              r.appendChild(rb);
              cBox.appendChild(r);
            }
            wrap.appendChild(cBox);
          }

          // Library Hygiene Pulse Card (1:1 parity with Obsidian Library Sentinel sidebar)
          const pulseBox = mk("div", "zls-pane-pulse");
          const pHead = mk("div", "zls-pane-annun-top");
          pHead.appendChild(mk("span", "zls-pane-kicker", "LIBRARY HYGIENE PULSE"));
          if (activeReport && activeReport.summary) {
            const s = activeReport.summary;
            const totalItemsCount = Number(s.totalItems || (isDemoActive ? demoBundle.items.length : _cachedAuditItems.length) || 0);
            const rawScore = s.healthScore != null ? s.healthScore : s.hygieneScore;
            const pulseCountTxt = Number.isFinite(Number(rawScore)) && totalItemsCount > 0
              ? `Hygiene ${Math.round(Number(rawScore))}/100 · ${totalItemsCount} items`
              : `${totalItemsCount} items`;
            pHead.appendChild(mk("span", "zls-pane-meter-lbl", pulseCountTxt));
            pulseBox.appendChild(pHead);
            const pGrid = mk("div", "zls-pane-pulse-grid");
            const pDefs = [
              { tab: "apa", lbl: "APA 7", n: Number(s.apaFixCount || s.apaCount || (activeReport.apaIssues || []).length || 0) },
              { tab: "preprints", lbl: "Preprints", n: Number(s.preprintCount || (activeReport.preprints || []).length || 0) },
              { tab: "duplicates", lbl: "Duplicates", n: Number(s.duplicateGroupCount || s.duplicateCount || (activeReport.duplicateGroups || []).length || 0) },
              { tab: "tags", lbl: "Tag Case", n: Number(s.tagCollisionCount || (activeReport.tagCollisions || []).length || 0) },
              { tab: "filenames", lbl: "PDF Names", n: Number(s.attachmentRenameCount || (activeReport.attachmentRenames || []).length || 0) },
              { tab: "missing-pdf", lbl: "No PDF", n: Number(s.missingPdfCount || (activeReport.missingPdfItems || activeReport.missingPdfs || []).length || 0) },
            ];
            for (const pd of pDefs) {
              const pb = mk("button", "zls-pane-pulse-btn" + (pd.n > 0 ? " has-hits" : ""));
              pb.setAttribute("type", "button");
              pb.setAttribute("title", pd.lbl + ": " + pd.n + " — click to open in Hygiene Workspace");
              pb.appendChild(mk("span", "zls-pane-pulse-val", String(pd.n)));
              pb.appendChild(mk("span", "zls-pane-pulse-lbl", pd.lbl));
              pb.addEventListener("click", () => openWindow("My Library", null, { tab: pd.tab }));
              pGrid.appendChild(pb);
            }
            pulseBox.appendChild(pGrid);
          } else {
            const scanBtn = mk("button", "zls-pane-console-btn", "↻ Scan Library");
            scanBtn.setAttribute("type", "button");
            scanBtn.addEventListener("click", async () => {
              scanBtn.textContent = "Scanning…";
              try { await auditLibrary(); } catch (_) {}
              paintPane();
            });
            pHead.appendChild(scanBtn);
            pulseBox.appendChild(pHead);
          }
          wrap.appendChild(pulseBox);

          const acts = mk("div", "zls-pane-acts");
          const openBtn = mk("button", "zls-pane-btn", "↗ Hygiene Workspace");
          openBtn.setAttribute("type", "button");
          openBtn.addEventListener("click", () => openWindow("My Library"));
          acts.appendChild(openBtn);
          const frontBtn = mk("button", "zls-pane-btn", "🧭 Living Frontier");
          frontBtn.setAttribute("type", "button");
          frontBtn.setAttribute("title", "Discover OpenAlex works, bidirectional snowballing & _Frontier_Inbox intake");
          frontBtn.addEventListener("click", () => openWindow("My Library", null, { tab: "frontier" }));
          acts.appendChild(frontBtn);
          if (!isDemoActive && (norm.doi || norm.title)) {
            const firstCreator = norm.creators ? String(norm.creators).split(",")[0].trim() : "";
            const seedPayload = {
              itemID: item.id,
              key: norm.key,
              title: norm.title,
              year: norm.year,
              doi: norm.doi,
              creators: norm.creators,
              label: [firstCreator || norm.title.slice(0, 22), norm.year ? ("(" + norm.year + ")") : ""].filter(Boolean).join(" "),
            };
            const citeByBtn = mk("button", "zls-pane-btn", "🔗 Cited By");
            citeByBtn.setAttribute("type", "button");
            citeByBtn.setAttribute("title", "Forward Snowball in Living Frontier — find newer papers citing this item");
            citeByBtn.addEventListener("click", () =>
              openWindow("My Library", null, { tab: "frontier", snowballItem: seedPayload, snowballDirection: "cites" })
            );
            acts.appendChild(citeByBtn);
            const refsBtn = mk("button", "zls-pane-btn", "📚 References");
            refsBtn.setAttribute("type", "button");
            refsBtn.setAttribute("title", "Backward Snowball in Living Frontier — inspect foundational works cited by this item");
            refsBtn.addEventListener("click", () =>
              openWindow("My Library", null, { tab: "frontier", snowballItem: seedPayload, snowballDirection: "references" })
            );
            acts.appendChild(refsBtn);
          }
          const chaseBtn = mk("button", "zls-pane-btn", "🔎 Citation Chaser");
          chaseBtn.setAttribute("type", "button");
          chaseBtn.addEventListener("click", () =>
            openWindow("My Library", null, {
              tab: "chaser",
              citingItemID: !isDemoActive ? item.id : null,
              citingItemKey: !isDemoActive ? norm.key : "",
              citingTitle: !isDemoActive ? norm.title : "",
            })
          );
          acts.appendChild(chaseBtn);
          const demoBtn = mk("button", "zls-pane-btn" + (isDemoActive ? " is-demo-on" : ""), isDemoActive ? "Exit Sample Audit" : "🧪 Sample Audit");
          demoBtn.setAttribute("type", "button");
          demoBtn.setAttribute(
            "title",
            isDemoActive
              ? "Return to your live Zotero library diagnostics"
              : "Run a 100% in-memory sample hygiene audit over 6 synthetic defective items (zero library writes)"
          );
          demoBtn.addEventListener("click", () => {
            _paneDemoMode = !_paneDemoMode;
            paintPane();
          });
          acts.appendChild(demoBtn);
          wrap.appendChild(acts);
          host.appendChild(wrap);
        };
        body._zlsRepaintPane = () => {
          if (body && body.isConnected && _paneRenderSeq.get(body) === renderSeq) paintPane();
        };
        if (!body._zlsThemeWatchBound && targetDoc) {
          body._zlsThemeWatchBound = true;
          const onSentinelThemeChange = () => {
            if (typeof body._zlsRepaintPane === "function") body._zlsRepaintPane();
          };
          const pgZotWatch = (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) || (typeof Zotero !== "undefined" && Zotero.AporiaPipelineGuideZotero) || null;
          if (pgZotWatch && typeof pgZotWatch.bindZoteroThemeWatcher === "function") {
            pgZotWatch.bindZoteroThemeWatcher(targetDoc, onSentinelThemeChange, body, { persistent: true });
          } else if (win && typeof win.matchMedia === "function") {
            try {
              const mq = win.matchMedia("(prefers-color-scheme: dark)");
              if (mq && typeof mq.addEventListener === "function") {
                mq.addEventListener("change", onSentinelThemeChange);
                win.addEventListener("unload", () => { try { mq.removeEventListener("change", onSentinelThemeChange); } catch (_) {} }, { once: true });
              }
            } catch (_) {}
          }
        }
        paintPane();
      },
    });
  }

  function syncConsolidatedMenus() {
    const nextConsolidated = isMenuConsolidated();
    if (nextConsolidated === _menusConsolidated && (_usingMenuManager || _registeredMenus.length > 0)) return;
    _menusConsolidated = nextConsolidated;
    unregisterMenusViaManager();
    for (const entry of _registeredMenus) {
      try { entry.el.remove(); } catch (_) {}
    }
    _registeredMenus.length = 0;
    if (!registerMenusViaManager()) {
      for (const win of Zotero.getMainWindows?.() || []) {
        registerMenusOnWindow(win);
      }
    }
  }

  function registerWithSuiteRegistry() {
    const reg = ensureResearcherSuiteRegistry(Zotero, "ResearcherSuiteRegistry");
    if (reg && typeof reg.registerPlugin === "function") {
      reg.registerPlugin({
        id: PLUGIN_ID,
        name: "Library Sentinel",
        layer: 0,
        version: typeof addonVersion !== "undefined" ? addonVersion : DEFAULT_VERSION,
        getHealth: () => ({ id: PLUGIN_ID, active: true, coreVersion: core ? core.CORE_VERSION : "" }),
        auditLibrary,
        lintItem: (item) => core ? core.lintApa7Title(normalizeZoteroItem(item, Zotero), { extraProperNouns: getPref("extraProperNouns", "") }) : null,
        openWindow,
        getActions: () => [
          {
            id: "open-hygiene-workspace",
            label: "Open Library Sentinel Hygiene Workspace…",
            run: (win) => openWindow({ parentWin: win || Zotero.getMainWindow?.() }),
          },
          {
            id: "open-living-frontier",
            label: "Open Living Frontier Discovery (OpenAlex)…",
            run: (win) => openWindow({ parentWin: win || Zotero.getMainWindow?.(), initialTab: "frontier" }),
          },
          {
            id: "open-citation-chaser",
            label: "Open Citation & Bibliography Chaser Tab…",
            run: (win) => openWindow({ parentWin: win || Zotero.getMainWindow?.(), initialTab: "chaser" }),
          },
          {
            id: "snowball-citing-papers",
            label: "Living Frontier: Snowball Citing Papers (Cited By) for Selected Item…",
            run: (win) =>
              openWindow({
                parentWin: win || Zotero.getMainWindow?.(),
                initialTab: "frontier",
                snowballItem: getSelectedZoteroSeedItem(),
                snowballDirection: "cites",
              }),
          },
          {
            id: "snowball-referenced-works",
            label: "Living Frontier: Snowball Referenced Works (References) for Selected Item…",
            run: (win) =>
              openWindow({
                parentWin: win || Zotero.getMainWindow?.(),
                initialTab: "frontier",
                snowballItem: getSelectedZoteroSeedItem(),
                snowballDirection: "references",
              }),
          },
        ],
      });
    }
    if (reg && typeof reg.subscribe === "function" && !_unsubSuiteRegistry) {
      _unsubSuiteRegistry = reg.subscribe((_ev, detail) => {
        if (!detail || detail.id !== PLUGIN_ID) {
          syncConsolidatedMenus();
        }
      });
    }
  }

  let _autoRenameNotifierId = null;

  function syncAutoRenameObserver() {
    if (_autoRenameNotifierId && Zotero.Notifier && typeof Zotero.Notifier.unregisterObserver === "function") {
      try { Zotero.Notifier.unregisterObserver(_autoRenameNotifierId); } catch (_) {}
      _autoRenameNotifierId = null;
    }
    if (getPref("autoRenameOnImport", false) !== true) return false;
    if (!Zotero.Notifier || typeof Zotero.Notifier.registerObserver !== "function") return false;
    const observer = {
      notify(event, type, ids) {
        if (event !== "add" || type !== "item" || !Array.isArray(ids) || !core) return;
        for (const id of ids) {
          Promise.resolve().then(async () => {
            try {
              const att = Zotero.Items
                ? (typeof Zotero.Items.getAsync === "function" ? await Zotero.Items.getAsync(id) : Zotero.Items.get(id))
                : null;
              if (!att || att.deleted || typeof att.isAttachment !== "function" || !att.isAttachment()) return;
              if (!isLibraryEditable(att.libraryID, Zotero)) return;
              if (!(att.isImportedAttachment?.() || att.isLinkedFileAttachment?.())) return;
              if (String(att.attachmentContentType || "").toLowerCase() !== "application/pdf") return;
              const filePath = typeof att.getFilePathAsync === "function" ? await att.getFilePathAsync() : "";
              if (!filePath) return;
              const parent = att.parentID && Zotero.Items
                ? (typeof Zotero.Items.getAsync === "function" ? await Zotero.Items.getAsync(att.parentID) : Zotero.Items.get(att.parentID))
                : null;
              if (!parent || parent.deleted) return;
              const norm = normalizeZoteroItem(parent, Zotero);
              if (!norm) return;
              let curName = "";
              try {
                curName = typeof att.attachmentFilename === "string" ? att.attachmentFilename : "";
              } catch (_) {}
              if (!curName && att.getField) curName = String(att.getField("title") || "");
              const plan = core.lintAttachmentFilenames([{
                id: att.id,
                key: att.key,
                filename: curName,
                title: norm.title,
                creators: norm.creators,
                year: norm.year,
                citekey: norm.citekey,
              }], {
                pattern: getPref("attachmentRenamePattern", "{{authorYear}} - {{title}}"),
                onlyOpaque: true,
              });
              if (plan && plan.length && plan[0].proposedFilename && plan[0].proposedFilename !== curName) {
                await applyAttachmentFilename(att.id, plan[0].proposedFilename);
              }
            } catch (_) {}
          });
        }
      },
    };
    _autoRenameNotifierId = Zotero.Notifier.registerObserver(observer, ["item"], "library-sentinel-auto-rename");
    return true;
  }

  function teardownSharedOverlaysOnWin(win) {
    if (!win) return;
    try {
      const pg = win.AporiaPipelineGuideZotero || (typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null);
      if (pg && typeof pg.teardownZoteroWindowOverlays === "function") {
        pg.teardownZoteroWindowOverlays(win);
        return;
      }
    } catch (_) {}
    const doc = win.document;
    if (!doc) return;
    for (const id of ["zls-dest-modal-backdrop", "aa-zdoc-lightbox-backdrop", "aa-zpipe-backdrop", "aa-zcart-backdrop", "aa-zcomp-backdrop", "aa-zdoc-backdrop", "aa-zchron-guide-backdrop", "aa-zsguide-backdrop"]) {
      try {
        const el = doc.getElementById(id);
        if (el) {
          if (typeof el.__aaClose === "function") el.__aaClose();
          else if (el.parentNode) el.parentNode.removeChild(el);
        }
      } catch (_) {}
    }
  }

  Zotero.LibrarySentinel = {
    core,
    getPref,
    setPref,
    auditLibrary,
    getCachedAuditItems: () => _cachedAuditItems.slice(),
    applyApa7TitleToItem,
    checkPreprintUpgrade,
    applyPreprintUpgradeToItem,
    searchCitationChaser,
    importChasedReference,
    listEditableCollections,
    listDestinationLibraries,
    createCollectionInLibrary,
    getRecentImportDestinations,
    recordRecentImportDestination,
    ensureFrontierInboxCollection,
    getActiveStudyFrontierSeeds,
    getSelectedZoteroSeedItem,
    resolveOpenAlexWorkForItem,
    openItemPdfInReader,
    openItemInTaxonomyTriage,
    mergeTagCollisionGroup,
    applyAttachmentFilename,
    syncCustomColumn,
    syncAutoRenameObserver,
    openWindow,
    hooks: {
      async onStartup() {
        await registerPrefPane();
        await syncCustomColumn();
        syncAutoRenameObserver();
        for (const win of Zotero.getMainWindows()) {
          win?.MozXULElement?.insertFTLIfNeeded?.("library-sentinel.ftl");
        }
        _menusConsolidated = isMenuConsolidated();
        if (!registerMenusViaManager()) {
          for (const win of Zotero.getMainWindows()) {
            registerMenusOnWindow(win);
          }
        }
        registerReaderMenu();
        registerItemPaneSection();
        registerWithSuiteRegistry();
        try { ((typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) || Zotero.AporiaPipelineGuideZotero)?.registerAporiaLocalBridgeOwner?.(Zotero, { ownerId: addonID || PLUGIN_ID, addonVersion: typeof addonVersion !== "undefined" ? addonVersion : "1.3.0" }); } catch (_) {}
      },
      async onMainWindowLoad(win) {
        win?.MozXULElement?.insertFTLIfNeeded?.("library-sentinel.ftl");
        _menusConsolidated = isMenuConsolidated();
        if (!_usingMenuManager) {
          registerMenusOnWindow(win);
        }
        try {
          const pgz =
            win?.AporiaPipelineGuideZotero ||
            (typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null) ||
            Zotero?.AporiaPipelineGuideZotero;
          if (pgz && typeof pgz.bindF4DoctorShortcut === "function" && win?.document) {
            pgz.bindF4DoctorShortcut(win, win.document, {
              cssUri: (typeof rootURI === "string" ? rootURI : "chrome://library-sentinel/content/") + "content/pipeline-guide-zotero.css",
              stageId: "l0-sentinel",
              sourcePluginId: "zotero-library-sentinel@asstrole",
              sourcePluginName: "Library Sentinel (Zotero)",
            });
          }
        } catch (_) {}
      },
      async onMainWindowUnload(win) {
        teardownSharedOverlaysOnWin(win);
        for (let i = _registeredMenus.length - 1; i >= 0; i--) {
          const entry = _registeredMenus[i];
          if (entry.doc === win.document) {
            try { entry.el.remove(); } catch (_) {}
            _registeredMenus.splice(i, 1);
          }
        }
      },
      async onShutdown() {
        _menusConsolidated = false;
        _cachedAuditItems = [];
        _lastAuditReport = null;
        if (typeof _unsubSuiteRegistry === "function") {
          try { _unsubSuiteRegistry(); } catch (_) {}
          _unsubSuiteRegistry = null;
        }
        if (_autoRenameNotifierId && Zotero.Notifier && typeof Zotero.Notifier.unregisterObserver === "function") {
          try { Zotero.Notifier.unregisterObserver(_autoRenameNotifierId); } catch (_) {}
          _autoRenameNotifierId = null;
        }
        unregisterReaderMenu();
        unregisterMenusViaManager();
        unregisterPrefPane();
        if (_customColumnID) {
          if (Zotero.ItemTreeColumns && typeof Zotero.ItemTreeColumns.unregister === "function") {
            try { await Zotero.ItemTreeColumns.unregister(_customColumnID); } catch (_) {}
          } else if (Zotero.ItemTreeManager && typeof Zotero.ItemTreeManager.unregisterColumn === "function") {
            try { await Zotero.ItemTreeManager.unregisterColumn(_customColumnID); } catch (_) {}
          }
          _customColumnID = null;
        }
        for (const entry of _registeredMenus) {
          try { entry.el.remove(); } catch (_) {}
        }
        _registeredMenus.length = 0;
        if (_sentinelWin) {
          try { if (!_sentinelWin.closed) _sentinelWin.close(); } catch (_) {}
          _sentinelWin = null;
        }
        try {
          if (typeof Services !== "undefined" && Services.wm) {
            if (typeof Services.wm.getEnumerator === "function") {
              const en = Services.wm.getEnumerator("zls-sentinel-window");
              while (en && en.hasMoreElements()) {
                const w = en.getNext();
                try { if (w && !w.closed) w.close(); } catch (_) {}
              }
            } else if (typeof Services.wm.getMostRecentWindow === "function") {
              const w = Services.wm.getMostRecentWindow("zls-sentinel-window");
              if (w && !w.closed) w.close();
            }
          }
        } catch (_) {}
        for (const win of Zotero.getMainWindows?.() || []) {
          teardownSharedOverlaysOnWin(win);
          try { win?.document?.getElementById?.("zls-pane-style")?.remove?.(); } catch (_) {}
        }
        if (_paneRegisteredID && Zotero.ItemPaneManager && typeof Zotero.ItemPaneManager.unregisterSection === "function") {
          try { Zotero.ItemPaneManager.unregisterSection(_paneRegisteredID); } catch (_) {}
          _paneRegisteredID = null;
        }
        try { ((typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) || Zotero.AporiaPipelineGuideZotero)?.unregisterAporiaLocalBridgeOwner?.(Zotero, addonID || PLUGIN_ID); } catch (_) {}
        if (Zotero.ResearcherSuiteRegistry && typeof Zotero.ResearcherSuiteRegistry.unregisterPlugin === "function") {
          try { Zotero.ResearcherSuiteRegistry.unregisterPlugin(PLUGIN_ID); } catch (_) {}
        }
      },
    },
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
