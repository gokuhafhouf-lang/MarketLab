const path = require('path');
const fs = require('fs');
const vm = require('vm');

const src = fs.readFileSync(path.resolve(__dirname, '..', 'script.js'), 'utf8');
const exposed = src.replace(
  'init();\n})();',
  `globalThis.__ML = {
    calculateKPIs, calculateTotals, formatTND, formatAmount, formatUnitTnd, formatUnitAmount,
    formatPercent, formatRoas, formatInt, formatSimCount, formatSimUnitTnd, csvNumberCell,
    COMPARE_METRICS, COMPARE_OBJECTIVES, AB_KPI_META,
    compareMetricValues, relativeDiffPhrase, computeObservedKpiDiff,
    generateCompareInsights, buildComparisonCsv, buildCampaignsCsv,
    buildSimulationHistoryCsv, buildAbExperimentsCsv,
    sortCampaigns, getTopCampaignsByRoas, compareNullable,
    calculateSimulation, buildRevenueCurvePoints, calculateScenarioAnalysis,
    createSimulationRecord, aggregateByPlatform, safeDivide,
    state
  };
  init();
})();`
);

const storageMap = new Map();
const elements = new Map();
function makeEl(id) {
  return {
    id, value: '', textContent: '', className: '', hidden: false, disabled: false,
    dataset: {}, style: { setProperty() {} }, children: [],
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    appendChild(c) { this.children.push(c); return c; },
    append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.children = [...kids]; },
    addEventListener() {}, setAttribute() {}, removeAttribute() {}, remove() {},
    focus() {}, scrollIntoView() {}, reset() {},
    querySelector() { return makeEl('q'); },
    querySelectorAll() { return []; },
    closest() { return makeEl('wrap'); },
    getBoundingClientRect() { return { width: 0, height: 0, left: 0, top: 0 }; },
    parentElement: { getBoundingClientRect() { return { width: 0, height: 0 }; } },
    getContext() { return null; }
  };
}
const sandbox = {
  console, Math, Date, Intl, Number, String, Array, Object, Map, Set, JSON, Error,
  Blob: class Blob { constructor(p) { this.p = p; } },
  URL: { createObjectURL: () => 'blob:mock', revokeObjectURL() {} },
  setTimeout: () => 0, clearTimeout() {},
  window: {
    devicePixelRatio: 1, innerWidth: 1440, innerHeight: 900, addEventListener() {}, scrollTo() {},
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k)
    }
  },
  document: {
    activeElement: null, body: makeEl('body'),
    getElementById(id) { if (!elements.has(id)) elements.set(id, makeEl(id)); return elements.get(id); },
    createElement: (t) => makeEl(t), createTextNode: (t) => ({ textContent: t }),
    querySelectorAll: () => [], addEventListener() {}
  }
};
vm.runInNewContext(exposed, sandbox);
const ML = sandbox.__ML;

const results = [];
function check(group, name, expected, actual, ok) {
  const pass = ok !== undefined ? ok : Object.is(expected, actual);
  results.push({ group, name, expected: String(expected), actual: String(actual), pass });
}
function near(a, b, tol = 1e-9) {
  return typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= tol;
}

// Fictional test dataset (never touches real localStorage)
const dataset = [
  { id: 'c1', name: 'Alpha Search', platform: 'Google Ads', spend: 1000, impressions: 50000, clicks: 2500, conversions: 100, revenue: 5000, createdAt: 4 },
  { id: 'c2', name: 'Beta Millimes', platform: 'Instagram Ads', spend: 205, impressions: 40000, clicks: 1000, conversions: 40, revenue: 820, createdAt: 3 },
  { id: 'c3', name: 'Gamma Loss', platform: 'TikTok Ads', spend: 750, impressions: 300000, clicks: 3000, conversions: 16, revenue: 300, createdAt: 2 },
  { id: 'c4', name: 'Delta ZeroSpend', platform: 'YouTube Ads', spend: 0, impressions: 10000, clicks: 500, conversions: 20, revenue: 900, createdAt: 1 }
];

// --- 1. Core KPI Formulas ---
for (const c of dataset) {
  const k = ML.calculateKPIs(c);
  const expCtr = c.impressions > 0 ? (c.clicks / c.impressions) * 100 : null;
  const expCpc = c.clicks > 0 ? c.spend / c.clicks : null;
  const expCpm = c.impressions > 0 ? (c.spend / c.impressions) * 1000 : null;
  const expCpa = c.conversions > 0 ? c.spend / c.conversions : null;
  const expCvr = c.clicks > 0 ? (c.conversions / c.clicks) * 100 : null;
  const expRoas = c.spend > 0 ? c.revenue / c.spend : null;
  check('Core KPI', `${c.name} CTR`, expCtr, k.ctr, expCtr === null ? k.ctr === null : near(k.ctr, expCtr));
  check('Core KPI', `${c.name} CPC`, expCpc, k.cpc, expCpc === null ? k.cpc === null : near(k.cpc, expCpc));
  check('Core KPI', `${c.name} CPM`, expCpm, k.cpm, expCpm === null ? k.cpm === null : near(k.cpm, expCpm));
  check('Core KPI', `${c.name} CPA`, expCpa, k.cpa, expCpa === null ? k.cpa === null : near(k.cpa, expCpa));
  check('Core KPI', `${c.name} CVR`, expCvr, k.cvr, expCvr === null ? k.cvr === null : near(k.cvr, expCvr));
  check('Core KPI', `${c.name} ROAS`, expRoas, k.roas, expRoas === null ? k.roas === null : near(k.roas, expRoas));
}

// --- 2. Aggregate KPIs (totals vs naive average) ---
const totals = ML.calculateTotals(dataset);
const agg = ML.calculateKPIs(totals);
check('Aggregate', 'Total Spend', 1955, totals.spend);
check('Aggregate', 'Total Impressions', 400000, totals.impressions);
check('Aggregate', 'Total Clicks', 7000, totals.clicks);
check('Aggregate', 'Total Conversions', 176, totals.conversions);
check('Aggregate', 'Total Revenue', 7020, totals.revenue);
check('Aggregate', 'Weighted CTR', ((7000 / 400000) * 100).toFixed(6), agg.ctr.toFixed(6));
check('Aggregate', 'Weighted CPC', (1955 / 7000).toFixed(6), agg.cpc.toFixed(6));
check('Aggregate', 'Weighted CPM', ((1955 / 400000) * 1000).toFixed(6), agg.cpm.toFixed(6));
check('Aggregate', 'Weighted CPA', (1955 / 176).toFixed(6), agg.cpa.toFixed(6));
check('Aggregate', 'Weighted CVR', ((176 / 7000) * 100).toFixed(6), agg.cvr.toFixed(6));
check('Aggregate', 'Weighted ROAS', (7020 / 1955).toFixed(6), agg.roas.toFixed(6));
const paid = dataset.filter((c) => c.spend > 0);
const naiveRoasAvg = paid.reduce((s, c) => s + c.revenue / c.spend, 0) / paid.length;
check('Aggregate', 'Weighted ROAS != Naive Ratio Avg', `!= ${naiveRoasAvg.toFixed(4)}`, agg.roas.toFixed(4), Math.abs(agg.roas - naiveRoasAvg) > 0.1);

// --- 3. Forecasting (Simulator) ---
const simA = ML.calculateSimulation({ budget: '1500', cpc: '0.375', cvr: '4.5', aov: '80' });
check('Forecast', 'Est. Clicks (1500/0.375)', 4000, simA.metrics.clicks, near(simA.metrics.clicks, 4000));
check('Forecast', 'Est. Conversions (4000*4.5%)', 180, simA.metrics.conversions, near(simA.metrics.conversions, 180));
check('Forecast', 'Est. Revenue (180*80)', 14400, simA.metrics.revenue, near(simA.metrics.revenue, 14400));
check('Forecast', 'Rev - Spend (14400-1500)', 12900, simA.metrics.revMinusSpend, near(simA.metrics.revMinusSpend, 12900));
check('Forecast', 'Est. ROAS (14400/1500)', 9.6, simA.metrics.roas, near(simA.metrics.roas, 9.6));
check('Forecast', 'Est. CPA (1500/180)', (1500 / 180).toFixed(6), simA.metrics.cpa.toFixed(6));
const curveA = ML.buildRevenueCurvePoints(simA, 10);
const maxPt = curveA.points[curveA.points.length - 1];
const midPt = curveA.points[5];
check('Forecast', 'Curve mid revenue matches formula', ((midPt.budget / 0.375) * 0.045 * 80).toFixed(6), midPt.revenue.toFixed(6));
check('Forecast', 'Curve slope equals ROAS', simA.metrics.roas.toFixed(9), curveA.slope.toFixed(9));
check('Forecast', 'Curve max point ROAS matches', simA.metrics.roas.toFixed(9), maxPt.roas.toFixed(9));

// Float-sensitive forecast: 0.3 / 0.1 = 2.9999999999999996
const simFloat = ML.calculateSimulation({ budget: '0.3', cpc: '0.1', cvr: '100', aov: '10' });
check('Forecast', 'formatSimCount(0.3/0.1) snaps cleanly to 3', '3', ML.formatSimCount(simFloat.metrics.clicks));

// --- 4. Scenario Analysis ---
const scen = ML.calculateScenarioAnalysis(simA, { pessCpc: '25', pessCvr: '-20', optCpc: '-20', optCvr: '20' });
const [pess, exp, opt] = scen.scenarios;
check('Scenario', 'Pessimistic CPC (+25%)', 0.46875, pess.adjCpc, near(pess.adjCpc, 0.46875));
check('Scenario', 'Pessimistic CVR (-20% rel)', 3.6, pess.adjCvr, near(pess.adjCvr, 3.6));
check('Scenario', 'Pessimistic Clicks', 3200, pess.clicks, near(pess.clicks, 3200));
check('Scenario', 'Pessimistic Conversions', 115.2, pess.conversions, near(pess.conversions, 115.2));
check('Scenario', 'Pessimistic Revenue', 9216, pess.revenue, near(pess.revenue, 9216));
check('Scenario', 'Pessimistic ROAS', 6.144, pess.roas, near(pess.roas, 6.144));
check('Scenario', 'Expected equals base ROAS', 9.6, exp.roas, near(exp.roas, 9.6));
check('Scenario', 'Optimistic CPC (-20%)', 0.3, opt.adjCpc, near(opt.adjCpc, 0.3));
check('Scenario', 'Optimistic CVR (+20% rel)', 5.4, opt.adjCvr, near(opt.adjCvr, 5.4));
check('Scenario', 'Optimistic Clicks', 5000, opt.clicks, near(opt.clicks, 5000));
check('Scenario', 'Optimistic Conversions', 270, opt.conversions, near(opt.conversions, 270));
check('Scenario', 'Optimistic Revenue', 21600, opt.revenue, near(opt.revenue, 21600));
check('Scenario', 'Optimistic ROAS', 14.4, opt.roas, near(opt.roas, 14.4));

const simCapBase = ML.calculateSimulation({ budget: '1000', cpc: '1', cvr: '90', aov: '50' });
const scenCap = ML.calculateScenarioAnalysis(simCapBase, { pessCpc: '25', pessCvr: '-20', optCpc: '-20', optCvr: '20' });
check('Scenario', 'CVR capped at 100% (90%*1.20=108%)', '100 / true', `${scenCap.scenarios[2].adjCvr} / ${scenCap.scenarios[2].cvrCapped}`);

const scenZeroCpc = ML.calculateScenarioAnalysis(simA, { pessCpc: '-100', pessCvr: '0', optCpc: '-20', optCvr: '-100' });
check('Scenario', '-100% CPC adj -> clicks null', null, scenZeroCpc.scenarios[0].clicks);
check('Scenario', '-100% CVR adj -> conversions 0, CPA null', '0 / null', `${scenZeroCpc.scenarios[2].conversions} / ${scenZeroCpc.scenarios[2].cpa}`);

// --- 5. Percentage Differences ---
const d1 = ML.compareMetricValues(5, 4, 'higher');
check('Diff Pct', '5 vs 4 higher -> a / +25.0%', 'a / +25.0%', `${d1.winner} / ${d1.diffText}`);
const d2 = ML.compareMetricValues(0.2, 0.4, 'lower');
check('Diff Pct', '0.2 vs 0.4 lower -> a / -50.0%', 'a / -50.0%', `${d2.winner} / ${d2.diffText}`);
const d3 = ML.compareMetricValues(100, 100.04, 'higher');
check('Diff Pct', 'Tiny diff 100 vs 100.04 (winner vs -0.04% label)', 'b / -0.04%', `${d3.winner} / ${d3.diffText}`);
const d4 = ML.compareMetricValues(500, 0, 'higher');
check('Diff Pct', '500 vs 0 -> a / N/A (vs. 0)', 'a / N/A (vs. 0)', `${d4.winner} / ${d4.diffText}`);
const d5 = ML.compareMetricValues(null, 5, 'higher');
check('Diff Pct', 'null vs 5 -> null / N/A', 'null / N/A', `${d5.winner} / ${d5.diffText}`);
const abZero = ML.computeObservedKpiDiff(2.5, 0, 'roas');
check('Diff Pct', 'A/B 2.5 vs 0 -> N/A (vs. 0)', 'N/A (vs. 0)', abZero.diffText);
const insRevZero = ML.relativeDiffPhrase(500, 0);
check('Diff Pct', 'Insights 500 vs 0 -> N/A vs. 0', 'N/A vs. 0', insRevZero.pill);

// --- 6. Campaign Rankings (including float tie-break!) ---
const top3 = ML.getTopCampaignsByRoas(dataset, 3);
check('Ranking', 'Top 3 excludes zero-spend', 'Alpha Search,Beta Millimes,Gamma Loss', top3.map((x) => x.campaign.name).join(','));
// Float tie-break test: 0.3/0.1 = 2.9999999999999996 vs 300/100 = 3.0; give lower-float higher revenue to expose bug!
const floatTie = [
  { id: 'ft1', name: 'A LowerRev Exact3', platform: 'Meta Ads', spend: 100, revenue: 300, impressions: 100, clicks: 10, conversions: 1, createdAt: 1 },
  { id: 'ft2', name: 'B HigherRev Float3', platform: 'Meta Ads', spend: 1.4, revenue: 4.2, impressions: 100, clicks: 10, conversions: 1, createdAt: 2 },
  // Construct exact case: 29/10 = 2.9 vs 0.29/0.1 = 2.8999999999999995, give B higher revenue using integers/decimals:
  { id: 'ft3', name: 'C LowerRev 0.3/0.1', platform: 'Meta Ads', spend: 0.7, revenue: 2.1, impressions: 100, clicks: 10, conversions: 1, createdAt: 3 },
  { id: 'ft4', name: 'D HigherRev 1.4*0.3/0.14', platform: 'Meta Ads', spend: 0.14, revenue: 0.42, impressions: 100, clicks: 10, conversions: 1, createdAt: 4 }
];
// Find an exact pair where revA/spendA > revB/spendB only by ~1e-16 while revB > revA
const rExact = 3 / 1;
const rFloatLow = 0.3 / 0.1; // 2.9999999999999996 < 3
const tiePair = [
  { id: 't1', name: 'Exact3 LowRev', platform: 'Meta Ads', spend: 1, revenue: 3, impressions: 10, clicks: 1, conversions: 1, createdAt: 1 },
  { id: 't2', name: 'Float3 HighRev', platform: 'Meta Ads', spend: 100, revenue: 300 * (rFloatLow / 3), impressions: 10, clicks: 1, conversions: 1, createdAt: 2 }
];
const rankedTie = ML.getTopCampaignsByRoas(tiePair, 2);
check('Ranking', 'Float epsilon tie-break (ROAS 3 vs 2.9999999999999996, higher rev wins)', 'Float3 HighRev', rankedTie[0].campaign.name);

// Exact decimal-pair test without scaling tricks: 0.28/0.14 = 2 vs (0.28*3)/0.42 -> check 0.6/0.2 vs 300/100
check('Ranking', '0.3/0.1 vs 300/100 exact float diff', '0 (equal)', `${(0.3 / 0.1) - (300 / 100)}`, Math.abs((0.3 / 0.1) - (300 / 100)) < 1e-9);

// Null sorting last for CPC asc/desc, CPA asc, CTR desc, ROAS desc
const zeroAll = { id: 'z0', name: 'All Zero', platform: 'Other', spend: 0, revenue: 0, impressions: 0, clicks: 0, conversions: 0, createdAt: 99 };
for (const sortMode of ['roas-desc', 'ctr-desc', 'cpc-asc', 'cpc-desc', 'cpa-asc']) {
  ML.state.sortBy = sortMode;
  const sorted = ML.sortCampaigns([zeroAll, ...dataset]);
  if (sortMode === 'roas-desc') {
    const lastTwo = sorted.slice(-2).map((c) => c.name).sort().join(',');
    check('Ranking', `Nulls sort last on ${sortMode}`, 'All Zero,Delta ZeroSpend', lastTwo);
  } else {
    check('Ranking', `Null sorts last on ${sortMode}`, 'All Zero', sorted[sorted.length - 1].name);
  }
}

// --- 7. Division by Zero ---
const kZero = ML.calculateKPIs(zeroAll);
for (const key of ['ctr', 'cpc', 'cpm', 'cpa', 'cvr', 'roas']) {
  check('DivZero', `All-zero ${key}`, null, kZero[key]);
}
const kFree = ML.calculateKPIs(dataset[3]); // spend 0, clicks 500, conv 20, rev 900
check('DivZero', 'Spend=0 -> ROAS null', null, kFree.roas);
check('DivZero', 'Spend=0 -> CPC 0', 0, kFree.cpc);
check('DivZero', 'Spend=0 -> CPM 0', 0, kFree.cpm);
check('DivZero', 'Spend=0 -> CPA 0', 0, kFree.cpa);

// --- 8. Decimal Precision & Rounding ---
check('Precision', 'formatTND(-0.001) avoids -0.00 TND', '0.00 TND', ML.formatTND(-0.001));
check('Precision', 'formatPercent(-0.001) avoids -0.00%', '0.00%', ML.formatPercent(-0.001));
check('Precision', 'formatRoas(-0.001) avoids -0.00x', '0.00x', ML.formatRoas(-0.001));
check('Precision', 'csvNumberCell(-0.001, 2) avoids -0.00', '0.00', ML.csvNumberCell(-0.001, 2));
check('Precision', 'formatTND(0.205) == csvNumberCell(0.205, 2)', '0.21 TND vs 0.21', `${ML.formatTND(0.205)} vs ${ML.csvNumberCell(0.205, 2)}`, ML.formatTND(0.205) === '0.21 TND' && ML.csvNumberCell(0.205, 2) === '0.21');
check('Precision', 'formatTND(1.005) == csvNumberCell(1.005, 2)', '1.01 TND vs 1.01', `${ML.formatTND(1.005)} vs ${ML.csvNumberCell(1.005, 2)}`, ML.formatTND(1.005) === '1.01 TND' && ML.csvNumberCell(1.005, 2) === '1.01');
check('Precision', 'formatTND(12.3 - 12.1)', '0.20 TND', ML.formatTND(12.3 - 12.1));
check('Precision', 'formatUnitTnd(0.205) keeps millimes', '0.205 TND', ML.formatUnitTnd(0.205));
check('Precision', 'formatUnitTnd(0.45) stays 2 decimals', '0.45 TND', ML.formatUnitTnd(0.45));

// --- 9. Consistency Across Views, Charts & CSV Exports ---
const beta = dataset[1]; // spend 205, clicks 1000, impr 40000, conv 40 -> CPC = 0.205!
const betaK = ML.calculateKPIs(beta);
const cmpCpcMeta = ML.COMPARE_METRICS.find((m) => m.key === 'cpc');
const abCpcMeta = ML.AB_KPI_META.cpc;
const mainTableCpc = ML.formatUnitTnd(betaK.cpc);
const compareTableCpc = cmpCpcMeta.format(betaK.cpc);
const abCpc = abCpcMeta.format(betaK.cpc);
const csvBeta = ML.buildCampaignsCsv([beta]).csv.slice(1).split('\r\n')[1].split(',');
check('Consistency', 'Main Table CPC == Compare Table CPC (0.205)', mainTableCpc, compareTableCpc);
check('Consistency', 'Main Table CPC == A/B Testing CPC (0.205)', mainTableCpc, abCpc);
check('Consistency', 'Main Table CPC == Campaigns CSV CPC', '0.205', csvBeta[8]);
const cmpCsvBeta = ML.buildComparisonCsv(beta, dataset[0], 'cpa').csv.slice(1).split('\r\n');
const cmpCsvCpcRow = cmpCsvBeta.find((r) => r.includes('"CPC"')).split(',');
check('Consistency', 'Main Table CPC == Comparison CSV CPC', '0.205', cmpCsvCpcRow[6]);
check('Consistency', 'Insights CPA fmt == Main Table CPA fmt (gamma: 46.875)', ML.formatUnitTnd(750 / 16), ML.COMPARE_OBJECTIVES.cpa.format(750 / 16));

// Print summary table
const passed = results.filter((r) => r.pass).length;
const failed = results.filter((r) => !r.pass);
console.log(`TOTAL TESTS: ${results.length} | PASS: ${passed} | FAIL: ${failed.length}`);
console.log('\n--- FAILED CHECKS (EXPECTED vs ACTUAL) ---');
for (const f of failed) {
  console.log(`[FAIL] [${f.group}] ${f.name} | Expected: ${f.expected} | Actual: ${f.actual}`);
}
console.log('\n--- ALL CHECKS SAMPLE ---');
for (const r of results) {
  if (r.pass) console.log(`[PASS] [${r.group}] ${r.name} | Expected: ${r.expected} | Actual: ${r.actual}`);
}
