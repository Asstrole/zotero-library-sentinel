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
  assert.equal(sentinelAdapter.DEFAULT_VERSION, "1.3.10");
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
