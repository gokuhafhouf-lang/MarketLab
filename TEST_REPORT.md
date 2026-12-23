# MarketLab — Quality Assurance & Test Report

**Version Tested:** `script.js?v=30` · `style.css?v=30`  
**Report Date:** December 23, 2026  
**Test Environment:** Isolated local HTTP server (`http://127.0.0.1:8766/`), headless browser automation runner, and isolated Node.js (`v26.13.0`) VM harnesses  
**Production / User Data Impact:** None — all testing used isolated fictional datasets on a separate origin/VM; existing saved `localStorage` data on `127.0.0.1:8765` was never touched.

---

## Executive Summary

| Metric | Result |
| --- | --- |
| **Live Browser E2E Suite (executed)** | **22 / 22 PASS (100.0%)** |
| **Live Browser E2E Suite (all listed items)** | **22 / 23 PASS (95.7%)**, 0 FAIL, 1 NOT TESTED |
| **Mathematical Accuracy Audit (Node VM)** | **101 / 101 PASS (100.0%)** *(improved from 88 / 101 on `v=27`)* |
| **Defensive Security & Error-Handling Suite (Node VM)** | **15 / 15 PASS (100.0%)** |
| **Behavioral & Unit Regression Suites** | **PASS** (`verify_marketlab.js`, `verify_audit_fixes.js`, `audit_marketlab.js`) |
| **Console Errors & CSP Violations (Live Browser)** | **0** observed across all views, modals, and viewports |
| **WCAG AA Muted Contrast (Elevated Surfaces)** | **6.36:1** (`#8da299` on `#141d1a`; up from `4.59:1` / `4.26:1` hover) |

*Scenario count key: `T1` (`4`) + `T2` (`1` scenario, expanded into 6 formula rows) + `T3` (`13` PASS + `1` NOT TESTED `T3j`) + `T4` (`4` breakpoint checks, with `1280x720` and `1024x768` shown as separate rows) = `22` PASS, `1` NOT TESTED (`23` total).*

> **Methodology note:** Playwright was not installed locally in Python or Node, so live browser E2E testing used the built-in browser automation runner against an isolated server origin (`127.0.0.1:8766`). All destructive storage-error, quota, and 500-campaign benchmark tests ran in isolated Node.js VM harnesses so no live browser data was modified.

---

## 1. Project Overview

**MarketLab** is a zero-dependency, client-side Digital Marketing Campaign Dashboard built in pure HTML, CSS, and vanilla JavaScript with all monetary values in **Tunisian dinars (TND)** and client-side persistence via `localStorage`.

| File | Size | Lines | Role |
| --- | ---: | ---: | --- |
| [`index.html`](./index.html) | 97,026 B | 1,693 | Semantic layout, views, modals, SVG icon sprite, strict local CSP |
| [`style.css`](./style.css) | 85,979 B | 4,327 | Dark-mode theme, emerald accents, responsive layouts, accessibility styles |
| [`script.js`](./script.js) | 261,492 B | 6,761 | KPI engine, Canvas charts, Compare, A/B Testing, Simulator, CSV I/O, storage |
| [`start-marketlab.bat`](./start-marketlab.bat) | 1,566 B | 57 | Local Windows launcher starting Python HTTP server on `127.0.0.1:8765` |

---

## 2. Features Tested

- **Dashboard & KPI Calculations:** Weighted aggregate KPIs (`CTR`, `CPC`, `CPM`, `CPA`, `Conversion Rate`, `ROAS`), totals strip, top-performing campaigns ranked by ROAS.
- **Campaign Management (CRUD):** Create, edit, delete with confirmation modal & Undo toast, duplicate submission protection, form validation, zero-denominator handling.
- **Interactive Data Visualizations:** HiDPI HTML5 Canvas charts (`Spend vs. Revenue`, `Platform Spend Share`, `ROAS`, `CPC/CPA Efficiency`, 4 Compare charts, 3 Simulator charts, Scenario Analysis bar chart).
- **Filtering, Search & Sorting:** Platform filters, campaign name search (debounced), multi-metric sorting (`ROAS`, `CTR`, `CPC`, `Revenue`).
- **Compare Campaigns & Automatic Insights:** Side-by-side matrix, `% diff`, green winner highlighting, objective-based rule insights, duplicate selection prevention.
- **A/B Testing Mode:** Experiment logging, observed KPI difference (explicitly distinguishing observation from statistical significance), `localStorage` history, empty-state notice.
- **Campaign Simulator & Scenario Analysis:** Synchronized sliders & numeric inputs, instant projections, custom Pessimistic / Expected / Optimistic scenarios (0–100% CVR cap), Simulation History save/reopen/duplicate/delete.
- **CSV Import & Export:** UTF-8 BOM Excel-compatible exports across Campaigns, Compare, A/B Testing, and Simulation History; drag-and-drop/file CSV import, delimiter detection, preview, row-level validation, duplicate detection, formula-injection escaping.
- **Security & Error Handling:** Content Security Policy (CSP), safe `textContent` rendering, control-char stripping, numeric bounds, malformed CSV guards, corrupted JSON backup recovery, storage error classification (`QuotaExceededError` vs. `SecurityError`).
- **Persistence, Responsiveness & Accessibility:** Reload persistence, cross-tab `storage` sync, viewports from `375px` to `1920px`, keyboard focus traps, ARIA tablist/tabpanel wiring, WCAG AA contrast.

---

## 3. Live Browser End-to-End Test Results (`127.0.0.1:8766`)

### Test 1 — Input Validation (`Add Campaign`)

| ID | Test Scenario | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- |
| T1a | Submit with empty Campaign Name (valid numbers, `Instagram Ads`) | Reject save, display field error, campaign count unchanged (`5`) | Banner: `"Please fix 1 validation issue before saving."` Field error: `"Enter at least 2 characters."` (`aria-invalid="true"`). Count stayed `5`. | **PASS** |
| T1b | Enter negative Ad Spend (`-50`) and submit | Reject save with non-negative error message | Custom validation fired: `"Enter a non-negative TND amount."` (`aria-invalid="true"`). Count stayed `5`. | **PASS** |
| T1c | Type letters (`abc`) into `Ad Spend` and `Clicks`, then submit | Prevent non-numeric entry and reject invalid/empty fields | `<input type="number">` blocked letters natively (`.value === ""`); submit displayed `"Please fix 2 validation issues before saving."` with errors on both fields. Count stayed `5`. | **PASS** |
| T1d | Create `Zero Edge QA` (`Google Ads`, Spend `0`, Impr. `1000`, Clicks `0`, Conv. `0`, Rev. `0`) | Save cleanly with `0`/`N/A`, no `NaN` or `Infinity` | Saved cleanly. Table displayed: `CTR 0.00%`, `CPC N/A`, `CPM 0.00`, `CPA N/A`, `CVR N/A`, `ROAS N/A`. Deleted cleanly afterward via confirmation modal. | **PASS** |

### Test 2 — Mathematical Accuracy (`Day 6 Test`)

**Test Data:** Name `Day 6 Test`, Platform `Instagram Ads` *(MarketLab labels Instagram as `Instagram Ads`)*, Ad Spend `500`, Impressions `50000`, Clicks `2500`, Conversions `100`, Revenue `2000`.

| Metric | Formula | Expected | Actual (Table / Preview / Filtered Overview) | Status |
| --- | --- | --- | --- | --- |
| **CTR** | `2500 / 50000 × 100` | `5%` | `5.00%` | **PASS** |
| **CPC** | `500 / 2500` | `0.20 TND` | `0.20 TND` (`0.20` in table) | **PASS** |
| **CPM** | `500 / 50000 × 1000` | `10 TND` | `10.00 TND` (`10.00` in table) | **PASS** |
| **CPA** | `500 / 100` | `5 TND` | `5.00 TND` (`5.00` in table) | **PASS** |
| **Conversion Rate** | `100 / 2500 × 100` | `4%` | `4.00%` | **PASS** |
| **ROAS** | `2000 / 500` | `4x` | `4.00x` | **PASS** |

Filtered Overview totals (`Instagram` + search `"Day 6 Test"`) matched identically: Spend `500.00 TND`, Revenue `2,000.00 TND`, Net Return `+1,500.00 TND`, Impressions `50,000`, Clicks `2,500`, Conversions `100`.

### Test 3 — Application Functionality

| ID | Test Scenario | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- |
| T3a | Click all 6 sidebar navigation buttons | Switch cleanly to each view with 0 console errors | Headings verified: `Campaign Overview`, `Campaign Directory`, `Performance Analytics`, `Compare Campaigns`, `Campaign Simulator`, `Add Campaign` (`0` errors). | **PASS** |
| T3b | Edit `Day 6 Test` Revenue `2000 → 2500 → 2000` | Metrics recalculate immediately | Updated to `2,500.00` / ROAS `5.00x`, then reverted to `2,000.00` / ROAS `4.00x`. | **PASS** |
| T3c | Submit exact duplicate `Day 6 Test` via Add Campaign | Ask confirmation before duplicating | Modal `"Save duplicate campaign?"` opened; clicking `Cancel` kept count at `6` (`Day 6 Test` count = `1`). | **PASS** |
| T3d | Platform filters, search `"Day 6"`, and sorting | Filter rows accurately and order by selected metric | Instagram `2` rows, Google Ads `1`, All `6`, search `"Day 6"` `1`. Sorting verified exact order for `ROAS (high → low)`, `CTR (high → low)`, `CPC (low → high)`, and `Revenue (high → low)`. | **PASS** |
| T3e | Charts render & respond to filters | Non-zero canvases update dynamically | Overview (`3`) & Analytics (`4`) canvases `width > 0 && height > 0`; `Spend Share` shifted from 5 platforms to `Instagram Ads 100.0% · 500.00 TND` when filtered to `Day 6 Test`. | **PASS** |
| T3f | Compare `Day 6 Test` (A) vs. `Ramadan Flash Sale` (B) | Side-by-side matrix, `% diff`, winners, 4 charts, prevent duplicate selection | Matrix rendered `20` `Better` indicators, 4 charts (`687x256`), insights (`4.84x vs. 4.00x, +21.0%`), and disabled `Day 6 Test` in dropdown B. | **PASS** |
| T3g | Create & save A/B experiment `QA CTA Headline` | Save in `localStorage` and show observed diff | Saved (`A/B Testing 1`, `"1 experiment saved locally"`), observed diff `+47.1%` (`Delta (A − B): +1.60 pts`). | **PASS** |
| T3h | Campaign Simulator & Scenarios (`QA Sim Forecast`, `TikTok Ads`, `1000 / 0.5 / 4% / 100`) | Accurate forecast KPIs, 3 scenarios, 7 charts, save to history | Base: `2,000` clicks, `80` conv., `8,000.00 TND`, `+7,000.00 TND`, `8.00x`, `12.50 TND`. Pessimistic (`+25%` CPC, `−20% rel.` CVR): `1,600`, `51.2`, `5,120.00 TND`, `5.12x`, `19.531 TND`. Optimistic (`−20%` CPC, `+20% rel.` CVR): `2,500`, `120`, `12,000.00 TND`, `12.00x`, `8.333 TND`. Saved (`1 saved`); all 7 canvases rendered. | **PASS** |
| T3i | Click `Export CSV` on Campaigns & inspect buttons on other views | Initiate CSV download + toast; buttons enabled | Download initiated (`MarketLab_Campaigns_2026-12-23.csv`, `743` B), toast `"Exported 6 campaigns to MarketLab_Campaigns_2026-12-23.csv."`. Compare, A/B, and Simulator History export buttons enabled. | **PASS** |
| T3j | Open downloaded CSV bytes on disk / in Excel | Confirm BOM, column alignment & Excel rendering | Sandboxed browser runtime does not expose downloaded file bytes on disk for inspection. *(CSV generation, BOM, escaping & round-trip verified in Node VM tests instead.)* | **NOT TESTED** |
| T3k | Upload `qa_import_test.csv` (1 valid, 1 duplicate, 1 negative) | Preview classifies rows, skips invalid/duplicate by default | Preview (`Comma (,)`, `UTF-8`): `1 ready` (`QA CSV Alpha`), `1 duplicate` (`Day 6 Test`), `1 invalid` (`Bad Neg Row`: `"Ad Spend cannot be negative."`). Import toast: `"Imported 1 campaign. Skipped 2 (1 invalid, 1 duplicate)."` Total `7` rows. | **PASS** |
| T3l | Delete `QA CSV Alpha` (Cancel first, then Confirm) | Cancel preserves row; Confirm deletes + offers Undo | Cancel kept `7` rows; Confirm deleted (`6` rows) with `"Deleted \"QA CSV Alpha\". Undo"` toast. | **PASS** |
| T3m | Full page reload (`page.reload()`) | Persist campaigns, A/B experiments & simulations | `Day 6 Test` (`6` campaigns), `QA CTA Headline` (`1 saved`), and `QA Sim Forecast` (`1 saved`) all persisted. | **PASS** |
| T3n | Console errors & CSP violations across run | Zero errors or CSP violations | `0` console errors across all views, modals, and viewport retests. *(Also checked read-only on `127.0.0.1:8765` with `0` CSP violations.)* | **PASS** |

### Test 4 — Responsive Design

| Viewport | Layout Check | Actual Result | Status |
| --- | --- | --- | --- |
| **Desktop `1920x1080`** | No overflow, charts fit, Simulator 2-col KPIs | `bodyW=1912`, Overview/Campaigns/Simulator clean, 2-col `504px` Simulator cards, `anyClipped=false` | **PASS** |
| **Desktop `1366x900`** | No overflow or KPI clipping | **Initial run failed** on Simulator KPI grid (squished into 3 cols at `<= 1320px`). **Retested PASS after `style.css?v=30`:** `bodyW=1358`, 2-col `325px` cards, `anyClipped=false` | **PASS** *(after fix)* |
| **Compact desktop `1280x720`** | No overflow or KPI clipping | `bodyW=1272`, 2-col `282px` Simulator cards, `anyClipped=false` | **PASS** *(after fix)* |
| **Split desktop / landscape tablet `1024x768`** | No overflow or KPI clipping | `bodyW=1016`, `.sim-layout` stacks to 1 col under `<= 1180px`, 2-col `359px` KPI cards, `anyClipped=false` | **PASS** *(after fix)* |
| **Tablet `768x1024`** | Mobile drawer works, table scrolls inside wrapper | `bodyW=760`, wrapper `686px < table 934px`, drawer toggles cleanly, 2-col `355px` Simulator cards, `anyClipped=false` | **PASS** |
| **Mobile `390x844` & `375x812`** | No page overflow, drawer closes, 1-col KPIs | `bodyW=382` / `367`, table scrolls inside wrapper, drawer opens & closes cleanly, 1-col `346px` Simulator cards at `390px`, `anyClipped=false` | **PASS** |

---

## 4. Automated Node VM Audits & Regression Suites

| Suite | Scope | Result |
| --- | --- | --- |
| `math_audit_marketlab.js` | Core KPIs (24), weighted aggregates (12), Simulator & curve (10), Scenario Analysis (16), `% diff` & tie-breaking (22), rankings & division-by-zero (9), precision & cross-view/CSV consistency (8) | **101 / 101 PASS (0 FAIL)** |
| `verify_security.js` | CSP meta directives, zero DOM/JS XSS sinks & inline `on*=`, form bounds & negative/hex/sci-notation rejection, literal XSS `textContent` rendering, CSV formula guards (`=`, `+`, `-`, `@`, `\t`, `\r`, `\n`, `\u00A0`), malformed CSVs (NUL, `> 5,000` rows, `> 500`-char cell, unclosed quote, dup/missing headers, empty file, invalid UTF-8), 5 delete confirmations, corrupted JSON backup, `SecurityError` + `QuotaExceededError` (codes `22`/`1014`), duplicate submission guards, empty states including `#ab-insufficient-notice` | **15 / 15 PASS (0 FAIL)** |
| `verify_marketlab.js` | Core unit checks (KPIs, CSV builder/parser, formula neutralization, filtering, sorting) | **PASS** |
| `verify_audit_fixes.js` | Fatal UTF-8 decoding, SVG sprite deduplication, consecutive Undo closures, toast cap (`≤ 3`), cross-tab `storage` sync, modal `Tab` focus trap | **PASS** |
| `audit_marketlab.js` | Static HTML/CSS/JS integrity scan | `BAD_LABEL_FOR: []`, `DUP_FUNCTIONS: []`, `MISSING_DOM_IDS: []`, `BUTTON_WITHOUT_TYPE: []` |
| `node --check script.js` | JavaScript syntax check | Exit code `0` |

---

## 5. Bugs Discovered and Fixed

### Live Browser QA (`v=30`)

| Severity | Bug | Root Cause | Fix & Retest |
| --- | --- | --- | --- |
| **Major** | Campaign Simulator KPI cards clipped labels and values (`EST. ...`, `4,0...`, `7,2...`) on `<= 1320px` viewports | `.sim-kpi-grid` (`repeat(2, ...)`) had the same specificity `(0,1,0)` as `@media (max-width: 1320px) { .kpi-grid { repeat(3, ...); } }` later in `style.css`, forcing 3 cramped cards | Raised specificity to `.kpi-grid.sim-kpi-grid` (default 2-col and `<= 440px` 1-col) and added `@media (max-width: 1180px) { .sim-layout { grid-template-columns: 1fr; } }`. Bumped to `style.css?v=30`. Retested PASS at `1920`, `1366`, `1280`, `1024`, `768`, and `390px`. |

### Mathematical Accuracy Audit (`v=27 → v=28`)

| # | Issue | Before (`v=27`) | After (`v=28`) |
| --- | --- | --- | --- |
| 1 | Negative-zero formatting | `-0.00 TND`, `-0.00%`, `-0.00x`, CSV `-0.00` | Normalized via `roundDecimal()` (`0.00`) |
| 2 | `toFixed(2)` vs. `Intl.NumberFormat` rounding mismatch | `0.205` showed `0.21` in UI, `0.20` in CSV; `1.005` showed `1.01` vs. `1.00` | Unified half-away-from-zero `roundDecimal()` |
| 3 | Cross-view & CSV unit-cost precision mismatch | Main table showed `0.205` / `46.875 TND`; Compare, A/B, Insights, Simulator & CSVs rounded to 2 decimals | Standardized `formatUnitTnd()` / `unitDecimals()` everywhere |
| 4 | Floating-point ROAS tie-break bug | `3.0` beat `2.9999999999999996` (higher revenue) | Added `1e-9` epsilon tie tolerance in rankings/comparisons |
| 5 | `0.0%` badge displayed alongside a winner | `100` vs. `100.04` showed `winner: b` with `0.0%` | Prints 2 decimals when `0 < |diffPct| < 0.05` |

### Code Audit & Security/A11y Hardening (`v=26 → v=30`)

- **Critical (`C1`):** Added best-effort `_backup` snapshots and visible warning banners for all three `localStorage` keys when JSON fails or partial entries are dropped (previously experiments/simulations silently reset to `[]`).
- **Major (`M1–M9`):** Fixed consecutive-delete Undo closures (`M1`); added cross-tab `storage` sync (`M2`); exposed all platform filters (`M3`); added 10-campaign chart cap notice (`M4`); improved Simulation History scrolling (`M5`); resolved Compare card and Overview summary-strip truncation (`M6`); fixed blank-first-line delimiter detection, fatal UTF-8 decoding, duplicate header rejection, and formula-prefix round-trip (`M7`); unified strict campaign validation across form, CSV import, and `localStorage` (`M8`); added modal `Tab` focus traps, per-modal focus restoration, KPI caching, debounced search, and active-view-only rendering (`M9`).
- **Minor & Accessibility (`m1–m7`, `v=29`):** Fixed `CONV. RATE` chip spacing, added full ARIA tablist/tabpanel + arrow-key switching, changed toast container to `aria-atomic="false"` with max `3` active toasts, deduplicated inline SVG icons into a sprite, raised muted text contrast from `#768880` (`4.26:1` hover) to `#8da299` (`5.90:1` hover / `6.36:1` elevated).
- **Defensive Security (`v=30`):** Added strict local CSP `<meta>` tag, `stripControlChars()`, numeric upper bounds (`1e12` campaigns, `1e9` budget/AOV, `1e6` CPC), `MAX_IMPORT_ROWS = 5,000`, `MAX_IMPORT_CELL_LENGTH = 500`, NUL-byte and empty-file rejection, `classifyStorageError()` distinguishing quota vs. blocked storage, synchronous duplicate-submission guards across all forms/import, hardened `CSV_FORMULA_PREFIX_RE`, and `#ab-insufficient-notice` empty state.

---

## 6. Performance & Accessibility Results (`perf_500_campaigns.js`)

Measured in an isolated Node.js VM with **500 fictional campaigns** *(1 in-memory mock `localStorage` key seeded during `init()`; zero real browser writes)*:

| Operation | Average Time | Notes |
| --- | ---: | --- |
| `calculateTotals(500)` | **0.05 ms / op** | Avg. of 50 runs |
| `getFilteredCampaigns` (all / search `"promo"` / `platform=Facebook`) | **0.00 ms / op** | Avg. of 50 runs each (sub-0.01 ms) |
| `sortCampaigns(500, roas-desc)` | **0.49 ms / op** | Avg. of 30 runs (WeakMap KPI cache) |
| `getTopCampaignsByRoas(500, 3)` | **0.51 ms / op** | Avg. of 30 runs |
| `renderAll(500, overview)` | **17.67 ms / op** | Avg. of 15 runs (DOM mock + active-view rendering) |
| `buildCampaignsCsv(500)` | **4.49 ms / op** | Avg. of 10 runs (`50,402` bytes, `500` rows) |
| `analyzeCsvImport(500 rows)` | **6.58 ms / op** | Avg. of 5 runs |

### Color Contrast Check (WCAG AA `≥ 4.5:1`)

| Pair | Contrast Ratio | WCAG AA |
| --- | ---: | --- |
| `#768880` (old muted) on `#192420` (hover) | `4.26:1` | FAIL |
| `#8da299` (new muted) on `#0e1513` (surface) | **`6.84:1`** | PASS |
| `#8da299` (new muted) on `#141d1a` (elevated) | **`6.36:1`** | PASS |
| `#8da299` (new muted) on `#192420` (hover) | **`5.90:1`** | PASS |
| `#a1b1aa` (secondary) on `#141d1a` (elevated) | **`7.69:1`** | PASS |
| `#b0bfb8` (secondary) on `#141d1a` (elevated) | **`9.01:1`** | PASS |

---

## 7. Known Limitations & Untested Items

### Untested or Partially Tested
- **Downloaded CSV bytes & desktop Excel round-trip:** Initiation (`MarketLab_Campaigns_2026-12-23.csv`, `743` B) and toast succeeded in the browser, but the sandboxed browser runtime does not expose downloaded files on disk; UTF-8 BOM, escaping, and re-import round-trips were verified in Node VM tests instead.
- **Browser `console.warn` logs:** Non-error warnings are not reported separately from console errors in the browser automation HUD.
- **Real-browser `QuotaExceededError`, `SecurityError`, and corrupted JSON:** Exercised via mocked `localStorage` in Node VM rather than exhausting or corrupting live browser storage.
- **Multi-browser & physical devices:** Tested in Chromium-based browser automation; Safari, Firefox, screen-reader software (NVDA/VoiceOver), and physical touch devices were not tested.
- **Real-DOM paint latency at 500+ campaigns:** The `17.67 ms` `renderAll(500)` measurement reflects JS execution with mocked DOM nodes, not full browser layout/paint or Canvas rasterization.
- **Live two-tab browser sync:** Verified via simulated `window` `storage` event in `verify_audit_fixes.js`, not two simultaneous physical browser tabs.

### Known Product & Technical Limitations
- **Client-side-only persistence:** All data lives in browser `localStorage` with no backend sync, authentication, or multi-device backup. Clearing browser site data deletes records unless exported to CSV.
- **CSP `style-src 'unsafe-inline'`:** Retained because Canvas/UI positioning and dynamic progress/theme styling write inline `.style` properties without a build pipeline.
- **Single-file architecture tradeoff:** `script.js` (6,761 lines) and `style.css` (4,327 lines) remain cohesive and dependency-free, though several functions exceed 60 lines (e.g. `bindEvents`, chart drawers, `analyzeCsvImport`).
- **Minor polish items:**
  - `normalizeStoredExperiment()` strips control characters from `name` and `hypothesis`, while leaving stored `campaignAName`/`campaignBName` as plain strings (still rendered safely via `textContent`).
  - The Campaigns totals strip briefly animates through the prior total after add/edit/delete before settling on the new value.
  - Platform option is labeled `"Instagram Ads"` rather than `"Instagram"`.
  - `start-marketlab.bat` assumes any process listening on port `8765` is MarketLab and uses a fixed 1-second startup delay.
  - Residual unused selectors/helpers flagged by static scan (`matchesPlatformFilter`, duplicate `.data-table th.actions-col, .data-table td.actions-col`, and 6 dynamic-name CSS classes).

---

## 8. Recommendations for Future Improvements

| Priority | Recommendation | Benefit |
| --- | --- | --- |
| **P1** | Install **Playwright** locally (e.g., `npm i -D @playwright/test`) and commit E2E specs asserting real downloaded CSV contents, two-tab sync, and full browser 500-row paint timings | Turns manual/sandbox checks into repeatable CI-ready tests including download inspection |
| **P1** | Add optional **JSON full-workspace backup/restore** (campaigns + A/B experiments + simulation history in one file) | Protects users against browser storage clears and simplifies device migration |
| **P2** | **Paginate or virtualize** the Campaigns table when rows exceed ~50 and allow toggling *"Top 10"* vs. *"All"* on bar charts | Keeps real-browser layout/paint smooth at hundreds or thousands of rows |
| **P2** | Apply `stripControlChars()` to `campaignAName`/`campaignBName` in `normalizeStoredExperiment()` and inspect `start-marketlab.bat` health via HTTP check instead of port-only detection | Closes minor consistency and launcher edge cases |
| **P3** | Modularize `script.js` into ES modules (or add a lightweight dev-time bundler) once the 3-file constraint is lifted, consolidating repeated chart axis/grid helpers | Easier maintenance, smaller modules, and unit-testable imports without runtime dependencies |
| **P3** | Add **real statistical testing tools** (optional chi-square / sample-size calculator) inside A/B Testing with clear assumptions | Extends educational value while preserving MarketLab's honest framing |
