<div align="center">

<img src="docs/aporia-atelier-pill.svg" width="308" alt="Aporia Atelier">
<br>
<img src="docs/aporia-atelier-orb.svg" width="140" alt="Aporia Atelier Emblem (Beta)">
<br>
<img src="docs/release-date-badge.svg" height="26" alt="Public Beta · Zotero 7–11 &amp; Obsidian">

<h1>Library Sentinel</h1>

<img src="docs/layer-badge.svg" height="26" alt="L0 · HYGIENE">

<p><strong>Layer 0 · Library Hygiene Suite Plugin for Aporia Atelier</strong><br>
<sub>Zotero 7–11 · <code>v1.3.14</code> · Local-First · Verbatim-Grounded · Companion: <a href="https://github.com/Asstrole/obsidian-taxonomy-zotero-sync">Obsidian Zotero Desk</a></sub></p>

<p><sub><a href="https://github.com/Asstrole/obsidian-taxonomy-zotero-sync">L0 · Zotero Desk</a> · <strong>L0 · Sentinel</strong> · <a href="https://github.com/Asstrole/zotero-taxonomy-notetaker">L1 · Note-Taker</a> · <a href="https://github.com/Asstrole/zotero-qualitative-studio">L1.5 · Qualitative</a> · <a href="https://github.com/Asstrole/zotero-taxonomy-triage">L2 · Triage</a> · <a href="https://github.com/Asstrole/zotero-taxonomy-constellation">L3 · Constellation</a> · <a href="https://github.com/Asstrole/zotero-evidence-loom">L3.5 · Loom</a> · <a href="https://github.com/Asstrole/zotero-citation-provenance">L4 · Provenance</a> · <a href="https://github.com/Asstrole/zotero-atelier-organon">L5 · Organon</a> · <a href="https://github.com/Asstrole/obsidian-vault-fleet-sync">Fleet Sync</a> · <a href="https://github.com/Asstrole/aporia-atelier-mcp">MCP</a></sub></p>

<p><sub><strong>Jump to:</strong> <a href="#whats-new-in-v1314">What's New</a> · <a href="#installation">Install</a> · <a href="#60-second-quick-start">60s Demo &amp; Quick Start</a> · <a href="#living-frontier-console--multi-reference-bibliography-chaser">Living Frontier &amp; Chaser</a> · <a href="#key-capabilities">Features</a> · <a href="#privacy">Privacy &amp; Security</a> · <a href="TESTING.md">Testing &amp; Status</a> · <a href="#citing-in-academic-work-apa-7th--bibtex">Cite (APA 7)</a> · <a href="CHANGELOG.md">Changelog</a></sub></p>

</div>

<!-- AA_BETA_CALLOUTS_START -->
<table>
  <tr>
    <td width="86" align="center" valign="middle"><img src="docs/bento-beta-alert.svg" width="72" alt="Beta Alert"></td>
    <td valign="middle"><strong>ALERT:</strong> This software is in <strong>Public Beta</strong>. Core workflows are feature-complete and heavily tested, though rough edges may remain: back up your vault and Zotero library first, and press <code>F4</code> (<strong>Organon Suite Doctor</strong>) or use the built-in reporting tools to file PII-scrubbed feedback effortlessly.</td>
  </tr>
  <tr>
    <td width="86" align="center" valign="middle"><img src="docs/bento-suite-install.svg" width="72" alt="Suite Quick Install"></td>
    <td valign="middle"><strong>NOTE:</strong> Bootstrap <strong>Vault Fleet Sync</strong> or <strong>Taxonomy Triage</strong> via <strong>BRAT</strong> (or a GitHub Release <code>.xpi</code> / <code>.zip</code>), then copy companion BRAT slugs in 1 click (or download Zotero <code>.xpi</code> releases) from <strong>Vault Fleet Sync</strong> or <strong>Taxonomy Triage&#39;s Command Center (Cockpit Tab)</strong>. Suggestions and feedback are encouraged for future updates.</td>
  </tr>
</table>
<!-- AA_BETA_CALLOUTS_END -->

Offline APA 7 sentence-case linter, duplicate & missing-PDF auditor, tag case-collision merger, PDF filename normalizer, non-destructive preprint-to-published upgrade assistant (opt-in Crossref / OpenAlex), **1–25 Multi-Reference Bibliography Chaser** with Open-Access PDF import, and **3-way OpenAlex Living Frontier snowballing console** for Zotero 7–11 — sharing byte-identical `sentinel-core.js` (`cmp -s`) with **Zotero Desk** in Obsidian.

![Library Sentinel Hygiene Linter, Preprint Upgrader & Citation Chaser](docs/sentinel-hygiene-preview.svg)

### What's New in v1.3.14

- **3-Way OpenAlex `Living Frontier` Console & 3-Mode Personal/Shared `_Frontier_Inbox` Destination Browser:** Explore **`🎯 Study Seeds`**, **`🔗 Cited By`** (forward citation snowballing), and **`📚 References`** (backward referenced-works snowballing, `All time` default) with reconstructed OpenAlex abstracts, repository/figshare/zenodo spam filtering, the **`OA FULL TEXT %` Semicircular SVG Readiness Gauge** + 4-Lamp Filter Annunciator (`LOADED CORPUS`, `OA PDF READY`, `NEW TO LIBRARY`, `HIGH-IMPACT 10+`), 2-way latched `● ✓ Share Kit` staging, and a **3-Mode Personal & Group `_Frontier_Inbox` Destination Browser** so exploratory imports never clutter curated Zotero folders.
- **Multi-Reference (`1–25`) `Bibliography Chaser` (`parseBibliographyBlock`):** Paste or select `1–25` bibliography entries from any PDF or manuscript (`🧪 Sample Bibliography` built in). Heals wrapped PDF hyphenation, keeps own-line wrapped DOIs bound to their parent reference, strips ALL-CAPS running headers & `Page X of Y` footers, flags existing Zotero items at **`$0.00` offline** (`✓ IN LIBRARY · @citekey`), supports batch **`Verify All New (N)`** (`✕ Stop`) and **`+ Import All Verified (K)`** with latched **`[● Attach OA PDF | ON]`** / **`[● APA 7 Title | ON]`** LED rockers, and links bidirectional `dc:relation` provenance via **`📎 Use Citing Paper: @citekey`**.
- **Single-Row 8-Tab Avionics Console, Cross-OS Linked-File Hardening, Dual-Open `[Open PDF | ⧉]`, `100%` Zero-`<select>`/`<menulist>` Custom Selectors & Context-Aware `[?]` Guides:** Fits all 8 Hygiene & Frontier tabs cleanly on a single `1020×680` row, hardens `PathUtils.filename` against Windows-migrated linked attachments on Linux/macOS, pairs PDF actions with `[Open PDF | ⧉]` standalone Reader pop-outs, replaces all native `<select>`/`<menulist>` menus with keyboard-navigable Dark/Light Avionics selectors + live Dark/Light theme watching, and routes `[?]` directly to the active Hygiene, Living Frontier, or Citation Chaser guide tab.

### What's New in v1.3.0

- **1-Click Batch Hygiene Actions (`Merge All Canonical` & `Rename All Visible PDFs`):** Preview and execute batch tag-collision merges across canonical casings and batch PDF filename normalizations directly from the Hygiene Workspace.
- **Interactive `$0.00` Sample Hygiene Demo & Obsidian Right-Sidebar Parity:** Test APA 7 linting, preprint DOI upgrades, duplicate detection, tag collisions, and filename linting on 6 built-in sample records before touching your live library — mirrored 1-to-1 inside **Zotero Desk**'s dockable right-sidebar **Library Sentinel** view in Obsidian (`sentinel-core.js` byte-identical).
- **`📜 L0 Study Chronicle` Integration, `auto/on/off` Chronicle Staleness Watch & `F4` Suite Doctor:** Publishes live `L0 · LIBRARY` hygiene health scores, APA 7 lint counts, tag-collision metrics, and PDF filename audit status to the Zotero Study Chronicle runtime, includes **`auto / on / off`** Study Chronicle staleness watch monitoring, and binds **`F4` Organon Suite Doctor + Privacy Capture Cart** across the Hygiene Workspace and Item Pane.
- **Opt-In Auto-Rename PDFs on Import & Unified Menu Consolidation:** Added `autoRenameOnImport` preference (`Zotero.Notifier` observer cleanly unregistered on shutdown), `L0 · LIBRARY` pipeline stage pill, purple `?` Quick Guide, and full participation in the unified `Aporia Atelier ▸` cascading menu bus.

### What's New in v1.2.0

- **Preview-First Tag Case-Collision Merger & PDF Attachment Filename Linter:** Added `Tag Collisions` (`#llm` vs `#LLM` -> dominant canonical merge) and `PDF Filenames` (`2405.01234v2.pdf` -> `{{authorYear}} - {{title}}.pdf`) tabs powered by shared `sentinel-core.js`.
- **Branded Zotero Settings Pane, Optional `Hygiene` Item-Tree Column & `28×28` Corner Seals:** Registered a dedicated Zotero Preferences pane (protected proper nouns, filename template, polite-pool email, optional `Hygiene` column toggle) and added `28×28` top-right corner seals.

## Installation

1. Download `zotero-library-sentinel.xpi` from the latest GitHub Release.
2. In Zotero 7–11, open **Tools → Plugins**, click the gear icon (`⚙️`), and choose **Install Plugin From File…**.
3. Restart Zotero once if prompted.

## 60-Second Quick Start

1. **Live Item Pane Inspection:** Select any scholarly item in Zotero to inspect the **`N/6 CLEAN` 6-segment readiness meter**, interactive **`3×2` 6-Lamp Avionics Hardware Annunciator (`APA 7`, `VENUE`, `FULL TEXT`, `DOI`, `CITEKEY`, `PDF FILE`)**, and live amber **tag-collision fault strip** right inside the Item Pane.
2. **Full Hygiene Workspace (`? Guide` built in):** Open **Tools → Library Sentinel: Open Hygiene Workspace…** (or right-click any collection → **Audit Collection Hygiene…**) to review batch APA 7 title diffs, preprint upgrades, missing PDFs, duplicate clusters, **Tag Collisions** (`#llm` vs `#LLM`), **PDF Filenames** (`{{authorYear}} - {{title}}.pdf`), the **Living Frontier** tab, and **Citation Chaser**. Enable the optional **`Hygiene` Item-Tree column** in **Edit → Settings → Library Sentinel**.
3. **In-Reader Citation Chaser:** While reading any PDF in Zotero, select a bibliography line (`12+` characters) and right-click → **Chase Cited Reference (Library Sentinel)…** to parse authors/year/title/DOI locally, verify against Crossref/OpenAlex on click, and import into Zotero with optional OA PDF attachment and bidirectional `dc:relation` linking.
4. **Suite Jump:** Click the top-right **Aporia Atelier** seal to jump straight into the **Aporia Atelier Command Center** when **Taxonomy Triage** is installed.

## Key Capabilities

- **Smart APA 7 Sentence-Case Linter (100% Offline):** Detects Title Case titles on scholarly articles/books/preprints and generates previewable sentence-case replacements while preserving acronyms (`MRI`, `COVID-19`, `LLM`), proper nouns, chemical formulas, and subtitle capitalization after colons/em-dashes.
- **Duplicate & Missing-PDF Auditor (100% Offline):** Computes a bounded `0–100` collection/library hygiene score and groups exact/normalized DOI and title duplicates alongside missing full-text attachments.
- **Non-Destructive Preprint Upgrade Assistant (Opt-In):** Identifies `arXiv`, `bioRxiv`, `medRxiv`, `PsyArXiv`, and `SSRN` items, queries Crossref & OpenAlex on demand for peer-reviewed journal versions, and upgrades metadata while preserving all existing PDFs, highlights, and child notes.
- **In-Reader Citation Chaser & Batch Reference Resolver:** Extracts structured reference tokens from raw bibliography text, flags items already in your Zotero library, resolves open-access PDFs, and writes bidirectional `dc:relation` links back to the source paper.
- **Living Literature Frontier:** Builds an opt-in 3-way OpenAlex frontier & snowballing query (`🎯 Study Seeds`, `🔗 Cited By`, `📚 References`), reconstructs abstracts, filters repository noise, imports directly into `_Frontier_Inbox` (or any Personal/Group collection) with OA PDFs, and stages clean Markdown reading checklists to Share Kits.

## Living Frontier Console & Multi-Reference Bibliography Chaser

1. **Open Living Frontier (`Tools → Library Sentinel` → `Living Frontier` or `[Ⓐ]` Orb → `L0 · Living Frontier`):**
   - Pick any Personal or Shared/Group collection via the **3-Mode `SCOPE:` Browser** to audit **`🎯 Study Seeds`**, or pick any library item to trace **`🔗 Cited By`** (forward citations) and **`📚 References`** (backward bibliography snowballing).
   - Use the **4-Lamp Filter Annunciator** (`LOADED CORPUS`, `OA PDF READY`, `NEW TO LIBRARY`, `HIGH-IMPACT 10+`) and instant local search at `$0.00` network cost.
   - Choose your intake folder via the **3-Mode Destination Browser** (defaulting to **`_Frontier_Inbox`** across Personal or Editable Group libraries) and click **`+ Zotero`** to import metadata + best Open-Access PDF in one click.
2. **Batch `Bibliography Chaser` (`Citation Chaser` tab or PDF Reader right-click → `Chase Cited Reference(s)`):**
   - Highlight or paste `1–25` references at once. `parseBibliographyBlock` automatically heals PDF line-wrap hyphenation, preserves wrapped DOIs, and strips running journal headers/footers.
   - Existing library papers light up immediately offline (`✓ IN LIBRARY · @citekey` with `[Open PDF | ⧉]`), while **`Verify All New (N)`** resolves remaining references via Crossref & OpenAlex for 1-click **`+ Import All Verified (K)`** with bidirectional `dc:relation` citing-paper links.

## Build & Test

```bash
node --test test/*.test.js
python3 build.py
python3 build.py --install /path/to/zotero/profile
```

## Privacy

All APA 7 linting, duplicate detection, reference parsing, and missing-PDF audits run **100% offline**. Crossref and OpenAlex are queried only when you explicitly click a lookup button (transmitting bare DOIs/bibliographic query tokens only).

## Citing in Academic Work (APA 7th & BibTeX)

Machine-readable citation metadata is available in [`CITATION.cff`](CITATION.cff) (used by GitHub's *Cite this repository* sidebar), and offline test scope plus Public Beta limitations are documented in [`TESTING.md`](TESTING.md).

**APA 7th Edition (§10.10 Computer Software):**
> Aporia Atelier. (2026). *Library Sentinel for Zotero 7–11* (Version 1.3.14) [Computer software]. https://github.com/Asstrole/zotero-library-sentinel

**BibTeX:**
```bibtex
@software{aporia_atelier_zotero_library_sentinel_2026,
  author  = {{Aporia Atelier}},
  title   = {Library Sentinel for Zotero 7--11},
  version = {1.3.14},
  year    = {2026},
  url     = {https://github.com/Asstrole/zotero-library-sentinel},
  license = {MIT}
}
```

**Sample Methods-Section Transparency Note (adapt as needed):**
> Literature organization and quote-to-source verification were conducted locally using *Library Sentinel for Zotero 7–11* (Aporia Atelier, 2026). Direct quotations and page locators were verified deterministically against local source documents prior to manuscript compilation. *(If optional LLM features were used, specify the model/provider and note that model outputs were checked against deterministic text-layer matching and researcher review; if offline mode was used, note that zero external LLM or cloud requests were executed.)*

## License

MIT — Copyright (c) 2026 Aporia Atelier.
