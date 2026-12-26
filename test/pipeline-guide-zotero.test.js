"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const core = require(path.join(__dirname, "../addon/content/pipeline-guide-core.js"));
globalThis.AporiaPipelineGuideCore = core;
const zui = require(path.join(__dirname, "../addon/content/pipeline-guide-zotero.js"));

function makeFakeDoc(zoteroRef) {
  const listeners = new Map();
  const win = {
    Zotero: zoteroRef || null,
    matchMedia: () => ({ matches: false }),
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) {
      listeners.get(ev)?.delete(fn);
    },
    dispatchKey(key) {
      for (const fn of listeners.get("keydown") || []) {
        fn({ key, preventDefault() {}, stopPropagation() {} });
      }
    },
  };

  function makeEl(tag) {
    const node = {
      tagName: String(tag).toUpperCase(),
      attrs: {},
      style: {
        vars: {},
        setProperty(k, v) { this.vars[k] = v; },
      },
      children: [],
      parentNode: null,
      _text: "",
      _listeners: {},
      disabled: false,
      get textContent() {
        return this._text + this.children.map((c) => c.textContent).join("");
      },
      set textContent(v) {
        this._text = String(v == null ? "" : v);
        if (this._text === "") this.children = [];
      },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      get firstChild() {
        return this.children[0] || null;
      },
      appendChild(ch) {
        ch.parentNode = this;
        this.children.push(ch);
        return ch;
      },
      insertBefore(ch, ref) {
        ch.parentNode = this;
        const idx = ref ? this.children.indexOf(ref) : -1;
        if (idx >= 0) this.children.splice(idx, 0, ch);
        else this.children.push(ch);
        return ch;
      },
      append(...chs) {
        for (const ch of chs) {
          if (ch == null) continue;
          if (typeof ch === "string") {
            const t = makeEl("span");
            t.textContent = ch;
            this.appendChild(t);
          } else {
            this.appendChild(ch);
          }
        }
      },
      removeChild(ch) {
        const i = this.children.indexOf(ch);
        if (i >= 0) this.children.splice(i, 1);
        ch.parentNode = null;
      },
      addEventListener(ev, fn) {
        if (!this._listeners[ev]) this._listeners[ev] = [];
        this._listeners[ev].push(fn);
      },
      click() {
        for (const fn of this._listeners.click || []) {
          fn({ target: this, preventDefault() {}, stopPropagation() {} });
        }
      },
      querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const parts = String(sel || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const matchesOne = (c, s) => {
          if (s.startsWith(".")) return String(c.attrs.class || "").split(/\s+/).includes(s.slice(1));
          if (s.startsWith("#")) return c.attrs.id === s.slice(1);
          if (s.startsWith("[") && s.endsWith("]")) return c.attrs[s.slice(1, -1)] != null;
          return c.tagName === s.toUpperCase();
        };
        const out = [];
        const walk = (n) => {
          for (const c of n.children || []) {
            if (parts.some((p) => matchesOne(c, p))) {
              out.push(c);
            }
            walk(c);
          }
        };
        walk(this);
        return out;
      },
    };
    return node;
  }

  const body = makeEl("body");
  const rootEl = makeEl("div");
  rootEl.setAttribute("data-theme", "dark");
  body.appendChild(rootEl);

  return {
    defaultView: win,
    body,
    documentElement: body,
    createElementNS(_ns, tag) { return makeEl(tag); },
    getElementById(id) { return body.querySelector("#" + id); },
    querySelector(sel) { return body.querySelector(sel); },
    querySelectorAll(sel) { return body.querySelectorAll(sel); },
    importNode(n) { return n; },
    _rootEl: rootEl,
  };
}

test("Zotero pipeline-guide renders compact stage pill, opens 11-step dialog (with Study Chronicle), navigates stages, and closes cleanly on Esc", () => {
  let openedTriage = 0;
  const doc = makeFakeDoc({
    LibrarySentinel: { openWorkspace() {} },
    TaxonomyTriage: { openCommandCenter() { openedTriage += 1; } },
  });

  const pill = zui.appendStagePill(doc, doc._rootEl, "l0");
  assert.ok(pill, "stage pill appended");
  assert.equal(pill.textContent, "L0 · LIBRARY");
  assert.match(pill.getAttribute("title") || "", /Library Ingest & Hygiene/);
  assert.ok(pill.style.vars["--aa-stage-c"], "accent CSS variable set");

  // Click pill -> dialog opens on Overview Table with 11 steps and 9 table rows
  pill.click();
  const backdrop = doc.getElementById("aa-zpipe-backdrop");
  assert.ok(backdrop, "dialog backdrop mounted");
  const steps = backdrop.querySelectorAll(".aa-pipe-step-btn");
  assert.equal(steps.length, 11, "Overview + Study Chronicle + 9 pipeline stages");
  assert.equal(backdrop.querySelectorAll("tr").length, 10, "1 header row + 9 stage rows");
  assert.ok(backdrop.textContent.includes("HERE"), "origin stage flagged with HERE");

  // Click L2 Triage step -> detail page shows 3 handoff cards + Open button
  const l2Step = steps.find((b) => b.textContent.includes("L2 Triage"));
  assert.ok(l2Step, "L2 Triage step present");
  l2Step.click();
  assert.equal(backdrop.querySelectorAll(".aa-pipe-handoff-card").length, 3);
  const openBtn = backdrop.querySelectorAll(".aa-pipe-nav-btn").find((b) => b.textContent.includes("Open Taxonomy Triage"));
  assert.ok(openBtn, "Open Taxonomy Triage button rendered for active Zotero plugin");
  openBtn.click();
  assert.equal(openedTriage, 1, "Open button invoked Zotero plugin workspace and closed dialog");
  assert.equal(doc.getElementById("aa-zpipe-backdrop"), null, "backdrop removed on launch");

  // Re-open and close via Escape key
  pill.click();
  assert.ok(doc.getElementById("aa-zpipe-backdrop"));
  doc.defaultView.dispatchKey("Escape");
  assert.equal(doc.getElementById("aa-zpipe-backdrop"), null, "Escape dismisses dialog cleanly");
});
