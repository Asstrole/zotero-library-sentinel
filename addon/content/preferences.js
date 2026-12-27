/* Library Sentinel Settings Pane Controller (Zotero 7–11) */
/* global window, document, Zotero */
(function () {
  "use strict";
  const PREF_PREFIX = "extensions.zotero.library-sentinel.";

  function getPref(key, fallback) {
    try {
      const v = Zotero.Prefs.get(PREF_PREFIX + key, true);
      return v !== undefined ? v : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function setPref(key, val) {
    try {
      Zotero.Prefs.set(PREF_PREFIX + key, val, true);
    } catch (_) {}
  }

  function showStatus(msg) {
    const el = document.getElementById("zls-pref-status");
    if (!el) return;
    el.hidden = false;
    el.textContent = msg;
    window.setTimeout(() => {
      el.hidden = true;
    }, 2800);
  }

  window.LibrarySentinelPrefs = {
    init() {
      const pgz =
        (typeof Zotero !== "undefined" && Zotero ? Zotero.AporiaPipelineGuideZotero : null) ||
        window.AporiaPipelineGuideZotero ||
        (typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null);
      if (pgz && typeof pgz.enhancePreferenceBrandRow === "function") {
        pgz.enhancePreferenceBrandRow(document, {
          rowSelector: ".zls-brand-row",
          textMarkId: "zls-pref-aa-btn",
          sealId: "zls-pref-aa-seal",
          stageId: "l0-sentinel",
          sourcePluginId: "zotero-library-sentinel@asstrole",
          sourcePluginName: "Library Sentinel Preferences (Zotero)",
        });
      }
      const nounsEl = document.getElementById("zls-pref-proper-nouns");
      const patEl = document.getElementById("zls-pref-rename-pattern");
      const mailEl = document.getElementById("zls-pref-mailto");
      const colEl = document.getElementById("zls-pref-custom-col");
      const autoRenEl = document.getElementById("zls-pref-auto-rename");

      if (nounsEl) {
        nounsEl.value = String(getPref("extraProperNouns", "") || "");
        if (!nounsEl._zlsBound) {
          nounsEl._zlsBound = true;
          nounsEl.addEventListener("change", () => {
            setPref("extraProperNouns", nounsEl.value.trim());
            showStatus("Saved protected proper nouns.");
          });
        }
      }
      if (patEl) {
        patEl.value = String(getPref("attachmentRenamePattern", "{{authorYear}} - {{title}}") || "{{authorYear}} - {{title}}");
        if (!patEl._zlsBound) {
          patEl._zlsBound = true;
          patEl.addEventListener("change", () => {
            setPref("attachmentRenamePattern", patEl.value.trim() || "{{authorYear}} - {{title}}");
            showStatus("Saved PDF attachment filename pattern.");
          });
        }
      }
      if (mailEl) {
        mailEl.value = String(getPref("mailto", "") || "");
        if (!mailEl._zlsBound) {
          mailEl._zlsBound = true;
          mailEl.addEventListener("change", () => {
            setPref("mailto", mailEl.value.trim());
            showStatus("Saved Polite-Pool email.");
          });
        }
      }
      if (colEl) {
        colEl.checked = getPref("enableCustomColumn", true) !== false;
        if (!colEl._zlsBound) {
          colEl._zlsBound = true;
          colEl.addEventListener("change", () => {
            setPref("enableCustomColumn", Boolean(colEl.checked));
            if (Zotero.LibrarySentinel && typeof Zotero.LibrarySentinel.syncCustomColumn === "function") {
              Zotero.LibrarySentinel.syncCustomColumn();
            }
            showStatus(colEl.checked ? "Enabled Sentinel Hygiene column." : "Disabled Sentinel Hygiene column.");
          });
        }
      }
      if (autoRenEl) {
        autoRenEl.checked = getPref("autoRenameOnImport", false) === true;
        if (!autoRenEl._zlsBound) {
          autoRenEl._zlsBound = true;
          autoRenEl.addEventListener("change", () => {
            setPref("autoRenameOnImport", Boolean(autoRenEl.checked));
            if (Zotero.LibrarySentinel && typeof Zotero.LibrarySentinel.syncAutoRenameObserver === "function") {
              Zotero.LibrarySentinel.syncAutoRenameObserver();
            }
            showStatus(autoRenEl.checked ? "Enabled auto-rename for opaque PDFs on import." : "Disabled auto-rename on import.");
          });
        }
      }

      const openBtn = document.getElementById("zls-pref-open-workspace");
      if (openBtn && !openBtn._zlsBound) {
        openBtn._zlsBound = true;
        openBtn.addEventListener("command", () => {
          if (Zotero.LibrarySentinel && typeof Zotero.LibrarySentinel.openWindow === "function") {
            Zotero.LibrarySentinel.openWindow("My Library");
          }
        });
      }

      const aaBtn = document.getElementById("zls-pref-aa-btn");
      if (aaBtn && !aaBtn._zlsBound) {
        aaBtn._zlsBound = true;
        aaBtn.addEventListener("click", () => {
          const cc = Zotero.TaxonomyTriage && Zotero.TaxonomyTriage.api && Zotero.TaxonomyTriage.api.openCommandCenterWindow;
          if (typeof cc === "function") {
            cc({ parentWin: window, tab: "objectives" });
          } else if (Zotero.LibrarySentinel && typeof Zotero.LibrarySentinel.openWindow === "function") {
            Zotero.LibrarySentinel.openWindow("My Library");
          }
        });
      }
    },
  };
})();
