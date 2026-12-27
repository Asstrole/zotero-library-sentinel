"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const pgz = require("../addon/content/pipeline-guide-zotero.js");

test("ADR-02: standalone L0 (without Taxonomy Triage) registers /aporia-atelier/sync-write v2, selection, and suite with ref-counted multi-owner survival", async () => {
  const mockZotero = {
    version: "11.0",
    Server: { Endpoints: {} },
    Libraries: {
      userLibraryID: 1,
      get: () => ({ libraryID: 1, libraryType: "user", name: "My Library", editable: true }),
    },
    Reader: {
      _readers: [{ itemID: 201, _state: { pageIndex: 13, pageLabel: "14" } }],
    },
    Items: {
      get: (id) => (id === 201 ? { id: 201, key: "ATTPDF01", parentID: 101, libraryID: 1, deleted: false } : id === 101 ? { id: 101, key: "PARENT01", libraryID: 1, deleted: false } : null),
    },
    getActiveZoteroPane: () => ({
      getSelectedLibraryIDs: () => [1],
      getSelectedItems: () => [],
      getSelectedCollection: () => null,
    }),
  };

  // 1. Standalone L0 Library Sentinel registers all 3 endpoints with ZERO L2 installed
  const okL0 = pgz.registerAporiaLocalBridgeOwner(mockZotero, {
    ownerId: "zotero-library-sentinel@asstrole",
    addonVersion: "1.3.0",
  });
  assert.equal(okL0, true);
  assert.equal(typeof mockZotero.Server.Endpoints["/aporia-atelier/sync-write"], "function");
  assert.equal(typeof mockZotero.Server.Endpoints["/aporia-atelier/selection"], "function");
  assert.equal(typeof mockZotero.Server.Endpoints["/aporia-atelier/suite"], "function");

  // Ping sync-write v2 directly
  const writeEp = new mockZotero.Server.Endpoints["/aporia-atelier/sync-write"]();
  const [wCode, , wBody] = await writeEp.init({
    method: "GET",
    headers: { host: "localhost:23119", "zotero-allowed-request": "1" },
  });
  assert.equal(wCode, 200);
  const wJson = JSON.parse(wBody);
  assert.equal(wJson.ok, true);
  assert.equal(wJson.protocolVersion, 2);
  assert.ok(Array.isArray(wJson.capabilities) && wJson.capabilities.includes("patch-item"));

  // Selection endpoint returns Zotero 11 active_reader_pages even without L2
  const selEp = new mockZotero.Server.Endpoints["/aporia-atelier/selection"]();
  const [sCode, , sBody] = await selEp.init({
    method: "GET",
    headers: { host: "localhost:23119", "zotero-allowed-request": "1" },
  });
  assert.equal(sCode, 200);
  const sJson = JSON.parse(sBody);
  assert.equal(sJson.zotero_version, "11.0");
  assert.equal(sJson.active_reader_pages.length, 1);
  assert.equal(sJson.active_reader_pages[0].itemKey, "PARENT01");
  assert.equal(sJson.active_reader_pages[0].pageLabel, "14");

  // 2. L2 joins with preferredEndpoints, then L2 unloads -> L0 standalone bridge stays alive!
  const CustomSelection = function () {};
  const CustomSuite = function () {};
  const CustomWrite = function () {};
  pgz.registerAporiaLocalBridgeOwner(mockZotero, {
    ownerId: "zotero-taxonomy-triage@asstrole",
    addonVersion: "1.32.0",
    preferredEndpoints: { selection: CustomSelection, suite: CustomSuite, syncWrite: CustomWrite },
  });
  assert.equal(mockZotero.Server.Endpoints["/aporia-atelier/sync-write"], CustomWrite);

  const stillAlive = pgz.unregisterAporiaLocalBridgeOwner(mockZotero, "zotero-taxonomy-triage@asstrole");
  assert.equal(stillAlive, true, "Bridge must remain online while L0 owner is still active");
  assert.equal(typeof mockZotero.Server.Endpoints["/aporia-atelier/sync-write"], "function");
  assert.notEqual(mockZotero.Server.Endpoints["/aporia-atelier/sync-write"], CustomWrite);

  // 3. Last owner unloads -> endpoints cleanly deleted
  const afterLast = pgz.unregisterAporiaLocalBridgeOwner(mockZotero, "zotero-library-sentinel@asstrole");
  assert.equal(afterLast, false);
  assert.equal(mockZotero.Server.Endpoints["/aporia-atelier/sync-write"], undefined);
  assert.equal(mockZotero.Server.Endpoints["/aporia-atelier/selection"], undefined);
  assert.equal(mockZotero.Server.Endpoints["/aporia-atelier/suite"], undefined);
});

test("ADR-05: seedCalmItemPaneDefault keeps only Research Radar expanded on fresh install and never overrides existing user preferences", () => {
  const store = new Map();
  const mockZotero = {
    Prefs: {
      get: (k) => store.get(k),
      set: (k, v) => store.set(k, v),
    },
  };

  assert.equal(pgz.seedCalmItemPaneDefault(mockZotero, "zotero-taxonomy-triage@asstrole", "taxonomy-research-radar", true), true);
  assert.equal(pgz.seedCalmItemPaneDefault(mockZotero, "zotero-library-sentinel@asstrole", "library-sentinel-pane", false), true);
  assert.equal(pgz.seedCalmItemPaneDefault(mockZotero, "zotero-citation-provenance@asstrole", "citation-provenance-shield", false), true);
  assert.equal(pgz.seedCalmItemPaneDefault(mockZotero, "zotero-atelier-organon@asstrole", "atelier-organon-pane", false), true);

  assert.equal(store.get("panes.zotero-taxonomy-triage\\@asstrole-taxonomy-research-radar.open"), true);
  assert.equal(store.get("panes.zotero-library-sentinel\\@asstrole-library-sentinel-pane.open"), false);
  assert.equal(store.get("panes.zotero-citation-provenance\\@asstrole-citation-provenance-shield.open"), false);
  assert.equal(store.get("panes.zotero-atelier-organon\\@asstrole-atelier-organon-pane.open"), false);

  // User manually expands Library Sentinel -> subsequent restarts must NOT collapse it back
  store.set("panes.zotero-library-sentinel\\@asstrole-library-sentinel-pane.open", true);
  assert.equal(pgz.seedCalmItemPaneDefault(mockZotero, "zotero-library-sentinel@asstrole", "library-sentinel-pane", false), false);
  assert.equal(store.get("panes.zotero-library-sentinel\\@asstrole-library-sentinel-pane.open"), true);
});
