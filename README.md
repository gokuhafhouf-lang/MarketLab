# MarketLab — Digital Marketing Campaign Dashboard

A zero-dependency, client-side **Business Intelligence & Digital Marketing Analytics Dashboard** built with pure HTML, CSS, and vanilla JavaScript. All monetary metrics are formatted in **Tunisian dinars (TND)** with automatic weighted KPI aggregation, interactive HTML5 Canvas charts, campaign comparison, A/B experiment logging, what-if forecasting, and Excel-compatible CSV import/export.

> **Privacy-first by design:** MarketLab runs completely in the browser with no backend, external APIs, trackers, or authentication. All screenshots below use **fictional sample/QA campaign data only**.

---

## Live Demo & Reports

- **Live Demo:** *Deployment pending (will be updated after GitHub Pages publication).*
- **Full QA & Test Report:** [`TEST_REPORT.md`](./TEST_REPORT.md)

---

## Business Problem & Solution

### The Problem
Small marketing teams, freelance media buyers, and Business Intelligence students often track paid campaigns across Meta, Google Ads, TikTok, YouTube, and LinkedIn in disconnected spreadsheets. Common mistakes include:
- **Averaging ratios instead of weighting totals** (e.g., averaging each campaign's ROAS instead of `Total Revenue / Total Ad Spend`), which distorts portfolio performance.
- **Silent spreadsheet errors**, such as `#DIV/0!`, inconsistent rounding, broken UTF-8 encoding, or CSV formula injection risks.
- **Ad-hoc campaign comparisons and unrealistic forecasts** without separating hypothetical projections from historical actuals.

### The Solution
**MarketLab** turns raw campaign totals (`Ad Spend`, `Impressions`, `Clicks`, `Conversions`, `Revenue`) into a structured, reproducible analytics workflow inside the browser:
1. **Accurate weighted KPIs** computed dynamically from filtered totals with safe `N/A` handling for zero denominators.
2. **Visual & comparative analytics** across spend distribution, ROAS break-even tracking, and rule-based campaign comparison.
3. **Structured experimentation & scenario modeling** that clearly distinguishes observed past performance from hypothetical estimates and avoids false statistical significance claims.
4. **Validated data ingestion & export** with UTF-8 BOM CSV exports, preview-first CSV import, duplicate detection, and local backup recovery.

---

## Key Features & Screenshots

### 1. Campaign Overview & Weighted KPIs
Tracks total spend, revenue, net return (`Revenue − Ad Spend`), impressions, clicks, conversions, and 6 weighted marketing KPIs alongside top-performing campaigns ranked by ROAS.

![MarketLab Overview Dashboard](./screenshots/overview-desktop.png)

### 2. Interactive Performance Charts
Custom HiDPI HTML5 Canvas visualizations — *Spend vs. Revenue*, *Spend Share by Platform* donut, *ROAS Performance* with `1.00x` break-even reference line, and *CPC / CPA Efficiency* — all updating dynamically with platform filters and search queries.

![MarketLab Interactive Charts](./screenshots/analytics-charts.png)

### 3. Campaign Comparison, Rule-Based Insights & A/B Testing
Compare any two campaigns side by side across 11 volume and efficiency metrics with percentage differences, green winner highlighting, 4 comparison charts, and objective-driven insights (no external AI APIs). A dedicated **A/B Testing** tab logs hypotheses, controlled variables, primary KPIs, and observed differences with explicit reminders that raw differences do not prove statistical significance.

![MarketLab Compare Campaigns Insights](./screenshots/compare-insights.png)

### 4. Campaign Simulator & Scenario Analysis
Synchronized sliders and numeric inputs project hypothetical clicks, conversions, gross revenue, `Revenue − Ad Spend`, ROAS, and CPA across customizable **Pessimistic**, **Expected**, and **Optimistic** scenarios (with conversion rates capped at `100%`). Saved simulations stay strictly isolated from actual campaign dashboard totals.

![MarketLab Campaign Simulator](./screenshots/campaign-simulator.png)

### 5. Excel-Compatible CSV Import & Export
- **Export CSV** across Campaigns, Comparison, A/B Testing, and Simulation History with UTF-8 BOM, RFC 4180 escaping, millime-consistent decimals, and formula-injection guards (`=`, `+`, `-`, `@`, tab/CR/LF, leading NBSP).
- **Import CSV** with drag-and-drop, comma/semicolon detection, downloadable template, strict row-level validation, duplicate detection (never silently overwrites), and fatal UTF-8 checking.

![MarketLab CSV Import Preview](./screenshots/csv-import-preview.png)

### 6. Responsive Dark-Mode Interface
Designed for desktop (`1920px`, `1366px`, `1280px`), split/tablet (`1024px`, `768px`), and mobile (`390px`, `375px`) with collapsible navigation drawer, horizontally scrollable data tables, keyboard focus traps, and WCAG AA contrast.

![MarketLab Mobile Overview](./screenshots/mobile-overview.png)

---

## Technologies Used

| Layer | Technology |
| --- | --- |
| Markup | Semantic HTML5 (`aria-modal`, `aria-live`, `role="tablist"`, SVG icon sprite) |
| Styling | Pure CSS3 (CSS custom properties, Flexbox, Grid, responsive media queries, reduced-motion support) |
| Logic & State | Vanilla JavaScript (ES6+, strict mode, IIFE module scope, `WeakMap` KPI cache, `DocumentFragment`) |
| Data Visualization | Native HTML5 `<canvas>` 2D API with HiDPI scaling and `ResizeObserver` |
| Persistence | Browser `localStorage` with separate keys for campaigns, A/B experiments, and simulations + `_backup` recovery |
| Security | Strict local Content Security Policy (`<meta http-equiv="Content-Security-Policy">`), `textContent`-only rendering, CSV formula neutralization |
| Automated Testing | Isolated Node.js VM harnesses + browser E2E automation runner |

No frameworks, no build step, no npm runtime dependencies, and no external CDNs.

---

## Marketing KPI Formulas

All campaign-level and filtered-aggregate KPIs are computed directly from base totals:

| KPI | Formula | Interpretation | Direction |
| --- | --- | --- | --- |
| **CTR** | `Clicks / Impressions × 100` | Share of impressions that generated a click | Higher better |
| **CPC** | `Ad Spend / Clicks` | Average cost per click (TND) | Lower better |
| **CPM** | `Ad Spend / Impressions × 1,000` | Cost per 1,000 impressions (TND) | Lower better |
| **CPA** | `Ad Spend / Conversions` | Average cost to acquire one conversion (TND) | Lower better |
| **Conversion Rate (CVR)** | `Conversions / Clicks × 100` | Share of clicks that converted | Higher better |
| **ROAS** | `Revenue / Ad Spend` | Gross revenue earned per 1 TND spent | Higher better |

**Zero-denominator handling:** Whenever a denominator is `0` (e.g., `0` clicks, `0` conversions, or `0` spend), ratios safely return `null` and display as `N/A` rather than `NaN` or `Infinity`.

**Tunisian dinar (TND) precision:** Totals display 2 decimal places (`8,100.00 TND`), while unit-cost KPIs (`CPC`, `CPM`, `CPA`) preserve up to 3 decimal places (millimes, e.g., `0.474 TND`) consistently across tables, charts, insights, and CSV exports using half-away-from-zero rounding (`roundDecimal`).

---

## Business Intelligence Concepts Demonstrated

- **Weighted Ratio Aggregation (avoiding Simpson's / averaging bias):** Portfolio KPIs always recompute from summed `Spend`, `Impressions`, `Clicks`, `Conversions`, and `Revenue` across the active filter slice instead of averaging individual campaign ratios.
- **Funnel & Unit Economics Analysis:** Enforces valid marketing funnels (`Conversions ≤ Clicks ≤ Impressions`) and links acquisition cost (`CPA`) to return efficiency (`ROAS`).
- **Descriptive vs. What-If Analytics:** Clearly separates historical recorded actuals from hypothetical Simulator projections and Scenario Analysis (`Pessimistic` / `Expected` / `Optimistic`).
- **Data Quality & Mini-ETL Pipeline:** Strict type parsing, schema header validation, delimiter detection, UTF-8 decoding, deduplication keys, control-character sanitization, and automatic KPI recalculation on CSV ingestion.
- **Analytical Rigor in Experimentation:** A/B Testing explicitly separates *observed differences* from *statistical significance*, highlighting controlled-variable and randomization prerequisites.
- **Defensive Governance:** Local backups on corrupted storage, quota/availability error messaging, audit-friendly confirmations before destructive actions, and duplicate-submission protection.

---

## Installation & Running Locally

### Option 1 — Run Locally with Python (Recommended)
```bash
git clone https://github.com/gokuhafhouf-lang/MarketLab.git
cd MarketLab
python -m http.server 8765 --bind 127.0.0.1
```
Open `http://127.0.0.1:8765/` in your browser.

### Option 2 — Windows Quick Launcher
Double-click [`start-marketlab.bat`](./start-marketlab.bat) to start the local Python HTTP server on `127.0.0.1:8765` and open MarketLab automatically.

### Option 3 — Static Hosting (GitHub Pages)
Because MarketLab is pure static HTML/CSS/JS with relative asset paths, it works directly on GitHub Pages with no build command required.

> **Tip:** Opening via `http://127.0.0.1` or GitHub Pages keeps `localStorage` persistence consistent across sessions. Opening `index.html` directly over `file://` may isolate or restrict browser storage depending on browser security settings.

### Running Automated Tests (Node.js)
If the `tests/` folder is included in the repository:
```bash
node --check script.js
node tests/verify_marketlab.js
node tests/verify_audit_fixes.js
node tests/verify_security.js
node tests/math_audit_marketlab.js
node tests/perf_500_campaigns.js
```

---

## Testing Results Summary

Detailed test scenarios, expected vs. actual values, discovered bugs, and limitations are documented in [`TEST_REPORT.md`](./TEST_REPORT.md).

| Test Suite | Result | Highlights |
| --- | --- | --- |
| Live Browser E2E QA (`127.0.0.1:8766`) | **22 / 22 executed PASS** *(22 / 23 total, 1 NOT TESTED)* | Input validation, `Day 6 Test` math, CRUD, filters/sort, charts, Compare, A/B, Simulator/Scenarios, CSV import/duplicate detection, reload persistence, responsive layouts (`375px–1920px`), `0` console errors |
| Mathematical Accuracy Audit (`v=28`) | **101 / 101 PASS** | Improved from `88/101` after fixing negative-zero display, IEEE-754 rounding mismatch, cross-view millime precision, `1e-9` ROAS tie-breaking, and `0.0%` winner badges |
| Defensive Security & Error Handling (`v=30`) | **15 / 15 PASS** | CSP directives, XSS-safe rendering, numeric bounds, CSV formula & malformed-file guards, 5 delete confirmations, corrupted JSON backup, `QuotaExceededError` & `SecurityError` handling |
| 500-Campaign Benchmark (Node VM) | **Measured** | `calculateTotals`: `0.05 ms/op` · `sortCampaigns`: `0.49 ms/op` · `buildCampaignsCsv`: `4.49 ms/op` · `analyzeCsvImport`: `6.58 ms/op` · `renderAll` (mock DOM): `17.67 ms/op` |
| Contrast (WCAG AA `≥ 4.5:1`) | **PASS** | Muted text `#8da299`: `6.84:1` surface · `6.36:1` elevated · `5.90:1` hover |

---

## Known Limitations

- **Client-side-only persistence:** Data stays inside one browser's `localStorage` with no cloud sync or authentication. Clearing browser data removes records unless exported to CSV.
- **CSV download byte inspection:** Browser automation confirmed download initiation (`MarketLab_Campaigns_2026-12-23.csv`, `743` B) and toast feedback, while opening downloaded bytes on disk in desktop Excel remains marked `NOT TESTED` in [`TEST_REPORT.md`](./TEST_REPORT.md).
- **Single-browser E2E coverage:** Verified in Chromium-based browser automation; Safari, Firefox, screen readers (NVDA/VoiceOver), and physical mobile devices were not tested.
- **Real-DOM latency at scale:** The `17.67 ms` `renderAll(500)` figure measures JS execution against mocked DOM nodes rather than full browser layout/paint or Canvas rasterization.
- **CSP `'unsafe-inline'` for styles:** Retained so dynamic JS `.style` updates function without a build step (`script-src` remains strictly `'self'`).
- **Monolithic file structure:** Keeping everything in `index.html`, `style.css`, and `script.js` preserves zero-dependency simplicity at the tradeoff of larger source files.

---

## Future Improvements

- Add **Playwright** E2E tests in CI covering real downloaded CSV inspection, multi-tab sync, and full browser 500-row paint timings.
- Add **full-workspace JSON backup/restore** (campaigns, A/B experiments, and simulations in one export).
- Add **table pagination/virtualization** and a *"Top 10 vs. All"* chart toggle for large datasets.
- Modularize `script.js` into ES modules (once dropping the 3-file constraint) and consolidate shared chart axis/grid helpers.
- Add optional **statistical testing calculators** (e.g., chi-square test and sample-size planning) inside A/B Testing.

---

## Development Transparency

MarketLab was designed and built as a **Business Intelligence university student portfolio project** with **AI-assisted development** used iteratively for implementation scaffolding, debugging, code/security auditing, mathematical verification, and documentation refinement. Every formula, architectural choice, and test suite result was executed and verified locally against fictional data, and known untested gaps are transparently documented in [`TEST_REPORT.md`](./TEST_REPORT.md).

---

## License

This project is shared for educational and portfolio purposes.
