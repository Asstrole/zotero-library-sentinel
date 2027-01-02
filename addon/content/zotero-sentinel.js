/* Library Sentinel for Zotero 7–11 — Host Adapter & Suite Registry Integration (MIT)
 * Dual-mode: exports pure helpers via module.exports for Node tests, and initializes
 * Zotero.LibrarySentinel when loaded by addon/bootstrap.js.
 */
/* global Zotero, Services, rootURI, addonID, addonVersion, LibrarySentinelCore */
(function (root) {
  "use strict";

  const PREF_PREFIX = "extensions.zotero.library-sentinel.";
  const PLUGIN_ID = "zotero-library-sentinel";
  const DEFAULT_VERSION = "1.3.15";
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

    let readingTier = String(item.readingTier || "").trim();
    if (!readingTier && Array.isArray(rawTags)) {
      for (let ti = 0; ti < rawTags.length; ti++) {
        const rawT = String(typeof rawTags[ti] === "string" ? rawTags[ti] : (rawTags[ti] && rawTags[ti].tag) || "").trim();
        if (!rawT) continue;
        if (/^#?(?:tier|reading[-_]?tier)\/\S+/i.test(rawT)) {
          readingTier = rawT.startsWith("#") ? rawT : ("#" + rawT);
          break;
        }
      }
    }

    let hasLitNote = Boolean(item.hasLitNote);
    if (!hasLitNote) {
      try {
        if (typeof item.numNotes === "function" && item.numNotes() > 0) hasLitNote = true;
        else if (typeof item.getNotes === "function" && (item.getNotes() || []).length > 0) hasLitNote = true;
      } catch (_) {}
    }

    const normalizedRawTags = Array.isArray(rawTags)
      ? rawTags
          .map((t) => {
            if (t && typeof t === "object") {
              const tg = String(t.tag || "").trim();
              return tg ? { tag: tg, type: Number(t.type) === 1 ? 1 : 0 } : null;
            }
            const tg = String(t || "").trim();
            return tg ? { tag: tg, type: 0 } : null;
          })
          .filter(Boolean)
      : [];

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
      abstractNote: safeGetField(item, "abstractNote"),
      extra,
      citekey,
      hasPdf,
      hasLitNote,
      readingTier,
      tags: rawTags,
      rawTags: normalizedRawTags,
    };
  }

  function stripNoteHtmlToPlainText(rawHtml) {
    const src = String(rawHtml || "");
    if (!src.trim()) return "";
    return src
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<li\b[^>]*>/gi, "\n- ")
      .replace(/<\/(?:p|div|li|h[1-6]|tr|blockquote|pre|section|article|ul|ol|header|footer)>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&amp;/gi, "&")
      .replace(/&#x([0-9a-f]{1,6});/gi, (_m, hex) => {
        const cp = parseInt(hex, 16);
        return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : "";
      })
      .replace(/&#(\d{1,7});/g, (_m, dec) => {
        const cp = parseInt(dec, 10);
        return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : "";
      })
      .replace(/\r\n?/g, "\n")
      .replace(/[ \t]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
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

  const KNOWN_ROUTE_SLUGS = new Set([
    "openalex",
    "frontier",
    "discovery",
    "living-frontier",
    "chaser",
    "citation-chaser",
    "bibliography-chaser",
    "hygiene",
    "hygiene-overview",
    "apa",
    "apa7",
    "apa7-linter",
    "titles",
    "title-case",
    "preprints",
    "preprint",
    "missing",
    "missing-pdf",
    "missingpdf",
    "duplicates",
    "duplicate",
    "dupes",
    "tags",
    "tag-collisions",
    "tag-case",
    "filenames",
    "pdf-filenames",
    "attachment-renames",
    "gaps",
    "metadata-gaps",
    "metadatagaps",
  ]);

  function isKnownSentinelRouteSlug(val) {
    if (typeof val !== "string") return false;
    return KNOWN_ROUTE_SLUGS.has(val.trim().toLowerCase());
  }

  function escapeSentinelNoteHtml(raw) {
    return String(raw == null ? "" : raw)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatSentinelInlineMdToHtml(rawText) {
    const src = String(rawText == null ? "" : rawText);
    if (!src) return "";
    const tokenRx = /(`[^`\n]+`)|(\[([^\]\n]+)\]\((https?:\/\/[^\s)"'<>]+)\))|(\*\*([^*\n]+)\*\*)|(^|[\s([{-])_([^_\n]+)_(?=$|[\s.,;:!?)}\]-])/g;
    let out = "";
    let lastIdx = 0;
    let m;
    while ((m = tokenRx.exec(src)) !== null) {
      if (m.index > lastIdx) {
        out += escapeSentinelNoteHtml(src.slice(lastIdx, m.index));
      }
      if (m[1]) {
        out += "<code>" + escapeSentinelNoteHtml(m[1].slice(1, -1)) + "</code>";
      } else if (m[2]) {
        const labelHtml = escapeSentinelNoteHtml(m[3]);
        const safeHref = escapeSentinelNoteHtml(m[4]);
        out += '<a href="' + safeHref + '">' + labelHtml + "</a>";
      } else if (m[5]) {
        out += "<strong>" + escapeSentinelNoteHtml(m[6]) + "</strong>";
      } else {
        out += escapeSentinelNoteHtml(m[7] || "") + "<em>" + escapeSentinelNoteHtml(m[8]) + "</em>";
      }
      lastIdx = tokenRx.lastIndex;
    }
    if (lastIdx < src.length) {
      out += escapeSentinelNoteHtml(src.slice(lastIdx));
    }
    return out;
  }

  function splitSentinelPipeTableRow(line) {
    let trimmed = String(line || "").trim();
    if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
    if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) trimmed = trimmed.slice(0, -1);
    const cells = [];
    let cur = "";
    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (ch === "\\" && i + 1 < trimmed.length && trimmed[i + 1] === "|") {
        cur += "|";
        i++;
      } else if (ch === "|") {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function convertSentinelMarkdownToNoteHtml(markdownText, titleOverride) {
    let body = String(markdownText == null ? "" : markdownText).replace(/\r\n/g, "\n");
    body = body.replace(/^---\n[\s\S]*?\n---\n*/, "");
    const lines = body.split("\n");
    const blocks = [];
    const cleanTitle = typeof titleOverride === "string" ? titleOverride.trim() : "";
    let emittedH1 = false;
    let i = 0;

    while (i < lines.length && !lines[i].trim()) i++;
    if (cleanTitle) {
      if (i < lines.length && /^#\s+/.test(lines[i].trim())) {
        blocks.push("<h1>" + escapeSentinelNoteHtml(cleanTitle) + "</h1>");
        emittedH1 = true;
        i++;
      } else {
        blocks.push("<h1>" + escapeSentinelNoteHtml(cleanTitle) + "</h1>");
        emittedH1 = true;
      }
    }

    while (i < lines.length) {
      const rawLine = lines[i];
      const line = rawLine.trim();
      if (!line) {
        i++;
        continue;
      }

      const hMatch = /^(#{1,4})\s+(.+)$/.exec(line);
      if (hMatch) {
        const depth = Math.min(3, hMatch[1].length);
        const tag = depth === 1 && !emittedH1 ? "h1" : depth === 1 ? "h2" : "h" + depth;
        if (tag === "h1") emittedH1 = true;
        blocks.push("<" + tag + ">" + formatSentinelInlineMdToHtml(hMatch[2].trim()) + "</" + tag + ">");
        i++;
        continue;
      }

      if (/^>\s?/.test(line)) {
        const qLines = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
          qLines.push(lines[i].trim().replace(/^>\s?/, ""));
          i++;
        }
        blocks.push("<blockquote><p>" + qLines.map(formatSentinelInlineMdToHtml).join("<br/>") + "</p></blockquote>");
        continue;
      }

      if (
        line.startsWith("|") &&
        i + 1 < lines.length &&
        /^\|[\s:|-]+\|?\s*$/.test(lines[i + 1].trim()) &&
        lines[i + 1].includes("-")
      ) {
        const headCells = splitSentinelPipeTableRow(line);
        i += 2;
        const bodyRows = [];
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          bodyRows.push(splitSentinelPipeTableRow(lines[i].trim()));
          i++;
        }
        let tbl = "<table><thead><tr>";
        for (let c = 0; c < headCells.length; c++) {
          tbl += "<th>" + formatSentinelInlineMdToHtml(headCells[c]) + "</th>";
        }
        tbl += "</tr></thead><tbody>";
        for (let r = 0; r < bodyRows.length; r++) {
          const rowCells = bodyRows[r];
          tbl += "<tr>";
          for (let c = 0; c < headCells.length; c++) {
            tbl += "<td>" + formatSentinelInlineMdToHtml(rowCells[c] || "") + "</td>";
          }
          tbl += "</tr>";
        }
        tbl += "</tbody></table>";
        blocks.push(tbl);
        continue;
      }

      if (/^[-*]\s+/.test(line)) {
        const liHtml = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          const isSub = /^\s{2,}[-*]\s+/.test(lines[i]);
          let itemTxt = lines[i].replace(/^\s*[-*]\s+/, "").trim();
          if (/^\[x\]\s+/i.test(itemTxt)) {
            itemTxt = "☑ " + itemTxt.replace(/^\[x\]\s+/i, "");
          } else if (/^\[\s\]\s+/.test(itemTxt)) {
            itemTxt = "☐ " + itemTxt.replace(/^\[\s\]\s+/, "");
          }
          const rendered = formatSentinelInlineMdToHtml(itemTxt);
          if (isSub && liHtml.length > 0) {
            liHtml[liHtml.length - 1] += "<br/>" + rendered;
          } else {
            liHtml.push(rendered);
          }
          i++;
        }
        blocks.push("<ul>" + liHtml.map((h) => "<li>" + h + "</li>").join("") + "</ul>");
        continue;
      }

      if (/^\d+\.\s+/.test(line)) {
        const olHtml = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          const itemTxt = lines[i].replace(/^\s*\d+\.\s+/, "").trim();
          olHtml.push(formatSentinelInlineMdToHtml(itemTxt));
          i++;
        }
        blocks.push("<ul>" + olHtml.map((h, idx) => "<li>" + (idx + 1) + ". " + h + "</li>").join("") + "</ul>");
        continue;
      }

      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,4}\s+|>\s?|[-*]\s+|\d+\.\s+|\|)/.test(lines[i].trim())
      ) {
        pLines.push(lines[i].trim());
        i++;
      }
      if (pLines.length) {
        blocks.push("<p>" + pLines.map(formatSentinelInlineMdToHtml).join(" ") + "</p>");
      } else {
        i++;
      }
    }

    return blocks.join("\n");
  }

  const pureExports = {
    PLUGIN_ID,
    PREF_PREFIX,
    DEFAULT_VERSION,
    KNOWN_ROUTE_SLUGS,
    isKnownSentinelRouteSlug,
    isLibraryEditable,
    resolveLibraryScope,
    ensureResearcherSuiteRegistry,
    normalizeZoteroItem,
    stripNoteHtmlToPlainText,
    appendExtraLineNonDestructive,
    buildApplyUpgradePreview,
    convertSentinelMarkdownToNoteHtml,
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
  let _readerPopupHandler = null;
  let _readerToolbarHandler = null;
  const _readerTabSelectCleanups = [];
  const _trackedUvReaders = new Set();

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

  const PREF_DEFAULTS = {
    localFolderDestAccentColor: "gold",
    institutionalProxyPrefix: "",
  };

  function getPref(key, fallback) {
    const effFallback = fallback !== undefined ? fallback : PREF_DEFAULTS[key];
    try {
      const val = Zotero.Prefs.get(PREF_PREFIX + key, true);
      return val !== undefined ? val : effFallback;
    } catch (_) {
      return effFallback;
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

  function getHostIoUtils() {
    if (typeof IOUtils !== "undefined" && IOUtils) return IOUtils;
    if (typeof globalThis !== "undefined" && globalThis.IOUtils) return globalThis.IOUtils;
    return null;
  }

  function getHostPathUtils() {
    if (typeof PathUtils !== "undefined" && PathUtils) return PathUtils;
    if (typeof globalThis !== "undefined" && globalThis.PathUtils) return globalThis.PathUtils;
    return null;
  }

  function hasUnsafeTraversalPath(rawPath) {
    const s = String(rawPath || "").trim();
    if (!s || /[\x00-\x1F\x7F]/.test(s)) return true;
    const norm = s.replace(/^attachments:/i, "").replace(/\\/g, "/");
    const segs = norm.split("/");
    for (let i = 0; i < segs.length; i++) {
      if (segs[i] === "..") return true;
    }
    return false;
  }

  function resolveLinkedAttachmentProbePath(rawPath) {
    const s = String(rawPath || "").trim();
    if (!s) return "";
    if (/^attachments:/i.test(s)) {
      const rel = s.slice("attachments:".length).replace(/^[/\\]+/, "");
      let baseDir = "";
      try {
        baseDir = String(
          (Zotero && Zotero.Prefs && (Zotero.Prefs.get("baseAttachmentPath", true) || Zotero.Prefs.get("baseAttachmentPath"))) || ""
        ).trim();
      } catch (_) {}
      if (!baseDir) return "";
      const pu = getHostPathUtils();
      if (pu && typeof pu.join === "function") {
        try {
          return pu.join(baseDir, ...rel.split(/[/\\]+/).filter(Boolean));
        } catch (_) {}
      }
      const sep = baseDir.includes("\\") ? "\\" : "/";
      return baseDir.replace(/[/\\]+$/, "") + (rel ? sep + rel.replace(/[/\\]+/g, sep) : "");
    }
    return s;
  }

  async function enrichNormalizedItemAttachments(norm, rawItem, attMap) {
    if (!norm || !rawItem || typeof rawItem.getAttachments !== "function") return;
    const io = getHostIoUtils();
    const attIds = rawItem.getAttachments() || [];
    if (!attIds.length) return;
    const enriched = [];
    for (let i = 0; i < attIds.length; i++) {
      const att = (attMap && attMap.get(attIds[i])) || (Zotero.Items && Zotero.Items.get(attIds[i])) || null;
      if (!att || att.deleted) continue;
      let linkMode = null;
      if (typeof att.attachmentLinkMode === "number") linkMode = att.attachmentLinkMode;
      else if (typeof att.linkMode === "number") linkMode = att.linkMode;
      else if (typeof att.isLinkedFileAttachment === "function" && att.isLinkedFileAttachment()) linkMode = 2;
      else if (typeof att.isImportedAttachment === "function" && att.isImportedAttachment()) linkMode = 0;

      const isPdf = Boolean(
        (typeof att.isPDFAttachment === "function" && att.isPDFAttachment()) ||
        String(att.attachmentContentType || "").toLowerCase() === "application/pdf"
      );
      let fn = "";
      try {
        fn = String(att.attachmentFilename || "");
      } catch (_) {}
      let rawAttPath = "";
      try {
        rawAttPath = String(att.attachmentPath || "");
      } catch (_) {}
      const isLinkedFile = linkMode === 2 || (typeof att.isLinkedFileAttachment === "function" && Boolean(att.isLinkedFileAttachment()));
      const isWinRuntime = Boolean(Zotero && Zotero.isWin);
      const isCrossOsLinkedPath = Boolean(
        isLinkedFile &&
          rawAttPath &&
          !/^attachments:/i.test(rawAttPath) &&
          ((!isWinRuntime && (/^[A-Za-z]:[\\/]/.test(rawAttPath) || /^\\\\/.test(rawAttPath))) ||
            (isWinRuntime && rawAttPath.startsWith("/")))
      );
      let resolvedFilePath = "";
      if (!isCrossOsLinkedPath && typeof att.getFilePathAsync === "function") {
        try {
          const fp = await att.getFilePathAsync();
          if (typeof fp === "string" && fp.trim()) resolvedFilePath = fp.trim();
        } catch (_) {}
      }

      const linkedPath = isLinkedFile ? (rawAttPath || resolvedFilePath) : "";
      let fileExists;
      if (typeof att.fileExists === "boolean") {
        fileExists = att.fileExists;
      } else if (isCrossOsLinkedPath) {
        fileExists = false;
      } else if (isLinkedFile) {
        const probePath = resolvedFilePath || resolveLinkedAttachmentProbePath(rawAttPath);
        if (!probePath) {
          fileExists = Boolean(rawAttPath) ? false : undefined;
        } else if (io && typeof io.exists === "function") {
          try {
            fileExists = Boolean(await io.exists(probePath));
          } catch (_) {
            fileExists = false;
          }
        }
      }

      let pageCount = att.pageCount !== undefined ? att.pageCount : undefined;
      let extractedCharCount =
        att.extractedCharCount !== undefined
          ? att.extractedCharCount
          : att.indexedChars !== undefined
          ? att.indexedChars
          : undefined;
      let hasTextLayer = att.hasTextLayer !== undefined ? att.hasTextLayer : undefined;
      let fileSizeBytes = att.fileSizeBytes !== undefined ? att.fileSizeBytes : undefined;

      if (isPdf && fileExists !== false) {
        if (Zotero.Fulltext) {
          if (pageCount === undefined && typeof Zotero.Fulltext.getPages === "function") {
            try {
              const pg = await Zotero.Fulltext.getPages(att.id);
              if (pg && typeof pg === "object" && Number.isFinite(Number(pg.total)) && Number(pg.total) > 0) {
                pageCount = Number(pg.total);
                if (
                  extractedCharCount === undefined &&
                  Number(pg.total) >= 2 &&
                  Number(pg.indexed) === 0 &&
                  hasTextLayer === undefined
                ) {
                  if (typeof Zotero.Fulltext.getIndexState === "function") {
                    const idxState = await Zotero.Fulltext.getIndexState(att.id);
                    if (idxState === 2 || (Zotero.Fulltext.INDEX_STATE_INDEXED && idxState === Zotero.Fulltext.INDEX_STATE_INDEXED)) {
                      extractedCharCount = 0;
                      hasTextLayer = false;
                    }
                  }
                }
              }
            } catch (_) {}
          }
          if (extractedCharCount === undefined && typeof Zotero.Fulltext.getIndexedChars === "function") {
            try {
              const ic = await Zotero.Fulltext.getIndexedChars(att.id);
              if (ic !== null && ic !== undefined && Number.isFinite(Number(ic))) {
                extractedCharCount = Number(ic);
              }
            } catch (_) {}
          }
          if (
            extractedCharCount === undefined &&
            pageCount !== undefined &&
            typeof Zotero.Fulltext.getItemCacheFile === "function" &&
            io &&
            typeof io.stat === "function"
          ) {
            try {
              const cf = Zotero.Fulltext.getItemCacheFile(att);
              const cfPath = typeof cf === "string" ? cf : (cf && cf.path ? String(cf.path) : "");
              if (cfPath && (typeof io.exists !== "function" || (await io.exists(cfPath)))) {
                const st = await io.stat(cfPath);
                if (st && Number.isFinite(Number(st.size))) {
                  extractedCharCount = Number(st.size);
                  hasTextLayer = Number(st.size) >= Math.min(45, Math.max(2, Number(pageCount) || 2) * 15);
                }
              }
            } catch (_) {}
          }
        }
        if (fileSizeBytes === undefined && resolvedFilePath && io && typeof io.stat === "function") {
          try {
            if (typeof io.exists !== "function" || (await io.exists(resolvedFilePath))) {
              const fst = await io.stat(resolvedFilePath);
              if (fst && Number.isFinite(Number(fst.size))) {
                fileSizeBytes = Number(fst.size);
              }
            }
          } catch (_) {}
        }
      }

      const rec = {
        id: att.id,
        attachmentId: att.id,
        key: String(att.key || ""),
        attachmentKey: String(att.key || ""),
        parentKey: norm.key,
        libraryID: att.libraryID || norm.libraryID,
        libraryScope: norm.libraryScope,
        linkMode,
        isLinkedFile,
        linkedPath,
        filePath: resolvedFilePath,
        filename: fn,
        contentType: String(att.attachmentContentType || (isPdf ? "application/pdf" : "")),
        hasPdf: isPdf,
      };
      if (fileExists !== undefined) rec.fileExists = fileExists;
      if (pageCount !== undefined) rec.pageCount = pageCount;
      if (extractedCharCount !== undefined) rec.extractedCharCount = extractedCharCount;
      if (hasTextLayer !== undefined) rec.hasTextLayer = hasTextLayer;
      if (fileSizeBytes !== undefined) rec.fileSizeBytes = fileSizeBytes;
      enriched.push(rec);
    }
    if (enriched.length > 0) {
      norm.attachments = enriched;
    }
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
      if (norm) {
        await enrichNormalizedItemAttachments(norm, it, attMap);
        out.push(norm);
      }
    }
    return { rows: out, rawItems, attMap };
  }

  let _cachedAuditItems = [];
  let _lastAuditReport = null;
  let _lazyPaneAuditInFlight = false;

  async function collectLibraryColoredTagsSet(rawItems, fallbackLibID) {
    const out = new Set();
    const libIds = new Set();
    if (fallbackLibID) libIds.add(Number(fallbackLibID));
    if (Array.isArray(rawItems)) {
      for (let i = 0; i < rawItems.length; i++) {
        const lid = rawItems[i] && rawItems[i].libraryID;
        if (lid) libIds.add(Number(lid));
      }
    }
    if (typeof Zotero !== "undefined" && Zotero && Zotero.Tags && typeof Zotero.Tags.getColors === "function") {
      for (const lid of libIds) {
        try {
          const cmap = await Promise.resolve(Zotero.Tags.getColors(lid));
          if (cmap instanceof Map) {
            cmap.forEach((v, k) => {
              const nm = typeof k === "string" && !/^\d+$/.test(k) ? k : (v && (v.name || v.tag)) || "";
              if (nm) out.add(String(nm).trim().toLowerCase());
            });
          } else if (Array.isArray(cmap)) {
            for (let c = 0; c < cmap.length; c++) {
              const nm = typeof cmap[c] === "string" ? cmap[c] : (cmap[c] && (cmap[c].name || cmap[c].tag)) || "";
              if (nm) out.add(String(nm).trim().toLowerCase());
            }
          } else if (cmap && typeof cmap === "object") {
            const ks = Object.keys(cmap);
            for (let c = 0; c < ks.length; c++) {
              const k = ks[c];
              const v = cmap[k];
              const nm = !/^\d+$/.test(k) ? k : (v && (v.name || v.tag)) || "";
              if (nm) out.add(String(nm).trim().toLowerCase());
            }
          }
        } catch (_e) {}
      }
    }
    return out;
  }

  async function auditLibrary(scope) {
    if (!core) return null;
    const { rows, rawItems, attMap } = await collectItemsForScope(scope);
    _cachedAuditItems = Array.isArray(rows) ? rows.slice() : [];
    const extraProperNouns = getPref("extraProperNouns", "");
    const mailto = getPref("mailto", "");
    const coloredTags = await collectLibraryColoredTagsSet(rawItems, resolveScopeLibraryID(scope));
    const baseReport = core.auditLibraryHygiene(rows, { extraProperNouns, mailto, coloredTags });
    const tagCollisions = typeof core.detectTagCaseCollisions === "function" ? core.detectTagCaseCollisions(rows) : [];
    const fuzzyTagClusters = typeof core.detectFuzzyTagClusters === "function" ? core.detectFuzzyTagClusters(rows) : [];
    const publisherAutoTags =
      typeof core.detectPublisherAutoTags === "function"
        ? core.detectPublisherAutoTags(rows, { coloredTags })
        : [];
    const brokenPathSuggestions =
      typeof core.inferBrokenPathPrefixSuggestions === "function"
        ? core.inferBrokenPathPrefixSuggestions(baseReport.brokenLinkedAttachments || [])
        : [];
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
      fuzzyTagClusters,
      publisherAutoTags,
      brokenPathSuggestions,
      attachmentRenames,
      summary: Object.assign({}, baseReport.summary, {
        tagCollisionCount: tagCollisions.length,
        fuzzyTagClusterCount: fuzzyTagClusters.length,
        publisherAutoTagCount: publisherAutoTags.length,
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

  async function applyMetadataGapFillToItem(item, candidate) {
    if (!item || !candidate || typeof item.getField !== "function" || typeof item.setField !== "function") {
      return { updated: false, filledFields: [] };
    }
    if (!isLibraryEditable(item.libraryID, Zotero)) {
      return { updated: false, skippedReadOnly: true, filledFields: [] };
    }
    const filledFields = [];
    const safeSetIfEmpty = (fieldName, val) => {
      const clean = String(val || "").trim();
      if (!clean) return;
      try {
        const cur = String(item.getField(fieldName) || "").trim();
        if (!cur) {
          item.setField(fieldName, clean);
          filledFields.push(fieldName);
        }
      } catch (_) {}
    };
    safeSetIfEmpty("date", candidate.publicationDate || candidate.year);
    safeSetIfEmpty("DOI", candidate.doi);
    safeSetIfEmpty("publicationTitle", candidate.publicationTitle || candidate.venue);
    if (candidate.publisher) safeSetIfEmpty("publisher", candidate.publisher);
    if (Array.isArray(candidate.creators) && candidate.creators.length && typeof item.getCreators === "function" && typeof item.setCreators === "function") {
      try {
        const curCreators = item.getCreators() || [];
        if (!curCreators.length) {
          item.setCreators(candidate.creators.slice());
          filledFields.push("creators");
        }
      } catch (_) {}
    }
    if (!filledFields.length) {
      return { updated: false, filledFields: [] };
    }
    if (typeof item.saveTx === "function") await item.saveTx();
    return { updated: true, filledFields };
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

  function parseArxivAtomEntryToCandidate(xmlText, parsed, parseOpts) {
    const xml = String(xmlText || "");
    const entryMatch = /<entry\b[^>]*>([\s\S]*?)<\/entry>/i.exec(xml);
    if (!entryMatch) return null;
    const block = entryMatch[1];
    const readTag = (tag) => {
      const rx = new RegExp("<" + tag + "\\b[^>]*>([\\s\\S]*?)<\\/" + tag + ">", "i");
      const m = rx.exec(block);
      return m ? stripNoteHtmlToPlainText(m[1]).replace(/\s+/g, " ").trim() : "";
    };
    const title = readTag("title");
    if (!title) return null;
    const abstractText = readTag("summary");
    const published = readTag("published");
    const yrMatch = /\b(19\d{2}|20\d{2})\b/.exec(published);
    const year = yrMatch ? yrMatch[1] : String((parsed && parsed.year) || "");
    const creators = [];
    const authRe = /<author\b[^>]*>[\s\S]*?<name\b[^>]*>([\s\S]*?)<\/name>[\s\S]*?<\/author>/gi;
    let am;
    while ((am = authRe.exec(block)) !== null) {
      const full = stripNoteHtmlToPlainText(am[1]).replace(/\s+/g, " ").trim();
      if (!full) continue;
      const parts = full.split(" ");
      if (parts.length === 1) creators.push({ creatorType: "author", name: full });
      else {
        const lastName = parts.pop();
        creators.push({ creatorType: "author", firstName: parts.join(" "), lastName });
      }
    }
    const authorNames = creators.map((c) => c.lastName || c.name || "").filter(Boolean);
    const authorsLabel = authorNames.length > 3 ? authorNames.slice(0, 3).join(", ") + " et al." : authorNames.join(", ");
    const rawArxiv = String((parsed && parsed.arxivId) || "").trim();
    const bareArxiv = rawArxiv.replace(/v\d+$/i, "");
    const explicitDoi = readTag("arxiv:doi");
    const doi = core.normalizeDoi(explicitDoi || (bareArxiv ? ("10.48550/arXiv." + bareArxiv) : ""));
    let pdfUrl = "";
    const pdfLinkMatch = /<link\b[^>]*title=["']pdf["'][^>]*href=["']([^"']+)["']/i.exec(block)
      || /<link\b[^>]*href=["']([^"']+)["'][^>]*title=["']pdf["']/i.exec(block);
    if (pdfLinkMatch && /^https?:\/\//i.test(pdfLinkMatch[1])) {
      pdfUrl = pdfLinkMatch[1].replace(/^http:\/\//i, "https://");
      if (!/\.pdf$/i.test(pdfUrl)) pdfUrl += ".pdf";
    } else if (rawArxiv) {
      pdfUrl = "https://arxiv.org/pdf/" + rawArxiv + ".pdf";
    }
    const apaCheck = core.toApa7SentenceCase(title, { extraProperNouns: parseOpts && parseOpts.extraProperNouns });
    const libIdx = parseOpts && parseOpts.libraryItems ? core.indexLibraryItemsForLookup(parseOpts.libraryItems) : null;
    const cand = {
      title,
      proposedApaTitle: apaCheck.proposed || title,
      titleChanged: Boolean(apaCheck.changed),
      creators,
      authorsLabel,
      year,
      publicationTitle: "arXiv",
      publisher: "arXiv",
      volume: "",
      issue: "",
      pages: "",
      doi,
      url: rawArxiv ? ("https://arxiv.org/abs/" + rawArxiv) : (doi ? ("https://doi.org/" + doi) : ""),
      itemType: "preprint",
      oaPdfUrl: pdfUrl,
      oaSource: pdfUrl ? "arxiv" : "",
      isOa: Boolean(pdfUrl),
      citedByCount: 0,
      abstractText,
      source: "arxiv",
    };
    cand.existingItem = libIdx ? core.matchCandidateInLibrary(cand, libIdx) : null;
    return cand;
  }

  async function searchCitationChaser(rawText, opts) {
    if (!core) return { parsed: null, best: null, candidates: [], errors: ["LibrarySentinelCore unavailable."] };
    const o = opts && typeof opts === "object" ? opts : {};
    const parsed = o.parsedEntry && o.parsedEntry.cleaned
      ? o.parsedEntry
      : core.parseSelectedReferenceText(rawText);
    if (!parsed || !parsed.cleaned) return { parsed, best: null, candidates: [], errors: ["Paste or select a reference to search."] };
    const mailto = getPref("mailto", "");
    const extraProperNouns = getPref("extraProperNouns", "");
    const parseOpts = {
      libraryItems: _cachedAuditItems,
      extraProperNouns,
      parsedEntry: parsed,
    };
    const urls = core.buildCitationChaserLookupUrls(parsed, { mailto });
    const errors = [];

    const fetchJson = async (url) => {
      const xhr = await Zotero.HTTP.request("GET", url, {
        responseType: "json",
        headers: { Accept: "application/json" },
      });
      return xhr && xhr.response ? xhr.response : null;
    };

    let crCand = null;
    let oaCand = null;

    if (urls.crossrefUrl) {
      try {
        const crJson = await fetchJson(urls.crossrefUrl);
        crCand = core.parseCitationChaserCandidate(crJson, "crossref", parseOpts);
      } catch (e) {
        errors.push("Crossref: " + String((e && e.message) || e));
      }
    }

    if (urls.openAlexUrl) {
      try {
        const oaJson = await fetchJson(urls.openAlexUrl);
        oaCand = core.parseCitationChaserCandidate(oaJson, "openalex", parseOpts);
      } catch (e) {
        errors.push("OpenAlex: " + String((e && e.message) || e));
      }
    }

    let oaByDoi = null;
    if (
      crCand &&
      crCand.doi &&
      typeof core.buildChaserEnrichmentUrls === "function" &&
      (!oaCand || core.normalizeDoi(oaCand.doi) !== core.normalizeDoi(crCand.doi) || !oaCand.abstractText)
    ) {
      try {
        const crEnr = core.buildChaserEnrichmentUrls(crCand.doi, { mailto });
        if (crEnr && crEnr.openAlexDoiUrl && (crEnr.openAlexDoiUrl !== urls.openAlexUrl || !oaCand)) {
          const oaDoiJson = await fetchJson(crEnr.openAlexDoiUrl);
          oaByDoi = core.parseCitationChaserCandidate(oaDoiJson, "openalex", parseOpts);
        }
      } catch (_) {}
    }

    let best = typeof core.selectBestCitationChaserCandidate === "function"
      ? core.selectBestCitationChaserCandidate([crCand, oaByDoi, oaCand], parsed)
      : (crCand || oaByDoi || oaCand || null);

    // Stage-2 Resilient Bibliographic Title + Author + Year Fallback when printed DOI is truncated/typoed (404) or missed
    const fbUrls =
      !best && typeof core.buildCitationChaserFallbackSearchUrls === "function"
        ? core.buildCitationChaserFallbackSearchUrls(parsed, { mailto })
        : null;
    if (!best && fbUrls) {
      const fbCands = [];
      if (fbUrls.openAlexSearchUrl && fbUrls.openAlexSearchUrl !== urls.openAlexUrl) {
        try {
          const fbOaJson = await fetchJson(fbUrls.openAlexSearchUrl);
          const c = core.parseCitationChaserCandidate(fbOaJson, "openalex", parseOpts);
          if (c) fbCands.push(c);
        } catch (_) {}
      }
      if (fbUrls.crossrefSearchUrl && fbUrls.crossrefSearchUrl !== urls.crossrefUrl) {
        try {
          const fbCrJson = await fetchJson(fbUrls.crossrefSearchUrl);
          const c = core.parseCitationChaserCandidate(fbCrJson, "crossref", parseOpts);
          if (c) fbCands.push(c);
        } catch (_) {}
      }
      if (fbCands.length > 0 && typeof core.selectBestCitationChaserCandidate === "function") {
        best = core.selectBestCitationChaserCandidate(fbCands, parsed);
      }
      if (!best) {
        const s2AndEpmc = [];
        if (fbUrls.semanticScholarSearchUrl) {
          try {
            const fbS2Json = await fetchJson(fbUrls.semanticScholarSearchUrl);
            const c = core.parseCitationChaserCandidate(fbS2Json, "semanticscholar", parseOpts);
            if (c) s2AndEpmc.push(c);
          } catch (_) {}
        }
        if (fbUrls.europePmcSearchUrl) {
          try {
            const fbEpJson = await fetchJson(fbUrls.europePmcSearchUrl);
            const c = core.parseCitationChaserCandidate(fbEpJson, "europepmc", parseOpts);
            if (c) s2AndEpmc.push(c);
          } catch (_) {}
        }
        if (s2AndEpmc.length > 0 && typeof core.selectBestCitationChaserCandidate === "function") {
          best = core.selectBestCitationChaserCandidate(s2AndEpmc, parsed);
        }
      }
      if (best && best.doi && !best.openAlexId && typeof core.buildChaserEnrichmentUrls === "function") {
        try {
          const healedEnr = core.buildChaserEnrichmentUrls(best.doi, { mailto });
          if (healedEnr && healedEnr.openAlexDoiUrl) {
            const oaHealedJson = await fetchJson(healedEnr.openAlexDoiUrl);
            const oaHealedCand = core.parseCitationChaserCandidate(oaHealedJson, "openalex", parseOpts);
            if (oaHealedCand && typeof core.selectBestCitationChaserCandidate === "function") {
              best = core.selectBestCitationChaserCandidate([best, oaHealedCand], parsed) || best;
            }
          }
        } catch (_) {}
      }
    }

    if (!best && parsed.arxivId && urls.arxivUrl) {
      try {
        const axXhr = await Zotero.HTTP.request("GET", urls.arxivUrl, {
          responseType: "text",
          headers: { Accept: "application/atom+xml, application/xml, text/xml" },
        });
        const axXml = axXhr && (typeof axXhr.responseText === "string" ? axXhr.responseText : String(axXhr.response || ""));
        const axCand = parseArxivAtomEntryToCandidate(axXml, parsed, parseOpts);
        if (axCand) {
          best = typeof core.selectBestCitationChaserCandidate === "function"
            ? core.selectBestCitationChaserCandidate([axCand], parsed)
            : axCand;
        }
      } catch (e) {
        errors.push("arXiv: " + String((e && e.message) || e));
      }
    }

    if (
      best &&
      best.doi &&
      (!best.abstractText || !best.oaPdfUrl) &&
      typeof core.buildChaserEnrichmentUrls === "function" &&
      typeof core.mergeChaserEnrichmentPayload === "function"
    ) {
      const enrUrls = core.buildChaserEnrichmentUrls(best.doi, { mailto });
      if (enrUrls && enrUrls.europePmcUrl) {
        try {
          const epmcJson = await fetchJson(enrUrls.europePmcUrl);
          if (epmcJson) {
            best = core.mergeChaserEnrichmentPayload(best, epmcJson, "europepmc");
          }
        } catch (_) {}
      }
      if (best && (!best.abstractText || !best.oaPdfUrl) && enrUrls && enrUrls.semanticScholarUrl) {
        try {
          const s2Json = await fetchJson(enrUrls.semanticScholarUrl);
          if (s2Json) {
            best = core.mergeChaserEnrichmentPayload(best, s2Json, "semanticscholar");
          }
        } catch (_) {}
      }
      if (best && (!best.abstractText || !best.oaPdfUrl) && enrUrls && enrUrls.openAireUrl) {
        try {
          const oaireJson = await fetchJson(enrUrls.openAireUrl);
          if (oaireJson) {
            best = core.mergeChaserEnrichmentPayload(best, oaireJson, "openaire");
          }
        } catch (_) {}
      }
      if (
        opts &&
        opts.probeLandingMeta &&
        best &&
        !best.abstractText &&
        enrUrls &&
        enrUrls.doiLandingUrl &&
        typeof core.extractAbstractFromHtmlMeta === "function"
      ) {
        try {
          const htmlXhr = await Zotero.HTTP.request("GET", enrUrls.doiLandingUrl, {
            responseType: "text",
            headers: { Accept: "text/html,application/xhtml+xml" },
          });
          const htmlTxt = htmlXhr && (typeof htmlXhr.responseText === "string" ? htmlXhr.responseText : String(htmlXhr.response || ""));
          const metaAbs = core.extractAbstractFromHtmlMeta(htmlTxt);
          if (metaAbs) best.abstractText = metaAbs;
        } catch (_) {}
      }
    }

    if (best && best.doi) {
      parsed.doi = best.doi;
    }

    const candidates = best ? [best] : [];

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

    return { parsed, best, candidates, errors, urls };
  }

  function areItemsLinkedInZotero(citingItemID, citedItemID) {
    try {
      if (!citingItemID || !citedItemID || !Zotero.Items) return false;
      const a = Zotero.Items.get(citingItemID);
      const b = Zotero.Items.get(citedItemID);
      if (!a || !b || !b.key) return false;
      const rels = Array.isArray(a.relatedItems)
        ? a.relatedItems
        : (Array.isArray(a.related)
          ? a.related
          : (typeof a.getRelations === "function" ? Object.values(a.getRelations() || {}).flat() : []));
      return rels.some((r) => String(r || "").endsWith("/" + b.key) || String(r || "") === String(b.key));
    } catch (_) {
      return false;
    }
  }

  async function linkItemsInZotero(citingItemID, citedItemID) {
    if (!citingItemID || !citedItemID || !Zotero.Items) {
      return { ok: false, error: "Both citing and cited Zotero items are required." };
    }
    if (Number(citingItemID) === Number(citedItemID)) {
      return { ok: false, error: "Cannot link an item to itself." };
    }
    const loadItem = async (id) =>
      (typeof Zotero.Items.getAsync === "function" ? await Zotero.Items.getAsync(id) : null) || Zotero.Items.get(id);
    const citingItem = await loadItem(citingItemID);
    const citedItem = await loadItem(citedItemID);
    if (!citingItem || citingItem.deleted || !citedItem || citedItem.deleted) {
      return { ok: false, error: "Target Zotero item not found." };
    }
    if (citingItem.libraryID && citedItem.libraryID && citingItem.libraryID !== citedItem.libraryID) {
      return { ok: false, error: "Zotero Related Items (dc:relation) must belong to the same library." };
    }
    if (!isLibraryEditable(citingItem.libraryID, Zotero) || !isLibraryEditable(citedItem.libraryID, Zotero)) {
      return { ok: false, skippedReadOnly: true, error: "Target Zotero library is read-only." };
    }
    if (typeof citingItem.addRelatedItem !== "function" || typeof citedItem.addRelatedItem !== "function") {
      return { ok: false, error: "Selected item type does not support Zotero Related Items." };
    }
    citingItem.addRelatedItem(citedItem);
    await citingItem.saveTx();
    citedItem.addRelatedItem(citingItem);
    await citedItem.saveTx();
    return {
      ok: true,
      citingItemID: citingItem.id,
      citedItemID: citedItem.id,
      citingKey: String(citingItem.key || ""),
      citedKey: String(citedItem.key || ""),
    };
  }

  async function undoImportedItem(itemIDOrKey, libraryID) {
    if (!itemIDOrKey || !Zotero.Items) {
      return { ok: false, error: "No imported Zotero item specified to undo." };
    }
    const libID = Number(libraryID) || Zotero.Libraries.userLibraryID;
    const loadById = async (id) =>
      (typeof Zotero.Items.getAsync === "function" ? await Zotero.Items.getAsync(id) : null) || Zotero.Items.get(id);

    let item = null;
    if (typeof itemIDOrKey === "number" || /^\d+$/.test(String(itemIDOrKey).trim())) {
      item = await loadById(Number(itemIDOrKey));
    }
    if (!item && typeof itemIDOrKey === "string") {
      const cleanKey = itemIDOrKey.trim();
      if (typeof Zotero.Items.getByLibraryAndKeyAsync === "function") {
        try { item = await Zotero.Items.getByLibraryAndKeyAsync(libID, cleanKey); } catch (_) {}
      }
      if (!item && typeof Zotero.Items.getByLibraryAndKey === "function") {
        try { item = Zotero.Items.getByLibraryAndKey(libID, cleanKey); } catch (_) {}
      }
      if (!item) {
        const hit = _cachedAuditItems.find((x) => x && x.key === cleanKey);
        if (hit && hit.itemID) item = await loadById(hit.itemID);
      }
    }
    if (!item) {
      return { ok: false, error: "Imported Zotero item could not be found." };
    }
    if (!isLibraryEditable(item.libraryID || libID, Zotero)) {
      return { ok: false, skippedReadOnly: true, error: "Target Zotero library is read-only." };
    }
    if (item.deleted) {
      _cachedAuditItems = _cachedAuditItems.filter(
        (x) => !(x && (Number(x.itemID) === Number(item.id) || (item.key && x.key === item.key)))
      );
      return { ok: true, alreadyTrashed: true, itemID: item.id, itemKey: String(item.key || ""), trashedChildren: 0 };
    }

    let trashedChildren = 0;
    const childIds = [];
    try {
      if (typeof item.getAttachments === "function") {
        const attIds = item.getAttachments() || [];
        for (let i = 0; i < attIds.length; i++) childIds.push(attIds[i]);
      }
      if (typeof item.getNotes === "function") {
        const noteIds = item.getNotes() || [];
        for (let i = 0; i < noteIds.length; i++) childIds.push(noteIds[i]);
      }
    } catch (_) {}

    for (let ci = 0; ci < childIds.length; ci++) {
      try {
        const ch = await loadById(childIds[ci]);
        if (ch && !ch.deleted) {
          ch.deleted = true;
          if (typeof ch.saveTx === "function") await ch.saveTx();
          trashedChildren += 1;
        }
      } catch (_) {}
    }

    item.deleted = true;
    if (typeof item.saveTx === "function") {
      await item.saveTx();
    }

    _cachedAuditItems = _cachedAuditItems.filter(
      (x) => !(x && (Number(x.itemID) === Number(item.id) || (item.key && x.key === item.key)))
    );

    return {
      ok: true,
      itemID: item.id,
      itemKey: String(item.key || ""),
      libraryID: item.libraryID || libID,
      trashedChildren,
    };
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

    let importedCitekey = "";
    try {
      const normImported = normalizeZoteroItem(newItem, Zotero);
      if (normImported) {
        importedCitekey = String(normImported.citekey || "").replace(/^@+/, "");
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
      citekey: importedCitekey,
      libraryID: libID,
      libraryScope: resolveLibraryScope(libID, Zotero),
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

  async function listAnchorPaperItems() {
    const out = [];
    const seen = new Set();
    try {
      const libs = [];
      const userLibID = Zotero.Libraries ? Zotero.Libraries.userLibraryID : 1;
      libs.push({ libraryID: userLibID, name: "My Library", isGroup: false });
      const groups = Zotero.Groups && typeof Zotero.Groups.getAll === "function" ? (Zotero.Groups.getAll() || []) : [];
      for (let gi = 0; gi < groups.length; gi++) {
        const g = groups[gi];
        if (g && g.libraryID) libs.push({ libraryID: Number(g.libraryID), name: String(g.name || ("Group " + g.libraryID)), isGroup: true });
      }
      for (let li = 0; li < libs.length; li++) {
        const lib = libs[li];
        const rawItems = Zotero.Items && typeof Zotero.Items.getAll === "function"
          ? (await Zotero.Items.getAll(lib.libraryID, true, false)) || []
          : [];
        for (let i = 0; i < rawItems.length; i++) {
          const it = rawItems[i];
          if (!it || it.deleted || (typeof it.isRegularItem === "function" && !it.isRegularItem())) continue;
          const norm = normalizeZoteroItem(it, Zotero);
          if (!norm || (!norm.title && !norm.doi)) continue;
          const uid = String(lib.libraryID) + ":" + String(norm.key || it.id);
          if (seen.has(uid)) continue;
          seen.add(uid);
          let colIds = [];
          try {
            if (typeof it.getCollections === "function") {
              colIds = (it.getCollections() || []).map((cid) => Number(cid)).filter(Boolean);
            }
          } catch (_) {}
          const firstCreator = norm.creators ? String(norm.creators).split(",")[0].trim() : "";
          const shortLabel = [firstCreator || (norm.title || "").slice(0, 24), norm.year ? ("(" + norm.year + ")") : ""].filter(Boolean).join(" ");
          const authorYear = [firstCreator || norm.creators || "", norm.year ? ("(" + norm.year + ")") : ""].filter(Boolean).join(" ");
          out.push({
            id: uid,
            itemID: it.id,
            key: norm.key,
            libraryID: Number(lib.libraryID),
            libraryName: lib.name,
            isGroup: lib.isGroup,
            collectionIDs: colIds,
            title: norm.title || "Untitled",
            creators: norm.creators || "",
            year: norm.year || "",
            doi: norm.doi || "",
            citekey: norm.citekey || "",
            hasPdf: Boolean(norm.hasPdf),
            label: shortLabel || (norm.title || "Untitled").slice(0, 30),
            authorYear,
            displayTitle: (norm.title || "Untitled") + (authorYear ? (" — " + authorYear) : ""),
            dateModified: String(it.dateModified || ""),
          });
        }
      }
      out.sort((a, b) => String(b.dateModified || "").localeCompare(String(a.dateModified || "")) || a.displayTitle.localeCompare(b.displayTitle));
    } catch (_) {}
    return out;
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

  async function ensureCachedLibraryItemsForHarvest() {
    if (_cachedAuditItems.length > 0) return _cachedAuditItems;
    try {
      const { rows } = await collectItemsForScope();
      if (Array.isArray(rows) && rows.length) {
        _cachedAuditItems = rows.slice();
      }
    } catch (_) {}
    return _cachedAuditItems;
  }

  async function readPdfAttachmentFulltextSilent(att) {
    if (!att) return "";
    if (Zotero.PDFWorker && typeof Zotero.PDFWorker.getFullText === "function") {
      try {
        const res = await Zotero.PDFWorker.getFullText(att.id, null, true);
        const text = typeof res === "string" ? res : (res && typeof res.text === "string" ? res.text : "");
        if (text && text.trim()) return text.trim();
      } catch (_) {}
    }
    if (Zotero.Fulltext && typeof Zotero.Fulltext.getItemCacheFile === "function") {
      try {
        const cacheFile = Zotero.Fulltext.getItemCacheFile(att);
        if (cacheFile) {
          if (Zotero.File && typeof Zotero.File.getContentsAsync === "function") {
            const c = String((await Zotero.File.getContentsAsync(cacheFile)) || "").trim();
            if (c) return c;
          } else if (typeof IOUtils !== "undefined" && typeof IOUtils.readUTF8 === "function") {
            const p = typeof cacheFile === "string" ? cacheFile : cacheFile.path;
            if (p) {
              const c = String((await IOUtils.readUTF8(p)) || "").trim();
              if (c) return c;
            }
          }
        }
      } catch (_) {}
    }
    if (Zotero.Fulltext && typeof Zotero.Fulltext.getIndexedText === "function") {
      try {
        const c = String((await Zotero.Fulltext.getIndexedText(att)) || "").trim();
        if (c) return c;
      } catch (_) {}
    }
    // Live open Reader fallback via PDF.js textContent
    if (core && typeof core.extractPdfPageLinesForBibliography === "function" && Zotero.Reader && Array.isArray(Zotero.Reader._readers)) {
      try {
        const rdr = Zotero.Reader._readers.find((r) => r && Number(r.itemID) === Number(att.id) && !r._isTabClosed);
        const vWin = rdr && (rdr._internalReader?._primaryView?._iframeWindow || rdr._iframeWindow);
        const pdfDoc = vWin && (vWin.wrappedJSObject?.PDFViewerApplication?.pdfDocument || vWin.PDFViewerApplication?.pdfDocument);
        if (pdfDoc && Number(pdfDoc.numPages) > 0) {
          const pagesOut = [];
          const capPages = Math.min(250, Number(pdfDoc.numPages));
          for (let p = 1; p <= capPages; p++) {
            const page = await pdfDoc.getPage(p);
            const vp = page.getViewport({ scale: 1.0 });
            const tc = await page.getTextContent();
            pagesOut.push(core.extractPdfPageLinesForBibliography(tc && tc.items ? tc.items : [], vp && vp.width ? vp.width : 612));
          }
          const joined = pagesOut.filter(Boolean).join("\n\n").trim();
          if (joined) return joined;
        }
      } catch (_) {}
    }
    return "";
  }

  async function readLocalFileFulltext(filePath) {
    const cleanPath = String(filePath || "").trim();
    if (!cleanPath) return { text: "", sourceKind: "pdf", error: "No file path provided." };
    const low = cleanPath.toLowerCase();
    const isMarkdownLike = /\.(?:md|markdown|txt|rmd|qmd|tex|bib)$/i.test(low);
    if (isMarkdownLike) {
      if (typeof IOUtils !== "undefined" && typeof IOUtils.readUTF8 === "function") {
        const txt = String((await IOUtils.readUTF8(cleanPath)) || "");
        return { text: txt, sourceKind: "markdown" };
      }
      if (Zotero.File && typeof Zotero.File.getContentsAsync === "function") {
        const txt = String((await Zotero.File.getContentsAsync(cleanPath)) || "");
        return { text: txt, sourceKind: "markdown" };
      }
      return { text: "", sourceKind: "markdown", error: "Local UTF-8 file reader unavailable." };
    }
    // PDF file path extraction via Zotero.PDFWorker
    if (Zotero.PDFWorker && typeof Zotero.PDFWorker.getFullTextFromFile === "function") {
      const ft = await Zotero.PDFWorker.getFullTextFromFile(cleanPath);
      const txt = typeof ft === "string" ? ft : (ft && typeof ft.text === "string" ? ft.text : "");
      return { text: txt.trim(), sourceKind: "pdf" };
    }
    if (
      typeof IOUtils !== "undefined" &&
      typeof IOUtils.read === "function" &&
      Zotero.PDFWorker &&
      typeof Zotero.PDFWorker._enqueue === "function" &&
      typeof Zotero.PDFWorker._query === "function"
    ) {
      const rawBytes = await IOUtils.read(cleanPath);
      const u8 = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
      const buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
      const res = await Zotero.PDFWorker._enqueue(
        async () => Zotero.PDFWorker._query("pdf.getFulltext", { buf, maxPages: null }, [buf]),
        true
      );
      const txt = typeof res === "string" ? res : (res && typeof res.text === "string" ? res.text : "");
      return { text: txt.trim(), sourceKind: "pdf" };
    }
    return { text: "", sourceKind: "pdf", error: "Headless PDF worker unavailable for local file." };
  }

  async function harvestBibliographyFromLocalPath(filePath, opts) {
    if (!core) return { ok: false, error: "LibrarySentinelCore unavailable." };
    const cleanPath = String(filePath || "").trim();
    if (!cleanPath) return { ok: false, error: "Choose a local .pdf or .md file first." };
    try {
      const libItems = (opts && Array.isArray(opts.libraryItems))
        ? opts.libraryItems
        : await ensureCachedLibraryItemsForHarvest();
      const baseName = cleanPath.split(/[/\\]/).filter(Boolean).pop() || cleanPath;
      const { text, sourceKind, error } = await readLocalFileFulltext(cleanPath);
      if (!text || !text.trim()) {
        return {
          ok: false,
          error: error || (sourceKind === "pdf"
            ? "No selectable text layer found in \"" + baseName + "\"."
            : "Selected file \"" + baseName + "\" is empty."),
          sourceTitle: baseName,
          localFilePath: cleanPath,
          sourceKind,
        };
      }
      const harv = core.harvestDocumentReferences(text, {
        libraryItems: libItems,
        maxEntries: 250,
        sourceKind,
      });
      const sectionText = harv.sectionText || (harv.entries || []).map((e) => e.raw || e.cleaned).join("\n");
      if (!harv.ok || !harv.entries.length) {
        return {
          ok: false,
          error: "No references, citations, @citekeys, or DOIs detected in \"" + baseName + "\".",
          mode: harv.mode,
          sourceKind,
          sourceTitle: baseName,
          localFilePath: cleanPath,
          totalParsed: 0,
          ownedCount: 0,
          unownedCount: 0,
          citedInTextTotal: 0,
          entries: [],
          sectionText: "",
          citingItemID: null,
          citingItemKey: "",
        };
      }
      return {
        ok: true,
        mode: harv.mode,
        sourceKind,
        headingText: harv.headingText || "",
        foundHeading: harv.mode === "bibliography-section",
        totalParsed: harv.totalParsed,
        ownedCount: harv.ownedCount,
        unownedCount: harv.unownedCount,
        citedInTextTotal: harv.citedInTextTotal,
        entries: harv.entries,
        sectionText,
        sourceTitle: baseName,
        title: baseName,
        localFilePath: cleanPath,
        citingItemID: null,
        citingItemKey: "",
      };
    } catch (err) {
      return { ok: false, error: "Local file harvest failed: " + String((err && err.message) || err) };
    }
  }

  async function pickAndHarvestLocalFile(parentWin) {
    const hostWin = parentWin || (Zotero.getMainWindow && Zotero.getMainWindow()) || null;
    try {
      let chosenPath = "";
      const pgz = (hostWin && hostWin.AporiaPipelineGuideZotero)
        || (typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null)
        || Zotero.AporiaPipelineGuideZotero
        || null;
      if (typeof Components !== "undefined" && Components.classes && Components.classes["@mozilla.org/filepicker;1"]) {
        const nsIFP = Components.interfaces.nsIFilePicker;
        const fp = Components.classes["@mozilla.org/filepicker;1"].createInstance(nsIFP);
        if (pgz && typeof pgz.initZoteroFilePicker === "function") {
          pgz.initZoteroFilePicker(fp, hostWin, "Harvest References from Local PDF or Markdown (.pdf / .md)", nsIFP.modeOpen);
        } else {
          fp.init((hostWin && hostWin.browsingContext) || hostWin, "Harvest References from Local PDF or Markdown (.pdf / .md)", nsIFP.modeOpen);
        }
        if (typeof fp.appendFilter === "function") {
          fp.appendFilter("PDF & Markdown Manuscripts (*.pdf; *.md; *.markdown; *.txt)", "*.pdf; *.md; *.markdown; *.txt");
          fp.appendFilter("PDF Documents (*.pdf)", "*.pdf");
          fp.appendFilter("Markdown & Text Notes (*.md; *.markdown; *.txt)", "*.md; *.markdown; *.txt");
        }
        if (typeof fp.appendFilters === "function" && nsIFP.filterAll) {
          fp.appendFilters(nsIFP.filterAll);
        }
        const rv = await new Promise((resolve) => fp.open(resolve));
        if (rv !== nsIFP.returnOK || !fp.file || !fp.file.path) {
          return { ok: false, cancelled: true };
        }
        chosenPath = String(fp.file.path);
      } else if (typeof ChromeUtils !== "undefined" && typeof ChromeUtils.importESModule === "function") {
        const mod = ChromeUtils.importESModule("chrome://zotero/content/modules/filePicker.mjs");
        const FP = mod && mod.FilePicker;
        if (typeof FP === "function") {
          const fp = new FP();
          fp.init(hostWin, "Harvest References from Local PDF or Markdown (.pdf / .md)", fp.modeOpen);
          fp.appendFilter("PDF & Markdown Manuscripts (*.pdf; *.md; *.markdown; *.txt)", "*.pdf; *.md; *.markdown; *.txt");
          const rv = await fp.show();
          if (rv !== fp.returnOK || !fp.file) return { ok: false, cancelled: true };
          chosenPath = typeof fp.file === "string" ? fp.file : String(fp.file.path || "");
        }
      }
      if (!chosenPath) {
        return { ok: false, error: "File picker unavailable in this environment." };
      }
      return await harvestBibliographyFromLocalPath(chosenPath);
    } catch (err) {
      return { ok: false, error: "Could not open local file: " + String((err && err.message) || err) };
    }
  }

  async function harvestBibliographyFromItem(itemID, opts) {
    if (!core || !itemID || !Zotero.Items) {
      return { ok: false, error: "Select a Zotero item, PDF attachment, or Zotero Note first." };
    }
    const o = opts && typeof opts === "object" ? opts : {};
    const loadItem = async (id) =>
      (typeof Zotero.Items.getAsync === "function" ? await Zotero.Items.getAsync(id) : null) || Zotero.Items.get(id);

    try {
      const libItems = Array.isArray(o.libraryItems) ? o.libraryItems : await ensureCachedLibraryItemsForHarvest();
      const item = await loadItem(itemID);
      if (!item || item.deleted) return { ok: false, error: "Zotero item not found." };

      // 1. Zotero Child or Standalone Note Item
      const isNoteItem = Boolean((typeof item.isNote === "function" && item.isNote()) || item.itemType === "note");
      if (isNoteItem) {
        const rawHtml = typeof item.getNote === "function" ? String(item.getNote() || "") : String(item.note || "");
        const notePlain = stripNoteHtmlToPlainText(rawHtml);
        const parentID = item.parentID || item.parentItemID || null;
        const parentItem = parentID ? await loadItem(parentID) : null;
        const parentNorm = parentItem ? normalizeZoteroItem(parentItem, Zotero) : null;
        const citingItemID = parentItem && !parentItem.deleted ? parentItem.id : null;
        const citingItemKey = parentNorm ? parentNorm.key : (parentItem ? String(parentItem.key || "") : "");
        const noteHeading = (typeof item.getNoteTitle === "function" && String(item.getNoteTitle() || "").trim())
          || (notePlain.split("\n").find((ln) => ln.trim()) || "Zotero Note").trim().slice(0, 72);
        const sourceTitle = parentNorm && parentNorm.title
          ? (parentNorm.title + " — Note: " + noteHeading)
          : noteHeading;
        if (!notePlain) {
          return {
            ok: false,
            error: "Selected Zotero Note is empty.",
            sourceKind: "note",
            itemID: item.id,
            key: String(item.key || ""),
            title: sourceTitle,
            sourceTitle,
            citingItemID,
            citingItemKey,
          };
        }
        const harv = core.harvestDocumentReferences(notePlain, {
          libraryItems: libItems,
          maxEntries: 250,
          sourceKind: "markdown",
        });
        const sectionText = harv.sectionText || (harv.entries || []).map((e) => e.raw || e.cleaned).join("\n");
        if (!harv.ok || !harv.entries.length) {
          return {
            ok: false,
            error: "No references, @citekeys, DOIs, or arXiv IDs detected in this Zotero Note.",
            sourceKind: "note",
            itemID: item.id,
            key: String(item.key || ""),
            title: sourceTitle,
            sourceTitle,
            citingItemID,
            citingItemKey,
          };
        }
        return {
          ok: true,
          mode: harv.mode,
          sourceKind: "note",
          headingText: harv.headingText || "",
          foundHeading: harv.mode === "bibliography-section",
          totalParsed: harv.totalParsed,
          ownedCount: harv.ownedCount,
          unownedCount: harv.unownedCount,
          citedInTextTotal: harv.citedInTextTotal,
          entries: harv.entries,
          sectionText,
          sourceTitle,
          itemID: item.id,
          key: String(item.key || ""),
          title: sourceTitle,
          citingItemID,
          citingItemKey,
        };
      }

      // 2. Standalone or Child Attachment Item (PDF or Markdown/Text attachment)
      const isAttachmentItem = Boolean(
        (typeof item.isAttachment === "function" && item.isAttachment()) ||
        (typeof item.isPDFAttachment === "function" && item.isPDFAttachment()) ||
        item.itemType === "attachment"
      );
      if (isAttachmentItem) {
        const parentID = item.parentID || item.parentItemID || null;
        const parentItem = parentID ? await loadItem(parentID) : null;
        const parentNorm = parentItem ? normalizeZoteroItem(parentItem, Zotero) : null;
        const citingItemID = parentItem && !parentItem.deleted ? parentItem.id : null;
        const citingItemKey = parentNorm ? parentNorm.key : (parentItem ? String(parentItem.key || "") : "");
        let attTitle = safeGetField(item, "title");
        if (!attTitle) {
          try { attTitle = String(item.attachmentFilename || ""); } catch (_) {}
        }
        const sourceTitle = (parentNorm && parentNorm.title) || attTitle || "PDF Attachment";
        const ctype = String(item.attachmentContentType || "").toLowerCase();
        const isMdAtt = ctype === "text/markdown" || ctype === "text/plain" || /\.(?:md|markdown|txt)$/i.test(attTitle);
        let rawText = "";
        let sourceKind = isMdAtt ? "markdown" : "pdf";
        if (isMdAtt && typeof item.getFilePathAsync === "function") {
          const fp = await item.getFilePathAsync();
          if (fp) {
            const loc = await readLocalFileFulltext(fp);
            rawText = loc.text || "";
          }
        } else {
          rawText = await readPdfAttachmentFulltextSilent(item);
        }
        if (!rawText) {
          return {
            ok: false,
            error: "No selectable text layer found in this PDF — click Open PDF or ⧉ PDF Window to inspect visually.",
            itemID: citingItemID || item.id,
            attachmentID: item.id,
            key: citingItemKey || String(item.key || ""),
            title: sourceTitle,
            sourceTitle,
            citingItemID,
            citingItemKey,
          };
        }
        const harv = core.harvestDocumentReferences(rawText, {
          libraryItems: libItems,
          maxEntries: 250,
          sourceKind,
        });
        const sectionText = harv.sectionText || (harv.entries || []).map((e) => e.raw || e.cleaned).join("\n");
        if (!harv.ok || !harv.entries.length) {
          return {
            ok: false,
            error: "Could not detect references or citations in this attachment — click Open PDF or ⧉ PDF Window to highlight specific lines.",
            itemID: citingItemID || item.id,
            attachmentID: item.id,
            key: citingItemKey || String(item.key || ""),
            title: sourceTitle,
            sourceTitle,
            citingItemID,
            citingItemKey,
          };
        }
        return {
          ok: true,
          mode: harv.mode,
          sourceKind,
          headingText: harv.headingText || "",
          foundHeading: harv.mode === "bibliography-section",
          totalParsed: harv.totalParsed,
          ownedCount: harv.ownedCount,
          unownedCount: harv.unownedCount,
          citedInTextTotal: harv.citedInTextTotal,
          entries: harv.entries,
          sectionText,
          sourceTitle,
          itemID: citingItemID || item.id,
          attachmentID: item.id,
          key: citingItemKey || String(item.key || ""),
          title: sourceTitle,
          citingItemID,
          citingItemKey,
        };
      }

      // 3. Parent Scholarly Item (scans best PDF attachment AND/OR child Zotero Notes)
      const norm = normalizeZoteroItem(item, Zotero);
      const sourceTitle = (norm && norm.title) || safeGetField(item, "title") || "Zotero Item";
      const citingItemID = item.id;
      const citingItemKey = norm ? norm.key : String(item.key || "");

      const attIds = typeof item.getAttachments === "function" ? (item.getAttachments() || []) : [];
      let pdfAtt = null;
      for (let i = 0; i < attIds.length; i++) {
        const att = await loadItem(attIds[i]);
        if (att && !att.deleted && typeof att.isPDFAttachment === "function" && att.isPDFAttachment()) {
          pdfAtt = att;
          break;
        }
      }

      const noteIds = typeof item.getNotes === "function" ? (item.getNotes() || []) : [];
      const childNoteTexts = [];
      for (let ni = 0; ni < noteIds.length; ni++) {
        const nItem = await loadItem(noteIds[ni]);
        if (!nItem || nItem.deleted) continue;
        const nHtml = typeof nItem.getNote === "function" ? String(nItem.getNote() || "") : String(nItem.note || "");
        const nPlain = stripNoteHtmlToPlainText(nHtml);
        if (nPlain) childNoteTexts.push(nPlain);
      }
      const combinedNotesText = childNoteTexts.join("\n\n").trim();

      if (!pdfAtt && !combinedNotesText) {
        return {
          ok: false,
          error: "This Zotero item has no attached PDF or child Note to harvest.",
          itemID: item.id,
          key: citingItemKey,
          title: sourceTitle,
          sourceTitle,
          citingItemID,
          citingItemKey,
        };
      }

      let pdfHarv = null;
      let pdfRawText = "";
      if (pdfAtt && o.preferNotes !== true) {
        pdfRawText = await readPdfAttachmentFulltextSilent(pdfAtt);
        if (pdfRawText) {
          pdfHarv = core.harvestDocumentReferences(pdfRawText, {
            libraryItems: libItems,
            maxEntries: 250,
            sourceKind: "pdf",
          });
        }
      }

      let noteHarv = null;
      if (combinedNotesText && (o.preferNotes === true || !pdfHarv || !pdfHarv.ok || o.includeChildNotes !== false)) {
        noteHarv = core.harvestDocumentReferences(combinedNotesText, {
          libraryItems: libItems,
          maxEntries: 250,
          sourceKind: "markdown",
        });
      }

      let finalHarv = (pdfHarv && pdfHarv.ok) ? pdfHarv : ((noteHarv && noteHarv.ok) ? noteHarv : null);
      let finalKind = (pdfHarv && pdfHarv.ok) ? "pdf" : "note";

      // Merge any supplemental unique citations from child notes when PDF harvest succeeded
      if (pdfHarv && pdfHarv.ok && noteHarv && noteHarv.ok && o.preferNotes !== true) {
        const merged = pdfHarv.entries.slice();
        const seenKeys = new Set(
          merged.map((e) =>
            (e.doi ? ("doi:" + core.normalizeDoi(e.doi)) : "") ||
            (e.citekey ? ("ck:" + String(e.citekey).toLowerCase()) : "") ||
            ("cl:" + String(e.cleaned || "").toLowerCase().slice(0, 80))
          )
        );
        for (let ni = 0; ni < noteHarv.entries.length && merged.length < 250; ni++) {
          const ne = noteHarv.entries[ni];
          const k =
            (ne.doi ? ("doi:" + core.normalizeDoi(ne.doi)) : "") ||
            (ne.citekey ? ("ck:" + String(ne.citekey).toLowerCase()) : "") ||
            ("cl:" + String(ne.cleaned || "").toLowerCase().slice(0, 80));
          if (seenKeys.has(k)) continue;
          seenKeys.add(k);
          merged.push(Object.assign({}, ne, { index: merged.length + 1, uid: "ref_" + (merged.length + 1) }));
        }
        if (merged.length > pdfHarv.entries.length) {
          let ownedCount = 0;
          let citedInTextTotal = 0;
          for (let mi = 0; mi < merged.length; mi++) {
            if (merged[mi].existingItem) ownedCount += 1;
            citedInTextTotal += Number(merged[mi].inTextCount) || 0;
          }
          finalHarv = Object.assign({}, pdfHarv, {
            entries: merged,
            totalParsed: merged.length,
            ownedCount,
            unownedCount: Math.max(0, merged.length - ownedCount),
            citedInTextTotal,
          });
          finalKind = "pdf+notes";
        }
      }

      if (!finalHarv || !finalHarv.ok || !finalHarv.entries.length) {
        const noTextErr = pdfAtt && !pdfRawText
          ? "No selectable text layer found in this PDF — click Open PDF or ⧉ PDF Window to inspect visually."
          : "Could not detect references or citations in this item — click Open PDF or ⧉ PDF Window to highlight specific lines.";
        return {
          ok: false,
          error: noTextErr,
          itemID: item.id,
          attachmentID: pdfAtt ? pdfAtt.id : null,
          key: citingItemKey,
          title: sourceTitle,
          sourceTitle,
          citingItemID,
          citingItemKey,
        };
      }

      const sectionText = finalHarv.sectionText || (finalHarv.entries || []).map((e) => e.raw || e.cleaned).join("\n");
      return {
        ok: true,
        mode: finalHarv.mode,
        sourceKind: finalKind,
        headingText: finalHarv.headingText || "",
        foundHeading: finalHarv.mode === "bibliography-section",
        totalParsed: finalHarv.totalParsed,
        ownedCount: finalHarv.ownedCount,
        unownedCount: finalHarv.unownedCount,
        citedInTextTotal: finalHarv.citedInTextTotal,
        entries: finalHarv.entries,
        sectionText,
        sourceTitle,
        itemID: item.id,
        attachmentID: pdfAtt ? pdfAtt.id : null,
        key: citingItemKey,
        title: sourceTitle,
        citingItemID,
        citingItemKey,
      };
    } catch (err) {
      return { ok: false, error: "Bibliography harvest failed: " + String((err && err.message) || err) };
    }
  }

  async function listHarvestableSources() {
    const out = [];
    const seenIds = new Set();
    const loadItem = async (id) =>
      (typeof Zotero.Items.getAsync === "function" ? await Zotero.Items.getAsync(id) : null) || Zotero.Items.get(id);

    const pushSource = (rec) => {
      if (!rec || !rec.itemID) return;
      const uid = String(rec.itemID);
      if (seenIds.has(uid)) return;
      seenIds.add(uid);
      out.push(rec);
    };

    try {
      // 1. Currently open PDF Reader tabs
      const readers = (Zotero.Reader && Array.isArray(Zotero.Reader._readers)) ? Zotero.Reader._readers : [];
      for (let ri = 0; ri < readers.length; ri++) {
        const rdr = readers[ri];
        if (!rdr || !rdr.itemID || rdr._isTabClosed) continue;
        const att = await loadItem(rdr.itemID);
        if (!att || att.deleted) continue;
        const parent = att.parentID ? await loadItem(att.parentID) : null;
        const target = (parent && !parent.deleted) ? parent : att;
        const norm = parent ? normalizeZoteroItem(parent, Zotero) : null;
        const libID = Number((target && target.libraryID) || (Zotero.Libraries && Zotero.Libraries.userLibraryID) || 1);
        const libObj = Zotero.Libraries && typeof Zotero.Libraries.get === "function" ? Zotero.Libraries.get(libID) : null;
        const isGroup = Boolean(libObj && libObj.libraryType === "group");
        const libraryName = String((libObj && libObj.name) || (isGroup ? ("Group " + libID) : "My Library"));
        let colIds = [];
        try { if (typeof target.getCollections === "function") colIds = (target.getCollections() || []).map(Number).filter(Boolean); } catch (_) {}
        const title = (norm && norm.title) || safeGetField(target, "title") || "Open Reader PDF";
        const firstCreator = norm && norm.creators ? String(norm.creators).split(",")[0].trim() : "";
        const authorYear = [firstCreator, norm && norm.year ? ("(" + norm.year + ")") : ""].filter(Boolean).join(" ");
        pushSource({
          id: "item:" + target.id,
          itemID: target.id,
          attachmentID: att.id,
          key: String(target.key || ""),
          libraryID: libID,
          libraryName,
          isGroup,
          collectionIDs: colIds,
          citingItemID: parent ? parent.id : null,
          citingItemKey: parent ? String(parent.key || "") : "",
          sourceType: "pdf",
          hasPdf: true,
          hasNote: Boolean(norm && norm.hasLitNote),
          isOpenReader: true,
          title,
          creators: (norm && norm.creators) || "",
          year: (norm && norm.year) || "",
          doi: (norm && norm.doi) || "",
          citekey: (norm && norm.citekey) || "",
          authorYear,
          label: authorYear || title.slice(0, 34),
          displayTitle: "📖 Open in Reader: " + title + (authorYear ? (" — " + authorYear) : ""),
        });
      }

      // 2. Currently selected item(s) in Zotero Pane (including Note or standalone PDF!)
      const zp = Zotero.getActiveZoteroPane?.();
      const selItems = (zp && typeof zp.getSelectedItems === "function" && zp.getSelectedItems()) || [];
      for (let si = 0; si < selItems.length; si++) {
        const it = selItems[si];
        if (!it || it.deleted) continue;
        const libID = Number(it.libraryID || (Zotero.Libraries && Zotero.Libraries.userLibraryID) || 1);
        const libObj = Zotero.Libraries && typeof Zotero.Libraries.get === "function" ? Zotero.Libraries.get(libID) : null;
        const isGroup = Boolean(libObj && libObj.libraryType === "group");
        const libraryName = String((libObj && libObj.name) || (isGroup ? ("Group " + libID) : "My Library"));
        if (typeof it.isNote === "function" && it.isNote()) {
          const rawHtml = typeof it.getNote === "function" ? String(it.getNote() || "") : "";
          const noteHeading = (typeof it.getNoteTitle === "function" && String(it.getNoteTitle() || "").trim())
            || stripNoteHtmlToPlainText(rawHtml).split("\n").find(Boolean)
            || "Selected Zotero Note";
          const parent = it.parentID ? await loadItem(it.parentID) : null;
          const pNorm = parent ? normalizeZoteroItem(parent, Zotero) : null;
          let colIds = [];
          try {
            const colSrc = parent || it;
            if (typeof colSrc.getCollections === "function") colIds = (colSrc.getCollections() || []).map(Number).filter(Boolean);
          } catch (_) {}
          pushSource({
            id: "item:" + it.id,
            itemID: it.id,
            key: String(it.key || ""),
            libraryID: libID,
            libraryName,
            isGroup,
            collectionIDs: colIds,
            citingItemID: parent ? parent.id : null,
            citingItemKey: parent ? String(parent.key || "") : "",
            sourceType: "note",
            hasPdf: false,
            hasNote: true,
            isSelectedInZotero: true,
            title: String(noteHeading).slice(0, 76),
            creators: (pNorm && pNorm.creators) || "",
            year: (pNorm && pNorm.year) || "",
            doi: (pNorm && pNorm.doi) || "",
            citekey: (pNorm && pNorm.citekey) || "",
            label: "📝 " + String(noteHeading).slice(0, 32),
            displayTitle: "📝 Selected Note: " + String(noteHeading).slice(0, 68),
          });
        } else if (typeof it.isPDFAttachment === "function" && it.isPDFAttachment()) {
          const parent = it.parentID ? await loadItem(it.parentID) : null;
          const target = (parent && !parent.deleted) ? parent : it;
          const norm = parent ? normalizeZoteroItem(parent, Zotero) : null;
          let colIds = [];
          try { if (typeof target.getCollections === "function") colIds = (target.getCollections() || []).map(Number).filter(Boolean); } catch (_) {}
          const title = (norm && norm.title) || safeGetField(target, "title") || "Selected PDF";
          pushSource({
            id: "item:" + target.id,
            itemID: target.id,
            attachmentID: it.id,
            key: String(target.key || ""),
            libraryID: libID,
            libraryName,
            isGroup,
            collectionIDs: colIds,
            citingItemID: parent ? parent.id : null,
            citingItemKey: parent ? String(parent.key || "") : "",
            sourceType: "pdf",
            hasPdf: true,
            hasNote: Boolean(norm && norm.hasLitNote),
            isSelectedInZotero: true,
            title,
            creators: (norm && norm.creators) || "",
            year: (norm && norm.year) || "",
            doi: (norm && norm.doi) || "",
            citekey: (norm && norm.citekey) || "",
            label: title.slice(0, 34),
            displayTitle: "📄 Selected PDF: " + title,
          });
        } else if (typeof it.isRegularItem === "function" && it.isRegularItem()) {
          const norm = normalizeZoteroItem(it, Zotero);
          if (norm && (norm.hasPdf || norm.hasLitNote || norm.title)) {
            let colIds = [];
            try { if (typeof it.getCollections === "function") colIds = (it.getCollections() || []).map(Number).filter(Boolean); } catch (_) {}
            const firstCreator = norm.creators ? String(norm.creators).split(",")[0].trim() : "";
            const authorYear = [firstCreator, norm.year ? ("(" + norm.year + ")") : ""].filter(Boolean).join(" ");
            pushSource({
              id: "item:" + it.id,
              itemID: it.id,
              key: norm.key,
              libraryID: libID,
              libraryName,
              isGroup,
              collectionIDs: colIds,
              citingItemID: it.id,
              citingItemKey: norm.key,
              sourceType: norm.hasPdf ? "pdf" : (norm.hasLitNote ? "note" : "item"),
              hasPdf: Boolean(norm.hasPdf),
              hasNote: Boolean(norm.hasLitNote),
              isSelectedInZotero: true,
              title: norm.title || "Selected Item",
              creators: norm.creators || "",
              year: norm.year || "",
              doi: norm.doi || "",
              citekey: norm.citekey || "",
              authorYear,
              label: authorYear || (norm.title || "Selected Item").slice(0, 32),
              displayTitle: "★ Selected: " + (norm.title || "Untitled") + (authorYear ? (" — " + authorYear) : ""),
            });
          }
        }
      }

      // 3. All library scholarly papers + standalone notes & PDFs across Personal & Shared Libraries
      const libs = [];
      const userLibID = Zotero.Libraries ? Zotero.Libraries.userLibraryID : 1;
      libs.push({ libraryID: userLibID, name: "My Library", isGroup: false });
      const groups = Zotero.Groups && typeof Zotero.Groups.getAll === "function" ? (Zotero.Groups.getAll() || []) : [];
      for (let gi = 0; gi < groups.length; gi++) {
        const g = groups[gi];
        if (g && g.libraryID) libs.push({ libraryID: Number(g.libraryID), name: String(g.name || ("Group " + g.libraryID)), isGroup: true });
      }
      for (let li = 0; li < libs.length; li++) {
        const lib = libs[li];
        const rawItems = Zotero.Items && typeof Zotero.Items.getAll === "function"
          ? (await Zotero.Items.getAll(lib.libraryID, false, false)) || []
          : [];
        for (let i = 0; i < rawItems.length; i++) {
          const it = rawItems[i];
          if (!it || it.deleted) continue;
          if (typeof it.isNote === "function" && it.isNote()) {
            // Standalone or child note
            const rawHtml = typeof it.getNote === "function" ? String(it.getNote() || "") : "";
            const noteHeading = (typeof it.getNoteTitle === "function" && String(it.getNoteTitle() || "").trim())
              || stripNoteHtmlToPlainText(rawHtml).split("\n").find(Boolean)
              || "";
            if (!noteHeading) continue;
            const parent = it.parentID ? Zotero.Items.get(it.parentID) : null;
            const pNorm = parent ? normalizeZoteroItem(parent, Zotero) : null;
            let colIds = [];
            try {
              const colSrc = parent || it;
              if (typeof colSrc.getCollections === "function") colIds = (colSrc.getCollections() || []).map(Number).filter(Boolean);
            } catch (_) {}
            pushSource({
              id: "item:" + it.id,
              itemID: it.id,
              key: String(it.key || ""),
              libraryID: Number(lib.libraryID),
              libraryName: lib.name,
              isGroup: lib.isGroup,
              collectionIDs: colIds,
              citingItemID: parent ? parent.id : null,
              citingItemKey: parent ? String(parent.key || "") : "",
              sourceType: "note",
              hasPdf: false,
              hasNote: true,
              title: String(noteHeading).slice(0, 84),
              creators: (pNorm && pNorm.creators) || "",
              year: (pNorm && pNorm.year) || "",
              doi: (pNorm && pNorm.doi) || "",
              citekey: (pNorm && pNorm.citekey) || "",
              label: "📝 " + String(noteHeading).slice(0, 32),
              displayTitle: "📝 Note: " + String(noteHeading).slice(0, 72) + (pNorm && pNorm.title ? (" (" + pNorm.title.slice(0, 34) + ")") : ""),
              dateModified: String(it.dateModified || ""),
            });
            continue;
          }
          if (typeof it.isPDFAttachment === "function" && it.isPDFAttachment() && !it.parentID) {
            let colIds = [];
            try { if (typeof it.getCollections === "function") colIds = (it.getCollections() || []).map(Number).filter(Boolean); } catch (_) {}
            const attTitle = safeGetField(it, "title") || "Standalone PDF";
            pushSource({
              id: "item:" + it.id,
              itemID: it.id,
              attachmentID: it.id,
              key: String(it.key || ""),
              libraryID: Number(lib.libraryID),
              libraryName: lib.name,
              isGroup: lib.isGroup,
              collectionIDs: colIds,
              citingItemID: null,
              citingItemKey: "",
              sourceType: "pdf",
              hasPdf: true,
              hasNote: false,
              title: attTitle,
              creators: "",
              year: "",
              doi: "",
              citekey: "",
              label: attTitle.slice(0, 34),
              displayTitle: "📄 Standalone PDF: " + attTitle,
              dateModified: String(it.dateModified || ""),
            });
            continue;
          }
          if (typeof it.isRegularItem === "function" && !it.isRegularItem()) continue;
          const norm = normalizeZoteroItem(it, Zotero);
          if (!norm || (!norm.title && !norm.doi)) continue;
          let colIds = [];
          try { if (typeof it.getCollections === "function") colIds = (it.getCollections() || []).map(Number).filter(Boolean); } catch (_) {}
          const firstCreator = norm.creators ? String(norm.creators).split(",")[0].trim() : "";
          const shortLabel = [firstCreator || (norm.title || "").slice(0, 24), norm.year ? ("(" + norm.year + ")") : ""].filter(Boolean).join(" ");
          const authorYear = [firstCreator || norm.creators || "", norm.year ? ("(" + norm.year + ")") : ""].filter(Boolean).join(" ");
          pushSource({
            id: "item:" + it.id,
            itemID: it.id,
            key: norm.key,
            libraryID: Number(lib.libraryID),
            libraryName: lib.name,
            isGroup: lib.isGroup,
            collectionIDs: colIds,
            citingItemID: it.id,
            citingItemKey: norm.key,
            sourceType: norm.hasPdf ? "pdf" : (norm.hasLitNote ? "note" : "item"),
            hasPdf: Boolean(norm.hasPdf),
            hasNote: Boolean(norm.hasLitNote),
            title: norm.title || "Untitled",
            creators: norm.creators || "",
            year: norm.year || "",
            doi: norm.doi || "",
            citekey: norm.citekey || "",
            authorYear,
            label: shortLabel || (norm.title || "Untitled").slice(0, 30),
            displayTitle: (norm.title || "Untitled") + (authorYear ? (" — " + authorYear) : ""),
            dateModified: String(it.dateModified || ""),
          });
        }
      }
    } catch (_) {}
    return out;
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

  async function triageSessionCohortInTaxonomyTriage(importRecords, sessionName) {
    const records = Array.isArray(importRecords) ? importRecords : [];
    if (!records.length || !Zotero.Items) {
      return {
        ok: false,
        launchedBatch: false,
        count: 0,
        selectedCount: 0,
        error: "No imported items are recorded in this session yet.",
      };
    }
    const items = [];
    const itemIDs = [];
    const seenIDs = new Set();
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      if (!rec || typeof rec !== "object") continue;
      let libID =
        rec.libraryID != null && Number(rec.libraryID) > 0
          ? Number(rec.libraryID)
          : (Zotero.Libraries && Zotero.Libraries.userLibraryID) || 1;
      if (rec.libraryID == null && typeof rec.libraryScope === "string") {
        const gm = /^groups\/(\d+)/i.exec(rec.libraryScope.trim());
        if (gm && Zotero.Groups && typeof Zotero.Groups.getLibraryIDFromGroupID === "function") {
          try {
            const gLib = Zotero.Groups.getLibraryIDFromGroupID(Number(gm[1]));
            if (gLib) libID = Number(gLib);
          } catch (_) {}
        }
      }
      let item = null;
      if (rec.itemID != null && Number(rec.itemID) > 0) {
        try {
          item =
            typeof Zotero.Items.getAsync === "function"
              ? await Zotero.Items.getAsync(Number(rec.itemID))
              : typeof Zotero.Items.get === "function"
              ? Zotero.Items.get(Number(rec.itemID))
              : null;
        } catch (_) {}
      }
      if (!item && rec.itemKey) {
        try {
          item =
            typeof Zotero.Items.getByLibraryAndKeyAsync === "function"
              ? await Zotero.Items.getByLibraryAndKeyAsync(libID, String(rec.itemKey))
              : typeof Zotero.Items.getByLibraryAndKey === "function"
              ? Zotero.Items.getByLibraryAndKey(libID, String(rec.itemKey))
              : null;
        } catch (_) {}
      }
      if (!item || item.deleted) continue;
      if (seenIDs.has(item.id)) continue;
      seenIDs.add(item.id);
      items.push(item);
      itemIDs.push(item.id);
    }

    if (!items.length) {
      return {
        ok: false,
        launchedBatch: false,
        count: 0,
        selectedCount: 0,
        error: "Session items could not be resolved in Zotero (they may have been removed).",
      };
    }

    try {
      const zp = Zotero.getActiveZoteroPane?.();
      if (zp && typeof zp.selectItems === "function") {
        await zp.selectItems(itemIDs);
      } else if (zp && itemIDs.length === 1 && typeof zp.selectItem === "function") {
        await zp.selectItem(itemIDs[0]);
      }
    } catch (_) {}

    const ttApi = Zotero.TaxonomyTriage && Zotero.TaxonomyTriage.api;
    if (ttApi && typeof ttApi.resolveTargetPDFs === "function") {
      const rawTargets = await ttApi.resolveTargetPDFs(items);
      const targets = Array.isArray(rawTargets) ? rawTargets : [];
      if (targets.length > 0 && typeof ttApi.openBatchDialog === "function") {
        await ttApi.openBatchDialog({
          title:
            "🧠 Triage Session PDFs (" +
            targets.length +
            " PDF" +
            (targets.length === 1 ? "" : "s") +
            " — " +
            (sessionName || "Session") +
            ")",
          subtitle: 'Cohort imported during "' + (sessionName || "Discovery Session") + '"',
          targets,
          modeHint: "highlights+summary",
        });
        return { ok: true, launchedBatch: true, count: targets.length };
      }
      return {
        ok: true,
        launchedBatch: false,
        selectedCount: itemIDs.length,
        message: "Selected imported items in Zotero (attach full-text PDFs via Follow-Up Queue before PDF Triage).",
      };
    }

    return {
      ok: true,
      launchedBatch: false,
      selectedCount: itemIDs.length,
      taxonomyTriageUnavailable: true,
      message: "Selected imported items in Zotero (install or enable Taxonomy Triage to batch-triage session PDFs).",
    };
  }

  async function saveMarkdownAsZoteroSessionNote(markdownText, title, collectionID, libraryID) {
    if (!Zotero.Item) {
      return { ok: false, error: "Zotero Note API unavailable." };
    }
    const targetLibID = libraryID || (Zotero.Libraries && Zotero.Libraries.userLibraryID) || 1;
    const effLibID = isLibraryEditable(targetLibID, Zotero)
      ? targetLibID
      : (Zotero.Libraries && Zotero.Libraries.userLibraryID) || 1;
    if (!isLibraryEditable(effLibID, Zotero)) {
      return { ok: false, error: "Target Zotero library is read-only." };
    }
    const safeHtml = convertSentinelMarkdownToNoteHtml(markdownText, title);
    const noteItem = new Zotero.Item("note");
    noteItem.libraryID = effLibID;
    if (typeof noteItem.setNote === "function") {
      noteItem.setNote(safeHtml);
    } else {
      noteItem.note = safeHtml;
    }
    if (collectionID && effLibID === targetLibID && typeof noteItem.addToCollection === "function") {
      try {
        noteItem.addToCollection(Number(collectionID));
      } catch (_) {}
    }
    if (typeof noteItem.addTag === "function") {
      try {
        noteItem.addTag("aporia-atelier");
        noteItem.addTag("literature-session");
      } catch (_) {}
    }
    try {
      await noteItem.saveTx();
    } catch (err) {
      return { ok: false, error: "Could not save Zotero Session Note: " + String((err && err.message) || err) };
    }
    try {
      const zp = Zotero.getActiveZoteroPane?.();
      if (zp && typeof zp.selectItem === "function") {
        await zp.selectItem(noteItem.id);
      } else if (zp && typeof zp.selectItems === "function") {
        await zp.selectItems([noteItem.id]);
      }
    } catch (_) {}
    return { ok: true, itemID: noteItem.id, key: noteItem.key || "" };
  }

  async function saveTextFileViaZoteroPicker(defaultFilename, contentText, dialogTitle, parentWin) {
    const hostWin =
      (parentWin && typeof parentWin === "object" ? parentWin : null) ||
      (typeof Services !== "undefined" && Services.wm && typeof Services.wm.getMostRecentWindow === "function"
        ? Services.wm.getMostRecentWindow("zls-sentinel-window")
        : null) ||
      (Zotero.getMainWindow && Zotero.getMainWindow()) ||
      null;
    const cleanDefault =
      String(defaultFilename || "library-sentinel-session-report.md")
        .replace(/[<>:"/\\|?*\x00-\x1F]+/g, "-")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "") || "library-sentinel-session-report.md";
    const safeFilename = /\.(md|markdown|txt)$/i.test(cleanDefault) ? cleanDefault : cleanDefault + ".md";
    const titleStr = String(dialogTitle || "Export Library Sentinel Report (.md)");

    try {
      let chosenPath = "";
      let usedModernPicker = false;
      if (typeof ChromeUtils !== "undefined" && typeof ChromeUtils.importESModule === "function") {
        try {
          const mod = ChromeUtils.importESModule("chrome://zotero/content/modules/filePicker.mjs");
          const FP = mod && mod.FilePicker;
          if (typeof FP === "function") {
            usedModernPicker = true;
            const fp = new FP();
            fp.init(hostWin, titleStr, fp.modeSave);
            fp.defaultString = safeFilename;
            fp.defaultExtension = "md";
            if (typeof fp.appendFilter === "function") {
              fp.appendFilter("Markdown Files (*.md)", "*.md");
            }
            const rv = await fp.show();
            if (rv !== fp.returnOK && rv !== fp.returnReplace) {
              return { ok: false, cancelled: true };
            }
            if (!fp.file) return { ok: false, cancelled: true };
            chosenPath = typeof fp.file === "string" ? fp.file : String(fp.file.path || "");
          }
        } catch (_) {
          usedModernPicker = false;
        }
      }

      if (!usedModernPicker && typeof Components !== "undefined" && Components.classes && Components.classes["@mozilla.org/filepicker;1"]) {
        const nsIFP = Components.interfaces.nsIFilePicker;
        const fp = Components.classes["@mozilla.org/filepicker;1"].createInstance(nsIFP);
        const pgz =
          (hostWin && hostWin.AporiaPipelineGuideZotero) ||
          (typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null) ||
          Zotero.AporiaPipelineGuideZotero ||
          null;
        if (pgz && typeof pgz.initZoteroFilePicker === "function") {
          pgz.initZoteroFilePicker(fp, hostWin, titleStr, nsIFP.modeSave);
        } else {
          fp.init((hostWin && hostWin.browsingContext) || hostWin, titleStr, nsIFP.modeSave);
        }
        fp.defaultString = safeFilename;
        fp.defaultExtension = "md";
        if (typeof fp.appendFilter === "function") {
          fp.appendFilter("Markdown Files (*.md)", "*.md");
        }
        const rv = await new Promise((resolve) => fp.open(resolve));
        if ((rv !== nsIFP.returnOK && rv !== nsIFP.returnReplace) || !fp.file || !fp.file.path) {
          return { ok: false, cancelled: true };
        }
        chosenPath = String(fp.file.path);
      }

      if (!chosenPath) {
        return { ok: false, error: "File picker unavailable in this environment." };
      }
      if (!/\.(md|markdown|txt)$/i.test(chosenPath)) {
        chosenPath += ".md";
      }
      const io =
        (typeof IOUtils !== "undefined" && IOUtils) ||
        (typeof globalThis !== "undefined" && globalThis.IOUtils) ||
        null;
      if (!io || typeof io.writeUTF8 !== "function") {
        return { ok: false, error: "IOUtils.writeUTF8 unavailable in this environment." };
      }
      await io.writeUTF8(chosenPath, String(contentText == null ? "" : contentText));
      return { ok: true, path: chosenPath };
    } catch (err) {
      return { ok: false, error: "Could not export Markdown file: " + String((err && err.message) || err) };
    }
  }

  function openWindow(scopeLabel, collectionID, extraOpts) {
    let opts;
    const isWindowLike = Boolean(
      scopeLabel &&
      typeof scopeLabel === "object" &&
      (scopeLabel.document || scopeLabel.location || scopeLabel.ZoteroPane || typeof scopeLabel.openDialog === "function")
    );
    if (isWindowLike) {
      const colArgIsSlug = isKnownSentinelRouteSlug(collectionID);
      opts = Object.assign(
        {
          parentWin: scopeLabel,
          scopeLabel: (!colArgIsSlug && typeof collectionID === "string" && collectionID.trim()) ? collectionID : "My Library",
          collectionID: typeof collectionID === "number" ? collectionID : null,
        },
        colArgIsSlug ? { tab: String(collectionID).trim().toLowerCase() } : {},
        extraOpts && typeof extraOpts === "object" ? extraOpts : {}
      );
      if (opts.initialTab && !opts.tab) opts.tab = opts.initialTab;
    } else if (scopeLabel && typeof scopeLabel === "object") {
      opts = Object.assign({ scopeLabel: "My Library", collectionID: null }, scopeLabel);
      if (opts.initialTab && !opts.tab) opts.tab = opts.initialTab;
      if (isKnownSentinelRouteSlug(opts.scopeLabel)) {
        if (!opts.tab) opts.tab = String(opts.scopeLabel).trim().toLowerCase();
        opts.scopeLabel = "My Library";
      }
    } else if (isKnownSentinelRouteSlug(scopeLabel)) {
      const coercedSlug = String(scopeLabel).trim().toLowerCase();
      opts = Object.assign(
        {
          scopeLabel: "My Library",
          collectionID: typeof collectionID === "number" ? collectionID : null,
          tab: coercedSlug,
        },
        collectionID && typeof collectionID === "object" ? collectionID : {},
        extraOpts && typeof extraOpts === "object" ? extraOpts : {}
      );
      if (opts.initialTab && !opts.tab) opts.tab = opts.initialTab;
    } else {
      opts = Object.assign(
        { scopeLabel: scopeLabel || "My Library", collectionID: collectionID || null },
        extraOpts && typeof extraOpts === "object" ? extraOpts : {}
      );
      if (opts.initialTab && !opts.tab) opts.tab = opts.initialTab;
    }
    const existing = Services.wm.getMostRecentWindow("zls-sentinel-window");
    if (existing && !existing.closed) {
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

  function sanitizeSentinelHttpUrl(rawUrl) {
    const s = String(rawUrl || "").trim();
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

  function openArticleBrowserWindow(rawUrl, title, parentWin, extraOpts) {
    const cleanUrl = sanitizeSentinelHttpUrl(rawUrl);
    if (!cleanUrl) return null;
    const eo = extraOpts && typeof extraOpts === "object" ? extraOpts : {};
    let workMeta = null;
    if (eo.work && typeof eo.work === "object") {
      const coerced = coerceWorkLikeForFollowUp(eo.work);
      const nf =
        core && typeof core.extractNormalizedWorkFields === "function"
          ? core.extractNormalizedWorkFields(coerced)
          : coerced || {};
      workMeta = {
        title: nf.title || String(title || "").trim(),
        authorsLabel: nf.authorsLabel || nf.firstAuthor || "",
        year: nf.year || "",
        venue: nf.venue || "",
        doi: nf.doi || "",
        isbn: nf.isbn || "",
        url: nf.url || cleanUrl,
        oaPdfUrl: nf.oaPdfUrl || "",
        itemType: nf.itemType || "",
        citekey: String(eo.citekey || eo.work.citekey || coerced.citekey || "").replace(/^@+/, ""),
        itemKey: String(eo.itemKey || eo.work.itemKey || eo.work.key || coerced.key || ""),
      };
    }
    const args = {
      url: cleanUrl,
      title: String(title || "Article Browser").slice(0, 90),
      work: workMeta,
    };
    try {
      if (typeof Services !== "undefined" && Services.wm && typeof Services.wm.getMostRecentWindow === "function") {
        const existing = Services.wm.getMostRecentWindow("zls-article-browser-window");
        if (existing && !existing.closed) {
          existing.focus();
          if (existing.SentinelArticleBrowserUI && typeof existing.SentinelArticleBrowserUI.applyArgs === "function") {
            existing.SentinelArticleBrowserUI.applyArgs(args);
          }
          return existing;
        }
      }
    } catch (_) {}
    const win =
      (parentWin && typeof parentWin.openDialog === "function" ? parentWin : null) ||
      Zotero.getMainWindow?.();
    if (!win || typeof win.openDialog !== "function") return null;
    return win.openDialog(
      "chrome://library-sentinel/content/article-browser.xhtml",
      "_blank",
      "chrome,dialog=no,resizable=yes,centerscreen,width=1120,height=820",
      args
    );
  }

  function sanitizeReaderFrontierQuery(rawText) {
    let q = String(rawText || "").replace(/\s+/g, " ").trim();
    if (!q) return "";
    const doiMatch = /\b(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)\b/i.exec(q);
    if (doiMatch) return doiMatch[1].replace(/[.,;:)\]]+$/, "");
    q = q
      .replace(/^\s*(?:\[\d+\]|\d+[.)])\s*/, "")
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/[“”"()[\]{}]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (q.length > 140) {
      const words = q.split(/\s+/).filter((w) => w.length >= 2);
      q = words.slice(0, 14).join(" ");
    }
    return q.slice(0, 160).trim();
  }

  async function resolveReaderCitingMeta(reader) {
    let citingItemID = null;
    let citingItemKey = "";
    let citingTitle = "";
    let collectionID = null;
    const readerAttachmentID = reader && reader.itemID ? reader.itemID : null;
    try {
      const att = readerAttachmentID && Zotero.Items
        ? await (typeof Zotero.Items.getAsync === "function"
          ? Zotero.Items.getAsync(readerAttachmentID)
          : Zotero.Items.get(readerAttachmentID))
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
      } else if (att) {
        citingTitle = safeGetField(att, "title");
      }
    } catch (_) {}
    return {
      citingItemID,
      citingItemKey,
      citingTitle,
      collectionID,
      harvestTargetID: citingItemID || readerAttachmentID || null,
    };
  }

  function detectReaderDocTheme(doc) {
    try {
      const pgz =
        (root && root.AporiaPipelineGuideZotero) ||
        (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) ||
        (typeof Zotero !== "undefined" && Zotero.AporiaPipelineGuideZotero) ||
        null;
      if (pgz && typeof pgz.detectTheme === "function") {
        return pgz.detectTheme(doc) === "light" ? "light" : "dark";
      }
      if (typeof Zotero !== "undefined" && Zotero.Prefs && typeof Zotero.Prefs.get === "function") {
        const cs = Zotero.Prefs.get("colorScheme") ?? Zotero.Prefs.get("colorScheme", true);
        if (cs === 1 || cs === "1" || cs === "light") return "light";
        if (cs === 2 || cs === "2" || cs === "dark") return "dark";
      }
      const rootAttr = doc && doc.documentElement && typeof doc.documentElement.getAttribute === "function"
        ? (doc.documentElement.getAttribute("data-theme") || doc.documentElement.getAttribute("data-color-scheme") || "")
        : "";
      if (rootAttr === "light") return "light";
      if (rootAttr === "dark") return "dark";
    } catch (_) {}
    return "dark";
  }

  function ensureReaderSelectionBarStyle(doc) {
    if (!doc || typeof doc.createElement !== "function") return;
    if (typeof doc.getElementById === "function" && doc.getElementById("zls-reader-sel-style")) return;
    const style = doc.createElement("style");
    style.id = "zls-reader-sel-style";
    style.textContent = [
      ".zls-reader-sel-bar { display:flex; align-items:center; justify-content:center; gap:5px; padding:5px 6px 2px; margin-top:4px; border-top:1px solid rgba(148,163,184,0.26); }",
      ".zls-reader-sel-btn { appearance:none; box-sizing:border-box; margin:0; display:inline-flex; align-items:center; gap:4px; height:22px; padding:0 8px; border-radius:4.5px; font-family:system-ui,-apple-system,sans-serif; font-size:11px; font-weight:650; line-height:1; cursor:pointer; white-space:nowrap; transition:background 110ms ease, border-color 110ms ease; }",
      '.zls-reader-sel-bar[data-theme="light"] .zls-reader-sel-btn.is-frontier { border:1px solid rgba(13,148,136,0.45); background:rgba(20,184,166,0.12); color:#0f766e; }',
      '.zls-reader-sel-bar[data-theme="light"] .zls-reader-sel-btn.is-frontier:hover { border-color:#0d9488; background:rgba(20,184,166,0.22); }',
      '.zls-reader-sel-bar[data-theme="light"] .zls-reader-sel-btn.is-chase { border:1px solid rgba(109,40,217,0.45); background:rgba(124,58,237,0.12); color:#5b21b6; }',
      '.zls-reader-sel-bar[data-theme="light"] .zls-reader-sel-btn.is-chase:hover { border-color:#7c3aed; background:rgba(124,58,237,0.22); }',
      '.zls-reader-sel-bar[data-theme="dark"] .zls-reader-sel-btn.is-frontier { border:1px solid rgba(45,212,191,0.5); background:rgba(20,184,166,0.2); color:#99f6e4; }',
      '.zls-reader-sel-bar[data-theme="dark"] .zls-reader-sel-btn.is-frontier:hover { border-color:#5eead4; background:rgba(20,184,166,0.32); color:#f0fdfa; }',
      '.zls-reader-sel-bar[data-theme="dark"] .zls-reader-sel-btn.is-chase { border:1px solid rgba(167,139,250,0.55); background:rgba(139,92,246,0.24); color:#ede9fe; }',
      '.zls-reader-sel-bar[data-theme="dark"] .zls-reader-sel-btn.is-chase:hover { border-color:#c4b5fd; background:rgba(139,92,246,0.38); color:#ffffff; }',
    ].join("\n");
    const host = doc.head || doc.documentElement;
    if (host && typeof host.appendChild === "function") host.appendChild(style);
  }

  function ensureReaderToolbarStyle(doc) {
    if (!doc || typeof doc.createElement !== "function") return;
    if (typeof doc.getElementById === "function" && doc.getElementById("zls-reader-toolbar-style")) return;
    const style = doc.createElement("style");
    style.id = "zls-reader-toolbar-style";
    style.textContent = [
      ".toolbar .section.zls-reader-toolbar-section, .zls-reader-toolbar-section { display:inline-flex; align-items:center; gap:3px; width:auto; flex:0 0 auto; }",
      ".zls-reader-uv-cluster { margin:0 3px; flex:0 0 auto; }",
      ".toolbar button.toolbar-button.zls-reader-toolbar-harvest-btn, button.toolbar-button.zls-reader-toolbar-harvest-btn, .zls-reader-toolbar-harvest-btn { appearance:none; box-sizing:border-box; margin:0 4px; display:inline-flex; align-items:center; justify-content:center; gap:4px; width:auto; min-width:max-content; max-width:none; height:24px; padding:0 8px; flex:0 0 auto; border-radius:5px; font-family:system-ui,-apple-system,sans-serif; font-size:11.2px; font-weight:700; line-height:1; cursor:pointer; white-space:nowrap; transition:background 110ms ease, border-color 110ms ease; }",
      '.toolbar button.toolbar-button.zls-reader-toolbar-harvest-btn[data-theme="light"], button.toolbar-button.zls-reader-toolbar-harvest-btn[data-theme="light"], .zls-reader-toolbar-harvest-btn[data-theme="light"] { border:1px solid rgba(13,148,136,0.46); background:rgba(20,184,166,0.11); color:#0f766e; }',
      '.toolbar button.toolbar-button.zls-reader-toolbar-harvest-btn[data-theme="light"]:hover, button.toolbar-button.zls-reader-toolbar-harvest-btn[data-theme="light"]:hover, .zls-reader-toolbar-harvest-btn[data-theme="light"]:hover { border-color:#0d9488; background:rgba(20,184,166,0.22); color:#115e59; }',
      '.toolbar button.toolbar-button.zls-reader-toolbar-harvest-btn[data-theme="dark"], button.toolbar-button.zls-reader-toolbar-harvest-btn[data-theme="dark"], .zls-reader-toolbar-harvest-btn[data-theme="dark"] { border:1px solid rgba(45,212,191,0.48); background:rgba(20,184,166,0.18); color:#99f6e4; }',
      '.toolbar button.toolbar-button.zls-reader-toolbar-harvest-btn[data-theme="dark"]:hover, button.toolbar-button.zls-reader-toolbar-harvest-btn[data-theme="dark"]:hover, .zls-reader-toolbar-harvest-btn[data-theme="dark"]:hover { border-color:#5eead4; background:rgba(20,184,166,0.3); color:#f0fdfa; }',
    ].join("\n");
    const host = doc.head || doc.documentElement;
    if (host && typeof host.appendChild === "function") host.appendChild(style);
  }

  function resolvePgzApi(win) {
    return (
      (win && (win.AporiaPipelineGuideZotero || win.AporiaPipelineGuide)) ||
      (root && (root.AporiaPipelineGuideZotero || root.AporiaPipelineGuide)) ||
      (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) ||
      (typeof Zotero !== "undefined" && (Zotero.AporiaPipelineGuideZotero || Zotero.AporiaPipelineGuide)) ||
      null
    );
  }

  function resolveGuideCoreApi(win) {
    const pgz = resolvePgzApi(win);
    if (pgz && typeof pgz.getCore === "function") {
      try {
        const c = pgz.getCore();
        if (c) return c;
      } catch (_) {}
    }
    return (
      (win && win.AporiaPipelineGuideCore) ||
      (root && root.AporiaPipelineGuideCore) ||
      (typeof AporiaPipelineGuideCore !== "undefined" && AporiaPipelineGuideCore) ||
      (typeof Zotero !== "undefined" && Zotero.AporiaPipelineGuideCore) ||
      null
    );
  }

  function resolveMainZoteroWindow(fallbackDoc) {
    try {
      if (typeof Zotero !== "undefined" && typeof Zotero.getMainWindow === "function") {
        const mw = Zotero.getMainWindow();
        if (mw) return mw;
      }
    } catch (_) {}
    return (fallbackDoc && fallbackDoc.defaultView) || null;
  }

  function resolveReaderTitleSync(reader) {
    if (!reader) return "";
    try {
      if (reader._aaReaderUvState && reader._aaReaderUvState.citingTitle) {
        return String(reader._aaReaderUvState.citingTitle);
      }
      if (reader.itemID && Zotero && Zotero.Items && typeof Zotero.Items.get === "function") {
        const att = Zotero.Items.get(reader.itemID);
        if (att) {
          if (att.parentID) {
            const parent = Zotero.Items.get(att.parentID);
            if (parent) {
              const pt = safeGetField(parent, "title");
              if (pt) return pt;
            }
          }
          const at = safeGetField(att, "title");
          if (at) return at;
        }
      }
    } catch (_) {}
    return String(reader._title || reader.title || "");
  }

  function ensureReaderUvState(reader) {
    if (!reader) return null;
    if (typeof reader._aaReaderUvEnabled !== "boolean") {
      reader._aaReaderUvEnabled = false;
    }
    if (!reader._aaReaderUvState || typeof reader._aaReaderUvState !== "object") {
      reader._aaReaderUvState = {
        mode: "",
        totalHits: 0,
        activeHitIdx: -1,
        hits: [],
        clusters: new Set(),
        unsubLens: null,
        domCleanups: [],
        scrollTimer: null,
        citingTitle: resolveReaderTitleSync(reader),
      };
    }
    _trackedUvReaders.add(reader);
    return reader._aaReaderUvState;
  }

  function ensureReaderUvStyle(doc) {
    if (!doc || typeof doc.createElement !== "function") return;
    if (typeof doc.getElementById === "function" && doc.getElementById("zls-reader-uv-style")) return;
    const style = doc.createElement("style");
    style.id = "zls-reader-uv-style";
    style.textContent = [
      'html.is-zls-pdf-uv-on .canvasWrapper canvas, html[data-zls-pdf-uv="on"] .canvasWrapper canvas { opacity:var(--aa-uv-canvas-opacity, 0.76); transition:opacity 140ms ease; }',
      ".zls-pdf-uv-layer { position:absolute; inset:0; pointer-events:none; overflow:hidden; z-index:4; }",
      ".zls-pdf-uv-filament { position:absolute; height:1.5px; border-radius:999px; pointer-events:none; opacity:0.94; }",
      ".zls-pdf-uv-filament.is-uv-query { background:var(--aa-uv-query, #38bdf8); box-shadow:0 0 6px var(--aa-uv-query-glow, rgba(56,189,248,0.62)), 0 -3px 8px var(--aa-uv-query-bg, rgba(56,189,248,0.22)); }",
      ".zls-pdf-uv-filament.is-uv-study { background:var(--aa-uv-study, #c084fc); box-shadow:0 0 6px var(--aa-uv-study-glow, rgba(192,132,252,0.62)), 0 -3px 8px var(--aa-uv-study-bg, rgba(192,132,252,0.22)); }",
      ".zls-pdf-uv-filament.is-uv-methods { background:var(--aa-uv-methods, #fbbf24); box-shadow:0 0 6px var(--aa-uv-methods-glow, rgba(251,191,36,0.62)), 0 -3px 8px var(--aa-uv-methods-bg, rgba(251,191,36,0.22)); }",
      ".zls-pdf-uv-filament.is-uv-imrad { background:var(--aa-uv-imrad, #34d399); box-shadow:0 0 6px var(--aa-uv-imrad-glow, rgba(52,211,153,0.62)), 0 -3px 8px var(--aa-uv-imrad-bg, rgba(52,211,153,0.22)); }",
      ".zls-pdf-uv-filament.is-active-hit { height:2.5px; opacity:1; outline:1.5px solid rgba(250,204,21,0.88); outline-offset:2px; }",
      ".zls-pdf-uv-tick-rail { position:fixed; top:38px; right:12px; bottom:10px; width:6px; border-radius:999px; background:rgba(15,23,42,0.16); z-index:35; pointer-events:auto; }",
      ".zls-pdf-uv-tick { appearance:none; box-sizing:border-box; position:absolute; left:0; width:6px; height:4px; margin:-2px 0 0 0; padding:0; border:0; border-radius:999px; cursor:pointer; opacity:0.88; }",
      ".zls-pdf-uv-tick.is-uv-query { background:var(--aa-uv-query, #38bdf8); }",
      ".zls-pdf-uv-tick.is-uv-study { background:var(--aa-uv-study, #c084fc); }",
      ".zls-pdf-uv-tick.is-uv-methods { background:var(--aa-uv-methods, #fbbf24); }",
      ".zls-pdf-uv-tick.is-uv-imrad { background:var(--aa-uv-imrad, #34d399); }",
      ".zls-pdf-uv-tick.is-active-hit { left:-1px; width:8px; height:6px; opacity:1; outline:1px solid rgba(250,204,21,0.92); }",
      "::highlight(aa-uv-query) { background-color:var(--aa-uv-query-bg, rgba(56,189,248,0.24)); color:inherit; }",
      "::highlight(aa-uv-study) { background-color:var(--aa-uv-study-bg, rgba(192,132,252,0.24)); color:inherit; }",
      "::highlight(aa-uv-methods) { background-color:var(--aa-uv-methods-bg, rgba(251,191,36,0.24)); color:inherit; }",
      "::highlight(aa-uv-imrad) { background-color:var(--aa-uv-imrad-bg, rgba(52,211,153,0.24)); color:inherit; }",
      "::highlight(aa-uv-active-hit) { background-color:rgba(250,204,21,0.42); color:inherit; }",
    ].join("\n");
    const host = doc.head || doc.documentElement;
    if (host && typeof host.appendChild === "function") host.appendChild(style);
  }

  function collectAllReaderDocs(reader) {
    const out = [];
    const pushUnique = (d) => {
      if (d && !out.includes(d)) out.push(d);
    };
    if (!reader) return out;
    const outerDoc = reader._iframeWindow && reader._iframeWindow.document;
    const pv = reader._internalReader && reader._internalReader._primaryView;
    const pvDoc = pv && pv._iframeWindow && pv._iframeWindow.document;
    pushUnique(pvDoc);
    pushUnique(outerDoc);
    for (let i = 0; i < out.length; i++) {
      const base = out[i];
      if (!base || typeof base.querySelectorAll !== "function") continue;
      try {
        const frames = base.querySelectorAll("iframe");
        for (let fi = 0; fi < frames.length; fi++) {
          const fr = frames[fi];
          const cd = (fr && fr.contentDocument) || (fr && fr.contentWindow && fr.contentWindow.document) || null;
          pushUnique(cd);
        }
      } catch (_) {}
    }
    return out;
  }

  function resolveReaderContentTargets(reader) {
    const pv = reader && reader._internalReader && reader._internalReader._primaryView;
    const rType = String((reader && (reader._type || reader.type)) || (pv && (pv._type || pv.type)) || "").toLowerCase();
    const allDocs = collectAllReaderDocs(reader);
    if (rType !== "epub" && rType !== "snapshot") {
      for (let i = 0; i < allDocs.length; i++) {
        const d = allDocs[i];
        if (!d || typeof d.querySelector !== "function") continue;
        const win = d.defaultView || (pv && pv._iframeWindow) || (reader && reader._iframeWindow) || null;
        if (
          d.querySelector(".page") ||
          d.querySelector(".pdfViewer") ||
          d.querySelector("#viewerContainer") ||
          (win && win.PDFViewerApplication)
        ) {
          return { kind: "pdf", doc: d, win };
        }
      }
      if (rType === "pdf" && allDocs[0]) {
        return {
          kind: "pdf",
          doc: allDocs[0],
          win: allDocs[0].defaultView || (pv && pv._iframeWindow) || (reader && reader._iframeWindow) || null,
        };
      }
    }
    const outerDoc = reader && reader._iframeWindow && reader._iframeWindow.document;
    const contentDocs = allDocs.filter((d) => {
      if (!d) return false;
      if (allDocs.length > 1 && d === outerDoc && typeof d.querySelector === "function" && d.querySelector(".toolbar")) {
        return false;
      }
      return Boolean(d.body || d.documentElement);
    });
    return { kind: "dom", docs: contentDocs.length ? contentDocs : allDocs };
  }

  function collectTextLayerEntries(pdfDoc, textLayer) {
    const entries = [];
    if (!pdfDoc || !textLayer) return entries;
    if (typeof pdfDoc.createTreeWalker === "function") {
      try {
        const walker = pdfDoc.createTreeWalker(textLayer, 4);
        let n;
        while ((n = walker.nextNode())) {
          const val = n && n.nodeValue;
          if (val && val.trim().length >= 2) {
            entries.push({ node: n, text: val });
          }
        }
      } catch (_) {}
    }
    if (entries.length === 0) {
      const spans = typeof textLayer.querySelectorAll === "function"
        ? textLayer.querySelectorAll("span")
        : (textLayer.children || []);
      for (let i = 0; i < spans.length; i++) {
        const sp = spans[i];
        if (!sp) continue;
        const cNodes = Array.isArray(sp.childNodes) ? sp.childNodes : [];
        let pushedTextChild = false;
        for (let ci = 0; ci < cNodes.length; ci++) {
          const cn = cNodes[ci];
          if (cn && cn.nodeType === 3 && cn.nodeValue && cn.nodeValue.trim().length >= 2) {
            entries.push({ node: cn, text: cn.nodeValue });
            pushedTextChild = true;
          }
        }
        if (!pushedTextChild && (!sp.children || sp.children.length === 0)) {
          const txt = String(sp.textContent || "");
          if (txt.trim().length >= 2) {
            entries.push({ node: sp, text: txt });
          }
        }
      }
    }
    return entries;
  }

  function collectReaderSampleText(reader) {
    const target = resolveReaderContentTargets(reader);
    const chunks = [];
    let totalLen = 0;
    if (target.kind === "pdf" && target.doc && typeof target.doc.querySelectorAll === "function") {
      const layers = target.doc.querySelectorAll(".page .textLayer");
      for (let i = 0; i < layers.length && totalLen < 18000; i++) {
        const t = String(layers[i].textContent || "").trim();
        if (t) {
          chunks.push(t);
          totalLen += t.length;
        }
      }
    } else if (target.docs) {
      for (let i = 0; i < target.docs.length && totalLen < 18000; i++) {
        const rootEl = target.docs[i] && (target.docs[i].body || target.docs[i].documentElement);
        const t = String((rootEl && rootEl.textContent) || "").trim();
        if (t) {
          chunks.push(t);
          totalLen += t.length;
        }
      }
    }
    return chunks.join("\n").slice(0, 18000);
  }

  function clearReaderDomCleanups(st) {
    if (!st) return;
    if (st.scrollTimer != null) {
      try { clearTimeout(st.scrollTimer); } catch (_) {}
      st.scrollTimer = null;
    }
    while (st.domCleanups && st.domCleanups.length) {
      const fn = st.domCleanups.pop();
      try { fn(); } catch (_) {}
    }
  }

  function clearPdfUvArtifactsInDoc(d) {
    if (!d) return;
    const de = d.documentElement;
    if (de) {
      try { de.classList?.remove?.("is-zls-pdf-uv-on"); } catch (_) {}
      try { de.removeAttribute?.("data-zls-pdf-uv"); } catch (_) {}
    }
    if (typeof d.querySelectorAll === "function") {
      const nodes = d.querySelectorAll(".zls-pdf-uv-layer, .zls-pdf-uv-filament, .zls-pdf-uv-tick-rail");
      for (let i = 0; i < nodes.length; i++) {
        try { nodes[i].remove(); } catch (_) {
          try { if (nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]); } catch (__) {}
        }
      }
    }
  }

  function syncReaderUvClusters(reader) {
    const st = reader && reader._aaReaderUvState;
    if (!st || !st.clusters) return;
    for (const cl of Array.from(st.clusters)) {
      if (!cl || cl.isConnected === false) {
        st.clusters.delete(cl);
        continue;
      }
      try { cl.syncUvCluster?.(); } catch (_) {}
    }
  }

  function paintActiveReaderUvHit(reader) {
    const st = reader && reader._aaReaderUvState;
    if (!st) return;
    if (st.mode === "pdf") {
      const target = resolveReaderContentTargets(reader);
      const d = target.doc;
      for (let i = 0; i < st.hits.length; i++) {
        const h = st.hits[i];
        if (h && h.filamentEl && h.filamentEl.classList) {
          h.filamentEl.classList.toggle("is-active-hit", i === st.activeHitIdx);
        }
      }
      if (d && typeof d.querySelectorAll === "function") {
        const ticks = d.querySelectorAll(".zls-pdf-uv-tick");
        for (let ti = 0; ti < ticks.length; ti++) {
          const tk = ticks[ti];
          const idx = Number(typeof tk.getAttribute === "function" ? tk.getAttribute("data-uv-hit-index") : -1);
          tk.classList?.toggle?.("is-active-hit", idx === st.activeHitIdx);
        }
      }
    } else if (st.mode === "dom") {
      for (let i = 0; i < st.hits.length; i++) {
        const h = st.hits[i];
        const fWin = h && h.doc && h.doc.defaultView;
        if (fWin && fWin.CSS && fWin.CSS.highlights) {
          fWin.CSS.highlights.delete("aa-uv-active-hit");
        }
      }
      const active = st.hits[st.activeHitIdx];
      if (active && active.range && active.doc) {
        const fWin = active.doc.defaultView;
        if (fWin && fWin.CSS && fWin.CSS.highlights && typeof fWin.Highlight === "function") {
          try {
            fWin.CSS.highlights.set("aa-uv-active-hit", new fWin.Highlight(active.range));
          } catch (_) {}
        }
      }
    }
  }

  function jumpToReaderUvHit(reader, targetIndex) {
    const st = ensureReaderUvState(reader);
    if (!st || !st.hits.length) return null;
    const n = st.hits.length;
    const idx = ((Number(targetIndex) % n) + n) % n;
    st.activeHitIdx = idx;
    paintActiveReaderUvHit(reader);
    const hit = st.hits[idx];
    if (!hit) return null;
    if (st.mode === "pdf") {
      const target = resolveReaderContentTargets(reader);
      const pdfViewer = target.win && target.win.PDFViewerApplication && target.win.PDFViewerApplication.pdfViewer;
      if (pdfViewer && hit.pageNum > 0) {
        try {
          if (typeof pdfViewer.scrollPageIntoView === "function" && (!hit.filamentEl || hit.filamentEl.isConnected === false)) {
            pdfViewer.scrollPageIntoView({ pageNumber: hit.pageNum });
          } else if (pdfViewer.currentPageNumber !== hit.pageNum && (!hit.filamentEl || hit.filamentEl.isConnected === false)) {
            pdfViewer.currentPageNumber = hit.pageNum;
          }
        } catch (_) {}
      }
      try {
        if (hit.filamentEl && typeof hit.filamentEl.scrollIntoView === "function") {
          hit.filamentEl.scrollIntoView({ block: "center", behavior: "smooth" });
        } else if (hit.pageEl && typeof hit.pageEl.scrollIntoView === "function") {
          hit.pageEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      } catch (_) {}
    } else if (st.mode === "dom" && hit.range) {
      try {
        const el = hit.range.startContainer && (hit.range.startContainer.parentElement || hit.range.startContainer);
        if (el && typeof el.scrollIntoView === "function") {
          el.scrollIntoView({ block: "center", behavior: "smooth" });
        }
      } catch (_) {}
    }
    return hit;
  }

  function stepReaderUvHit(reader, delta) {
    const st = ensureReaderUvState(reader);
    if (!st || !st.hits.length) {
      if (st) st.activeHitIdx = -1;
      return null;
    }
    const step = Number(delta) < 0 ? -1 : 1;
    const nextIdx = st.activeHitIdx < 0
      ? (step > 0 ? 0 : st.hits.length - 1)
      : st.activeHitIdx + step;
    return jumpToReaderUvHit(reader, nextIdx);
  }

  function bindPdfReaderScrollWatch(reader, pdfDoc, pdfWin) {
    const st = ensureReaderUvState(reader);
    if (!st || !pdfDoc || (st.domCleanups && st.domCleanups.length > 0)) return;
    const scheduleRepaint = () => {
      if (!reader || !reader._aaReaderUvEnabled) return;
      if (st.scrollTimer != null) {
        try { clearTimeout(st.scrollTimer); } catch (_) {}
      }
      st.scrollTimer = setTimeout(() => {
        st.scrollTimer = null;
        if (reader && reader._aaReaderUvEnabled) {
          syncReaderUvRendering(reader);
        }
      }, 120);
    };
    const evtTarget = pdfWin || pdfDoc;
    if (evtTarget && typeof evtTarget.addEventListener === "function") {
      evtTarget.addEventListener("textlayerrendered", scheduleRepaint, true);
      st.domCleanups.push(() => {
        try { evtTarget.removeEventListener("textlayerrendered", scheduleRepaint, true); } catch (_) {}
      });
    }
    const vc = typeof pdfDoc.getElementById === "function" ? pdfDoc.getElementById("viewerContainer") : null;
    if (vc && typeof vc.addEventListener === "function") {
      vc.addEventListener("scroll", scheduleRepaint, { passive: true });
      st.domCleanups.push(() => {
        try { vc.removeEventListener("scroll", scheduleRepaint); } catch (_) {}
      });
    }
  }

  function syncReaderUvRendering(reader) {
    if (!reader || reader._isTabClosed) return { mode: "", totalHits: 0 };
    const st = ensureReaderUvState(reader);
    const mainWin = resolveMainZoteroWindow();
    const pgz = resolvePgzApi(mainWin);
    const guideCore = resolveGuideCoreApi(mainWin);
    const enabled = Boolean(reader._aaReaderUvEnabled);
    const docTitle = st.citingTitle || resolveReaderTitleSync(reader);
    st.citingTitle = docTitle;

    if (enabled && !st.unsubLens && pgz && typeof pgz.subscribeZoteroUvLens === "function") {
      st.unsubLens = pgz.subscribeZoteroUvLens(mainWin, () => {
        if (reader._isTabClosed) return;
        if (reader._aaReaderUvEnabled) {
          syncReaderUvRendering(reader);
        } else {
          syncReaderUvClusters(reader);
        }
      });
    }

    const target = resolveReaderContentTargets(reader);
    if (target.kind === "pdf" && target.doc) {
      st.mode = "pdf";
      const pdfDoc = target.doc;
      const pdfWin = target.win;
      const isLight = detectReaderDocTheme(pdfDoc) === "light";
      ensureReaderUvStyle(pdfDoc);
      if (pgz && typeof pgz.applyZoteroUvLensCssVars === "function" && pdfDoc.documentElement) {
        pgz.applyZoteroUvLensCssVars(pdfDoc.documentElement, mainWin, isLight);
      }
      clearPdfUvArtifactsInDoc(pdfDoc);

      if (!enabled || !pgz || !guideCore || typeof pdfDoc.createRange !== "function") {
        clearReaderDomCleanups(st);
        st.hits = [];
        st.totalHits = 0;
        st.activeHitIdx = -1;
        syncReaderUvClusters(reader);
        return { mode: "pdf", totalHits: 0 };
      }

      if (pdfDoc.documentElement) {
        try { pdfDoc.documentElement.classList?.add?.("is-zls-pdf-uv-on"); } catch (_) {}
        try { pdfDoc.documentElement.setAttribute?.("data-zls-pdf-uv", "on"); } catch (_) {}
      }

      const lensState = pgz.getZoteroUvLensStore(mainWin).state;
      const studyCtx = typeof pgz.resolveZoteroActiveStudyUvContext === "function"
        ? pgz.resolveZoteroActiveStudyUvContext(mainWin)
        : { studyObjectives: [], codebookCodes: [] };
      const extracted = guideCore.extractSuiteUvSkimTerms({
        documentTitle: docTitle,
        customTerms: lensState.customTerms,
        studyObjectives: studyCtx.studyObjectives,
        codebookCodes: studyCtx.codebookCodes,
        dismissedAutoIds: lensState.dismissedAutoIds,
        mutedTermIds: lensState.mutedTermIds,
        termEdits: lensState.termEdits,
      });

      const pages = typeof pdfDoc.querySelectorAll === "function" ? Array.from(pdfDoc.querySelectorAll(".page")) : [];
      const totalPages = Math.max(
        1,
        pages.length,
        Number(pdfWin && pdfWin.PDFViewerApplication && pdfWin.PDFViewerApplication.pagesCount) || 0
      );
      const hits = [];

      for (let pi = 0; pi < pages.length; pi++) {
        const pageEl = pages[pi];
        if (!pageEl || typeof pageEl.querySelector !== "function") continue;
        const textLayer = pageEl.querySelector(".textLayer");
        if (!textLayer) continue;
        const pageAttr = typeof pageEl.getAttribute === "function" ? pageEl.getAttribute("data-page-number") : "";
        const pageNum = Math.max(1, Number(pageAttr) || (pi + 1));
        const pageRect = typeof pageEl.getBoundingClientRect === "function"
          ? pageEl.getBoundingClientRect()
          : { left: 0, top: 0, width: 612, height: 792 };
        const pageH = Math.max(1, Number(pageRect.height) || 792);
        const entries = collectTextLayerEntries(pdfDoc, textLayer);
        let pageLayer = null;

        for (let ei = 0; ei < entries.length; ei++) {
          const entry = entries[ei];
          const segRes = guideCore.segmentTextForUvSkim(entry.text, {
            uvEnabled: true,
            channels: lensState.channels,
            terms: extracted.terms,
            mode: "prose",
          });
          const matches = Array.isArray(segRes.matches) ? segRes.matches : [];
          for (let mi = 0; mi < matches.length; mi++) {
            const m = matches[mi];
            try {
              const rng = pdfDoc.createRange();
              rng.setStart(entry.node, m.start);
              rng.setEnd(entry.node, m.end);
              const rawRects = typeof rng.getClientRects === "function" ? rng.getClientRects() : [];
              const rects = Array.from(rawRects || []);
              for (let ri = 0; ri < rects.length; ri++) {
                const rc = rects[ri];
                if (!rc) continue;
                const w = Number(rc.width) || Math.max(0, (Number(rc.right) || 0) - (Number(rc.left) || 0));
                const h = Number(rc.height) || Math.max(0, (Number(rc.bottom) || 0) - (Number(rc.top) || 0));
                if (w <= 0.5 && h <= 0.5) continue;
                const relLeft = (Number(rc.left) || 0) - (Number(pageRect.left) || 0);
                const bottomEdge = rc.bottom != null ? Number(rc.bottom) : ((Number(rc.top) || 0) + h);
                const relTop = bottomEdge - (Number(pageRect.top) || 0) - 1.5;

                if (!pageLayer) {
                  pageLayer = pdfDoc.createElement("div");
                  pageLayer.className = "zls-pdf-uv-layer";
                }
                const fil = pdfDoc.createElement("div");
                fil.className = "zls-pdf-uv-filament is-uv-" + m.kind;
                fil.style.left = Math.max(0, Math.round(relLeft * 10) / 10) + "px";
                fil.style.top = Math.max(0, Math.round(relTop * 10) / 10) + "px";
                fil.style.width = Math.max(2, Math.round(w * 10) / 10) + "px";
                if (typeof fil.setAttribute === "function") {
                  fil.setAttribute("data-uv-channel", m.kind);
                  fil.setAttribute("data-uv-page", String(pageNum));
                  if (m.termId) fil.setAttribute("data-uv-term-id", String(m.termId));
                }
                pageLayer.appendChild(fil);

                const withinPage = Math.max(0, Math.min(1, relTop / pageH));
                const topRatio = ((pageNum - 1) + withinPage) / totalPages;
                hits.push({
                  kind: m.kind,
                  termId: m.termId || "",
                  matchedText: entry.text.slice(m.start, m.end),
                  pageNum,
                  pageEl,
                  filamentEl: fil,
                  topRatio,
                });
              }
            } catch (_) {}
          }
        }
        if (pageLayer && typeof pageEl.appendChild === "function") {
          pageEl.appendChild(pageLayer);
        }
      }

      st.hits = hits;
      st.totalHits = hits.length;
      if (st.activeHitIdx >= hits.length) {
        st.activeHitIdx = hits.length ? 0 : -1;
      }

      if (hits.length > 0) {
        const rail = pdfDoc.createElement("div");
        rail.className = "zls-pdf-uv-tick-rail";
        if (typeof rail.setAttribute === "function") {
          rail.setAttribute("role", "navigation");
          rail.setAttribute("aria-label", "UV Skim page hit track");
        }
        const seenSlots = new Set();
        for (let hi = 0; hi < hits.length; hi++) {
          const hit = hits[hi];
          const slotKey = hit.kind + ":" + Math.round(hit.topRatio * 200);
          if (hits.length > 64 && seenSlots.has(slotKey) && hi !== st.activeHitIdx) continue;
          seenSlots.add(slotKey);
          const tick = pdfDoc.createElement("button");
          tick.type = "button";
          tick.className = "zls-pdf-uv-tick is-uv-" + hit.kind + (hi === st.activeHitIdx ? " is-active-hit" : "");
          const pct = Math.max(1, Math.min(99, Math.round(hit.topRatio * 1000) / 10));
          tick.style.top = pct + "%";
          tick.title = "Page " + hit.pageNum + " · " + hit.kind.toUpperCase() + (hit.matchedText ? " — " + hit.matchedText : "");
          if (typeof tick.setAttribute === "function") {
            tick.setAttribute("data-uv-page", String(hit.pageNum));
            tick.setAttribute("data-uv-hit-index", String(hi));
          }
          const capturedIdx = hi;
          tick.addEventListener("click", (ev) => {
            if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
            if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
            jumpToReaderUvHit(reader, capturedIdx);
          });
          rail.appendChild(tick);
        }
        const railHost = pdfDoc.body || pdfDoc.documentElement;
        if (railHost && typeof railHost.appendChild === "function") {
          railHost.appendChild(rail);
        }
      }

      if (st.activeHitIdx >= 0) {
        paintActiveReaderUvHit(reader);
      }
      bindPdfReaderScrollWatch(reader, pdfDoc, pdfWin);
      syncReaderUvClusters(reader);
      return { mode: "pdf", totalHits: st.totalHits };
    }

    st.mode = "dom";
    clearReaderDomCleanups(st);
    const domHits = [];
    const docs = target.docs || [];
    for (let di = 0; di < docs.length; di++) {
      const cDoc = docs[di];
      const rootEl = cDoc && (cDoc.body || cDoc.documentElement);
      if (!cDoc || !rootEl) continue;
      ensureReaderUvStyle(cDoc);
      const isLight = detectReaderDocTheme(cDoc) === "light";
      if (pgz && typeof pgz.applyZoteroCssHighlightsUvSkim === "function") {
        const res = pgz.applyZoteroCssHighlightsUvSkim(cDoc, rootEl, mainWin, {
          enabled,
          isLight,
          documentTitle: docTitle,
          mode: "prose",
        });
        if (enabled && res && Array.isArray(res.ranges)) {
          for (let ri = 0; ri < res.ranges.length; ri++) {
            domHits.push({ doc: cDoc, range: res.ranges[ri] });
          }
        }
      }
      if (!enabled) {
        const fWin = cDoc.defaultView;
        if (fWin && fWin.CSS && fWin.CSS.highlights) {
          fWin.CSS.highlights.delete("aa-uv-active-hit");
        }
      }
    }
    st.hits = domHits;
    st.totalHits = domHits.length;
    if (!enabled || st.activeHitIdx >= domHits.length) {
      st.activeHitIdx = -1;
    }
    if (enabled && st.activeHitIdx >= 0) {
      paintActiveReaderUvHit(reader);
    }
    syncReaderUvClusters(reader);
    return { mode: "dom", totalHits: st.totalHits };
  }

  function setReaderUvEnabled(reader, nextEnabled) {
    if (!reader) return false;
    const st = ensureReaderUvState(reader);
    reader._aaReaderUvEnabled = Boolean(nextEnabled);
    if (reader._aaReaderUvEnabled && !st.citingTitle) {
      resolveReaderCitingMeta(reader).then((meta) => {
        if (meta && meta.citingTitle && st && !st.citingTitle) {
          st.citingTitle = meta.citingTitle;
          if (reader._aaReaderUvEnabled) syncReaderUvRendering(reader);
        }
      }).catch(() => {});
    }
    syncReaderUvRendering(reader);
    return reader._aaReaderUvEnabled;
  }

  function mountReaderUvToolbarControl(doc, hostEl, reader, beforeNode) {
    if (!doc || !hostEl || !reader) return null;
    const mainWin = resolveMainZoteroWindow(doc);
    const pgz = resolvePgzApi(mainWin);
    if (!pgz || typeof pgz.createZoteroUvToolbarControl !== "function") return null;
    if (typeof doc.querySelector === "function") {
      const existingCluster = doc.querySelector(".zls-reader-uv-cluster");
      if (existingCluster) {
        try { existingCluster.syncUvCluster?.(); } catch (_) {}
        return existingCluster;
      }
    }
    const st = ensureReaderUvState(reader);
    const cluster = pgz.createZoteroUvToolbarControl(doc, hostEl, {
      win: mainWin,
      extraClass: "zls-reader-uv-cluster",
      mode: "prose",
      popoverTitle: "READER UV SKIM · WORD LENS & COLORS",
      getEnabled: () => Boolean(reader._aaReaderUvEnabled),
      setEnabled: (v) => { setReaderUvEnabled(reader, v); },
      getHitCount: () => Number((reader._aaReaderUvState && reader._aaReaderUvState.totalHits) || 0),
      onToggled: () => { syncReaderUvClusters(reader); },
      onLensChanged: () => {
        if (reader._aaReaderUvEnabled) syncReaderUvRendering(reader);
        else syncReaderUvClusters(reader);
      },
      onNavigateHit: (delta) => {
        if (!reader._aaReaderUvEnabled) setReaderUvEnabled(reader, true);
        stepReaderUvHit(reader, delta);
      },
      getNavStatus: () => {
        const curSt = reader._aaReaderUvState;
        if (!curSt || !curSt.totalHits) return null;
        return {
          current: curSt.activeHitIdx >= 0 ? curSt.activeHitIdx + 1 : 0,
          total: curSt.totalHits,
        };
      },
      getSampleText: () => collectReaderSampleText(reader),
      getContext: () => ({ documentTitle: (reader._aaReaderUvState && reader._aaReaderUvState.citingTitle) || resolveReaderTitleSync(reader) }),
    });
    if (cluster) {
      if (beforeNode && beforeNode.parentNode === hostEl && typeof hostEl.insertBefore === "function") {
        hostEl.insertBefore(cluster, beforeNode);
      }
      st.clusters.add(cluster);
    }
    return cluster;
  }

  function cleanupSingleReaderUv(reader) {
    if (!reader) return;
    const st = reader._aaReaderUvState;
    reader._aaReaderUvEnabled = false;
    if (st) {
      clearReaderDomCleanups(st);
      if (typeof st.unsubLens === "function") {
        try { st.unsubLens(); } catch (_) {}
        st.unsubLens = null;
      }
      if (st.clusters) {
        for (const cl of Array.from(st.clusters)) {
          try { cl.closeUvPopover?.(); } catch (_) {}
          try { cl.remove?.(); } catch (_) {
            try { if (cl.parentNode) cl.parentNode.removeChild(cl); } catch (__) {}
          }
        }
        st.clusters.clear();
      }
      st.hits = [];
      st.totalHits = 0;
      st.activeHitIdx = -1;
    }
    const docs = collectAllReaderDocs(reader);
    const hlNames = ["aa-uv-query", "aa-uv-study", "aa-uv-methods", "aa-uv-imrad", "aa-uv-active-hit"];
    for (let di = 0; di < docs.length; di++) {
      const d = docs[di];
      if (!d) continue;
      clearPdfUvArtifactsInDoc(d);
      const rootEl = d.body || d.documentElement;
      if (rootEl && rootEl.classList) {
        try { rootEl.classList.remove("is-aa-uv-skim-on"); } catch (_) {}
      }
      const fWin = d.defaultView;
      if (fWin && fWin.CSS && fWin.CSS.highlights) {
        for (let hi = 0; hi < hlNames.length; hi++) {
          try { fWin.CSS.highlights.delete(hlNames[hi]); } catch (_) {}
        }
      }
      if (typeof d.querySelectorAll === "function") {
        const els = d.querySelectorAll(".zls-reader-uv-cluster, .aa-zuv-popover");
        for (let ei = 0; ei < els.length; ei++) {
          try { els[ei].remove(); } catch (_) {
            try { if (els[ei].parentNode) els[ei].parentNode.removeChild(els[ei]); } catch (__) {}
          }
        }
      }
      if (typeof d.getElementById === "function") {
        try { d.getElementById("zls-reader-uv-style")?.remove?.(); } catch (_) {}
      }
    }
  }

  function cleanupAllReadersUv() {
    const pool = new Set(_trackedUvReaders);
    const liveReaders = (Zotero.Reader && Array.isArray(Zotero.Reader._readers)) ? Zotero.Reader._readers : [];
    for (let i = 0; i < liveReaders.length; i++) {
      if (liveReaders[i]) pool.add(liveReaders[i]);
    }
    for (const rdr of pool) {
      cleanupSingleReaderUv(rdr);
    }
    _trackedUvReaders.clear();
  }

  async function launchReaderWholePdfHarvest(reader) {
    const meta = await resolveReaderCitingMeta(reader);
    if (!meta.harvestTargetID) return;
    openWindow("My Library", meta.collectionID, {
      tab: "chaser",
      autoHarvestItemID: meta.harvestTargetID,
      citingItemID: meta.citingItemID || null,
      citingItemKey: meta.citingItemKey || "",
      citingTitle: meta.citingTitle || "",
    });
  }

  function createReaderToolbarHarvestButton(doc, reader) {
    ensureReaderToolbarStyle(doc);
    const theme = detectReaderDocTheme(doc);
    const tip = "Harvest all references and citations from this PDF into Library Sentinel → Citation & Bibliography Chaser, flagging items already in your Zotero library";
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "toolbarButton toolbar-button zls-reader-toolbar-harvest-btn";
    if (typeof btn.setAttribute === "function") {
      btn.setAttribute("data-theme", theme);
      btn.setAttribute("aria-label", tip);
    }
    btn.title = tip;
    btn.textContent = "📚 Harvest Refs";
    btn.addEventListener("click", (ev) => {
      if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
      void launchReaderWholePdfHarvest(reader);
    });
    return btn;
  }

  function mountHarvestButtonInStaticReaderToolbar(reader, docOverride) {
    try {
      if (!reader || !reader.itemID || reader._isTabClosed) return false;
      const docs = [];
      if (docOverride) docs.push(docOverride);
      if (reader._iframeWindow && reader._iframeWindow.document) docs.push(reader._iframeWindow.document);
      if (reader._internalReader?._primaryView?._iframeWindow?.document) {
        docs.push(reader._internalReader._primaryView._iframeWindow.document);
      }
      for (let i = 0; i < docs.length; i++) {
        const d = docs[i];
        if (!d || typeof d.querySelector !== "function") continue;
        const existing = d.querySelector(".zls-reader-toolbar-harvest-btn");
        if (existing) {
          if (typeof existing.setAttribute === "function") {
            existing.setAttribute("data-theme", detectReaderDocTheme(d));
          }
          if (existing.parentNode) {
            mountReaderUvToolbarControl(d, existing.parentNode, reader, existing.nextSibling || null);
          }
          if (reader._aaReaderUvEnabled) syncReaderUvRendering(reader);
          else syncReaderUvClusters(reader);
          return true;
        }
        const viewerRight =
          (typeof d.getElementById === "function" && d.getElementById("toolbarViewerRight")) ||
          d.querySelector("#toolbarViewerRight, .toolbarViewerRight");
        if (viewerRight && typeof viewerRight.appendChild === "function") {
          const btn = createReaderToolbarHarvestButton(d, reader);
          const secToggle =
            (typeof d.getElementById === "function" && d.getElementById("secondaryToolbarToggle")) ||
            d.querySelector("#secondaryToolbarToggle");
          if (secToggle && secToggle.parentNode === viewerRight && typeof viewerRight.insertBefore === "function") {
            viewerRight.insertBefore(btn, secToggle);
            mountReaderUvToolbarControl(d, viewerRight, reader, secToggle);
          } else if (viewerRight.firstChild && typeof viewerRight.insertBefore === "function") {
            const first = viewerRight.firstChild;
            viewerRight.insertBefore(btn, first);
            mountReaderUvToolbarControl(d, viewerRight, reader, first);
          } else {
            viewerRight.appendChild(btn);
            mountReaderUvToolbarControl(d, viewerRight, reader, null);
          }
          return true;
        }
        const customSlot = d.querySelector(".toolbar .end .custom-sections");
        if (customSlot && typeof customSlot.appendChild === "function") {
          const sec = d.createElement("div");
          sec.className = "section zls-reader-toolbar-section";
          sec.appendChild(createReaderToolbarHarvestButton(d, reader));
          mountReaderUvToolbarControl(d, sec, reader, null);
          customSlot.appendChild(sec);
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  function syncOpenReadersToolbarButtons() {
    try {
      const readers = (Zotero.Reader && Array.isArray(Zotero.Reader._readers)) ? Zotero.Reader._readers : [];
      for (let i = 0; i < readers.length; i++) {
        const rdr = readers[i];
        if (!rdr || rdr._isTabClosed) continue;
        if (!mountHarvestButtonInStaticReaderToolbar(rdr)) {
          if (rdr.initializedPromise && typeof rdr.initializedPromise.then === "function") {
            rdr.initializedPromise.then(() => { mountHarvestButtonInStaticReaderToolbar(rdr); }).catch(() => {});
          }
        }
      }
    } catch (_) {}
  }

  function bindMainWindowReaderTabWatch(win) {
    try {
      if (!win || !win.document) return;
      const onTabEvt = () => { syncOpenReadersToolbarButtons(); };
      win.document.addEventListener("TabSelect", onTabEvt, false);
      const pgZot =
        (typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) ||
        (typeof Zotero !== "undefined" && Zotero.AporiaPipelineGuideZotero) ||
        null;
      const unbindTheme =
        pgZot && typeof pgZot.bindZoteroThemeWatcher === "function"
          ? pgZot.bindZoteroThemeWatcher(win.document, () => syncOpenReadersToolbarButtons(), win.document.documentElement, { persistent: true })
          : null;
      _readerTabSelectCleanups.push(() => {
        try { win.document.removeEventListener("TabSelect", onTabEvt, false); } catch (_) {}
        try { if (typeof unbindTheme === "function") unbindTheme(); } catch (_) {}
      });
    } catch (_) {}
  }

  function registerReaderMenu() {
    if (!Zotero.Reader || typeof Zotero.Reader.registerEventListener !== "function") return;
    const ownerPluginID = typeof addonID === "string" ? addonID : PLUGIN_ID;
    if (!_readerMenuHandler) {
      _readerMenuHandler = (event) => {
        try {
          const { reader, params, append } = event || {};
          if (typeof append !== "function") return;
          const selected = params && typeof params.text === "string" ? params.text.trim() : "";
          const hasReaderItem = Boolean(reader && reader.itemID);
          // Zero-selection right-click inside PDF Reader -> 1-click Whole-PDF Reference Harvest
          if (!selected) {
            if (hasReaderItem) {
              append({
                label: "📚 Harvest All References from This PDF (Library Sentinel)",
                onCommand: () => { void launchReaderWholePdfHarvest(reader); },
              });
            }
            return;
          }
          // Determine whether event comes from a live Zotero 7–11 Reader view (which carries mouse coords or live reader state)
          const isLiveReaderContext = Boolean(
            (params && (typeof params.x === "number" || typeof params.y === "number" || params.pageIndex !== undefined || params.overlay)) ||
            (reader && (reader._iframeWindow || reader._internalReader || reader._state || reader.tabID)) ||
            (event && event.doc)
          );
          if (selected.length >= 4) {
            const cleanQuery = sanitizeReaderFrontierQuery(selected);
            const snippet = cleanQuery.length > 34 ? (cleanQuery.slice(0, 34).trim() + "…") : cleanQuery;
            // Plain string label ONLY (zero icon string) for Zotero 10/11 React <ContextMenu> safety.
            if (cleanQuery.length >= 3) {
              append({
                label: "🧭 OpenAlex Search: \"" + snippet + "\"",
                onCommand: async () => {
                  const meta = await resolveReaderCitingMeta(reader);
                  openWindow("My Library", meta.collectionID, {
                    tab: "frontier",
                    frontierQuery: cleanQuery,
                    autoFetchFrontier: true,
                  });
                },
              });
            }
            if (selected.length >= 10) {
              const chaseSnip = selected.replace(/\s+/g, " ").slice(0, 34).trim() + (selected.length > 34 ? "…" : "");
              append({
                label: "🔎 Citation Chaser: \"" + chaseSnip + "\"",
                onCommand: async () => {
                  const meta = await resolveReaderCitingMeta(reader);
                  openWindow("My Library", meta.collectionID, {
                    tab: "chaser",
                    chaserText: selected,
                    citingItemID: meta.citingItemID,
                    citingItemKey: meta.citingItemKey,
                    citingTitle: meta.citingTitle,
                  });
                },
              });
            }
          }
          if (hasReaderItem && isLiveReaderContext) {
            append({
              label: "📚 Harvest All References from This PDF (Library Sentinel)",
              onCommand: () => { void launchReaderWholePdfHarvest(reader); },
            });
          }
        } catch (_) {}
      };
      Zotero.Reader.registerEventListener("createViewContextMenu", _readerMenuHandler, ownerPluginID);
    }

    if (!_readerPopupHandler) {
      _readerPopupHandler = (event) => {
        try {
          const { reader, doc, params, append } = event || {};
          const rawSel = String(
            (params && params.annotation && params.annotation.text) ||
            (params && params.text) ||
            ""
          ).trim();
          if (!doc || typeof append !== "function" || rawSel.length < 4) return;
          const cleanQuery = sanitizeReaderFrontierQuery(rawSel);
          const showFrontier = cleanQuery.length >= 3;
          const showChase = rawSel.length >= 10;
          if (!showFrontier && !showChase) return;

          ensureReaderSelectionBarStyle(doc);
          const theme = detectReaderDocTheme(doc);
          const bar = doc.createElement("div");
          bar.className = "zls-reader-sel-bar";
          if (typeof bar.setAttribute === "function") {
            bar.setAttribute("data-theme", theme);
          }

          if (showFrontier) {
            const fBtn = doc.createElement("button");
            fBtn.type = "button";
            fBtn.className = "zls-reader-sel-btn is-frontier";
            fBtn.title = "🧭 Literature Discovery (OpenAlex & Snowballing · $0.00): Sends your highlighted concept, phrase, title, or DOI to Library Sentinel (OpenAlex & Snowballing) and runs a live OpenAlex literature search — peer-reviewed & OA filters, abstracts, forward/backward snowballing, and 1-click Zotero + PDF import";
            fBtn.textContent = "🧭 Discover";
            fBtn.addEventListener("mousedown", (ev) => ev.stopPropagation());
            fBtn.addEventListener("click", async (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              const meta = await resolveReaderCitingMeta(reader);
              openWindow("My Library", meta.collectionID, {
                tab: "frontier",
                frontierQuery: cleanQuery,
                autoFetchFrontier: true,
              });
            });
            bar.appendChild(fBtn);
          }

          if (showChase) {
            const cBtn = doc.createElement("button");
            cBtn.type = "button";
            cBtn.className = "zls-reader-sel-btn is-chase";
            cBtn.title = "🔎 Citation & Bibliography Chaser ($0.00 Offline Match + Crossref/OpenAlex Verify): Sends highlighted reference(s) to Library Sentinel (Citation & Bibliography Chaser) — matching owned Zotero papers offline ($0.00), verifying unowned citations via Crossref & OpenAlex, attaching OA PDFs, and auto-linking this citing parent paper (dc:relation)";
            cBtn.textContent = "🔎 Chase";
            cBtn.addEventListener("mousedown", (ev) => ev.stopPropagation());
            cBtn.addEventListener("click", async (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              const meta = await resolveReaderCitingMeta(reader);
              openWindow("My Library", meta.collectionID, {
                tab: "chaser",
                chaserText: rawSel,
                citingItemID: meta.citingItemID,
                citingItemKey: meta.citingItemKey,
                citingTitle: meta.citingTitle,
              });
            });
            bar.appendChild(cBtn);
          }

          append(bar);
        } catch (_) {}
      };
      Zotero.Reader.registerEventListener("renderTextSelectionPopup", _readerPopupHandler, ownerPluginID);
    }

    if (!_readerToolbarHandler) {
      _readerToolbarHandler = (event) => {
        try {
          const { reader, doc, append } = event || {};
          if (!reader || !reader.itemID || !doc) return;
          if (typeof doc.querySelector === "function" && doc.querySelector(".zls-reader-toolbar-harvest-btn")) {
            return;
          }
          if (typeof append === "function") {
            append(createReaderToolbarHarvestButton(doc, reader));
            const scratch = doc.createElement("div");
            const uvCl = mountReaderUvToolbarControl(doc, scratch, reader, null);
            if (uvCl) append(uvCl);
          } else {
            mountHarvestButtonInStaticReaderToolbar(reader, doc);
          }
        } catch (_) {}
      };
      try {
        Zotero.Reader.registerEventListener("renderToolbar", _readerToolbarHandler, ownerPluginID);
      } catch (_) {}
    }

    syncOpenReadersToolbarButtons();
    for (const win of Zotero.getMainWindows?.() || []) {
      bindMainWindowReaderTabWatch(win);
    }
  }

  function unregisterReaderMenu() {
    while (_readerTabSelectCleanups.length) {
      const fn = _readerTabSelectCleanups.pop();
      try { fn(); } catch (_) {}
    }
    if (Zotero.Reader && typeof Zotero.Reader.unregisterEventListener === "function") {
      if (_readerMenuHandler) {
        try { Zotero.Reader.unregisterEventListener("createViewContextMenu", _readerMenuHandler); } catch (_) {}
      }
      if (_readerPopupHandler) {
        try { Zotero.Reader.unregisterEventListener("renderTextSelectionPopup", _readerPopupHandler); } catch (_) {}
      }
      if (_readerToolbarHandler) {
        try { Zotero.Reader.unregisterEventListener("renderToolbar", _readerToolbarHandler); } catch (_) {}
      }
    }
    _readerMenuHandler = null;
    _readerPopupHandler = null;
    _readerToolbarHandler = null;
    cleanupAllReadersUv();
    try {
      const readers = (Zotero.Reader && Array.isArray(Zotero.Reader._readers)) ? Zotero.Reader._readers : [];
      for (let i = 0; i < readers.length; i++) {
        const rdr = readers[i];
        const docs = [
          rdr && rdr._iframeWindow && rdr._iframeWindow.document,
          rdr && rdr._internalReader && rdr._internalReader._primaryView && rdr._internalReader._primaryView._iframeWindow && rdr._internalReader._primaryView._iframeWindow.document,
        ];
        for (let di = 0; di < docs.length; di++) {
          const d = docs[di];
          if (!d) continue;
          if (typeof d.querySelectorAll === "function") {
            const btns = d.querySelectorAll(".zls-reader-toolbar-harvest-btn, .zls-reader-toolbar-section");
            for (let bi = 0; bi < btns.length; bi++) {
              try { btns[bi].remove(); } catch (_) {
                try { if (btns[bi].parentNode) btns[bi].parentNode.removeChild(btns[bi]); } catch (__) {}
              }
            }
          }
          if (typeof d.getElementById === "function") {
            try { d.getElementById("zls-reader-toolbar-style")?.remove?.(); } catch (_) {}
            try { d.getElementById("zls-reader-sel-style")?.remove?.(); } catch (_) {}
          }
        }
      }
    } catch (_) {}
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
          else notify("Library Sentinel — Upgrade Found", res.candidate.publicationTitle + " (" + res.candidate.year + ") — open Library Sentinel (Library Hygiene) to review.");
        } catch (e) {
          notify("Library Sentinel", "Lookup failed: " + String((e && e.message) || e));
        }
      };
      const itemHasHarvestableContent = (it) => {
        if (!it || it.deleted) return false;
        if (typeof it.isNote === "function" && it.isNote()) return true;
        if (typeof it.isPDFAttachment === "function" && it.isPDFAttachment()) return true;
        if (typeof it.isAttachment === "function" && it.isAttachment()) {
          const ct = String(it.attachmentContentType || "").toLowerCase();
          if (ct === "application/pdf" || ct === "text/markdown" || ct === "text/plain") return true;
        }
        if (typeof it.isRegularItem === "function" && it.isRegularItem()) {
          const norm = normalizeZoteroItem(it, Zotero);
          if (norm && (norm.hasPdf || norm.hasLitNote)) return true;
          try {
            if (typeof it.getNotes === "function" && (it.getNotes() || []).length > 0) return true;
            if (typeof it.getAttachments === "function" && (it.getAttachments() || []).length > 0) return true;
          } catch (_) {}
        }
        return false;
      };

      const runHarvestSelectedItem = () => {
        const zp = Zotero.getActiveZoteroPane?.();
        if (!zp) return;
        const items = zp.getSelectedItems() || [];
        const target = items.find((it) => itemHasHarvestableContent(it)) || items[0] || null;
        if (!target) return;
        const isReg = typeof target.isRegularItem === "function" && target.isRegularItem();
        const norm = isReg ? normalizeZoteroItem(target, Zotero) : null;
        const col = typeof zp.getSelectedCollections === "function" ? (zp.getSelectedCollections()?.[0] || null) : zp.getSelectedCollection?.();
        openWindow(col ? col.name : "My Library", col ? col.id : null, {
          tab: "chaser",
          autoHarvestItemID: target.id,
          citingItemID: isReg ? target.id : (target.parentID || null),
          citingItemKey: norm ? norm.key : "",
          citingTitle: norm ? norm.title : safeGetField(target, "title"),
        });
      };

      const itemHasPdfForCompare = (it) => {
        if (!it || it.deleted) return false;
        if (typeof it.isPDFAttachment === "function" && it.isPDFAttachment()) return true;
        if (typeof it.isAttachment === "function" && it.isAttachment()) {
          return String(it.attachmentContentType || "").toLowerCase() === "application/pdf";
        }
        if (typeof it.isRegularItem === "function" && it.isRegularItem()) {
          const norm = normalizeZoteroItem(it, Zotero);
          if (norm && norm.hasPdf) return true;
          try {
            const attIds = typeof it.getAttachments === "function" ? (it.getAttachments() || []) : [];
            for (let ai = 0; ai < attIds.length; ai++) {
              const att = Zotero.Items && Zotero.Items.get ? Zotero.Items.get(attIds[ai]) : null;
              if (att && !att.deleted && typeof att.isPDFAttachment === "function" && att.isPDFAttachment()) {
                return true;
              }
            }
          } catch (_) {}
        }
        return false;
      };

      const runDualPdfCompareSelected = () => {
        const zp = Zotero.getActiveZoteroPane?.();
        const items = (zp && typeof zp.getSelectedItems === "function" && zp.getSelectedItems()) || [];
        const pdfItems = items.filter((it) => itemHasPdfForCompare(it)).slice(0, 2);
        openDualPdfComparison({ items: pdfItems.length ? pdfItems : items.slice(0, 2) });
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
        const dualPdfLabel = "⚖️ Compare 2 PDFs Side-by-Side (Library Sentinel)";
        const itemMenuId = Zotero.MenuManager.registerMenu({
          menuID: "zls-item-menu",
          pluginID: pid,
          target: "main/library/item",
          menus: [
            {
              menuType: "menuitem",
              l10nID: "library-sentinel-item-harvest",
              icon: iconUrl,
              isHidden: () => {
                try {
                  const zp = Zotero.getActiveZoteroPane?.();
                  const items = (zp && typeof zp.getSelectedItems === "function" && zp.getSelectedItems()) || [];
                  return !items.some((it) => itemHasHarvestableContent(it));
                } catch (_) {
                  return false;
                }
              },
              onCommand: runHarvestSelectedItem,
            },
            {
              menuType: "menuitem",
              label: dualPdfLabel,
              icon: iconUrl,
              isHidden: () => {
                try {
                  const zp = Zotero.getActiveZoteroPane?.();
                  const items = (zp && typeof zp.getSelectedItems === "function" && zp.getSelectedItems()) || [];
                  const pdfItems = items.filter((it) => itemHasPdfForCompare(it));
                  return !(pdfItems.length >= 1 && pdfItems.length <= 2 && items.length <= 2);
                } catch (_) {
                  return false;
                }
              },
              onShowing: (_ev, ctx) => {
                try {
                  if (ctx && ctx.menuElem && typeof ctx.menuElem.setAttribute === "function") {
                    ctx.menuElem.setAttribute("label", dualPdfLabel);
                  }
                  const zp = Zotero.getActiveZoteroPane?.();
                  const items = (ctx && Array.isArray(ctx.items) ? ctx.items : null) ||
                    ((zp && typeof zp.getSelectedItems === "function" && zp.getSelectedItems()) || []);
                  const pdfItems = items.filter((it) => itemHasPdfForCompare(it));
                  const vis = pdfItems.length >= 1 && pdfItems.length <= 2 && items.length <= 2;
                  if (ctx && typeof ctx.setVisible === "function") ctx.setVisible(vis);
                  else if (ctx && ctx.menuElem) ctx.menuElem.hidden = !vis;
                } catch (_) {}
              },
              onCommand: runDualPdfCompareSelected,
            },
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
                openWindow(col ? col.name : "My Library", col ? col.id : null, { tab: "hygiene" });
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

    addXulMenu("menu_ToolsPopup", "zls-tools-open", "Library Sentinel: Literature Discovery & Hygiene…", () => openWindow("My Library"));
    if (consolidated) return;
    addXulMenu("menu_ToolsPopup", "zls-tools-frontier", "Library Sentinel: OpenAlex & Snowballing…", () =>
      openWindow("My Library", null, { tab: "frontier" })
    );
    addXulMenu("zotero-itemmenu", "zls-item-harvest", "📚 Harvest References in Library Sentinel", () => {
      const zp = Zotero.getActiveZoteroPane?.();
      if (!zp) return;
      const items = zp.getSelectedItems() || [];
      const target = items[0] || null;
      if (!target) return;
      const isReg = typeof target.isRegularItem === "function" && target.isRegularItem();
      const norm = isReg ? normalizeZoteroItem(target, Zotero) : null;
      openWindow("My Library", null, {
        tab: "chaser",
        autoHarvestItemID: target.id,
        citingItemID: isReg ? target.id : (target.parentID || null),
        citingItemKey: norm ? norm.key : "",
        citingTitle: norm ? norm.title : safeGetField(target, "title"),
      });
    });
    addXulMenu("zotero-itemmenu", "zls-item-snowball-cites", "Library Sentinel: Snowball Citing Papers (Cited By)…", () => {
      const seed = getSelectedZoteroSeedItem();
      openWindow("My Library", null, { tab: "frontier", snowballItem: seed, snowballDirection: "cites" });
    });
    addXulMenu("zotero-itemmenu", "zls-item-snowball-refs", "Library Sentinel: Snowball Referenced Works (References)…", () => {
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
        else notify("Library Sentinel — Upgrade Found", res.candidate.publicationTitle + " (" + res.candidate.year + ") — open Library Sentinel (Library Hygiene) to review.");
      } catch (e) {
        notify("Library Sentinel", "Lookup failed: " + String((e && e.message) || e));
      }
    });
    addXulMenu("zotero-itemmenu", "zls-item-dual-pdf", "⚖️ Compare 2 PDFs Side-by-Side (Library Sentinel)", () => {
      const zp = Zotero.getActiveZoteroPane?.();
      const items = (zp && typeof zp.getSelectedItems === "function" && zp.getSelectedItems()) || [];
      openDualPdfComparison({ items: items.slice(0, 2) });
    });
    addXulMenu("zotero-collectionmenu", "zls-col-audit", "Library Sentinel: Audit Collection Hygiene…", () => {
      const zp = Zotero.getActiveZoteroPane?.();
      if (!zp) return;
      const col = typeof zp.getSelectedCollections === "function" ? (zp.getSelectedCollections()?.[0] || null) : zp.getSelectedCollection?.();
      openWindow(col ? col.name : "My Library", col ? col.id : null, { tab: "hygiene" });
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
    if (existing && (typeof existing.getAttribute === "function" ? existing.getAttribute("data-aa-rev") === "9" : existing._aaRev === "9")) return;
    const style = existing || doc.createElementNS(XHTML_NS, "style");
    style.id = "zls-pane-style";
    style._aaRev = "9";
    if (typeof style.setAttribute === "function") style.setAttribute("data-aa-rev", "9");
    style.textContent = [
      ".zotero-view-item-main { min-width:0; }",
      'item-pane-custom-section[data-pane="' + PANE_SECTION_ID + '"], collapsible-section[data-pane="' + PANE_SECTION_ID + '"], collapsible-section[data-pane="' + PANE_SECTION_ID + '"] > .body, .zls-pane-body { min-width:0; max-width:100%; width:100%; box-sizing:border-box; }',
      ".zls-pane { display:flex; flex-direction:column; gap:6px; padding:3px 6px 6px 2px; font-size:11.5px; width:100%; max-width:100%; min-width:0; box-sizing:border-box; overflow-x:clip; overflow-y:visible; contain:inline-size; }",
      ".zls-pane-head { position:relative; display:flex; align-items:flex-start; justify-content:space-between; gap:6px; padding:6px 7px; border-radius:8px; border:1px solid rgba(5,150,105,0.28); border-left:2.5px solid #059669; background:linear-gradient(180deg, #ffffff 0%, #f8fafc 100%); box-shadow:inset 0 1px 0 rgba(255,255,255,0.9), 0 1px 2px rgba(15,23,42,0.04); width:100%; max-width:100%; min-width:0; box-sizing:border-box; overflow:visible; }",
      '.zls-pane[data-theme="dark"] .zls-pane-head { border-color:rgba(20,184,166,0.32); border-left-color:#34d399; background:linear-gradient(180deg, rgba(15,23,42,0.76) 0%, rgba(9,14,26,0.90) 100%); box-shadow:inset 0 1px 0 rgba(255,255,255,0.045); }',
      ".zls-pane-brand { display:flex; align-items:flex-start; gap:7px; min-width:0; flex:1 1 0; width:0; overflow:hidden; }",
      ".zls-pane-logo-col { display:flex; flex-direction:column; align-items:center; gap:2.5px; flex:0 0 48px; }",
      ".zls-pane-logo { width:48px; height:30px; flex:0 0 30px; display:block; border-radius:6px; }",
      ".zls-pane-micro-pill { appearance:none; box-sizing:border-box; margin:0; width:48px; height:11.5px; padding:0 1.5px; border-radius:4px; border:1px solid rgba(16,185,129,0.45); background:rgba(16,185,129,0.13); color:#047857; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:6px; font-weight:500; letter-spacing:0.015em; line-height:1; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; white-space:nowrap; }",
      '.zls-pane[data-theme="dark"] .zls-pane-micro-pill { color:#34d399; }',
      ".zls-pane-titles { display:flex; flex-direction:column; gap:2.5px; min-width:0; flex:1 1 0; width:0; overflow:hidden; }",
      ".zls-pane-title-row { display:flex; align-items:center; justify-content:space-between; gap:4px; min-width:0; width:100%; }",
      ".zls-pane-title { font-family:'Roboto Condensed','Inter Tight','Noto Sans Condensed',system-ui,sans-serif; font-stretch:semi-condensed; font-size:10.4px; font-weight:800; letter-spacing:0.045em; text-transform:uppercase; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; color:#047857; }",
      '.zls-pane[data-theme="dark"] .zls-pane-title { color:#34d399; }',
      ".zls-pane-sub { font-size:10.2px; opacity:0.78; line-height:1.35; padding-bottom:1px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }",
      ".zls-pane-right { display:inline-flex; align-items:center; gap:2px; flex:0 0 auto; }",
      ".zls-pane-icon-btn { appearance:none; box-sizing:border-box; margin:0; display:inline-flex; align-items:center; justify-content:center; width:18px; height:18px; min-width:18px; padding:0; border-radius:5px; border:1px solid rgba(148,163,184,0.32); background:rgba(148,163,184,0.1); color:inherit; flex:0 0 18px; cursor:pointer; }",
      ".zls-pane-doc-btn { appearance:none; box-sizing:border-box; margin:0; display:inline-flex; align-items:center; justify-content:center; width:18px; height:18px; min-width:18px; padding:0; border-radius:5px; border:1px solid rgba(16,185,129,0.48); background:rgba(16,185,129,0.14); color:#059669; flex:0 0 18px; cursor:pointer; }",
      ".zls-pane-doc-btn:hover { background:rgba(16,185,129,0.26); border-color:rgba(16,185,129,0.82); }",
      ".zls-pane-help-btn { appearance:none; box-sizing:border-box; margin:0; display:inline-flex; align-items:center; justify-content:center; width:18px; height:18px; min-width:18px; padding:0; border-radius:5px; border:1px solid rgba(124,58,237,0.45); background:rgba(124,58,237,0.12); color:#6d28d9; flex:0 0 18px; cursor:pointer; }",
      ".zls-pane-help-btn:hover { background:rgba(124,58,237,0.24); border-color:rgba(139,92,246,0.82); }",
      '.zls-pane[data-theme="dark"] .zls-pane-doc-btn { color:#34d399; } .zls-pane[data-theme="dark"] .zls-pane-help-btn { color:#c4b5fd; }',
      ".zls-pane-aa-mark { appearance:none; box-sizing:border-box; margin:0; display:inline-flex; align-items:center; justify-content:center; width:19px; height:19px; min-width:19px; padding:0; border-radius:999px; border:1px solid rgba(124,58,237,0.38); background:rgba(124,58,237,0.11); flex:0 0 19px; cursor:pointer; }",
      ".zls-pane-aa-mark:hover { background:rgba(124,58,237,0.22); border-color:rgba(139,92,246,0.72); }",
      ".zls-pane-dock { display:flex; align-items:center; gap:2px; flex-wrap:wrap; min-width:0; }",
      ".zls-pane-dock-btn { appearance:none; box-sizing:border-box; margin:0; width:18px; height:18px; min-width:18px; padding:0; border-radius:4.5px; border:1px solid rgba(148,163,184,0.24); background:rgba(15,23,42,0.08); display:inline-flex; align-items:center; justify-content:center; cursor:pointer; flex:0 0 18px; }",
      '.zls-pane[data-theme="dark"] .zls-pane-dock-btn { background:rgba(15,23,42,0.38); }',
      ".zls-pane-dock-btn:hover { border-color:currentColor; }",
      ".zls-pane-annun-top { display:flex; align-items:center; justify-content:space-between; gap:5px; min-width:0; width:100%; box-sizing:border-box; }",
      ".zls-pane-kicker { font-size:8.6px; font-weight:800; letter-spacing:0.06em; text-transform:uppercase; opacity:0.72; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }",
      ".zls-pane-meter-wrap { display:inline-flex; align-items:center; gap:4px; flex:0 0 auto; }",
      ".zls-pane-seg-meter { display:inline-flex; align-items:center; gap:1.5px; padding:1.5px 2.5px; border-radius:4px; background:rgba(15,23,42,0.12); border:1px solid rgba(148,163,184,0.24); }",
      '.zls-pane[data-theme="dark"] .zls-pane-seg-meter { background:rgba(8,12,20,0.58); }',
      ".zls-pane-seg { width:4.5px; height:7.5px; border-radius:1.5px; background:rgba(148,163,184,0.3); }",
      ".zls-pane-seg.is-ok { background:#059669; }",
      ".zls-pane-seg.is-warn { background:#d97706; }",
      '.zls-pane[data-theme="dark"] .zls-pane-seg.is-ok { background:#34d399; box-shadow:0 0 4px rgba(52,211,153,0.55); } .zls-pane[data-theme="dark"] .zls-pane-seg.is-warn { background:#fbbf24; box-shadow:0 0 4px rgba(251,191,36,0.55); }',
      ".zls-pane-meter-lbl { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:8.8px; font-weight:800; font-variant-numeric:tabular-nums; white-space:nowrap; flex-shrink:0; }",
      ".zls-pane-meter-lbl.is-ok { color:#047857; } .zls-pane-meter-lbl.is-warn { color:#b45309; }",
      '.zls-pane[data-theme="dark"] .zls-pane-meter-lbl.is-ok { color:#34d399; } .zls-pane[data-theme="dark"] .zls-pane-meter-lbl.is-warn { color:#fbbf24; }',
      ".zls-pane-bezel { display:flex; flex-direction:column; gap:4px; padding:5.5px 6px; border-radius:8px; border:1px solid rgba(5,150,105,0.26); border-left:2.5px solid #059669; background:linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%); box-shadow:inset 0 1px 2px rgba(15,23,42,0.04); box-sizing:border-box; }",
      '.zls-pane[data-theme="dark"] .zls-pane-bezel { border-color:rgba(20,184,166,0.32); border-left-color:#14b8a6; background:linear-gradient(180deg, rgba(10,17,31,0.92) 0%, rgba(7,12,23,0.95) 100%); box-shadow:inset 0 1px 3px rgba(0,0,0,0.48); }',
      ".zls-pane-lamp-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:3.5px; }",
      ".zls-pane-lamp { display:flex; flex-direction:column; align-items:flex-start; justify-content:space-between; gap:2.5px; min-width:0; min-height:33px; padding:3.5px 5px 4px; border-radius:5.5px; border:1px solid rgba(148,163,184,0.24); background:#ffffff; color:inherit; cursor:pointer; text-align:left; overflow:hidden; }",
      ".zls-pane-lamp.is-ok { border-color:rgba(5,150,105,0.38); background:linear-gradient(180deg, #ecfdf5, #ffffff); }",
      ".zls-pane-lamp.is-warn { border-color:rgba(217,119,6,0.46); background:linear-gradient(180deg, #fffbeb, #ffffff); }",
      ".zls-pane-lamp.is-miss { opacity:0.82; background:#f8fafc; }",
      '.zls-pane[data-theme="dark"] .zls-pane-lamp { background:rgba(20,28,44,0.84); border-color:rgba(148,163,184,0.22); } .zls-pane[data-theme="dark"] .zls-pane-lamp.is-ok { border-color:rgba(52,211,153,0.36); background:linear-gradient(180deg, rgba(6,78,59,0.28), rgba(15,23,38,0.88)); } .zls-pane[data-theme="dark"] .zls-pane-lamp.is-warn { border-color:rgba(251,191,36,0.48); background:linear-gradient(180deg, rgba(120,53,15,0.34), rgba(15,23,38,0.9)); } .zls-pane[data-theme="dark"] .zls-pane-lamp.is-miss { background:rgba(15,23,36,0.52); }',
      ".zls-pane-lamp:hover { border-color:rgba(16,185,129,0.75); }",
      ".zls-pane-lamp-top { display:flex; align-items:center; gap:3.5px; width:100%; min-width:0; }",
      ".zls-pane-led { width:6px; height:6px; border-radius:50%; flex:0 0 6px; background:rgba(148,163,184,0.45); }",
      ".zls-pane-led.is-ok { background:#059669; } .zls-pane-led.is-warn { background:#d97706; }",
      '.zls-pane[data-theme="dark"] .zls-pane-led.is-ok { background:#34d399; box-shadow:0 0 5px rgba(52,211,153,0.8); } .zls-pane[data-theme="dark"] .zls-pane-led.is-warn { background:#fbbf24; box-shadow:0 0 5px rgba(251,191,36,0.85); }',
      ".zls-pane-lamp-kicker { font-size:7.4px; font-weight:800; letter-spacing:0.05em; text-transform:uppercase; opacity:0.74; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }",
      ".zls-pane-lamp-val { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:9px; font-weight:750; line-height:1.1; width:100%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }",
      ".zls-pane-lamp.is-ok .zls-pane-lamp-val { color:#047857; } .zls-pane-lamp.is-warn .zls-pane-lamp-val { color:#b45309; }",
      '.zls-pane[data-theme="dark"] .zls-pane-lamp.is-ok .zls-pane-lamp-val { color:#6ee7b7; } .zls-pane[data-theme="dark"] .zls-pane-lamp.is-warn .zls-pane-lamp-val { color:#fcd34d; }',
      ".zls-pane-fault { display:flex; align-items:center; gap:4px; width:100%; padding:2px 5px; border-radius:4.5px; border:1px solid rgba(245,158,11,0.45); background:rgba(245,158,11,0.13); color:#b45309; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:8.6px; font-weight:700; cursor:pointer; text-align:left; min-width:0; }",
      '.zls-pane[data-theme="dark"] .zls-pane-fault { color:#fcd34d; }',
      ".zls-pane-console { display:flex; flex-direction:column; gap:3px; padding:4px 5px; border-radius:6px; border:1px solid rgba(245,158,11,0.34); border-left:2.5px solid #f59e0b; background:rgba(245,158,11,0.08); min-width:0; }",
      ".zls-pane-console-row { display:flex; align-items:center; gap:4px; min-width:0; }",
      ".zls-pane-console-tag { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:7.8px; font-weight:800; padding:1px 3.5px; border-radius:3px; background:rgba(245,158,11,0.2); color:#92400e; flex:0 0 auto; }",
      '.zls-pane[data-theme="dark"] .zls-pane-console-tag { color:#fde68a; }',
      ".zls-pane-console-val { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:9.3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; flex:1 1 0; min-width:0; }",
      ".zls-pane-console-btn { height:17px; padding:0 5px; border-radius:4px; border:1px solid rgba(245,158,11,0.45); background:rgba(245,158,11,0.16); color:inherit; font-size:8.8px; font-weight:700; cursor:pointer; flex:0 0 auto; }",
      ".zls-pane-pulse { display:flex; flex-direction:column; gap:4.5px; padding:5.5px 6.5px; border-radius:7.5px; border:1px solid rgba(5,150,105,0.24); border-left:2.5px solid #059669; background:linear-gradient(180deg, #ffffff 0%, #f8fafc 100%); box-shadow:inset 0 1px 0 rgba(255,255,255,0.85); }",
      '.zls-pane[data-theme="dark"] .zls-pane-pulse { border-color:rgba(20,184,166,0.3); border-left-color:#14b8a6; background:linear-gradient(180deg, rgba(10,17,31,0.88) 0%, rgba(7,12,23,0.94) 100%); box-shadow:inset 0 1px 0 rgba(255,255,255,0.04); }',
      ".zls-pane-pulse-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:3.5px; }",
      ".zls-pane-pulse-btn { display:flex; flex-direction:column; align-items:center; justify-content:center; padding:3.5px 2px; border-radius:5px; border:1px solid rgba(148,163,184,0.26); background:#ffffff; color:inherit; cursor:pointer; min-width:0; }",
      '.zls-pane[data-theme="dark"] .zls-pane-pulse-btn { border-color:rgba(148,163,184,0.2); background:rgba(15,23,42,0.72); }',
      ".zls-pane-pulse-btn.has-hits { border-color:rgba(245,158,11,0.48); background:rgba(245,158,11,0.11); }",
      '.zls-pane[data-theme="dark"] .zls-pane-pulse-btn.has-hits { border-color:rgba(251,191,36,0.46); background:linear-gradient(180deg, rgba(120,53,15,0.3), rgba(15,23,38,0.84)); }',
      ".zls-pane-pulse-btn:hover { border-color:rgba(16,185,129,0.72); }",
      ".zls-pane-pulse-val { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:10px; font-weight:800; font-variant-numeric:tabular-nums; line-height:1.1; }",
      ".zls-pane-pulse-btn.has-hits .zls-pane-pulse-val { color:#b45309; }",
      '.zls-pane[data-theme="dark"] .zls-pane-pulse-btn.has-hits .zls-pane-pulse-val { color:#fcd34d; }',
      ".zls-pane-pulse-lbl { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:7.4px; font-weight:700; letter-spacing:0.03em; text-transform:uppercase; opacity:0.78; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%; }",
      ".zls-pane-acts { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:4px; min-width:0; }",
      ".zls-pane-btn { font-size:10px; font-weight:650; padding:3.5px 6px; border-radius:5.5px; border:1px solid rgba(148,163,184,0.34); background:linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%); color:inherit; cursor:pointer; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }",
      ".zls-pane-btn.is-wide { grid-column:1 / -1; }",
      ".zls-pane-btn.is-demo-on { border-color:rgba(52,211,153,0.58); background:rgba(16,185,129,0.18); }",
      ".zls-pane-acts .zls-pane-btn:first-child { border-color:rgba(5,150,105,0.44); background:rgba(16,185,129,0.12); color:#047857; }",
      '.zls-pane[data-theme="dark"] .zls-pane-btn { border-color:rgba(148,163,184,0.26); background:rgba(15,23,42,0.72); } .zls-pane[data-theme="dark"] .zls-pane-acts .zls-pane-btn:first-child { border-color:rgba(52,211,153,0.44); background:rgba(16,185,129,0.16); color:#6ee7b7; }',
      ".zls-pane-btn:hover { background:rgba(16,185,129,0.22); border-color:rgba(16,185,129,0.68); }",
      ".zls-pane-demo-banner { display:flex; align-items:center; justify-content:space-between; gap:5px; padding:3.5px 6px; border-radius:5.5px; border:1px solid rgba(16,185,129,0.42); background:rgba(16,185,129,0.12); font-size:9.6px; font-weight:650; }",
      ".zls-pane-uv-box { display:flex; flex-direction:column; gap:5px; padding:4.5px 6px; border-radius:7.5px; border:1px solid rgba(56,189,248,0.28); border-left:2.5px solid #0284c7; background:linear-gradient(180deg, #ffffff 0%, #f8fafc 100%); box-sizing:border-box; min-width:0; }",
      '.zls-pane[data-theme="dark"] .zls-pane-uv-box { border-color:rgba(56,189,248,0.32); border-left-color:#38bdf8; background:linear-gradient(180deg, rgba(10,17,31,0.88) 0%, rgba(7,12,23,0.94) 100%); }',
      ".zls-pane-uv-bar { display:flex; align-items:center; justify-content:space-between; gap:5px; min-width:0; width:100%; }",
      ".zls-pane-uv-toggle { appearance:none; box-sizing:border-box; margin:0; padding:2px 4px; border:0; border-radius:4px; background:transparent; color:inherit; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:9.4px; font-weight:800; letter-spacing:0.04em; text-transform:uppercase; cursor:pointer; display:inline-flex; align-items:center; gap:4px; min-width:0; white-space:nowrap; }",
      ".zls-pane-uv-toggle:hover { background:rgba(56,189,248,0.14); color:#0284c7; }",
      '.zls-pane[data-theme="dark"] .zls-pane-uv-toggle:hover { background:rgba(56,189,248,0.18); color:#7dd3fc; }',
      ".zls-pane-uv-ctrl { display:inline-flex; align-items:center; gap:3px; flex:0 0 auto; }",
      ".zls-pane-uv-body { display:flex; flex-direction:column; min-width:0; width:100%; }",
      ".zls-pane-uv-well { max-height:190px; overflow-y:auto; font-size:10.8px; line-height:1.48; }",
      ".zls-pane-uv-fallback { font-size:10.6px; line-height:1.45; max-height:160px; overflow-y:auto; opacity:0.9; }",
      ".zls-pane-muted { font-size:10.5px; opacity:0.78; line-height:1.35; overflow-wrap:anywhere; }",
      ".zls-pane-item-followup-row { display:flex; align-items:center; gap:4px; flex-wrap:wrap; min-width:0; }",
      ".zls-pane-item-fu-btn { appearance:none; box-sizing:border-box; margin:0; flex:1 1 auto; min-width:0; padding:3.5px 6px; border-radius:5.5px; border:1px solid rgba(217,119,6,0.46); background:linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%); color:#92400e; font-size:9.6px; font-weight:750; cursor:pointer; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }",
      ".zls-pane-item-fu-btn.is-queued { border-color:rgba(5,150,105,0.52); background:rgba(16,185,129,0.14); color:#047857; }",
      '.zls-pane[data-theme="dark"] .zls-pane-item-fu-btn { border-color:rgba(251,191,36,0.46); background:linear-gradient(180deg, rgba(120,53,15,0.42), rgba(15,23,38,0.88)); color:#fde68a; }',
      '.zls-pane[data-theme="dark"] .zls-pane-item-fu-btn.is-queued { border-color:rgba(52,211,153,0.48); background:rgba(16,185,129,0.18); color:#6ee7b7; }',
      ".zls-pane-item-proxy-btn { appearance:none; box-sizing:border-box; margin:0; flex:0 0 auto; padding:3.5px 6px; border-radius:5.5px; border:1px solid rgba(2,132,199,0.42); background:rgba(14,165,233,0.11); color:#0369a1; font-size:9.5px; font-weight:750; cursor:pointer; white-space:nowrap; }",
      '.zls-pane[data-theme="dark"] .zls-pane-item-proxy-btn { border-color:rgba(56,189,248,0.44); background:rgba(14,165,233,0.16); color:#7dd3fc; }',
      ".zls-pane-session-meta { display:flex; align-items:center; justify-content:space-between; gap:5px; min-width:0; width:100%; }",
      ".zls-pane-session-name { font-size:9.8px; font-weight:750; color:#047857; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; min-width:0; flex:1 1 0; }",
      '.zls-pane[data-theme="dark"] .zls-pane-session-name { color:#6ee7b7; }',
      ".zls-pane-session-imp { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:8.8px; font-weight:750; opacity:0.84; white-space:nowrap; flex:0 0 auto; }",
      ".zls-pane-session-pills { display:flex; align-items:center; gap:4px; flex-wrap:wrap; min-width:0; width:100%; }",
      ".zls-pane-fu-pill { appearance:none; box-sizing:border-box; margin:0; padding:2.5px 6px; border-radius:999px; border:1px solid rgba(217,119,6,0.48); background:rgba(245,158,11,0.14); color:#b45309; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:8.9px; font-weight:800; cursor:pointer; white-space:nowrap; }",
      '.zls-pane[data-theme="dark"] .zls-pane-fu-pill { border-color:rgba(251,191,36,0.46); background:rgba(245,158,11,0.18); color:#fcd34d; }',
      ".zls-pane-report-micro-btn { appearance:none; box-sizing:border-box; margin:0; padding:2.5px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.38); background:rgba(148,163,184,0.12); color:inherit; font-size:8.9px; font-weight:750; cursor:pointer; white-space:nowrap; }",
      ".zls-pane-triage-micro-btn { appearance:none; box-sizing:border-box; margin:0; padding:2.5px 6px; border-radius:5px; border:1px solid rgba(14,165,233,0.48); background:linear-gradient(180deg, #0284c7 0%, #0369a1 100%); color:#ffffff; text-shadow:0 1px 2px rgba(2,6,23,0.56); font-size:8.9px; font-weight:800; cursor:pointer; white-space:nowrap; }",
      '.zls-pane[data-theme="dark"] .zls-pane-triage-micro-btn { border-color:rgba(56,189,248,0.56); background:linear-gradient(180deg, #0ea5e9 0%, #0369a1 100%); color:#f8fafc; }',
      ".zls-pane-foot-dock { display:flex; align-items:flex-end; justify-content:space-between; gap:6px; min-width:0; width:100%; }",
      ".zls-pane-foot-dock > .zls-pane-acts { flex:1 1 0; min-width:0; }",
      ".zls-pane-shield-launch-btn { appearance:none; box-sizing:border-box; margin:0; width:36px; height:36px; min-width:36px; min-height:36px; flex:0 0 36px; padding:0; border-radius:8px; border:1px solid rgba(5,150,105,0.48); background:linear-gradient(180deg, #ecfdf5 0%, #d1fae5 100%); box-shadow:inset 0 1px 0 rgba(255,255,255,0.88), 0 1px 3px rgba(4,120,87,0.16); display:inline-flex; align-items:center; justify-content:center; cursor:pointer; color:#047857; }",
      ".zls-pane-shield-launch-btn:hover { border-color:#059669; background:linear-gradient(180deg, #d1fae5 0%, #a7f3d0 100%); }",
      '.zls-pane[data-theme="dark"] .zls-pane-shield-launch-btn { border-color:rgba(52,211,153,0.46); background:linear-gradient(180deg, rgba(6,78,59,0.56) 0%, rgba(9,24,36,0.94) 100%); box-shadow:inset 0 1px 0 rgba(52,211,153,0.22), 0 2px 6px rgba(0,0,0,0.44); color:#34d399; }',
      '.zls-pane[data-theme="dark"] .zls-pane-shield-launch-btn:hover { border-color:#34d399; background:linear-gradient(180deg, rgba(6,95,70,0.74) 0%, rgba(12,32,46,0.96) 100%); }',
    ].join("\n");
    if (!existing) (doc.head || doc.documentElement).appendChild(style);
  }

  const _paneRenderSeq = new WeakMap();
  let _paneDemoMode = false;
  let _paneAbstractExpanded = false;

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
          if (typeof wrap.setAttribute === "function") {
            wrap.setAttribute("data-theme", isDark ? "dark" : "light");
          }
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
          const microPill = mk("button", "zls-pane-micro-pill", "L0 SENTINEL");
          microPill.setAttribute("type", "button");
          microPill.setAttribute("title", "L0 · Library Sentinel — Literature Discovery, Citation Chaser & Hygiene");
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
          helpBtn.setAttribute("title", "Open Library Sentinel — Literature Discovery, Citation Chaser & Hygiene Visual Guide");
          helpBtn.setAttribute("aria-label", "Library Sentinel Quick Guide");
          helpBtn.appendChild(mkSvgIcon("help"));
          helpBtn.addEventListener("click", () => {
            if (typeof AporiaPipelineGuideZotero !== "undefined" && typeof AporiaPipelineGuideZotero.openStudioGuideDialog === "function") {
              AporiaPipelineGuideZotero.openStudioGuideDialog(targetDoc, "library-sentinel", {
                cssUri: (typeof rootURI === "string" ? rootURI : "chrome://library-sentinel/content/") + "content/pipeline-guide-zotero.css",
                actions: [
                  {
                    label: "🛡️ Open Library Sentinel",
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
                : "Published / standard venue — click to open Library Hygiene (Preprints)",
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
              tip: hasPdf ? "PDF attached — click to open in Zotero Reader" : "No PDF attached — click to open Library Hygiene (Missing PDFs)",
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
              tip: rawDoi ? "DOI: " + rawDoi + " (Click to copy DOI)" : "No DOI recorded — click to open Library Hygiene",
              onClick: () => {
                if (rawDoi && copyPlainTextZls(rawDoi)) notify("Library Sentinel", "Copied DOI: " + rawDoi);
                else openWindow("My Library", null, { tab: "hygiene" });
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
            fBtn.setAttribute("title", "Case-variant tags detected — click to merge in Library Hygiene");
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

          // Compact Collapsible Item-Pane Abstract UV Skim Row ($0.00 offline, shared portable UV Lens)
          const rawAbstract = String(
            !isDemoActive
              ? (safeGetField(item, "abstractNote") || norm.abstractNote || "")
              : (norm.abstractNote || "")
          ).trim();
          if (rawAbstract) {
            const uvBox = mk("div", "zls-pane-uv-box" + (_paneAbstractExpanded ? " is-open" : ""));
            const uvBar = mk("div", "zls-pane-uv-bar");
            const uvToggle = mk("button", "zls-pane-uv-toggle", (_paneAbstractExpanded ? "▾ " : "▸ ") + "Abstract");
            uvToggle.setAttribute("type", "button");
            uvToggle.setAttribute("aria-expanded", _paneAbstractExpanded ? "true" : "false");
            uvToggle.setAttribute(
              "title",
              _paneAbstractExpanded
                ? "Collapse item abstract UV Skim box"
                : "Expand item abstract with portable UV Skim illumination ($0.00 offline)"
            );
            uvToggle.addEventListener("click", () => {
              _paneAbstractExpanded = !_paneAbstractExpanded;
              paintPane();
            });
            uvBar.appendChild(uvToggle);

            const uvCtrl = mk("div", "zls-pane-uv-ctrl");
            if (pgZot && typeof pgZot.createZoteroUvToolbarControl === "function") {
              pgZot.createZoteroUvToolbarControl(targetDoc, uvCtrl, {
                win,
                extraClass: "zls-pane-uv-cluster",
                mode: "abstract",
                popoverTitle: "ITEM ABSTRACT · UV SKIM LENS",
                getSampleText: () => rawAbstract,
                getContext: () => ({ documentTitle: norm.title || "" }),
                onToggled: (nextOn) => {
                  if (nextOn && !_paneAbstractExpanded) {
                    _paneAbstractExpanded = true;
                    paintPane();
                  }
                },
              });
            }
            uvBar.appendChild(uvCtrl);
            uvBox.appendChild(uvBar);

            if (_paneAbstractExpanded) {
              const uvBody = mk("div", "zls-pane-uv-body");
              if (pgZot && typeof pgZot.renderZoteroUvSkimProseBlock === "function") {
                pgZot.renderZoteroUvSkimProseBlock(targetDoc, uvBody, rawAbstract, {
                  win,
                  showTray: false,
                  mode: "abstract",
                  documentTitle: norm.title || "",
                  extraClass: "zls-pane-uv-well",
                });
              } else {
                uvBody.appendChild(mk("div", "zls-pane-uv-fallback", rawAbstract));
              }
              uvBox.appendChild(uvBody);
            }
            wrap.appendChild(uvBox);
          }

          // Active Discovery / Chaser Session & Saved Snapshots Quick-Resume Strip (1:1 parity with Obsidian sidebar)
          if (!isDemoActive && !_memSessionStore && !_memSessionHydrateStarted) {
            _memSessionHydrateStarted = true;
            void readPersistedSentinelSession().then((p) => {
              if (p) paintPane();
            });
          }

          const liveWorkingSess = !isDemoActive ? getLiveOrStoredWorkingSession() : null;
          if (!isDemoActive && core) {
            const itemWorkProbe = {
              itemID: item.id,
              itemKey: norm.key || "",
              citekey: rawCite,
              doi: rawDoi,
              title: norm.title || "",
              authorsLabel: norm.creators || "",
              year: norm.year || "",
              venue: norm.publicationTitle || "",
              url: safeGetField(item, "url") || (rawDoi ? "https://doi.org/" + rawDoi : ""),
              itemType: norm.itemType || "journalArticle",
            };
            const paneFuQueue = Array.isArray(liveWorkingSess && liveWorkingSess.followUpQueue)
              ? liveWorkingSess.followUpQueue
              : [];
            const matchedFu =
              typeof core.findFollowUpQueueEntry === "function"
                ? core.findFollowUpQueueEntry(paneFuQueue, itemWorkProbe)
                : null;
            const isQueuedFu = Boolean(matchedFu && !matchedFu.resolved);
            if (!hasPdf || isQueuedFu) {
              const itemFuRow = mk("div", "zls-pane-item-followup-row");
              const itemFuBtn = mk(
                "button",
                "zls-pane-item-fu-btn" + (isQueuedFu ? " is-queued" : ""),
                isQueuedFu ? "● ✓ Queued" : "📌 + Follow-Up"
              );
              itemFuBtn.setAttribute("type", "button");
              itemFuBtn.setAttribute(
                "title",
                isQueuedFu
                  ? "Queued in Library Sentinel Follow-Up Queue — click to unqueue"
                  : "Queue this item in Library Sentinel Follow-Up & Proxy Retrieval Queue"
              );
              itemFuBtn.addEventListener("click", async () => {
                if (isQueuedFu) {
                  await unqueueFollowUpItem(itemWorkProbe);
                } else {
                  await queueFollowUpItem(itemWorkProbe, { itemKey: norm.key || "", citekey: rawCite });
                }
                paintPane();
              });
              itemFuRow.appendChild(itemFuBtn);

              const paneProxyPref = String(
                (liveWorkingSess && liveWorkingSess.institutionalProxyPrefix) ||
                  getPref("institutionalProxyPrefix", "") ||
                  ""
              ).trim();
              const paneLinks =
                typeof core.buildExternalRetrievalLinks === "function"
                  ? core.buildExternalRetrievalLinks(itemWorkProbe, { proxyPrefix: paneProxyPref })
                  : null;
              const retrieveUrl =
                (paneLinks && (paneLinks.proxyUrl || paneLinks.publisherUrl || paneLinks.scholarUrl)) || "";
              if (retrieveUrl) {
                const isProxyTarget = Boolean(paneLinks && paneLinks.proxyUrl);
                const pxBtn = mk(
                  "button",
                  "zls-pane-item-proxy-btn",
                  isProxyTarget ? "🏛️ Proxy ⧉" : "↗ Web ⧉"
                );
                pxBtn.setAttribute("type", "button");
                pxBtn.setAttribute(
                  "title",
                  isProxyTarget
                    ? "Open DOI / Publisher via Institutional Library Proxy in Sentinel Article Browser"
                    : "Open DOI / Publisher / Google Scholar lookup in Sentinel Article Browser"
                );
                pxBtn.addEventListener("click", () => {
                  openArticleBrowserWindow(retrieveUrl, norm.title || "Article Browser", win, {
                    work: itemWorkProbe,
                    citekey: rawCite,
                    itemKey: norm.key || "",
                  });
                });
                itemFuRow.appendChild(pxBtn);
              }
              wrap.appendChild(itemFuRow);
            }
          }

          if (!isDemoActive && (liveWorkingSess || _memSessionStore) && core) {
            const wSess = liveWorkingSess || (_memSessionStore && _memSessionStore.working) || null;
            const zSnaps = _memSessionStore && Array.isArray(_memSessionStore.snapshots) ? _memSessionStore.snapshots : [];
            const paneLedger =
              typeof core.sanitizeSentinelSessionLedger === "function"
                ? core.sanitizeSentinelSessionLedger(wSess && wSess.activeSessionLedger)
                : null;
            const paneImports = paneLedger && Array.isArray(paneLedger.imports) ? paneLedger.imports : [];
            const paneFuList = wSess && Array.isArray(wSess.followUpQueue) ? wSess.followUpQueue : [];
            const unresolvedFuCount = paneFuList.filter((q) => q && !q.resolved).length;
            const hasWSess =
              wSess && typeof core.hasMeaningfulSentinelSession === "function" && core.hasMeaningfulSentinelSession(wSess);
            if (hasWSess || zSnaps.length > 0 || paneFuList.length > 0 || paneImports.length > 0) {
              const sessBox = mk("div", "zls-pane-pulse zls-pane-session-strip");
              const sHead = mk("div", "zls-pane-annun-top");
              sHead.appendChild(mk("span", "zls-pane-kicker", "DISCOVERY SESSION & SNAPSHOTS"));
              sHead.appendChild(
                mk("span", "zls-pane-meter-lbl", zSnaps.length > 0 ? `📸 ${zSnaps.length} saved` : "Auto-saved")
              );
              sessBox.appendChild(sHead);

              if (paneLedger) {
                const sMeta = mk("div", "zls-pane-session-meta");
                const sName = mk("span", "zls-pane-session-name", "● " + (paneLedger.name || "Discovery Session"));
                sName.setAttribute("title", paneLedger.name || "Discovery Session");
                sMeta.appendChild(sName);
                sMeta.appendChild(mk("span", "zls-pane-session-imp", "+" + paneImports.length + " imported"));
                sessBox.appendChild(sMeta);

                const sPills = mk("div", "zls-pane-session-pills");
                const fuPill = mk("button", "zls-pane-fu-pill", "📌 " + unresolvedFuCount + " Follow-Up");
                fuPill.setAttribute("type", "button");
                fuPill.setAttribute("title", "Open Sentinel Follow-Up & Manual Retrieval Queue");
                fuPill.addEventListener("click", () => openWindow("My Library", null, { openFollowUpModal: true }));
                sPills.appendChild(fuPill);

                const createAndSavePaneSessionNote = async () => {
                  const md = core.formatSentinelSessionReportMD(paneLedger, {
                    followUpQueue: paneFuList,
                    skippedWorks: (wSess && wSess.skippedWorks) || [],
                    proxyPrefix: String(
                      (wSess && wSess.institutionalProxyPrefix) || getPref("institutionalProxyPrefix", "") || ""
                    ),
                  });
                  const noteRes = await saveMarkdownAsZoteroSessionNote(
                    md,
                    "Literature Discovery Session — " + (paneLedger.name || "Discovery Session"),
                    null,
                    item && item.libraryID ? item.libraryID : Zotero.Libraries.userLibraryID
                  );
                  if (noteRes && noteRes.ok) {
                    notify("Library Sentinel", "Saved Session Report as a Zotero Note.");
                  } else if (noteRes && noteRes.error) {
                    notify("Library Sentinel", noteRes.error);
                  }
                  return noteRes;
                };

                const repBtn = mk("button", "zls-pane-report-micro-btn", "📄 Report");
                repBtn.setAttribute("type", "button");
                repBtn.setAttribute("title", "Save active Session Report as a Zotero Note and select it");
                repBtn.addEventListener("click", async () => {
                  await createAndSavePaneSessionNote();
                });
                sPills.appendChild(repBtn);

                const pgzPaneReport =
                  (win && win.AporiaPipelineGuideZotero) ||
                  (typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null) ||
                  (typeof Zotero !== "undefined" && Zotero.AporiaPipelineGuideZotero) ||
                  null;
                if (pgzPaneReport && typeof pgzPaneReport.pairZoteroButtonWithPopout === "function") {
                  pgzPaneReport.pairZoteroButtonWithPopout(
                    doc,
                    repBtn,
                    async () => {
                      const res = await createAndSavePaneSessionNote();
                      if (res && res.ok && res.itemID) {
                        const zp = Zotero.getActiveZoteroPane?.() || (win && win.ZoteroPane) || null;
                        if (zp && typeof zp.openNoteWindow === "function") {
                          try {
                            zp.openNoteWindow(res.itemID);
                          } catch (_) {}
                        }
                      }
                    },
                    {
                      winTip: "Save Session Report as a Zotero Note and pop open in a standalone Note Window",
                    }
                  );
                }

                if (paneImports.length > 0) {
                  const triBtn = mk("button", "zls-pane-triage-micro-btn", "▶ Triage (" + paneImports.length + ")");
                  triBtn.setAttribute("type", "button");
                  triBtn.setAttribute(
                    "title",
                    "Launch Taxonomy Triage batch workspace on this session's imported cohort"
                  );
                  triBtn.addEventListener("click", async () => {
                    const tr = await triageActiveSession();
                    if (tr && !tr.launchedBatch && (tr.message || tr.error)) {
                      notify("Library Sentinel", tr.message || tr.error);
                    }
                  });
                  sPills.appendChild(triBtn);
                }
                sessBox.appendChild(sPills);
              }

              if (hasWSess && typeof core.summarizeSentinelSessionLabel === "function") {
                const sLbl = core.summarizeSentinelSessionLabel(wSess);
                const rRow = mk("div", "zls-pane-acts");
                const rTab = wSess.activeTab === "chaser" || wSess.discoveryMode === "chaser" ? "chaser" : "frontier";
                const rBtn = mk("button", "zls-pane-btn is-wide", `↗ Resume: ${sLbl}`);
                rBtn.setAttribute("type", "button");
                rBtn.setAttribute("title", "Resume saved Library Sentinel session: " + sLbl);
                rBtn.addEventListener("click", () => openWindow("My Library", null, { tab: rTab }));
                rRow.appendChild(rBtn);
                sessBox.appendChild(rRow);
              }
              if (zSnaps.length > 0) {
                const snRow = mk("div", "zls-pane-acts");
                for (const sn of zSnaps.slice(0, 2)) {
                  if (!sn || !sn.session) continue;
                  const shortT = String(sn.title || "Snapshot").length > 24
                    ? String(sn.title).slice(0, 23) + "…"
                    : String(sn.title || "Snapshot");
                  const sb = mk("button", "zls-pane-btn", (sn.pinned ? "📌 " : "📸 ") + shortT);
                  sb.setAttribute("type", "button");
                  sb.setAttribute("title", `Restore snapshot "${sn.title}" in Library Sentinel`);
                  sb.addEventListener("click", async () => {
                    const nextPayload = Object.assign({}, _memSessionStore, { working: sn.session });
                    await writePersistedSentinelSession(nextPayload);
                    const tgtTab = sn.activeTab === "chaser" ? "chaser" : "frontier";
                    openWindow("My Library", null, { tab: tgtTab });
                  });
                  snRow.appendChild(sb);
                }
                sessBox.appendChild(snRow);
              }
              wrap.appendChild(sessBox);
            }
          }

          // Library Hygiene Pulse Card (1:1 parity with Obsidian Library Sentinel sidebar)
          const pulseBox = mk("div", "zls-pane-pulse");
          const pHead = mk("div", "zls-pane-annun-top");
          pHead.appendChild(mk("span", "zls-pane-kicker", "HYGIENE PULSE"));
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
              pb.setAttribute("title", pd.lbl + ": " + pd.n + " — click to inspect in Library Hygiene");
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
          const frontBtn = mk("button", "zls-pane-btn is-wide", "🧭 OpenAlex & Snowballing");
          frontBtn.setAttribute("type", "button");
          frontBtn.setAttribute("title", "OpenAlex & Snowballing — discover OpenAlex works, bidirectional snowballing & _Frontier_Inbox intake");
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
            citeByBtn.setAttribute("title", "Forward Snowball (OpenAlex & Snowballing) — find newer papers citing this item");
            citeByBtn.addEventListener("click", () =>
              openWindow("My Library", null, { tab: "frontier", snowballItem: seedPayload, snowballDirection: "cites" })
            );
            acts.appendChild(citeByBtn);
            const refsBtn = mk("button", "zls-pane-btn", "📚 References");
            refsBtn.setAttribute("type", "button");
            refsBtn.setAttribute("title", "Backward Snowball (OpenAlex & Snowballing) — inspect foundational works cited by this item");
            refsBtn.addEventListener("click", () =>
              openWindow("My Library", null, { tab: "frontier", snowballItem: seedPayload, snowballDirection: "references" })
            );
            acts.appendChild(refsBtn);
          }
          const harvPaneBtn = mk("button", "zls-pane-btn", "🔎 Harvest Refs");
          harvPaneBtn.setAttribute("type", "button");
          harvPaneBtn.setAttribute(
            "title",
            "Harvest Whole PDF / Note References into Citation & Bibliography Chaser ($0.00 offline library match + Crossref/OpenAlex verification)"
          );
          harvPaneBtn.addEventListener("click", () =>
            openWindow("My Library", null, {
              tab: "chaser",
              autoHarvestItemID: !isDemoActive ? item.id : null,
              citingItemID: !isDemoActive ? item.id : null,
              citingItemKey: !isDemoActive ? norm.key : "",
              citingTitle: !isDemoActive ? norm.title : "",
            })
          );
          acts.appendChild(harvPaneBtn);
          const openBtn = mk("button", "zls-pane-btn", "↗ Hygiene");
          openBtn.setAttribute("type", "button");
          openBtn.setAttribute("title", "Open Library Hygiene — 7-channel APA 7, Preprints, PDFs, Duplicates, Tags, PDF Names & Metadata Gaps cockpit");
          openBtn.addEventListener("click", () => openWindow("My Library", null, { tab: "hygiene" }));
          acts.appendChild(openBtn);
          const demoBtn = mk("button", "zls-pane-btn is-wide" + (isDemoActive ? " is-demo-on" : ""), isDemoActive ? "Exit Sample Audit" : "🧪 Sample Audit");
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

          const footDock = mk("div", "zls-pane-foot-dock");
          footDock.appendChild(acts);
          const shieldBtn = mk("button", "zls-pane-shield-launch-btn");
          shieldBtn.setAttribute("type", "button");
          const shieldTip = "Open Full Library Sentinel App (Literature Discovery, Citation Chaser & Hygiene)";
          shieldBtn.setAttribute("title", shieldTip);
          shieldBtn.setAttribute("aria-label", shieldTip);
          const shSvg = mkSvgEl("svg", {
            viewBox: "0 0 28 28",
            width: 24,
            height: 24,
            class: "zls-pane-shield-svg",
            "aria-hidden": "true",
          });
          shSvg.appendChild(
            mkSvgEl("path", {
              d: "M14 2.6L23.2 6.4V13.3C23.2 19.2 19.2 23.4 14 25.4C8.8 23.4 4.8 19.2 4.8 13.3V6.4L14 2.6Z",
              fill: isDark ? "rgba(16,185,129,0.20)" : "rgba(5,150,105,0.14)",
              stroke: isDark ? "#34d399" : "#059669",
              "stroke-width": 1.75,
              "stroke-linejoin": "round",
            })
          );
          shSvg.appendChild(
            mkSvgEl("path", {
              d: "M9.3 10.6A5.6 5.6 0 0 1 18.7 10.6",
              fill: "none",
              stroke: isDark ? "#10b981" : "#047857",
              "stroke-width": 1.25,
              "stroke-linecap": "round",
              "stroke-opacity": 0.82,
            })
          );
          shSvg.appendChild(
            mkSvgEl("path", {
              d: "M10.2 14.3L12.9 17.0L18.1 11.4",
              fill: "none",
              stroke: isDark ? "#34d399" : "#047857",
              "stroke-width": 2.05,
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            })
          );
          shieldBtn.appendChild(shSvg);
          shieldBtn.addEventListener("click", () => openWindow("My Library", null, {}));
          footDock.appendChild(shieldBtn);
          wrap.appendChild(footDock);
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

  function resolveStoredHygieneSummary() {
    if (_lastAuditReport && _lastAuditReport.summary && typeof _lastAuditReport.summary === "object") {
      return _lastAuditReport.summary;
    }
    try {
      const rawJson = getPref("lastAuditSummaryJson", "");
      if (rawJson && String(rawJson).trim()) {
        const parsed = JSON.parse(String(rawJson));
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (_) {}
    if (_cachedAuditItems.length > 0) {
      return { totalItems: _cachedAuditItems.length };
    }
    return null;
  }

  function getChronicleLevelReport() {
    if (!_memSessionStore && !_memSessionHydrateStarted) {
      _memSessionHydrateStarted = true;
      void readPersistedSentinelSession().then((p) => {
        if (p) repaintAllSentinelItemPanes();
      });
    }
    const wSess = getLiveOrStoredWorkingSession();
    const activeLedger =
      core && typeof core.sanitizeSentinelSessionLedger === "function"
        ? core.sanitizeSentinelSessionLedger(wSess && wSess.activeSessionLedger)
        : (wSess && wSess.activeSessionLedger) || null;
    const archivedLedgers =
      (wSess && Array.isArray(wSess.archivedSessionLedgers) && wSess.archivedSessionLedgers) ||
      (_memSessionStore && _memSessionStore.working && Array.isArray(_memSessionStore.working.archivedSessionLedgers)
        ? _memSessionStore.working.archivedSessionLedgers
        : []);
    const followUpQueue = wSess && Array.isArray(wSess.followUpQueue) ? wSess.followUpQueue : [];
    const skippedWorks = wSess && Array.isArray(wSess.skippedWorks) ? wSess.skippedWorks : [];
    const hygSummary = resolveStoredHygieneSummary();
    const studyInfo = getActiveStudyFrontierSeeds();
    const studyName = String((activeLedger && activeLedger.studyName) || (studyInfo && studyInfo.studyName) || "").trim();

    if (core && typeof core.summarizeSentinelChronicleL0Metrics === "function") {
      const l0 = core.summarizeSentinelChronicleL0Metrics({
        activeLedger,
        archivedLedgers,
        studyName,
        hygieneSummary: hygSummary,
        followUpQueue,
        skippedWorks,
      });
      const hasHygieneActivity = Boolean(
        (hygSummary && (Number(hygSummary.totalItems) > 0 || typeof hygSummary.healthScore === "number")) ||
        _cachedAuditItems.length > 0
      );
      const hasRun = Boolean(l0.hasDiscoveryActivity || hasHygieneActivity);
      const runAt = hasRun
        ? String(
            (activeLedger && activeLedger.updatedAtISO) ||
              (_memSessionStore && _memSessionStore.updatedAtISO) ||
              new Date().toISOString()
          )
        : "";
      return {
        levelCode: "L0",
        pluginId: PLUGIN_ID,
        pluginName: "Library Sentinel (Zotero)",
        platform: "zotero",
        hasRun,
        hasActivity: hasRun,
        runAt,
        headline: l0.prismaHeadline,
        metrics: {
          sessionName: l0.sessionName,
          studyName: l0.studyName,
          sessionCount: l0.sessionCount,
          queriesAndHarvests: l0.queriesAndHarvests,
          recordsIdentified: l0.prisma.totalRecordsIdentified,
          databaseRecordsIdentified: l0.prisma.databaseRecordsIdentified,
          citationSearchingIdentified: l0.prisma.citationSearchingIdentified,
          duplicatesRemoved: l0.prisma.duplicatesRemoved,
          recordsScreened: l0.uniqueWorksScreened,
          alreadyOwnedScreened: l0.ownedScreenedCount,
          recordsExcluded: l0.excludedSkippedCount,
          reportsSoughtForRetrieval: l0.prisma.reportsSoughtForRetrieval,
          reportsNotRetrieved: l0.prisma.reportsNotRetrieved,
          studiesIncludedInReview: l0.prisma.studiesIncludedInReview,
          importedTotal: l0.importedTotal,
          importedWithPdf: l0.importedWithPdf,
          importedMetadataOnly: l0.importedMetadataOnly,
          followUpPendingCount: l0.followUpPendingCount,
          followUpResolvedCount: l0.followUpResolvedCount,
          hygieneScore: l0.hygieneScore,
          hygieneDuplicateCount: l0.hygieneDuplicateCount,
          libraryItems: hygSummary && hygSummary.totalItems != null ? Number(hygSummary.totalItems) : _cachedAuditItems.length,
          brokenLinkCount: hygSummary && hygSummary.brokenLinkCount != null ? Number(hygSummary.brokenLinkCount) : 0,
          scannedPdfCount: hygSummary && hygSummary.scannedPdfCount != null ? Number(hygSummary.scannedPdfCount) : 0,
          fuzzyTagClusterCount: hygSummary && hygSummary.fuzzyTagClusterCount != null ? Number(hygSummary.fuzzyTagClusterCount) : 0,
          publisherAutoTagCount: hygSummary && hygSummary.publisherAutoTagCount != null ? Number(hygSummary.publisherAutoTagCount) : 0,
        },
        prisma: l0.prisma,
      };
    }

    const fallbackCount = _cachedAuditItems.length;
    return {
      levelCode: "L0",
      pluginId: PLUGIN_ID,
      pluginName: "Library Sentinel (Zotero)",
      platform: "zotero",
      hasRun: fallbackCount > 0,
      hasActivity: fallbackCount > 0,
      runAt: fallbackCount > 0 ? new Date().toISOString() : "",
      headline: fallbackCount > 0
        ? (fallbackCount + " Zotero library item(s) audited by Library Sentinel")
        : "0 discovery screening events recorded",
      metrics: fallbackCount > 0 ? { libraryItems: fallbackCount } : {},
    };
  }

  function openPrismaFlowDiagram(parentWinOrOpts) {
    const isWin = Boolean(
      parentWinOrOpts &&
      typeof parentWinOrOpts === "object" &&
      (parentWinOrOpts.document || typeof parentWinOrOpts.openDialog === "function")
    );
    const extra = !isWin && parentWinOrOpts && typeof parentWinOrOpts === "object" ? parentWinOrOpts : {};
    return openWindow(
      "My Library",
      null,
      Object.assign(
        {
          parentWin: isWin ? parentWinOrOpts : (extra.parentWin || null),
          openPrismaModal: true,
          openPrismaFlowDiagram: true,
        },
        extra
      )
    );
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
        getChronicleLevelReport,
        openPrismaFlowDiagram,
        openDualPdfComparison,
        auditLibrary,
        lintItem: (item) => core ? core.lintApa7Title(normalizeZoteroItem(item, Zotero), { extraProperNouns: getPref("extraProperNouns", "") }) : null,
        openWindow,
        getActions: () => [
          {
            id: "open-openalex-snowballing",
            label: "Library Sentinel: OpenAlex & Snowballing",
            run: (win) => openWindow({ parentWin: win || Zotero.getMainWindow?.(), initialTab: "frontier" }),
          },
          {
            id: "open-citation-chaser",
            label: "Library Sentinel: Citation & Bibliography Chaser",
            run: (win) => openWindow({ parentWin: win || Zotero.getMainWindow?.(), initialTab: "chaser" }),
          },
          {
            id: "open-hygiene-workspace",
            label: "Library Sentinel: Audit Library Hygiene",
            run: (win) => openWindow({ parentWin: win || Zotero.getMainWindow?.(), initialTab: "hygiene" }),
          },
          {
            id: "open-prisma-flow-diagram",
            label: "Library Sentinel: PRISMA 2020 Flow Diagram",
            run: (win) => openPrismaFlowDiagram(win || Zotero.getMainWindow?.()),
          },
          {
            id: "open-dual-pdf-comparison",
            label: "Library Sentinel: Compare 2 PDFs Side-by-Side (Dual-PDF)",
            run: (win) => openDualPdfComparison({ parentWin: win || Zotero.getMainWindow?.() }),
          },
          {
            id: "harvest-selected-item-references",
            label: "Library Sentinel: Harvest References from Selected PDF / Note",
            run: (win) => {
              const zp = Zotero.getActiveZoteroPane?.();
              const sel = (zp && typeof zp.getSelectedItems === "function" && zp.getSelectedItems()) || [];
              const target = sel[0] || null;
              openWindow({
                parentWin: win || Zotero.getMainWindow?.(),
                initialTab: "chaser",
                autoHarvestItemID: target ? target.id : null,
              });
            },
          },
          {
            id: "snowball-citing-papers",
            label: "Library Sentinel: Snowball Citing Papers (Cited By) for Selected Item",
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
            label: "Library Sentinel: Snowball Referenced Works (References) for Selected Item",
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
    for (const id of ["zls-dest-modal-backdrop", "zls-paper-modal-backdrop", "zls-harvest-source-modal-backdrop", "zls-followup-modal-backdrop", "zls-prisma-modal-backdrop", "aa-zdoc-lightbox-backdrop", "aa-zpipe-backdrop", "aa-zcart-backdrop", "aa-zcomp-backdrop", "aa-zdoc-backdrop", "aa-zchron-guide-backdrop", "aa-zsguide-backdrop"]) {
      try {
        const el = doc.getElementById(id);
        if (el) {
          if (typeof el.__aaClose === "function") el.__aaClose();
          else if (el.parentNode) el.parentNode.removeChild(el);
        }
      } catch (_) {}
    }
  }

  let _memSessionStore = null;
  let _memSessionHydrateStarted = false;
  let _sessionWriteChain = Promise.resolve();

  function resolveSentinelSessionDiskPaths() {
    try {
      const profDir = Zotero && Zotero.Profile && Zotero.Profile.dir ? String(Zotero.Profile.dir) : "";
      if (!profDir) return null;
      const pu =
        (typeof PathUtils !== "undefined" && PathUtils) ||
        (typeof globalThis !== "undefined" && globalThis.PathUtils) ||
        null;
      const io =
        (typeof IOUtils !== "undefined" && IOUtils) ||
        (typeof globalThis !== "undefined" && globalThis.IOUtils) ||
        null;
      if (!io || typeof io.readUTF8 !== "function" || typeof io.writeUTF8 !== "function") return null;
      const joinPath = pu && typeof pu.join === "function"
        ? (dir, leaf) => pu.join(dir, leaf)
        : (dir, leaf) => String(dir).replace(/[\\/]+$/, "") + (String(dir).includes("\\") ? "\\" : "/") + leaf;
      const filePath = joinPath(profDir, "aporia-sentinel-session.json");
      return {
        io,
        filePath,
        tmpPath: filePath + ".tmp",
        bakPath: filePath + ".bak",
      };
    } catch (_) {
      return null;
    }
  }

  function tryParseSentinelSessionJson(raw) {
    if (!raw || !String(raw).trim()) return null;
    try {
      const parsed = JSON.parse(String(raw));
      if (parsed && typeof parsed === "object") return parsed;
    } catch (_) {}
    return null;
  }

  async function readPersistedSentinelSession() {
    const paths = resolveSentinelSessionDiskPaths();
    if (paths) {
      let hasPrimary = false;
      let hasBak = false;
      let ioErr = false;
      try {
        hasPrimary = typeof paths.io.exists === "function" ? Boolean(await paths.io.exists(paths.filePath)) : true;
        if (hasPrimary) {
          const raw = await paths.io.readUTF8(paths.filePath);
          const parsed = tryParseSentinelSessionJson(raw);
          if (parsed) {
            _memSessionStore = parsed;
            return parsed;
          }
        }
      } catch (_) {
        ioErr = true;
      }

      try {
        hasBak = typeof paths.io.exists === "function" ? Boolean(await paths.io.exists(paths.bakPath)) : true;
        if (hasBak) {
          const bakRaw = await paths.io.readUTF8(paths.bakPath);
          const bakParsed = tryParseSentinelSessionJson(bakRaw);
          if (bakParsed) {
            _memSessionStore = bakParsed;
            return bakParsed;
          }
        }
      } catch (_) {
        ioErr = true;
      }

      if (!ioErr && !hasPrimary && !hasBak) {
        return null;
      }
    }
    return _memSessionStore ? JSON.parse(JSON.stringify(_memSessionStore)) : null;
  }

  async function writePersistedSentinelSession(payload) {
    if (!payload || typeof payload !== "object") return { ok: false, error: "invalid-payload" };
    let jsonText = "";
    try {
      jsonText = JSON.stringify(payload);
      _memSessionStore = JSON.parse(jsonText);
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }

    const paths = resolveSentinelSessionDiskPaths();
    if (!paths) {
      return { ok: true, mode: "memory" };
    }

    const op = _sessionWriteChain.then(async () => {
      await paths.io.writeUTF8(paths.tmpPath, jsonText);
      try {
        const hasPrimary = typeof paths.io.exists === "function" ? await paths.io.exists(paths.filePath) : true;
        if (hasPrimary) {
          const prevRaw = await paths.io.readUTF8(paths.filePath);
          if (tryParseSentinelSessionJson(prevRaw)) {
            await paths.io.writeUTF8(paths.bakPath, String(prevRaw));
          }
        }
      } catch (_) {}
      if (typeof paths.io.move === "function") {
        await paths.io.move(paths.tmpPath, paths.filePath);
      } else {
        await paths.io.writeUTF8(paths.filePath, jsonText);
        if (typeof paths.io.remove === "function") {
          try { await paths.io.remove(paths.tmpPath, { ignoreAbsent: true }); } catch (_) {}
        }
      }
      return { ok: true, mode: "disk", path: paths.filePath };
    });

    _sessionWriteChain = op.catch(() => {});
    try {
      return await op;
    } catch (err) {
      return { ok: false, mode: "memory-fallback", error: String((err && err.message) || err) };
    }
  }

  function findOpenSentinelWindow() {
    try {
      if (_sentinelWin && !_sentinelWin.closed) return _sentinelWin;
      if (typeof Services !== "undefined" && Services.wm && typeof Services.wm.getMostRecentWindow === "function") {
        const w = Services.wm.getMostRecentWindow("zls-sentinel-window");
        if (w && !w.closed) return w;
      }
    } catch (_) {}
    return null;
  }

  function getLiveOrStoredWorkingSession() {
    try {
      const openWin = findOpenSentinelWindow();
      if (
        openWin &&
        openWin.LibrarySentinelUI &&
        typeof openWin.LibrarySentinelUI.getWorkingSessionSnapshot === "function"
      ) {
        const snap = openWin.LibrarySentinelUI.getWorkingSessionSnapshot();
        if (snap && typeof snap === "object") return snap;
      }
    } catch (_) {}
    if (_memSessionStore && _memSessionStore.working && typeof _memSessionStore.working === "object") {
      return _memSessionStore.working;
    }
    return null;
  }

  function repaintAllSentinelItemPanes() {
    try {
      for (const win of Zotero.getMainWindows?.() || []) {
        const doc = win && win.document;
        const paneBody = doc && doc.getElementById("zls-pane-content");
        if (paneBody && typeof paneBody._zlsRepaintPane === "function") {
          paneBody._zlsRepaintPane();
        }
      }
    } catch (_) {}
  }

  function getSessionSummary() {
    if (!_memSessionStore && !_memSessionHydrateStarted) {
      _memSessionHydrateStarted = true;
      void readPersistedSentinelSession().then((p) => {
        if (p) repaintAllSentinelItemPanes();
      });
    }
    const wSess = getLiveOrStoredWorkingSession();
    const ledger =
      core && typeof core.sanitizeSentinelSessionLedger === "function"
        ? core.sanitizeSentinelSessionLedger(wSess && wSess.activeSessionLedger)
        : (wSess && wSess.activeSessionLedger) || {
            sessionId: "",
            name: "Discovery Session",
            imports: [],
            screenedCount: 0,
            trail: [],
          };
    const followUpList = wSess && Array.isArray(wSess.followUpQueue) ? wSess.followUpQueue : [];
    const skippedList = wSess && Array.isArray(wSess.skippedWorks) ? wSess.skippedWorks : [];
    const imports = Array.isArray(ledger.imports) ? ledger.imports : [];
    const trail = Array.isArray(ledger.trail) ? ledger.trail : [];
    return {
      sessionId: String(ledger.sessionId || ""),
      sessionName: String(ledger.name || "Discovery Session"),
      importedCount: imports.length,
      screenedCount: Number(ledger.screenedCount) || 0,
      trailCount: trail.length,
      followUpCount: followUpList.length,
      unresolvedFollowUpCount: followUpList.filter((q) => q && !q.resolved).length,
      skippedCount: skippedList.length,
    };
  }

  function openFollowUpQueue(parentWin) {
    return openWindow("My Library", null, {
      parentWin: parentWin || null,
      openFollowUpModal: true,
      openFollowUpQueue: true,
    });
  }

  function coerceWorkLikeForFollowUp(workLike) {
    if (!workLike || typeof workLike !== "object") return workLike;
    if (typeof workLike.getField === "function") {
      const norm = normalizeZoteroItem(workLike, Zotero);
      if (norm) {
        return {
          itemID: norm.itemID,
          itemKey: norm.key || "",
          citekey: norm.citekey || "",
          doi: norm.doi || "",
          title: norm.title || "",
          authorsLabel: norm.creators || "",
          year: norm.year || "",
          venue: norm.publicationTitle || "",
          url: safeGetField(workLike, "url") || (norm.doi ? "https://doi.org/" + norm.doi : ""),
          itemType: norm.itemType || "journalArticle",
        };
      }
    }
    return workLike;
  }

  async function queueFollowUpItem(workLike, opts) {
    if (!core || typeof core.upsertFollowUpQueueItem !== "function") {
      return { ok: false, error: "Sentinel core unavailable." };
    }
    const normWork = coerceWorkLikeForFollowUp(workLike);
    const openWin = findOpenSentinelWindow();
    const existingPayload = (await readPersistedSentinelSession()) || {};
    const liveSnap = getLiveOrStoredWorkingSession();
    const working =
      (liveSnap && typeof liveSnap === "object" ? Object.assign({}, liveSnap) : null) ||
      (existingPayload.working && typeof existingPayload.working === "object"
        ? Object.assign({}, existingPayload.working)
        : core.serializeSentinelWorkingSession({}));
    const ledger = core.sanitizeSentinelSessionLedger(working.activeSessionLedger);
    const curQueue = Array.isArray(working.followUpQueue) ? working.followUpQueue : [];
    const res = core.upsertFollowUpQueueItem(
      curQueue,
      normWork,
      Object.assign({ sessionId: ledger.sessionId, sessionName: ledger.name }, opts || {})
    );
    working.followUpQueue = res.queue;
    working.activeSessionLedger = ledger;
    working.savedAtISO = new Date().toISOString();
    const nextPayload = Object.assign({}, existingPayload, {
      schema: core.SENTINEL_SESSION_SCHEMA,
      updatedAtISO: working.savedAtISO,
      working,
    });
    await writePersistedSentinelSession(nextPayload);
    if (
      openWin &&
      openWin.LibrarySentinelUI &&
      typeof openWin.LibrarySentinelUI.syncExternalFollowUpQueue === "function"
    ) {
      try {
        openWin.LibrarySentinelUI.syncExternalFollowUpQueue(res.queue);
      } catch (_) {}
    }
    repaintAllSentinelItemPanes();
    return {
      ok: true,
      added: Boolean(res.added),
      entry: res.entry,
      followUpCount: res.queue.length,
    };
  }

  function findQueuedFollowUpItem(workLike) {
    if (!core || typeof core.findFollowUpQueueEntry !== "function") return null;
    const normWork = coerceWorkLikeForFollowUp(workLike);
    const liveSnap = getLiveOrStoredWorkingSession();
    const working = liveSnap || (_memSessionStore && _memSessionStore.working) || null;
    const curQueue = working && Array.isArray(working.followUpQueue) ? working.followUpQueue : [];
    const entry = core.findFollowUpQueueEntry(curQueue, normWork);
    if (!entry || entry.resolved) return null;
    const reasonSpec = typeof core.getFollowUpReasonSpec === "function" ? core.getFollowUpReasonSpec(entry.reason) : null;
    return Object.assign({}, entry, {
      shortReason: (reasonSpec && reasonSpec.shortLabel) || "Needs PDF",
    });
  }

  async function unqueueFollowUpItem(workLike) {
    if (!core || typeof core.removeFollowUpQueueItem !== "function") {
      return { ok: false, error: "Sentinel core unavailable." };
    }
    const normWork = coerceWorkLikeForFollowUp(workLike);
    const openWin = findOpenSentinelWindow();
    const existingPayload = (await readPersistedSentinelSession()) || {};
    const liveSnap = getLiveOrStoredWorkingSession();
    const working =
      (liveSnap && typeof liveSnap === "object" ? Object.assign({}, liveSnap) : null) ||
      (existingPayload.working && typeof existingPayload.working === "object"
        ? Object.assign({}, existingPayload.working)
        : core.serializeSentinelWorkingSession({}));
    const curQueue = Array.isArray(working.followUpQueue) ? working.followUpQueue : [];
    const res = core.removeFollowUpQueueItem(curQueue, normWork);
    working.followUpQueue = res.queue;
    working.savedAtISO = new Date().toISOString();
    const nextPayload = Object.assign({}, existingPayload, {
      schema: core.SENTINEL_SESSION_SCHEMA,
      updatedAtISO: working.savedAtISO,
      working,
    });
    await writePersistedSentinelSession(nextPayload);
    if (
      openWin &&
      openWin.LibrarySentinelUI &&
      typeof openWin.LibrarySentinelUI.syncExternalFollowUpQueue === "function"
    ) {
      try {
        openWin.LibrarySentinelUI.syncExternalFollowUpQueue(res.queue);
      } catch (_) {}
    }
    repaintAllSentinelItemPanes();
    return {
      ok: true,
      removed: res.removed,
      followUpCount: res.queue.length,
    };
  }

  async function triageActiveSession() {
    let wSess = getLiveOrStoredWorkingSession();
    if (!wSess) {
      const persisted = await readPersistedSentinelSession();
      wSess = (persisted && persisted.working) || null;
    }
    const ledger =
      core && typeof core.sanitizeSentinelSessionLedger === "function"
        ? core.sanitizeSentinelSessionLedger(wSess && wSess.activeSessionLedger)
        : (wSess && wSess.activeSessionLedger) || null;
    const imports = ledger && Array.isArray(ledger.imports) ? ledger.imports : [];
    return await triageSessionCohortInTaxonomyTriage(imports, (ledger && ledger.name) || "Discovery Session");
  }

  // ── [I-9 + B-3 + B-4 + B-6 + B-2 + B-5 + B-7] Loopback Bridge, Hygiene Admin, Structured Bib & Dual-PDF APIs ──

  let _dualPdfWin = null;
  let _uvLensWriteChain = Promise.resolve();

  function resolveSentinelUvLensDiskPaths() {
    try {
      const mockPath = Zotero && typeof Zotero._mockUvLensFilePath === "string" ? Zotero._mockUvLensFilePath.trim() : "";
      const profDir = Zotero && Zotero.Profile && Zotero.Profile.dir ? String(Zotero.Profile.dir) : "";
      const io = getHostIoUtils();
      if (!io || typeof io.readUTF8 !== "function" || typeof io.writeUTF8 !== "function") return null;
      let filePath = mockPath;
      if (!filePath) {
        if (!profDir) return null;
        const pu = getHostPathUtils();
        filePath =
          pu && typeof pu.join === "function"
            ? pu.join(profDir, "aporia-uv-lens.json")
            : String(profDir).replace(/[\\/]+$/, "") + (String(profDir).includes("\\") ? "\\" : "/") + "aporia-uv-lens.json";
      }
      return {
        io,
        filePath,
        tmpPath: filePath + ".tmp",
        bakPath: filePath + ".bak",
      };
    } catch (_) {
      return null;
    }
  }

  async function readPersistedUvLensJson() {
    const paths = resolveSentinelUvLensDiskPaths();
    if (paths) {
      for (const candidatePath of [paths.filePath, paths.bakPath]) {
        try {
          const exists = typeof paths.io.exists === "function" ? Boolean(await paths.io.exists(candidatePath)) : true;
          if (!exists) continue;
          const raw = await paths.io.readUTF8(candidatePath);
          const parsed = tryParseSentinelSessionJson(raw);
          if (parsed) return parsed;
        } catch (_) {}
      }
    }
    if (Zotero && Zotero._aaUvLensStore && Zotero._aaUvLensStore.state) {
      try {
        return JSON.parse(JSON.stringify(Zotero._aaUvLensStore.state));
      } catch (_) {}
    }
    return null;
  }

  async function writePersistedUvLensJson(uvState) {
    if (!uvState || typeof uvState !== "object") return { ok: false, error: "invalid-uv-payload" };
    const jsonText = JSON.stringify(uvState, null, 2);
    if (Zotero && Zotero._aaUvLensStore && typeof Zotero._aaUvLensStore === "object") {
      try {
        Zotero._aaUvLensStore.state = JSON.parse(jsonText);
        Zotero._aaUvLensStore.hydrated = true;
        Zotero._aaUvLensStore.lastWrittenJson = jsonText;
        if (Zotero._aaUvLensStore.listeners instanceof Set) {
          for (const fn of Array.from(Zotero._aaUvLensStore.listeners)) {
            try { fn(Zotero._aaUvLensStore.state); } catch (_) {}
          }
        }
      } catch (_) {}
    }
    const paths = resolveSentinelUvLensDiskPaths();
    if (!paths) return { ok: true, mode: "memory" };
    const op = _uvLensWriteChain.then(async () => {
      await paths.io.writeUTF8(paths.tmpPath, jsonText);
      try {
        const hasPrimary = typeof paths.io.exists === "function" ? await paths.io.exists(paths.filePath) : true;
        if (hasPrimary) {
          const prevRaw = await paths.io.readUTF8(paths.filePath);
          if (tryParseSentinelSessionJson(prevRaw)) {
            await paths.io.writeUTF8(paths.bakPath, String(prevRaw));
          }
        }
      } catch (_) {}
      if (typeof paths.io.move === "function") {
        await paths.io.move(paths.tmpPath, paths.filePath);
      } else {
        await paths.io.writeUTF8(paths.filePath, jsonText);
        if (typeof paths.io.remove === "function") {
          try { await paths.io.remove(paths.tmpPath, { ignoreAbsent: true }); } catch (_) {}
        }
      }
      return { ok: true, mode: "disk", path: paths.filePath };
    });
    _uvLensWriteChain = op.catch(() => {});
    return await op;
  }

  async function syncCrossHostSentinelPayload(remotePayload) {
    if (!core || typeof core.mergeCrossHostSentinelSyncPayload !== "function") {
      return { ok: false, error: "Sentinel core merger unavailable." };
    }
    const rem = remotePayload && typeof remotePayload === "object" ? remotePayload : {};
    const existingSession = (await readPersistedSentinelSession()) || {};
    const liveSnap = getLiveOrStoredWorkingSession();
    const working =
      (liveSnap && typeof liveSnap === "object" ? Object.assign({}, liveSnap) : null) ||
      (existingSession.working && typeof existingSession.working === "object"
        ? Object.assign({}, existingSession.working)
        : core.serializeSentinelWorkingSession({}));

    const existingUv = (await readPersistedUvLensJson()) || {};
    const localSyncPayload = {
      followUpQueue: Array.isArray(working.followUpQueue) ? working.followUpQueue : [],
      skippedWorks: Array.isArray(working.skippedWorks) ? working.skippedWorks : [],
      institutionalProxyPrefix: String(working.institutionalProxyPrefix || getPref("institutionalProxyPrefix", "") || ""),
      savedAtISO: String(working.savedAtISO || existingSession.updatedAtISO || ""),
      updatedAtISO: String(existingSession.updatedAtISO || working.savedAtISO || ""),
      uvUpdatedAtISO: String(existingUv.updatedAtISO || ""),
      uvChannelColors: existingUv.channelColors || {},
      uvDimStrength: existingUv.dimStrength !== undefined ? existingUv.dimStrength : "balanced",
      uvCustomTerms: Array.isArray(existingUv.customTerms) ? existingUv.customTerms : [],
      uvLens: existingUv,
    };

    const merged = core.mergeCrossHostSentinelSyncPayload(localSyncPayload, rem);
    const nowIso = new Date().toISOString();

    working.followUpQueue = merged.followUpQueue;
    working.skippedWorks = merged.skippedWorks;
    working.institutionalProxyPrefix = merged.institutionalProxyPrefix;
    working.savedAtISO = nowIso;
    if (merged.institutionalProxyPrefix) {
      try { setPref("institutionalProxyPrefix", merged.institutionalProxyPrefix); } catch (_) {}
    }

    await writePersistedSentinelSession(
      Object.assign({}, existingSession, {
        schema: core.SENTINEL_SESSION_SCHEMA,
        updatedAtISO: nowIso,
        working,
      })
    );

    const nextUvState = Object.assign(
      {
        schema: "aporia-uv-lens-v1",
        uvEnabled: existingUv.uvEnabled !== false,
        channels: Object.assign({ query: true, study: true, methods: true, imrad: true }, existingUv.channels || {}),
      },
      existingUv,
      {
        channelColors: Object.assign(
          { query: "teal", study: "violet", methods: "amber", imrad: "sky" },
          existingUv.channelColors || {},
          merged.uvChannelColors || {}
        ),
        dimStrength: merged.uvDimStrength || existingUv.dimStrength || "balanced",
        customTerms: Array.isArray(merged.uvCustomTerms) ? merged.uvCustomTerms : [],
        updatedAtISO: merged.uvUpdatedAtISO || nowIso,
      }
    );
    await writePersistedUvLensJson(nextUvState);

    const openWin = findOpenSentinelWindow();
    if (openWin && openWin.LibrarySentinelUI) {
      try {
        if (typeof openWin.LibrarySentinelUI.syncExternalSentinelSync === "function") {
          openWin.LibrarySentinelUI.syncExternalSentinelSync(merged);
        } else if (typeof openWin.LibrarySentinelUI.syncExternalFollowUpQueue === "function") {
          openWin.LibrarySentinelUI.syncExternalFollowUpQueue(merged.followUpQueue);
        }
      } catch (_) {}
    }
    const openDual = findOpenDualPdfWindow();
    if (openDual && openDual.SentinelDualPdfUI && typeof openDual.SentinelDualPdfUI.refreshUvLens === "function") {
      try { openDual.SentinelDualPdfUI.refreshUvLens(); } catch (_) {}
    }
    repaintAllSentinelItemPanes();

    return { ok: true, merged };
  }

  async function resolveAttachmentByMapping(spec) {
    if (!spec || typeof spec !== "object" || !Zotero.Items) return null;
    const libID =
      spec.libraryID != null && Number(spec.libraryID) > 0
        ? Number(spec.libraryID)
        : (Zotero.Libraries && Zotero.Libraries.userLibraryID) || 1;
    let att = null;
    if (spec.attachmentId != null && Number(spec.attachmentId) > 0) {
      try {
        att =
          typeof Zotero.Items.getAsync === "function"
            ? await Zotero.Items.getAsync(Number(spec.attachmentId))
            : Zotero.Items.get(Number(spec.attachmentId));
      } catch (_) {}
    }
    if (!att && spec.attachmentKey) {
      const cleanKey = String(spec.attachmentKey).trim();
      if (cleanKey) {
        try {
          att =
            typeof Zotero.Items.getByLibraryAndKeyAsync === "function"
              ? await Zotero.Items.getByLibraryAndKeyAsync(libID, cleanKey)
              : typeof Zotero.Items.getByLibraryAndKey === "function"
              ? Zotero.Items.getByLibraryAndKey(libID, cleanKey)
              : null;
        } catch (_) {}
      }
    }
    return att && !att.deleted ? att : null;
  }

  async function relinkLinkedAttachments(mappingsInput) {
    const mappings = Array.isArray(mappingsInput) ? mappingsInput : [];
    const io = getHostIoUtils();
    let relinkedCount = 0;
    let skippedMissingOnDisk = 0;
    let skippedReadOnly = 0;
    let rejectedUnsafePath = 0;

    for (let i = 0; i < mappings.length; i++) {
      const m = mappings[i];
      if (!m || typeof m !== "object") continue;
      const newPath = String(m.newPath || "").trim();
      if (!newPath || hasUnsafeTraversalPath(newPath)) {
        rejectedUnsafePath++;
        continue;
      }
      const att = await resolveAttachmentByMapping(m);
      if (!att) continue;
      if (!isLibraryEditable(att.libraryID, Zotero)) {
        skippedReadOnly++;
        continue;
      }
      const linkedConst =
        (Zotero.Attachments && typeof Zotero.Attachments.LINK_MODE_LINKED_FILE === "number")
          ? Zotero.Attachments.LINK_MODE_LINKED_FILE
          : 2;
      const attLinkMode =
        typeof att.attachmentLinkMode === "number"
          ? att.attachmentLinkMode
          : typeof att.linkMode === "number"
          ? att.linkMode
          : (typeof att.isLinkedFileAttachment === "function" && att.isLinkedFileAttachment() ? linkedConst : -1);
      if (attLinkMode !== linkedConst && attLinkMode !== 2) {
        continue;
      }
      const probePath = resolveLinkedAttachmentProbePath(newPath);
      if (!probePath || !io || typeof io.exists !== "function") {
        skippedMissingOnDisk++;
        continue;
      }
      let existsOnDisk = false;
      try {
        existsOnDisk = Boolean(await io.exists(probePath));
      } catch (_) {
        existsOnDisk = false;
      }
      if (!existsOnDisk) {
        skippedMissingOnDisk++;
        continue;
      }
      att.attachmentPath = newPath;
      if (typeof att.saveTx === "function") {
        await att.saveTx();
      }
      relinkedCount++;
    }

    return {
      ok: true,
      relinkedCount,
      skippedMissingOnDisk,
      skippedReadOnly,
      rejectedUnsafePath,
    };
  }

  async function purgePublisherAutoTags(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const filterList = Array.isArray(o.tags)
      ? o.tags.map((t) => String(typeof t === "string" ? t : (t && t.tag) || "").trim()).filter(Boolean)
      : null;
    const filterSet = filterList && filterList.length > 0 ? new Set(filterList) : null;

    let rawItems = [];
    if (o.scope && typeof o.scope.getChildItems === "function") {
      rawItems = o.scope.getChildItems() || [];
    } else if (Array.isArray(o.scope)) {
      rawItems = o.scope;
    } else if (o.collectionID && Zotero.Collections && typeof Zotero.Collections.get === "function") {
      const col = Zotero.Collections.get(Number(o.collectionID));
      rawItems = col && typeof col.getChildItems === "function" ? (col.getChildItems() || []) : [];
    } else {
      const libID = o.libraryID ? Number(o.libraryID) : resolveScopeLibraryID(o.scope);
      rawItems = Zotero.Items && typeof Zotero.Items.getAll === "function"
        ? (await Zotero.Items.getAll(libID, true, false)) || []
        : [];
    }

    let updatedItems = 0;
    let removedTagOccurrences = 0;
    let skippedReadOnly = 0;
    const coloredLower = await collectLibraryColoredTagsSet(rawItems, o.libraryID || resolveScopeLibraryID(o.scope));
    if (Array.isArray(o.coloredTags)) {
      for (let c = 0; c < o.coloredTags.length; c++) {
        const ct = String(o.coloredTags[c] || "").trim().toLowerCase();
        if (ct) coloredLower.add(ct);
      }
    }
    const protectedWorkflowRx = /^#?(?:prisma\/|tier\/|stance\/|tnt-|tpt-|slot-\d)/i;

    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      if (!it || it.deleted || typeof it.getTags !== "function" || typeof it.removeTag !== "function") continue;
      if (!isLibraryEditable(it.libraryID, Zotero)) {
        skippedReadOnly++;
        continue;
      }
      const curTags = it.getTags() || [];
      const manualOnItem = new Set();
      const autoToRemove = [];
      for (let t = 0; t < curTags.length; t++) {
        const entry = curTags[t];
        if (!entry || typeof entry !== "object") continue;
        const tg = String(entry.tag || "").trim();
        if (!tg) continue;
        const low = tg.toLowerCase();
        if (
          entry.color ||
          entry.pinned ||
          entry.position !== undefined ||
          coloredLower.has(low) ||
          coloredLower.has(low.replace(/^#+/, "")) ||
          protectedWorkflowRx.test(tg)
        ) {
          manualOnItem.add(tg);
          continue;
        }
        if (Number(entry.type) === 1) {
          if (!filterSet || filterSet.has(tg)) autoToRemove.push(tg);
        } else {
          manualOnItem.add(tg);
        }
      }
      let touched = false;
      for (let r = 0; r < autoToRemove.length; r++) {
        const tg = autoToRemove[r];
        if (manualOnItem.has(tg)) continue;
        it.removeTag(tg);
        removedTagOccurrences++;
        touched = true;
      }
      if (touched) {
        if (typeof it.saveTx === "function") await it.saveTx();
        updatedItems++;
      }
    }

    return {
      ok: true,
      updatedItems,
      removedTagOccurrences,
      skippedReadOnly,
    };
  }

  async function locateOcrmypdfBinary(io) {
    if (!io || typeof io.exists !== "function") return "";
    const candidates = ["/usr/bin/ocrmypdf", "/usr/local/bin/ocrmypdf", "/opt/homebrew/bin/ocrmypdf"];
    const customPref = String(getPref("ocrmypdfPath", "") || "").trim();
    if (customPref && !hasUnsafeTraversalPath(customPref) && (customPref.startsWith("/") || /^[A-Za-z]:\\/.test(customPref))) {
      candidates.unshift(customPref);
    }
    for (let i = 0; i < candidates.length; i++) {
      try {
        if (await io.exists(candidates[i])) return candidates[i];
      } catch (_) {}
    }
    return "";
  }

  async function ocrAttachmentInPlace(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const io = getHostIoUtils();
    const installHint =
      "ocrmypdf was not found in /usr/bin/ocrmypdf or /usr/local/bin/ocrmypdf. Install ocrmypdf (e.g. `sudo dnf install ocrmypdf` on Fedora, `sudo apt install ocrmypdf` on Debian/Ubuntu, or `brew install ocrmypdf` on macOS) or run 🧠 Vision Triage in Taxonomy Triage (L2).";
    if (!io || typeof io.exists !== "function") {
      return { ok: false, error: "IOUtils unavailable in this environment.", installHint };
    }
    const ocrmypdfBin = await locateOcrmypdfBinary(io);
    if (!ocrmypdfBin) {
      return {
        ok: false,
        missingBinary: true,
        error: "ocrmypdf is not installed.",
        installHint,
      };
    }

    const att = await resolveAttachmentByMapping(o);
    if (!att) {
      return { ok: false, error: "Target Zotero PDF attachment not found." };
    }
    if (!isLibraryEditable(att.libraryID, Zotero)) {
      return { ok: false, skippedReadOnly: true, error: "Attachment belongs to a read-only Zotero library." };
    }
    let pdfPath = "";
    if (typeof att.getFilePathAsync === "function") {
      try { pdfPath = String((await att.getFilePathAsync()) || "").trim(); } catch (_) {}
    }
    if (!pdfPath && att.attachmentPath) {
      pdfPath = resolveLinkedAttachmentProbePath(att.attachmentPath);
    }
    if (!pdfPath || hasUnsafeTraversalPath(pdfPath) || !(await io.exists(pdfPath))) {
      return { ok: false, error: "Attachment PDF file is missing on disk." };
    }

    const bakPath = pdfPath + ".aporia-pre-ocr.bak";
    const tmpOutPath = pdfPath + ".aporia-ocr.tmp.pdf";

    try {
      if (typeof io.copy === "function") {
        await io.copy(pdfPath, bakPath);
      } else if (typeof io.read === "function" && typeof io.write === "function") {
        const bytes = await io.read(pdfPath);
        await io.write(bakPath, bytes);
      } else if (typeof io.readUTF8 === "function" && typeof io.writeUTF8 === "function") {
        const raw = await io.readUTF8(pdfPath);
        await io.writeUTF8(bakPath, raw);
      }

      const args = ["--skip-text", pdfPath, tmpOutPath];
      let ranExec = false;
      if (Zotero.Utilities && Zotero.Utilities.Internal && typeof Zotero.Utilities.Internal.exec === "function") {
        await Zotero.Utilities.Internal.exec(ocrmypdfBin, args);
        ranExec = true;
      } else {
        let subproc = typeof globalThis !== "undefined" && globalThis.Subprocess ? globalThis.Subprocess : null;
        if (!subproc && typeof ChromeUtils !== "undefined" && typeof ChromeUtils.importESModule === "function") {
          try {
            const mod = ChromeUtils.importESModule("resource://gre/modules/Subprocess.sys.mjs");
            subproc = mod && mod.Subprocess ? mod.Subprocess : null;
          } catch (_) {}
        }
        if (subproc && typeof subproc.call === "function") {
          const proc = await subproc.call({ command: ocrmypdfBin, arguments: args });
          const res = proc && typeof proc.wait === "function" ? await proc.wait() : null;
          if (res && typeof res.exitCode === "number" && res.exitCode !== 0) {
            throw new Error("ocrmypdf exited with code " + res.exitCode);
          }
          ranExec = true;
        }
      }
      if (!ranExec) {
        return { ok: false, error: "Subprocess runner unavailable in Zotero runtime.", installHint };
      }
      if (!(await io.exists(tmpOutPath))) {
        return { ok: false, error: "ocrmypdf did not produce an output PDF." };
      }
      if (typeof io.move === "function") {
        await io.move(tmpOutPath, pdfPath);
      } else if (typeof io.read === "function" && typeof io.write === "function") {
        const outBytes = await io.read(tmpOutPath);
        await io.write(pdfPath, outBytes);
        if (typeof io.remove === "function") {
          try { await io.remove(tmpOutPath, { ignoreAbsent: true }); } catch (_) {}
        }
      }

      if (Zotero.Fulltext && typeof Zotero.Fulltext.indexItems === "function") {
        await Zotero.Fulltext.indexItems([att.id]);
      }

      return {
        ok: true,
        attachmentId: att.id,
        attachmentKey: String(att.key || ""),
        pdfPath,
        backupPath: bakPath,
        binary: ocrmypdfBin,
      };
    } catch (err) {
      if (io && typeof io.remove === "function") {
        try { await io.remove(tmpOutPath, { ignoreAbsent: true }); } catch (_) {}
      }
      return {
        ok: false,
        error: "ocrmypdf failed: " + String((err && err.message) || err),
      };
    }
  }

  function validateSentinelLoopbackSyncReq(request) {
    const req = request && typeof request === "object" ? request : {};
    const method = String(req.method || "GET").toUpperCase();
    const hasHeadersObj = Boolean(req.headers && typeof req.headers === "object");
    const hdrs = {};
    if (hasHeadersObj) {
      for (const k of Object.keys(req.headers)) {
        hdrs[String(k).toLowerCase()] = String(req.headers[k] == null ? "" : req.headers[k]).trim();
      }
    }

    if (hdrs.host) {
      const hostVal = hdrs.host.toLowerCase();
      if (!/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/.test(hostVal)) {
        return [403, "application/json", JSON.stringify({ ok: false, error: "Forbidden Host header (loopback required)" })];
      }
    }

    const isAllowedOriginVal = (val) => {
      const o = String(val || "").trim().toLowerCase();
      return (
        o === "app://obsidian.md" ||
        o === "capacitor://localhost" ||
        /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?(?:\/|$)/.test(o)
      );
    };
    if (hdrs.origin && !isAllowedOriginVal(hdrs.origin)) {
      return [403, "application/json", JSON.stringify({ ok: false, error: "Forbidden Origin header" })];
    }
    if (hdrs.referer && !isAllowedOriginVal(hdrs.referer)) {
      return [403, "application/json", JSON.stringify({ ok: false, error: "Forbidden Referer header" })];
    }

    const hasAllow = (hdrs["zotero-allowed-request"] || "") === "1";
    const hasApiVerFallback = Boolean(hdrs["zotero-api-version"] && !hdrs.origin && !hdrs["sec-fetch-site"]);
    if (method === "POST") {
      if (!hasAllow) {
        return [403, "application/json", JSON.stringify({ ok: false, error: "Missing Zotero-Allowed-Request header" })];
      }
    } else if (hasHeadersObj && !hasAllow && !hasApiVerFallback) {
      return [403, "application/json", JSON.stringify({ ok: false, error: "Missing Zotero-Allowed-Request header" })];
    }

    const maxBodyBytes = 2 * 1024 * 1024;
    if (method === "POST" || method === "PUT" || method === "PATCH") {
      const cl = Number(hdrs["content-length"]);
      if (Number.isFinite(cl) && cl > maxBodyBytes) {
        return [413, "application/json", JSON.stringify({ ok: false, error: "Payload exceeds 2 MiB limit" })];
      }
      if (typeof req.data === "string") {
        const byteLen = typeof TextEncoder === "function" ? new TextEncoder().encode(req.data).length : req.data.length;
        if (byteLen > maxBodyBytes) {
          return [413, "application/json", JSON.stringify({ ok: false, error: "Payload exceeds 2 MiB limit" })];
        }
      } else if (req.data && typeof req.data === "object") {
        try {
          if (JSON.stringify(req.data).length > maxBodyBytes) {
            return [413, "application/json", JSON.stringify({ ok: false, error: "Payload exceeds 2 MiB limit" })];
          }
        } catch (_) {}
      }
    }
    return null;
  }

  async function dispatchSentinelSyncAction(bodyInput) {
    const body = bodyInput && typeof bodyInput === "object" ? bodyInput : {};
    const action = String(body.action || "sentinel-session-sync").trim();

    if (action === "sentinel-session-sync") {
      const incoming = body.payload && typeof body.payload === "object" ? body.payload : body;
      const res = await syncCrossHostSentinelPayload(incoming);
      if (!res.ok) return { status: 500, payload: res };
      return { status: 200, payload: { ok: true, action, merged: res.merged } };
    }

    if (action === "relink-attachments") {
      const res = await relinkLinkedAttachments(body.mappings);
      return { status: 200, payload: Object.assign({ action }, res) };
    }

    if (action === "merge-tags") {
      let scope = undefined;
      if (body.collectionID && Zotero.Collections && typeof Zotero.Collections.get === "function") {
        scope = Zotero.Collections.get(Number(body.collectionID)) || undefined;
      } else if (body.libraryID) {
        scope = { libraryID: Number(body.libraryID) };
      }
      if (Array.isArray(body.merges) && body.merges.length > 0) {
        let updatedItems = 0;
        let skippedReadOnly = 0;
        for (let i = 0; i < body.merges.length; i++) {
          const mg = body.merges[i];
          if (!mg || typeof mg !== "object") continue;
          const r = await mergeTagCollisionGroup(mg.variants, mg.canonicalTag, scope);
          updatedItems += Number(r.updatedItems) || 0;
          skippedReadOnly += Number(r.skippedReadOnly) || 0;
        }
        return { status: 200, payload: { ok: true, action, updatedItems, skippedReadOnly } };
      }
      const res = await mergeTagCollisionGroup(body.variants, body.canonicalTag, scope);
      return {
        status: 200,
        payload: {
          ok: true,
          action,
          updatedItems: Number(res.updatedItems) || 0,
          skippedReadOnly: Number(res.skippedReadOnly) || 0,
          canonicalTag: res.canonicalTag || String(body.canonicalTag || ""),
        },
      };
    }

    if (action === "purge-auto-tags") {
      const res = await purgePublisherAutoTags({
        tags: body.tags,
        libraryID: body.libraryID,
        collectionID: body.collectionID,
      });
      return { status: 200, payload: Object.assign({ action }, res) };
    }

    if (action === "ocr-attachment-inplace") {
      const res = await ocrAttachmentInPlace({
        attachmentKey: body.attachmentKey,
        attachmentId: body.attachmentId,
        libraryID: body.libraryID,
      });
      return { status: 200, payload: Object.assign({ action }, res) };
    }

    return {
      status: 400,
      payload: { ok: false, error: "Unsupported sentinel-sync action: " + action },
    };
  }

  const SentinelSyncEndpoint = function () {};
  SentinelSyncEndpoint.prototype = {
    supportedMethods: ["GET", "POST"],
    permitBookmarklet: false,
    init: async function (request) {
      try {
        const guardErr = validateSentinelLoopbackSyncReq(request);
        if (guardErr) return guardErr;
        const method = String((request && request.method) || "GET").toUpperCase();
        if (method === "GET") {
          return [
            200,
            "application/json",
            JSON.stringify({
              ok: true,
              endpoint: "/aporia-atelier/sentinel-sync",
              addonID: typeof addonID === "string" ? addonID : PLUGIN_ID,
              version: typeof addonVersion !== "undefined" ? addonVersion : DEFAULT_VERSION,
              actions: [
                "sentinel-session-sync",
                "relink-attachments",
                "merge-tags",
                "purge-auto-tags",
                "ocr-attachment-inplace",
              ],
            }),
          ];
        }
        let parsedBody = {};
        if (request && typeof request.data === "string" && request.data.trim()) {
          try {
            parsedBody = JSON.parse(request.data);
          } catch (_) {
            return [400, "application/json", JSON.stringify({ ok: false, error: "Invalid JSON request body" })];
          }
        } else if (request && request.data && typeof request.data === "object") {
          parsedBody = request.data;
        }
        const out = await dispatchSentinelSyncAction(parsedBody);
        return [out.status, "application/json", JSON.stringify(out.payload)];
      } catch (err) {
        return [
          500,
          "application/json",
          JSON.stringify({ ok: false, error: String((err && err.message) || err) }),
        ];
      }
    },
  };

  function registerSentinelSyncEndpoint() {
    if (!Zotero || !Zotero.Server) return false;
    if (!Zotero.Server.Endpoints) Zotero.Server.Endpoints = {};
    Zotero.Server.Endpoints["/aporia-atelier/sentinel-sync"] = SentinelSyncEndpoint;
    return true;
  }

  function unregisterSentinelSyncEndpoint() {
    try {
      if (
        Zotero &&
        Zotero.Server &&
        Zotero.Server.Endpoints &&
        Zotero.Server.Endpoints["/aporia-atelier/sentinel-sync"] === SentinelSyncEndpoint
      ) {
        delete Zotero.Server.Endpoints["/aporia-atelier/sentinel-sync"];
      }
    } catch (_) {}
  }

  async function listItemsForCoCitationScope(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const maxCohort = Number(o.maxItems) > 0 ? Math.min(50, Math.floor(Number(o.maxItems))) : 20;
    let scope = undefined;
    let scopeLabel = "My Library";
    if (o.collectionID && Zotero.Collections && typeof Zotero.Collections.get === "function") {
      const col = Zotero.Collections.get(Number(o.collectionID));
      if (col) {
        scope = col;
        scopeLabel = String(col.name || "Selected Collection");
      }
    } else if (!o.libraryID) {
      try {
        const zp = Zotero.getActiveZoteroPane?.();
        const activeCol =
          (zp && typeof zp.getSelectedCollections === "function" && zp.getSelectedCollections()?.[0]) ||
          (zp && typeof zp.getSelectedCollection === "function" && zp.getSelectedCollection()) ||
          null;
        if (activeCol && typeof activeCol.getChildItems === "function") {
          scope = activeCol;
          scopeLabel = String(activeCol.name || "Active Collection");
        }
      } catch (_) {}
    }
    if (!scope && o.libraryID) {
      scope = { libraryID: Number(o.libraryID) };
      const libObj = Zotero.Libraries && typeof Zotero.Libraries.get === "function" ? Zotero.Libraries.get(Number(o.libraryID)) : null;
      if (libObj && libObj.name) scopeLabel = String(libObj.name);
    }
    const { rows } = await collectItemsForScope(scope);
    const scholarly = rows.filter((r) => r && (r.doi || r.title));
    return {
      scopeLabel,
      totalInScope: scholarly.length,
      items: scholarly.slice(0, maxCohort),
    };
  }

  async function pickAndReadStructuredBibFile(parentWin) {
    const hostWin =
      (parentWin && typeof parentWin === "object" ? parentWin : null) ||
      findOpenSentinelWindow() ||
      (Zotero.getMainWindow && Zotero.getMainWindow()) ||
      null;
    const dialogTitle = "Load .ris / .bib / .nbib Bibliography File for Pre-Import Screening";
    let chosenPath = "";
    try {
      let usedModernPicker = false;
      if (typeof ChromeUtils !== "undefined" && typeof ChromeUtils.importESModule === "function") {
        try {
          const mod = ChromeUtils.importESModule("chrome://zotero/content/modules/filePicker.mjs");
          const FP = mod && mod.FilePicker;
          if (typeof FP === "function") {
            usedModernPicker = true;
            const fp = new FP();
            fp.init(hostWin, dialogTitle, fp.modeOpen);
            if (typeof fp.appendFilter === "function") {
              fp.appendFilter("Bibliography Exports (*.ris; *.bib; *.bibtex; *.nbib; *.medline; *.txt)", "*.ris; *.bib; *.bibtex; *.nbib; *.medline; *.txt");
              fp.appendFilter("RIS Files (*.ris)", "*.ris");
              fp.appendFilter("BibTeX Files (*.bib; *.bibtex)", "*.bib; *.bibtex");
              fp.appendFilter("PubMed MEDLINE (*.nbib; *.medline)", "*.nbib; *.medline");
            }
            const rv = await fp.show();
            if (rv !== fp.returnOK || !fp.file) {
              return { ok: false, cancelled: true };
            }
            chosenPath = typeof fp.file === "string" ? fp.file : String(fp.file.path || "");
          }
        } catch (_) {
          usedModernPicker = false;
        }
      }

      if (!usedModernPicker && typeof Components !== "undefined" && Components.classes && Components.classes["@mozilla.org/filepicker;1"]) {
        const nsIFP = Components.interfaces.nsIFilePicker;
        const fp = Components.classes["@mozilla.org/filepicker;1"].createInstance(nsIFP);
        const pgz =
          (hostWin && hostWin.AporiaPipelineGuideZotero) ||
          (typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null) ||
          Zotero.AporiaPipelineGuideZotero ||
          null;
        if (pgz && typeof pgz.initZoteroFilePicker === "function") {
          pgz.initZoteroFilePicker(fp, hostWin, dialogTitle, nsIFP.modeOpen);
        } else {
          fp.init((hostWin && hostWin.browsingContext) || hostWin, dialogTitle, nsIFP.modeOpen);
        }
        if (typeof fp.appendFilter === "function") {
          fp.appendFilter("Bibliography Exports (*.ris; *.bib; *.bibtex; *.nbib; *.medline; *.txt)", "*.ris; *.bib; *.bibtex; *.nbib; *.medline; *.txt");
        }
        const rv = await new Promise((resolve) => fp.open(resolve));
        if (rv !== nsIFP.returnOK || !fp.file || !fp.file.path) {
          return { ok: false, cancelled: true };
        }
        chosenPath = String(fp.file.path);
      }

      if (!chosenPath) {
        return { ok: false, error: "File picker unavailable in this environment." };
      }
      const io = getHostIoUtils();
      let text = "";
      if (io && typeof io.readUTF8 === "function") {
        text = String((await io.readUTF8(chosenPath)) || "");
      } else if (Zotero.File && typeof Zotero.File.getContentsAsync === "function") {
        text = String((await Zotero.File.getContentsAsync(chosenPath)) || "");
      } else {
        return { ok: false, error: "IOUtils.readUTF8 unavailable in this environment." };
      }
      const filename = chosenPath.split(/[/\\]/).filter(Boolean).pop() || chosenPath;
      return { ok: true, path: chosenPath, filename, text };
    } catch (err) {
      return { ok: false, error: "Could not read bibliography export: " + String((err && err.message) || err) };
    }
  }

  function convertLocalPathToFileUri(filePath) {
    const clean = String(filePath || "").trim();
    if (!clean) return "";
    try {
      const pu = getHostPathUtils();
      if (pu && typeof pu.toFileURI === "function") {
        return pu.toFileURI(clean);
      }
    } catch (_) {}
    try {
      if (typeof Services !== "undefined" && Services.io && typeof Services.io.newFileURI === "function" && typeof FileUtils !== "undefined" && FileUtils.File) {
        return Services.io.newFileURI(new FileUtils.File(clean)).spec;
      }
    } catch (_) {}
    if (/^[A-Za-z]:[\\/]/.test(clean)) {
      return "file:///" + encodeURI(clean.replace(/\\/g, "/"));
    }
    return "file://" + encodeURI(clean.startsWith("/") ? clean : ("/" + clean));
  }

  async function resolveDualPdfSourceDescriptor(itemOrSpec) {
    if (!itemOrSpec) return null;
    if (typeof itemOrSpec === "object" && itemOrSpec.isLocalFile && itemOrSpec.filePath) {
      const fn = String(itemOrSpec.filePath).split(/[/\\]/).filter(Boolean).pop() || "Local PDF";
      return {
        id: "local:" + itemOrSpec.filePath,
        isLocalFile: true,
        itemID: null,
        attachmentID: null,
        key: "",
        attachmentKey: "",
        libraryID: null,
        libraryName: "Local Disk",
        title: String(itemOrSpec.title || fn),
        creators: "",
        year: "",
        citekey: "",
        doi: "",
        filePath: String(itemOrSpec.filePath),
        fileUrl: convertLocalPathToFileUri(itemOrSpec.filePath),
        hasPdf: true,
        hasNote: false,
      };
    }

    const loadItem = async (id) =>
      Zotero.Items
        ? (typeof Zotero.Items.getAsync === "function" ? await Zotero.Items.getAsync(id) : null) || Zotero.Items.get(id)
        : null;

    let rawItem = null;
    if (typeof itemOrSpec === "number" || typeof itemOrSpec === "string") {
      const num = Number(itemOrSpec);
      if (Number.isFinite(num) && num > 0) rawItem = await loadItem(num);
    } else if (typeof itemOrSpec === "object") {
      if (typeof itemOrSpec.getField === "function" || typeof itemOrSpec.isPDFAttachment === "function" || typeof itemOrSpec.isRegularItem === "function") {
        rawItem = itemOrSpec;
      } else if (itemOrSpec.attachmentID || itemOrSpec.itemID) {
        rawItem = await loadItem(itemOrSpec.itemID || itemOrSpec.attachmentID);
      }
    }
    if (!rawItem || rawItem.deleted) return null;

    let parentItem = rawItem;
    let pdfAtt = null;
    const isAtt = Boolean(
      (typeof rawItem.isAttachment === "function" && rawItem.isAttachment()) ||
      (typeof rawItem.isPDFAttachment === "function" && rawItem.isPDFAttachment()) ||
      rawItem.itemType === "attachment"
    );
    if (isAtt) {
      pdfAtt = rawItem;
      if (rawItem.parentID) {
        const p = await loadItem(rawItem.parentID);
        if (p && !p.deleted) parentItem = p;
      }
    } else if (typeof rawItem.getAttachments === "function") {
      const attIds = rawItem.getAttachments() || [];
      for (let i = 0; i < attIds.length; i++) {
        const a = await loadItem(attIds[i]);
        if (a && !a.deleted && typeof a.isPDFAttachment === "function" && a.isPDFAttachment()) {
          pdfAtt = a;
          break;
        }
      }
    }

    const isParentRegular = parentItem && typeof parentItem.isRegularItem === "function" && parentItem.isRegularItem();
    const norm = isParentRegular ? normalizeZoteroItem(parentItem, Zotero) : null;
    let filePath = "";
    if (pdfAtt && typeof pdfAtt.getFilePathAsync === "function") {
      try {
        filePath = String((await pdfAtt.getFilePathAsync()) || "").trim();
      } catch (_) {}
    }
    if (!filePath && pdfAtt && pdfAtt.attachmentPath) {
      filePath = resolveLinkedAttachmentProbePath(pdfAtt.attachmentPath);
    }

    const libID = Number((parentItem && parentItem.libraryID) || (Zotero.Libraries && Zotero.Libraries.userLibraryID) || 1);
    const libObj = Zotero.Libraries && typeof Zotero.Libraries.get === "function" ? Zotero.Libraries.get(libID) : null;
    const libraryName = String((libObj && libObj.name) || "My Library");
    const title = (norm && norm.title) || safeGetField(parentItem, "title") || (pdfAtt && safeGetField(pdfAtt, "title")) || "Selected Document";
    const firstCreator = norm && norm.creators ? String(norm.creators).split(",")[0].trim() : "";
    const authorYear = [firstCreator, norm && norm.year ? ("(" + norm.year + ")") : ""].filter(Boolean).join(" ");

    return {
      id: "item:" + (parentItem ? parentItem.id : rawItem.id),
      isLocalFile: false,
      itemID: isParentRegular ? parentItem.id : (pdfAtt ? pdfAtt.id : rawItem.id),
      attachmentID: pdfAtt ? pdfAtt.id : null,
      key: (norm && norm.key) || String((parentItem && parentItem.key) || ""),
      attachmentKey: pdfAtt ? String(pdfAtt.key || "") : "",
      libraryID: libID,
      libraryName,
      title,
      authorYear,
      label: authorYear ? (authorYear + " — " + title.slice(0, 42)) : title.slice(0, 52),
      creators: (norm && norm.creators) || "",
      year: (norm && norm.year) || "",
      citekey: (norm && norm.citekey) || "",
      doi: (norm && norm.doi) || "",
      abstractText: (norm && norm.abstractNote) || "",
      filePath,
      fileUrl: filePath ? convertLocalPathToFileUri(filePath) : "",
      hasPdf: Boolean(pdfAtt || (norm && norm.hasPdf)),
      hasNote: Boolean(norm && norm.hasLitNote),
    };
  }

  async function getDualPdfComparisonPages(sourceSpec) {
    const desc =
      sourceSpec && typeof sourceSpec === "object" && (sourceSpec.fileUrl !== undefined || sourceSpec.isLocalFile)
        ? sourceSpec
        : await resolveDualPdfSourceDescriptor(sourceSpec);
    if (!desc) return { ok: false, pages: [], fullText: "", descriptor: null };

    let fullText = "";
    if (desc.isLocalFile && desc.filePath) {
      const loc = await readLocalFileFulltext(desc.filePath);
      fullText = String((loc && loc.text) || "").trim();
    } else if (desc.attachmentID && Zotero.Items) {
      const att =
        (typeof Zotero.Items.getAsync === "function" ? await Zotero.Items.getAsync(desc.attachmentID) : null) ||
        Zotero.Items.get(desc.attachmentID);
      if (att) fullText = await readPdfAttachmentFulltextSilent(att);
    } else if (desc.itemID && Zotero.Items) {
      const it =
        (typeof Zotero.Items.getAsync === "function" ? await Zotero.Items.getAsync(desc.itemID) : null) ||
        Zotero.Items.get(desc.itemID);
      if (it && typeof it.getAttachments === "function") {
        const attIds = it.getAttachments() || [];
        for (let i = 0; i < attIds.length; i++) {
          const att =
            (typeof Zotero.Items.getAsync === "function" ? await Zotero.Items.getAsync(attIds[i]) : null) ||
            Zotero.Items.get(attIds[i]);
          if (att && !att.deleted && typeof att.isPDFAttachment === "function" && att.isPDFAttachment()) {
            fullText = await readPdfAttachmentFulltextSilent(att);
            if (fullText) break;
          }
        }
      }
    }

    if (!fullText && desc.abstractText) {
      fullText = "[Abstract]\n" + desc.abstractText;
    }

    const rawPages = fullText
      ? (fullText.includes("\f")
          ? fullText.split("\f")
          : fullText.split(/\n{3,}/).reduce((acc, para) => {
              const cleanP = para.trim();
              if (!cleanP) return acc;
              if (!acc.length || acc[acc.length - 1].length > 2600) acc.push(cleanP);
              else acc[acc.length - 1] += "\n\n" + cleanP;
              return acc;
            }, []))
      : [];

    const pages = [];
    for (let i = 0; i < rawPages.length; i++) {
      const txt = String(rawPages[i] || "").trim();
      if (!txt) continue;
      pages.push({ pageNumber: pages.length + 1, text: txt });
    }

    return {
      ok: true,
      descriptor: desc,
      fullText,
      pages,
    };
  }

  async function openItemNoteInZotero(itemID) {
    if (!itemID || !Zotero.Items) return { ok: false, error: "Select a Zotero item first." };
    const loadItem = async (id) =>
      (typeof Zotero.Items.getAsync === "function" ? await Zotero.Items.getAsync(id) : null) || Zotero.Items.get(id);
    try {
      const item = await loadItem(Number(itemID));
      if (!item || item.deleted) return { ok: false, error: "Zotero item not found." };
      let noteId = null;
      if (typeof item.isNote === "function" && item.isNote()) {
        noteId = item.id;
      } else if (typeof item.getNotes === "function") {
        const noteIds = item.getNotes() || [];
        for (let i = 0; i < noteIds.length; i++) {
          const n = await loadItem(noteIds[i]);
          if (n && !n.deleted) {
            noteId = n.id;
            break;
          }
        }
      }
      if (!noteId && Zotero.Item && isLibraryEditable(item.libraryID, Zotero) && typeof item.isRegularItem === "function" && item.isRegularItem()) {
        const created = new Zotero.Item("note");
        created.libraryID = item.libraryID || (Zotero.Libraries && Zotero.Libraries.userLibraryID) || 1;
        created.parentID = item.id;
        const safeTitle = escapeSentinelNoteHtml(safeGetField(item, "title") || "Comparison Notes");
        const initHtml = "<h1>Comparison Notes — " + safeTitle + "</h1><p></p>";
        if (typeof created.setNote === "function") created.setNote(initHtml);
        else created.note = initHtml;
        if (typeof created.saveTx === "function") await created.saveTx();
        noteId = created.id;
      }
      const zp = Zotero.getActiveZoteroPane?.();
      const targetSelectId = noteId || item.id;
      if (zp) {
        if (typeof zp.selectItem === "function") await zp.selectItem(targetSelectId);
        else if (typeof zp.selectItems === "function") await zp.selectItems([targetSelectId]);
        if (noteId && typeof zp.openNoteWindow === "function") {
          zp.openNoteWindow(noteId);
        }
      }
      return { ok: true, noteID: noteId, itemID: item.id };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  }

  function findOpenDualPdfWindow() {
    try {
      if (_dualPdfWin && !_dualPdfWin.closed) return _dualPdfWin;
      if (typeof Services !== "undefined" && Services.wm && typeof Services.wm.getMostRecentWindow === "function") {
        const w = Services.wm.getMostRecentWindow("zls-dual-pdf-window");
        if (w && !w.closed) return w;
      }
    } catch (_) {}
    return null;
  }

  function openDualPdfComparison(itemsOrOpts) {
    let opts = {};
    if (Array.isArray(itemsOrOpts)) {
      opts = { items: itemsOrOpts.slice(0, 2) };
    } else if (itemsOrOpts && typeof itemsOrOpts === "object") {
      if (typeof itemsOrOpts.getField === "function" || typeof itemsOrOpts.isRegularItem === "function") {
        opts = { items: [itemsOrOpts] };
      } else {
        opts = Object.assign({}, itemsOrOpts);
      }
    }

    let seedItems = Array.isArray(opts.items) ? opts.items.filter(Boolean).slice(0, 2) : [];
    if (!seedItems.length) {
      if (opts.leftItem || opts.rightItem) {
        if (opts.leftItem) seedItems.push(opts.leftItem);
        if (opts.rightItem) seedItems.push(opts.rightItem);
      } else {
        try {
          const zp = Zotero.getActiveZoteroPane?.();
          const sel = (zp && typeof zp.getSelectedItems === "function" && zp.getSelectedItems()) || [];
          if (sel.length > 0) seedItems = sel.slice(0, 2);
        } catch (_) {}
        if (seedItems.length < 2 && Zotero.Reader && Array.isArray(Zotero.Reader._readers)) {
          for (let i = 0; i < Zotero.Reader._readers.length && seedItems.length < 2; i++) {
            const r = Zotero.Reader._readers[i];
            if (r && r.itemID && !r._isTabClosed) {
              const already = seedItems.some((s) => (s && s.id === r.itemID) || Number(s) === Number(r.itemID));
              if (!already) seedItems.push(r.itemID);
            }
          }
        }
      }
    }

    const extractPassableId = (x) => {
      if (x === null || x === undefined) return null;
      if (typeof x === "number" || typeof x === "string") return x;
      if (typeof x === "object") {
        if (x.isLocalFile && x.filePath) return { isLocalFile: true, filePath: x.filePath, title: x.title || "" };
        if (x.id !== undefined && typeof x.getField === "function") return x.id;
        if (x.itemID !== undefined && x.itemID !== null) return x.itemID;
        if (x.attachmentID !== undefined && x.attachmentID !== null) return x.attachmentID;
        if (x.id !== undefined && typeof x.id === "number") return x.id;
      }
      return null;
    };

    const args = {
      leftSource: opts.leftItem ? extractPassableId(opts.leftItem) : extractPassableId(seedItems[0]),
      rightSource: opts.rightItem ? extractPassableId(opts.rightItem) : extractPassableId(seedItems[1]),
      uvSkimEnabled: opts.uvSkimEnabled,
      syncScroll: opts.syncScroll !== false,
    };

    const existing = findOpenDualPdfWindow();
    if (existing) {
      _dualPdfWin = existing;
      existing.focus();
      if (existing.SentinelDualPdfUI && typeof existing.SentinelDualPdfUI.applyArgs === "function") {
        existing.SentinelDualPdfUI.applyArgs(args);
      }
      return existing;
    }

    const hostWin =
      (opts.parentWin && typeof opts.parentWin.openDialog === "function" ? opts.parentWin : null) ||
      findOpenSentinelWindow() ||
      Zotero.getMainWindow?.();
    if (!hostWin || typeof hostWin.openDialog !== "function") return null;

    _dualPdfWin = hostWin.openDialog(
      "chrome://library-sentinel/content/dual-pdf-window.xhtml",
      "zls-dual-pdf-window",
      "chrome,dialog=no,resizable=yes,centerscreen,width=1340,height=820",
      args
    );
    return _dualPdfWin;
  }

  Zotero.LibrarySentinel = {
    core,
    getPref,
    setPref,
    readPersistedSentinelSession,
    writePersistedSentinelSession,
    readPersistedUvLensJson,
    writePersistedUvLensJson,
    syncCrossHostSentinelPayload,
    dispatchSentinelSyncAction,
    relinkLinkedAttachments,
    purgePublisherAutoTags,
    ocrAttachmentInPlace,
    auditLibrary,
    getCachedAuditItems: () => _cachedAuditItems.slice(),
    getChronicleLevelReport,
    openPrismaFlowDiagram,
    listItemsForCoCitationScope,
    pickAndReadStructuredBibFile,
    resolveDualPdfSourceDescriptor,
    getDualPdfComparisonPages,
    openItemNoteInZotero,
    openDualPdfComparison,
    applyApa7TitleToItem,
    checkPreprintUpgrade,
    applyPreprintUpgradeToItem,
    applyMetadataGapFillToItem,
    searchCitationChaser,
    importChasedReference,
    importFrontierCandidate: importChasedReference,
    undoImportedItem,
    linkItemsInZotero,
    areItemsLinkedInZotero,
    listEditableCollections,
    listDestinationLibraries,
    createCollectionInLibrary,
    getRecentImportDestinations,
    recordRecentImportDestination,
    ensureFrontierInboxCollection,
    getActiveStudyFrontierSeeds,
    getSelectedZoteroSeedItem,
    listAnchorPaperItems,
    listHarvestableSources,
    harvestBibliographyFromItem,
    harvestBibliographyFromLocalPath,
    pickAndHarvestLocalFile,
    resolveOpenAlexWorkForItem,
    openItemPdfInReader,
    openItemInTaxonomyTriage,
    triageSessionCohortInTaxonomyTriage,
    saveMarkdownAsZoteroSessionNote,
    saveTextFileViaZoteroPicker,
    convertSentinelMarkdownToNoteHtml,
    getSessionSummary,
    openFollowUpQueue,
    findQueuedFollowUpItem,
    queueFollowUpItem,
    unqueueFollowUpItem,
    triageActiveSession,
    triageActiveSentinelSession: triageActiveSession,
    mergeTagCollisionGroup,
    applyAttachmentFilename,
    syncCustomColumn,
    syncAutoRenameObserver,
    setReaderUvEnabled,
    syncReaderUvRendering,
    stepReaderUvHit,
    openWindow,
    openArticleBrowserWindow,
    openSentinelArticleBrowserWindow: openArticleBrowserWindow,
    hooks: {
      async onStartup() {
        void readPersistedSentinelSession();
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
        registerSentinelSyncEndpoint();
        try { ((typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) || Zotero.AporiaPipelineGuideZotero)?.registerAporiaLocalBridgeOwner?.(Zotero, { ownerId: addonID || PLUGIN_ID, addonVersion: typeof addonVersion !== "undefined" ? addonVersion : "1.3.0" }); } catch (_) {}
      },
      async onMainWindowLoad(win) {
        win?.MozXULElement?.insertFTLIfNeeded?.("library-sentinel.ftl");
        _menusConsolidated = isMenuConsolidated();
        if (!_usingMenuManager) {
          registerMenusOnWindow(win);
        }
        bindMainWindowReaderTabWatch(win);
        syncOpenReadersToolbarButtons();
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
        if (_dualPdfWin) {
          try { if (!_dualPdfWin.closed) _dualPdfWin.close(); } catch (_) {}
          _dualPdfWin = null;
        }
        try {
          if (typeof Services !== "undefined" && Services.wm) {
            if (typeof Services.wm.getEnumerator === "function") {
              for (const wType of ["zls-sentinel-window", "zls-article-browser-window", "zls-dual-pdf-window"]) {
                const en = Services.wm.getEnumerator(wType);
                while (en && en.hasMoreElements()) {
                  const w = en.getNext();
                  try { if (w && !w.closed) w.close(); } catch (_) {}
                }
              }
            } else if (typeof Services.wm.getMostRecentWindow === "function") {
              for (const wType of ["zls-sentinel-window", "zls-dual-pdf-window"]) {
                const w = Services.wm.getMostRecentWindow(wType);
                if (w && !w.closed) w.close();
              }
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
        unregisterSentinelSyncEndpoint();
        try { ((typeof AporiaPipelineGuideZotero !== "undefined" && AporiaPipelineGuideZotero) || Zotero.AporiaPipelineGuideZotero)?.unregisterAporiaLocalBridgeOwner?.(Zotero, addonID || PLUGIN_ID); } catch (_) {}
        if (Zotero.ResearcherSuiteRegistry && typeof Zotero.ResearcherSuiteRegistry.unregisterPlugin === "function") {
          try { Zotero.ResearcherSuiteRegistry.unregisterPlugin(PLUGIN_ID); } catch (_) {}
        }
      },
    },
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
