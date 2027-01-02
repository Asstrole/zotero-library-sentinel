"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const sentinelAdapter = require("../addon/content/zotero-sentinel.js");
const sentinelCore = require("../addon/content/sentinel-core.js");
const manifest = require("../addon/manifest.json");

function loadBootstrapHarness({ loadSubScriptImpl, reason, addonUpgradeVal = 6, addonInstallVal = 5, addonDowngradeVal = 7 }) {
  const src = fs.readFileSync(path.join(__dirname, "../addon/bootstrap.js"), "utf8");
  let destructCount = 0;
  let cacheInvalidated = 0;
  const ctx = {
    ADDON_UPGRADE: addonUpgradeVal,
    ADDON_INSTALL: addonInstallVal,
    ADDON_DOWNGRADE: addonDowngradeVal,
    APP_SHUTDOWN: 2,
    Zotero: {
      initializationPromise: Promise.resolve(),
      logError() {},
    },
    Services: {
      obs: {
        notifyObservers(_s, topic) {
          if (topic === "startupcache-invalidate") cacheInvalidated++;
        },
      },
      io: { newURI: (u) => ({ spec: u }) },
      scriptloader: { loadSubScript: loadSubScriptImpl },
    },
    Components: {
      classes: {
        "@mozilla.org/addons/addon-manager-startup;1": {
          getService() {
            return {
              registerChrome() {
                return {
                  destruct() {
                    destructCount++;
                  },
                };
              },
            };
          },
        },
      },
      interfaces: { amIAddonManagerStartup: {} },
    },
  };
  vm.runInNewContext(src, ctx);
  return {
    ctx,
    run: () => ctx.startup({ id: "zotero-library-sentinel@asstrole", version: "1.3.0", rootURI: "jar:file:///x.xpi!/" }, reason),
    getDestructCount: () => destructCount,
    getCacheInvalidated: () => cacheInvalidated,
  };
}

function loadSentinelRuntime(zoteroMock, servicesMock) {
  const src = fs.readFileSync(path.join(__dirname, "../addon/content/zotero-sentinel.js"), "utf8");
  const ctx = {
    Zotero: zoteroMock,
    Services: servicesMock || { wm: { getMostRecentWindow: () => null, getEnumerator: () => ({ hasMoreElements: () => false }) } },
    LibrarySentinelCore: sentinelCore,
    rootURI: "chrome://library-sentinel/",
    addonID: "zotero-library-sentinel@asstrole",
    addonVersion: "1.3.0",
    console,
    Promise,
    Map,
    Set,
  };
  vm.runInNewContext(src, ctx);
  return zoteroMock.LibrarySentinel;
}

test("W2-FA-60: DEFAULT_VERSION matches addon/manifest.json (1.3.0)", () => {
  assert.equal(sentinelAdapter.DEFAULT_VERSION, "1.3.15");
  assert.equal(sentinelAdapter.DEFAULT_VERSION, manifest.version);
});

test("W2-ZP-05: ensureResearcherSuiteRegistry preserves all capabilities and upgrades legacy stubs", () => {
  const host = {};
  const reg = sentinelAdapter.ensureResearcherSuiteRegistry(host, "ResearcherSuiteRegistry");
  assert.equal(typeof reg.subscribe, "function");
  assert.equal(typeof reg.onChange, "function");
  assert.equal(typeof reg.registerAssetFolder, "function");
  assert.equal(typeof reg.listAssetFolders, "function");
  assert.equal(typeof reg.getEgoNeighbors, "function");
  assert.equal(typeof reg.focusPaper, "function");

  const events = [];
  const unsub = reg.onChange((ev, detail) => events.push([ev, detail && detail.id]));
  const customAudit = () => "ok";
  reg.registerPlugin({ id: "zotero-library-sentinel", name: "Library Sentinel", layer: 0, version: "1.3.0", auditLibrary: customAudit });
  assert.equal(reg.getPlugin("zotero-library-sentinel").auditLibrary, customAudit);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0], ["register", "zotero-library-sentinel"]);
  unsub();

  // Upgrade pre-existing bare stub that strips extra keys
  const stubMap = new Map();
  const stubHost = {
    ResearcherSuiteRegistry: {
      registerPlugin(d) {
        const stripped = { id: d.id, name: d.name };
        stubMap.set(d.id, stripped);
        return stripped;
      },
      unregisterPlugin(id) { return stubMap.delete(id); },
      getPlugin(id) { return stubMap.get(id) || null; },
      listPlugins() { return [...stubMap.values()]; },
    },
  };
  const upgraded = sentinelAdapter.ensureResearcherSuiteRegistry(stubHost, "ResearcherSuiteRegistry");
  assert.equal(typeof upgraded.subscribe, "function");
  assert.equal(typeof upgraded.onChange, "function");
  const stubEvents = [];
  upgraded.onChange((ev) => stubEvents.push(ev));
  const extraFn = () => 42;
  upgraded.registerPlugin({ id: "p-extra", name: "Extra", customCap: extraFn });
  assert.equal(upgraded.getPlugin("p-extra").customCap, extraFn);
  assert.deepEqual(stubEvents, ["register"]);
});

test("W2-FA-69: bootstrap.js loadFresh retries ONLY on URI errors and destructs chromeHandle on startup failure", async () => {
  // 1. URI load error retries without ?v=
  const seenUrls = [];
  const h1 = loadBootstrapHarness({
    reason: 6,
    loadSubScriptImpl(url, target) {
      seenUrls.push(url);
      if (url.includes("?v=")) {
        const err = new Error("Error opening input stream (invalid filename?)");
        err.result = 0x80520012;
        throw err;
      }
      if (target && target.module) target.module.exports = {};
    },
  });
  await h1.run();
  assert.ok(seenUrls.some((u) => u.includes("?v=")));
  assert.ok(seenUrls.some((u) => !u.includes("?v=")));
  assert.equal(h1.getDestructCount(), 0);

  // 2. JS evaluation error MUST NOT retry (no double-eval) and MUST call chromeHandle.destruct()
  const evalCalls = [];
  const h2 = loadBootstrapHarness({
    reason: 1,
    loadSubScriptImpl(url) {
      evalCalls.push(url);
      throw new ReferenceError("boom inside script");
    },
  });
  await assert.rejects(() => h2.run(), ReferenceError);
  assert.equal(evalCalls.length, 1, "JS ReferenceError must not trigger retry double-evaluation");
  assert.equal(h2.getDestructCount(), 1, "chromeHandle.destruct() must run when startup throws");
});

test("W2-FA-38, W2-ZP-13, W2-FA-44, W2-FA-71: menu consolidation, shutdown window/style cleanup, and null ZoteroPane guards", async () => {
  const appendedIds = [];
  let styleRemoved = false;
  let sentinelClosed = false;
  const fakeStyle = { id: "zls-pane-style", remove() { styleRemoved = true; } };
  const mountedById = new Map();
  const mkParent = (id) => ({
    id,
    appendChild(el) {
      appendedIds.push({ parentId: id, id: el.id });
      if (el && el.id) mountedById.set(el.id, el);
    },
  });
  const parents = {
    menu_ToolsPopup: mkParent("menu_ToolsPopup"),
    "zotero-itemmenu": mkParent("zotero-itemmenu"),
    "zotero-collectionmenu": mkParent("zotero-collectionmenu"),
  };
  const fakeWin = {
    document: {
      getElementById(id) {
        if (id === "zls-pane-style") return fakeStyle;
        return parents[id] || mountedById.get(id) || null;
      },
      createXULElement() {
        return {
          id: "",
          className: "",
          setAttribute() {},
          addEventListener() {},
          remove() {},
        };
      },
    },
    MozXULElement: { insertFTLIfNeeded() {} },
    openDialog() {
      return { closed: false, focus() {}, close() { sentinelClosed = true; this.closed = true; } };
    },
  };
  const zotero = {
    Prefs: { get: () => undefined },
    Libraries: { userLibraryID: 1, get: () => ({ libraryID: 1, editable: true, libraryType: "user" }) },
    getMainWindows: () => [fakeWin],
    getMainWindow: () => fakeWin,
    getActiveZoteroPane: () => null, // null pane guard test (W2-FA-71)
    ResearcherSuiteRegistry: {
      isMenuConsolidated: () => true,
      registerPlugin(d) { return d; },
      unregisterPlugin() {},
    },
  };

  const sentinel = loadSentinelRuntime(zotero);
  await sentinel.hooks.onStartup();
  await sentinel.hooks.onMainWindowLoad(fakeWin);
  // B2-W2-FA-35: Consolidated mode retains the Tools menu entry while suppressing duplicate item/collection context menus
  assert.deepEqual(
    appendedIds,
    [{ parentId: "menu_ToolsPopup", id: "zls-tools-open" }],
    "consolidated mode must keep only Tools menu and inject ZERO legacy item/collection XUL context menus"
  );

  // Open sentinel window then shut down -> must close window AND remove #zls-pane-style
  sentinel.openWindow("My Library");
  await sentinel.hooks.onShutdown();
  assert.equal(sentinelClosed, true, "onShutdown must close open zls-sentinel-window");
  assert.equal(styleRemoved, true, "onShutdown must remove #zls-pane-style");
});

test("W2-FA-39: read-only guards, attachment file safety, batch-loaded child PDFs, group libraryScope, and column sig invalidation", async () => {
  let saveCalls = 0;
  let titleMutations = 0;
  let getAsyncCalls = 0;
  let colProvider = null;

  const roPaper = {
    id: 10,
    key: "RO000001",
    libraryID: 2,
    itemType: "journalArticle",
    dateModified: "2026-01-01",
    version: 1,
    isRegularItem: () => true,
    getField: (k) => (k === "title" ? "A Title In Title Case" : ""),
    setField() { titleMutations++; },
    getCreators: () => [{ lastName: "Smith" }],
    getTags: () => [{ tag: "llm" }],
    removeTag() { titleMutations++; },
    addTag() { titleMutations++; },
    getAttachments: () => [11],
    async saveTx() { saveCalls++; },
  };
  const unloadedPdfAtt = {
    id: 11,
    key: "PDF00011",
    libraryID: 2,
    parentID: 10,
    deleted: false,
    attachmentFilename: "2401.12345.pdf",
    attachmentContentType: "application/pdf",
    isAttachment: () => true,
    isPDFAttachment: () => true,
    isImportedAttachment: () => true,
    isLinkedFileAttachment: () => false,
    getFilePathAsync: async () => "/tmp/2401.12345.pdf",
    renameAttachmentFile: async () => true,
    setField() { titleMutations++; },
    async saveTx() { saveCalls++; },
  };
  const linkedUrlAtt = {
    id: 12,
    key: "URL00012",
    libraryID: 1,
    deleted: false,
    isImportedAttachment: () => false,
    isLinkedFileAttachment: () => false,
    getFilePathAsync: async () => "/tmp/ignored.pdf",
    renameAttachmentFile: async () => true,
    setField() { titleMutations++; },
    async saveTx() { saveCalls++; },
  };
  const failingRenameAtt = {
    id: 13,
    key: "FAIL0013",
    libraryID: 1,
    deleted: false,
    isImportedAttachment: () => true,
    isLinkedFileAttachment: () => false,
    getFilePathAsync: async () => "/tmp/real.pdf",
    renameAttachmentFile: async () => false,
    setField() { titleMutations++; },
    async saveTx() { saveCalls++; },
  };
  const editablePaper = {
    id: 20,
    key: "ED000020",
    libraryID: 1,
    itemType: "journalArticle",
    dateModified: "2026-01-01",
    version: 1,
    _atts: [],
    isRegularItem: () => true,
    getField: (k) => (k === "title" ? "Clean sentence case title" : ""),
    getAttachments() { return this._atts; },
  };
  const editablePdf = {
    id: 21,
    key: "PDF00021",
    libraryID: 1,
    deleted: false,
    isPDFAttachment: () => true,
  };

  const allItems = new Map([
    [10, roPaper],
    [11, unloadedPdfAtt],
    [12, linkedUrlAtt],
    [13, failingRenameAtt],
    [20, editablePaper],
    [21, editablePdf],
  ]);

  const zotero = {
    Prefs: { get: () => undefined },
    Libraries: {
      userLibraryID: 1,
      get(id) {
        if (id === 2) return { libraryID: 2, editable: false, libraryType: "group", groupID: 777 };
        return { libraryID: 1, editable: true, libraryType: "user" };
      },
    },
    Items: {
      // Simulate Zotero 8-10 unloaded child attachment: sync get(11) returns null!
      get(id) {
        if (id === 11) return null;
        return allItems.get(id) || null;
      },
      async getAsync(idOrIds) {
        getAsyncCalls++;
        if (Array.isArray(idOrIds)) return idOrIds.map((x) => allItems.get(x)).filter(Boolean);
        return allItems.get(idOrIds) || null;
      },
      async getAll() { return [roPaper]; },
    },
    ItemTreeManager: {
      async registerColumn(spec) {
        colProvider = spec.dataProvider;
        return "col-1";
      },
      async unregisterColumn() {},
    },
    getMainWindows: () => [],
    getMainWindow: () => null,
  };

  const sentinel = loadSentinelRuntime(zotero);
  await sentinel.syncCustomColumn();

  // 1. Read-only guards across write paths
  const apaRes = await sentinel.applyApa7TitleToItem(roPaper);
  assert.equal(apaRes.changed, false);
  assert.equal(apaRes.skippedReadOnly, true);

  const upgRes = await sentinel.applyPreprintUpgradeToItem(roPaper, { updates: { title: "X" } });
  assert.equal(upgRes, false);

  const tagRes = await sentinel.mergeTagCollisionGroup(["llm"], "LLM", [roPaper]);
  assert.equal(tagRes.updatedItems, 0);
  assert.equal(tagRes.skippedReadOnly, 1);

  const roAttRes = await sentinel.applyAttachmentFilename(11, "Smith (2024).pdf");
  assert.equal(roAttRes.renamed, false);
  assert.equal(roAttRes.skippedReadOnly, true);

  // 2. Linked-URL refused & failed rename does NOT mutate title
  const urlRes = await sentinel.applyAttachmentFilename(12, "Smith.pdf");
  assert.equal(urlRes.renamed, false);
  assert.equal(urlRes.reason, "not-local-file-attachment");

  const failRes = await sentinel.applyAttachmentFilename(13, "Smith.pdf");
  assert.equal(failRes.renamed, false);
  assert.equal(failRes.reason, "rename-failed");

  assert.equal(saveCalls, 0, "Zero saveTx() calls allowed on read-only/ineligible/failed writes");
  assert.equal(titleMutations, 0, "Zero title mutations allowed when renameAttachmentFile fails");

  // 3. auditLibrary batch-loads unloaded child PDF via Items.getAsync -> zero false "No PDF" flag + group libraryScope
  const report = await sentinel.auditLibrary([roPaper]);
  assert.ok(getAsyncCalls >= 1, "auditLibrary must batch-load child attachments via Items.getAsync");
  assert.equal(report.summary.missingPdfCount || 0, 0, "Unloaded child PDF must not be falsely flagged as missing");
  const normRo = sentinelAdapter.normalizeZoteroItem(roPaper, zotero);
  assert.equal(normRo.libraryScope, "groups/777");

  // 4. Column cache invalidates when child attachment IDs change even with same dateModified/version
  assert.equal(colProvider(editablePaper), "No PDF");
  editablePaper._atts = [21];
  assert.equal(colProvider(editablePaper), "OK", "Hygiene column must invalidate cache when attachment IDs change");
});

test("3-Tab Library Sentinel Workspace: primary tabs, backward-compatible channel deep-links, lazy hygiene scan, 6-lamp aria-pressed annunciator, and [?] guide routing", async () => {
  const src = fs.readFileSync(path.join(__dirname, "../addon/content/sentinel-window.js"), "utf8");
  let auditCalls = 0;

  function makeNode(tag, docRef) {
    const attrs = new Map();
    const listeners = new Map();
    const node = {
      nodeType: 1,
      nodeName: String(tag || "div").toLowerCase(),
      tagName: String(tag || "div").toUpperCase(),
      ownerDocument: docRef,
      parentNode: null,
      children: [],
      style: {},
      _text: "",
      disabled: false,
      value: "",
      checked: false,
      get firstChild() {
        return this.children[0] || null;
      },
      get isConnected() {
        return true;
      },
      classList: {
        _set() {
          return new Set(String(attrs.get("class") || "").split(/\s+/).filter(Boolean));
        },
        add(...tokens) {
          const s = this._set();
          tokens.forEach((t) => t && s.add(t));
          attrs.set("class", [...s].join(" "));
        },
        remove(...tokens) {
          const s = this._set();
          tokens.forEach((t) => s.delete(t));
          attrs.set("class", [...s].join(" "));
        },
        contains(t) {
          return this._set().has(t);
        },
        toggle(t, force) {
          const s = this._set();
          const on = force !== undefined ? Boolean(force) : !s.has(t);
          if (on) s.add(t);
          else s.delete(t);
          attrs.set("class", [...s].join(" "));
          return on;
        },
      },
      get className() {
        return attrs.get("class") || "";
      },
      set className(v) {
        attrs.set("class", String(v || ""));
      },
      setAttribute(k, v) {
        attrs.set(String(k), String(v));
      },
      getAttribute(k) {
        return attrs.has(String(k)) ? attrs.get(String(k)) : null;
      },
      hasAttribute(k) {
        return attrs.has(String(k));
      },
      removeAttribute(k) {
        attrs.delete(String(k));
      },
      appendChild(child) {
        if (!child) return child;
        if (child.parentNode && typeof child.parentNode.removeChild === "function") {
          child.parentNode.removeChild(child);
        }
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      insertBefore(newChild, refChild) {
        if (!newChild) return newChild;
        if (newChild.parentNode && typeof newChild.parentNode.removeChild === "function") {
          newChild.parentNode.removeChild(newChild);
        }
        newChild.parentNode = this;
        const idx = this.children.indexOf(refChild);
        if (idx === -1) this.children.push(newChild);
        else this.children.splice(idx, 0, newChild);
        return newChild;
      },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx !== -1) {
          this.children.splice(idx, 1);
          child.parentNode = null;
        }
        return child;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener() {},
      dispatch(type, ev) {
        const fns = listeners.get(type) || [];
        for (const fn of fns) fn(ev || { preventDefault() {}, stopPropagation() {} });
      },
      get textContent() {
        if (this.children.length === 0) return this._text;
        return this._text + this.children.map((c) => c.textContent).join("");
      },
      set textContent(v) {
        this.children.forEach((c) => { c.parentNode = null; });
        this.children = [];
        this._text = v === null || v === undefined ? "" : String(v);
      },
      getBoundingClientRect() {
        return { left: 10, top: 10, right: 120, bottom: 38, width: 110, height: 28 };
      },
    };
    return node;
  }

  function findAll(root, pred, out = []) {
    if (!root) return out;
    if (pred(root)) out.push(root);
    for (const ch of root.children || []) findAll(ch, pred, out);
    return out;
  }

  const doc = {
    documentElement: null,
    _root: null,
    createElementNS(_ns, tag) {
      return makeNode(tag, doc);
    },
    createElement(tag) {
      return makeNode(tag, doc);
    },
    createTextNode(txt) {
      const n = makeNode("#text", doc);
      n._text = String(txt || "");
      return n;
    },
    importNode(n) {
      return n;
    },
    getElementById(id) {
      if (id === "zls-root") return this._root;
      return findAll(this._root, (n) => n.getAttribute && n.getAttribute("id") === id)[0] || null;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement = makeNode("html", doc);
  doc._root = makeNode("div", doc);
  doc._root.setAttribute("id", "zls-root");
  doc.documentElement.appendChild(doc._root);

  const keydownHandlers = [];
  const prefStore = new Map();
  let persistedSessionMock = null;
  const zoteroMock = {
    Libraries: { userLibraryID: 1 },
    Items: { async getAll() { return []; } },
    LibrarySentinel: {
      getPref: (_k, defVal) => defVal,
      setPref() {},
      listDestinationLibraries: () => [{ libraryID: 1, name: "My Library", editable: true, isGroup: false, collections: [] }],
      getRecentImportDestinations: () => [],
      getActiveStudyFrontierSeeds: () => ({ studyName: "", seeds: [] }),
      getSelectedZoteroSeedItem: () => null,
      getCachedAuditItems: () => [],
      async auditLibrary() {
        auditCalls += 1;
        return {
          summary: {
            healthScore: 91,
            totalItems: 12,
            apaCount: 1,
            preprintCount: 0,
            missingPdfCount: 0,
            duplicateGroupCount: 0,
            tagCollisionCount: 2,
            attachmentRenameCount: 0,
          },
          apaIssues: [{ id: "a1", key: "K1", title: "Bad Title Case", proposedTitle: "Bad title case", titleIssues: ["title-case"] }],
          preprints: [],
          missingPdfs: [],
          duplicateDois: [],
          duplicateTitleYears: [],
          tagCollisions: [
            { lowerKey: "#llm", canonicalTag: "#LLM", totalUses: 3, itemKeys: ["K1"], variants: [{ tag: "#LLM", count: 2 }, { tag: "#llm", count: 1 }] },
          ],
          attachmentRenames: [],
        };
      },
    },
  };

  const win = {
    arguments: [{}],
    LibrarySentinelCore: sentinelCore,
    Zotero: zoteroMock,
    opener: { Zotero: zoteroMock },
    innerWidth: 1020,
    innerHeight: 680,
    addEventListener(type, fn) {
      if (type === "keydown") keydownHandlers.push(fn);
    },
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };

  const ctx = {
    window: win,
    document: doc,
    Zotero: zoteroMock,
    LibrarySentinelCore: sentinelCore,
    console,
    Promise,
    Map,
    Set,
    setTimeout,
    clearTimeout,
    queueMicrotask,
  };
  vm.runInNewContext(src, ctx);
  const ui = win.LibrarySentinelUI;

  // 1. Route & channel normalization covers all backward-compatible deep-links
  const norm = (...a) => Object.assign({}, ui.normalizeSentinelRoute(...a));
  assert.deepEqual(norm("apa"), { tab: "hygiene", channel: "apa" });
  assert.deepEqual(norm("preprints"), { tab: "hygiene", channel: "preprints" });
  assert.deepEqual(norm("missing"), { tab: "hygiene", channel: "missing-pdf" });
  assert.deepEqual(norm("missing-pdf"), { tab: "hygiene", channel: "missing-pdf" });
  assert.deepEqual(norm("duplicates"), { tab: "hygiene", channel: "duplicates" });
  assert.deepEqual(norm("tags"), { tab: "hygiene", channel: "tags" });
  assert.deepEqual(norm("tag-collisions"), { tab: "hygiene", channel: "tags" });
  assert.deepEqual(norm("filenames"), { tab: "hygiene", channel: "filenames" });
  assert.deepEqual(norm("pdf-filenames"), { tab: "hygiene", channel: "filenames" });
  assert.deepEqual(norm("gaps"), { tab: "hygiene", channel: "gaps" });
  assert.deepEqual(norm("metadata-gaps"), { tab: "hygiene", channel: "gaps" });
  assert.deepEqual(norm("hygiene", "tags"), { tab: "hygiene", channel: "tags" });
  assert.deepEqual(norm("hygiene"), { tab: "hygiene", channel: "apa" });
  assert.deepEqual(norm("openalex"), { tab: "frontier", channel: "" });
  assert.deepEqual(norm("living-frontier"), { tab: "frontier", channel: "" });
  assert.deepEqual(norm("citation-chaser"), { tab: "chaser", channel: "" });

  // 2. Default init() opens on Tab 1 (OpenAlex & Snowballing) at $0.00 instant (0 auditLibrary calls)
  ui.init();
  assert.equal(ui._getStateForTest().tab, "frontier");
  assert.equal(auditCalls, 0, "Opening on OpenAlex & Snowballing must stay $0.00 instant with 0 hygiene scans");
  assert.equal(ui.resolveSentinelGuideInitialTab(), "preprints-frontier");

  const fullTextTab1 = doc._root.textContent;
  assert.ok(fullTextTab1.includes("LIBRARY SENTINEL"), "Masthead must render LIBRARY SENTINEL");
  assert.ok(fullTextTab1.includes("Literature Discovery & Hygiene"), "Masthead must render clean subtitle");
  assert.ok(fullTextTab1.includes("LITERATURE DISCOVERY TELEMETRY DECK"), "Tab 1 must render LITERATURE DISCOVERY TELEMETRY DECK");
  assert.ok(fullTextTab1.includes("Search OpenAlex"), "Tab 1 CTA must say Search OpenAlex");
  assert.ok(!fullTextTab1.includes("HYGIENE INDEX"), "Tab 1 must not clutter top with Hygiene Index gauge");
  assert.ok(!fullTextTab1.includes("Living Frontier"), "Zero Living Frontier UI strings allowed");
  assert.ok(!fullTextTab1.includes("Fetch Frontier"), "Zero Fetch Frontier UI strings allowed");

  const primaryTabBtns = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-primary-tab"));
  assert.deepEqual(
    primaryTabBtns.map((b) => b.textContent),
    ["OpenAlex & Snowballing", "Citation & Bibliography Chaser", "Library Hygiene"]
  );
  assert.equal(primaryTabBtns[0].getAttribute("role"), "tab");
  assert.equal(primaryTabBtns[0].getAttribute("aria-selected"), "true");
  assert.equal(primaryTabBtns[0].getAttribute("aria-pressed"), null, "role=tab buttons must use aria-selected without invalid aria-pressed");
  assert.equal(ui._getStateForTest().frontierDays, 1825, "Fresh OpenAlex window must default to Last 5 years (1825)");
  assert.equal(ui._getStateForTest().frontierSort, "relevance", "Fresh OpenAlex sort must default to Relevance");

  // 3. Ctrl+2 switches to Citation & Bibliography Chaser ($0.00 instant, guide -> chaser-chronicle)
  assert.equal(keydownHandlers.length, 1);
  keydownHandlers[0]({ ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, key: "2", preventDefault() {} });
  assert.equal(ui._getStateForTest().tab, "chaser");
  assert.equal(auditCalls, 0, "Switching to Citation & Bibliography Chaser must not run hygiene scan");
  assert.equal(ui.resolveSentinelGuideInitialTab(), "chaser-chronicle");

  // 4. Clicking Tab 3 (Library Hygiene) lazily triggers runScan(), renders 7 aria-pressed lamps + engraved heading, zero nested sub-tabs
  const hygTabBtn = findAll(doc._root, (n) => n.getAttribute && n.getAttribute("data-tab") === "hygiene")[0];
  hygTabBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(ui._getStateForTest().tab, "hygiene");
  assert.equal(auditCalls, 1, "Clicking Library Hygiene must lazily run auditLibrary()");
  assert.equal(ui.resolveSentinelGuideInitialTab(), "apa7-linter");

  const subTabBars = findAll(doc._root, (n) => n.classList && n.classList.contains("is-channel-bar"));
  assert.equal(subTabBars.length, 0, "Library Hygiene must render ZERO nested sub-tab bars");

  const hygLamps = findAll(doc._root, (n) => n.getAttribute && n.getAttribute("data-channel"));
  assert.equal(hygLamps.length, 7, "Must render 7 clickable Hygiene Telemetry Annunciator lamps (including METADATA GAPS)");
  assert.equal(hygLamps[0].getAttribute("aria-pressed"), "true");
  assert.equal(hygLamps[4].getAttribute("aria-pressed"), "false");
  assert.equal(hygLamps[6].getAttribute("data-channel"), "gaps");
  assert.ok(hygLamps[6].textContent.includes("METADATA GAPS"));

  // Click TAG CASE lamp -> switches hygieneChannel directly & updates engraved heading + [?] guide tab
  hygLamps[4].dispatch("click");
  assert.equal(ui._getStateForTest().hygieneChannel, "tags");
  assert.equal(ui.resolveSentinelGuideInitialTab(), "tags-filenames-dupes");
  const engravedHead = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-engraved-section-head"))[0];
  assert.ok(engravedHead && engravedHead.textContent.includes("TAG CASE-COLLISION MERGER"));

  // 5. Backward-compatible deep-link applyArgs({ tab: "preprints" }) routes to hygiene + preprints channel
  ui.applyArgs({ tab: "preprints" });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(ui._getStateForTest().tab, "hygiene");
  assert.equal(ui._getStateForTest().hygieneChannel, "preprints");
  assert.equal(ui.resolveSentinelGuideInitialTab(), "preprints-frontier");
});

test("Zotero 11 Reader floating selection bar & SuiteRegistry actions use 🧭 Discover / 🔎 Chase with zero Living Frontier strings", async () => {
  const readerListeners = new Map();
  let suitePluginSpec = null;
  const zotero = {
    Prefs: { get: () => undefined },
    Libraries: { userLibraryID: 1, get: () => ({ libraryID: 1, editable: true, libraryType: "user" }) },
    Reader: {
      registerEventListener(ev, fn) {
        readerListeners.set(ev, fn);
      },
      unregisterEventListener() {},
    },
    ResearcherSuiteRegistry: {
      isMenuConsolidated: () => true,
      registerPlugin(spec) {
        suitePluginSpec = spec;
        return spec;
      },
      unregisterPlugin() {},
    },
    getMainWindows: () => [],
    getMainWindow: () => null,
  };

  const sentinel = loadSentinelRuntime(zotero);
  await sentinel.hooks.onStartup();

  // 1. ResearcherSuiteRegistry (Ctrl+Shift+K) actions
  assert.ok(suitePluginSpec && typeof suitePluginSpec.getActions === "function");
  const actionLabels = suitePluginSpec.getActions().map((a) => a.label);
  assert.ok(actionLabels.includes("Library Sentinel: OpenAlex & Snowballing"));
  assert.ok(actionLabels.includes("Library Sentinel: Citation & Bibliography Chaser"));
  assert.ok(actionLabels.includes("Library Sentinel: Audit Library Hygiene"));
  assert.ok(!actionLabels.some((l) => /Living Frontier/i.test(l)));

  // 2. Zotero 11 PDF Reader renderTextSelectionPopup floating bar
  const popupHandler = readerListeners.get("renderTextSelectionPopup");
  assert.equal(typeof popupHandler, "function");
  let appendedBar = null;
  const miniDoc = {
    head: { appendChild() {} },
    getElementById: () => null,
    createElement(tag) {
      return {
        tagName: tag.toUpperCase(),
        children: [],
        className: "",
        title: "",
        textContent: "",
        appendChild(c) { this.children.push(c); return c; },
        addEventListener() {},
      };
    },
  };
  popupHandler({
    reader: { itemID: 1 },
    doc: miniDoc,
    params: { text: "Sweller, J. (1988). Cognitive load during problem solving. https://doi.org/10.1207/s15516709cog1202_4" },
    append(node) { appendedBar = node; },
  });
  assert.ok(appendedBar && appendedBar.children.length === 2);
  assert.equal(appendedBar.children[0].textContent, "🧭 Discover");
  assert.equal(appendedBar.children[1].textContent, "🔎 Chase");
  assert.match(appendedBar.children[0].title, /Literature Discovery \(OpenAlex & Snowballing · \$0\.00\)/);
  assert.match(appendedBar.children[1].title, /Citation & Bibliography Chaser \(\$0\.00 Offline Match \+ Crossref\/OpenAlex Verify\)/);
  assert.doesNotMatch(appendedBar.children[0].title, /Living Frontier/i);
  assert.doesNotMatch(appendedBar.children[1].title, /Living Frontier/i);
});

test("Wave B2 [A1, A6, A7, A8, B1, B6]: Ostrom/arXiv Chaser validation, Reader toolbar & zero-selection menu, ZM10b/ZM13 parity, Item-Pane Harvest Refs, linkItemsInZotero & undoImportedItem", async () => {
  const readerListeners = new Map();
  const registeredMenus = [];
  let itemPaneSpec = null;
  let lastOpenedDialogArgs = null;

  // Parent scholarly item + child PDF + child Note + cited library item
  const mkZoteroItem = (spec) => ({
    id: spec.id,
    key: spec.key,
    libraryID: spec.libraryID || 1,
    parentID: spec.parentID || null,
    deleted: false,
    itemType: spec.itemType || "journalArticle",
    relatedItems: spec.relatedItems || [],
    _fields: Object.assign({ title: spec.title || "", DOI: spec.doi || "", date: spec.year || "", extra: spec.extra || "" }, spec.fields || {}),
    _tags: (spec.tags || []).slice(),
    _notes: (spec.notes || []).slice(),
    _atts: (spec.atts || []).slice(),
    _noteHtml: spec.noteHtml || "",
    isRegularItem: () => spec.isRegular !== false,
    isAttachment: () => Boolean(spec.isAttachment),
    isPDFAttachment: () => Boolean(spec.isPdf),
    isNote: () => Boolean(spec.isNote),
    getNote: () => spec.noteHtml || "",
    getField(f) { return this._fields[f] || ""; },
    setField(f, v) { this._fields[f] = v; },
    getCreators: () => spec.creators || [{ lastName: "Sweller", firstName: "John" }],
    getTags() { return this._tags.map((t) => ({ tag: t })); },
    getAttachments() { return this._atts; },
    getNotes() { return this._notes; },
    addRelatedItem(other) {
      const uri = "http://zotero.org/users/1/items/" + other.key;
      if (!this.relatedItems.includes(uri)) this.relatedItems.push(uri);
    },
    async saveTx() { this._saved = (this._saved || 0) + 1; },
  });

  const parentPaper = mkZoteroItem({
    id: 500,
    key: "SWELL88A",
    title: "Cognitive load during problem solving: Effects on learning",
    doi: "10.1207/s15516709cog1202_4",
    year: "1988",
    extra: "Citation Key: sweller1988",
    tags: ["#tier/1-core"],
    atts: [501],
    notes: [502],
  });
  const childPdf = mkZoteroItem({
    id: 501,
    key: "PDF00501",
    parentID: 500,
    itemType: "attachment",
    isRegular: false,
    isAttachment: true,
    isPdf: true,
  });
  const standaloneNote = mkZoteroItem({
    id: 502,
    key: "NOTE0502",
    parentID: 500,
    itemType: "note",
    isRegular: false,
    isNote: true,
    title: "Literature Synthesis Note",
    noteHtml: [
      "<h1>Synthesis Notes</h1>",
      "<p>Prior work by @sweller1988 and Sweller (1988) established cognitive load constraints, while @sweller1988 remains foundational alongside Vaswani et al. (2017) arXiv:1706.03762.</p>",
      "<h2>References</h2>",
      "<p>1. Sweller, J. (1988). Cognitive load during problem solving: Effects on learning. Cognitive Science, 12(2), 257-285. https://doi.org/10.1207/s15516709cog1202_4</p>",
      "<p>2. Ostrom, E. (1990). Governing the commons: The evolution of institutions for collective action. Cambridge University Press.</p>",
      "<p>3. Page, M. J., McKenzie, J. E., Bossuyt, P. M., Boutron, I., Hoffmann, T. C., Mulrow, C. D., et al. (2021). The PRISMA 2020 statement: An updated guideline for reporting systematic reviews. BMJ, 372, n71. https://doi.org/10.1136/bmj.n71</p>",
    ].join(""),
  });
  const importedTarget = mkZoteroItem({
    id: 600,
    key: "OSTROM90",
    title: "Governing the commons",
    year: "1990",
    atts: [601],
  });
  const importedChildAtt = mkZoteroItem({
    id: 601,
    key: "PDF00601",
    parentID: 600,
    itemType: "attachment",
    isRegular: false,
    isAttachment: true,
    isPdf: true,
  });

  const itemMap = new Map([
    [500, parentPaper],
    [501, childPdf],
    [502, standaloneNote],
    [600, importedTarget],
    [601, importedChildAtt],
  ]);

  // Mock PDF.js iframe toolbar for open Zotero.Reader._readers
  const toolbarChildren = [];
  const secToggle = { id: "secondaryToolbarToggle", parentNode: null };
  toolbarChildren.push(secToggle);
  const toolbarRight = {
    id: "toolbarViewerRight",
    children: toolbarChildren,
    appendChild(el) {
      el.parentNode = this;
      this.children.push(el);
      return el;
    },
    insertBefore(el, ref) {
      el.parentNode = this;
      const idx = this.children.indexOf(ref);
      if (idx === -1) this.children.push(el);
      else this.children.splice(idx, 0, el);
      return el;
    },
    removeChild(el) {
      const idx = this.children.indexOf(el);
      if (idx !== -1) this.children.splice(idx, 1);
      el.parentNode = null;
    },
  };
  secToggle.parentNode = toolbarRight;
  let injectedPopupStyle = "";
  const readerDoc = {
    head: {
      appendChild(st) {
        if (st && st.id === "zls-reader-sel-style") injectedPopupStyle = st.textContent || "";
        return st;
      },
    },
    documentElement: { getAttribute: (k) => (k === "data-theme" ? "light" : null) },
    getElementById(id) {
      if (id === "toolbarViewerRight") return toolbarRight;
      if (id === "secondaryToolbarToggle") return secToggle;
      return null;
    },
    querySelector(sel) {
      if (sel === ".zls-reader-toolbar-harvest-btn") {
        return toolbarChildren.find((c) => c.className && c.className.includes("zls-reader-toolbar-harvest-btn")) || null;
      }
      if (sel === "#toolbarViewerRight, .toolbarViewerRight") return toolbarRight;
      if (sel === "#secondaryToolbarToggle, .secondaryToolbarToggle") return secToggle;
      return null;
    },
    querySelectorAll(sel) {
      if (String(sel || "").includes(".zls-reader-toolbar-harvest-btn")) {
        return toolbarChildren.filter((c) => c.className && c.className.includes("zls-reader-toolbar-harvest-btn"));
      }
      return [];
    },
    createElementNS(_ns, tag) {
      return this.createElement(tag);
    },
    createTextNode(txt) {
      return { tagName: "#TEXT", textContent: String(txt || ""), children: [] };
    },
    createElement(tag) {
      const attrs = new Map();
      const handlers = new Map();
      return {
        tagName: tag.toUpperCase(),
        id: "",
        className: "",
        title: "",
        style: {},
        _text: "",
        type: "",
        children: [],
        parentNode: null,
        get firstChild() {
          return this.children[0] || null;
        },
        querySelector() {
          return null;
        },
        removeChild(c) {
          const idx = this.children.indexOf(c);
          if (idx !== -1) this.children.splice(idx, 1);
          return c;
        },
        get textContent() {
          if (!this.children.length) return this._text;
          return this._text + this.children.map((c) => c.textContent || "").join("");
        },
        set textContent(v) {
          this.children = [];
          this._text = String(v == null ? "" : v);
        },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.get(k) || null; },
        appendChild(c) { if (c) this.children.push(c); return c; },
        addEventListener(ev, fn) { handlers.set(ev, fn); },
        click() { const fn = handlers.get("click"); if (fn) fn({ preventDefault() {}, stopPropagation() {} }); },
        remove() {
          if (this.parentNode && typeof this.parentNode.removeChild === "function") {
            this.parentNode.removeChild(this);
          }
        },
      };
    },
  };
  const openReaderInstance = {
    itemID: 501,
    tabID: "reader-tab-501",
    _iframeWindow: { document: readerDoc },
  };

  const fakeWin = {
    document: {
      documentElement: { getAttribute: () => "light" },
      getElementById: () => null,
      querySelectorAll: () => [],
      createElementNS: (_ns, t) => readerDoc.createElement(t),
      createXULElement: (t) => readerDoc.createElement(t),
    },
    MozXULElement: { insertFTLIfNeeded() {} },
    addEventListener() {},
    removeEventListener() {},
    openDialog(_url, _name, _feat, args) {
      lastOpenedDialogArgs = args;
      return {
        closed: false,
        focus() {},
        close() { this.closed = true; },
      };
    },
  };

  const zotero = {
    Prefs: { get: () => "" },
    Libraries: {
      userLibraryID: 1,
      get: () => ({ libraryID: 1, name: "My Library", editable: true, libraryType: "user" }),
      getAll: () => [{ libraryID: 1, name: "My Library", editable: true, libraryType: "user" }],
    },
    Items: {
      get: (id) => itemMap.get(Number(id)) || null,
      getAsync: async (id) => Array.isArray(id) ? id.map((x) => itemMap.get(Number(x))).filter(Boolean) : (itemMap.get(Number(id)) || null),
      getAll: async () => [parentPaper, importedTarget],
    },
    URI: { getItemURI: (it) => "http://zotero.org/users/1/items/" + it.key },
    HTTP: {
      async request(_method, url) {
        // 1. Ostrom (1990) regression: Crossref returns bogus "Kirjat" book review, OpenAlex returns Governing the Commons book
        if (url.includes("api.crossref.org") && url.toLowerCase().includes("ostrom")) {
          return {
            response: {
              message: {
                items: [
                  {
                    type: "journal-article",
                    title: ["Kirjat"],
                    "container-title": ["Sosiologia"],
                    DOI: "10.9999/kirjat.fake",
                    issued: { "date-parts": [[1991]] },
                    author: [{ given: "Matti", family: "Virtanen" }],
                  },
                ],
              },
            },
          };
        }
        if (url.includes("api.openalex.org") && url.toLowerCase().includes("governing")) {
          return {
            response: {
              results: [
                {
                  id: "https://openalex.org/W2123456789",
                  display_name: "Governing the Commons: The Evolution of Institutions for Collective Action",
                  type: "book",
                  publication_year: 1990,
                  cited_by_count: 48200,
                  authorships: [{ author: { display_name: "Elinor Ostrom" } }],
                  primary_location: { source: { display_name: "Cambridge University Press" } },
                },
              ],
            },
          };
        }
        // 2. arXiv fallback when Crossref & OpenAlex return empty results
        if (url.includes("export.arxiv.org/api/query") && url.includes("1706.03762")) {
          return {
            responseText: [
              "<feed><entry>",
              "<title>Attention Is All You Need</title>",
              "<summary>Transformer sequence transduction architecture.</summary>",
              "<published>2017-06-12T17:57:34Z</published>",
              "<author><name>Ashish Vaswani</name></author>",
              "<author><name>Noam Shazeer</name></author>",
              '<link title="pdf" href="http://arxiv.org/pdf/1706.03762v5" />',
              "</entry></feed>",
            ].join(""),
          };
        }
        // 3. Standard DOI match for ZM13 parity
        if (url.includes("10.1207%2Fs15516709cog1202_4") || url.includes("10.1207/s15516709cog1202_4")) {
          if (url.includes("api.crossref.org")) {
            return {
              response: {
                message: {
                  type: "journal-article",
                  title: ["Cognitive load during problem solving: Effects on learning"],
                  "container-title": ["Cognitive Science"],
                  DOI: "10.1207/s15516709cog1202_4",
                  issued: { "date-parts": [[1988]] },
                  author: [{ given: "John", family: "Sweller" }],
                },
              },
            };
          }
          return {
            response: {
              display_name: "Cognitive load during problem solving: Effects on learning",
              type: "article",
              doi: "https://doi.org/10.1207/s15516709cog1202_4",
              publication_year: 1988,
              best_oa_location: { pdf_url: "https://oa.example.org/sweller1988.pdf" },
            },
          };
        }
        return { response: { message: { items: [] }, results: [] } };
      },
    },
    MenuManager: {
      registerMenu(spec) {
        registeredMenus.push(spec);
        return spec.menuID;
      },
      unregisterMenu() {},
    },
    ItemPaneManager: {
      registerSection(spec) {
        itemPaneSpec = spec;
        return "zls-pane-sec";
      },
      unregisterSection() {},
    },
    Reader: {
      _readers: [openReaderInstance],
      registerEventListener(ev, fn) {
        readerListeners.set(ev, fn);
      },
      unregisterEventListener() {},
    },
    getMainWindows: () => [fakeWin],
    getMainWindow: () => fakeWin,
    getActiveZoteroPane: () => ({ getSelectedItems: () => [parentPaper] }),
  };

  const ctx = {
    Zotero: zotero,
    Services: { wm: { getMostRecentWindow: () => null, getEnumerator: () => ({ hasMoreElements: () => false }) } },
    LibrarySentinelCore: sentinelCore,
    AporiaPipelineGuideZotero: {
      detectTheme: () => "light",
    },
    rootURI: "chrome://library-sentinel/",
    addonID: "zotero-library-sentinel@asstrole",
    addonVersion: "1.3.15",
    console,
    Promise,
    Map,
    Set,
    setTimeout,
    clearTimeout,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../addon/content/zotero-sentinel.js"), "utf8"), ctx);
  const sentinel = zotero.LibrarySentinel;
  await sentinel.hooks.onStartup();
  await sentinel.auditLibrary([parentPaper, importedTarget]);

  // [ZM10b Parity] Exactly 3 MenuManager registrations, and zls-item-menu includes library-sentinel-item-harvest
  assert.equal(registeredMenus.length, 3, "ZM10b requires exactly 3 MenuManager.registerMenu registrations");
  const itemMenuSpec = registeredMenus.find((m) => m.menuID === "zls-item-menu");
  assert.ok(itemMenuSpec && itemMenuSpec.menus.some((m) => m.l10nID === "library-sentinel-item-harvest"));

  // [A1 · P0] #3 Ostrom (1990) rejects "Kirjat" and verifies OpenAlex W2123456789 (book)
  const ostromRes = await sentinel.searchCitationChaser(
    "3. Ostrom, E. (1990). Governing the commons: The evolution of institutions for collective action. Cambridge University Press."
  );
  assert.ok(ostromRes.best, "Ostrom (1990) must resolve a verified candidate");
  assert.notEqual(ostromRes.best.title, "Kirjat", "Bogus Crossref Kirjat review must be rejected");
  assert.equal(ostromRes.best.openAlexId, "W2123456789");
  assert.equal(ostromRes.best.itemType, "book");

  // [A1] arXiv Atom XML fallback when Crossref & OpenAlex return 0 matches
  const arxivRes = await sentinel.searchCitationChaser("Vaswani, A., et al. (2017). Attention Is All You Need. arXiv:1706.03762");
  assert.ok(arxivRes.best, "arXiv fallback must resolve candidate");
  assert.equal(arxivRes.best.source, "arxiv");
  assert.equal(arxivRes.best.title, "Attention Is All You Need");
  assert.match(arxivRes.best.oaPdfUrl, /1706\.03762/);

  // [A6] Reader popup theme uses explicit [data-theme="light"|"dark"] (zero prefers-color-scheme media query)
  const popupListener = readerListeners.get("renderTextSelectionPopup");
  let popupBar = null;
  popupListener({
    reader: openReaderInstance,
    doc: readerDoc,
    params: { text: "Sweller, J. (1988). Cognitive load during problem solving." },
    append(n) { popupBar = n; },
  });
  assert.equal(popupBar.getAttribute("data-theme"), "light");
  assert.match(injectedPopupStyle, /\[data-theme="light"\]/);
  assert.doesNotMatch(injectedPopupStyle, /prefers-color-scheme/);

  // Reader Top-Toolbar Harvest Refs button mounted idempotently before #secondaryToolbarToggle
  const mountedBtns = readerDoc.querySelectorAll(".zls-reader-toolbar-harvest-btn");
  assert.equal(mountedBtns.length, 1, "Reader toolbar must mount exactly 1 Harvest Refs button idempotently");
  assert.equal(mountedBtns[0].textContent, "📚 Harvest Refs");
  assert.equal(mountedBtns[0].getAttribute("data-theme"), "light");
  assert.equal(toolbarRight.children[0], mountedBtns[0], "Harvest Refs button must be placed cleanly before #secondaryToolbarToggle");
  mountedBtns[0].click();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(lastOpenedDialogArgs && lastOpenedDialogArgs.tab === "chaser");
  assert.equal(lastOpenedDialogArgs.autoHarvestItemID, 500, "Reader child PDF 501 must resolve to parent item 500 for whole-file harvest");

  // Reader Context Menu: zero-selection appends Harvest Refs; live selection appends 3 items; ZM13 bare mock returns 0 / 1 / 2
  const ctxMenuListener = readerListeners.get("createViewContextMenu");
  const zeroSel = [];
  ctxMenuListener({ reader: { itemID: 501 }, params: { text: "" }, append: (x) => zeroSel.push(x) });
  assert.equal(zeroSel.length, 1, "Zero-selection Reader right-click must append Harvest All References");
  assert.match(zeroSel[0].label, /Harvest All References from This PDF/);

  const liveSel = [];
  ctxMenuListener({
    reader: openReaderInstance,
    params: { text: "Sweller, J. (1988). Cognitive load during problem solving.", pageIndex: 4 },
    append: (x) => liveSel.push(x),
  });
  assert.equal(liveSel.length, 3, "Live Reader selection right-click must append OpenAlex, Citation Chaser, and Whole-PDF Harvest");

  const zm13Tiny = [];
  const zm13Short = [];
  const zm13Valid = [];
  ctxMenuListener({ reader: { itemID: 501 }, params: { text: "ab" }, append: (x) => zm13Tiny.push(x) });
  ctxMenuListener({ reader: { itemID: 501 }, params: { text: "short" }, append: (x) => zm13Short.push(x) });
  ctxMenuListener({ reader: { itemID: 501 }, params: { text: "Sweller (1988). Cognitive load. doi:10.1207/s15516709cog1202_4" }, append: (x) => zm13Valid.push(x) });
  assert.equal(zm13Tiny.length, 0);
  assert.equal(zm13Short.length, 1);
  assert.equal(zm13Valid.length, 2);
  assert.ok([...zeroSel, ...liveSel, ...zm13Short, ...zm13Valid].every((it) => !("icon" in it)));

  // [A7] openWindow("chaser") coerces route slug instead of polluting scopeLabel
  lastOpenedDialogArgs = null;
  sentinel.openWindow("chaser");
  assert.equal(lastOpenedDialogArgs.tab, "chaser");
  assert.equal(lastOpenedDialogArgs.scopeLabel, "My Library");

  // [A8 & B6] Docked Item-Pane renders shortened HYGIENE PULSE and 🔎 Harvest Refs button
  assert.ok(itemPaneSpec && typeof itemPaneSpec.onRender === "function");
  const paneBody = readerDoc.createElement("div");
  itemPaneSpec.onRender({ body: paneBody, item: parentPaper, doc: readerDoc });
  const collectTexts = (n) => (n.textContent || "") + (n.children || []).map(collectTexts).join(" ");
  const paneText = collectTexts(paneBody);
  assert.ok(paneText.includes("HYGIENE PULSE"), "Item-Pane must render shortened HYGIENE PULSE kicker");
  assert.ok(!paneText.includes("LIBRARY HYGIENE PULSE"), "Clipped LIBRARY HYGIENE PULSE kicker must be retired");
  assert.ok(paneText.includes("🔎 Harvest Refs"), "Item-Pane must render 🔎 Harvest Refs alongside Cited By & References");

  // Whole-file Zotero Note harvesting strips HTML and passes sourceKind="markdown"
  const noteHarvest = await sentinel.harvestBibliographyFromItem(502);
  assert.equal(noteHarvest.ok, true);
  assert.ok(noteHarvest.entries.length >= 3, "Zotero Note harvest must extract reference list + inline @citekey/arXiv citations");
  const swellerEntry = noteHarvest.entries.find((e) => e.existingItem && e.existingItem.key === "SWELL88A");
  assert.ok(swellerEntry, "Owned @sweller1988 item must match offline at $0.00");
  assert.ok(swellerEntry.inTextCount >= 2, "In-text citation frequency must be counted");
  assert.equal(swellerEntry.libraryStatus.hasPdf, true);
  assert.equal(swellerEntry.libraryStatus.readingTier, "#tier/1-core");

  // [B1] linkItemsInZotero creates bidirectional dc:relation links
  const linkRes = await sentinel.linkItemsInZotero(500, 600);
  assert.equal(linkRes.ok, true);
  assert.equal(sentinel.areItemsLinkedInZotero(500, 600), true);
  assert.ok(parentPaper.relatedItems.some((u) => u.endsWith("/OSTROM90")));
  assert.ok(importedTarget.relatedItems.some((u) => u.endsWith("/SWELL88A")));

  // 2-Way Trash Undo moves child attachments + imported item to Zotero Trash and refreshes cache
  const undoRes = await sentinel.undoImportedItem(600, 1);
  assert.equal(undoRes.ok, true);
  assert.equal(importedTarget.deleted, true);
  assert.equal(importedChildAtt.deleted, true);
  assert.equal(undoRes.trashedChildren, 1);
  assert.ok(!sentinel.getCachedAuditItems().some((x) => x.key === "OSTROM90"));

  // Clean teardown removes Reader top-toolbar button
  await sentinel.hooks.onShutdown();
  assert.equal(readerDoc.querySelectorAll(".zls-reader-toolbar-harvest-btn").length, 0, "onShutdown must remove Reader toolbar button");
});

test("Wave B2 UI Parity: 3-Mode Destination & Source Browsers, Broadcast Import, .is-import-violet Trash Undo, Global/Item extraTags, Auto-Collapsed Harvester Drawer & 7-Channel Hygiene Pagination", async () => {
  const src = fs.readFileSync(path.join(__dirname, "../addon/content/sentinel-window.js"), "utf8");

  function makeDomHarness() {
    function makeNode(tag, docRef) {
      const attrs = new Map();
      const listeners = new Map();
      const node = {
        nodeType: 1,
        nodeName: String(tag || "div").toLowerCase(),
        tagName: String(tag || "div").toUpperCase(),
        ownerDocument: docRef,
        parentNode: null,
        children: [],
        style: {},
        _text: "",
        disabled: false,
        value: "",
        checked: false,
        selectionStart: 0,
        get firstChild() { return this.children[0] || null; },
        get isConnected() { return true; },
        classList: {
          _set() { return new Set(String(attrs.get("class") || "").split(/\s+/).filter(Boolean)); },
          add(...tokens) { const s = this._set(); tokens.forEach((t) => t && s.add(t)); attrs.set("class", [...s].join(" ")); },
          remove(...tokens) { const s = this._set(); tokens.forEach((t) => s.delete(t)); attrs.set("class", [...s].join(" ")); },
          contains(t) { return this._set().has(t); },
          toggle(t, force) {
            const s = this._set();
            const on = force !== undefined ? Boolean(force) : !s.has(t);
            if (on) s.add(t); else s.delete(t);
            attrs.set("class", [...s].join(" "));
            return on;
          },
        },
        get className() { return attrs.get("class") || ""; },
        set className(v) { attrs.set("class", String(v || "")); },
        setAttribute(k, v) { attrs.set(String(k), String(v)); },
        getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
        hasAttribute(k) { return attrs.has(String(k)); },
        removeAttribute(k) { attrs.delete(String(k)); },
        appendChild(child) {
          if (!child) return child;
          if (child.parentNode && typeof child.parentNode.removeChild === "function") child.parentNode.removeChild(child);
          child.parentNode = this;
          this.children.push(child);
          return child;
        },
        insertBefore(newChild, refChild) {
          if (!newChild) return newChild;
          if (newChild.parentNode && typeof newChild.parentNode.removeChild === "function") newChild.parentNode.removeChild(newChild);
          newChild.parentNode = this;
          const idx = this.children.indexOf(refChild);
          if (idx === -1) this.children.push(newChild);
          else this.children.splice(idx, 0, newChild);
          return newChild;
        },
        removeChild(child) {
          const idx = this.children.indexOf(child);
          if (idx !== -1) {
            this.children.splice(idx, 1);
            child.parentNode = null;
          }
          return child;
        },
        contains(target) {
          if (target === this) return true;
          return this.children.some((c) => typeof c.contains === "function" && c.contains(target));
        },
        addEventListener(type, fn) {
          if (!listeners.has(type)) listeners.set(type, []);
          listeners.get(type).push(fn);
        },
        removeEventListener() {},
        dispatch(type, ev) {
          const fns = listeners.get(type) || [];
          for (const fn of fns) fn(Object.assign({ preventDefault() {}, stopPropagation() {} }, ev || {}));
        },
        focus() {},
        setSelectionRange() {},
        get textContent() {
          if (this.children.length === 0) return this._text;
          return this._text + this.children.map((c) => c.textContent).join("");
        },
        set textContent(v) {
          this.children.forEach((c) => { c.parentNode = null; });
          this.children = [];
          this._text = v === null || v === undefined ? "" : String(v);
        },
        getBoundingClientRect() {
          return { left: 12, top: 12, right: 160, bottom: 40, width: 148, height: 28 };
        },
      };
      return node;
    }

    function findAll(root, pred, out = []) {
      if (!root) return out;
      if (pred(root)) out.push(root);
      for (const ch of root.children || []) findAll(ch, pred, out);
      return out;
    }

    const doc = {
      documentElement: null,
      _root: null,
      createElementNS(_ns, tag) { return makeNode(tag, doc); },
      createElement(tag) { return makeNode(tag, doc); },
      createTextNode(txt) { const n = makeNode("#text", doc); n._text = String(txt || ""); return n; },
      importNode(n) { return n; },
      getElementById(id) {
        if (id === "zls-root") return this._root;
        return findAll(this._root, (n) => n.getAttribute && n.getAttribute("id") === id)[0] || null;
      },
      addEventListener() {},
      removeEventListener() {},
    };
    doc.documentElement = makeNode("html", doc);
    doc._root = makeNode("div", doc);
    doc._root.setAttribute("id", "zls-root");
    doc.documentElement.appendChild(doc._root);
    return { doc, findAll };
  }

  const { doc, findAll } = makeDomHarness();
  const importCalls = [];
  const undoCalls = [];
  const linkCalls = [];
  const ioWrittenFiles = new Map();
  const ioRemovedPaths = [];
  let nextItemId = 900;

  const ioUtilsMock = {
    async makeDirectory() {},
    async writeUTF8(pathStr, content) {
      ioWrittenFiles.set(pathStr, content);
    },
    async write(pathStr, bytes) {
      ioWrittenFiles.set(pathStr, bytes);
    },
    async remove(pathStr) {
      ioRemovedPaths.push(pathStr);
      ioWrittenFiles.delete(pathStr);
    },
  };

  // Generate 75 APA issues to verify 60-per-page Hygiene pagination
  const bigApaIssues = Array.from({ length: 75 }, (_, i) => ({
    id: "apa_" + (i + 1),
    key: "KEY" + (i + 1),
    citekey: "scholar" + (i + 1),
    title: "Cognitive Load Experiment Number " + (i + 1),
    proposedTitle: "Cognitive load experiment number " + (i + 1),
    titleIssues: ["title-case"],
  }));

  const prefStore = new Map();
  let persistedSessionMock = null;
  const zoteroMock = {
    Libraries: { userLibraryID: 1 },
    Items: {
      get: (id) => ({ id, key: "K" + id, libraryID: 1 }),
      async getAll() { return [{ id: 101, key: "SW1988" }, { id: 102, key: "KN1979" }, { id: 201, key: "GAP201" }]; },
    },
    HTTP: {
      async request(_m, url) {
        if (/\.pdf($|\?)/i.test(String(url || ""))) {
          return { status: 200, response: Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n") };
        }
        const pageMatch = /[?&]page=(\d+)/.exec(url);
        const pageNum = pageMatch ? Number(pageMatch[1]) : 1;
        return {
          response: {
            meta: { count: 60, page: pageNum, per_page: 25 },
            results: [
              {
                id: "https://openalex.org/W100" + pageNum + "1",
                display_name: "Cognitive Load Architecture Page " + pageNum + " A",
                type: "article",
                publication_year: 2024,
                publication_date: "2024-05-01",
                doi: "https://doi.org/10.1000/cog." + pageNum + ".1",
                cited_by_count: 18,
                open_access: { is_oa: true },
                best_oa_location: { pdf_url: "https://oa.example.org/p" + pageNum + "_1.pdf", source: { display_name: "Cognitive Science", type: "journal" } },
                primary_location: { source: { display_name: "Cognitive Science", type: "journal" } },
                authorships: [{ author: { display_name: "John Sweller" } }],
                abstract_inverted_index: {
                  "Methods:": [0],
                  This: [1],
                  randomized: [2],
                  controlled: [3],
                  trial: [4],
                  "(n": [5],
                  "=": [6],
                  "120,": [7],
                  p: [8],
                  "<": [9],
                  "0.01)": [10],
                  examines: [11],
                  cognitive: [12],
                  load: [13],
                  and: [14],
                  working: [15],
                  memory: [16],
                  during: [17],
                  problem: [18],
                  "solving.": [19],
                  "Results:": [20],
                  Risk: [21],
                  of: [22],
                  bias: [23],
                  remained: [24],
                  "low.": [25],
                },
              },
              {
                id: "https://openalex.org/W100" + pageNum + "2",
                display_name: "Institutional Governance Framework Page " + pageNum + " B",
                type: "article",
                publication_year: 2023,
                publication_date: "2023-09-10",
                doi: "https://doi.org/10.1000/inst." + pageNum + ".2",
                cited_by_count: 7,
                open_access: { is_oa: false },
                primary_location: { source: { display_name: "Governance Review", type: "journal" } },
                authorships: [{ author: { display_name: "Elinor Ostrom" } }],
              },
              {
                id: "https://openalex.org/W100" + pageNum + "3",
                display_name: "Systematic Review Synthesis Page " + pageNum + " C",
                type: "article",
                publication_year: 2022,
                publication_date: "2022-03-15",
                doi: "https://doi.org/10.1000/sys." + pageNum + ".3",
                cited_by_count: 42,
                open_access: { is_oa: true },
                best_oa_location: { pdf_url: "https://oa.example.org/p" + pageNum + "_3.pdf", source: { display_name: "BMJ", type: "journal" } },
                primary_location: { source: { display_name: "BMJ", type: "journal" } },
                authorships: [{ author: { display_name: "Matthew Page" } }],
              },
            ],
          },
        };
      },
    },
    LibrarySentinel: {
      getPref: (k, defVal) => (prefStore.has(k) ? prefStore.get(k) : defVal),
      setPref(k, val) {
        prefStore.set(k, val);
      },
      readPersistedSentinelSession: async () => (persistedSessionMock ? JSON.parse(JSON.stringify(persistedSessionMock)) : null),
      writePersistedSentinelSession: async (payload) => {
        persistedSessionMock = JSON.parse(JSON.stringify(payload));
        return { ok: true, mode: "mock" };
      },
      recordRecentImportDestination() {},
      listDestinationLibraries: () => [
        {
          libraryID: 1,
          name: "My Library",
          editable: true,
          isGroup: false,
          collections: [
            { id: 10, key: "COL_COG", name: "Cognitive Load", parentID: null, parentKey: "", itemCount: 8 },
            { id: 11, key: "COL_COG_SUB", name: "Working Memory Sub", parentID: 10, parentKey: "COL_COG", itemCount: 3 },
            { id: 20, key: "COL_INST", name: "Institutions", parentID: null, parentKey: "", itemCount: 5 },
          ],
        },
      ],
      getRecentImportDestinations: () => [],
      getActiveStudyFrontierSeeds: () => ({
        studyName: "Research Study",
        seeds: [
          { id: "seed_1", label: "Working Memory", query: "working memory architecture", studyTag: "#wm" },
          { id: "seed_2", label: "Collective Action", query: "collective action institutions", studyTag: "#commons" },
        ],
      }),
      getSelectedZoteroSeedItem: () => ({ itemID: 500, key: "SWELL88A", title: "Sweller (1988) Anchor", displayTitle: "Sweller (1988) — Cognitive Load" }),
      getCachedAuditItems: () => [
        { itemID: 101, id: "101", key: "SW1988", citekey: "sweller1988", title: "Cognitive load during problem solving", year: "1988", doi: "10.1207/s15516709cog1202_4", hasPdf: true, readingTier: "#tier/1-core", tags: ["#cognitive-load", "#tier/1-core"] },
        { itemID: 102, id: "102", key: "KN1979", citekey: "kahneman1979", title: "Prospect theory: An analysis of decision under risk", year: "1979", doi: "10.2307/1914185", hasPdf: false, readingTier: "", tags: ["#decision-theory"] },
      ],
      listHarvestableSources: async () => [
        { itemID: 500, key: "SWELL88A", libraryID: 1, libraryName: "My Library", isGroup: false, collectionIDs: [10], title: "Cognitive load during problem solving", displayTitle: "Sweller (1988) — Cognitive load", citekey: "sweller1988", creators: "Sweller, J.", year: "1988", hasPdf: true, hasNote: true, sourceType: "pdf", isOpenReader: true, isSelectedInZotero: true },
        { itemID: 601, key: "OSTROM90G", libraryID: 2, libraryName: "Commons Lab", isGroup: true, collectionIDs: [], title: "Governing the commons", citekey: "ostrom1990", creators: "Ostrom, E.", year: "1990", hasPdf: false, hasNote: true, sourceType: "note", isOpenReader: false, isSelectedInZotero: false },
      ],
      harvestBibliographyFromItem: async (itemID) => ({
        ok: true,
        mode: "reference-section",
        sourceTitle: "Sweller (1988) Source PDF",
        citingItemID: itemID,
        citingItemKey: "SWELL88A",
        citedInTextTotal: 6,
        sectionText: [
          "1. Sweller, J. (1988). Cognitive load during problem solving. Cognitive Science, 12(2), 257-285. https://doi.org/10.1207/s15516709cog1202_4",
          "2. Kahneman, D., & Tversky, A. (1979). Prospect theory. Econometrica, 47(2), 263-291. https://doi.org/10.2307/1914185",
          "3. Ostrom, E. (1990). Governing the commons. Cambridge University Press.",
          "4. Vaswani, A., Shazeer, N., Parmar, N., et al. (2017). Attention is all you need. Advances in Neural Information Processing Systems, 30.",
        ].join("\n"),
        entries: [
          {
            raw: "1. Sweller, J. (1988). Cognitive load during problem solving. https://doi.org/10.1207/s15516709cog1202_4",
            cleaned: "Sweller, J. (1988). Cognitive load during problem solving. https://doi.org/10.1207/s15516709cog1202_4",
            titleQuery: "Cognitive load during problem solving",
            firstAuthor: "Sweller",
            year: "1988",
            doi: "10.1207/s15516709cog1202_4",
            inTextCount: 4,
            existingItem: { itemID: 101, key: "SW1988", citekey: "sweller1988", hasPdf: true, readingTier: "#tier/1-core" },
            libraryStatus: { citekey: "sweller1988", key: "SW1988", hasPdf: true, readingTier: "#tier/1-core" },
          },
          {
            raw: "2. Kahneman, D., & Tversky, A. (1979). Prospect theory. https://doi.org/10.2307/1914185",
            cleaned: "Kahneman, D., & Tversky, A. (1979). Prospect theory. https://doi.org/10.2307/1914185",
            titleQuery: "Prospect theory",
            firstAuthor: "Kahneman",
            year: "1979",
            doi: "10.2307/1914185",
            inTextCount: 2,
            existingItem: { itemID: 102, key: "KN1979", citekey: "kahneman1979", hasPdf: false },
            libraryStatus: { citekey: "kahneman1979", key: "KN1979", hasPdf: false, readingTier: "" },
          },
          {
            raw: "3. Ostrom, E. (1990). Governing the commons. Cambridge University Press.",
            cleaned: "Ostrom, E. (1990). Governing the commons. Cambridge University Press.",
            titleQuery: "Governing the commons",
            firstAuthor: "Ostrom",
            year: "1990",
            inTextCount: 0,
            existingItem: null,
            libraryStatus: null,
          },
          {
            raw: "4. Vaswani, A., Shazeer, N., et al. (2017). Attention is all you need. NeurIPS, 30.",
            cleaned: "Vaswani, A., Shazeer, N., et al. (2017). Attention is all you need. NeurIPS, 30.",
            titleQuery: "Attention is all you need",
            firstAuthor: "Vaswani",
            year: "2017",
            inTextCount: 1,
            existingItem: null,
            libraryStatus: null,
          },
        ],
      }),
      importChasedReference: async (cand, opts) => {
        const id = ++nextItemId;
        const colName = opts.collectionID === 10 ? "Cognitive Load" : opts.collectionID === 20 ? "Institutions" : "_Frontier_Inbox";
        importCalls.push({ title: cand.title, opts, itemID: id, colName });
        return {
          ok: true,
          itemID: id,
          itemKey: "IMP" + id,
          libraryID: opts.libraryID || 1,
          collectionID: opts.collectionID || null,
          collectionName: colName,
          attachedPdf: Boolean(cand.oaPdfUrl),
          linkedRelation: Boolean(opts.linkDcRelation && opts.citingItemID),
        };
      },
      undoImportedItem: async (idOrKey, libID) => {
        undoCalls.push({ idOrKey, libID });
        return { ok: true, itemID: idOrKey, trashedChildren: 1 };
      },
      linkItemsInZotero: async (citingID, citedID) => {
        linkCalls.push([citingID, citedID]);
        return { ok: true, citingItemID: citingID, citedItemID: citedID };
      },
      areItemsLinkedInZotero: () => false,
      pickLocalDestinationFolder: async () => ({
        ok: true,
        path: "/tmp/lit-export",
        leafName: "lit-export",
      }),
      auditLibrary: async () => ({
        summary: {
          healthScore: 84,
          totalItems: 90,
          apaCount: 75,
          metadataGapCount: 1,
          preprintCount: 1,
          missingPdfCount: 1,
          duplicateGroupCount: 0,
          tagCollisionCount: 1,
          attachmentRenameCount: 1,
        },
        apaIssues: bigApaIssues,
        metadataGaps: [
          {
            id: "201",
            key: "GAP201",
            citekey: "incomplete2022",
            itemType: "journalArticle",
            creators: "Page, M. J.",
            year: "",
            title: "Systematic review guideline draft",
            metadataGaps: ["missing-year", "missing-doi"],
          },
        ],
        preprints: [
          { id: "101", key: "SW1988", citekey: "vaswani2017", server: "arXiv", preprintId: "1706.03762", title: "Attention Is All You Need" },
        ],
        missingPdfs: [{ id: "102", key: "KN1979", citekey: "kahneman1979", creators: "Kahneman", year: "1979", itemType: "journalArticle", title: "Prospect theory" }],
        duplicateDois: [],
        duplicateTitleYears: [],
        tagCollisions: [{ lowerKey: "#ml", canonicalTag: "#ML", totalUses: 4, itemKeys: ["SW1988"], variants: [{ tag: "#ML", count: 3 }, { tag: "#ml", count: 1 }] }],
        attachmentRenames: [{ id: 301, key: "ATT301", citekey: "vaswani2017", creators: "Vaswani", year: "2017", title: "Attention", currentFilename: "1706.03762.pdf", proposedFilename: "Vaswani (2017) - Attention.pdf" }],
      }),
    },
  };

  const win = {
    arguments: [{}],
    LibrarySentinelCore: sentinelCore,
    Zotero: zoteroMock,
    IOUtils: ioUtilsMock,
    opener: { Zotero: zoteroMock },
    innerWidth: 1120,
    innerHeight: 760,
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };

  vm.runInNewContext(src, {
    window: win,
    document: doc,
    Zotero: zoteroMock,
    IOUtils: ioUtilsMock,
    LibrarySentinelCore: sentinelCore,
    console,
    Promise,
    Map,
    Set,
    Uint8Array,
    setTimeout,
    clearTimeout,
    queueMicrotask,
  });
  const ui = win.LibrarySentinelUI;
  ui.init();
  const st = ui._getStateForTest();

  // ── 0. Top-to-Bottom Vertical Order (Row 1 Gauge+LEDs -> Row 2 Parked IMPORT TO+TAGS -> Row 3 36px Left-Drawer Workbench) ──
  assert.equal(st.frontierActiveDrawer, "search", "Tab 1 standby must default frontierActiveDrawer to 'search'");
  const tab1Rails = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-drawer-rail"));
  assert.equal(tab1Rails.length, 3, "Tab 1 must render 3 36px left-folding drawer rails (search, seeds, rules)");
  const rootKidsTab1 = doc._root.children;
  const idxBezel1 = rootKidsTab1.findIndex((n) => n.classList && n.classList.contains("zls-annun-bezel"));
  const idxParked1 = rootKidsTab1.findIndex((n) => n.classList && n.classList.contains("is-parked-over-drawers"));
  const idxShell1 = rootKidsTab1.findIndex((n) => n.classList && n.classList.contains("zls-workbench-shell"));
  assert.ok(idxBezel1 > 0 && idxParked1 === idxBezel1 + 1 && idxShell1 === idxParked1 + 1, "Parked IMPORT TO + TAGS bar must sit directly below Green Gauge LED bar and directly over .zls-workbench-shell");

  // Accordion single-open rule on Tab 1 left rails: clicking 'seeds' closes 'search' and opens 'seeds'
  const seedsRail = tab1Rails.find((n) => n.getAttribute("data-drawer") === "seeds");
  seedsRail.dispatch("click");
  assert.equal(st.frontierActiveDrawer, "seeds");
  const openDrawersAfterSwitch = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-open-drawer"));
  assert.equal(openDrawersAfterSwitch.length, 1, "Accordion rule: at most ONE left drawer may unfold at a time");
  assert.equal(openDrawersAfterSwitch[0].getAttribute("data-open-drawer"), "seeds");
  // Re-open 'search' drawer to run OpenAlex search
  const searchRail = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-drawer-rail") && n.getAttribute("data-drawer") === "search")[0];
  searchRail.dispatch("click");
  assert.equal(st.frontierActiveDrawer, "search");

  // ── 1. Tab 1 OpenAlex Pagination (+ Load Next 25), Auto-Fold, History Back Stack, Leaf-Only Per-Item Dest, Progressive Tags, Multi-Select & Local Folder Save/Undo ──
  st.frontierQuery = "cognitive load";
  const searchBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "Search OpenAlex")[0];
  searchBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(st.frontierResults.length, 3);
  assert.equal(st.frontierTotalCount, 60);
  assert.equal(st.frontierHasMore, true);
  assert.equal(st.frontierActiveDrawer, "", "Tab 1 left drawers must auto-fold flush to 36px rail once results load so Results Console starts at Pixel 1");
  assert.ok(doc._root.textContent.includes("3 / 60 WORKS"), "Corpus lamp must show loaded / totalCount WORKS");

  // Click + Load Next 25 -> appends page 2 results & pushes history on next new topic search
  const loadMoreBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent.includes("+ Load Next 25"))[0];
  assert.ok(loadMoreBtn, "Tab 1 must render + Load Next 25 pagination button");
  loadMoreBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(st.frontierResults.length, 6);

  // Click ✎ Refine Search in Pixel-1 SHOWING RESULTS FOR bar to unfold Search drawer and run a second query -> verify ← Back
  const refineSearchBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "✎ Refine Search")[0];
  assert.ok(refineSearchBtn, "Pixel-1 SHOWING RESULTS FOR header must expose ✎ Refine Search drawer toggle");
  refineSearchBtn.dispatch("click");
  assert.equal(st.frontierActiveDrawer, "search");
  st.frontierQuery = "institutional governance";
  const searchBtn2 = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "Search OpenAlex")[0];
  searchBtn2.dispatch("click");
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(st.frontierActiveDrawer, "");
  assert.equal(st.frontierHistoryStack.length, 1);
  const backBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "← Back")[0];
  assert.ok(backBtn, "SHOWING RESULTS FOR must render ← Back button when history stack is non-empty");
  backBtn.dispatch("click");
  assert.equal(st.frontierQuery, "cognitive load");
  assert.equal(st.frontierResults.length, 6);

  // Verify signature purple dashed import buttons (.is-import-violet) & Law-6 leaf-only per-card Destination Browser modal
  const cardImportBtns = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "+ Import to Zotero");
  assert.ok(cardImportBtns.length >= 3);
  assert.ok(cardImportBtns[0].classList.contains("is-import-violet"), "+ Import to Zotero must carry .is-import-violet purple dashed class");

  const cardDestBtns = findAll(
    doc._root,
    (n) =>
      n.tagName === "BUTTON" &&
      n.classList &&
      n.classList.contains("zls-card-dest-btn") &&
      !n.classList.contains("zls-prog-tag-add")
  );
  assert.ok(cardDestBtns.length >= 3, "Every unowned card must render a Law-6 leaf-only per-card destination selector");
  const firstDestLbl = findAll(cardDestBtns[0], (n) => n.classList && n.classList.contains("zls-card-dest-lbl"))[0];
  assert.ok(firstDestLbl && firstDestLbl.textContent === "_Frontier_Inbox", "Per-card destination pill must display ONLY the short leaf name inside .zls-card-dest-lbl");
  assert.ok((cardDestBtns[0].getAttribute("title") || "").includes("My Library"), "Per-card destination pill must keep full library path in title tooltip");

  cardDestBtns[0].dispatch("click");
  const destModal = doc.getElementById("zls-dest-modal-backdrop");
  assert.ok(destModal, "Clicking per-card destination button MUST open the 3-Mode openSentinelDestinationPickerModal");
  assert.ok(
    destModal.textContent.includes("Search All") &&
    destModal.textContent.includes("Zotero Collections") &&
    destModal.textContent.includes("Local & Quick"),
    "Unified Destination 3-Mode Browser must render Search All · Zotero Collections · Local & Quick tabs"
  );
  assert.ok(destModal.textContent.includes("ACTIVE TARGET"), "Destination 3-Mode Browser must render ACTIVE TARGET breadcrumb kicker");
  assert.ok(destModal.textContent.includes("↺ Use Global Default"), "Per-card 3-Mode Destination Modal must render ↺ Use Global Default button");
  assert.ok(destModal.textContent.includes("Choose Local Disk Folder…") && destModal.textContent.includes("Folder Color:"), "3-Mode Destination Modal must expose Choose Local Disk Folder… + Folder Color: swatch selector");
  assert.ok(destModal.textContent.includes("▸ Expand"), "Mode 2 Zotero Collections toolbar must render ▸ Expand when nested subcollections exist");
  // Pick "Cognitive Load" collection (id 10) inside 3-Mode Tree
  const cogNode = findAll(destModal, (n) => n.classList && n.classList.contains("zls-dest-tree-node") && n.textContent.includes("Cognitive Load"))[0];
  assert.ok(cogNode);
  cogNode.dispatch("click");
  assert.equal(st.frontierResults[0]._targetDestId, "lib:1::col:COL_COG");

  // Upgrade 3: Progressive Inline Tag Selectables on the parked IMPORT TO + TAGS bar ([🏷️ tag1 ▾ | ×] -> fresh [+ Tag ▾] opens to the right!)
  const parkedBar = findAll(doc._root, (n) => n.classList && n.classList.contains("is-parked-over-drawers"))[0];
  const globalAddTagBtn = findAll(parkedBar, (n) => n.classList && n.classList.contains("zls-prog-tag-add"))[0];
  assert.ok(globalAddTagBtn, "Parked routing bar must expose [+ Tag ▾] progressive tag button");
  globalAddTagBtn.dispatch("click");
  const tagPopover = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-avio-popover"))[0];
  assert.ok(tagPopover, "Clicking [+ Tag ▾] must open searchable Zotero tag popover");
  const cogTagOpt = findAll(tagPopover, (n) => n.classList && n.classList.contains("zls-avio-opt") && n.textContent.includes("#cognitive-load"))[0];
  assert.ok(cogTagOpt);
  cogTagOpt.dispatch("click");
  assert.deepEqual([...st.globalImportTags], ["#cognitive-load"]);
  const parkedBarAfterTag = findAll(doc._root, (n) => n.classList && n.classList.contains("is-parked-over-drawers"))[0];
  const progStripKids = findAll(parkedBarAfterTag, (n) => n.classList && n.classList.contains("zls-prog-tag-strip"))[0].children;
  assert.equal(progStripKids.length, 2, "Progressive tag strip must render [🏷️ #cognitive-load ×] AND a fresh [+ Tag ▾] immediately to its right");
  assert.ok(progStripKids[0].classList.contains("zls-prog-tag-pill"));
  assert.ok(progStripKids[1].classList.contains("zls-prog-tag-add"));

  // Assign Global Tag ("#global-batch") + Item-Level Tag on Card 2 ("#ostrom-focus") -> surfaces 📡 Import Preselected (2)
  st.globalImportTags = ["#global-batch"];
  st.frontierResults[1]._importTags = ["#ostrom-focus"];
  st.frontierItemTagOverrides.set(st.frontierResults[1].uid, ["#ostrom-focus"]);
  ui.applyArgs({}); // re-render preserving state

  const preselectedBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent.includes("📡 Import Preselected (2)"))[0];
  const importAllNewBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent.includes("📥 Import All New (6)"))[0];
  assert.ok(preselectedBtn && preselectedBtn.classList.contains("is-import-violet"), "Tab 1 must render 📡 Import Preselected (2) in violet dashed style");
  assert.ok(importAllNewBtn && importAllNewBtn.classList.contains("is-import-violet"), "Tab 1 must render 📥 Import All New (6) in violet dashed style");

  // Broadcast import the 2 preselected cards -> Card 1 goes to Collection 10, Card 2 goes to Inbox with merged global+item tags
  preselectedBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(importCalls.length, 2);
  assert.equal(importCalls[0].opts.collectionID, 10);
  assert.deepEqual([...importCalls[0].opts.extraTags], ["#global-batch"]);
  assert.deepEqual([...importCalls[1].opts.extraTags], ["#global-batch", "#ostrom-focus"]);

  // Latched ✓ Imported button supports 2-way click-again Undo -> moves to Zotero Trash and restores + Import to Zotero
  const latchedUndoBtns = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-imported-undo-btn"));
  assert.equal(latchedUndoBtns.length, 2);
  assert.equal(latchedUndoBtns[0].getAttribute("aria-pressed"), "true");
  assert.ok(latchedUndoBtns[0].textContent.includes("✓ Imported · Cognitive Load"));
  latchedUndoBtns[0].dispatch("click");
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(undoCalls.length, 1);
  assert.equal(st.frontierImportedByUid.has(st.frontierResults[0].uid), false, "Undo must clear session imported state and restore + Import button");

  // Upgrade 2: Multi-Select [✓] Checkboxes Batch Bar + Local Disk Folder (+ Save to Folder & 2-way IOUtils.remove Undo)
  const cardCheckboxes = findAll(doc._root, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "checkbox");
  assert.ok(cardCheckboxes.length >= 4, "Unowned Tab 1 cards must expose [✓] selection checkboxes");
  cardCheckboxes[1].checked = true;
  cardCheckboxes[1].dispatch("change");
  cardCheckboxes[2].checked = true;
  cardCheckboxes[2].dispatch("change");
  assert.equal(st.frontierSelectedUids.size, 2);
  const batchBar = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-selection-batch-bar"))[0];
  assert.ok(batchBar, "Checking >= 1 cards must surface .zls-selection-batch-bar");
  assert.ok(
    batchBar.textContent.includes("2 selected:") &&
    batchBar.textContent.includes("Set Destination (2) ▾") &&
    !batchBar.textContent.includes("📁") &&
    batchBar.textContent.includes("🏷️ Add Tag (2) ▾") &&
    batchBar.textContent.includes("+ Import Selected (2)") &&
    batchBar.textContent.includes("Clear ✓")
  );

  // Use batch "Set Destination (2) ▾" -> verify 5-dot folder accent swatch picker & pick "📂 Local Disk Folder…"
  const batchSetDestBtn = findAll(batchBar, (n) => n.tagName === "BUTTON" && n.textContent.includes("Set Destination (2) ▾"))[0];
  batchSetDestBtn.dispatch("click");
  const batchDestModal = doc.getElementById("zls-dest-modal-backdrop");
  const swatchDots = findAll(batchDestModal, (n) => n.classList && n.classList.contains("zls-folder-swatch-dot"));
  assert.equal(swatchDots.length, 5, "3-Mode Destination Modal must expose 5-dot Local Folder Accent swatch picker (Gold, Emerald, Violet, Amber, Rose)");
  assert.equal(batchDestModal.getAttribute("data-folder-accent"), "gold", "Local folder accent must default to warm Gold");
  const emeraldDot = swatchDots.find((d) => d.getAttribute("data-folder-swatch") === "emerald");
  assert.ok(emeraldDot);
  emeraldDot.dispatch("click");
  assert.equal(prefStore.get("localFolderDestAccentColor"), "emerald", "Clicking a folder swatch dot must persist localFolderDestAccentColor via setPref");
  assert.equal(doc._root.getAttribute("data-folder-accent"), "emerald", "Root workspace must immediately carry chosen data-folder-accent");
  assert.equal(batchDestModal.getAttribute("data-folder-accent"), "emerald", "Open 3-Mode Destination Modal must stay mounted and update data-folder-accent");
  const pickLocalFolderBtn = findAll(batchDestModal, (n) => n.tagName === "BUTTON" && n.textContent.includes("Choose Local Disk Folder…"))[0];
  assert.ok(pickLocalFolderBtn);
  pickLocalFolderBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 20));

  const saveToFolderBtns = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "+ Save to Folder");
  assert.equal(saveToFolderBtns.length, 2, "Cards targeting a Local Disk Folder must switch button label to '+ Save to Folder'");
  assert.ok(saveToFolderBtns[0].classList.contains("is-import-violet"));
  saveToFolderBtns[0].dispatch("click");
  await new Promise((r) => setTimeout(r, 25));
  assert.ok(ioWrittenFiles.size >= 3, "+ Save to Folder must write .md, .bib, and OA .pdf into local folder via IOUtils");

  const folderUndoBtn = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-imported-undo-btn") && n.textContent.includes("✓ In Folder · lit-export"))[0];
  assert.ok(folderUndoBtn, "Saved local-folder card must latch to '✓ In Folder · lit-export'");
  folderUndoBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(ioRemovedPaths.length >= 3, "Clicking latched '✓ In Folder' button again must remove saved files via IOUtils.remove");
  assert.equal(ioWrittenFiles.size, 0);

  // ── 2. Tab 2 4-Rail Left-Folding Console, Parked IMPORT TO+TAGS, 3-Mode Source Browser, Auto-Folded Harvest, Rich Diagnostics & Unmatched Fallback Import ──
  ui.applyArgs({ tab: "chaser" });
  assert.equal(st.chaserActiveDrawer, "harvest", "Tab 2 standby must default chaserActiveDrawer to 'harvest'");
  const tab2Rails = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-drawer-rail"));
  assert.equal(tab2Rails.length, 4, "Tab 2 must render 4 36px left-folding drawer rails (harvest, reader, paste, rules)");
  const rootKidsTab2 = doc._root.children;
  const idxBezel2 = rootKidsTab2.findIndex((n) => n.classList && n.classList.contains("zls-annun-bezel"));
  const idxParked2 = rootKidsTab2.findIndex((n) => n.classList && n.classList.contains("is-parked-over-drawers"));
  const idxShell2 = rootKidsTab2.findIndex((n) => n.classList && n.classList.contains("zls-workbench-shell"));
  assert.ok(idxBezel2 > 0 && idxParked2 === idxBezel2 + 1 && idxShell2 === idxParked2 + 1, "Tab 2 must park IMPORT TO + TAGS directly below Gauge LED bar and directly over .zls-workbench-shell");

  const browseSourceBtn = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-frontier-paper-picker"))[0];
  assert.ok(browseSourceBtn && browseSourceBtn.classList.contains("is-zotero-dest-blue"), "Harvest File source picker must carry .is-zotero-dest-blue when a Zotero item is active");
  browseSourceBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 15));
  const harvSourceModal = doc.getElementById("zls-harvest-source-modal-backdrop");
  assert.ok(harvSourceModal, "Tab 2 Source Picker MUST open unified 3-Mode openSentinelHarvestSourceBrowserModal");
  assert.equal(harvSourceModal.getAttribute("data-folder-accent"), "emerald", "Harvest 3-Mode Source Browser must inherit user's active data-folder-accent");
  assert.ok(
    harvSourceModal.textContent.includes("ACTIVE SOURCE") &&
    harvSourceModal.textContent.includes("✕ Clear") &&
    harvSourceModal.textContent.includes("Search All (2)") &&
    harvSourceModal.textContent.includes("Zotero Collections (3)") &&
    harvSourceModal.textContent.includes("Local File & Active"),
    "Harvest 3-Mode Source Browser must render ACTIVE SOURCE + ✕ Clear + vector-icon tabs without emoji prefixes"
  );
  const harvModeBtns = findAll(harvSourceModal, (n) => n.classList && n.classList.contains("zls-dest-mode-btn") && !n.classList.contains("zls-dest-clear-source-btn"));
  assert.equal(harvModeBtns.length, 3);
  for (const mb of harvModeBtns) {
    assert.equal(/[🔍🌲📂📁]/.test(mb.textContent), false, "3-Mode Browser tab labels must have ZERO emoji prefixes");
    assert.ok(findAll(mb, (n) => n.tagName && n.tagName.toLowerCase() === "svg").length >= 1, "Every 3-Mode Browser tab button must render a crisp SVG vector icon");
  }
  // Verify rich 2-line scholarly rows + PDF in Zotero Blue + Shared Group badge + keyboard ArrowDown/Enter support
  const twoLineRows = findAll(harvSourceModal, (n) => n.classList && n.classList.contains("is-two-line-row"));
  assert.equal(twoLineRows.length, 2, "Search All must render 2 rich 2-line scholarly source rows");
  assert.ok(twoLineRows[0].textContent.includes("@sweller1988 · Sweller (1988)"), "Line 2 metadata must display @citekey · Author (Year)");
  assert.ok(twoLineRows[1].textContent.includes("Commons Lab") && twoLineRows[1].textContent.includes("@ostrom1990 · Ostrom (1990)"), "Group library row must show [Shared Library] badge + @citekey · Author (Year)");
  const pdfBlueStamps = findAll(twoLineRows[0], (n) => n.classList && n.classList.contains("zls-dest-stamp") && n.classList.contains("is-zotero-dest-blue") && n.textContent === "PDF");
  assert.equal(pdfBlueStamps.length, 1, "PDF stamp on 2-line source row must carry Zotero Blue (.is-zotero-dest-blue)");

  // Switch to Mode 2 (Zotero Collections) -> verify ▸ Expand button & live collection-scoped filtering
  harvModeBtns[1].dispatch("click");
  assert.ok(harvSourceModal.textContent.includes("▸ Expand"), "Harvest Mode 2 Zotero Collections toolbar must render ▸ Expand button when nested collections exist");
  const harvCogCol = findAll(harvSourceModal, (n) => n.classList && n.classList.contains("zls-dest-tree-node") && n.textContent.includes("Cognitive Load"))[0];
  assert.ok(harvCogCol);
  harvCogCol.dispatch("click");
  assert.equal(findAll(harvSourceModal, (n) => n.classList && n.classList.contains("is-two-line-row")).length, 1, "Clicking Cognitive Load collection must scope right-pane harvest sources live to matching collection items");

  // Switch to Mode 3 (Local File & Active) -> verify 5-dot Folder Color swatch selector alongside Pick Local .pdf or .md File from Disk… hero card
  const harvModeBtnsAfterTree = findAll(harvSourceModal, (n) => n.classList && n.classList.contains("zls-dest-mode-btn") && !n.classList.contains("zls-dest-clear-source-btn"));
  harvModeBtnsAfterTree[2].dispatch("click");
  const localHeroCard = findAll(harvSourceModal, (n) => n.classList && n.classList.contains("zls-local-file-hero-btn") && n.classList.contains("is-local-folder-dest"))[0];
  assert.ok(localHeroCard && localHeroCard.textContent.includes("Pick Local .pdf or .md File from Disk…"), "Mode 3 must render Pick Local .pdf or .md File from Disk… hero card tinted in .is-local-folder-dest");
  const harvSwatches = findAll(harvSourceModal, (n) => n.classList && n.classList.contains("zls-folder-swatch-dot"));
  assert.equal(harvSwatches.length, 5, "Harvest Mode 3 must include 5-dot Folder Color swatch selector alongside local file hero card");
  const violetSwatch = harvSwatches.find((d) => d.getAttribute("data-folder-swatch") === "violet");
  violetSwatch.dispatch("click");
  assert.equal(prefStore.get("localFolderDestAccentColor"), "violet");
  assert.equal(harvSourceModal.getAttribute("data-folder-accent"), "violet");
  assert.equal(doc._root.getAttribute("data-folder-accent"), "violet");
  // Close modal and trigger 📚 Harvest Whole File
  harvSourceModal.__aaClose();
  const harvestWholeBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "📚 Harvest Whole File")[0];
  assert.ok(harvestWholeBtn);
  harvestWholeBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 25));

  assert.equal(st.chaserQueue.length, 4);
  assert.equal(st.chaserSourceKind, "harvest");
  // All 4 left drawers must auto-fold flush to the 36px left rail once harvest populates queue
  assert.equal(st.chaserActiveDrawer, "", "Tab 2 drawers must auto-fold flush to 36px rail once whole-file harvest populates queue");
  assert.equal(
    findAll(doc._root, (n) => n.classList && n.classList.contains("zls-open-drawer")).length,
    0,
    "Zero open drawers may cover width after whole-file harvest auto-folds"
  );
  // Clicking the 'paste' rail unfolds Drawer 3 with raw textarea, and [◀ Fold] docks it back to 36px rail
  const pasteRail = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-drawer-rail") && n.getAttribute("data-drawer") === "paste")[0];
  assert.ok(pasteRail);
  pasteRail.dispatch("click");
  assert.equal(st.chaserActiveDrawer, "paste");
  assert.equal(findAll(doc._root, (n) => n.classList && n.classList.contains("zls-chaser-hero-textarea")).length, 1);
  const foldDrawerBtn = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-drawer-fold-btn"))[0];
  assert.ok(foldDrawerBtn && foldDrawerBtn.textContent === "◀ Fold");
  foldDrawerBtn.dispatch("click");
  assert.equal(st.chaserActiveDrawer, "");

  // Verify rich diagnostics: Cited N× in text, 📄 PDF Ready, ⚠ Missing PDF, #tier/1-core, ⚠ OWNED: NO PDF (1), 🔗 Link All Owned (2)
  const tab2Text = doc._root.textContent;
  assert.ok(tab2Text.includes("Cited 4× in text"));
  assert.ok(tab2Text.includes("📄 PDF Ready"));
  assert.ok(tab2Text.includes("⚠ Missing PDF"));
  assert.ok(tab2Text.includes("#tier/1-core"));
  assert.ok(tab2Text.includes("⚠ OWNED: NO PDF (1)"));
  assert.ok(tab2Text.includes("💾 Export ▾"));
  assert.ok(tab2Text.includes("🎁 + Share Kit"));

  const linkAllOwnedBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent.includes("🔗 Link All Owned (2)"))[0];
  assert.ok(linkAllOwnedBtn, "Tab 2 header must render batch 🔗 Link All Owned (2) button when citing item is active");
  linkAllOwnedBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(linkCalls.length, 2);

  // Unmatched/unverified cards expose ✎ Edit Line and + Import Parsed Metadata (.is-import-violet)
  const editLineBtns = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "✎ Edit Line");
  const fallbackImpBtns = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "+ Import Parsed Metadata");
  assert.equal(editLineBtns.length, 2);
  assert.equal(fallbackImpBtns.length, 2);
  assert.ok(fallbackImpBtns[0].classList.contains("is-import-violet"));

  // ── 3. Tab 3 7-Channel Library Hygiene: Filter Casing, + Show Next 60 Pagination, Batch Crossref, Copy Mapping (.md) & Metadata Gaps ──
  ui.applyArgs({ tab: "hygiene", channel: "apa" });
  await new Promise((r) => setTimeout(r, 20));
  const apaFilterInp = findAll(doc._root, (n) => n.tagName === "INPUT" && (n.getAttribute("placeholder") || "").includes("Filter APA 7 Titles"))[0];
  assert.ok(apaFilterInp, "Hygiene filter placeholder must preserve uppercase 'APA 7'");
  const showNext60Btn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "+ Show Next 60 (60 of 75)")[0];
  assert.ok(showNext60Btn, "Hygiene channel with 75 faults must paginate at 60 and render + Show Next 60 (60 of 75)");
  showNext60Btn.dispatch("click");
  assert.equal(st.hygieneVisibleLimit, 120);

  // Preprints channel: Batch Check Crossref + Copy Mapping (.md)
  ui.applyArgs({ tab: "hygiene", channel: "preprints" });
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(doc._root.textContent.includes("Batch Check Crossref (1)"));
  assert.ok(doc._root.textContent.includes("Copy Mapping (.md)"));

  // PDF Filenames channel: uppercase PDF in placeholder + Copy Mapping (.md)
  ui.applyArgs({ tab: "hygiene", channel: "filenames" });
  await new Promise((r) => setTimeout(r, 15));
  const pdfFilterInp = findAll(doc._root, (n) => n.tagName === "INPUT" && (n.getAttribute("placeholder") || "").includes("Filter PDF Filenames"))[0];
  assert.ok(pdfFilterInp, "Hygiene filter placeholder must preserve uppercase 'PDF'");
  assert.ok(doc._root.textContent.includes("Copy Mapping (.md)"));

  // 7th Metadata Gaps channel: diagnostic gap badges + Reveal in Zotero + Check Crossref / DOI
  ui.applyArgs({ tab: "hygiene", channel: "gaps" });
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(doc._root.textContent.includes("⚠ Missing Year"));
  assert.ok(doc._root.textContent.includes("⚠ Missing DOI"));
  assert.ok(doc._root.textContent.includes("Reveal in Zotero"));
  assert.ok(doc._root.textContent.includes("Check Crossref / DOI"));

  // ── 4. Wave U2 1:1 UX Polish Verification (Study Seeds Stay-Open, Zotero Blue vs Local Folder Pills, Verify Pair, Plain-English Source Link + Unlink, & Clean-Slate Reset) ──
  assert.equal(doc._root.textContent.includes("📁"), false, "Zero hardcoded yellow 📁 emoji allowed anywhere in rendered UI");

  // Tab 1: Clicking Seed 1 -> Seed 2 inside Study Seeds drawer keeps frontierActiveDrawer === 'seeds' open and highlights active seed
  ui.applyArgs({ tab: "frontier" });
  const t1SeedsRail = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-drawer-rail") && n.getAttribute("data-drawer") === "seeds")[0];
  t1SeedsRail.dispatch("click");
  assert.equal(st.frontierActiveDrawer, "seeds");
  const seedBtns1 = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-frontier-seed-main"));
  assert.equal(seedBtns1.length, 2);
  seedBtns1[0].dispatch("click");
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(st.frontierActiveDrawer, "seeds", "Clicking Seed 1 must keep Study Seeds drawer open");
  const activeSeedChips1 = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-frontier-seed-chip") && n.classList.contains("is-active"));
  assert.equal(activeSeedChips1.length, 1);
  assert.ok(activeSeedChips1[0].textContent.includes("Working Memory"));

  const seedBtns2 = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-frontier-seed-main"));
  seedBtns2[1].dispatch("click");
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(st.frontierActiveDrawer, "seeds", "Clicking Seed 2 must ALSO keep Study Seeds drawer open for smooth seed-to-seed browsing");
  const activeSeedChips2 = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-frontier-seed-chip") && n.classList.contains("is-active"));
  assert.equal(activeSeedChips2.length, 1);
  assert.ok(activeSeedChips2[0].textContent.includes("Collective Action"));

  // Check Zotero Blue (.is-zotero-dest-blue) vs Local Folder (.is-local-folder-dest) classes on Row-2 IMPORT TO & Result Cards
  const t1ImportTrigger = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-dest-trigger-btn"))[0];
  assert.ok(t1ImportTrigger && t1ImportTrigger.classList.contains("is-zotero-dest-blue"), "Zotero IMPORT TO trigger button must carry .is-zotero-dest-blue");
  const t1ZoteroCardPills = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-card-dest-btn") && n.classList.contains("is-zotero-dest-blue"));
  assert.ok(t1ZoteroCardPills.length >= 1, "Result cards targeting Zotero destinations must carry .is-zotero-dest-blue");

  // Tab 1 ↺ Reset clean-slate button wipes 100% of selections (including Zotero-selected fallback anchor paper via frontierPaperCleared = true)
  const t1ResetBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "↺ Reset")[0];
  assert.ok(t1ResetBtn, "Tab 1 SHOWING RESULTS FOR must expose ↺ Reset clean-slate button");
  t1ResetBtn.dispatch("click");
  assert.equal(st.frontierResults.length, 0);
  assert.equal(st.frontierQuery, "");
  assert.equal(st.frontierPaperCleared, true);
  assert.equal(st.frontierSnowballPaper, null);
  assert.equal(st.globalImportTags.length, 0);

  // Tab 2: Plain-English Link to Source Paper in Zotero (Optional), ✕ Unlink, Load Sample reset, Verify Next 25 New + .is-verify-secondary, and ↺ Reset
  ui.applyArgs({ tab: "chaser" });
  st.chaserActiveDrawer = "rules";
  ui.applyArgs({});
  assert.ok(doc._root.textContent.includes("🔗 LINK TO SOURCE PAPER IN ZOTERO (OPTIONAL)"), "Tab 2 Intake Rules must show plain-English LINK TO SOURCE PAPER IN ZOTERO (OPTIONAL)");
  assert.ok(doc._root.textContent.includes("under Zotero's 'Related' tab (also shown as citation links in Taxonomy Constellation)."));
  assert.ok(doc._root.textContent.includes("Add Zotero \"Related\" Link"), "Rocker must be labeled Add Zotero \"Related\" Link");
  assert.equal(doc._root.textContent.includes("CITING PARENT (DC:RELATION)"), false);

  // Since previous harvest in section 2 set chaserCitingItemID = 500, verify ✕ Unlink clears it to None — standalone import
  assert.equal(st.chaserCitingItemID, 500);
  const unlinkBtns = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "✕ Unlink");
  assert.ok(unlinkBtns.length >= 1, "Linked source paper must render distinct ✕ Unlink button");
  unlinkBtns[0].dispatch("click");
  assert.equal(st.chaserCitingItemID, null);
  assert.equal(st.chaserLinkDcRelation, false);
  assert.ok(doc._root.textContent.includes("None — standalone import (no Zotero Related link)"), "Unlinked state must show None — standalone import (no Zotero Related link)");

  // Verify source-paper pill is suppressed on STANDBY when chaserQueue.length === 0 even if chaserCitingItemID is set
  st.chaserQueue = [];
  st.chaserText = "";
  st.chaserCitingItemID = 500;
  st.chaserCitingTitle = "Sweller (1988) Source PDF";
  st.chaserLinkDcRelation = true;
  st.chaserActiveDrawer = "paste";
  ui.applyArgs({});
  const showingLampTab2 = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-frontier-showing-lamp"))[0];
  assert.ok(showingLampTab2 && showingLampTab2.textContent.includes("SHOWING RESULTS FOR:"));
  assert.equal(showingLampTab2.textContent.includes("🔗 Source:"), false, "Source-paper pill must be suppressed on STANDBY when chaserQueue.length === 0");

  // Clicking 🧪 Load Sample (4) must reset chaserCitingItemID / chaserCitingItemKey / chaserCitingTitle / chaserLinkDcRelation
  const loadSampleBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "🧪 Load Sample (4)")[0];
  assert.ok(loadSampleBtn);
  loadSampleBtn.dispatch("click");
  assert.equal(st.chaserCitingItemID, null, "🧪 Load Sample (4) must reset chaserCitingItemID to null");
  assert.equal(st.chaserCitingItemKey, "");
  assert.equal(st.chaserCitingTitle, "");
  assert.equal(st.chaserLinkDcRelation, false);

  // When > 25 unverified new references exist, Verify Next 25 New (.is-verify-primary) and Verify All New (30) (.is-verify-secondary) must render visually connected
  st.chaserText = Array.from({ length: 30 }, (_, idx) => `${idx + 1}. Author${idx}, A. (${1990 + (idx % 30)}). Sample reference work number ${idx + 1}. Journal of Testing, 1(1), 1-10.`).join("\n");
  st.chaserQueue = [];
  ui.applyArgs({});
  const ver25Btn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "Verify Next 25 New")[0];
  const verAll30Btn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "Verify All New (30)")[0];
  assert.ok(ver25Btn && ver25Btn.classList.contains("is-verify-primary"), "Primary batch button must be Verify Next 25 New with .is-verify-primary");
  assert.ok(verAll30Btn && verAll30Btn.classList.contains("is-verify-secondary"), "Verify All New (N) must carry .is-verify-secondary connecting it visually to Verify Next 25 New");

  // Tab 2 ↺ Reset clean-slate button wipes 100% of selections so nothing is preselected
  st.chaserCitingItemID = 500;
  st.chaserCitingTitle = "Sweller (1988)";
  st.chaserLinkDcRelation = true;
  st.chaserSelectedPaper = { itemID: 500, title: "Sweller (1988)" };
  st.chaserPaperCleared = false;
  ui.applyArgs({});
  const t2ResetBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "↺ Reset")[0];
  assert.ok(t2ResetBtn, "Tab 2 SHOWING RESULTS FOR must expose ↺ Reset clean-slate button");
  t2ResetBtn.dispatch("click");
  assert.equal(st.chaserQueue.length, 0);
  assert.equal(st.chaserText, "");
  assert.equal(st.chaserPaperCleared, true);
  assert.equal(st.chaserSelectedPaper, null);
  assert.equal(st.chaserCitingItemID, null);
  assert.equal(st.chaserLinkDcRelation, false);

  // Harmonized trigger tinting (.is-local-folder-dest vs .is-zotero-dest-blue) across Harvest File, PDF Reader, Intake Rules & Snowball Paper + keyboard ↑/↓/Enter
  st.chaserActiveDrawer = "harvest";
  st.chaserSelectedPaper = { itemID: null, key: "", isLocalFile: true, sourceType: "local", localPath: "/tmp/manuscript.md", title: "manuscript.md" };
  st.chaserLocalFilePath = "/tmp/manuscript.md";
  st.chaserPaperCleared = false;
  ui.applyArgs({});
  const localHarvTrigger = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-frontier-paper-picker"))[0];
  assert.ok(localHarvTrigger && localHarvTrigger.classList.contains("is-local-folder-dest"), "Local disk .md/.pdf source must tint .zls-frontier-paper-picker with .is-local-folder-dest");
  assert.equal(localHarvTrigger.classList.contains("is-zotero-dest-blue"), false);
  localHarvTrigger.dispatch("click");
  await new Promise((r) => setTimeout(r, 15));
  const localHarvModal = doc.getElementById("zls-harvest-source-modal-backdrop");
  assert.ok(localHarvModal && localHarvModal.textContent.includes("Local Disk") && localHarvModal.textContent.includes("manuscript.md"), "ACTIVE SOURCE readout must show Local Disk ▸ manuscript.md in Folder Color");
  const clrSrcBtn = findAll(localHarvModal, (n) => n.classList && n.classList.contains("zls-dest-clear-source-btn"))[0];
  assert.ok(clrSrcBtn, "ACTIVE SOURCE readout must expose inline ✕ Clear button");
  clrSrcBtn.dispatch("click");
  assert.equal(st.chaserSelectedPaper, null, "Clicking ✕ Clear in ACTIVE SOURCE must clear selected source");
  assert.equal(st.chaserPaperCleared, true);

  // PDF Reader drawer also renders harmonized .zls-frontier-paper-picker
  st.chaserActiveDrawer = "reader";
  st.chaserSelectedPaper = { itemID: 500, key: "SWELL88A", title: "Sweller (1988)" };
  st.chaserPaperCleared = false;
  ui.applyArgs({});
  const readerTrigger = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-frontier-paper-picker"))[0];
  assert.ok(readerTrigger && readerTrigger.classList.contains("is-zotero-dest-blue"), "PDF Reader source picker must carry .is-zotero-dest-blue when Zotero item is selected");

  // Snowball Paper (Tab 1) unified openSentinelPaperPickerModal: Search All (2) · Zotero Collections (3) · Active & Shared + ArrowDown / Enter keyboard selection
  ui.applyArgs({ tab: "frontier" });
  st.frontierActiveDrawer = "search";
  ui.applyArgs({});
  const snowPickerBtn = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-frontier-paper-picker"))[0];
  assert.ok(snowPickerBtn);
  snowPickerBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 15));
  const paperModal = doc.getElementById("zls-paper-modal-backdrop");
  assert.ok(paperModal, "Snowball picker must open unified 3-Mode openSentinelPaperPickerModal");
  assert.ok(
    paperModal.textContent.includes("ACTIVE SOURCE") &&
    paperModal.textContent.includes("Search All (2)") &&
    paperModal.textContent.includes("Zotero Collections (3)") &&
    paperModal.textContent.includes("Active & Shared")
  );
  const paperSearchInp = findAll(paperModal, (n) => n.classList && n.classList.contains("zls-paper-picker-search"))[0];
  assert.ok(paperSearchInp);
  paperSearchInp.dispatch("keydown", { key: "ArrowDown", preventDefault() {} });
  paperSearchInp.dispatch("keydown", { key: "Enter", preventDefault() {} });
  assert.ok(st.frontierSnowballPaper && st.frontierSnowballPaper.key === "KN1979", "ArrowDown + Enter inside unified 3-Mode Paper Browser must select second scholarly row (KN1979)");
  const snowPickerAfter = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-frontier-paper-picker"))[0];
  assert.ok(snowPickerAfter && snowPickerAfter.classList.contains("is-zotero-dest-blue"), "Snowball Paper trigger card must carry .is-zotero-dest-blue when Zotero paper is selected");

  // ── 5. UV Skim Fluorescent Letter-Only Abstract Inspection & Interactive Bottom Tray (Tab 1 & Tab 2) ──
  st.frontierSnowballPaper = null;
  st.frontierPaperCleared = true;
  st.frontierCitesWorkId = "";
  st.frontierReferencedByWorkId = "";
  st.frontierQuery = "cognitive load";
  const uvSearchBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "Search OpenAlex")[0];
  uvSearchBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 20));

  const t1AbsToggle = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "▾ Abstract")[0];
  assert.ok(t1AbsToggle, "Tab 1 card with abstractText must render ▾ Abstract toggle button");
  t1AbsToggle.dispatch("click");

  const uvWell1 = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  assert.ok(uvWell1 && uvWell1.classList.contains("is-uv-on"), "Expanded abstract must render .zls-uv-abstract-well.is-uv-on");
  assert.ok(findAll(uvWell1, (n) => n.classList && n.classList.contains("is-uv-query")).some((n) => n.textContent.toLowerCase() === "cognitive load"), "Query channel must illuminate 'cognitive load'");
  assert.ok(findAll(uvWell1, (n) => n.classList && n.classList.contains("is-uv-study")).some((n) => n.textContent.toLowerCase() === "working memory"), "Study channel must illuminate active study seed 'working memory'");
  assert.ok(findAll(uvWell1, (n) => n.classList && n.classList.contains("is-uv-methods")).length >= 1, "Methods & N= channel must illuminate methodological & statistical cues");
  assert.ok(findAll(uvWell1, (n) => n.classList && n.classList.contains("is-uv-imrad")).length >= 2, "IMRaD headers (Methods, Results) must render .is-uv-imrad spans");

  // [● UV | ON] -> [○ UV | OFF] -> [● UV | ON] rocker
  const uvRocker1 = findAll(uvWell1, (n) => n.classList && n.classList.contains("zls-uv-rocker"))[0];
  assert.ok(uvRocker1 && uvRocker1.textContent === "● UV | ON" && uvRocker1.getAttribute("aria-pressed") === "true");
  uvRocker1.dispatch("click");
  let uvWellNow = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  assert.ok(uvWellNow.classList.contains("is-uv-off"));
  const uvRockerOff = findAll(uvWellNow, (n) => n.classList && n.classList.contains("zls-uv-rocker"))[0];
  assert.equal(uvRockerOff.textContent, "○ UV | OFF");
  assert.equal(uvRockerOff.getAttribute("aria-pressed"), "false");
  assert.equal(findAll(uvWellNow, (n) => n.classList && n.classList.contains("zls-uv-tok")).length, 0, "UV OFF must suppress colored token spans while keeping prose intact");
  uvRockerOff.dispatch("click");
  uvWellNow = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  assert.ok(uvWellNow.classList.contains("is-uv-on"));

  // Channel toggle: mute & re-enable Methods & N= channel
  const methodsChanBtn = findAll(uvWellNow, (n) => n.classList && n.classList.contains("zls-uv-chan-btn") && n.getAttribute("data-uv-channel") === "methods")[0];
  assert.ok(methodsChanBtn && methodsChanBtn.textContent.startsWith("● Methods & N="));
  methodsChanBtn.dispatch("click");
  uvWellNow = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  assert.equal(findAll(uvWellNow, (n) => n.classList && (n.classList.contains("is-uv-methods") || n.classList.contains("is-uv-imrad"))).length, 0, "Muting Methods & N= channel must suppress methods & IMRaD spans");
  findAll(uvWellNow, (n) => n.classList && n.classList.contains("zls-uv-chan-btn") && n.getAttribute("data-uv-channel") === "methods")[0].dispatch("click");

  // Concept chip mute -> restore -> inline edit (✎ + Enter) -> dismiss (×) -> restore -> + Term
  uvWellNow = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  const cogChip = findAll(uvWellNow, (n) => n.classList && n.classList.contains("zls-uv-term-chip") && n.getAttribute("data-uv-term-id") === "query:cognitive load")[0];
  assert.ok(cogChip && cogChip.textContent.includes("● cognitive load · 1"));
  findAll(cogChip, (n) => n.classList && n.classList.contains("zls-uv-term-toggle"))[0].dispatch("click");
  uvWellNow = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  const mutedCogChip = findAll(uvWellNow, (n) => n.classList && n.classList.contains("zls-uv-term-chip") && n.getAttribute("data-uv-term-id") === "query:cognitive load")[0];
  assert.ok(mutedCogChip && mutedCogChip.classList.contains("is-muted") && mutedCogChip.textContent.includes("○ cognitive load · 1"));
  assert.equal(findAll(uvWellNow, (n) => n.classList && n.classList.contains("is-uv-query")).length, 0);

  // Edit chip via ✎ + Enter -> illuminates "problem solving"
  findAll(mutedCogChip, (n) => n.classList && n.classList.contains("zls-uv-term-toggle"))[0].dispatch("click"); // unmute first
  uvWellNow = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  const cogEditBtn = findAll(
    findAll(uvWellNow, (n) => n.classList && n.classList.contains("zls-uv-term-chip") && n.getAttribute("data-uv-term-id") === "query:cognitive load")[0],
    (n) => n.classList && n.classList.contains("zls-uv-term-edit")
  )[0];
  cogEditBtn.dispatch("click");
  uvWellNow = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  const editTermInp = findAll(uvWellNow, (n) => n.getAttribute && n.getAttribute("data-uv-edit-input") === "true")[0];
  assert.ok(editTermInp);
  editTermInp.value = "problem solving";
  editTermInp.dispatch("input");
  editTermInp.dispatch("keydown", { key: "Enter", preventDefault() {} });
  uvWellNow = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  assert.ok(findAll(uvWellNow, (n) => n.classList && n.classList.contains("is-uv-query")).some((n) => n.textContent.toLowerCase() === "problem solving"), "Inline chip edit + Enter must update term illumination");

  // Dismiss auto chip via × and restore via ↺
  const editedCogChip = findAll(uvWellNow, (n) => n.classList && n.classList.contains("zls-uv-term-chip") && n.getAttribute("data-uv-term-id") === "query:cognitive load")[0];
  findAll(editedCogChip, (n) => n.classList && n.classList.contains("zls-uv-term-dismiss"))[0].dispatch("click");
  uvWellNow = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  assert.equal(findAll(uvWellNow, (n) => n.classList && n.classList.contains("zls-uv-term-chip") && n.getAttribute("data-uv-term-id") === "query:cognitive load").length, 0);
  const uvRestoreBtn = findAll(uvWellNow, (n) => n.classList && n.classList.contains("zls-uv-restore-btn"))[0];
  assert.ok(uvRestoreBtn, "↺ restore button must appear when terms are muted, edited, or dismissed");
  uvRestoreBtn.dispatch("click");
  uvWellNow = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  assert.ok(findAll(uvWellNow, (n) => n.classList && n.classList.contains("zls-uv-term-chip") && n.getAttribute("data-uv-term-id") === "query:cognitive load").length === 1);

  // + Term inline input appends to uvSkimCustomTerms and carries over to Tab 2 Chaser expanded abstracts
  const addTermBtn = findAll(uvWellNow, (n) => n.classList && n.classList.contains("zls-uv-add-term-btn"))[0];
  assert.ok(addTermBtn && addTermBtn.textContent === "+ Term");
  addTermBtn.dispatch("click");
  uvWellNow = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  const addTermInp = findAll(uvWellNow, (n) => n.getAttribute && n.getAttribute("data-uv-add-input") === "true")[0];
  assert.ok(addTermInp);
  addTermInp.value = "risk of bias";
  addTermInp.dispatch("input");
  addTermInp.dispatch("keydown", { key: "Enter", preventDefault() {} });
  uvWellNow = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  assert.ok(findAll(uvWellNow, (n) => n.classList && n.classList.contains("is-uv-query")).some((n) => n.textContent.toLowerCase() === "risk of bias"), "+ Term must illuminate newly added custom phrase");

  // Verify Tab 2 Citation & Bibliography Chaser expanded abstract shares 1:1 UV Skim well & tray
  ui.applyArgs({ tab: "chaser" });
  st.chaserActiveDrawer = "";
  st.chaserQueue = [
    {
      id: "ch_uv_1",
      raw: "1. Sweller, J. (1988). Cognitive load during problem solving.",
      cleaned: "Sweller, J. (1988). Cognitive load during problem solving.",
      titleQuery: "Cognitive load during problem solving",
      verifyStatus: "verified",
      verifiedCandidate: {
        source: "openalex",
        title: "Cognitive load during problem solving",
        proposedApaTitle: "Cognitive load during problem solving",
        authorsLabel: "John Sweller",
        year: "1988",
        abstractText: "Methods: Randomized cohort (n = 64) evaluating cognitive load and risk of bias.",
      },
    },
  ];
  ui.applyArgs({});
  const t2AbsToggle = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "▾ Abstract")[0];
  assert.ok(t2AbsToggle, "Tab 2 verified card with abstractText must render ▾ Abstract toggle button");
  t2AbsToggle.dispatch("click");
  const uvWell2 = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  assert.ok(uvWell2 && uvWell2.classList.contains("is-uv-on"), "Tab 2 expanded abstract must render shared .zls-uv-abstract-well.is-uv-on");
  assert.ok(findAll(uvWell2, (n) => n.classList && n.classList.contains("is-uv-query")).some((n) => n.textContent.toLowerCase() === "risk of bias"));
  assert.ok(findAll(uvWell2, (n) => n.classList && n.classList.contains("zls-uv-rocker"))[0]);

  // ── 5. Automatic Deep-Session Persistence (Window Restart Survival) & 📸 Snapshots ▾ Popover ──
  ui.applyArgs({ tab: "frontier" });
  st.frontierQuery = "cognitive load";
  st.frontierHistoryStack = [
    {
      frontierQuery: "institutional governance",
      query: "institutional governance",
      frontierResults: [{ uid: "hop0_w1", workId: "W9001", title: "Earlier Governance Hop", year: "2020" }],
      results: [{ uid: "hop0_w1", workId: "W9001", title: "Earlier Governance Hop", year: "2020" }],
      frontierTotalCount: 1,
      totalCount: 1,
      frontierPage: 1,
      page: 1,
    },
  ];
  st.frontierResults = [
    {
      uid: "hop1_w1",
      workId: "W9002",
      title: "Cognitive Load Second Hop",
      year: "2024",
      abstractText: "Methods: Randomized cohort evaluates cognitive load and risk of bias.",
    },
  ];
  st.frontierSelectedUids = new Set(["hop1_w1"]);
  st.frontierItemTagOverrides = new Map([["hop1_w1", ["#priority-read"]]]);
  st.uvSkimCustomTerms = ["risk of bias"];
  ui.applyArgs({});

  // Trigger button renders right beside ↺ Reset on Tab 1
  const snapTrig1 = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-snapshots-trigger-btn"))[0];
  assert.ok(snapTrig1 && snapTrig1.textContent.includes("📸 Snapshots"), "Tab 1 SHOWING RESULTS FOR must render 📸 Snapshots trigger");
  snapTrig1.dispatch("click");
  let snapPop = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-snapshots-popover"))[0];
  assert.ok(snapPop, "Clicking 📸 Snapshots must open .zls-snapshots-popover");
  const snapTitleInp = findAll(snapPop, (n) => n.classList && n.classList.contains("zls-snapshots-title-input"))[0];
  const snapSaveBtn = findAll(snapPop, (n) => n.classList && n.classList.contains("zls-snapshots-save-btn"))[0];
  assert.ok(snapTitleInp && snapTitleInp.value.toLowerCase().includes("cognitive load"), "Snapshot title input must prefill with summarizeSentinelSessionLabel");
  assert.equal(Boolean(snapSaveBtn && !snapSaveBtn.disabled), true);

  // + Save snapshot -> updates count badge & trigger button label
  snapTitleInp.value = "Snowball Hop 2 Checkpoint";
  snapSaveBtn.dispatch("click");
  assert.equal(st.sessionSnapshots.length, 1);
  assert.equal(st.sessionSnapshots[0].title, "Snowball Hop 2 Checkpoint");
  assert.ok(snapTrig1.textContent.includes("📸 Snapshots (1)"), "Trigger label must show saved snapshot count");

  // 📌 Pin snapshot -> marks is-pinned and aria-pressed="true"
  const pinSnapBtn = findAll(snapPop, (n) => n.classList && n.classList.contains("zls-snapshot-pin-btn"))[0];
  assert.ok(pinSnapBtn && pinSnapBtn.getAttribute("aria-pressed") === "false");
  pinSnapBtn.dispatch("click");
  assert.equal(st.sessionSnapshots[0].pinned, true);
  const pinnedBtnAfter = findAll(snapPop, (n) => n.classList && n.classList.contains("zls-snapshot-pin-btn"))[0];
  assert.equal(pinnedBtnAfter.getAttribute("aria-pressed"), "true");

  // Tab 2 also renders 📸 Snapshots (1) ▾ right beside ↺ Reset
  ui.applyArgs({ tab: "chaser" });
  const snapTrig2 = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-snapshots-trigger-btn"))[0];
  assert.ok(snapTrig2 && snapTrig2.textContent.includes("📸 Snapshots (1)"), "Tab 2 must also render 📸 Snapshots (1) ▾");

  // Switch back to Tab 1, click ↺ Reset to wipe active working session, then restore from snapshot
  ui.applyArgs({ tab: "frontier" });
  const resetTab1Btn = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-reset-clean-btn"))[0];
  assert.ok(resetTab1Btn);
  resetTab1Btn.dispatch("click");
  assert.equal(st.frontierResults.length, 0);
  assert.equal(st.frontierHistoryStack.length, 0);

  const snapTrigAfterReset = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-snapshots-trigger-btn"))[0];
  assert.ok(snapTrigAfterReset, "📸 Snapshots (1) ▾ must remain accessible on standby after ↺ Reset");
  snapTrigAfterReset.dispatch("click");
  snapPop = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-snapshots-popover"))[0];
  const restoreMainBtn = findAll(snapPop, (n) => n.classList && n.classList.contains("zls-snapshot-main-btn"))[0];
  assert.ok(restoreMainBtn && restoreMainBtn.textContent.includes("Snowball Hop 2 Checkpoint"));
  restoreMainBtn.dispatch("click");

  assert.equal(st.frontierResults.length, 1);
  assert.equal(st.frontierResults[0].title, "Cognitive Load Second Hop");
  assert.equal(st.frontierHistoryStack.length, 1, "Snapshot restore must preserve multi-hop frontierHistoryStack");
  assert.equal(st.frontierSelectedUids.has("hop1_w1"), true, "Snapshot restore must preserve checked cards");
  assert.deepEqual(st.frontierItemTagOverrides.get("hop1_w1"), ["#priority-read"]);
  assert.ok(st.uvSkimCustomTerms.includes("risk of bias"), "Snapshot restore must preserve UV Skim custom terms");

  // Verify ← Back works after snapshot restore!
  const backHopBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "← Back")[0];
  assert.ok(backHopBtn, "Restored multi-hop session must render active ← Back button");
  backHopBtn.dispatch("click");
  assert.equal(st.frontierQuery, "institutional governance");
  assert.equal(st.frontierResults[0].title, "Earlier Governance Hop");

  // Re-restore checkpoint, flush persisted envelope, wipe memory state, and verify boot hydration survives window close/restart
  findAll(doc._root, (n) => n.classList && n.classList.contains("zls-snapshots-trigger-btn"))[0].dispatch("click");
  snapPop = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-snapshots-popover"))[0];
  findAll(snapPop, (n) => n.classList && n.classList.contains("zls-snapshot-main-btn"))[0].dispatch("click");
  await ui.flushSessionSave();
  assert.ok(persistedSessionMock && persistedSessionMock.schema === "aporia-sentinel-session-v1");

  st.frontierQuery = "";
  st.frontierResults = [];
  st.frontierHistoryStack = [];
  st.frontierSelectedUids = new Set();
  st.chaserQueue = [];
  st.chaserText = "";
  st.chaserInput = "";
  st.uvSkimCustomTerms = [];
  st.sessionSnapshots = [];
  const didHydrate = await ui.hydratePersistedSession({});
  assert.equal(didHydrate, true);
  assert.equal(st.frontierResults.length, 1);
  assert.equal(st.frontierHistoryStack.length, 1, "Boot hydration must restore multi-hop ← Back stack");
  assert.ok(st.uvSkimCustomTerms.includes("risk of bias"), "Boot hydration must restore UV Skim custom terms");
  assert.equal(st.sessionSnapshots.length, 1);
  assert.equal(st.sessionSnapshots[0].pinned, true);

  // × Delete removes snapshot cleanly
  findAll(doc._root, (n) => n.classList && n.classList.contains("zls-snapshots-trigger-btn"))[0].dispatch("click");
  snapPop = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-snapshots-popover"))[0];
  const delSnapBtn = findAll(snapPop, (n) => n.classList && n.classList.contains("zls-snapshot-del-btn"))[0];
  assert.ok(delSnapBtn);
  delSnapBtn.dispatch("click");
  assert.equal(st.sessionSnapshots.length, 0);
});

test("Wave U2 Profile Disk Persistence: atomic .tmp -> .bak -> move writes and .bak recovery on corrupt primary JSON", async () => {
  const src = fs.readFileSync(path.join(__dirname, "../addon/content/zotero-sentinel.js"), "utf8");
  const diskFiles = new Map();
  const ioOps = [];
  const ioMock = {
    async exists(p) {
      return diskFiles.has(p);
    },
    async readUTF8(p) {
      if (!diskFiles.has(p)) throw new Error("ENOENT: " + p);
      return diskFiles.get(p);
    },
    async writeUTF8(p, text) {
      ioOps.push(["write", p]);
      diskFiles.set(p, String(text));
    },
    async move(fromP, toP) {
      ioOps.push(["move", fromP, toP]);
      const val = diskFiles.get(fromP);
      diskFiles.delete(fromP);
      diskFiles.set(toP, val);
    },
  };
  const pathMock = {
    join: (...parts) => parts.join("/").replace(/\/+/g, "/"),
  };

  function bootRuntime() {
    const zMock = { Profile: { dir: "/mock/zotero-prof" } };
    const ctx = {
      Zotero: zMock,
      Services: { wm: { getMostRecentWindow: () => null, getEnumerator: () => ({ hasMoreElements: () => false }) } },
      LibrarySentinelCore: sentinelCore,
      IOUtils: ioMock,
      PathUtils: pathMock,
      rootURI: "chrome://library-sentinel/",
      addonID: "zotero-library-sentinel@asstrole",
      addonVersion: manifest.version,
      console,
      Promise,
      Map,
      Set,
    };
    vm.runInNewContext(src, ctx);
    return zMock.LibrarySentinel;
  }

  const rt1 = bootRuntime();
  assert.equal(await rt1.readPersistedSentinelSession(), null, "Empty profile must return null");

  const payloadV1 = {
    schema: "aporia-sentinel-session-v1",
    updatedAtISO: "2027-01-02T10:00:00.000Z",
    working: { frontierQuery: "first checkpoint" },
    snapshots: [{ id: "snap_v1", title: "V1", pinned: true }],
  };
  const res1 = await rt1.writePersistedSentinelSession(payloadV1);
  assert.equal(res1.ok, true);
  assert.equal(res1.mode, "disk");
  assert.equal(diskFiles.has("/mock/zotero-prof/aporia-sentinel-session.json"), true);
  assert.equal(diskFiles.has("/mock/zotero-prof/aporia-sentinel-session.json.tmp"), false);

  const payloadV2 = {
    schema: "aporia-sentinel-session-v1",
    updatedAtISO: "2027-01-02T11:00:00.000Z",
    working: { frontierQuery: "second checkpoint" },
    snapshots: [{ id: "snap_v2", title: "V2", pinned: false }],
  };
  await rt1.writePersistedSentinelSession(payloadV2);
  assert.equal(diskFiles.has("/mock/zotero-prof/aporia-sentinel-session.json.bak"), true, "Prior valid session must be backed up to .bak");

  // Corrupt primary JSON on disk and boot a fresh runtime -> must recover V1 from .bak!
  diskFiles.set("/mock/zotero-prof/aporia-sentinel-session.json", "{corrupt-truncated-json");
  const rt2 = bootRuntime();
  const recovered = await rt2.readPersistedSentinelSession();
  assert.ok(recovered && recovered.working && recovered.working.frontierQuery === "first checkpoint", "Corrupt primary session file must recover prior valid .bak payload");
});

test("Wave U2 Static Stylesheet & XHTML Gates: rev=26, Snapshots popover, UV Skim letter-only illumination, unified 3-Mode Browser chassis, sticky 3-tab header, and Zotero 11 compliance", () => {
  const repoDir = path.join(__dirname, "..");
  const xhtml = fs.readFileSync(path.join(repoDir, "addon", "content", "sentinel-window.xhtml"), "utf8");
  const css = fs.readFileSync(path.join(repoDir, "addon", "content", "sentinel-window.css"), "utf8");
  const winJs = fs.readFileSync(path.join(repoDir, "addon", "content", "sentinel-window.js"), "utf8");

  assert.ok(xhtml.includes("sentinel-window.css?rev=29"), "sentinel-window.xhtml must load sentinel-window.css?rev=29");
  assert.equal(xhtml.includes("<?xml"), false, "sentinel-window.xhtml must have zero <?xml prolog");
  assert.ok(/\.zls-frontier-showing-kicker\s*\{[^}]*font-weight:\s*800;[^}]*letter-spacing:\s*0\.055em;/s.test(css), ".zls-frontier-showing-kicker must match masthead bold uppercase sans-serif styling");
  assert.ok(/\.zls-primary-tabs\s*\{[^}]*position:\s*sticky;/s.test(css), ".zls-primary-tabs must be sticky");
  assert.ok(/\.zls-uv-tok\s*\{[^}]*background:\s*transparent;/s.test(css), ".zls-uv-tok must enforce pure letter-only illumination (background: transparent)");
  assert.ok(
    css.includes(".is-zotero-dest-blue") &&
    css.includes(".is-local-folder-dest") &&
    css.includes(".is-two-line-row") &&
    css.includes(".zls-local-file-hero-bar") &&
    css.includes(".zls-uv-abstract-well") &&
    css.includes(".zls-uv-skim-tray") &&
    css.includes(".zls-snapshots-popover") &&
    css.includes(".zls-snapshots-trigger-btn") &&
    css.includes(".is-verify-secondary")
  );
  assert.ok(winJs.includes("function mountUnifiedSentinelThreeModeBrowserModal("), "All 3-Mode Browsers must share mountUnifiedSentinelThreeModeBrowserModal");
  assert.ok(winJs.includes("function renderZlsUvSkimAbstractBox("), "Both Tab 1 and Tab 2 must share renderZlsUvSkimAbstractBox");
  assert.ok(winJs.includes("function openZlsSessionSnapshotsPopover("), "Both Tab 1 and Tab 2 must share openZlsSessionSnapshotsPopover");
  const hostJs = fs.readFileSync(path.join(repoDir, "addon", "content", "zotero-sentinel.js"), "utf8");
  assert.equal(css.includes("!important"), false, "Zero !important allowed in sentinel-window.css");
  assert.equal(css.includes(":has("), false, "Zero :has( allowed in sentinel-window.css");
  assert.equal(css.includes("text-decoration"), false, "Zero text-decoration allowed in sentinel-window.css");
  assert.ok(css.includes("var(--aa-uv-query"), "sentinel-window.css must consume portable --aa-uv-* CSS variables");
  assert.ok(css.includes("var(--aa-uv-dim-opacity"), "sentinel-window.css must consume portable --aa-uv-dim-opacity");
  assert.ok(css.includes(".zls-uv-colors-btn"), "sentinel-window.css must style 🎨 Colors toggle button");
  assert.ok(css.includes(".zls-fetch-abstract-btn"), "sentinel-window.css must style 1-click ▾ Fetch Abstract button");
  assert.equal(winJs.includes("innerHTML"), false, "Zero innerHTML allowed in sentinel-window.js");
  assert.equal(winJs.includes("outerHTML"), false, "Zero outerHTML allowed in sentinel-window.js");
  assert.equal(winJs.includes("textDecoration"), false, "Zero textDecoration allowed in sentinel-window.js");
  assert.equal(winJs.includes("📁"), false, "Zero hardcoded yellow 📁 emoji allowed in sentinel-window.js");
  assert.equal(hostJs.includes("innerHTML"), false, "Zero innerHTML allowed in zotero-sentinel.js");
  assert.equal(hostJs.includes("outerHTML"), false, "Zero outerHTML allowed in zotero-sentinel.js");
  assert.equal(hostJs.includes("textDecoration"), false, "Zero textDecoration allowed in zotero-sentinel.js");
  assert.equal(hostJs.includes("text-decoration"), false, "Zero text-decoration allowed in zotero-sentinel.js");
  assert.equal(hostJs.includes("!important"), false, "Zero !important allowed in zotero-sentinel.js");
  assert.equal(hostJs.includes(":has("), false, "Zero :has( allowed in zotero-sentinel.js");
});

test("Wave UV1: Portable aporia-uv-lens.json Two-Way Sync, 4-Channel Landmarks Pill, 🎨 Colors Studio & Tab 2 1-Click ▾ Fetch Abstract + Owned Offline Abstract", async () => {
  const repoDir = path.join(__dirname, "..");
  const guideCore = require(path.join(repoDir, "addon", "content", "pipeline-guide-core.js"));
  const guideZotSrc = fs.readFileSync(path.join(repoDir, "addon", "content", "pipeline-guide-zotero.js"), "utf8");
  const winSrc = fs.readFileSync(path.join(repoDir, "addon", "content", "sentinel-window.js"), "utf8");

  function makeFullDom() {
    function makeNode(tag, docRef) {
      const attrs = new Map();
      const listeners = new Map();
      const styleObj = {
        setProperty(k, v) { this[k] = String(v); },
        getPropertyValue(k) { return this[k] || ""; },
        removeProperty(k) { delete this[k]; },
      };
      const node = {
        nodeType: 1,
        nodeName: String(tag || "div").toLowerCase(),
        tagName: String(tag || "div").toUpperCase(),
        ownerDocument: docRef,
        parentNode: null,
        children: [],
        style: styleObj,
        _text: "",
        disabled: false,
        value: "",
        checked: false,
        scrollTop: 0,
        get firstChild() { return this.children[0] || null; },
        get isConnected() { return true; },
        classList: {
          _set() { return new Set(String(attrs.get("class") || "").split(/\s+/).filter(Boolean)); },
          add(...tokens) { const s = this._set(); tokens.forEach((t) => t && s.add(t)); attrs.set("class", [...s].join(" ")); },
          remove(...tokens) { const s = this._set(); tokens.forEach((t) => s.delete(t)); attrs.set("class", [...s].join(" ")); },
          contains(t) { return this._set().has(t); },
          toggle(t, force) {
            const s = this._set();
            const on = force !== undefined ? Boolean(force) : !s.has(t);
            if (on) s.add(t); else s.delete(t);
            attrs.set("class", [...s].join(" "));
            return on;
          },
        },
        get className() { return attrs.get("class") || ""; },
        set className(v) { attrs.set("class", String(v || "")); },
        setAttribute(k, v) { attrs.set(String(k), String(v)); },
        getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
        hasAttribute(k) { return attrs.has(String(k)); },
        removeAttribute(k) { attrs.delete(String(k)); },
        appendChild(child) {
          if (!child) return child;
          if (child.parentNode && typeof child.parentNode.removeChild === "function") child.parentNode.removeChild(child);
          child.parentNode = this;
          this.children.push(child);
          return child;
        },
        insertBefore(newChild, refChild) {
          if (!newChild) return newChild;
          if (newChild.parentNode && typeof newChild.parentNode.removeChild === "function") newChild.parentNode.removeChild(newChild);
          newChild.parentNode = this;
          const idx = this.children.indexOf(refChild);
          if (idx === -1) this.children.push(newChild);
          else this.children.splice(idx, 0, newChild);
          return newChild;
        },
        removeChild(child) {
          const idx = this.children.indexOf(child);
          if (idx !== -1) {
            this.children.splice(idx, 1);
            child.parentNode = null;
          }
          return child;
        },
        remove() {
          if (this.parentNode && typeof this.parentNode.removeChild === "function") this.parentNode.removeChild(this);
        },
        contains(target) {
          if (target === this) return true;
          return this.children.some((c) => typeof c.contains === "function" && c.contains(target));
        },
        addEventListener(type, fn) {
          if (!listeners.has(type)) listeners.set(type, []);
          listeners.get(type).push(fn);
        },
        removeEventListener() {},
        dispatch(type, ev) {
          const fns = listeners.get(type) || [];
          for (const fn of fns) fn(Object.assign({ target: this, preventDefault() {}, stopPropagation() {} }, ev || {}));
        },
        click() { this.dispatch("click"); },
        focus() {},
        setSelectionRange() {},
        getBoundingClientRect() { return { left: 20, top: 20, right: 180, bottom: 48, width: 160, height: 28 }; },
        querySelectorAll(sel) {
          const parts = String(sel || "").split(",").map((s) => s.trim()).filter(Boolean);
          const matchesPart = (el, p) => {
            if (!el || el.nodeType !== 1) return false;
            if (p.startsWith("#")) return el.getAttribute("id") === p.slice(1);
            if (p.startsWith(".")) {
              const classes = p.slice(1).split(".").filter(Boolean);
              return classes.every((c) => el.classList && el.classList.contains(c));
            }
            return el.nodeName === p.toLowerCase();
          };
          return findAll(this, (el) => el !== this && parts.some((p) => matchesPart(el, p)));
        },
        querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
        get textContent() {
          if (this.children.length === 0) return this._text;
          return this._text + this.children.map((c) => c.textContent).join("");
        },
        set textContent(v) {
          this.children.forEach((c) => { c.parentNode = null; });
          this.children = [];
          this._text = v == null ? "" : String(v);
        },
      };
      return node;
    }

    function findAll(root, pred, out = []) {
      if (!root) return out;
      if (pred(root)) out.push(root);
      for (const ch of root.children || []) findAll(ch, pred, out);
      return out;
    }

    const doc = {
      defaultView: null,
      documentElement: null,
      head: null,
      body: null,
      _root: null,
      createElementNS(_ns, tag) { return makeNode(tag, doc); },
      createElement(tag) { return makeNode(tag, doc); },
      createTextNode(txt) { const n = makeNode("#text", doc); n.nodeType = 3; n._text = String(txt || ""); n.nodeValue = n._text; return n; },
      importNode(n) { return n; },
      getElementById(id) {
        if (id === "zls-root") return this._root;
        return findAll(this.documentElement, (n) => n.getAttribute && n.getAttribute("id") === id)[0] || null;
      },
      querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); },
      querySelector(sel) { return this.documentElement.querySelector(sel); },
      addEventListener() {},
      removeEventListener() {},
    };
    doc.documentElement = makeNode("html", doc);
    doc.head = makeNode("head", doc);
    doc.body = makeNode("body", doc);
    doc._root = makeNode("div", doc);
    doc._root.setAttribute("id", "zls-root");
    doc.documentElement.appendChild(doc.head);
    doc.documentElement.appendChild(doc.body);
    doc.body.appendChild(doc._root);
    return { doc, findAll };
  }

  const { doc, findAll } = makeFullDom();
  const diskFiles = new Map();
  const ioUtilsMock = {
    async exists(p) { return diskFiles.has(p); },
    async readUTF8(p) {
      if (!diskFiles.has(p)) throw new Error("ENOENT: " + p);
      return diskFiles.get(p);
    },
    async writeUTF8(p, txt) { diskFiles.set(p, String(txt)); },
    async move(src, dst) { diskFiles.set(dst, diskFiles.get(src)); diskFiles.delete(src); },
    async remove(p) { diskFiles.delete(p); },
  };
  const pathUtilsMock = {
    join: (...segs) => segs.map((s, idx) => (idx === 0 ? String(s).replace(/\/+$/, "") : String(s).replace(/^\/+|\/+$/g, ""))).join("/"),
  };

  let chaserSearchCalls = 0;
  const ownedItemObj = {
    id: 101,
    itemID: 101,
    key: "OWNED101",
    libraryID: 1,
    title: "Cognitive load during problem solving",
    creators: "Sweller, J.",
    year: "1988",
    doi: "10.1207/s15516709cog1202_4",
    citekey: "sweller1988",
    hasPdf: true,
    abstractNote: "Methods: Experimental study (N = 64) examining cognitive load and schema acquisition. Results: Goal-free problem solving reduced extraneous load (p < .01).",
    getField(f) {
      if (f === "abstractNote") return this.abstractNote;
      if (f === "title") return this.title;
      return "";
    },
  };

  const zoteroMock = {
    Profile: { dir: "/mock/zotero-prof" },
    Prefs: { get: () => "" },
    Libraries: { userLibraryID: 1 },
    Items: {
      get: (id) => (Number(id) === 101 ? ownedItemObj : null),
      getByLibraryAndKey: (_lib, key) => (key === "OWNED101" ? ownedItemObj : null),
      async getAll() { return [ownedItemObj]; },
    },
    HTTP: {
      async request() {
        return {
          response: {
            meta: { count: 1, page: 1, per_page: 25 },
            results: [
              {
                id: "https://openalex.org/W9001",
                display_name: "Schema Acquisition and Cognitive Load Theory",
                type: "article",
                publication_year: 2025,
                doi: "https://doi.org/10.1000/schema.2025",
                cited_by_count: 19,
                open_access: { is_oa: true },
                best_oa_location: { pdf_url: "https://oa.example.org/schema2025.pdf", source: { display_name: "Learning & Instruction", type: "journal" } },
                primary_location: { source: { display_name: "Learning & Instruction", type: "journal" } },
                authorships: [{ author: { display_name: "Fred Paas" } }],
                abstract_inverted_index: {
                  "Methods:": [0],
                  Randomized: [1],
                  experiment: [2],
                  with: [3],
                  "N=120": [4],
                  learners: [5],
                  measuring: [6],
                  cognitive: [7],
                  load: [8],
                  and: [9],
                  epistemic: [10],
                  calibration: [11],
                  "Results:": [12],
                  Significant: [13],
                  transfer: [14],
                },
              },
            ],
          },
        };
      },
    },
    LibrarySentinel: {
      core: sentinelCore,
      getPref: (_k, fb) => fb,
      setPref() {},
      getCachedAuditItems: () => [ownedItemObj],
      getActiveStudyFrontierSeeds: () => [{ id: "s1", label: "Schema Acquisition", query: "schema acquisition" }],
      getSelectedZoteroSeedItem: () => null,
      listAnchorPaperItems: async () => [ownedItemObj],
      listHarvestableSources: async () => [],
      listEditableCollections: async () => [{ id: 10, key: "COL10", name: "Core Papers", depth: 0, libraryID: 1 }],
      listDestinationLibraries: async () => [{ libraryID: 1, name: "My Library", libraryType: "user", isGroup: false, editable: true, collections: [] }],
      getRecentImportDestinations: () => [],
      recordRecentImportDestination() {},
      ensureFrontierInboxCollection: async () => ({ id: 99, key: "INB99", name: "_Frontier_Inbox", libraryID: 1 }),
      readPersistedSentinelSession: async () => null,
      writePersistedSentinelSession: async () => ({ ok: true }),
      auditLibrary: async () => ({ summary: { totalItems: 1, healthScore: 100 }, apaIssues: [], preprints: [], missingPdfs: [], duplicateDois: [], duplicateTitleYears: [], tagCollisions: [], attachmentRenames: [], metadataGapItems: [] }),
      async searchCitationChaser(rawText) {
        chaserSearchCalls += 1;
        const parsed = sentinelCore.parseSelectedReferenceText(rawText);
        const best = {
          openAlexId: "W777888",
          openAlexUrl: "https://openalex.org/W777888",
          title: "Empirical Dynamics of Collaborative Problem Solving",
          proposedApaTitle: "Empirical dynamics of collaborative problem solving",
          titleChanged: true,
          creators: [{ creatorType: "author", firstName: "Naomi", lastName: "Miyake" }],
          authorsLabel: "Naomi Miyake",
          year: "2023",
          publicationTitle: "Cognitive Science",
          doi: "10.1000/miyake.2023",
          url: "https://doi.org/10.1000/miyake.2023",
          itemType: "journalArticle",
          oaPdfUrl: "https://oa.example.org/miyake2023.pdf",
          oaSource: "openalex",
          isOa: true,
          citedByCount: 42,
          abstractText: "Background: Collaborative problem solving relies on shared representation. Methods: Mixed-methods study (N = 88) with epistemic calibration coding. Results: High convergence.",
          source: "crossref+openalex",
          matchConfidence: "high",
          matchScore: 0.96,
        };
        return { parsed, best, candidates: [best], errors: [] };
      },
    },
  };

  const win = {
    arguments: [{}],
    document: doc,
    Zotero: zoteroMock,
    LibrarySentinelCore: sentinelCore,
    AporiaPipelineGuideCore: guideCore,
    IOUtils: ioUtilsMock,
    PathUtils: pathUtilsMock,
    opener: { Zotero: zoteroMock },
    innerWidth: 1180,
    innerHeight: 780,
    setTimeout,
    clearTimeout,
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  doc.defaultView = win;

  const vmCtx = {
    window: win,
    document: doc,
    Zotero: zoteroMock,
    IOUtils: ioUtilsMock,
    PathUtils: pathUtilsMock,
    LibrarySentinelCore: sentinelCore,
    AporiaPipelineGuideCore: guideCore,
    console,
    Promise,
    Map,
    Set,
    Uint8Array,
    setTimeout,
    clearTimeout,
    queueMicrotask,
  };
  vm.runInNewContext(guideZotSrc, vmCtx);
  const pgz = win.AporiaPipelineGuideZotero || zoteroMock.AporiaPipelineGuideZotero;
  assert.ok(pgz && typeof pgz.getZoteroUvLensStore === "function", "AporiaPipelineGuideZotero portable UV Lens store must initialize");
  win.AporiaPipelineGuideZotero = pgz;
  zoteroMock.AporiaPipelineGuideZotero = pgz;

  vm.runInNewContext(winSrc, vmCtx);
  const ui = win.LibrarySentinelUI;
  ui.init();
  const st = ui._getStateForTest();

  // 1. Run Tab 1 search & expand abstract -> verify 4 channel pills (including Landmarks/imrad), 🎨 Colors studio, & aporia-uv-lens.json persistence
  st.frontierQuery = "cognitive load";
  const searchBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "Search OpenAlex")[0];
  searchBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 25));

  const absBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "▾ Abstract")[0];
  assert.ok(absBtn);
  absBtn.dispatch("click");

  let uvWell = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  assert.ok(uvWell, "Expanded abstract must render .zls-uv-abstract-well");
  assert.ok(uvWell.style["--aa-uv-query"], "applyZoteroUvLensCssVars must stamp --aa-uv-query on .zls-uv-abstract-well");
  assert.ok(uvWell.style["--aa-uv-dim-opacity"], "applyZoteroUvLensCssVars must stamp --aa-uv-dim-opacity on .zls-uv-abstract-well");

  const chanBtns = findAll(uvWell, (n) => n.classList && n.classList.contains("zls-uv-chan-btn"));
  assert.equal(chanBtns.length, 4, "UV tray must render all 4 channel pills (query, study, methods, imrad/Landmarks)");
  const landmarksBtn = chanBtns.find((b) => b.getAttribute("data-uv-channel") === "imrad");
  assert.ok(landmarksBtn && landmarksBtn.textContent.includes("Landmarks"), "4th channel pill must be Landmarks (imrad)");

  // Toggle Landmarks (imrad) OFF independently of Methods & N= -> suppresses .is-uv-imrad while keeping .is-uv-methods illuminated!
  landmarksBtn.dispatch("click");
  uvWell = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  assert.equal(findAll(uvWell, (n) => n.classList && n.classList.contains("is-uv-imrad")).length, 0, "Muting Landmarks channel must suppress .is-uv-imrad tokens");
  assert.ok(findAll(uvWell, (n) => n.classList && n.classList.contains("is-uv-methods")).length >= 1, "Muting Landmarks must keep Methods & N= tokens illuminated");
  assert.equal(pgz.getZoteroUvLensStore(win).state.channels.imrad, false, "Portable UV store must record channels.imrad = false");
  // Re-enable Landmarks
  findAll(uvWell, (n) => n.classList && n.classList.contains("zls-uv-chan-btn") && n.getAttribute("data-uv-channel") === "imrad")[0].dispatch("click");

  // Open 🎨 Colors studio inside Sentinel's UV tray -> verify 8 swatches per channel (32 total), custom #hex input, Deep UV contrast, and disk flush
  uvWell = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  const colorsBtn = findAll(uvWell, (n) => n.classList && n.classList.contains("zls-uv-colors-btn"))[0];
  assert.ok(colorsBtn && colorsBtn.textContent === "🎨 Colors", "UV tray must render 🎨 Colors personalization button");
  colorsBtn.dispatch("click");

  uvWell = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  const colorStudio = findAll(uvWell, (n) => n.classList && n.classList.contains("aa-zuv-color-studio"))[0];
  assert.ok(colorStudio, "Clicking 🎨 Colors must expand .aa-zuv-color-studio");
  const swatchDots = findAll(colorStudio, (n) => n.classList && n.classList.contains("aa-zuv-swatch-dot"));
  assert.equal(swatchDots.length, 32, "Color Studio must render 8 dual-theme swatches across each of the 4 UV channels");
  const hexInputs = findAll(colorStudio, (n) => n.classList && n.classList.contains("aa-zuv-hex-input"));
  assert.equal(hexInputs.length, 4, "Color Studio must render custom #hex input per channel");

  // Pick a custom hex color for query channel & switch contrast to Deep UV
  hexInputs[0].value = "#e11d48";
  hexInputs[0].dispatch("keydown", { key: "Enter" });
  uvWell = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  const deepBtn = findAll(uvWell, (n) => n.tagName === "BUTTON" && n.textContent === "Deep UV")[0];
  assert.ok(deepBtn, "Color Studio must render Subtle | Balanced | Deep UV contrast buttons");
  deepBtn.dispatch("click");

  assert.equal(pgz.getZoteroUvLensStore(win).state.channelColors.query, "#e11d48");
  assert.equal(pgz.getZoteroUvLensStore(win).state.dimStrength, "deep");

  // Add custom + Term ("epistemic calibration") and flush to aporia-uv-lens.json
  uvWell = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  findAll(uvWell, (n) => n.classList && n.classList.contains("zls-uv-add-term-btn"))[0].dispatch("click");
  uvWell = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"))[0];
  const addInp = findAll(uvWell, (n) => n.getAttribute && n.getAttribute("data-uv-add-input") === "true")[0];
  addInp.value = "epistemic calibration";
  addInp.dispatch("input");
  addInp.dispatch("keydown", { key: "Enter" });

  await pgz.flushPersistZoteroUvLens(win);
  assert.equal(diskFiles.has("/mock/zotero-prof/aporia-uv-lens.json"), true, "Portable UV Lens must persist to Zotero.Profile.dir/aporia-uv-lens.json");
  const savedLens = JSON.parse(diskFiles.get("/mock/zotero-prof/aporia-uv-lens.json"));
  assert.equal(savedLens.schema, "aporia-uv-lens-v1");
  assert.equal(savedLens.channelColors.query, "#e11d48");
  assert.equal(savedLens.dimStrength, "deep");
  assert.ok(savedLens.customTerms.includes("epistemic calibration"));

  // External cross-window update via updateZoteroUvLens live-syncs back into Sentinel state
  pgz.updateZoteroUvLens(win, (d) => {
    d.customTerms = ["epistemic calibration", "shared representation"];
  });
  assert.ok(st.uvSkimCustomTerms.includes("shared representation"), "subscribeZoteroUvLens must live-sync external window updates into Sentinel");

  // 2. Switch to Tab 2 (Citation & Bibliography Chaser): verify $0.00 offline ▾ Abstract on owned items & 1-click ▾ Fetch Abstract on unverified items
  ui.applyArgs({
    tab: "chaser",
    chaserText: [
      "1. Sweller, J. (1988). Cognitive load during problem solving. Cognitive Science, 12(2), 257-285. https://doi.org/10.1207/s15516709cog1202_4",
      "2. Miyake, N. (2023). Empirical dynamics of collaborative problem solving. Cognitive Science, 47(3), 101-125.",
    ].join("\n"),
  });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(st.chaserQueue.length, 2);

  // Owned card (entry 1) exposes $0.00 offline ▾ Abstract immediately (zero API calls)
  const ownedAbsBtn = findAll(doc._root, (n) => n.tagName === "BUTTON" && n.textContent === "▾ Abstract")[0];
  assert.ok(ownedAbsBtn, "Owned Chaser card with Zotero abstractNote must expose ▾ Abstract offline at $0.00");
  assert.equal(chaserSearchCalls, 0);
  ownedAbsBtn.dispatch("click");
  const ownedUvWells = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"));
  assert.equal(ownedUvWells.length, 1, "Clicking offline ▾ Abstract on owned Chaser card must expand UV Skim abstract box immediately");
  assert.ok(ownedUvWells[0].textContent.includes("Goal-free problem solving"));

  // Unverified card (entry 2) exposes 1-click ▾ Fetch Abstract alongside Verify
  const fetchAbsBtn = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-fetch-abstract-btn"))[0];
  assert.ok(fetchAbsBtn && fetchAbsBtn.textContent === "▾ Fetch Abstract", "Unverified Chaser card must render 1-click ▾ Fetch Abstract button");
  fetchAbsBtn.dispatch("click");
  await new Promise((r) => setTimeout(r, 25));

  assert.equal(chaserSearchCalls, 1, "Clicking ▾ Fetch Abstract must run Chaser verification for that entry");
  assert.equal(st.chaserExpandedAbstracts.has(st.chaserQueue[1].id), true, "▾ Fetch Abstract must auto-expand the retrieved abstract");
  const allChaserUvWells = findAll(doc._root, (n) => n.classList && n.classList.contains("zls-uv-abstract-well"));
  assert.equal(allChaserUvWells.length, 2, "Both owned offline abstract and newly fetched abstract must now be open with UV Skim");
  assert.ok(
    findAll(allChaserUvWells[1], (n) => n.classList && n.classList.contains("is-uv-query")).some((n) => n.textContent.toLowerCase() === "epistemic calibration"),
    "Portable custom UV term 'epistemic calibration' must illuminate inside Tab 2 fetched Chaser abstract"
  );

  // Verify Tab-1-matching top telemetry badges & actions on verified Chaser card
  const chaserRootTxt = doc._root.textContent;
  assert.ok(chaserRootTxt.includes("OA PDF READY"), "Verified Chaser card with OA PDF must display OA PDF READY telemetry badge");
  assert.ok(chaserRootTxt.includes("ABSTRACT"), "Verified Chaser card with abstract must display ABSTRACT telemetry badge");
  assert.ok(chaserRootTxt.includes("★ 42 CITES"), "Verified Chaser card must display ★ N CITES telemetry badge");
  assert.ok(chaserRootTxt.includes("APA 7 CLEANED"), "Verified Chaser card with cleaned title must display APA 7 CLEANED badge");
  assert.ok(chaserRootTxt.includes("🔗 Cited By (42)"), "Verified Chaser card must expose 🔗 Cited By (N) snowball action");
  assert.ok(chaserRootTxt.includes("📚 References"), "Verified Chaser card must expose 📚 References snowball action");
  assert.ok(chaserRootTxt.includes("Copy DOI"), "Verified Chaser card must expose Copy DOI action");
  assert.ok(chaserRootTxt.includes("↗ OA PDF"), "Verified Chaser card with OA PDF must expose ↗ OA PDF external action");
});

test("Wave UV2: Chaser Chained Exact-DOI OpenAlex + EuropePMC + Semantic Scholar Enrichment in searchCitationChaser", async () => {
  const repoDir = path.join(__dirname, "..");
  const hostSrc = fs.readFileSync(path.join(repoDir, "addon", "content", "zotero-sentinel.js"), "utf8");
  const requestedUrls = [];

  const zoteroMock = {
    Prefs: { get: () => "" },
    Libraries: { userLibraryID: 1, get: () => ({ libraryID: 1, editable: true, libraryType: "user" }) },
    Items: { get: () => null, getAll: async () => [] },
    HTTP: {
      async request(_method, url) {
        requestedUrls.push(url);
        // Case 1: Crossref resolves DOI 10.1000/chained.oa without abstract; OpenAlex ?search= misses; chained exact-DOI OpenAlex succeeds with abstract & OA PDF!
        if (url.includes("api.crossref.org") && url.toLowerCase().includes("chained")) {
          return {
            response: {
              message: {
                items: [
                  {
                    type: "journal-article",
                    title: ["Chained OpenAlex Enrichment for Bibliographic Discovery"],
                    "container-title": ["Journal of Documentation"],
                    DOI: "10.1000/chained.oa",
                    volume: "81",
                    issue: "2",
                    page: "44-62",
                    issued: { "date-parts": [[2024]] },
                    author: [{ given: "Clara", family: "Hendricks" }],
                  },
                ],
              },
            },
          };
        }
        if (url.includes("api.openalex.org/works?search=")) {
          return { response: { results: [] } };
        }
        if (url.includes("api.openalex.org/works/https://doi.org/10.1000%2Fchained.oa") || url.includes("api.openalex.org/works/https://doi.org/10.1000/chained.oa")) {
          return {
            response: {
              id: "https://openalex.org/W555111",
              display_name: "Chained OpenAlex Enrichment for Bibliographic Discovery",
              type: "article",
              doi: "https://doi.org/10.1000/chained.oa",
              publication_year: 2024,
              cited_by_count: 31,
              open_access: { is_oa: true },
              best_oa_location: { pdf_url: "https://oa.example.org/hendricks2024.pdf" },
              authorships: [{ author: { display_name: "Clara Hendricks" } }],
              abstract_inverted_index: { "Methods:": [0], Longitudinal: [1], cohort: [2], analysis: [3], "(N=310).": [4] },
            },
          };
        }

        // Case 2: Crossref resolves DOI 10.1000/epmc.fallback; OpenAlex lacks abstract & OA PDF; EuropePMC supplies both!
        if (url.includes("api.crossref.org") && url.toLowerCase().includes("biomedical")) {
          return {
            response: {
              message: {
                items: [
                  {
                    type: "journal-article",
                    title: ["Biomedical Synthesis Under Open Metadata Constraints"],
                    "container-title": ["BMJ Open"],
                    DOI: "10.1000/epmc.fallback",
                    issued: { "date-parts": [[2023]] },
                    author: [{ given: "David", family: "Kowalski" }],
                  },
                ],
              },
            },
          };
        }
        if (url.includes("ebi.ac.uk/europepmc") && decodeURIComponent(url).includes("10.1000/epmc.fallback")) {
          return {
            response: {
              resultList: {
                result: [
                  {
                    abstractText: "<p>Methods: Multicenter cohort (N = 450). Results: Complete metadata recovery.</p>",
                    isOpenAccess: "Y",
                    citedByCount: 17,
                    fullTextUrlList: {
                      fullTextUrl: [
                        { documentStyle: "pdf", availabilityCode: "OA", url: "https://europepmc.org/articles/PMC999/pdf/main.pdf" },
                      ],
                    },
                  },
                ],
              },
            },
          };
        }

        // Case 3: EuropePMC times out / throws, Semantic Scholar fallback supplies abstract without failing verification!
        if (url.includes("api.crossref.org") && url.toLowerCase().includes("computational")) {
          return {
            response: {
              message: {
                items: [
                  {
                    type: "journal-article",
                    title: ["Computational Grounding in Corpus Linguistics"],
                    "container-title": ["Computational Linguistics"],
                    DOI: "10.1000/s2.fallback",
                    issued: { "date-parts": [[2022]] },
                    author: [{ given: "Elena", family: "Lindqvist" }],
                  },
                ],
              },
            },
          };
        }
        if (url.includes("ebi.ac.uk/europepmc") && decodeURIComponent(url).includes("10.1000/s2.fallback")) {
          throw new Error("EuropePMC gateway timeout");
        }
        if (url.includes("api.semanticscholar.org") && (url.includes("10.1000%2Fs2.fallback") || url.includes("10.1000/s2.fallback"))) {
          return {
            response: {
              abstract: "Methods: Corpus evaluation across 14 benchmarks (N = 1,200). Results: Robust F1 improvement.",
              isOpenAccess: true,
              citationCount: 28,
              openAccessPdf: { url: "https://s2.example.org/lindqvist2022.pdf" },
            },
          };
        }

        return { response: { message: { items: [] }, results: [] } };
      },
    },
    getMainWindows: () => [],
  };

  vm.runInNewContext(hostSrc, {
    Zotero: zoteroMock,
    LibrarySentinelCore: sentinelCore,
    rootURI: "chrome://library-sentinel/",
    addonID: "zotero-library-sentinel@asstrole",
    addonVersion: "1.3.15",
    console,
    Promise,
    Map,
    Set,
    setTimeout,
    clearTimeout,
  });
  const sentinel = zoteroMock.LibrarySentinel;

  // Verify Case 1: Chained exact-DOI OpenAlex enrichment merges Crossref volume/pages + OpenAlex abstract, openAlexId & OA PDF
  const res1 = await sentinel.searchCitationChaser(
    "Hendricks, C. (2024). Chained OpenAlex enrichment for bibliographic discovery. Journal of Documentation, 81(2), 44-62."
  );
  assert.ok(res1.best, "Case 1 must resolve merged Crossref + exact-DOI OpenAlex candidate");
  assert.equal(res1.best.source, "crossref+openalex");
  assert.equal(res1.best.openAlexId, "W555111");
  assert.equal(res1.best.volume, "81");
  assert.equal(res1.best.oaPdfUrl, "https://oa.example.org/hendricks2024.pdf");
  assert.match(res1.best.abstractText, /Longitudinal cohort analysis/);

  // Verify Case 2: EuropePMC fallback fills missing abstractText & oaPdfUrl
  const res2 = await sentinel.searchCitationChaser(
    "Kowalski, D. (2023). Biomedical synthesis under open metadata constraints. BMJ Open."
  );
  assert.ok(res2.best);
  assert.equal(res2.best.oaPdfUrl, "https://europepmc.org/articles/PMC999/pdf/main.pdf");
  assert.equal(res2.best.oaSource, "europepmc");
  assert.match(res2.best.abstractText, /Multicenter cohort/);

  // Verify Case 3: EuropePMC timeout is caught non-fatally and Semantic Scholar fallback supplies abstract & OA PDF
  const res3 = await sentinel.searchCitationChaser(
    "Lindqvist, E. (2022). Computational grounding in corpus linguistics. Computational Linguistics."
  );
  assert.ok(res3.best);
  assert.equal(res3.best.oaPdfUrl, "https://s2.example.org/lindqvist2022.pdf");
  assert.equal(res3.best.oaSource, "semanticscholar");
  assert.equal(res3.best.citedByCount, 28);
  assert.match(res3.best.abstractText, /Corpus evaluation across 14 benchmarks/);
  assert.equal(res3.errors.length, 0, "Secondary enrichment timeouts must never surface fatal verification errors");
});

test("Wave UV3: Zotero 11 Docked Item-Pane Abstract UV Skim + Built-In PDF.js & HTML Snapshot Reader UV Mode + Clean onShutdown Teardown", async () => {
  const repoDir = path.join(__dirname, "..");
  const guideCore = require(path.join(repoDir, "addon", "content", "pipeline-guide-core.js"));
  const guideZotSrc = fs.readFileSync(path.join(repoDir, "addon", "content", "pipeline-guide-zotero.js"), "utf8");
  const hostSrc = fs.readFileSync(path.join(repoDir, "addon", "content", "zotero-sentinel.js"), "utf8");

  function createMockDoc(theme = "dark") {
    function findAll(root, pred, out = []) {
      if (!root) return out;
      if (pred(root)) out.push(root);
      for (const ch of root.children || []) findAll(ch, pred, out);
      return out;
    }

    function makeEl(tag, docRef) {
      const attrs = new Map();
      const handlers = new Map();
      const styleObj = {
        setProperty(k, v) { this[k] = String(v); },
        getPropertyValue(k) { return this[k] || ""; },
        removeProperty(k) { delete this[k]; },
      };
      let scrolledCount = 0;
      const node = {
        nodeType: 1,
        nodeName: String(tag || "div").toLowerCase(),
        tagName: String(tag || "div").toUpperCase(),
        ownerDocument: docRef,
        parentNode: null,
        children: [],
        childNodes: [],
        style: styleObj,
        _text: "",
        _rect: { left: 0, top: 0, right: 600, bottom: 800, width: 600, height: 800 },
        get scrolledCount() { return scrolledCount; },
        get firstChild() { return this.children[0] || null; },
        get nextSibling() {
          if (!this.parentNode) return null;
          const idx = this.parentNode.children.indexOf(this);
          return idx >= 0 && idx + 1 < this.parentNode.children.length ? this.parentNode.children[idx + 1] : null;
        },
        get isConnected() { return true; },
        classList: {
          _set() { return new Set(String(attrs.get("class") || "").split(/\s+/).filter(Boolean)); },
          add(...tokens) { const s = this._set(); tokens.forEach((t) => t && s.add(t)); attrs.set("class", [...s].join(" ")); },
          remove(...tokens) { const s = this._set(); tokens.forEach((t) => s.delete(t)); attrs.set("class", [...s].join(" ")); },
          contains(t) { return this._set().has(t); },
          toggle(t, force) {
            const s = this._set();
            const on = force !== undefined ? Boolean(force) : !s.has(t);
            if (on) s.add(t); else s.delete(t);
            attrs.set("class", [...s].join(" "));
            return on;
          },
        },
        get id() { return attrs.get("id") || ""; },
        set id(v) { attrs.set("id", String(v || "")); },
        get className() { return attrs.get("class") || ""; },
        set className(v) { attrs.set("class", String(v || "")); },
        setAttribute(k, v) { attrs.set(String(k), String(v)); },
        getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
        hasAttribute(k) { return attrs.has(String(k)); },
        removeAttribute(k) { attrs.delete(String(k)); },
        appendChild(c) {
          if (!c) return c;
          if (c.parentNode && typeof c.parentNode.removeChild === "function") c.parentNode.removeChild(c);
          c.parentNode = this;
          if (c.nodeType === 3) {
            this.childNodes.push(c);
          } else {
            this.children.push(c);
            this.childNodes.push(c);
          }
          return c;
        },
        insertBefore(nc, rc) {
          if (!nc) return nc;
          if (nc.parentNode && typeof nc.parentNode.removeChild === "function") nc.parentNode.removeChild(nc);
          nc.parentNode = this;
          const idx = this.children.indexOf(rc);
          if (idx === -1) this.children.push(nc);
          else this.children.splice(idx, 0, nc);
          this.childNodes = this.children.slice();
          return nc;
        },
        removeChild(c) {
          const idx = this.children.indexOf(c);
          if (idx !== -1) this.children.splice(idx, 1);
          const cIdx = this.childNodes.indexOf(c);
          if (cIdx !== -1) this.childNodes.splice(cIdx, 1);
          c.parentNode = null;
          return c;
        },
        remove() {
          if (this.parentNode && typeof this.parentNode.removeChild === "function") this.parentNode.removeChild(this);
        },
        contains(t) {
          if (t === this) return true;
          return this.children.some((c) => typeof c.contains === "function" && c.contains(t));
        },
        closest(sel) {
          const parts = String(sel || "").split(",").map((s) => s.trim()).filter(Boolean);
          let cur = this;
          while (cur && cur.nodeType === 1) {
            if (parts.some((p) => (p.startsWith(".") ? cur.classList.contains(p.slice(1)) : cur.nodeName === p.toLowerCase()))) {
              return cur;
            }
            cur = cur.parentNode;
          }
          return null;
        },
        addEventListener(ev, fn) {
          if (!handlers.has(ev)) handlers.set(ev, []);
          handlers.get(ev).push(fn);
        },
        removeEventListener(ev, fn) {
          if (!handlers.has(ev)) return;
          handlers.set(ev, handlers.get(ev).filter((f) => f !== fn));
        },
        dispatch(ev, extra) {
          const list = handlers.get(ev) || [];
          for (const fn of list) fn(Object.assign({ target: this, preventDefault() {}, stopPropagation() {} }, extra || {}));
        },
        click() { this.dispatch("click"); },
        scrollIntoView() { scrolledCount += 1; },
        getBoundingClientRect() { return this._rect; },
        querySelectorAll(sel) {
          const parts = String(sel || "").split(",").map((s) => s.trim()).filter(Boolean);
          const matchSingle = (el, token) => {
            if (!el || el.nodeType !== 1) return false;
            if (token.startsWith("#")) return el.getAttribute("id") === token.slice(1);
            if (token.startsWith(".")) {
              const clsList = token.slice(1).split(".").filter(Boolean);
              return clsList.every((c) => el.classList && el.classList.contains(c));
            }
            return el.nodeName === token.toLowerCase();
          };
          const matchChain = (el, chainStr) => {
            const chain = chainStr.split(/\s+/).filter(Boolean);
            if (!matchSingle(el, chain[chain.length - 1])) return false;
            let anc = el.parentNode;
            for (let i = chain.length - 2; i >= 0; i--) {
              while (anc && anc.nodeType === 1 && !matchSingle(anc, chain[i])) anc = anc.parentNode;
              if (!anc || anc.nodeType !== 1) return false;
              anc = anc.parentNode;
            }
            return true;
          };
          return findAll(this, (el) => el !== this && parts.some((p) => matchChain(el, p)));
        },
        querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
        get textContent() {
          if (this.childNodes.length === 0) return this._text;
          return this._text + this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join("");
        },
        set textContent(v) {
          this.children.forEach((c) => { c.parentNode = null; });
          this.children = [];
          this.childNodes = [];
          this._text = v == null ? "" : String(v);
        },
      };
      return node;
    }

    const doc = {
      defaultView: null,
      documentElement: null,
      head: null,
      body: null,
      createElement: (t) => makeEl(t, doc),
      createElementNS: (_ns, t) => makeEl(t, doc),
      createXULElement: (t) => makeEl(t, doc),
      createTextNode(txt) {
        return { nodeType: 3, nodeValue: String(txt || ""), parentElement: null, parentNode: null };
      },
      createRange() {
        let startNode = null;
        let startOff = 0;
        let endOff = 0;
        return {
          get startContainer() { return startNode; },
          setStart(n, off) { startNode = n; startOff = off; },
          setEnd(_n, off) { endOff = off; },
          getClientRects() {
            const left = 40 + startOff * 5;
            const width = Math.max(12, (endOff - startOff) * 6);
            return [{ left, top: 120, right: left + width, bottom: 134, width, height: 14 }];
          },
        };
      },
      createTreeWalker(rootEl) {
        const textNodes = [];
        const walk = (el) => {
          for (const cn of el.childNodes || []) {
            if (cn.nodeType === 3) {
              cn.parentElement = el;
              textNodes.push(cn);
            } else if (cn.nodeType === 1) {
              walk(cn);
            }
          }
        };
        walk(rootEl);
        let idx = -1;
        return {
          nextNode() {
            idx += 1;
            return idx < textNodes.length ? textNodes[idx] : null;
          },
        };
      },
      getElementById(id) {
        return findAll(this.documentElement, (n) => n.getAttribute && n.getAttribute("id") === id)[0] || null;
      },
      querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); },
      querySelector(sel) { return this.documentElement.querySelector(sel); },
      addEventListener() {},
      removeEventListener() {},
    };
    doc.documentElement = makeEl("html", doc);
    doc.documentElement.setAttribute("data-theme", theme);
    doc.head = makeEl("head", doc);
    doc.body = makeEl("body", doc);
    doc.documentElement.appendChild(doc.head);
    doc.documentElement.appendChild(doc.body);
    return { doc, makeEl, findAll };
  }

  // Build Main Window, PDF.js Reader Tab, and HTML Snapshot Reader Tab
  const mainDom = createMockDoc("dark");
  const pdfDom = createMockDoc("dark");
  const snapDom = createMockDoc("light");

  // Populate PDF.js Reader DOM (#toolbarViewerRight + #secondaryToolbarToggle + 2 .page elements with .canvasWrapper canvas & .textLayer spans)
  const pdfToolbarRight = pdfDom.makeEl("div", pdfDom.doc);
  pdfToolbarRight.id = "toolbarViewerRight";
  const secToggle = pdfDom.makeEl("button", pdfDom.doc);
  secToggle.id = "secondaryToolbarToggle";
  pdfToolbarRight.appendChild(secToggle);
  pdfDom.doc.body.appendChild(pdfToolbarRight);

  const makePdfPage = (pageNum, yTop, spanText) => {
    const page = pdfDom.makeEl("div", pdfDom.doc);
    page.className = "page";
    page.setAttribute("data-page-number", String(pageNum));
    page._rect = { left: 10, top: yTop, right: 610, bottom: yTop + 800, width: 600, height: 800 };
    const cw = pdfDom.makeEl("div", pdfDom.doc);
    cw.className = "canvasWrapper";
    cw.appendChild(pdfDom.makeEl("canvas", pdfDom.doc));
    page.appendChild(cw);
    const tl = pdfDom.makeEl("div", pdfDom.doc);
    tl.className = "textLayer";
    const sp = pdfDom.makeEl("span", pdfDom.doc);
    const tn = pdfDom.doc.createTextNode(spanText);
    tn.parentElement = sp;
    sp.appendChild(tn);
    tl.appendChild(sp);
    page.appendChild(tl);
    pdfDom.doc.body.appendChild(page);
    return page;
  };
  makePdfPage(1, 100, "Methods: Randomized controlled trial with N = 140 learners studying cognitive load.");
  makePdfPage(2, 920, "Results: Regression confirmed schema transfer (p < .001) across longitudinal cohorts.");

  let pdfCurrentPage = 1;
  const pdfWin = {
    document: pdfDom.doc,
    innerWidth: 1024,
    innerHeight: 768,
    PDFViewerApplication: {
      pagesCount: 2,
      pdfViewer: {
        get currentPageNumber() { return pdfCurrentPage; },
        set currentPageNumber(n) { pdfCurrentPage = Number(n); },
        scrollPageIntoView({ pageNumber }) { pdfCurrentPage = Number(pageNumber); },
      },
    },
    addEventListener() {},
    removeEventListener() {},
  };
  pdfDom.doc.defaultView = pdfWin;

  // Populate HTML Snapshot Reader DOM with CSS.highlights + Highlight constructor
  const snapToolbarRight = snapDom.makeEl("div", snapDom.doc);
  snapToolbarRight.id = "toolbarViewerRight";
  snapDom.doc.body.appendChild(snapToolbarRight);
  const snapArticle = snapDom.makeEl("div", snapDom.doc);
  snapArticle.className = "snapshot-prose";
  const snapP = snapDom.makeEl("p", snapDom.doc);
  const snapTn = snapDom.doc.createTextNode("Methods: Qualitative interview study (N = 32) examining cognitive load. Results: Thematic saturation.");
  snapTn.parentElement = snapP;
  snapP.appendChild(snapTn);
  snapArticle.appendChild(snapP);
  snapDom.doc.body.appendChild(snapArticle);

  const highlightRegistry = new Map();
  function MockHighlight(...ranges) {
    this.ranges = ranges;
  }
  const snapWin = {
    document: snapDom.doc,
    NodeFilter: { SHOW_TEXT: 4 },
    Highlight: MockHighlight,
    CSS: { highlights: highlightRegistry },
    innerWidth: 1024,
    innerHeight: 768,
    addEventListener() {},
    removeEventListener() {},
  };
  snapDom.doc.defaultView = snapWin;

  const pdfReader = { itemID: 701, tabID: "tab-pdf-701", _type: "pdf", _iframeWindow: pdfWin };
  const snapReader = { itemID: 702, tabID: "tab-snap-702", _type: "snapshot", _iframeWindow: snapWin };

  const parentScholarlyItem = {
    id: 700,
    key: "PARENT700",
    libraryID: 1,
    itemType: "journalArticle",
    isRegularItem: () => true,
    isAttachment: () => false,
    getAttachments: () => [701, 702],
    getNotes: () => [],
    getTags: () => [],
    getCreators: () => [{ firstName: "John", lastName: "Sweller", creatorType: "author" }],
    getField(f) {
      if (f === "title") return "Cognitive load architecture in complex learning";
      if (f === "date") return "2024";
      if (f === "DOI") return "10.1000/sweller.2024";
      if (f === "publicationTitle") return "Cognitive Science";
      if (f === "abstractNote") {
        return "Methods: Experimental evaluation (N = 140) of cognitive load during schema acquisition. Results: Reduced extraneous load.";
      }
      return "";
    },
  };
  const pdfAttItem = { id: 701, key: "ATT701", parentID: 700, libraryID: 1, isRegularItem: () => false, isAttachment: () => true, attachmentContentType: "application/pdf", attachmentFilename: "Sweller (2024) - Cognitive load.pdf", getField: () => "PDF" };
  const snapAttItem = { id: 702, key: "ATT702", parentID: 700, libraryID: 1, isRegularItem: () => false, isAttachment: () => true, attachmentContentType: "text/html", getField: () => "Snapshot" };
  const itemMap = new Map([[700, parentScholarlyItem], [701, pdfAttItem], [702, snapAttItem]]);

  let itemPaneSpec = null;
  const mainWin = {
    document: mainDom.doc,
    Zotero: null,
    AporiaPipelineGuideCore: guideCore,
    MozXULElement: { insertFTLIfNeeded() {} },
    setTimeout,
    clearTimeout,
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
  };
  mainDom.doc.defaultView = mainWin;

  const zoteroMock = {
    Profile: { dir: "/mock/zotero-prof" },
    Prefs: { get: () => 2 },
    Libraries: {
      userLibraryID: 1,
      get: () => ({ libraryID: 1, name: "My Library", editable: true, libraryType: "user" }),
      getAll: () => [{ libraryID: 1, name: "My Library", editable: true, libraryType: "user" }],
    },
    Items: {
      get: (id) => itemMap.get(Number(id)) || null,
      getAsync: async (id) => itemMap.get(Number(id)) || null,
      getAll: async () => [parentScholarlyItem],
    },
    MenuManager: { registerMenu: (s) => s.menuID, unregisterMenu() {} },
    ItemPaneManager: {
      registerSection(spec) { itemPaneSpec = spec; return spec.paneID; },
      unregisterSection() {},
    },
    Reader: {
      _readers: [pdfReader, snapReader],
      registerEventListener() {},
      unregisterEventListener() {},
    },
    getMainWindows: () => [mainWin],
    getMainWindow: () => mainWin,
    getActiveZoteroPane: () => ({ getSelectedItems: () => [parentScholarlyItem] }),
  };
  mainWin.Zotero = zoteroMock;

  const vmCtx = {
    window: mainWin,
    document: mainDom.doc,
    Zotero: zoteroMock,
    Services: { wm: { getMostRecentWindow: () => null, getEnumerator: () => ({ hasMoreElements: () => false }) } },
    LibrarySentinelCore: sentinelCore,
    AporiaPipelineGuideCore: guideCore,
    rootURI: "chrome://library-sentinel/",
    addonID: "zotero-library-sentinel@asstrole",
    addonVersion: "1.3.15",
    console,
    Promise,
    Map,
    Set,
    setTimeout,
    clearTimeout,
  };
  vm.runInNewContext(guideZotSrc, vmCtx);
  const pgz = mainWin.AporiaPipelineGuideZotero || zoteroMock.AporiaPipelineGuideZotero;
  vmCtx.AporiaPipelineGuideZotero = pgz;
  mainWin.AporiaPipelineGuideZotero = pgz;
  zoteroMock.AporiaPipelineGuideZotero = pgz;

  vm.runInNewContext(hostSrc, vmCtx);
  const sentinel = zoteroMock.LibrarySentinel;
  await sentinel.hooks.onStartup();

  // ── 1. Docked Item-Pane Side Card Abstract UV Skim (Deliverable 3) ──
  assert.ok(itemPaneSpec && typeof itemPaneSpec.onRender === "function");
  const paneBody = mainDom.makeEl("div", mainDom.doc);
  mainDom.doc.body.appendChild(paneBody);
  itemPaneSpec.onRender({ doc: mainDom.doc, body: paneBody, item: parentScholarlyItem });

  const paneUvBoxCollapsed = paneBody.querySelector(".zls-pane-uv-box");
  assert.ok(paneUvBoxCollapsed, "Item-Pane must mount .zls-pane-uv-box when regular item has abstractNote");
  const paneToggleBtn = paneBody.querySelector(".zls-pane-uv-toggle");
  assert.ok(paneToggleBtn && paneToggleBtn.textContent.includes("▸ Abstract"), "Item-Pane Abstract row must start collapsed so the side card stays calm");
  assert.ok(paneBody.querySelector(".zls-pane-uv-cluster"), "Item-Pane Abstract row must mount createZoteroUvToolbarControl (.zls-pane-uv-cluster)");
  assert.equal(paneBody.querySelector(".zls-pane-uv-well"), null, "Collapsed Item-Pane Abstract row must not mount prose block until expanded");

  // Expand Item-Pane Abstract -> renders renderZoteroUvSkimProseBlock with showTray: false
  paneToggleBtn.click();
  const paneWell = paneBody.querySelector(".zls-pane-uv-well");
  assert.ok(paneWell, "Expanding Item-Pane Abstract row must render .aa-zuv-prose-well.zls-pane-uv-well");
  assert.equal(paneWell.querySelector(".aa-zuv-tray"), null, "Item-Pane prose block must use showTray: false");
  assert.ok(paneWell.querySelectorAll(".aa-zuv-tok").length >= 2, "Item-Pane UV prose block must illuminate tokens from portable UV Lens");

  // ── 2. Built-In PDF.js Reader UV Mode (Deliverable 4) ──
  assert.equal(pdfToolbarRight.children[0].classList.contains("zls-reader-toolbar-harvest-btn"), true, "Harvest Refs button must remain first child before #secondaryToolbarToggle");
  const pdfUvCluster = pdfDom.doc.querySelector(".zls-reader-uv-cluster");
  assert.ok(pdfUvCluster, "PDF Reader toolbar must mount [○ UV] [▾] (.zls-reader-uv-cluster) right beside 📚 Harvest Refs");
  assert.equal(pdfToolbarRight.children[1], pdfUvCluster, "UV toolbar cluster must sit immediately beside 📚 Harvest Refs before #secondaryToolbarToggle");
  assert.equal(pdfReader._aaReaderUvEnabled, false, "Reader UV must default to OFF (_aaReaderUvEnabled = false) so PDFs open normally");
  assert.equal(pdfDom.doc.documentElement.classList.contains("is-zls-pdf-uv-on"), false);
  assert.equal(pdfDom.doc.querySelectorAll(".zls-pdf-uv-filament").length, 0);

  // Click [○ UV] rocker on PDF Reader toolbar -> activates canvas dimming, 1.5px baseline filaments, and 6px right-edge tick rail!
  const pdfRockerBtn = pdfUvCluster.querySelector(".aa-zuv-rocker-btn");
  assert.ok(pdfRockerBtn);
  pdfRockerBtn.click();
  assert.equal(pdfReader._aaReaderUvEnabled, true);
  assert.equal(pdfDom.doc.documentElement.classList.contains("is-zls-pdf-uv-on"), true, "PDF Reader must enable .is-zls-pdf-uv-on canvas dimming when UV is ON");
  assert.ok(pdfDom.doc.documentElement.style["--aa-uv-canvas-opacity"], "PDF Reader must stamp --aa-uv-canvas-opacity CSS variable");
  const injectedPdfUvStyle = pdfDom.doc.getElementById("zls-reader-uv-style");
  assert.ok(injectedPdfUvStyle && injectedPdfUvStyle.textContent.includes(".canvasWrapper canvas") && injectedPdfUvStyle.textContent.includes("height:1.5px"));
  assert.equal(injectedPdfUvStyle.textContent.includes("!important"), false);
  assert.equal(injectedPdfUvStyle.textContent.includes("text-decoration"), false);

  const filaments = pdfDom.doc.querySelectorAll(".zls-pdf-uv-filament");
  assert.ok(filaments.length >= 4, "PDF Reader must paint non-destructive 1.5px .zls-pdf-uv-filament baselines over .page .textLayer matches");
  const tickRail = pdfDom.doc.querySelector(".zls-pdf-uv-tick-rail");
  assert.ok(tickRail, "PDF Reader must mount 6px right-edge .zls-pdf-uv-tick-rail when hits exist");
  const ticks = tickRail.querySelectorAll(".zls-pdf-uv-tick");
  assert.ok(ticks.length >= 2, "Tick rail must render clickable page hit ticks");

  // Step ‹ / › hits and click page-2 tick -> jumps to page 2 and highlights active filament
  const firstStepHit = sentinel.stepReaderUvHit(pdfReader, 1);
  assert.ok(firstStepHit && firstStepHit.filamentEl.classList.contains("is-active-hit"), "stepReaderUvHit(+1) must mark first filament .is-active-hit");
  const page2Tick = ticks.find((t) => t.getAttribute("data-uv-page") === "2");
  assert.ok(page2Tick, "Tick rail must include a tick for page 2");
  page2Tick.click();
  assert.ok(page2Tick.classList.contains("is-active-hit"), "Clicking page-2 tick must activate that hit on the tick rail");

  // ── 3. Built-In EPUB / HTML Snapshot Reader UV Mode via CSS.highlights (Deliverable 4) ──
  const snapUvCluster = snapDom.doc.querySelector(".zls-reader-uv-cluster");
  assert.ok(snapUvCluster, "HTML Snapshot Reader toolbar must also mount .zls-reader-uv-cluster");
  assert.equal(snapReader._aaReaderUvEnabled, false);
  assert.equal(highlightRegistry.size, 0);

  snapUvCluster.querySelector(".aa-zuv-rocker-btn").click();
  assert.equal(snapReader._aaReaderUvEnabled, true);
  assert.equal(snapDom.doc.body.classList.contains("is-aa-uv-skim-on"), true, "Snapshot Reader must activate zero-DOM-mutation CSS.highlights mode");
  assert.ok(
    highlightRegistry.has("aa-uv-methods") && highlightRegistry.has("aa-uv-imrad"),
    "Snapshot Reader CSS.highlights must register aa-uv-methods and aa-uv-imrad highlight ranges"
  );
  assert.equal(snapP.children.length, 0, "CSS.highlights UV mode must perform ZERO DOM wrapper mutations inside snapshot paragraphs");

  sentinel.stepReaderUvHit(snapReader, 1);
  assert.equal(highlightRegistry.has("aa-uv-active-hit"), true, "Stepping hits in Snapshot Reader must highlight active range via aa-uv-active-hit");

  // ── 4. Clean Add-on Shutdown Teardown (onShutdown) ──
  await sentinel.hooks.onShutdown();
  assert.equal(pdfReader._aaReaderUvEnabled, false);
  assert.equal(snapReader._aaReaderUvEnabled, false);
  assert.equal(pdfDom.doc.getElementById("zls-reader-uv-style"), null, "onShutdown must remove #zls-reader-uv-style from PDF Reader");
  assert.equal(pdfDom.doc.querySelectorAll(".zls-reader-uv-cluster, .zls-pdf-uv-layer, .zls-pdf-uv-filament, .zls-pdf-uv-tick-rail").length, 0, "onShutdown must remove all Reader UV toolbar controls, layers, filaments, and tick rails");
  assert.equal(pdfDom.doc.documentElement.classList.contains("is-zls-pdf-uv-on"), false, "onShutdown must restore PDF canvas opacity state");
  assert.equal(snapDom.doc.body.classList.contains("is-aa-uv-skim-on"), false, "onShutdown must remove .is-aa-uv-skim-on from Snapshot Reader");
  assert.equal(highlightRegistry.size, 0, "onShutdown must clear all CSS.highlights entries on Snapshot/EPUB Readers");
});

function createSentinelSessionTestDom(theme = "dark") {
  function findAll(root, pred, out = []) {
    if (!root) return out;
    if (pred(root)) out.push(root);
    for (const ch of root.children || []) findAll(ch, pred, out);
    return out;
  }

  function makeEl(tag, docRef) {
    const attrs = new Map();
    const handlers = new Map();
    const styleObj = {
      setProperty(k, v) { this[k] = String(v); },
      getPropertyValue(k) { return this[k] || ""; },
      removeProperty(k) { delete this[k]; },
    };
    const node = {
      nodeType: 1,
      nodeName: String(tag || "div").toLowerCase(),
      tagName: String(tag || "div").toUpperCase(),
      ownerDocument: docRef,
      parentNode: null,
      children: [],
      childNodes: [],
      style: styleObj,
      value: "",
      checked: false,
      disabled: false,
      _text: "",
      _rect: { left: 16, top: 24, right: 320, bottom: 52, width: 304, height: 28 },
      get firstChild() { return this.children[0] || null; },
      get isConnected() { return true; },
      classList: {
        _set() { return new Set(String(attrs.get("class") || "").split(/\s+/).filter(Boolean)); },
        add(...tokens) { const s = this._set(); tokens.forEach((t) => t && s.add(t)); attrs.set("class", [...s].join(" ")); },
        remove(...tokens) { const s = this._set(); tokens.forEach((t) => s.delete(t)); attrs.set("class", [...s].join(" ")); },
        contains(t) { return this._set().has(t); },
        toggle(t, force) {
          const s = this._set();
          const on = force !== undefined ? Boolean(force) : !s.has(t);
          if (on) s.add(t); else s.delete(t);
          attrs.set("class", [...s].join(" "));
          return on;
        },
      },
      get id() { return attrs.get("id") || ""; },
      set id(v) { attrs.set("id", String(v || "")); },
      get className() { return attrs.get("class") || ""; },
      set className(v) { attrs.set("class", String(v || "")); },
      setAttribute(k, v) { attrs.set(String(k), String(v)); },
      getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
      hasAttribute(k) { return attrs.has(String(k)); },
      removeAttribute(k) { attrs.delete(String(k)); },
      appendChild(c) {
        if (!c) return c;
        if (c.parentNode && typeof c.parentNode.removeChild === "function") c.parentNode.removeChild(c);
        c.parentNode = this;
        if (c.nodeType !== 3) this.children.push(c);
        this.childNodes.push(c);
        return c;
      },
      removeChild(c) {
        const idx = this.children.indexOf(c);
        if (idx !== -1) this.children.splice(idx, 1);
        const cIdx = this.childNodes.indexOf(c);
        if (cIdx !== -1) this.childNodes.splice(cIdx, 1);
        c.parentNode = null;
        return c;
      },
      remove() {
        if (this.parentNode && typeof this.parentNode.removeChild === "function") this.parentNode.removeChild(this);
      },
      contains(t) {
        if (t === this) return true;
        return this.children.some((c) => typeof c.contains === "function" && c.contains(t));
      },
      closest(sel) {
        let cur = this;
        while (cur && cur.nodeType === 1) {
          if (sel.startsWith(".") && cur.classList.contains(sel.slice(1))) return cur;
          if (sel.startsWith("[") && sel.endsWith("]")) {
            const attrName = sel.slice(1, -1);
            if (cur.hasAttribute(attrName)) return cur;
          }
          cur = cur.parentNode;
        }
        return null;
      },
      focus() {},
      select() {},
      setSelectionRange() {},
      getBoundingClientRect() { return this._rect; },
      addEventListener(ev, fn) {
        if (!handlers.has(ev)) handlers.set(ev, []);
        handlers.get(ev).push(fn);
      },
      removeEventListener(ev, fn) {
        if (!handlers.has(ev)) return;
        handlers.set(ev, handlers.get(ev).filter((f) => f !== fn));
      },
      dispatch(ev, extra) {
        const list = (handlers.get(ev) || []).slice();
        const out = [];
        for (const fn of list) {
          out.push(fn(Object.assign({ target: this, preventDefault() {}, stopPropagation() {} }, extra || {})));
        }
        return out;
      },
      click() { return this.dispatch("click"); },
      querySelectorAll(sel) {
        const parts = String(sel || "").split(",").map((s) => s.trim()).filter(Boolean);
        const matchSingle = (el, token) => {
          if (!el || el.nodeType !== 1) return false;
          if (token.startsWith("#")) return el.getAttribute("id") === token.slice(1);
          if (token.startsWith("[") && token.endsWith("]")) {
            const inner = token.slice(1, -1);
            const eq = inner.indexOf("=");
            if (eq === -1) return el.hasAttribute(inner);
            const k = inner.slice(0, eq).trim();
            const v = inner.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
            return el.getAttribute(k) === v;
          }
          if (token.startsWith(".")) {
            const clsList = token.slice(1).split(".").filter(Boolean);
            return clsList.every((c) => el.classList && el.classList.contains(c));
          }
          return el.nodeName === token.toLowerCase();
        };
        const matchChain = (el, chainStr) => {
          const chain = chainStr.split(/\s+/).filter(Boolean);
          if (!matchSingle(el, chain[chain.length - 1])) return false;
          let anc = el.parentNode;
          for (let i = chain.length - 2; i >= 0; i--) {
            while (anc && anc.nodeType === 1 && !matchSingle(anc, chain[i])) anc = anc.parentNode;
            if (!anc || anc.nodeType !== 1) return false;
            anc = anc.parentNode;
          }
          return true;
        };
        return findAll(this, (el) => el !== this && parts.some((p) => matchChain(el, p)));
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      get textContent() {
        if (this.childNodes.length === 0) return this._text;
        return this._text + this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join("");
      },
      set textContent(v) {
        this.children.forEach((c) => { c.parentNode = null; });
        this.children = [];
        this.childNodes = [];
        this._text = v == null ? "" : String(v);
      },
    };
    return node;
  }

  const doc = {
    defaultView: null,
    activeElement: null,
    documentElement: null,
    head: null,
    body: null,
    _docHandlers: new Map(),
    createElement: (t) => makeEl(t, doc),
    createElementNS: (_ns, t) => makeEl(t, doc),
    createTextNode: (txt) => ({ nodeType: 3, nodeValue: String(txt || ""), parentNode: null }),
    importNode: (n) => n,
    addEventListener(ev, fn) {
      if (!this._docHandlers.has(ev)) this._docHandlers.set(ev, []);
      this._docHandlers.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      if (!this._docHandlers.has(ev)) return;
      this._docHandlers.set(ev, this._docHandlers.get(ev).filter((f) => f !== fn));
    },
    getElementById(id) {
      return findAll(this.documentElement, (el) => el.nodeType === 1 && el.getAttribute("id") === id)[0] || null;
    },
    querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); },
    querySelector(sel) { return this.documentElement.querySelector(sel); },
  };
  doc.documentElement = makeEl("html", doc);
  doc.documentElement.setAttribute("data-theme", theme);
  doc.head = makeEl("head", doc);
  doc.body = makeEl("body", doc);
  const zlsRoot = makeEl("div", doc);
  zlsRoot.setAttribute("id", "zls-root");
  zlsRoot.setAttribute("class", "zls-root");
  doc.body.appendChild(zlsRoot);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  return { doc, makeEl, zlsRoot };
}

test("Wave SF1: Safe Zotero Session Note HTML Builder + saveMarkdownAsZoteroSessionNote + saveTextFileViaZoteroPicker + triageSessionCohortInTaxonomyTriage", async () => {
  // 1. Pure safe Markdown-to-HTML note converter (XSS-proof, frontmatter-stripped, structured tags)
  let ledger = sentinelCore.createSentinelSessionLedger({
    name: "Wave 2 <script>alert(1)</script> Cohort",
    studyName: "Cognitive Architecture Study",
    nowISO: "2027-01-02T14:00:00.000Z",
  });
  ledger = sentinelCore.recordSessionTrailEvent(ledger, {
    kind: "cited-by",
    label: "Sweller (1988) <img src=x onerror=alert(1)>",
    filtersLabel: "Last 5 years · Peer-Reviewed",
    resultCount: 12,
    totalAvailable: 48,
    atISO: "2027-01-02T14:05:00.000Z",
  });
  ledger = sentinelCore.recordSessionImportEvent(
    ledger,
    {
      title: "Schema acquisition and cognitive load",
      authorsLabel: "Sweller, J.",
      year: "1988",
      venue: "Cognitive Science",
      doi: "10.1207/s15516709cog1202_4",
      peerReviewStatus: "peer-reviewed",
    },
    { itemID: 501, itemKey: "ITEM501", citekey: "sweller1988", hasFullTextPdf: true, destLabel: "_Frontier_Inbox" }
  ).ledger;

  const fuQueue = sentinelCore.upsertFollowUpQueueItem(
    [],
    {
      title: "Governing the commons",
      authorsLabel: "Ostrom, E.",
      year: "1990",
      venue: "Cambridge University Press",
      doi: "10.1017/CBO9780511807763",
      isbn: "9780521405997",
      itemType: "book",
    },
    { memo: "Request Ch. 3 scan <script>bad()</script>" }
  ).queue;

  const reportMd = sentinelCore.formatSentinelSessionReportMD(ledger, {
    followUpQueue: fuQueue,
    proxyPrefix: "https://ezproxy.uni.edu/login?url=",
  });
  const html = sentinelAdapter.convertSentinelMarkdownToNoteHtml(
    reportMd,
    "Literature Discovery Session — Wave 2 <script>alert(1)</script> Cohort"
  );
  assert.equal(html.includes("<script"), false, "Note HTML builder must escape all <script> tags");
  assert.equal(html.includes("<img"), false, "Note HTML builder must escape raw <img> tags rather than emitting unescaped markup");
  assert.ok(
    html.includes("&lt;img src=x onerror=alert(1)&gt;") ||
      html.includes("&amp;lt;img src=x onerror=alert(1)&amp;gt;")
  );
  const directHtml = sentinelAdapter.convertSentinelMarkdownToNoteHtml(
    "Raw line <img src=x onerror=alert(1)>",
    "Direct XSS Test"
  );
  assert.ok(directHtml.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(html.includes("<h1>Literature Discovery Session — Wave 2 &lt;script&gt;alert(1)&lt;/script&gt; Cohort</h1>"));
  assert.ok(html.includes("<h2>1. PRISMA / Methods Screening Tally</h2>"));
  assert.ok(html.includes("<table><thead><tr><th>Screening Metric</th>"));
  assert.ok(html.includes("<ul><li>"));
  assert.ok(html.includes('<a href="https://ezproxy.uni.edu/login?url='));
  assert.ok(html.includes('<a href="https://doi.org/10.1207/s15516709cog1202_4">'));

  // 2. Runtime bridge helpers: saveMarkdownAsZoteroSessionNote, saveTextFileViaZoteroPicker & triageSessionCohortInTaxonomyTriage
  const savedNotes = [];
  const selectedCalls = [];
  const batchDialogCalls = [];
  const writtenDiskFiles = [];
  let resolvePdfTargetsImpl = async (items) => items.map((it) => ({ item: it, pdfId: it.id + 1000 }));

  function MockZoteroItem(itemType) {
    this.itemType = itemType;
    this.id = 910 + savedNotes.length;
    this.key = "NOTE" + this.id;
    this.libraryID = 1;
    this.noteHtml = "";
    this.collections = [];
    this.tags = [];
    this.setNote = (h) => { this.noteHtml = h; };
    this.addToCollection = (cid) => { this.collections.push(cid); };
    this.addTag = (t) => { this.tags.push(t); };
    this.saveTx = async () => { savedNotes.push(this); return this.id; };
  }

  const mockZotItems = new Map([
    [501, { id: 501, key: "ITEM501", libraryID: 1, deleted: false }],
    [502, { id: 502, key: "ITEM502", libraryID: 1, deleted: false }],
  ]);

  const zoteroMock = {
    Item: MockZoteroItem,
    Libraries: {
      userLibraryID: 1,
      get: () => ({ libraryID: 1, name: "My Library", editable: true, libraryType: "user" }),
    },
    Items: {
      get: (id) => mockZotItems.get(Number(id)) || null,
      getAsync: async (id) => mockZotItems.get(Number(id)) || null,
      getByLibraryAndKeyAsync: async (_lib, key) =>
        [...mockZotItems.values()].find((x) => x.key === key) || null,
    },
    TaxonomyTriage: {
      api: {
        resolveTargetPDFs: (items) => resolvePdfTargetsImpl(items),
        openBatchDialog: async (opts) => { batchDialogCalls.push(opts); },
      },
    },
    getActiveZoteroPane: () => ({
      selectItem: async (id) => { selectedCalls.push(["single", id]); },
      selectItems: async (ids) => { selectedCalls.push(["multi", ids]); },
    }),
    getMainWindow: () => ({}),
  };

  const src = fs.readFileSync(path.join(__dirname, "../addon/content/zotero-sentinel.js"), "utf8");
  vm.runInNewContext(src, {
    Zotero: zoteroMock,
    Services: { wm: { getMostRecentWindow: () => null, getEnumerator: () => ({ hasMoreElements: () => false }) } },
    LibrarySentinelCore: sentinelCore,
    ChromeUtils: {
      importESModule(uri) {
        assert.equal(uri, "chrome://zotero/content/modules/filePicker.mjs");
        return {
          FilePicker: function () {
            this.modeSave = 1;
            this.returnOK = 0;
            this.returnReplace = 2;
            this.file = "/tmp/exported-sentinel-report";
            this.init = () => {};
            this.appendFilter = () => {};
            this.show = async () => this.returnOK;
          },
        };
      },
    },
    IOUtils: {
      writeUTF8: async (p, txt) => { writtenDiskFiles.push({ path: p, content: txt }); },
    },
    rootURI: "chrome://library-sentinel/",
    addonID: "zotero-library-sentinel@asstrole",
    addonVersion: "1.3.15",
    console,
    Promise,
    Map,
    Set,
  });
  const api = zoteroMock.LibrarySentinel;

  const noteRes = await api.saveMarkdownAsZoteroSessionNote(reportMd, "Session Note Title", 42, 1);
  assert.equal(noteRes.ok, true);
  assert.equal(savedNotes.length, 1);
  assert.deepEqual(savedNotes[0].tags, ["aporia-atelier", "literature-session"]);
  assert.deepEqual(savedNotes[0].collections, [42]);
  assert.ok(savedNotes[0].noteHtml.includes("<h1>Session Note Title</h1>"));
  assert.equal(savedNotes[0].noteHtml.includes("<script"), false);

  const pickerRes = await api.saveTextFileViaZoteroPicker("Wave 2 Session", reportMd, "Export Session (.md)");
  assert.equal(pickerRes.ok, true);
  assert.equal(pickerRes.path, "/tmp/exported-sentinel-report.md");
  assert.equal(writtenDiskFiles.length, 1);
  assert.equal(writtenDiskFiles[0].content, reportMd);

  // Triage Cohort Case A: PDFs resolved -> opens Taxonomy Triage batch dialog
  const triageResPdf = await api.triageSessionCohortInTaxonomyTriage(
    [{ itemID: 501 }, { itemKey: "ITEM502", libraryID: 1 }],
    "Wave 2 Cohort"
  );
  assert.deepEqual(JSON.parse(JSON.stringify(triageResPdf)), { ok: true, launchedBatch: true, count: 2 });
  assert.equal(batchDialogCalls.length, 1);
  assert.equal(batchDialogCalls[0].title, "🧠 Triage Session PDFs (2 PDFs — Wave 2 Cohort)");
  assert.equal(batchDialogCalls[0].subtitle, 'Cohort imported during "Wave 2 Cohort"');
  assert.equal(batchDialogCalls[0].modeHint, "highlights+summary");
  assert.deepEqual(JSON.parse(JSON.stringify(selectedCalls[selectedCalls.length - 1])), ["multi", [501, 502]]);

  // Triage Cohort Case B: Metadata-only items (0 PDFs) -> selects items in Zotero with helpful Follow-Up Queue guidance
  resolvePdfTargetsImpl = async () => [];
  const triageResMetaOnly = await api.triageSessionCohortInTaxonomyTriage([{ itemID: 501 }], "Wave 2 Cohort");
  assert.deepEqual(JSON.parse(JSON.stringify(triageResMetaOnly)), {
    ok: true,
    launchedBatch: false,
    selectedCount: 1,
    message: "Selected imported items in Zotero (attach full-text PDFs via Follow-Up Queue before PDF Triage).",
  });
});

test("Wave SF2: Sentinel Window Session Ledger, Cockpit Strip, Follow-Up & Proxy Queue Modal, Auto-Queue Missing PDF, Undo & Skip Filtering", async () => {
  const dom = createSentinelSessionTestDom("dark");
  const prefsMap = new Map();
  let persistedEnvelope = null;
  let cachedAuditItems = [];
  const articleBrowserCalls = [];
  const importedZotIds = [];
  const trashedZotIds = [];

  const mockWin = {
    document: dom.doc,
    arguments: [{}],
    LibrarySentinelCore: sentinelCore,
    innerWidth: 1120,
    innerHeight: 760,
    setTimeout,
    clearTimeout,
    queueMicrotask,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    open() {},
  };
  dom.doc.defaultView = mockWin;

  const zoteroMock = {
    Libraries: {
      userLibraryID: 1,
      get: () => ({ libraryID: 1, name: "My Library", editable: true, libraryType: "user" }),
    },
    HTTP: {
      request: async () => ({
        response: {
          meta: { count: 2, page: 1, per_page: 25 },
          results: [
            {
              id: "https://openalex.org/W1001",
              display_name: "Paywalled monograph on institutional governance",
              publication_year: 2024,
              type: "article",
              doi: "https://doi.org/10.1000/paywalled.2024",
              cited_by_count: 19,
              authorships: [{ author: { display_name: "Elinor Ostrom" } }],
              primary_location: {
                is_oa: false,
                pdf_url: null,
                landing_page_url: "https://publisher.example.org/paywalled2024",
                source: { display_name: "Governance Review", type: "journal" },
              },
            },
            {
              id: "https://openalex.org/W1002",
              display_name: "Open-access replication in schema acquisition",
              publication_year: 2025,
              type: "article",
              doi: "https://doi.org/10.1000/openpdf.2025",
              cited_by_count: 7,
              authorships: [{ author: { display_name: "John Sweller" } }],
              primary_location: {
                is_oa: true,
                pdf_url: "https://oa.example.org/openpdf2025.pdf",
                landing_page_url: "https://oa.example.org/openpdf2025",
                source: { display_name: "Learning Sciences", type: "journal" },
              },
            },
          ],
        },
      }),
    },
    LibrarySentinel: {
      core: sentinelCore,
      getPref: (k, fb) => (prefsMap.has(k) ? prefsMap.get(k) : fb),
      setPref: (k, v) => { prefsMap.set(k, v); },
      readPersistedSentinelSession: async () => persistedEnvelope,
      writePersistedSentinelSession: async (env) => { persistedEnvelope = env; return { ok: true }; },
      getCachedAuditItems: () => cachedAuditItems.slice(),
      auditLibrary: async () => ({ summary: { healthScore: 100, totalItems: cachedAuditItems.length } }),
      listDestinationLibraries: () => [{ libraryID: 1, name: "My Library", editable: true, isGroup: false }],
      listEditableCollections: () => [],
      getRecentImportDestinations: () => [],
      getActiveStudyFrontierSeeds: () => ({ seeds: [] }),
      importChasedReference: async (cand) => {
        const id = 800 + importedZotIds.length + 1;
        importedZotIds.push(id);
        return {
          ok: true,
          itemID: id,
          itemKey: "KEY" + id,
          citekey: "ostrom2024",
          libraryID: 1,
          libraryScope: "users/0",
          collectionName: "_Frontier_Inbox",
          attachedPdf: Boolean(cand.oaPdfUrl),
        };
      },
      undoImportedItem: async (idOrKey) => {
        trashedZotIds.push(idOrKey);
        return { ok: true };
      },
      triageSessionCohortInTaxonomyTriage: async (imps) => ({ ok: true, launchedBatch: true, count: imps.length }),
      saveMarkdownAsZoteroSessionNote: async () => ({ ok: true, itemID: 999, key: "NOTE999" }),
      saveTextFileViaZoteroPicker: async () => ({ ok: true, path: "/tmp/out.md" }),
      openArticleBrowserWindow: (u, t) => { articleBrowserCalls.push({ url: u, title: t }); },
    },
  };
  mockWin.Zotero = zoteroMock;

  const winSrc = fs.readFileSync(path.join(__dirname, "../addon/content/sentinel-window.js"), "utf8");
  vm.runInNewContext(winSrc, {
    window: mockWin,
    document: dom.doc,
    Zotero: zoteroMock,
    navigator: { clipboard: { writeText() {} } },
    console,
    Promise,
    Map,
    Set,
    setTimeout,
    clearTimeout,
    queueMicrotask,
  });

  const ui = mockWin.LibrarySentinelUI;
  ui.init();
  const st = ui._getStateForTest();

  // Cockpit strip renders on Tab 1
  assert.ok(dom.zlsRoot.querySelector(".zls-session-cockpit-strip"), "Tab 1 must mount .zls-session-cockpit-strip");
  assert.ok(dom.zlsRoot.querySelector(".zls-session-picker-btn"));
  assert.ok(dom.zlsRoot.querySelector(".zls-session-tally-pill"));
  assert.ok(dom.zlsRoot.querySelector(".zls-followup-pill-btn"));
  assert.ok(dom.zlsRoot.querySelector(".zls-triage-session-cta"));
  assert.ok(dom.zlsRoot.querySelector(".zls-session-report-btn"));

  // Open Intake Rules drawer -> configure institutional proxy prefix & verify Auto-Queue rocker
  st.frontierActiveDrawer = "rules";
  dom.zlsRoot.querySelector(".zls-session-picker-btn").click(); // open session ledger popover
  const renameInp = dom.zlsRoot.querySelector(".zls-session-rename-input");
  assert.ok(renameInp, "Session picker must open .zls-session-ledger-popover with inline rename input");
  renameInp.value = "Governance Snowball Wave";
  dom.zlsRoot.querySelector(".zls-session-rename-save-btn").click();
  assert.equal(st.activeSessionLedger.name, "Governance Snowball Wave");

  const proxyDrawerInput = dom.zlsRoot.querySelector(".zls-intake-proxy-input");
  assert.ok(proxyDrawerInput, "Intake Rules drawer must render .zls-intake-proxy-input");
  proxyDrawerInput.value = "https://ezproxy.uni.edu/login?url=";
  proxyDrawerInput.dispatch("change");
  assert.equal(st.institutionalProxyPrefix, "https://ezproxy.uni.edu/login?url=");
  assert.equal(prefsMap.get("institutionalProxyPrefix"), "https://ezproxy.uni.edu/login?url=");

  // Run an OpenAlex query -> records trail event & renders per-card Follow-Up, Proxy (only on paywalled), and Skip controls
  const searchDrawerBtn = dom.zlsRoot.querySelectorAll("button").find((b) => b.textContent.includes("Search & Snowball"));
  if (searchDrawerBtn) searchDrawerBtn.click();
  st.frontierActiveDrawer = "search";
  // Trigger search via query input + Search OpenAlex button
  dom.zlsRoot.querySelector(".zls-followup-pill-btn").click(); // opens modal
  dom.zlsRoot.querySelector("#zls-followup-modal-backdrop").__aaClose(); // closes modal and re-renders
  const qInp = dom.zlsRoot.querySelectorAll("input").find((i) => String(i.getAttribute("placeholder") || "").includes("Topic"));
  assert.ok(qInp);
  qInp.value = "institutional governance";
  qInp.dispatch("input");
  const fetchBtn = dom.zlsRoot.querySelectorAll("button").find((b) => b.textContent.includes("Search OpenAlex"));
  assert.ok(fetchBtn);
  await Promise.all(fetchBtn.click());
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(st.activeSessionLedger.trail.length, 1, "OpenAlex lookup must record trail event in activeSessionLedger");
  assert.equal(st.activeSessionLedger.trail[0].kind, "openalex-search");
  assert.equal(st.frontierResults.length, 2);

  // Paywalled card gets [🏛️ Proxy | ⧉], OA PDF card does NOT
  const proxyCardBtns = dom.zlsRoot.querySelectorAll(".zls-card-proxy-btn");
  assert.equal(proxyCardBtns.length, 1, "Only the paywalled (!oaPdfUrl) card should display .zls-card-proxy-btn");
  assert.equal(dom.zlsRoot.querySelectorAll(".zls-card-followup-btn").length, 2);
  assert.equal(dom.zlsRoot.querySelectorAll(".zls-card-skip-btn").length, 2);

  // Import paywalled card -> records session import (0 PDF · 1 Meta) AND auto-queues missing PDF in followUpQueue!
  const cards = dom.zlsRoot.querySelectorAll(".zls-frontier-card");
  assert.equal(cards.length, 2);
  const firstImportBtn = cards[0].querySelector(".is-import-violet");
  assert.ok(firstImportBtn);
  await Promise.all(firstImportBtn.click());
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(st.activeSessionLedger.imports.length, 1);
  assert.equal(st.activeSessionLedger.imports[0].hasFullTextPdf, false);
  assert.equal(st.followUpQueue.length, 1, "autoQueueMissingPdfImports must auto-queue metadata-only import");
  assert.equal(st.followUpQueue[0].autoQueuedFromImport, true);
  assert.ok(dom.zlsRoot.querySelector(".zls-session-tally-pill").textContent.includes("1 Imported"));
  assert.ok(dom.zlsRoot.querySelector(".zls-session-tally-pill").textContent.includes("· 0 PDF · 1 Meta"));
  assert.ok(dom.zlsRoot.querySelector(".zls-session-led"), "Cockpit strip must render 6x6px glowing .zls-session-led");
  assert.ok(dom.zlsRoot.querySelector(".zls-routing-session-stack"), "IMPORT TO and SESSION strips must be stacked siblings");

  // Undo untouched import -> removes import from session ledger AND removes untouched autoQueuedFromImport item!
  const undoBtn = dom.zlsRoot.querySelector(".zls-imported-undo-btn");
  assert.ok(undoBtn);
  await Promise.all(undoBtn.click());
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(st.activeSessionLedger.imports.length, 0, "Undo must remove record from activeSessionLedger.imports");
  assert.equal(st.followUpQueue.length, 0, "Undo must remove untouched autoQueuedFromImport item from followUpQueue");

  // Manually queue paywalled card via 📌 + Follow-Up -> latches to ● ✓ Queued (Needs PDF) ▾
  const manualFuBtn = dom.zlsRoot.querySelectorAll(".zls-card-followup-btn")[0];
  manualFuBtn.click();
  assert.equal(st.followUpQueue.length, 1);
  assert.ok(
    dom.zlsRoot.querySelectorAll(".zls-card-followup-btn")[0].textContent.includes("● ✓ Queued (Needs PDF)"),
    "Card button must latch to ● ✓ Queued (<ShortReason>) ▾"
  );

  // Simulate PDF arriving in Zotero library ($0.00 reconciliation) & open Follow-Up Queue Modal
  cachedAuditItems = [
    {
      itemID: 801,
      key: "KEY801",
      citekey: "ostrom2024",
      doi: "10.1000/paywalled.2024",
      title: "Paywalled monograph on institutional governance",
      year: "2024",
      hasPdf: true,
    },
  ];
  dom.zlsRoot.querySelector(".zls-followup-pill-btn").click();
  const modal = dom.doc.getElementById("zls-followup-modal-backdrop");
  assert.ok(modal, "Clicking 📌 K Follow-Up pill must mount #zls-followup-modal-backdrop");
  assert.ok(modal.querySelector(".zls-followup-shield-svg"), "Follow-Up modal must render L0 SENTINEL Emerald Shield SVG");
  assert.ok(modal.querySelector(".zls-followup-console-deck"), "Follow-Up modal must render recessed Avionics Control Console Deck");
  assert.equal(modal.querySelector(".zls-followup-proxy-status-badge").textContent, "● PROXY ARMED");
  assert.ok(modal.querySelector(".zls-followup-section-divider-lbl").textContent.includes("QUEUED LITERATURE · 1 SHOWN"));
  assert.ok(modal.querySelector(".zls-followup-card").getAttribute("data-fu-reason"), "Card must carry data-fu-reason");
  assert.ok(modal.querySelector(".zls-followup-cat-corner-pill"), "Card must render category corner pill");
  assert.ok(modal.querySelector(".zls-followup-arrived-badge"), "Modal must reconcile with Zotero library and display ✓ PDF Now in Library");
  const resolveAllBtn = modal.querySelector(".zls-followup-resolve-arrived-btn");
  assert.ok(resolveAllBtn && resolveAllBtn.textContent.includes("✓ Resolve All With PDF (1)"));
  assert.equal(modal.querySelectorAll(".zls-followup-filter-pill").length, 6, "Modal must render all 6 filter pills");

  // Click popout ⧉ for Library Proxy inside modal -> opens Sentinel Article Browser with proxied DOI URL
  const popoutFallback = modal.querySelector(".zls-popout-fallback-btn");
  assert.ok(popoutFallback);
  popoutFallback.click();
  assert.equal(articleBrowserCalls.length >= 1, true);
  assert.ok(articleBrowserCalls[0].url.startsWith("https://ezproxy.uni.edu/login?url="));

  // Click ✓ Resolve All With PDF -> marks entry resolved
  resolveAllBtn.click();
  assert.equal(st.followUpQueue[0].resolved, true);
  modal.__aaClose();

  // Skip filtering: click ✕ Skip on card 1 -> choose "out-of-scope" -> card hides & Hide Skipped (1) rocker appears
  const skipBtn = dom.zlsRoot.querySelectorAll(".zls-card-skip-btn")[0];
  skipBtn.click();
  const outOfScopeOpt = dom.zlsRoot.querySelector('[data-skip-reason="out-of-scope"]');
  assert.ok(outOfScopeOpt, "✕ Skip must open SKIP_REASON_SPECS popover");
  outOfScopeOpt.click();
  assert.equal(st.skippedWorks.length, 1);
  assert.equal(dom.zlsRoot.querySelectorAll(".zls-frontier-card").length, 1, "Skipped work must be hidden when hideSkippedWorks === true");
  const hideSkippedRocker = dom.zlsRoot.querySelectorAll("button").find((b) => b.textContent.includes("Hide Skipped (1)"));
  assert.ok(hideSkippedRocker, "Cockpit strip must show Hide Skipped (1) rocker when skippedWorks.length > 0");
  hideSkippedRocker.click();
  assert.equal(st.hideSkippedWorks, false);
  assert.equal(dom.zlsRoot.querySelectorAll(".zls-frontier-card").length, 2, "Toggling Hide Skipped OFF must reveal skipped card");
  assert.ok(dom.zlsRoot.querySelector(".zls-frontier-card.is-skipped-work"));

  // Session Report popover exposes all 6 actions (including PRISMA 2020 Flow Diagram) & cockpit strip renders 📊 PRISMA; + Start New Session archives current session & allows switching back
  assert.ok(dom.zlsRoot.querySelector(".zls-session-prisma-btn"), "Cockpit strip must render compact 📊 PRISMA button");
  dom.zlsRoot.querySelector(".zls-session-report-btn").click();
  const repPop = dom.zlsRoot.querySelector(".zls-session-report-popover");
  assert.ok(repPop);
  assert.equal(repPop.querySelectorAll(".zls-avio-opt").length, 6, "Session Report popover must render all 6 report/export options including PRISMA 2020 Flow Diagram");
  assert.ok(repPop.querySelector(".zls-report-opt-prisma-diagram"));

  dom.zlsRoot.querySelector(".zls-session-picker-btn").click();
  dom.zlsRoot.querySelector(".zls-session-new-btn").click();
  assert.equal(st.archivedSessionLedgers.length, 1, "+ Start New Session must archive active session with trail activity");
  assert.equal(st.archivedSessionLedgers[0].name, "Governance Snowball Wave");

  // Switch back to archived session
  dom.zlsRoot.querySelector(".zls-session-picker-btn").click();
  const archOpt = dom.zlsRoot.querySelector(".zls-session-archive-opt");
  assert.ok(archOpt);
  archOpt.click();
  assert.equal(st.activeSessionLedger.name, "Governance Snowball Wave");
});

test("Wave SF3 (SS1 & SS2): Zotero Item-Pane Emerald Shield Launcher, Enriched Discovery Session & Follow-Up Strip, Item-Level Queue/Proxy & Sibling Public API", async () => {
  const dom = createSentinelSessionTestDom("dark");
  const prefsMap = new Map([["institutionalProxyPrefix", "https://ezproxy.uni.edu/login?url="]]);
  const openedWindows = [];
  const openedBrowserUrls = [];
  const batchCalls = [];
  let itemPaneSpec = null;

  const noPdfItem = {
    id: 610,
    key: "NOPDF610",
    libraryID: 1,
    itemType: "journalArticle",
    deleted: false,
    isRegularItem: () => true,
    isAttachment: () => false,
    getAttachments: () => [],
    getNotes: () => [],
    getTags: () => [],
    getCreators: () => [{ firstName: "Elinor", lastName: "Ostrom", creatorType: "author" }],
    getField(f) {
      if (f === "title") return "Polycentric systems for collective governance";
      if (f === "date") return "2010";
      if (f === "DOI") return "10.1000/ostrom.2010";
      if (f === "publicationTitle") return "Global Environmental Change";
      if (f === "extra") return "Citation Key: ostrom2010";
      return "";
    },
  };

  const mainWin = {
    document: dom.doc,
    Zotero: null,
    MozXULElement: { insertFTLIfNeeded() {} },
    openDialog(url, name, _feat, opts) {
      if (String(url).includes("article-browser.xhtml")) {
        openedBrowserUrls.push(opts);
      } else {
        openedWindows.push({ url, name, opts });
      }
      return {};
    },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
  };
  dom.doc.defaultView = mainWin;

  const zoteroMock = {
    Item: function (t) {
      this.itemType = t;
      this.id = 950;
      this.key = "NOTE950";
      this.setNote = () => {};
      this.addTag = () => {};
      this.saveTx = async () => 950;
    },
    Libraries: {
      userLibraryID: 1,
      get: () => ({ libraryID: 1, name: "My Library", editable: true, libraryType: "user" }),
      getAll: () => [{ libraryID: 1, name: "My Library", editable: true, libraryType: "user" }],
    },
    Prefs: {
      get: (k) => {
        const shortK = String(k).replace("extensions.zotero.library-sentinel.", "");
        return prefsMap.get(shortK);
      },
      set: (k, v) => {
        const shortK = String(k).replace("extensions.zotero.library-sentinel.", "");
        prefsMap.set(shortK, v);
      },
    },
    Items: {
      get: (id) => (Number(id) === 610 ? noPdfItem : null),
      getAsync: async (id) => (Number(id) === 610 ? noPdfItem : null),
      getAll: async () => [noPdfItem],
    },
    MenuManager: { registerMenu: (s) => s.menuID, unregisterMenu() {} },
    ItemPaneManager: {
      registerSection(spec) { itemPaneSpec = spec; return spec.paneID; },
      unregisterSection() {},
    },
    TaxonomyTriage: {
      api: {
        resolveTargetPDFs: async (items) => items.map((it) => ({ item: it, pdfId: 1610 })),
        openBatchDialog: async (opts) => { batchCalls.push(opts); },
      },
    },
    getMainWindows: () => [mainWin],
    getMainWindow: () => mainWin,
    getActiveZoteroPane: () => ({
      getSelectedItems: () => [noPdfItem],
      selectItem: async () => {},
      selectItems: async () => {},
    }),
  };
  mainWin.Zotero = zoteroMock;

  const hostSrc = fs.readFileSync(path.join(__dirname, "../addon/content/zotero-sentinel.js"), "utf8");
  vm.runInNewContext(hostSrc, {
    window: mainWin,
    document: dom.doc,
    Zotero: zoteroMock,
    Services: { wm: { getMostRecentWindow: () => null, getEnumerator: () => ({ hasMoreElements: () => false }) } },
    LibrarySentinelCore: sentinelCore,
    rootURI: "chrome://library-sentinel/",
    addonID: "zotero-library-sentinel@asstrole",
    addonVersion: "1.3.15",
    console,
    Promise,
    Map,
    Set,
    setTimeout,
    clearTimeout,
  });

  const sentinel = zoteroMock.LibrarySentinel;
  await sentinel.hooks.onStartup();

  // Seed persisted session with 1 active import & test sibling public API methods
  let seededLedger = sentinelCore.createSentinelSessionLedger({ name: "Polycentric Review Session" });
  seededLedger = sentinelCore.recordSessionImportEvent(
    seededLedger,
    { title: "Polycentric systems for collective governance", doi: "10.1000/ostrom.2010", year: "2010" },
    { itemID: 610, itemKey: "NOPDF610", citekey: "ostrom2010", hasFullTextPdf: false }
  ).ledger;
  await sentinel.writePersistedSentinelSession({
    schema: sentinelCore.SENTINEL_SESSION_SCHEMA,
    updatedAtISO: "2027-01-02T15:00:00.000Z",
    working: sentinelCore.serializeSentinelWorkingSession({
      activeSessionLedger: seededLedger,
      followUpQueue: [],
      skippedWorks: [{ skipId: "s1", title: "Skipped item", reason: "out-of-scope" }],
      institutionalProxyPrefix: "https://ezproxy.uni.edu/login?url=",
    }),
    snapshots: [],
  });

  const qRes = await sentinel.queueFollowUpItem({
    title: "Queued Book Chapter",
    authorsLabel: "North, D.",
    year: "1990",
    isbn: "9780521397346",
    itemType: "book",
  });
  assert.equal(qRes.ok, true);
  assert.equal(qRes.added, true);

  const summary = sentinel.getSessionSummary();
  assert.equal(summary.sessionName, "Polycentric Review Session");
  assert.equal(summary.importedCount, 1);
  assert.equal(summary.followUpCount, 1);
  assert.equal(summary.unresolvedFollowUpCount, 1);
  assert.equal(summary.skippedCount, 1);

  sentinel.openFollowUpQueue(mainWin);
  assert.equal(openedWindows.length, 1);
  assert.equal(openedWindows[0].opts.openFollowUpModal, true);

  const triActiveRes = await sentinel.triageActiveSession();
  assert.deepEqual(JSON.parse(JSON.stringify(triActiveRes)), { ok: true, launchedBatch: true, count: 1 });
  assert.equal(batchCalls.length, 1);

  // Render Zotero Item-Pane card -> verify SS1 (.zls-pane-foot-dock + .zls-pane-shield-launch-btn) & SS2
  const paneHost = dom.makeEl("div", dom.doc);
  paneHost.setAttribute("id", "zls-pane-content");
  dom.doc.body.appendChild(paneHost);
  itemPaneSpec.onRender({ doc: dom.doc, body: paneHost, item: noPdfItem });

  // SS1: Bottom-right 36x36 Emerald Shield Full-App Launcher
  const footDock = paneHost.querySelector(".zls-pane-foot-dock");
  assert.ok(footDock, "Item-Pane must wrap bottom actions and shield launcher in .zls-pane-foot-dock");
  const shieldBtn = footDock.querySelector(".zls-pane-shield-launch-btn");
  assert.ok(shieldBtn, "Item-Pane footer dock must park .zls-pane-shield-launch-btn in bottom-right corner");
  assert.equal(
    shieldBtn.getAttribute("title"),
    "Open Full Library Sentinel App (Literature Discovery, Citation Chaser & Hygiene)"
  );
  assert.ok(shieldBtn.querySelector(".zls-pane-shield-svg"), "Emerald shield launcher must mount DOM/SVG .zls-pane-shield-svg");
  const prevWinCount = openedWindows.length;
  shieldBtn.click();
  assert.equal(openedWindows.length, prevWinCount + 1, "Clicking Emerald Shield launcher must open full Library Sentinel window");

  // SS2: Enriched DISCOVERY SESSION & SNAPSHOTS strip
  const sessStrip = paneHost.querySelector(".zls-pane-session-strip");
  assert.ok(sessStrip, "Item-Pane must show .zls-pane-session-strip when session imports or follow-ups exist");
  assert.ok(sessStrip.querySelector(".zls-pane-session-name").textContent.includes("● Polycentric Review Session"));
  assert.equal(sessStrip.querySelector(".zls-pane-session-imp").textContent, "+1 imported");
  assert.equal(sessStrip.querySelector(".zls-pane-fu-pill").textContent, "📌 1 Follow-Up");
  assert.ok(sessStrip.querySelector(".zls-pane-report-micro-btn"));
  assert.equal(sessStrip.querySelector(".zls-pane-triage-micro-btn").textContent, "▶ Triage (1)");

  // SS2: Item-level 2-way latched 📌 + Follow-Up <-> ● ✓ Queued + 🏛️ Proxy ⧉
  const itemFuBtn = paneHost.querySelector(".zls-pane-item-fu-btn");
  const itemProxyBtn = paneHost.querySelector(".zls-pane-item-proxy-btn");
  assert.ok(itemFuBtn && itemFuBtn.textContent === "📌 + Follow-Up");
  assert.ok(itemProxyBtn && itemProxyBtn.textContent === "🏛️ Proxy ⧉");

  itemProxyBtn.click();
  assert.equal(openedBrowserUrls.length, 1);
  assert.ok(openedBrowserUrls[0].url.startsWith("https://ezproxy.uni.edu/login?url="));

  await Promise.all(itemFuBtn.click());
  assert.equal(paneHost.querySelector(".zls-pane-item-fu-btn").textContent, "● ✓ Queued");
  assert.equal(sentinel.getSessionSummary().unresolvedFollowUpCount, 2);

  await Promise.all(paneHost.querySelector(".zls-pane-item-fu-btn").click());
  assert.equal(paneHost.querySelector(".zls-pane-item-fu-btn").textContent, "📌 + Follow-Up");
  assert.equal(sentinel.getSessionSummary().unresolvedFollowUpCount, 1);

  // Wave 04 & Wave 2/3 Verification: ?rev=29 cache bust & zero <?xml across sentinel-window.xhtml, dual-pdf-window.xhtml & article-browser.xhtml
  const sentXhtml = fs.readFileSync(path.join(__dirname, "../addon/content/sentinel-window.xhtml"), "utf8");
  const dualXhtml = fs.readFileSync(path.join(__dirname, "../addon/content/dual-pdf-window.xhtml"), "utf8");
  const abXhtml = fs.readFileSync(path.join(__dirname, "../addon/content/article-browser.xhtml"), "utf8");
  assert.equal(/<\?xml/i.test(sentXhtml), false, "sentinel-window.xhtml must have 0 <?xml prolog");
  assert.equal(/<\?xml/i.test(dualXhtml), false, "dual-pdf-window.xhtml must have 0 <?xml prolog");
  assert.equal(/<\?xml/i.test(abXhtml), false, "article-browser.xhtml must have 0 <?xml prolog");
  assert.ok(sentXhtml.includes("sentinel-window.css?rev=29"));
  assert.ok(sentXhtml.includes("sentinel-core.js?rev=29"));
  assert.ok(sentXhtml.includes("sentinel-window.js?rev=29"));
  assert.ok(dualXhtml.includes("sentinel-window.css?rev=29"));
  assert.ok(dualXhtml.includes("pipeline-guide-zotero.css?rev=23"));
  assert.ok(dualXhtml.includes("dual-pdf-window.js?rev=29"));
  assert.ok(abXhtml.includes("sentinel-window.css?rev=26"));
  assert.ok(abXhtml.includes("article-browser.js?rev=2"));

  // Verify external chaserText passed via applyArgs records "paste-chaser" in activeSessionLedger.trail
  const chaserDom = createSentinelSessionTestDom("dark");
  const chaserWin = {
    arguments: [{ tab: "chaser", chaserText: "1. Sweller, J. (1988). Cognitive load during problem solving. https://doi.org/10.1207/s15516709cog1202_4", citingTitle: "Cognitive Load Anchor" }],
    LibrarySentinelCore: sentinelCore,
    Zotero: zoteroMock,
    opener: { Zotero: zoteroMock },
    innerWidth: 1020,
    innerHeight: 680,
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../addon/content/sentinel-window.js"), "utf8"), {
    window: chaserWin,
    document: chaserDom.doc,
    Zotero: zoteroMock,
    console,
    Promise,
    Map,
    Set,
    setTimeout,
    clearTimeout,
    queueMicrotask,
  });
  chaserWin.LibrarySentinelUI.init();
  await new Promise((r) => setTimeout(r, 25));
  const chaserSt = chaserWin.LibrarySentinelUI._getStateForTest();
  assert.ok(
    chaserSt.activeSessionLedger.trail.some((t) => t.kind === "paste-chaser" && t.resultCount === 1),
    "External chaserText handoff must record paste-chaser event in activeSessionLedger.trail"
  );

  // Verify article-browser.js mounts 2-way latched 📌 + Follow-Up and rejects non-HTTP schemes on Enter
  const abDom = createSentinelSessionTestDom("dark");
  const abRoot = abDom.makeEl("div", abDom.doc);
  abRoot.setAttribute("id", "zls-browser-root");
  const abBar = abDom.makeEl("div", abDom.doc);
  abBar.setAttribute("id", "zls-browser-bar");
  abRoot.appendChild(abBar);
  const abFrame = abDom.makeEl("browser", abDom.doc);
  abFrame.setAttribute("id", "zls-article-browser-frame");
  abDom.doc.body.appendChild(abRoot);
  abDom.doc.body.appendChild(abFrame);
  const abWin = {
    arguments: [{ url: "https://doi.org/10.1000/browser2025", title: "Browser Queued Paper", work: { title: "Browser Queued Paper", doi: "10.1000/browser2025" } }],
    Zotero: zoteroMock,
    opener: { Zotero: zoteroMock },
    matchMedia: () => ({ matches: false }),
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../addon/content/article-browser.js"), "utf8"), {
    window: abWin,
    document: abDom.doc,
    Zotero: zoteroMock,
    URL,
    console,
    Promise,
  });
  abWin.SentinelArticleBrowserUI.init();
  const abFuBtn = abBar.querySelector(".zls-article-browser-followup-btn");
  assert.ok(abFuBtn && abFuBtn.textContent === "📌 + Follow-Up");
  await Promise.all(abFuBtn.click());
  assert.ok(abFuBtn.textContent.includes("● ✓ Queued"));
  const abUrlInp = abBar.querySelector(".zls-article-browser-url");
  abUrlInp.value = "javascript:alert(1)";
  abUrlInp.dispatch("keydown", { key: "Enter", preventDefault() {} });
  assert.equal(abFrame.getAttribute("src"), "https://doi.org/10.1000/browser2025", "Explicit javascript: scheme must be rejected");
});

test("Phase 2 Squad B [I-1, I-9, B-3, B-4, B-6]: SuiteRegistry getChronicleLevelReport L0 PRISMA summary, /aporia-atelier/sentinel-sync loopback/CSRF guards, session+UV union sync, relink-attachments, merge/purge tags & ocrmypdf in-place", async () => {
  const virtualFs = new Map([
    ["/zot-prof/aporia-uv-lens.json", JSON.stringify({
      schema: "aporia-uv-lens-v1",
      uvEnabled: true,
      channelColors: { query: "teal" },
      dimStrength: "balanced",
      customTerms: ["polycentricity"],
      updatedAtISO: "2027-01-01T10:00:00.000Z",
    })],
    ["/new-vault/pdfs/ostrom1990.pdf", "%PDF-1.4 real pdf"],
    ["/zot-storage/SCAN0001/scanned.pdf", "%PDF-1.4 scanned image pdf"],
  ]);
  const indexedAttachmentIds = [];
  const execCalls = [];
  let ocrmypdfInstalled = false;
  let notifiedSyncPayload = null;

  const ioMock = {
    async exists(p) {
      if (p === "/usr/bin/ocrmypdf") return ocrmypdfInstalled;
      return virtualFs.has(String(p));
    },
    async readUTF8(p) {
      if (!virtualFs.has(String(p))) throw new Error("ENOENT: " + p);
      return String(virtualFs.get(String(p)));
    },
    async writeUTF8(p, content) {
      virtualFs.set(String(p), String(content));
    },
    async copy(src, dst) {
      virtualFs.set(String(dst), virtualFs.get(String(src)) || "");
    },
    async move(src, dst) {
      virtualFs.set(String(dst), virtualFs.get(String(src)) || "");
      virtualFs.delete(String(src));
    },
    async remove(p) {
      virtualFs.delete(String(p));
    },
  };

  const brokenAtt = {
    id: 701,
    key: "ATTBRK01",
    libraryID: 1,
    parentID: 700,
    deleted: false,
    attachmentLinkMode: 2,
    attachmentFilename: "ostrom1990.pdf",
    attachmentContentType: "application/pdf",
    attachmentPath: "/old-mac/pdfs/ostrom1990.pdf",
    isAttachment: () => true,
    isPDFAttachment: () => true,
    isLinkedFileAttachment: () => true,
    getFilePathAsync: async () => "/old-mac/pdfs/ostrom1990.pdf",
    async saveTx() { this._saved = (this._saved || 0) + 1; },
  };

  const scannedAtt = {
    id: 702,
    key: "ATTSCN02",
    libraryID: 1,
    parentID: 700,
    deleted: false,
    attachmentLinkMode: 0,
    attachmentFilename: "scanned.pdf",
    attachmentContentType: "application/pdf",
    isAttachment: () => true,
    isPDFAttachment: () => true,
    isImportedAttachment: () => true,
    isLinkedFileAttachment: () => false,
    getFilePathAsync: async () => "/zot-storage/SCAN0001/scanned.pdf",
    async saveTx() { this._saved = (this._saved || 0) + 1; },
  };

  const tagState = [
    { tag: "#CaseStudies", type: 0 },
    { tag: "#case-study", type: 0 },
    { tag: "Humans", type: 1 },
    { tag: "Female", type: 1 },
    { tag: "KeepManual", type: 0 },
  ];
  const parentItem = {
    id: 700,
    key: "PAR00700",
    libraryID: 1,
    itemType: "journalArticle",
    deleted: false,
    isRegularItem: () => true,
    getField(f) {
      if (f === "title") return "Governing the commons";
      if (f === "date") return "1990";
      if (f === "DOI") return "10.1017/cbo9780511807763";
      if (f === "extra") return "Citation Key: ostrom1990";
      return "";
    },
    getCreators: () => [{ firstName: "Elinor", lastName: "Ostrom", creatorType: "author" }],
    getTags: () => tagState.map((t) => Object.assign({}, t)),
    removeTag(tg) {
      for (let i = tagState.length - 1; i >= 0; i--) {
        if (tagState[i].tag === tg) tagState.splice(i, 1);
      }
    },
    addTag(tg, tp = 0) {
      if (!tagState.some((x) => x.tag === tg)) tagState.push({ tag: tg, type: tp });
    },
    getAttachments: () => [701, 702],
    async saveTx() { this._saved = (this._saved || 0) + 1; },
  };

  const itemMap = new Map([
    [700, parentItem],
    [701, brokenAtt],
    [702, scannedAtt],
  ]);
  const keyMap = new Map([
    ["PAR00700", parentItem],
    ["ATTBRK01", brokenAtt],
    ["ATTSCN02", scannedAtt],
  ]);

  let registeredSuiteSpec = null;
  let openedSentinelOpts = null;
  const prefs = new Map();
  const zoteroMock = {
    Profile: { dir: "/zot-prof" },
    Server: { Endpoints: {} },
    Attachments: { LINK_MODE_LINKED_FILE: 2 },
    Libraries: {
      userLibraryID: 1,
      get: () => ({ libraryID: 1, name: "My Library", editable: true, libraryType: "user" }),
    },
    Prefs: {
      get: (k) => prefs.get(k),
      set: (k, v) => prefs.set(k, v),
    },
    Items: {
      get: (id) => itemMap.get(Number(id)) || null,
      getAsync: async (ids) => (Array.isArray(ids) ? ids.map((i) => itemMap.get(Number(i))).filter(Boolean) : (itemMap.get(Number(ids)) || null)),
      getByLibraryAndKeyAsync: async (_lib, k) => keyMap.get(String(k)) || null,
      getAll: async () => [parentItem],
    },
    Fulltext: {
      getPages: async (attId) => (Number(attId) === 702 ? { total: 14, indexed: 14 } : null),
      getIndexedChars: async (attId) => (Number(attId) === 702 ? 4 : null),
      indexItems: async (ids) => { indexedAttachmentIds.push(...ids); },
    },
    Utilities: {
      Internal: {
        async exec(bin, args) {
          execCalls.push({ bin, args });
          // Simulate ocrmypdf writing the OCR'd output file
          const outPath = args[args.length - 1];
          virtualFs.set(outPath, "%PDF-1.4 OCR searchable layer");
        },
      },
    },
    ResearcherSuiteRegistry: {
      isMenuConsolidated: () => true,
      registerPlugin(spec) {
        registeredSuiteSpec = spec;
        return spec;
      },
      unregisterPlugin() {},
    },
    getMainWindows: () => [],
    getMainWindow: () => ({
      openDialog(_url, _name, _feat, opts) {
        openedSentinelOpts = opts;
        openSentinelWinStub.closed = false;
        return openSentinelWinStub;
      },
    }),
  };

  const openSentinelWinStub = {
    closed: false,
    focus() {},
    LibrarySentinelUI: {
      syncExternalSentinelSync(merged) {
        notifiedSyncPayload = merged;
      },
    },
  };

  const hostSrc = fs.readFileSync(path.join(__dirname, "../addon/content/zotero-sentinel.js"), "utf8");
  vm.runInNewContext(hostSrc, {
    Zotero: zoteroMock,
    IOUtils: ioMock,
    PathUtils: { join: (...parts) => parts.join("/").replace(/\/+/g, "/"), toFileURI: (p) => "file://" + p },
    Services: {
      wm: {
        getMostRecentWindow: (t) => (t === "zls-sentinel-window" ? openSentinelWinStub : null),
        getEnumerator: () => ({ hasMoreElements: () => false }),
      },
    },
    LibrarySentinelCore: sentinelCore,
    TextEncoder,
    rootURI: "chrome://library-sentinel/",
    addonID: "zotero-library-sentinel@asstrole",
    addonVersion: "1.3.15",
    console,
    Promise,
    Map,
    Set,
  });

  const sentinel = zoteroMock.LibrarySentinel;
  await sentinel.hooks.onStartup();

  // 1. Audit populates brokenLinkedAttachments (IOUtils.exists=false), scannedPdfItems (Fulltext 14p / 4 chars), fuzzyTagClusters & publisherAutoTags
  const report = await sentinel.auditLibrary();
  assert.equal(report.brokenLinkedAttachments.length, 1);
  assert.equal(report.brokenLinkedAttachments[0].attachmentKey, "ATTBRK01");
  assert.equal(report.scannedPdfItems.length, 1);
  assert.equal(report.scannedPdfItems[0].attachmentKey, "ATTSCN02");
  assert.equal(report.fuzzyTagClusters.length, 1);
  assert.equal(report.publisherAutoTags.length, 2);

  // 2. [I-1] getChronicleLevelReport() on ResearcherSuiteRegistry returns synchronous L0 PRISMA + hygiene report
  assert.ok(registeredSuiteSpec && typeof registeredSuiteSpec.getChronicleLevelReport === "function");
  let ledger = sentinelCore.createSentinelSessionLedger({ name: "PRISMA Wave", studyName: "Commons Study" });
  ledger = sentinelCore.recordSessionTrailEvent(ledger, {
    kind: "openalex-search",
    label: "polycentric governance",
    items: [{ doi: "10.1000/a", title: "Work A" }, { doi: "10.1000/b", title: "Work B" }],
    resultCount: 2,
  });
  ledger = sentinelCore.recordSessionImportEvent(
    ledger,
    { doi: "10.1000/a", title: "Work A" },
    { itemID: 700, itemKey: "PAR00700", hasFullTextPdf: true }
  ).ledger;
  await sentinel.writePersistedSentinelSession({
    schema: sentinelCore.SENTINEL_SESSION_SCHEMA,
    updatedAtISO: "2027-01-02T16:00:00.000Z",
    working: sentinelCore.serializeSentinelWorkingSession({
      activeSessionLedger: ledger,
      followUpQueue: [{ queueId: "q1", title: "Pending ILL Book", reason: "book-ill", resolved: false }],
      skippedWorks: [{ skipId: "sk1", doi: "10.1000/b", title: "Work B", reason: "out-of-scope" }],
    }),
    snapshots: [],
  });

  const chronRep = registeredSuiteSpec.getChronicleLevelReport();
  assert.equal(typeof chronRep.then, "undefined", "getChronicleLevelReport must be synchronous");
  assert.equal(chronRep.hasRun, true);
  assert.match(chronRep.headline, /screened/);
  assert.match(chronRep.headline, /Hygiene/);
  assert.equal(chronRep.metrics.recordsScreened, 2);
  assert.equal(chronRep.metrics.recordsExcluded, 1);
  assert.equal(chronRep.metrics.importedWithPdf, 1);
  assert.equal(chronRep.metrics.brokenLinkCount, 1);
  assert.equal(chronRep.metrics.scannedPdfCount, 1);

  // Also verify openPrismaFlowDiagram() passes openPrismaModal: true
  openSentinelWinStub.closed = true;
  sentinel.openPrismaFlowDiagram();
  assert.ok(openedSentinelOpts && openedSentinelOpts.openPrismaModal === true);
  openSentinelWinStub.closed = false;

  // 3. [I-9] /aporia-atelier/sentinel-sync Loopback & CSRF Guards
  const EpCtor = zoteroMock.Server.Endpoints["/aporia-atelier/sentinel-sync"];
  assert.equal(typeof EpCtor, "function", "Must register /aporia-atelier/sentinel-sync endpoint");
  const ep = new EpCtor();

  const [badHostCode] = await ep.init({
    method: "POST",
    headers: { host: "evil.example.com:23119", "zotero-allowed-request": "1" },
    data: "{}",
  });
  assert.equal(badHostCode, 403, "Non-loopback Host header must return 403");

  const [badOriginCode] = await ep.init({
    method: "POST",
    headers: { host: "127.0.0.1:23119", origin: "https://evil.example.com", "zotero-allowed-request": "1" },
    data: "{}",
  });
  assert.equal(badOriginCode, 403, "External Origin header must return 403");

  const [noCsrfCode] = await ep.init({
    method: "POST",
    headers: { host: "127.0.0.1:23119", origin: "app://obsidian.md" },
    data: "{}",
  });
  assert.equal(noCsrfCode, 403, "Missing Zotero-Allowed-Request header must return 403");

  // Valid sentinel-session-sync merges local + Obsidian payload & persists aporia-uv-lens.json + notifies open window
  const [syncCode, , syncBody] = await ep.init({
    method: "POST",
    headers: { host: "127.0.0.1:23119", origin: "app://obsidian.md", "zotero-allowed-request": "1" },
    data: JSON.stringify({
      action: "sentinel-session-sync",
      payload: {
        followUpQueue: [{ queueId: "q_obs", doi: "10.1000/obs1", title: "Obsidian Queued Work", reason: "needs-pdf" }],
        skippedWorks: [{ skipId: "sk_obs", doi: "10.1000/obs2", title: "Obsidian Skipped Work", reason: "wrong-method" }],
        institutionalProxyPrefix: "https://proxy.uni.edu/login?url=",
        proxyUpdatedAtISO: "2027-01-02T18:00:00.000Z",
        uvUpdatedAtISO: "2027-01-02T18:00:00.000Z",
        uvChannelColors: { study: "amber" },
        uvCustomTerms: ["institutional grammar"],
      },
    }),
  });
  assert.equal(syncCode, 200);
  const syncJson = JSON.parse(syncBody);
  assert.equal(syncJson.ok, true);
  assert.equal(syncJson.merged.followUpQueue.length, 2);
  assert.equal(syncJson.merged.skippedWorks.length, 2);
  assert.equal(syncJson.merged.institutionalProxyPrefix, "https://proxy.uni.edu/login?url=");
  assert.ok(syncJson.merged.uvCustomTerms.includes("polycentricity"));
  assert.ok(syncJson.merged.uvCustomTerms.includes("institutional grammar"));
  assert.ok(notifiedSyncPayload && notifiedSyncPayload.followUpQueue.length === 2, "Open sentinel window must be notified");
  const savedUvOnDisk = JSON.parse(virtualFs.get("/zot-prof/aporia-uv-lens.json"));
  assert.equal(savedUvOnDisk.channelColors.study, "amber");

  // 4. [B-3] action: "relink-attachments" rejects '..' traversal, skips missing on disk, and relinks verified path
  const [relinkCode, , relinkBody] = await ep.init({
    method: "POST",
    headers: { host: "localhost:23119", "zotero-allowed-request": "1" },
    data: JSON.stringify({
      action: "relink-attachments",
      mappings: [
        { attachmentKey: "ATTBRK01", libraryID: 1, newPath: "/new-vault/../etc/passwd" },
        { attachmentKey: "ATTBRK01", libraryID: 1, newPath: "/new-vault/pdfs/missing.pdf" },
        { attachmentKey: "ATTBRK01", libraryID: 1, newPath: "/new-vault/pdfs/ostrom1990.pdf" },
      ],
    }),
  });
  assert.equal(relinkCode, 200);
  const relinkJson = JSON.parse(relinkBody);
  assert.equal(relinkJson.ok, true);
  assert.equal(relinkJson.rejectedUnsafePath, 1);
  assert.equal(relinkJson.skippedMissingOnDisk, 1);
  assert.equal(relinkJson.relinkedCount, 1);
  assert.equal(brokenAtt.attachmentPath, "/new-vault/pdfs/ostrom1990.pdf");

  // 5. [B-6] action: "merge-tags" & "purge-auto-tags" (preserves manual tags!)
  const [mergeCode, , mergeBody] = await ep.init({
    method: "POST",
    headers: { host: "localhost:23119", "zotero-allowed-request": "1" },
    data: JSON.stringify({
      action: "merge-tags",
      variants: ["#CaseStudies", "#case-study"],
      canonicalTag: "#case-study",
    }),
  });
  assert.equal(mergeCode, 200);
  assert.equal(JSON.parse(mergeBody).updatedItems, 1);

  const [purgeCode, , purgeBody] = await ep.init({
    method: "POST",
    headers: { host: "localhost:23119", "zotero-allowed-request": "1" },
    data: JSON.stringify({ action: "purge-auto-tags" }),
  });
  assert.equal(purgeCode, 200);
  const purgeJson = JSON.parse(purgeBody);
  assert.equal(purgeJson.updatedItems, 1);
  assert.equal(purgeJson.removedTagOccurrences, 2);
  assert.deepEqual(
    tagState.map((t) => t.tag).sort(),
    ["#case-study", "KeepManual"].sort(),
    "Auto-tags (type=1) purged while manual tags (type=0) remain untouched"
  );

  // 6. [B-4] action: "ocr-attachment-inplace" -> install guidance when missing, atomic backup + exec + fulltext re-index when installed
  const [ocrMissCode, , ocrMissBody] = await ep.init({
    method: "POST",
    headers: { host: "localhost:23119", "zotero-allowed-request": "1" },
    data: JSON.stringify({ action: "ocr-attachment-inplace", attachmentKey: "ATTSCN02", libraryID: 1 }),
  });
  assert.equal(ocrMissCode, 200);
  const ocrMissJson = JSON.parse(ocrMissBody);
  assert.equal(ocrMissJson.ok, false);
  assert.equal(ocrMissJson.missingBinary, true);
  assert.match(ocrMissJson.installHint, /ocrmypdf/);

  ocrmypdfInstalled = true;
  const [ocrOkCode, , ocrOkBody] = await ep.init({
    method: "POST",
    headers: { host: "localhost:23119", "zotero-allowed-request": "1" },
    data: JSON.stringify({ action: "ocr-attachment-inplace", attachmentKey: "ATTSCN02", libraryID: 1 }),
  });
  assert.equal(ocrOkCode, 200);
  const ocrOkJson = JSON.parse(ocrOkBody);
  assert.equal(ocrOkJson.ok, true);
  assert.equal(ocrOkJson.attachmentKey, "ATTSCN02", "Must preserve Zotero attachment itemKey");
  assert.equal(virtualFs.has("/zot-storage/SCAN0001/scanned.pdf.aporia-pre-ocr.bak"), true, "Must write .aporia-pre-ocr.bak backup");
  assert.equal(virtualFs.get("/zot-storage/SCAN0001/scanned.pdf"), "%PDF-1.4 OCR searchable layer");
  assert.equal(execCalls.length, 1);
  assert.ok(execCalls[0].args.includes("--skip-text"));
  assert.deepEqual(indexedAttachmentIds, [702], "Must re-index attachment via Zotero.Fulltext.indexItems");

  await sentinel.hooks.onShutdown();
  assert.equal(zoteroMock.Server.Endpoints["/aporia-atelier/sentinel-sync"], undefined, "onShutdown must unregister sentinel-sync endpoint");
});

test("Phase 2 Squad B [B-1, B-2, B-5, B-7]: PRISMA 2020 Modal (DOMParser SVG), Missing From Collection Co-Citation Ranker, .ris/.bib/.nbib Screening Sandbox & Dual-PDF Comparison Stage", async () => {
  const dom = createSentinelSessionTestDom("dark");
  let domParserCalls = 0;
  let dualPdfOpenedArgs = null;

  class MockDOMParser {
    parseFromString(str, mime) {
      domParserCalls++;
      assert.equal(mime, "image/svg+xml");
      assert.ok(String(str).includes("<svg"));
      const svgNode = dom.makeEl("svg", dom.doc);
      svgNode.setAttribute("aria-label", "PRISMA 2020 Flow Diagram");
      return { documentElement: svgNode };
    }
  }

  const risSample = [
    "TY  - JOUR",
    "TI  - Governing the Commons in Polycentric Systems",
    "AU  - Ostrom, Elinor",
    "PY  - 2010",
    "JO  - Global Environmental Change",
    "DO  - 10.1000/owned.2010",
    "AB  - Empirical study with N = 124 watershed governance cases examining institutional rules.",
    "ER  - ",
    "TY  - JOUR",
    "TI  - Nested Enterprises and Collective Action",
    "AU  - Cox, Michael",
    "PY  - 2014",
    "JO  - Ecological Economics",
    "DO  - 10.1000/unowned.2014",
    "AB  - Meta-analysis of 91 community forestry studies testing Ostrom design principles.",
    "ER  - ",
  ].join("\n");

  const ownedCollectionItems = [
    {
      itemID: 101,
      key: "OWNED101",
      citekey: "ostrom2010",
      doi: "10.1000/owned.2010",
      title: "Governing the Commons in Polycentric Systems",
      year: "2010",
      hasPdf: true,
    },
    {
      itemID: 102,
      key: "OWNED102",
      citekey: "localms2022",
      doi: "",
      title: "Unpublished Working Paper Without DOI",
      year: "2022",
      hasPdf: true,
    },
  ];

  let httpCallCount = 0;
  const zoteroMock = {
    Libraries: { userLibraryID: 1 },
    HTTP: {
      async request(_method, url) {
        httpCallCount++;
        if (/cited_by(?:%3A|:)W101/i.test(String(url))) {
          return {
            status: 200,
            response: {
              results: [
                {
                  id: "https://openalex.org/W99999",
                  doi: "https://doi.org/10.1000/shared.gap.1990",
                  display_name: "Institutions, Institutional Change and Economic Performance",
                  publication_year: 1990,
                  type: "book",
                  cited_by_count: 42000,
                  authorships: [{ author: { display_name: "Douglass C. North" } }],
                  primary_location: { source: { display_name: "Cambridge University Press", type: "book series" } },
                  open_access: { is_oa: false },
                },
              ],
            },
          };
        }
        return { status: 200, response: { id: "https://openalex.org/W101", results: [] } };
      },
    },
    LibrarySentinel: {
      getPref: (_k, d) => d,
      setPref() {},
      readPersistedSentinelSession: async () => null,
      writePersistedSentinelSession: async () => ({ ok: true }),
      listDestinationLibraries: () => [{ libraryID: 1, name: "My Library", editable: true, isGroup: false, collections: [] }],
      getRecentImportDestinations: () => [],
      getActiveStudyFrontierSeeds: () => ({ studyName: "Commons Study", seeds: [] }),
      getSelectedZoteroSeedItem: () => null,
      getCachedAuditItems: () => ownedCollectionItems,
      auditLibrary: async () => ({
        summary: {
          healthScore: 88,
          totalItems: 2,
          apaCount: 0,
          preprintCount: 0,
          missingPdfCount: 0,
          brokenLinkCount: 1,
          scannedPdfCount: 1,
          duplicateGroupCount: 0,
          tagCollisionCount: 0,
          fuzzyTagClusterCount: 1,
          publisherAutoTagCount: 1,
          attachmentRenameCount: 0,
          metadataGapCount: 0,
        },
        apaIssues: [],
        preprints: [],
        missingPdfs: [],
        brokenLinkedAttachments: [
          {
            parentKey: "OWNED101",
            parentCitekey: "ostrom2010",
            parentTitle: "Governing the Commons",
            attachmentKey: "ATT1",
            attachmentId: 501,
            linkedPath: "/Users/old/PDFs/ostrom2010.pdf",
            filename: "ostrom2010.pdf",
          },
        ],
        scannedPdfItems: [
          {
            key: "OWNED102",
            citekey: "localms2022",
            title: "Scanned Archival Monograph",
            attachmentKey: "ATT2",
            attachmentId: 502,
            filename: "scan.pdf",
            pageCount: 12,
            extractedCharCount: 0,
          },
        ],
        duplicateDois: [],
        duplicateTitleYears: [],
        tagCollisions: [],
        fuzzyTagClusters: [
          {
            canonicalKey: "casestudy",
            canonicalTag: "#case-study",
            totalUses: 5,
            itemKeys: ["OWNED101"],
            variants: [{ tag: "#case-study", count: 3 }, { tag: "#CaseStudies", count: 2 }],
          },
        ],
        publisherAutoTags: [
          { tag: "Humans", itemCount: 4, alsoManualCount: 0, itemKeys: ["OWNED101"] },
        ],
        attachmentRenames: [],
        metadataGaps: [],
      }),
      listItemsForCoCitationScope: async () => ({
        scopeLabel: "Governance Collection",
        totalInScope: 2,
        items: ownedCollectionItems,
      }),
      resolveOpenAlexWorkForItem: async (it) => (it.doi ? { openAlexId: "W101", title: it.title } : null),
      harvestBibliographyFromItem: async (itemID) => {
        if (Number(itemID) === 102) {
          return {
            ok: true,
            entries: [
              {
                raw: "North, D. C. (1990). Institutions, Institutional Change and Economic Performance. https://doi.org/10.1000/shared.gap.1990",
                cleaned: "North, D. C. (1990). Institutions, Institutional Change and Economic Performance.",
                doi: "10.1000/shared.gap.1990",
                firstAuthor: "North",
                year: "1990",
                titleQuery: "Institutions, Institutional Change and Economic Performance",
              },
            ],
          };
        }
        return { ok: false, entries: [] };
      },
      pickAndReadStructuredBibFile: async () => ({
        ok: true,
        path: "/tmp/pubmed_export.ris",
        filename: "pubmed_export.ris",
        text: risSample,
      }),
      openDualPdfComparison: (opts) => {
        dualPdfOpenedArgs = opts;
      },
    },
  };

  const mockWin = {
    arguments: [{}],
    LibrarySentinelCore: sentinelCore,
    Zotero: zoteroMock,
    opener: { Zotero: zoteroMock },
    innerWidth: 1120,
    innerHeight: 760,
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };

  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../addon/content/sentinel-window.js"), "utf8"), {
    window: mockWin,
    document: dom.doc,
    Zotero: zoteroMock,
    DOMParser: MockDOMParser,
    navigator: { clipboard: { writeText() {} } },
    console,
    Promise,
    Map,
    Set,
    setTimeout,
    clearTimeout,
    queueMicrotask,
  });

  const ui = mockWin.LibrarySentinelUI;
  ui.init();
  await new Promise((r) => setTimeout(r, 15));
  const st = ui._getStateForTest();

  // 1. [B-7] Masthead renders ⚖️ Dual-PDF launcher button
  const dualBtn = dom.zlsRoot.querySelector(".zls-dual-pdf-launch-btn");
  assert.ok(dualBtn && dualBtn.textContent.includes("Dual-PDF"));
  dualBtn.click();
  assert.ok(dualPdfOpenedArgs, "Clicking ⚖️ Dual-PDF button must invoke Zotero.LibrarySentinel.openDualPdfComparison");

  // 2. [B-1] PRISMA 2020 Flow Diagram Modal mounts SVG via DOMParser (0 innerHTML) with Dark/Light/Paper tabs & Include Past Study Sessions rocker
  dom.zlsRoot.querySelector(".zls-session-prisma-btn").click();
  const prismaModal = dom.doc.getElementById("zls-prisma-modal-backdrop");
  assert.ok(prismaModal, "Clicking 📊 PRISMA must open #zls-prisma-modal-backdrop");
  assert.ok(domParserCalls >= 1, "PRISMA SVG must be mounted safely via DOMParser");
  assert.equal(prismaModal.querySelectorAll(".zls-prisma-theme-tab").length, 3);
  assert.ok(prismaModal.querySelector(".zls-prisma-include-past-rocker"));
  assert.ok(prismaModal.querySelector(".zls-prisma-save-svg-btn"));
  assert.ok(prismaModal.querySelector(".zls-prisma-export-png-btn"));
  assert.ok(prismaModal.querySelector(".zls-prisma-copy-md-btn"));
  assert.ok(prismaModal.querySelector(".zls-prisma-share-kit-btn"));
  prismaModal.querySelector('[data-prisma-theme="paper"]').click();
  assert.equal(st.prismaDiagramTheme, "paper");
  prismaModal.__aaClose();

  // 3. [B-2] 🕳️ Missing From Collection Co-Citation Ranker (OpenAlex + $0.00 PDF fallback -> Cited by 2/2 in collection)
  const gapPillBtn = dom.zlsRoot.querySelector(".zls-missing-from-collection-pill");
  assert.ok(gapPillBtn);
  gapPillBtn.click();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(st.frontierResults.length, 1);
  assert.equal(st.frontierResults[0].doi, "10.1000/shared.gap.1990");
  assert.equal(st.frontierResults[0].coCitedCount, 2);
  assert.ok(
    st.activeSessionLedger.trail.some((t) => t.kind === "co-citation-gap"),
    "Must record co-citation-gap in activeSessionLedger.trail"
  );
  const coBadge = dom.zlsRoot.querySelector(".zls-cocited-gap-badge");
  assert.ok(coBadge && coBadge.textContent.includes("🕳️ Cited by 2/2 in collection"));

  // 4. [B-5] Tab 2 📂 Load .ris / .bib / .nbib… Pre-Import Screening Sandbox ($0.00 duplicate match + 0 HTTP calls + instant UV Skim abstract)
  const tab2Btn = dom.zlsRoot.querySelector('[data-tab="chaser"]');
  tab2Btn.click();
  st.chaserActiveDrawer = "harvest";
  ui.applyArgs({ tab: "chaser" });
  await new Promise((r) => setTimeout(r, 15));
  const httpBeforeBib = httpCallCount;
  const loadBibBtn = dom.zlsRoot.querySelector(".zls-load-structured-bib-btn");
  assert.ok(loadBibBtn, "Tab 2 Harvest File drawer must render 📂 Load .ris / .bib / .nbib… button");
  loadBibBtn.click();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(httpCallCount, httpBeforeBib, "Pre-Import Screening Sandbox must make 0 HTTP calls");
  assert.equal(st.chaserQueue.length, 2);
  assert.ok(st.chaserQueue[0].existingItem, "Record 1 (10.1000/owned.2010) must match owned Zotero item offline at $0.00");
  assert.equal(st.chaserQueue[1].existingItem, null);
  assert.ok(st.chaserQueue[1].verifiedCandidate.abstractText.includes("Meta-analysis of 91"));
  assert.ok(
    st.activeSessionLedger.trail.some((t) => t.kind === "ris-bib-import" && t.resultCount === 2),
    "Must record ris-bib-import trail event"
  );

  // 5. [B-3 + B-4 + B-6] Tab 3 Library Hygiene renders Broken Linked Files Relinker, Scanned PDFs & Fuzzy/Auto-Tags
  dom.zlsRoot.querySelector('[data-tab="hygiene"]').click();
  await new Promise((r) => setTimeout(r, 25));
  dom.zlsRoot.querySelector('[data-channel="missing-pdf"]').click();
  assert.ok(dom.zlsRoot.querySelector(".zls-broken-links-panel"), "Must render Broken Linked Files Relinker panel");
  assert.ok(dom.zlsRoot.querySelector(".zls-relink-apply-btn"));
  assert.ok(dom.zlsRoot.querySelector(".zls-scanned-pdfs-panel"), "Must render Scanned / No Text Layer PDFs panel");
  assert.ok(dom.zlsRoot.querySelector(".zls-ocr-inplace-btn"));
  assert.ok(dom.zlsRoot.querySelector(".zls-vision-triage-btn"));

  dom.zlsRoot.querySelector('[data-channel="tags"]').click();
  assert.ok(dom.zlsRoot.querySelector(".zls-fuzzy-tags-panel"), "Must render Fuzzy Tag Variants panel");
  assert.ok(dom.zlsRoot.querySelector(".zls-fuzzy-merge-btn"));
  assert.ok(dom.zlsRoot.querySelector(".zls-auto-tags-panel"), "Must render Publisher Auto-Tags panel");
  assert.ok(dom.zlsRoot.querySelector(".zls-purge-autotags-btn"));

  // 6. [B-7] Standalone Dual-PDF Comparison Window (dual-pdf-window.js): Left/Right Source Pickers, Swap Panes, Sync Scroll & Shared UV Skim
  const dualDom = createSentinelSessionTestDom("dark");
  const dualRoot = dualDom.makeEl("div", dualDom.doc);
  dualRoot.setAttribute("id", "zls-dual-pdf-root");
  dualDom.doc.body.appendChild(dualRoot);

  const openedReaders = [];
  const openedNotes = [];
  const openedChaser = [];
  const dualZotero = {
    LibrarySentinel: {
      getActiveStudyFrontierSeeds: () => ({ studyName: "Commons", seeds: [{ label: "Polycentric", query: "polycentric" }] }),
      async getDualPdfComparisonPages(srcId) {
        if (Number(srcId) === 101) {
          return {
            ok: true,
            descriptor: {
              itemID: 101,
              attachmentID: 201,
              key: "K101",
              citekey: "ostrom2010",
              title: "Polycentric Governance Left",
              label: "Ostrom (2010) — Polycentric Governance Left",
              fileUrl: "file:///pdfs/left.pdf",
              hasPdf: true,
            },
            fullText: "Method: N = 124 polycentric watershed institutions analyzed.",
            pages: [{ pageNumber: 1, text: "Method: N = 124 polycentric watershed institutions analyzed." }],
          };
        }
        return {
          ok: true,
          descriptor: {
            itemID: 102,
            attachmentID: 202,
            key: "K102",
            citekey: "cox2014",
            title: "Forestry Synthesis Right",
            label: "Cox (2014) — Forestry Synthesis Right",
            fileUrl: "file:///pdfs/right.pdf",
            hasPdf: true,
          },
          fullText: "Results: N = 91 polycentric community forestry studies synthesized.",
          pages: [{ pageNumber: 1, text: "Results: N = 91 polycentric community forestry studies synthesized." }],
        };
      },
      openItemPdfInReader: async (itemID) => { openedReaders.push(itemID); },
      openItemNoteInZotero: async (itemID) => { openedNotes.push(itemID); return { ok: true }; },
      openWindow: (_s, _c, opts) => { openedChaser.push(opts); },
    },
  };

  const dualWin = {
    arguments: [{ leftSource: 101, rightSource: 102, syncScroll: true, uvSkimEnabled: true }],
    LibrarySentinelCore: sentinelCore,
    Zotero: dualZotero,
    opener: { Zotero: dualZotero },
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false }),
  };

  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../addon/content/dual-pdf-window.js"), "utf8"), {
    window: dualWin,
    document: dualDom.doc,
    Zotero: dualZotero,
    console,
    Promise,
    Map,
    Set,
    setTimeout,
    clearTimeout,
  });

  dualWin.SentinelDualPdfUI.init();
  await new Promise((r) => setTimeout(r, 25));

  assert.ok(dualRoot.querySelector(".zls-dual-left-picker-btn").textContent.includes("@ostrom2010"));
  assert.ok(dualRoot.querySelector(".zls-dual-right-picker-btn").textContent.includes("@cox2014"));
  assert.equal(dualRoot.querySelectorAll(".zls-dual-pdf-frame").length, 2, "Must mount side-by-side file:// PDF viewer iframes");
  assert.ok(dualRoot.querySelectorAll(".zls-uv-hit").length >= 2, "Shared UV Skim Optical Lens must highlight hits across both panes");

  // Test proportional Sync Scroll between Left and Right panes
  const leftScroll = dualRoot.querySelector(".zls-dual-text-scroll-left");
  const rightScroll = dualRoot.querySelector(".zls-dual-text-scroll-right");
  leftScroll.scrollHeight = 1000;
  leftScroll.clientHeight = 200;
  leftScroll.scrollTop = 400; // 50% ratio
  rightScroll.scrollHeight = 2200;
  rightScroll.clientHeight = 200;
  leftScroll.dispatch("scroll");
  assert.equal(rightScroll.scrollTop, 1000, "Sync Scroll must lock Right pane proportionally to 50% (1000px)");
  await new Promise((r) => setTimeout(r, 20));

  // Test per-pane actions (Open in Zotero Reader, Harvest Refs, Open Note) & Swap Panes
  dualRoot.querySelector(".zls-dual-open-reader-btn").click();
  dualRoot.querySelector(".zls-dual-harvest-refs-btn").click();
  dualRoot.querySelector(".zls-dual-open-note-btn").click();
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(openedReaders, [101]);
  assert.equal(openedChaser.length, 1);
  assert.equal(openedChaser[0].autoHarvestItemID, 101);
  assert.deepEqual(openedNotes, [101]);

  dualRoot.querySelector(".zls-dual-swap-btn").click();
  assert.ok(dualRoot.querySelector(".zls-dual-left-picker-btn").textContent.includes("@cox2014"));
  assert.ok(dualRoot.querySelector(".zls-dual-right-picker-btn").textContent.includes("@ostrom2010"));
});


