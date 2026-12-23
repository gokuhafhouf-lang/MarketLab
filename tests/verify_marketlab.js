const path = require('path');
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

// Load script.js and expose internals strictly in a test VM (never modifies app code)
const src = fs.readFileSync(path.resolve(__dirname, '..', 'script.js'), 'utf8');
const exposed = src.replace(
  'init();\n})();',
  `globalThis.__ML = {
    createSampleCampaigns, calculateKPIs, calculateTotals, formatTND,
    formatPercent, formatRoas, formatInt, validateCampaignInput,
    normalizeStoredCampaign, csvCell, csvNumberCell, getExportFilename, buildCampaignsCsv,
    getCampaignsForExport, detectCsvDelimiter, parseCsvRecords, parseImportNumber,
    resolveImportPlatform, analyzeCsvImport, executeCsvImport, buildImportTemplateCsv,
    buildComparisonCsv, buildSimulationHistoryCsv, buildAbExperimentsCsv, compareNullable, safeDivide,
    loadCampaignsFromStorage, saveCampaignsToStorage,
    matchesPlatformFilter, getFilteredCampaigns, sortCampaigns,
    getTopCampaignsByRoas, compareMetricValues, ensureValidCompareSelections,
    generateCompareInsights, computeObservedKpiDiff, validateAbExperimentInput,
    loadExperimentsFromStorage, saveExperimentsToStorage,
    calculateSimulation, buildRevenueCurvePoints, calculateScenarioAnalysis,
    createSimulationRecord, duplicateSimulationRecord, normalizeStoredSimulation,
    loadSimulationsFromStorage, saveSimulationsToStorage,
    formatSimUnitTnd, formatSimCount, formatUnitTnd, formatUnitAmount,
    computeRelativeDiffPct, stripCsvFormulaGuard, parseStrictNumber,
    generateId, trapModalFocus, updateChartCapSubtitle,
    promptDeleteCampaign, promptDeleteExperiment, promptDeleteSimulation,
    state
  };
  init();
})();`
);

function makeElement(id) {
  return {
    id,
    value: '',
    textContent: '',
    innerHTML: '',
    hidden: false,
    dataset: {},
    style: { setProperty() {} },
    classList: {
      add() {}, remove() {}, toggle() {}, contains() { return false; }
    },
    children: [],
    appendChild(child) { this.children.push(child); return child; },
    append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.children = [...kids]; },
    addEventListener() {},
    setAttribute() {},
    removeAttribute() {},
    remove() {},
    focus() {},
    scrollIntoView() {},
    reset() {},
    querySelector() { return makeElement('q'); },
    querySelectorAll() { return []; },
    closest() { return makeElement('closest'); },
    getBoundingClientRect() { return { width: 0, height: 0, left: 0, top: 0 }; },
    parentElement: { getBoundingClientRect() { return { width: 0, height: 0 }; } },
    getContext() { return null; }
  };
}

const storageMap = new Map();
const elements = new Map();
const sandbox = {
  console,
  Math,
  Date,
  Intl,
  Number,
  String,
  Array,
  Object,
  Map,
  Set,
  JSON,
  Error,
  Blob: class Blob { constructor(parts) { this.parts = parts; } },
  URL: { createObjectURL: () => 'blob:mock', revokeObjectURL() {} },
  setTimeout: () => 0,
  clearTimeout() {},
  window: {
    devicePixelRatio: 1,
    innerWidth: 1440,
    innerHeight: 900,
    addEventListener() {},
    scrollTo() {},
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k)
    }
  },
  document: {
    activeElement: null,
    body: makeElement('body'),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeElement(id));
      return elements.get(id);
    },
    createElement: (tag) => makeElement(tag),
    createTextNode: (t) => ({ textContent: t }),
    querySelectorAll: () => [],
    addEventListener() {}
  }
};

vm.runInNewContext(exposed, sandbox);
const ML = sandbox.__ML;

// 1. Sample campaigns count & totals
const samples = ML.createSampleCampaigns();
assert.strictEqual(samples.length, 5, 'Should have exactly 5 sample campaigns');
const totals = ML.calculateTotals(samples);
assert.strictEqual(totals.spend, 8100);
assert.strictEqual(totals.impressions, 623000);
assert.strictEqual(totals.clicks, 17078);
assert.strictEqual(totals.conversions, 496);
assert.strictEqual(totals.revenue, 30200);

// 2. Weighted KPI accuracy
const agg = ML.calculateKPIs(totals);
assert.strictEqual(ML.formatPercent(agg.ctr), '2.74%');
assert.strictEqual(ML.formatTND(agg.cpc), '0.47 TND');
assert.strictEqual(ML.formatTND(agg.cpm), '13.00 TND');
assert.strictEqual(ML.formatTND(agg.cpa), '16.33 TND');
assert.strictEqual(ML.formatPercent(agg.cvr), '2.90%');
assert.strictEqual(ML.formatRoas(agg.roas), '3.73x');
assert.strictEqual(ML.formatTND(agg.netReturn, true), '+22,100.00 TND');

// 3. Division-by-zero handling (all zeros)
const zeroKpis = ML.calculateKPIs({ spend: 0, impressions: 0, clicks: 0, conversions: 0, revenue: 0 });
assert.strictEqual(zeroKpis.ctr, null);
assert.strictEqual(zeroKpis.cpc, null);
assert.strictEqual(zeroKpis.cpm, null);
assert.strictEqual(zeroKpis.cpa, null);
assert.strictEqual(zeroKpis.cvr, null);
assert.strictEqual(zeroKpis.roas, null);
assert.strictEqual(ML.formatTND(zeroKpis.cpc), 'N/A');
assert.strictEqual(ML.formatRoas(zeroKpis.roas), 'N/A');
assert.strictEqual(ML.formatPercent(zeroKpis.ctr), 'N/A');

// Partial zero (spend 0, non-zero clicks & revenue)
const freeTraffic = ML.calculateKPIs({ spend: 0, impressions: 1000, clicks: 50, conversions: 5, revenue: 500 });
assert.strictEqual(ML.formatPercent(freeTraffic.ctr), '5.00%');
assert.strictEqual(ML.formatTND(freeTraffic.cpc), '0.00 TND');
assert.strictEqual(ML.formatRoas(freeTraffic.roas), 'N/A');

// 4. Validation rules
assert.strictEqual(ML.validateCampaignInput({
  name: 'A', platform: 'Meta Ads', spend: '10', revenue: '20', impressions: '100', clicks: '5', conversions: '1'
}).isValid, false, 'Short name rejected');

assert.strictEqual(ML.validateCampaignInput({
  name: 'Bad Platform', platform: 'FakeAds', spend: '10', revenue: '20', impressions: '100', clicks: '5', conversions: '1'
}).isValid, false, 'Invalid platform rejected');

assert.strictEqual(ML.validateCampaignInput({
  name: 'Negative Spend', platform: 'Meta Ads', spend: '-5', revenue: '20', impressions: '100', clicks: '5', conversions: '1'
}).isValid, false, 'Negative spend rejected');

assert.strictEqual(ML.validateCampaignInput({
  name: 'Fractional Clicks', platform: 'Meta Ads', spend: '10', revenue: '20', impressions: '100', clicks: '5.5', conversions: '1'
}).isValid, false, 'Fractional clicks rejected');

assert.strictEqual(ML.validateCampaignInput({
  name: 'Impossible Clicks', platform: 'Meta Ads', spend: '10', revenue: '20', impressions: '50', clicks: '80', conversions: '1'
}).isValid, false, 'Clicks > impressions rejected');

assert.strictEqual(ML.validateCampaignInput({
  name: 'Impossible Conv', platform: 'Meta Ads', spend: '10', revenue: '20', impressions: '100', clicks: '5', conversions: '9'
}).isValid, false, 'Conversions > clicks rejected');

assert.strictEqual(ML.validateCampaignInput({
  name: 'Zero Edge Test', platform: 'Google Ads', spend: '0', revenue: '0', impressions: '0', clicks: '0', conversions: '0'
}).isValid, true, 'All-zero valid campaign allowed');

// 5. CSV formula injection guard
assert.strictEqual(ML.csvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
assert.strictEqual(ML.csvCell('Ramadan "Sale"'), `"Ramadan ""Sale"""`);

// 6. Null sorting always last
assert.strictEqual(ML.compareNullable(null, 5, 'asc'), 1);
assert.strictEqual(ML.compareNullable(null, 5, 'desc'), 1);
assert.strictEqual(ML.compareNullable(2, 5, 'asc') < 0, true);
assert.strictEqual(ML.compareNullable(2, 5, 'desc') > 0, true);

// 7. Storage respects empty array vs corrupt JSON vs missing key
storageMap.set('marketlab_campaigns_v1', '[]');
assert.deepStrictEqual(ML.loadCampaignsFromStorage(), []);
storageMap.set('marketlab_campaigns_v1', '{broken json');
assert.strictEqual(ML.loadCampaignsFromStorage().length, 5);
storageMap.delete('marketlab_campaigns_v1');
assert.strictEqual(ML.loadCampaignsFromStorage().length, 5);

// 8. Platform filter aliases, name-only search, CPC/CTR/Revenue/ROAS sort & Top-Performing ranking
assert.strictEqual(ML.matchesPlatformFilter('Instagram Ads', 'Instagram'), true);
assert.strictEqual(ML.matchesPlatformFilter('Meta Ads', 'Facebook'), true);
assert.strictEqual(ML.matchesPlatformFilter('Facebook Ads', 'Facebook'), true);
assert.strictEqual(ML.matchesPlatformFilter('TikTok Ads', 'TikTok'), true);
assert.strictEqual(ML.matchesPlatformFilter('YouTube Ads', 'YouTube'), true);
assert.strictEqual(ML.matchesPlatformFilter('Google Ads', 'Google Ads'), true);
assert.strictEqual(ML.matchesPlatformFilter('LinkedIn Ads', 'Google Ads'), false);

// Name-only search (searching "Meta" should NOT match "Ramadan Flash Sale")
ML.state.campaigns = samples;
ML.state.platformFilter = 'all';
ML.state.searchQuery = 'Meta';
assert.strictEqual(ML.getFilteredCampaigns().length, 0);
ML.state.searchQuery = 'Ramadan';
assert.strictEqual(ML.getFilteredCampaigns().length, 1);
ML.state.searchQuery = '';

// CPC sorting (low -> high and high -> low, null always last)
const withZero = [...samples, { id: 'z', name: 'Zero Click', platform: 'YouTube Ads', spend: 50, revenue: 0, impressions: 100, clicks: 0, conversions: 0, createdAt: 999 }];
ML.state.sortBy = 'cpc-asc';
const byCpcAsc = ML.sortCampaigns(withZero);
assert.strictEqual(byCpcAsc[0].name, 'Summer Collection Reels', 'Lowest CPC should be TikTok (~0.24 TND)');
assert.strictEqual(byCpcAsc[byCpcAsc.length - 1].name, 'Zero Click', 'Null CPC must sort last');

ML.state.sortBy = 'cpc-desc';
const byCpcDesc = ML.sortCampaigns(withZero);
assert.strictEqual(byCpcDesc[0].name, 'B2B SaaS Lead Gen', 'Highest CPC should be LinkedIn (~2.18 TND)');
assert.strictEqual(byCpcDesc[byCpcDesc.length - 1].name, 'Zero Click', 'Null CPC must sort last on desc too');

ML.state.sortBy = 'roas-desc';
assert.strictEqual(ML.sortCampaigns(samples)[0].name, 'Search Brand & Electronics');
ML.state.sortBy = 'revenue-desc';
assert.strictEqual(ML.sortCampaigns(samples)[0].name, 'Ramadan Flash Sale');
ML.state.sortBy = 'ctr-desc';
assert.strictEqual(ML.sortCampaigns(samples)[0].name, 'Search Brand & Electronics');

// Top 3 ranked by ROAS (excluding spend=0 / roas=null)
const top3 = ML.getTopCampaignsByRoas([...samples, { id: 'free', name: 'Organic', platform: 'Google Ads', spend: 0, revenue: 9999, impressions: 100, clicks: 10, conversions: 1, createdAt: 1 }], 3);
assert.deepStrictEqual(top3.map((x) => x.campaign.name), [
  'Search Brand & Electronics',
  'Ramadan Flash Sale',
  'Summer Collection Reels'
]);

// Weighted aggregate KPIs MUST come from totals, NOT naive average of campaign ratios
const avgRoas = samples.reduce((s, c) => s + c.revenue / c.spend, 0) / samples.length;
assert.notStrictEqual(agg.roas.toFixed(2), avgRoas.toFixed(2), 'Weighted ROAS differs from unweighted ratio average');
assert.strictEqual(agg.roas.toFixed(2), '3.73');
assert.strictEqual(avgRoas.toFixed(2), '3.29');

// 9. Compare Campaigns math: higher, lower, neutral, tie, null, and division-by-zero
const higherWinA = ML.compareMetricValues(5.34, 4.84, 'higher');
assert.strictEqual(higherWinA.winner, 'a');
assert.strictEqual(higherWinA.diffText, '+10.3%');

const lowerWinB = ML.compareMetricValues(0.51, 0.40, 'lower');
assert.strictEqual(lowerWinB.winner, 'b');
assert.strictEqual(lowerWinB.diffText, '+27.5%');

const lowerWinA = ML.compareMetricValues(0.20, 0.40, 'lower');
assert.strictEqual(lowerWinA.winner, 'a');
assert.strictEqual(lowerWinA.diffText, '-50.0%');

const spendNeutral = ML.compareMetricValues(2500, 1800, 'neutral');
assert.strictEqual(spendNeutral.winner, null, 'Ad spend must be neutral (no winner)');
assert.strictEqual(spendNeutral.diffText, '+38.9%');
assert.strictEqual(spendNeutral.diffClass, 'compare-diff-neutral');

const tieRes = ML.compareMetricValues(3.5, 3.5, 'higher');
assert.strictEqual(tieRes.winner, 'tie');
assert.strictEqual(tieRes.diffText, '0.0% · Equal');

const spendTie = ML.compareMetricValues(1000, 1000, 'neutral');
assert.strictEqual(spendTie.winner, null);
assert.strictEqual(spendTie.diffText, '0.0% · Equal');

const divZero = ML.compareMetricValues(100, 0, 'higher');
assert.strictEqual(divZero.winner, 'a');
assert.strictEqual(divZero.diffPct, null);
assert.strictEqual(divZero.diffText, 'N/A (vs. 0)');

const nullRes = ML.compareMetricValues(null, 2.5, 'higher');
assert.strictEqual(nullRes.winner, null);
assert.strictEqual(nullRes.diffText, 'N/A');

// Prevent selecting the same campaign twice & <2 campaign guard
ML.state.campaigns = [samples[0]];
assert.strictEqual(ML.ensureValidCompareSelections(), false);

ML.state.campaigns = samples;
ML.state.compareIdA = samples[0].id;
ML.state.compareIdB = samples[0].id;
assert.strictEqual(ML.ensureValidCompareSelections(), true);
assert.notStrictEqual(ML.state.compareIdA, ML.state.compareIdB);

// 10. Automatic Insights rules: all 5 objectives, swap symmetry, tie, insufficient data
const campGoogle = samples.find((c) => c.platform === 'Google Ads');
const campMeta = samples.find((c) => c.platform === 'Meta Ads');
const kGoogle = ML.calculateKPIs(campGoogle);
const kMeta = ML.calculateKPIs(campMeta);

const expectedWinners = {
  revenue: { slot: 'b', pill: '+25.8% higher', name: 'Ramadan Flash Sale' },
  roas: { slot: 'a', pill: '+10.4% higher', name: 'Search Brand & Electronics' },
  cpa: { slot: 'b', pill: '6.6% lower', name: 'Ramadan Flash Sale' },
  ctr: { slot: 'a', pill: '+61.8% higher', name: 'Search Brand & Electronics' },
  cvr: { slot: 'a', pill: '+20.2% higher', name: 'Search Brand & Electronics' }
};

for (const [objKey, exp] of Object.entries(expectedWinners)) {
  const res = ML.generateCompareInsights(campGoogle, campMeta, kGoogle, kMeta, objKey);
  assert.strictEqual(res.status, 'winner', `${objKey} should produce a winner`);
  assert.strictEqual(res.winnerSlot, exp.slot, `${objKey} winnerSlot mismatch`);
  assert.strictEqual(res.pillText, exp.pill, `${objKey} pillText mismatch`);
  assert.ok(res.verdictTitle.includes(exp.name), `${objKey} verdict should name ${exp.name}`);
  assert.ok(res.observations.length >= 3 && res.observations.length <= 5, `${objKey} observation count ${res.observations.length}`);
  assert.ok(!res.explanation.includes('NaN') && !res.explanation.includes('Infinity'));
  res.observations.forEach((line) => {
    assert.ok(!line.includes('NaN') && !line.includes('Infinity'), `Bad number in ${objKey}: ${line}`);
  });

  // Swap symmetry: flipping A & B must keep the exact same winning campaign name and pill
  const swapped = ML.generateCompareInsights(campMeta, campGoogle, kMeta, kGoogle, objKey);
  assert.strictEqual(swapped.winnerSlot, exp.slot === 'a' ? 'b' : 'a');
  assert.strictEqual(swapped.verdictTitle, res.verdictTitle);
  assert.strictEqual(swapped.pillText, res.pillText);
}

// Tie case (identical metrics)
const cloneA = { ...campGoogle, id: 'clone-a', name: 'Campaign Alpha' };
const cloneB = { ...campGoogle, id: 'clone-b', name: 'Campaign Beta' };
const tieIns = ML.generateCompareInsights(cloneA, cloneB, kGoogle, kGoogle, 'roas');
assert.strictEqual(tieIns.status, 'tie');
assert.strictEqual(tieIns.winnerSlot, null);
assert.ok(tieIns.observations.length >= 3 && tieIns.observations.length <= 5);

// Insufficient data (0 spend / 0 conversions / 0 clicks / 0 impressions)
const zeroCamp = { id: 'zero', name: 'Zero Test', platform: 'YouTube Ads', spend: 0, revenue: 0, impressions: 0, clicks: 0, conversions: 0, createdAt: 1 };
const kZero = ML.calculateKPIs(zeroCamp);
for (const objKey of ['roas', 'cpa', 'ctr', 'cvr']) {
  const ins = ML.generateCompareInsights(campGoogle, zeroCamp, kGoogle, kZero, objKey);
  assert.strictEqual(ins.status, 'insufficient', `${objKey} vs zero should be insufficient`);
  assert.strictEqual(ins.winnerSlot, null);
  assert.strictEqual(ins.pillText, 'N/A');
  assert.ok(ins.observations.length >= 3 && ins.observations.length <= 5);
}
// Revenue vs 0 revenue still has a winner, with safe N/A vs. 0 diff (never Infinity!)
const revVsZero = ML.generateCompareInsights(campGoogle, zeroCamp, kGoogle, kZero, 'revenue');
assert.strictEqual(revVsZero.status, 'winner');
assert.strictEqual(revVsZero.pillText, 'N/A vs. 0');

// 11. A/B Testing Mode: diff math, validation, storage isolation & no significance claims
const abCtrDiff = ML.computeObservedKpiDiff(5.50, 3.40, 'ctr');
assert.strictEqual(abCtrDiff.diffText, '+61.8%');
assert.strictEqual(abCtrDiff.rawDeltaText, 'Delta (A − B): +2.10 pts');

const abTie = ML.computeObservedKpiDiff(2.5, 2.5, 'roas');
assert.strictEqual(abTie.diffText, '0.0% · Equal');

const abNull = ML.computeObservedKpiDiff(null, 3.0, 'cpa');
assert.strictEqual(abNull.valAText, 'N/A');
assert.strictEqual(abNull.diffText, 'N/A');

const abDivZero = ML.computeObservedKpiDiff(500, 0, 'revenue');
assert.strictEqual(abDivZero.diffText, 'N/A (vs. 0)');

ML.state.campaigns = samples;
assert.strictEqual(ML.validateAbExperimentInput({
  name: 'A', hypothesis: 'Valid hypothesis text', variable: 'Headline',
  primaryKpi: 'ctr', campaignAId: samples[0].id, campaignBId: samples[1].id
}).isValid, false, 'Short experiment name rejected');

assert.strictEqual(ML.validateAbExperimentInput({
  name: 'Same Pair Test', hypothesis: 'Valid hypothesis text', variable: 'Video',
  primaryKpi: 'roas', campaignAId: samples[0].id, campaignBId: samples[0].id
}).isValid, false, 'Identical A and B rejected');

assert.strictEqual(ML.validateAbExperimentInput({
  name: 'Bad Var Test', hypothesis: 'Valid hypothesis text', variable: 'Magic',
  primaryKpi: 'ctr', campaignAId: samples[0].id, campaignBId: samples[1].id
}).isValid, false, 'Invalid variable rejected');

assert.strictEqual(ML.validateAbExperimentInput({
  name: 'Headline CTR Test', hypothesis: 'Shorter headline may lift observed CTR.',
  variable: 'Headline', primaryKpi: 'ctr', campaignAId: samples[0].id, campaignBId: samples[1].id
}).isValid, true, 'Valid A/B experiment accepted');

// Separate localStorage key safety
storageMap.set('marketlab_ab_experiments_v1', '{bad json');
assert.strictEqual(ML.loadExperimentsFromStorage().length, 0);
assert.strictEqual(ML.saveExperimentsToStorage([{
  id: 'ab-1', name: 'Hero Image Test', hypothesis: 'Lifestyle photo may improve clicks.',
  variable: 'Image', primaryKpi: 'ctr', campaignAId: samples[0].id, campaignBId: samples[1].id,
  campaignAName: samples[0].name, campaignBName: samples[1].name, snapshotValA: 3.4, snapshotValB: 5.5,
  createdAt: Date.now()
}]), true);
assert.strictEqual(ML.loadExperimentsFromStorage().length, 1);

// 12. Campaign Simulator: formulas, negative inputs, 0-100% CVR, division by zero, blank reset
const simNormal = ML.calculateSimulation({ budget: '2000', cpc: '0.50', cvr: '3', aov: '60' });
assert.strictEqual(simNormal.metrics.clicks, 4000);
assert.strictEqual(simNormal.metrics.conversions, 120);
assert.strictEqual(simNormal.metrics.revenue, 7200);
assert.strictEqual(simNormal.metrics.revMinusSpend, 5200);
assert.strictEqual(simNormal.metrics.roas, 3.6);
assert.strictEqual(ML.formatTND(simNormal.metrics.cpa), '16.67 TND');
assert.strictEqual(ML.formatSimCount(simNormal.metrics.clicks), '4,000');

// Division by zero: CPC = 0
const simZeroCpc = ML.calculateSimulation({ budget: '1000', cpc: '0', cvr: '5', aov: '50' });
assert.strictEqual(simZeroCpc.metrics.clicks, null);
assert.strictEqual(simZeroCpc.metrics.conversions, null);
assert.strictEqual(simZeroCpc.metrics.revenue, null);
assert.strictEqual(simZeroCpc.metrics.revMinusSpend, null);
assert.strictEqual(simZeroCpc.metrics.roas, null);
assert.strictEqual(simZeroCpc.metrics.cpa, null);

// Division by zero: Budget = 0
const simZeroBudget = ML.calculateSimulation({ budget: '0', cpc: '0.5', cvr: '3', aov: '60' });
assert.strictEqual(simZeroBudget.metrics.clicks, 0);
assert.strictEqual(simZeroBudget.metrics.conversions, 0);
assert.strictEqual(simZeroBudget.metrics.revenue, 0);
assert.strictEqual(simZeroBudget.metrics.revMinusSpend, 0);
assert.strictEqual(simZeroBudget.metrics.roas, null);
assert.strictEqual(simZeroBudget.metrics.cpa, null);

// Division by zero: CVR = 0 -> conversions = 0 -> CPA = null
const simZeroCvr = ML.calculateSimulation({ budget: '1000', cpc: '0.5', cvr: '0', aov: '60' });
assert.strictEqual(simZeroCvr.metrics.clicks, 2000);
assert.strictEqual(simZeroCvr.metrics.conversions, 0);
assert.strictEqual(simZeroCvr.metrics.revenue, 0);
assert.strictEqual(simZeroCvr.metrics.revMinusSpend, -1000);
assert.strictEqual(simZeroCvr.metrics.roas, 0);
assert.strictEqual(simZeroCvr.metrics.cpa, null);

// CVR > 100% blocked
const simBadCvr = ML.calculateSimulation({ budget: '1000', cpc: '0.5', cvr: '120', aov: '60' });
assert.strictEqual(simBadCvr.errors.cvr, 'Must be between 0% and 100%.');
assert.strictEqual(simBadCvr.metrics.clicks, 2000);
assert.strictEqual(simBadCvr.metrics.conversions, null);
assert.strictEqual(simBadCvr.metrics.revenue, null);

// Negative inputs blocked
const simNeg = ML.calculateSimulation({ budget: '-100', cpc: '-0.5', cvr: '-2', aov: '-10' });
assert.strictEqual(simNeg.errors.budget, 'Cannot be negative.');
assert.strictEqual(simNeg.errors.cpc, 'Cannot be negative.');
assert.strictEqual(simNeg.errors.cvr, 'Cannot be negative.');
assert.strictEqual(simNeg.errors.aov, 'Cannot be negative.');
assert.strictEqual(simNeg.metrics.clicks, null);
assert.strictEqual(simNeg.metrics.revenue, null);

// Blank reset -> no errors, all null
const simBlank = ML.calculateSimulation({ budget: '', cpc: '', cvr: '', aov: '' });
assert.deepStrictEqual(Object.values(simBlank.errors).filter(Boolean).length, 0);
assert.strictEqual(simBlank.metrics.clicks, null);
assert.strictEqual(simBlank.metrics.roas, null);

// 13. Simulator revenue curve helper (budget sweep, >10,000 scale, CPC=0 empty, blank budget)
const curveNormal = ML.buildRevenueCurvePoints(simNormal, 24);
assert.strictEqual(curveNormal.maxBudget, 10000);
assert.strictEqual(curveNormal.points.length, 25);
assert.strictEqual(curveNormal.points[0].budget, 0);
assert.strictEqual(curveNormal.points[0].revenue, 0);
assert.strictEqual(curveNormal.points[0].roas, null);
assert.ok(Math.abs(curveNormal.slope - 3.6) < 1e-9, 'Curve slope matches ROAS');
const curveMax = curveNormal.points[24];
assert.strictEqual(curveMax.budget, 10000);
assert.ok(Math.abs(curveMax.revenue - 36000) < 1e-6, '10k budget projects 36k TND revenue');
assert.ok(Math.abs(curveMax.revMinusSpend - 26000) < 1e-6);

const simHighBudget = ML.calculateSimulation({ budget: '15200', cpc: '0.50', cvr: '3', aov: '60' });
const curveHigh = ML.buildRevenueCurvePoints(simHighBudget, 20);
assert.strictEqual(curveHigh.maxBudget, 16000, 'Curve expands beyond 10,000 when typed budget is higher');
assert.strictEqual(curveHigh.currentBudget, 15200, 'Typed budget is never clamped');
assert.ok(Math.abs(curveHigh.currentRevenue - 54720) < 1e-6);

// CPC = 0 -> curve returns null cleanly
assert.strictEqual(ML.buildRevenueCurvePoints(simZeroCpc, 24), null);
// Invalid CVR > 100 -> curve returns null cleanly
assert.strictEqual(ML.buildRevenueCurvePoints(simBadCvr, 24), null);
// Blank budget with valid CPC/CVR/AOV still plots 0..10,000 curve without dot
const simNoBudget = ML.calculateSimulation({ budget: '', cpc: '0.5', cvr: '2', aov: '50' });
const curveNoBudget = ML.buildRevenueCurvePoints(simNoBudget, 24);
assert.strictEqual(curveNoBudget.maxBudget, 10000);
assert.strictEqual(curveNoBudget.currentBudget, null);
assert.ok(Math.abs(curveNoBudget.slope - 2) < 1e-9);

// 14. Scenario Analysis: defaults, constant budget/AOV, CVR cap at 100%, custom adj, division-by-zero
const scenDefault = ML.calculateScenarioAnalysis(simNormal, {
  pessCpc: '25', pessCvr: '-20', optCpc: '-20', optCvr: '20'
});
const [sPess, sExp, sOpt] = scenDefault.scenarios;
assert.strictEqual(sPess.meta.key, 'pessimistic');
assert.strictEqual(sExp.meta.key, 'expected');
assert.strictEqual(sOpt.meta.key, 'optimistic');

// Budget and AOV remain constant across all three scenarios
[sPess, sExp, sOpt].forEach((s) => {
  assert.strictEqual(s.budget, 2000);
  assert.strictEqual(s.aov, 60);
});

// Pessimistic: CPC 0.50 * 1.25 = 0.625, CVR 3 * 0.80 = 2.4%
assert.ok(Math.abs(sPess.adjCpc - 0.625) < 1e-9);
assert.strictEqual(ML.formatSimUnitTnd(sPess.adjCpc), '0.625 TND');
assert.ok(Math.abs(sPess.adjCvr - 2.4) < 1e-9);
assert.strictEqual(sPess.cvrCapped, false);
assert.ok(Math.abs(sPess.clicks - 3200) < 1e-6);
assert.ok(Math.abs(sPess.conversions - 76.8) < 1e-6);
assert.ok(Math.abs(sPess.revenue - 4608) < 1e-6);
assert.ok(Math.abs(sPess.revMinusSpend - 2608) < 1e-6);
assert.ok(Math.abs(sPess.roas - 2.304) < 1e-6);
assert.strictEqual(ML.formatTND(sPess.cpa), '26.04 TND');

// Expected matches original simulation exactly
assert.strictEqual(sExp.adjCpc, 0.5);
assert.strictEqual(sExp.adjCvr, 3);
assert.strictEqual(sExp.clicks, 4000);
assert.strictEqual(sExp.conversions, 120);
assert.strictEqual(sExp.revenue, 7200);
assert.strictEqual(sExp.roas, 3.6);

// Optimistic: CPC 0.50 * 0.80 = 0.40, CVR 3 * 1.20 = 3.6%
assert.ok(Math.abs(sOpt.adjCpc - 0.4) < 1e-9);
assert.strictEqual(ML.formatSimUnitTnd(sOpt.adjCpc), '0.40 TND');
assert.ok(Math.abs(sOpt.adjCvr - 3.6) < 1e-9);
assert.ok(Math.abs(sOpt.clicks - 5000) < 1e-6);
assert.ok(Math.abs(sOpt.conversions - 180) < 1e-6);
assert.ok(Math.abs(sOpt.revenue - 10800) < 1e-6);
assert.ok(Math.abs(sOpt.revMinusSpend - 8800) < 1e-6);
assert.ok(Math.abs(sOpt.roas - 5.4) < 1e-6);
assert.strictEqual(ML.formatTND(sOpt.cpa), '11.11 TND');

// CVR capping at 100% (90% * 1.20 = 108% -> capped at 100%)
const simHighCvr = ML.calculateSimulation({ budget: '1000', cpc: '1', cvr: '90', aov: '10' });
const scenCapped = ML.calculateScenarioAnalysis(simHighCvr, {
  pessCpc: '25', pessCvr: '-20', optCpc: '-20', optCvr: '20'
});
assert.strictEqual(scenCapped.scenarios[2].adjCvr, 100);
assert.strictEqual(scenCapped.scenarios[2].cvrCapped, true);
assert.ok(scenCapped.scenarios[2].description.includes('capped at 100%'));
assert.ok(Math.abs(scenCapped.scenarios[2].clicks - 1250) < 1e-6);
assert.ok(Math.abs(scenCapped.scenarios[2].conversions - 1250) < 1e-6);

// Custom invalid adjustment (< -100) and division-by-zero (-100% CPC adj -> CPC 0 -> null)
const scenEdge = ML.calculateScenarioAnalysis(simNormal, {
  pessCpc: '-120', pessCvr: '-100', optCpc: '-100', optCvr: '1500'
});
assert.strictEqual(scenEdge.errors['pess-cpc'], 'Cannot be below -100%.');
assert.strictEqual(scenEdge.scenarios[0].clicks, null);
assert.strictEqual(scenEdge.scenarios[0].adjCvr, 0);
assert.strictEqual(scenEdge.scenarios[2].adjCpc, 0);
assert.strictEqual(scenEdge.scenarios[2].clicks, null);
assert.strictEqual(scenEdge.scenarios[2].roas, null);
assert.strictEqual(scenEdge.errors['opt-cvr'], 'Keep within 1,000%.');

// Zero base CPC -> all scenario clicks/revenue/ROAS safely null
const scenZeroBaseCpc = ML.calculateScenarioAnalysis(simZeroCpc, {
  pessCpc: '25', pessCvr: '-20', optCpc: '-20', optCvr: '20'
});
scenZeroBaseCpc.scenarios.forEach((s) => {
  assert.strictEqual(s.clicks, null);
  assert.strictEqual(s.revenue, null);
  assert.strictEqual(s.roas, null);
});

// 15. Simulation History: create, fallback name, validation, duplicate truncation, storage isolation
const recValid = ML.createSimulationRecord({
  name: 'Eid Promo Forecast', platform: 'Meta Ads',
  budget: '2000', cpc: '0.50', cvr: '3', aov: '60'
}, 1766360000000);
assert.strictEqual(recValid.isValid, true);
assert.strictEqual(recValid.record.name, 'Eid Promo Forecast');
assert.strictEqual(recValid.record.platform, 'Meta Ads');
assert.strictEqual(recValid.record.inputs.budget, 2000);
assert.strictEqual(recValid.record.results.clicks, 4000);
assert.strictEqual(recValid.record.results.revenue, 7200);
assert.strictEqual(recValid.record.createdAt, 1766360000000);

// Fallback name when left blank
const recUnnamed = ML.createSimulationRecord({
  name: '   ', platform: 'Google Ads',
  budget: '1000', cpc: '1', cvr: '5', aov: '40'
}, 1766360000001);
assert.strictEqual(recUnnamed.isValid, true);
assert.strictEqual(recUnnamed.record.name, 'Google Ads Simulation');

// Missing or invalid fields blocked
assert.strictEqual(ML.createSimulationRecord({
  name: 'Blank', platform: '', budget: '', cpc: '0.5', cvr: '3', aov: '60'
}).isValid, false);
assert.strictEqual(ML.createSimulationRecord({
  name: 'Neg', platform: '', budget: '-50', cpc: '0.5', cvr: '3', aov: '60'
}).isValid, false);
assert.strictEqual(ML.createSimulationRecord({
  name: 'OverCvr', platform: '', budget: '1000', cpc: '0.5', cvr: '120', aov: '60'
}).isValid, false);

// Zero CPC is valid non-negative input -> stores safely with null calculated results
const recZeroCpc = ML.createSimulationRecord({
  name: 'Zero CPC Case', platform: 'TikTok Ads',
  budget: '500', cpc: '0', cvr: '4', aov: '50'
}, 1766360000002);
assert.strictEqual(recZeroCpc.isValid, true);
assert.strictEqual(recZeroCpc.record.results.clicks, null);
assert.strictEqual(recZeroCpc.record.results.roas, null);

// Duplicate creates new id, timestamp, and safely caps name at 80 chars
const dupNormal = ML.duplicateSimulationRecord(recValid.record, 1766360009999);
assert.notStrictEqual(dupNormal.id, recValid.record.id);
assert.strictEqual(dupNormal.name, 'Eid Promo Forecast (Copy)');
assert.strictEqual(dupNormal.createdAt, 1766360009999);
const longRec = { ...recValid.record, name: 'A'.repeat(80) };
const dupLong = ML.duplicateSimulationRecord(longRec, 1766360010000);
assert.strictEqual(dupLong.name.length, 80);
assert.ok(dupLong.name.endsWith(' (Copy)'));

// Normalize recomputes metrics (ignores tampered stored results) & rejects corrupt entries
const tampered = { ...recValid.record, results: { clicks: 999999, revenue: 999999 } };
const normalized = ML.normalizeStoredSimulation(tampered);
assert.strictEqual(normalized.results.clicks, 4000);
assert.strictEqual(normalized.results.revenue, 7200);
assert.strictEqual(ML.normalizeStoredSimulation({ bad: true }), null);

// Separate localStorage key safety: saving simulations never touches campaigns
const campaignCountBefore = ML.state.campaigns.length;
const campaignTotalsBefore = ML.calculateTotals(ML.state.campaigns);
storageMap.set('marketlab_simulations_v1', '{invalid json');
assert.strictEqual(ML.loadSimulationsFromStorage().length, 0);
assert.strictEqual(ML.saveSimulationsToStorage([recValid.record, dupNormal]), true);
assert.strictEqual(ML.loadSimulationsFromStorage().length, 2);
assert.strictEqual(ML.state.campaigns.length, campaignCountBefore);
assert.deepStrictEqual(ML.calculateTotals(ML.state.campaigns), campaignTotalsBefore);

// 16. CSV Export: UTF-8 BOM, exact 13 headers, filename date, numeric cells, escaping, formula injection, scopes
assert.strictEqual(ML.getExportFilename(new Date(2026, 11, 23)), 'MarketLab_Campaigns_2026-12-23.csv');
assert.strictEqual(ML.csvCell('  =SUM(A1)'), '"\'  =SUM(A1)"');
assert.strictEqual(ML.csvCell('\t+cmd'), '"\'\t+cmd"');
assert.strictEqual(ML.csvCell('Promo, "VIP"\nLine 2'), '"Promo, ""VIP""\nLine 2"');
assert.strictEqual(ML.csvCell('Café & Décor'), '"Café & Décor"');
assert.strictEqual(ML.csvNumberCell(2500, 2), '2500.00');
assert.strictEqual(ML.csvNumberCell(185000), '185000');
assert.strictEqual(ML.csvNumberCell(null, 2), '');

const specialCsvCampaigns = [
  {
    id: 'csv-1', name: '=CMD("calc"), "Café"', platform: 'Google Ads',
    spend: 0, impressions: 0, clicks: 0, conversions: 0, revenue: 0, createdAt: 2
  },
  {
    id: 'csv-2', name: 'Normal Launch', platform: 'Meta Ads',
    spend: 2500, impressions: 185000, clicks: 6290, conversions: 220, revenue: 12100, createdAt: 1
  }
];
const csvOut = ML.buildCampaignsCsv(specialCsvCampaigns, new Date(2026, 11, 23));
assert.strictEqual(csvOut.filename, 'MarketLab_Campaigns_2026-12-23.csv');
assert.strictEqual(csvOut.rowCount, 2);
assert.strictEqual(csvOut.csv.charCodeAt(0), 0xFEFF, 'Starts with UTF-8 BOM for Excel');
const csvLines = csvOut.csv.slice(1).split('\r\n');
assert.strictEqual(csvLines.length, 3);
assert.strictEqual(
  csvLines[0],
  '"Campaign Name","Platform","Ad Spend","Impressions","Clicks","Conversions","Revenue","CTR","CPC","CPM","CPA","Conversion Rate","ROAS"'
);
assert.strictEqual(
  csvLines[1],
  '"\'=CMD(""calc""), ""Café""","Google Ads",0.00,0,0,0,0.00,,,,,,'
);
assert.strictEqual(
  csvLines[2],
  '"Normal Launch","Meta Ads",2500.00,185000,6290,220,12100.00,3.40,0.397,13.514,11.364,3.50,4.84'
);

// Scope selection: all vs filtered (never modifies campaigns)
ML.state.campaigns = specialCsvCampaigns;
ML.state.platformFilter = 'Google Ads';
ML.state.searchQuery = '';
assert.strictEqual(ML.getCampaignsForExport('all').length, 2);
assert.strictEqual(ML.getCampaignsForExport('filtered').length, 1);
assert.strictEqual(ML.getCampaignsForExport('filtered')[0].id, 'csv-1');
ML.state.platformFilter = 'all';

// 17. CSV Import: delimiters, BOM, quotes, KPI recalculation, validation, duplicates, non-overwrite
assert.strictEqual(ML.detectCsvDelimiter('Campaign Name,Platform,Ad Spend'), ',');
assert.strictEqual(ML.detectCsvDelimiter('Campaign Name;Platform;Ad Spend'), ';');
assert.strictEqual(ML.parseImportNumber('2500,50', ';').value, 2500.5);
assert.strictEqual(ML.parseImportNumber('abc', ',').invalid, true);
assert.strictEqual(ML.resolveImportPlatform('instagram').value, 'Instagram Ads');
assert.strictEqual(ML.resolveImportPlatform('google').value, 'Google Ads');
assert.ok(ML.resolveImportPlatform('UnknownNet').error);

// Missing required columns rejected cleanly
const impMissing = ML.analyzeCsvImport('Campaign Name,Platform,Ad Spend\nTest,Google Ads,100', []);
assert.strictEqual(impMissing.ok, false);
assert.ok(impMissing.error.includes('Impressions'));
assert.ok(impMissing.error.includes('Revenue'));

// Unclosed quote rejected cleanly
const impBadQuote = ML.analyzeCsvImport('Campaign Name,Platform,Ad Spend,Impressions,Clicks,Conversions,Revenue\n"Broken,Google Ads,100,1000,10,1,200', []);
assert.strictEqual(impBadQuote.ok, false);
assert.ok(impBadQuote.error.includes('unclosed quotation mark'));

// Empty CSV rejected cleanly
assert.strictEqual(ML.analyzeCsvImport('\uFEFF   \n  ', []).ok, false);

// Semicolon CSV + UTF-8 BOM + decimal comma + ignored bogus KPI columns + quoted field
const semiCsv = '\uFEFFCampaign Name;Platform;Ad Spend;Impressions;Clicks;Conversions;Revenue;CTR;ROAS\r\n'
  + '"Eid, ""Gold"" Promo";Meta;1200,50;60000;1800;90;5400,25;99.99;999.99\r\n'
  + 'Ramadan Flash Sale;Meta Ads;2500;185000;6290;220;12100;0;0\r\n' // dup of sample[0]
  + '"Eid, ""Gold"" Promo";Meta Ads;500;10000;300;10;900;0;0\r\n' // dup of row 2 in same file
  + 'Bad Neg Row;Google Ads;-50;1000;100;5;500;0;0\r\n' // invalid negative spend
  + ';TikTok Ads;300;10000;200;10;800;0;0\r\n' // missing name
  + 'Bad Num Row;YouTube Ads;abc;1000;100;5;500;0;0\r\n' // invalid spend
  + 'Dec Impr Row;LinkedIn Ads;200;100.5;50;2;400;0;0'; // non-integer impressions

const existingSamples = ML.createSampleCampaigns();
const analysis = ML.analyzeCsvImport(semiCsv, existingSamples);
assert.strictEqual(analysis.ok, true);
assert.strictEqual(analysis.hadBom, true);
assert.strictEqual(analysis.delimiter, ';');
assert.deepStrictEqual(Array.from(analysis.ignoredKpiColumns), ['CTR', 'ROAS']);
assert.strictEqual(analysis.counts.total, 7);
assert.strictEqual(analysis.counts.ready, 1);
assert.strictEqual(analysis.counts.duplicate, 2);
assert.strictEqual(analysis.counts.invalid, 4);

// KPIs recalculated using existing formulas (ignores bogus 99.99 CTR / 999.99 ROAS)
const readyRow = analysis.rows[0];
assert.strictEqual(readyRow.status, 'ready');
assert.strictEqual(readyRow.data.name, 'Eid, "Gold" Promo');
assert.strictEqual(readyRow.data.platform, 'Meta Ads');
assert.strictEqual(readyRow.data.spend, 1200.5);
assert.strictEqual(readyRow.data.revenue, 5400.25);
assert.ok(Math.abs(readyRow.kpis.ctr - 3) < 1e-6);
assert.ok(Math.abs(readyRow.kpis.roas - (5400.25 / 1200.5)) < 1e-6);

// Verify exact row numbers and messages on invalid/duplicate rows
assert.strictEqual(analysis.rows[1].status, 'duplicate');
assert.strictEqual(analysis.rows[1].rowNumber, 3);
assert.ok(analysis.rows[1].details.includes('existing campaign'));
assert.strictEqual(analysis.rows[2].status, 'duplicate');
assert.strictEqual(analysis.rows[2].rowNumber, 4);
assert.ok(analysis.rows[2].details.includes('row 2'));
assert.strictEqual(analysis.rows[3].rowNumber, 5);
assert.ok(analysis.rows[3].details.includes('cannot be negative'));
assert.strictEqual(analysis.rows[4].rowNumber, 6);
assert.ok(analysis.rows[4].details.includes('Missing Campaign Name'));
assert.strictEqual(analysis.rows[5].rowNumber, 7);
assert.ok(analysis.rows[5].details.includes('Invalid Ad Spend'));
assert.strictEqual(analysis.rows[6].rowNumber, 8);
assert.ok(analysis.rows[6].details.includes('whole number'));

// Default execute skips duplicates & invalid rows, never overwrites existing campaigns
const execDefault = ML.executeCsvImport(analysis, false, existingSamples, 1766400000000);
assert.strictEqual(execDefault.importedCount, 1);
assert.strictEqual(execDefault.skippedCount, 6);
assert.strictEqual(execDefault.skippedDuplicate, 2);
assert.strictEqual(execDefault.skippedInvalid, 4);
assert.strictEqual(execDefault.nextCampaigns.length, existingSamples.length + 1);
assert.ok(execDefault.nextCampaigns.some((c) => c.id === existingSamples[0].id));

// Opt-in includeDuplicates appends as new records (still never overwrites existing id)
const execWithDups = ML.executeCsvImport(analysis, true, existingSamples, 1766400000000);
assert.strictEqual(execWithDups.importedCount, 3);
assert.strictEqual(execWithDups.skippedCount, 4);
assert.strictEqual(execWithDups.nextCampaigns.length, existingSamples.length + 3);
assert.strictEqual(new Set(execWithDups.nextCampaigns.map((c) => c.id)).size, execWithDups.nextCampaigns.length);

// Comma CSV without BOM works identically (round-trip MarketLab export format)
const commaCsv = 'Campaign Name,Platform,Ad Spend,Impressions,Clicks,Conversions,Revenue\n'
  + 'Summer Video,TikTok Ads,400.00,25000,1000,40,1600.00';
const commaAnalysis = ML.analyzeCsvImport(commaCsv, []);
assert.strictEqual(commaAnalysis.ok, true);
assert.strictEqual(commaAnalysis.hadBom, false);
assert.strictEqual(commaAnalysis.delimiter, ',');
assert.strictEqual(commaAnalysis.counts.ready, 1);

// 18. CSV Import Template: exact 7 headers, UTF-8 BOM, 3 example rows, zero-error direct import
const tpl = ML.buildImportTemplateCsv();
assert.strictEqual(tpl.filename, 'MarketLab_Import_Template.csv');
assert.strictEqual(tpl.rowCount, 3);
assert.strictEqual(tpl.csv.charCodeAt(0), 0xFEFF);
const tplLines = tpl.csv.slice(1).split('\r\n');
assert.strictEqual(tplLines.length, 4);
assert.strictEqual(
  tplLines[0],
  '"Campaign Name","Platform","Ad Spend","Impressions","Clicks","Conversions","Revenue"'
);
const tplAnalysis = ML.analyzeCsvImport(tpl.csv, existingSamples);
assert.strictEqual(tplAnalysis.ok, true);
assert.strictEqual(tplAnalysis.hadBom, true);
assert.strictEqual(tplAnalysis.delimiter, ',');
assert.strictEqual(tplAnalysis.counts.total, 3);
assert.strictEqual(tplAnalysis.counts.ready, 3);
assert.strictEqual(tplAnalysis.counts.duplicate, 0);
assert.strictEqual(tplAnalysis.counts.invalid, 0);
assert.strictEqual(tplAnalysis.ignoredKpiColumns.length, 0);

// 19. Extended CSV Exports: Comparison, Simulation History, A/B Experiments
const fixedDate = new Date(2026, 11, 23);

// 19a. Campaign Comparison CSV
const cmpCsv = ML.buildComparisonCsv(existingSamples[0], existingSamples[1], 'roas', fixedDate);
assert.strictEqual(cmpCsv.filename, 'MarketLab_Campaign_Comparison_2026-12-23.csv');
assert.strictEqual(cmpCsv.rowCount, 11);
assert.strictEqual(cmpCsv.csv.charCodeAt(0), 0xFEFF);
const cmpLines = cmpCsv.csv.slice(1).split('\r\n');
assert.strictEqual(cmpLines.length, 12);
assert.ok(cmpLines[1].includes('"Actual Campaign Data (Observed)"'));
assert.ok(cmpLines[1].includes('"Ad Spend"') && cmpLines[1].includes('"Neutral"'));
assert.ok(cmpLines[11].includes('"ROAS"') && cmpLines[11].includes('"Search Brand & Electronics"'));

// 19b. Simulation History CSV (clearly marked hypothetical!)
const simRec = ML.createSimulationRecord({
  name: '=Hypo Sim', platform: 'Meta Ads',
  budget: '2000', cpc: '0.625', cvr: '3', aov: '60'
}, new Date(2026, 11, 22).getTime()).record;
const simHistCsv = ML.buildSimulationHistoryCsv([simRec], fixedDate);
assert.strictEqual(simHistCsv.filename, 'MarketLab_Simulation_History_2026-12-23.csv');
assert.strictEqual(simHistCsv.rowCount, 1);
assert.strictEqual(simHistCsv.csv.charCodeAt(0), 0xFEFF);
const simLines = simHistCsv.csv.slice(1).split('\r\n');
assert.strictEqual(simLines.length, 2);
assert.ok(simLines[0].includes('Estimated Revenue Minus Ad Spend'));
assert.ok(!/net profit/i.test(simLines[0]));
assert.ok(simLines[1].startsWith('"HYPOTHETICAL ESTIMATE (NOT ACTUAL DATA)"'));
assert.ok(simLines[1].includes('"\'=Hypo Sim"'), 'Formula injection escaped');
assert.ok(simLines[1].includes('0.625'), 'CPC preserves 3rd decimal');

// 19c. A/B Experiments CSV (Live & Snapshot fallback, no significance claim)
const abList = [
  {
    id: 'ab-live', name: 'Headline A/B', hypothesis: 'Shorter headline may lift CTR.',
    variable: 'Headline', primaryKpi: 'ctr',
    campaignAId: existingSamples[0].id, campaignBId: existingSamples[1].id,
    campaignAName: 'Old Name A', campaignBName: 'Old Name B',
    snapshotValA: 1, snapshotValB: 2, createdAt: new Date(2026, 11, 21).getTime()
  },
  {
    id: 'ab-snap', name: 'Deleted Pair', hypothesis: 'Test snapshot fallback.',
    variable: 'Video', primaryKpi: 'roas',
    campaignAId: 'missing-a', campaignBId: 'missing-b',
    campaignAName: 'Former A', campaignBName: 'Former B',
    snapshotValA: 4.5, snapshotValB: 0, createdAt: new Date(2026, 11, 20).getTime()
  }
];
const abCsv = ML.buildAbExperimentsCsv(abList, existingSamples, fixedDate);
assert.strictEqual(abCsv.filename, 'MarketLab_AB_Experiments_2026-12-23.csv');
assert.strictEqual(abCsv.rowCount, 2);
assert.strictEqual(abCsv.csv.charCodeAt(0), 0xFEFF);
const abLines = abCsv.csv.slice(1).split('\r\n');
assert.strictEqual(abLines.length, 3);
assert.ok(abLines[1].includes('"Observed Experiment Log (No Significance Claim)"'));
assert.ok(abLines[1].includes('"Live"'));
assert.ok(abLines[1].includes('"Ramadan Flash Sale"'));
assert.ok(abLines[2].includes('"Snapshot"'));
assert.ok(abLines[2].includes('4.50,0.00,,4.50'), 'Division-by-zero diffPct stays empty cell');

// 20. Audit Fixes Regression Suite (C1, M1-M4, M7-M9, m4, m7)
// C1: Corrupt JSON & dropped rows create _backup and show warning banner for ALL 3 storage keys
elements.get('storage-warning').hidden = true;
elements.get('storage-warning-text').textContent = '';
storageMap.set('marketlab_ab_experiments_v1', '{bad-ab-json');
assert.strictEqual(ML.loadExperimentsFromStorage().length, 0);
assert.strictEqual(storageMap.get('marketlab_ab_experiments_v1_backup'), '{bad-ab-json');
assert.strictEqual(elements.get('storage-warning').hidden, false, 'A/B parse failure warns user');
assert.ok(elements.get('storage-warning-text').textContent.includes('A/B experiment'));

elements.get('storage-warning').hidden = true;
storageMap.set('marketlab_simulations_v1', 'not-an-array');
assert.strictEqual(ML.loadSimulationsFromStorage().length, 0);
assert.strictEqual(storageMap.get('marketlab_simulations_v1_backup'), 'not-an-array');
assert.strictEqual(elements.get('storage-warning').hidden, false, 'Sim parse failure warns user');
assert.ok(elements.get('storage-warning-text').textContent.includes('simulation history'));

elements.get('storage-warning').hidden = true;
const oneGoodOneBad = JSON.stringify([
  existingSamples[0],
  { id: 'bad-row', name: 'X', platform: 'Meta Ads', spend: 10, revenue: 20, impressions: 10, clicks: 50, conversions: 1 }
]);
storageMap.set('marketlab_campaigns_v1', oneGoodOneBad);
const loadedMixed = ML.loadCampaignsFromStorage();
assert.strictEqual(loadedMixed.length, 1, 'Strict validation drops corrupt campaign');
assert.strictEqual(storageMap.get('marketlab_campaigns_v1_backup'), oneGoodOneBad, 'Backup saved on partial drop');
assert.strictEqual(elements.get('storage-warning').hidden, false, 'Partial drop warns user');
assert.ok(elements.get('storage-warning-text').textContent.includes('1 unreadable campaign'));

// M3: Platform filter covers LinkedIn, X (Twitter), and Other
assert.strictEqual(ML.matchesPlatformFilter('LinkedIn Ads', 'LinkedIn'), true);
assert.strictEqual(ML.matchesPlatformFilter('X Ads', 'X'), true);
assert.strictEqual(ML.matchesPlatformFilter('Twitter', 'X'), true);
assert.strictEqual(ML.matchesPlatformFilter('Other', 'Other'), true);
assert.strictEqual(ML.matchesPlatformFilter('LinkedIn Ads', 'X'), false);

// M4: 10-campaign chart cap subtitle helper
ML.updateChartCapSubtitle('subtitle-spend-revenue', 8, 'Default text');
assert.strictEqual(elements.get('subtitle-spend-revenue').textContent, 'Default text');
ML.updateChartCapSubtitle('subtitle-spend-revenue', 14, 'Default text');
assert.strictEqual(elements.get('subtitle-spend-revenue').textContent, 'Default text · Showing first 10 of 14');
ML.updateChartCapSubtitle('subtitle-roas', 12, 'ROAS text', 'Showing top');
assert.strictEqual(elements.get('subtitle-roas').textContent, 'ROAS text · Showing top 10 of 12');

// M7: Blank leading line delimiter, formula-guard round-trip, duplicate required headers
assert.strictEqual(ML.detectCsvDelimiter('\r\n  \r\nCampaign Name;Platform;Ad Spend\r\nA;Meta;10'), ';');
assert.strictEqual(ML.stripCsvFormulaGuard("'-20% Promo"), '-20% Promo');
assert.strictEqual(ML.stripCsvFormulaGuard("'=SUM(A1)"), '=SUM(A1)');
assert.strictEqual(ML.stripCsvFormulaGuard("'O'Brien"), "'O'Brien", 'Normal leading apostrophe preserved');

const formulaExport = ML.buildCampaignsCsv([
  { id: 'f1', name: '-20% Winter Sale', platform: 'Meta Ads', spend: 100, impressions: 1000, clicks: 50, conversions: 5, revenue: 300, createdAt: 1 }
]);
const formulaReimport = ML.analyzeCsvImport(formulaExport.csv, [
  { id: 'f1', name: '-20% Winter Sale', platform: 'Meta Ads', spend: 100, impressions: 1000, clicks: 50, conversions: 5, revenue: 300, createdAt: 1 }
]);
assert.strictEqual(formulaReimport.ok, true);
assert.strictEqual(formulaReimport.rows[0].data.name, '-20% Winter Sale', 'Round-trip restores name');
assert.strictEqual(formulaReimport.rows[0].status, 'duplicate', 'Round-trip detects existing duplicate');

const dupHeaderCsv = 'Campaign Name,Name,Platform,Ad Spend,Impressions,Clicks,Conversions,Revenue\nTest,Dup,Meta Ads,10,100,10,1,50';
const dupHeaderRes = ML.analyzeCsvImport(dupHeaderCsv, []);
assert.strictEqual(dupHeaderRes.ok, false);
assert.ok(dupHeaderRes.error.includes('Duplicate required column'));

// M8: Strict number parsing rejects hex, binary, scientific notation consistently
assert.strictEqual(ML.parseStrictNumber('0x10').invalid, true);
assert.strictEqual(ML.parseStrictNumber('1e3').invalid, true);
assert.strictEqual(ML.validateCampaignInput({
  name: 'Hex Test', platform: 'Meta Ads', spend: '0x10', revenue: '20', impressions: '100', clicks: '5', conversions: '1'
}).isValid, false);
assert.strictEqual(ML.validateCampaignInput({
  name: 'Sci Test', platform: 'Meta Ads', spend: '1e3', revenue: '20', impressions: '100', clicks: '5', conversions: '1'
}).isValid, false);

// m4 / m7: Unified computeRelativeDiffPct, formatUnitTnd, generateId
assert.strictEqual(ML.computeRelativeDiffPct(null, 5).kind, 'missing');
assert.strictEqual(ML.computeRelativeDiffPct(5, 5).kind, 'equal');
assert.strictEqual(ML.computeRelativeDiffPct(5, 0).kind, 'zero-base');
assert.ok(Math.abs(ML.computeRelativeDiffPct(15, 10).diffPct - 50) < 1e-9);
assert.strictEqual(ML.formatUnitTnd(0.45), '0.45 TND');
assert.strictEqual(ML.formatUnitTnd(0.003), '0.003 TND');
assert.strictEqual(ML.formatUnitAmount(0.003), '0.003');
assert.ok(ML.generateId('sim').startsWith('sim-'));
assert.notStrictEqual(ML.generateId('cmp'), ML.generateId('cmp'));

console.log('ALL MARKETLAB UNIT CHECKS PASSED');
