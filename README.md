<div align="center">

<img src="docs/aporia-atelier-pill.svg" width="308" alt="Aporia Atelier">
<br>
<img src="docs/aporia-atelier-orb.svg" width="140" alt="Aporia Atelier Emblem (Beta)">
<br>
<img src="docs/release-date-badge.svg" height="26" alt="Public Beta · Zotero 7–11 &amp; Obsidian">

<h1>Library Sentinel</h1>

<img src="docs/layer-badge.svg" height="26" alt="L0 · HYGIENE">

<p><strong>Layer 0 · Literature Discovery &amp; Hygiene Suite Plugin for Aporia Atelier</strong><br>
<sub>Zotero 7–11 · <code>v1.3.15</code> · Local-First · Verbatim-Grounded · Companion: <a href="https://github.com/Asstrole/obsidian-taxonomy-zotero-sync">Obsidian Zotero Desk</a></sub></p>

<p><sub><a href="https://github.com/Asstrole/obsidian-taxonomy-zotero-sync">L0 · Zotero Desk</a> · <strong>L0 · Sentinel</strong> · <a href="https://github.com/Asstrole/zotero-taxonomy-notetaker">L1 · Note-Taker</a> · <a href="https://github.com/Asstrole/zotero-qualitative-studio">L1.5 · Qualitative</a> · <a href="https://github.com/Asstrole/zotero-taxonomy-triage">L2 · Triage</a> · <a href="https://github.com/Asstrole/zotero-taxonomy-constellation">L3 · Constellation</a> · <a href="https://github.com/Asstrole/zotero-evidence-loom">L3.5 · Loom</a> · <a href="https://github.com/Asstrole/zotero-citation-provenance">L4 · Provenance</a> · <a href="https://github.com/Asstrole/zotero-atelier-organon">L5 · Organon</a> · <a href="https://github.com/Asstrole/obsidian-vault-fleet-sync">Fleet Sync</a> · <a href="https://github.com/Asstrole/aporia-atelier-mcp">MCP</a></sub></p>

<p><sub><strong>Jump to:</strong> <a href="#whats-new-in-v1314">What's New</a> · <a href="#installation">Install</a> · <a href="#60-second-quick-start">60s Demo &amp; Quick Start</a> · <a href="#unified-3-tab-library-sentinel-whole-file-harvester--3-mode-broadcast-import">Discovery, Harvester &amp; Chaser</a> · <a href="#key-capabilities">Features</a> · <a href="#privacy">Privacy &amp; Security</a> · <a href="TESTING.md">Testing &amp; Status</a> · <a href="#citing-in-academic-work-apa-7th--bibtex">Cite (APA 7)</a> · <a href="CHANGELOG.md">Changelog</a></sub></p>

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

Unified **3-tab Literature Discovery & Hygiene** cockpit for Zotero 7–11 (**`OpenAlex & Snowballing`** | **`Citation & Bibliography Chaser`** | **`Library Hygiene`**): **Namable Research Sessions (`● SESSION: <Name> ▾`)**, **`📊 PRISMA 2020 Flow Diagram` SVG Lightbox** (`Slate | Light | Paper`, `.svg` / `2× .png` / `.md` / `🎁 Share Kit`) & **5-Section PRISMA Zotero Note / `.md` Reports** with 1-click **`▶ Triage Session (N)`** `L0 → L2` handoff, **`🕳️ Missing From Collection` Co-Citation Frequency Ranker** (`Cited by K/N`), **`📂 Screen .ris / .bib / .nbib` Pre-Import Screening Sandbox**, **Zotero Desktop 2-Document `⚖️ Dual-PDF` Side-by-Side Comparison Stage**, **Persistent Cross-Session `📌 Follow-Up & University Library Proxy Queue`** (`:23119` cross-host Obsidian ⇄ Zotero session/follow-up/UV-lens sync), **Portable 4-Channel `UV Skim` Optical Lens** (`aporia-uv-lens.json`), **6-Engine Citation Chaser + OpenAIRE OA Waterfall**, and **offline Library Hygiene** (including **Broken Linked-File Dry-Run Relinker**, **Scanned/No-Text PDF `ocrmypdf`/Vision Pre-Flight**, and **Fuzzy Tag & Publisher Auto-Tag `type=1` Bulk Cleaner**) — sharing byte-identical `sentinel-core.js` (`cmp -s`) with **Zotero Desk** in Obsidian.

![Library Sentinel Hygiene Linter, Preprint Upgrader & Citation Chaser](docs/sentinel-hygiene-preview.svg)

### What's New in v1.3.15

- **Namable Research Sessions (`● SESSION: <Name> ▾`), `📊 PRISMA 2020 Flow Diagram` SVG Lightbox, `:23119` Cross-Host Sync & `▶ Triage Session (N)` (`L0 → L2`):** Automatically records OpenAlex searches, `🎯 Study Seeds`, `🕳️ Missing From Collection` co-citation sweeps, `📂 Screen .ris / .bib / .nbib` passes, `🔗 Cited By` / `📚 References` snowball hops, file harvests, 4-reason **`✕ Skip`** PRISMA exclusions (`[● Hide Skipped]`), and imports (syncing sessions, `📌 Follow-Up` queues, and `aporia-uv-lens.json` live across **Obsidian ⇄ Zotero over `:23119`**). Open the **`📊 PRISMA 2020 Flow Diagram` SVG Lightbox** (**`Slate | Light | Paper`** themes; **`.svg`**, **`2× .png`**, **`.md`**, and **`🎁 Share Kit`** exports), generate 5-section PRISMA `.md` or Zotero Note reports via **`[📄 Report | ⧉]`**, and hand off the active session's imported cohort straight into **Taxonomy Triage** via **`▶ Triage Session (N)`**.
- **`🕳️ Missing From Collection` Co-Citation Ranker (`Cited by K/N`), `📂 Screen .ris / .bib / .nbib` Sandbox & Zotero `⚖️ Dual-PDF` Stage:** Rank unowned foundational works co-cited most frequently across any Zotero Collection (**`Cited by K/N`**), screen Scopus / WoS / PubMed (`.nbib`) / BibTeX exports in **`📂 Screen .ris / .bib / .nbib`** (`$0.00` library duplicate check + embedded-abstract `UV Skim` before import), and compare two Zotero items side-by-side in Zotero Desktop's 2-Document **`⚖️ Dual-PDF`** Comparison Stage (emitting Provenance-ready Dialectical Pair notes & `dc:relation` links).
- **Expanded `Library Hygiene` — Broken Linked-File Dry-Run Relinker, Scanned-PDF `ocrmypdf`/Vision Pre-Flight & Fuzzy/Auto-Tag (`type=1`) Bulk Cleaner:** Preview and re-root moved OS/NAS linked PDF paths safely, flag image-only scanned/no-text PDFs (`< 45` text chars across `>= 2` pages) for `ocrmypdf` or **Taxonomy Triage** Vision recovery, and bulk-merge fuzzy near-duplicate tags or purge noisy publisher auto-tags (**`type=1`**) without touching manual researcher tags.
- **Persistent Cross-Session `📌 Follow-Up` Queue, Institutional Library Proxy & In-App Article Browser Windows (`[↗ Web | ⧉]`):** **`[● Auto-Queue Imports Missing PDF | ON]`** (plus **`📌 + Follow-Up`** buttons across Sentinel and **Citation Provenance**) tracks paywalled articles and print monographs across **`🔒 Needs PDF`**, **`📕 Book / ILL`**, **`🔎 Verify`**, and **`⏳ Skim Later`** with `$0.00` live library PDF arrival detection (**`✓ PDF Now in Library (@citekey)`**), **`📋 Copy ILL Request`**, and joined **`[↗ Web | ⧉]`** / **`[🏛️ Library Proxy | ⧉]`** openers launching publisher pages inside an in-app Zotero **Article Browser Window** that preserves university SSO login sessions.
- **Portable 4-Channel `UV Skim` Optical Lens (`aporia-uv-lens.json`), `Split PDF` / `⧉ Pop-Out PDF` & 6-Engine Chaser + OpenAIRE Waterfall:** Fluorescent letter-only skimming across **`Query/Seed`**, **`Active Study`**, **`Methods & N=`**, and **`IMRaD Landmarks`** (`🎨 Colors` 8-swatch studio + `+ Term` chips, synced portably across Sentinel abstracts, Zotero 11 PDF Reader's **`6px` right-edge Radar Tick Rail** + `‹ / ›` jumper, `Research Radar`, `Qualitative Studio`, and `Taxonomy Note-Taker`), side-by-side **`Split PDF`** & second-monitor **`⧉ Pop-Out PDF`** workspace pairing, **6-engine Citation Chaser fallback** (Crossref, OpenAlex, Semantic Scholar, Europe PMC, PubMed/NCBI, OpenCitations/DataCite) + **OpenAIRE / Unpaywall OA waterfall**, and result-card **`Journal · Year · FWCI`** + **`✓ PEER-REVIEWED`** corner badges.
- **Unified 3-Tab `Library Sentinel` Cockpit, Whole-File Harvester (`📚 Harvest Refs`) & 7-Channel `Library Hygiene`:** Single-row 3-tab console with `36px` left-folding mode drawers starting results at **Pixel 1**, Whole-File PDF / Zotero Note / local `.pdf`/`.md` Harvester (`Cited N× in text`, 3-Mode Broadcast Import, bidirectional `dc:relation`, 2-Way Trash Undo), 7-channel `Library Hygiene` (`APA 7 TITLES`, `PREPRINTS`, `FULL TEXT PDF`, `DUPLICATES`, `TAG CASE`, `PDF FILENAMES`, `METADATA GAPS`), cross-OS linked-file hardening, `100%` zero-`<select>`/`<menulist>` custom selectors, and upgraded 6-tab `[?]` Visual Studio Guides.

### What's New in v1.3.0

- **1-Click Batch Hygiene Actions (`Merge All Canonical` & `Rename All Visible PDFs`):** Preview and execute batch tag-collision merges across canonical casings and batch PDF filename normalizations directly from the Hygiene Workspace.
- **Interactive `$0.00` Sample Hygiene Demo & Obsidian Right-Sidebar Parity:** Test APA 7 linting, preprint DOI upgrades, duplicate detection, tag collisions, and filename linting on 6 built-in sample records before touching your live library — mirrored 1-to-1 inside **Zotero Desk**'s dockable right-sidebar **Library Sentinel** view in Obsidian (`sentinel-core.js` byte-identical).
- **`📜 L0 Study Chronicle` Integration, `auto/on/off` Chronicle Staleness Watch & `F4` Suite Doctor:** Publishes live `L0 · LIBRARY` hygiene health scores, APA 7 lint counts, tag-collision metrics, and PDF filename audit status to the Zotero Study Chronicle runtime, includes **`auto / on / off`** Study Chronicle staleness watch monitoring, and binds **`F4` Organon Suite Doctor + Privacy Capture Cart** across the Hygiene Workspace and Item Pane.
- **Opt-In Auto-Rename PDFs on Import & Unified Menu Consolidation:** Added `autoRenameOnImport` preference (`Zotero.Notifier` observer cleanly unregistered on shutdown), `L0 · LIBRARY` pipeline stage pill, purple `?` Quick Guide, and full participation in the unified `Aporia Atelier ▸` cascading menu bus.

### What's New in v1.2.1

- **Preview-First Tag Case-Collision Merger & PDF Attachment Filename Linter:** Added `Tag Collisions` (`#llm` vs `#LLM` -> dominant canonical merge) and `PDF Filenames` (`2405.01234v2.pdf` -> `{{authorYear}} - {{title}}.pdf`) tabs powered by shared `sentinel-core.js`.
- **Branded Zotero Settings Pane, Optional `Hygiene` Item-Tree Column & `28×28` Corner Seals:** Registered a dedicated Zotero Preferences pane (protected proper nouns, filename template, polite-pool email, optional `Hygiene` column toggle) and added `28×28` top-right corner seals.

## Installation

1. Download `zotero-library-sentinel.xpi` from the latest GitHub Release.
2. In Zotero 7–11, open **Tools → Plugins**, click the gear icon (`⚙️`), and choose **Install Plugin From File…**.
3. Restart Zotero once if prompted.

## 60-Second Quick Start

1. **Live Item Pane Inspection:** Select any scholarly item in Zotero to inspect the **`N/6 CLEAN` 6-segment readiness meter**, interactive **`3×2` 6-Lamp Avionics Hardware Annunciator (`APA 7`, `VENUE`, `FULL TEXT`, `DOI`, `CITEKEY`, `PDF FILE`)**, and live amber **tag-collision fault strip** right inside the Item Pane.
2. **Unified 3-Tab `Library Sentinel` Workspace (`? Guide` built in):** Open **Tools → Library Sentinel: Literature Discovery & Hygiene…** (or right-click any collection → **Audit Collection Hygiene…**) to switch across **`OpenAlex & Snowballing`**, **`Citation & Bibliography Chaser`**, and **7-channel `Library Hygiene`** (`APA 7 Titles`, `Preprints`, `Full Text PDF`, `Duplicates`, `Tag Case`, `PDF Filenames`, `Metadata Gaps`). Enable the optional **`Hygiene` Item-Tree column** in **Edit → Settings → Library Sentinel**.
3. **PDF Reader `📚 Harvest Refs` & `🧭 Discover` / `🔎 Chase` Selection Bars:** Click **`📚 Harvest Refs`** in Zotero 11's PDF Reader top toolbar (or right-click with zero selection) to harvest all references from the entire PDF at `$0.00` offline, or select text in any PDF or Zotero Note to trigger **`🧭 Discover`** and **`🔎 Chase`** with 3-Mode Broadcast Import and 2-Way Zotero Trash Undo.
4. **Suite Jump:** Click the top-right **Aporia Atelier** seal to jump straight into the **Aporia Atelier Command Center** when **Taxonomy Triage** is installed.

## Key Capabilities

- **Smart APA 7 Sentence-Case Linter (100% Offline):** Detects Title Case titles on scholarly articles/books/preprints and generates previewable sentence-case replacements while preserving acronyms (`MRI`, `COVID-19`, `LLM`), proper nouns, chemical formulas, and subtitle capitalization after colons/em-dashes.
- **Duplicate, Broken-Link, Scanned-PDF & Tag Bulk Auditor (100% Offline):** Computes a bounded `0–100` collection/library hygiene score, groups exact/normalized DOI and title duplicates, previews **Broken Linked-File Dry-Run Relinking**, flags **Scanned/No-Text PDFs** (`ocrmypdf` / Vision pre-flight), and cleans **`#tag` case collisions, fuzzy near-duplicates & publisher auto-tags (`type=1`)**.
- **Zotero Desktop 2-Document `⚖️ Dual-PDF` Side-by-Side Comparison Stage:** Compares two conflicting or complementary Zotero PDFs/items side-by-side (`Supports`, `Contradicts`, `Extends`, `Methodological Critique`) and emits structured Dialectical Pair child notes + bidirectional `dc:relation` links (`1:1` parity with Obsidian Zotero Desk Dual-PDF).
- **Non-Destructive Preprint Upgrade Assistant (Opt-In):** Identifies `arXiv`, `bioRxiv`, `medRxiv`, `PsyArXiv`, and `SSRN` items, queries Crossref & OpenAlex on demand for peer-reviewed journal versions, and upgrades metadata while preserving all existing PDFs, highlights, and child notes.
- **Whole-File Harvester, 6-Engine Citation Chaser & `Split PDF` / `⧉ Pop-Out PDF`:** Harvests full reference sections from library PDFs, Zotero notes, or local `.pdf`/`.md` files (`harvestDocumentReferences`) beside a live **`Split PDF`** Reader (or floating **`⧉ Pop-Out PDF`** second-monitor window), counts `$0.00` `Cited N× in text` frequency, flags owned items (`✓ IN LIBRARY · @citekey`), verifies unowned citations across a **6-engine fallback + OpenAIRE OA waterfall**, opens publisher pages in **`[↗ Web | ⧉]`** In-App Article Browser Windows, and writes bidirectional `dc:relation` links back to the citing paper.
- **OpenAlex Discovery, Namable Research Sessions & Persistent `📌 Follow-Up` Queue:** Runs topic queries, `Study Seeds`, `🔗 Cited By` forward snowballing, and `📚 References` backward snowballing with **`Journal · Year · FWCI`** + **`✓ PEER-REVIEWED`** card badges, portable 4-channel **`UV Skim`** abstract highlighting, **`● SESSION: <Name> ▾`** 5-section PRISMA Zotero Note / `.md` Session Reports, **`✕ Skip`** 4-reason exclusion memory, 1-click **`▶ Triage Session (N)`** `L0 → L2` cohort handoff, and the persistent **`📌 Follow-Up` & University Proxy Queue** (`[🏛️ Library Proxy | ⧉]` + `📋 Copy ILL Request`).

## Unified 3-Tab `Library Sentinel`, Whole-File Harvester & 3-Mode Broadcast Import

1. **Tab 1 — `OpenAlex & Snowballing`, `🕳️ Missing From Collection`, `📂 Screen .ris / .bib / .nbib` & `📊 PRISMA 2020` (`Tools → Library Sentinel` or `[Ⓐ]` Orb):**
   - Open the `36px` left-folding **`Search & Snowball`**, **`Study Seeds`**, or **`Intake Rules`** drawer to search OpenAlex topics, trace **`🔗 Cited By`** / **`📚 References`**, rank **`🕳️ Missing From Collection`** co-citations (**`Cited by K/N`**), or load **`📂 Screen .ris / .bib / .nbib`** pre-import sandboxes (`$0.00` duplicate check + embedded-abstract **`UV Skim`**).
   - Record every search, snowball hop, `.ris`/`.bib` screen, **`✕ Skip`** PRISMA exclusion (`[● Hide Skipped]`), and import automatically under **`● SESSION: <Name> ▾`** (synced live across Obsidian ⇄ Zotero over `:23119`), open the **`📊 PRISMA 2020 Flow Diagram` SVG Lightbox** (`Slate | Light | Paper`; `.svg` / `2× .png` / `.md` / `🎁 Share Kit`), save 5-section **`[📄 Report | ⧉]`** notes, or click **`▶ Triage Session (N)`**.
2. **Tab 2 — 6-Engine `Citation & Bibliography Chaser`, `Split PDF` & `[↗ Web | ⧉]` Article Browsers:**
   - Harvest an entire PDF, Zotero Note, or local `.pdf`/`.md` file in one click (`📚 Harvest Refs` toolbar button, 3-Mode Source Browser, `🔎 Chase` selection bar, or **`🔎 Chase in Sentinel`** from **Citation Provenance**) while reading side-by-side in **`Split PDF`** (with the `6px` `UV Skim` Radar Tick Rail + `‹ / ›` jumper) or floating **`⧉ Pop-Out PDF`** on a second monitor.
   - Owned library items light up at `$0.00` offline (`✓ IN LIBRARY · @citekey`, `📄 PDF Ready`, `Cited N× in text`, `🔗 Link All Owned`), while **`Verify`** queries a **6-engine cascade** (Crossref, OpenAlex, Semantic Scholar, Europe PMC, PubMed/NCBI, OpenCitations/DataCite) plus an **OpenAIRE / Unpaywall OA full-text waterfall** and opens publisher pages inside joined **`[↗ Web | ⧉]`** In-App Article Browser Windows.
3. **Persistent Cross-Session `📌 Follow-Up & Institutional Library Proxy Queue`:**
   - **`[● Auto-Queue Imports Missing PDF | ON]`** (and **`📌 + Follow-Up`** buttons) tracks manual-retrieval items across **`🔒 Needs PDF`**, **`📕 Book / ILL`**, **`🔎 Verify`**, and **`⏳ Skim Later`** — featuring **`$0.00` live library PDF arrival detection** (`✓ PDF Now in Library (@citekey)`), institutional EZproxy / OpenAthens **`[🏛️ Library Proxy | ⧉]`** SSO Article Browser routing, and 1-click **`📋 Copy ILL Request`** slips.

## Build & Test

```bash
node --test test/*.test.js
python3 build.py
python3 build.py --install /path/to/zotero/profile
```

## Privacy

All APA 7 linting, duplicate detection, reference parsing, `UV Skim` optical lens highlighting, and missing-PDF / `📌 Follow-Up` arrival audits run **100% offline**. External bibliographic endpoints (Crossref, OpenAlex, Semantic Scholar, Europe PMC, PubMed/NCBI, OpenCitations/DataCite, OpenAIRE/Unpaywall) and `[↗ Web | ⧉]` / `[🏛️ Library Proxy | ⧉]` article pages are queried only when you explicitly click a lookup or open action (transmitting bare DOIs/bibliographic query tokens only).

## Citing in Academic Work (APA 7th & BibTeX)

Machine-readable citation metadata is available in [`CITATION.cff`](CITATION.cff) (used by GitHub's *Cite this repository* sidebar), and offline test scope plus Public Beta limitations are documented in [`TESTING.md`](TESTING.md).

**APA 7th Edition (§10.10 Computer Software):**
> Aporia Atelier. (2026). *Library Sentinel for Zotero 7–11* (Version 1.3.15) [Computer software]. https://github.com/Asstrole/zotero-library-sentinel

**BibTeX:**
```bibtex
@software{aporia_atelier_zotero_library_sentinel_2026,
  author  = {{Aporia Atelier}},
  title   = {Library Sentinel for Zotero 7--11},
  version = {1.3.15},
  year    = {2026},
  url     = {https://github.com/Asstrole/zotero-library-sentinel},
  license = {MIT}
}
```

**Sample Methods-Section Transparency Note (adapt as needed):**
> Literature organization and quote-to-source verification were conducted locally using *Library Sentinel for Zotero 7–11* (Aporia Atelier, 2026). Direct quotations and page locators were verified deterministically against local source documents prior to manuscript compilation. *(If optional LLM features were used, specify the model/provider and note that model outputs were checked against deterministic text-layer matching and researcher review; if offline mode was used, note that zero external LLM or cloud requests were executed.)*

## License

MIT — Copyright (c) 2026 Aporia Atelier.
