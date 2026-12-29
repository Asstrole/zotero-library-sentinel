# Contributing to Library Sentinel for Zotero 7–11

Thank you for contributing to **Library Sentinel for Zotero 7–11** (Layer 0 · Library Hygiene & Citation Chaser of the **Aporia Atelier** Scholarly Research Suite).

## Reporting Bugs & Feature Suggestions

- **Recommended (1-Click Scrubbed Diagnostics):** Press **`F4`** (or click the emerald Stethoscope **Suite Doctor** / **`BETA`** header button) inside Obsidian or Zotero to run `$0.00` offline diagnostics, optionally attach `160+`/`110+`-selector privacy-blurred screenshots via **Capture Cart 2.0** (pasted/attached images display an explicit **`⚠️ Unredacted`** badge until scrubbed in 1 click via batch **`✨ Smart Black-out (N)`**), and click **`↗ Open Pre-Filled on GitHub`**. Suite Doctor automatically strips API keys, filesystem paths, emails, library IDs, and note prose.
- **Manual GitHub Issue:** Include your OS, Obsidian or Zotero version, plugin version, and minimal anonymized steps to reproduce (never paste API keys, real participant names, or private manuscript prose).

## Local Development & Verification

```bash
git clone https://github.com/Asstrole/zotero-library-sentinel.git
cd zotero-library-sentinel
node --test test/*.test.js
python3 build.py
```

## Architecture & Quality Guidelines

- Keep `addon/content/sentinel-core.js` 100% pure JavaScript and byte-identical (`cmp -s`) with `obsidian-taxonomy-zotero-sync/src/core/sentinel-core.js`.
- Unregister all `Zotero.ItemPaneManager` sections, `Zotero.Notifier` observers, preference panes, menus, and `Zotero.ResearcherSuiteRegistry` providers cleanly inside `onMainWindowUnload` / `onShutdown`.
- Ensure Crossref and OpenAlex network lookups run strictly on explicit user trigger, transmitting bare DOIs or bibliographic tokens only.
- **Shared Module Byte-Parity (`cmp -s`):** Shared pure-JS cores and cross-app `pipeline-guide-*` modules across the 18-repository Aporia Atelier suite must remain byte-identical across every consuming repository and pass all unit tests + Zero-PII checks before opening a pull request.

## Pull Requests

1. Fork the repository and create a focused branch from `main`.
2. Add or update unit tests using synthetic, zero-PII fixtures for any behavioral change.
3. Verify all build, test, and privacy checks above pass with zero errors before submitting your pull request.
