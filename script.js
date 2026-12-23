/* ==========================================================================
   MarketLab — Digital Marketing Campaign Dashboard
   Pure vanilla JavaScript · LocalStorage persistence · Zero external APIs
   ========================================================================== */

(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     Constants & Sample Data
     ------------------------------------------------------------------------ */

  const STORAGE_KEY = 'marketlab_campaigns_v1';
  const AB_STORAGE_KEY = 'marketlab_ab_experiments_v1';
  const SIM_STORAGE_KEY = 'marketlab_simulations_v1';
  const CURRENCY = 'TND';
  const MAX_NAME_LENGTH = 80;
  const MAX_HYPOTHESIS_LENGTH = 240;
  const MAX_MONETARY_VALUE = 1e12;
  const MAX_COUNT_VALUE = 1e12;
  const CSV_FORMULA_PREFIX_RE = /^[\s\u00A0]*[=+\-@\t\r\n]|^[\t\r\n]/;

  function stripControlChars(value) {
    return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  }

  const AB_VARIABLES = ['Headline', 'Image', 'Video', 'Call to action', 'Other'];

  const AB_KPI_META = {
    ctr: { label: 'CTR', format: (v) => formatPercent(v), formatDelta: (d) => `${roundDecimal(d, 2) > 0 ? '+' : ''}${roundDecimal(d, 2).toFixed(2)} pts` },
    cvr: { label: 'Conversion Rate', format: (v) => formatPercent(v), formatDelta: (d) => `${roundDecimal(d, 2) > 0 ? '+' : ''}${roundDecimal(d, 2).toFixed(2)} pts` },
    cpc: { label: 'CPC', format: (v) => formatUnitTnd(v), formatDelta: (d) => formatUnitTnd(d, true) },
    cpm: { label: 'CPM', format: (v) => formatUnitTnd(v), formatDelta: (d) => formatUnitTnd(d, true) },
    cpa: { label: 'CPA', format: (v) => formatUnitTnd(v), formatDelta: (d) => formatUnitTnd(d, true) },
    roas: { label: 'ROAS', format: (v) => formatRoas(v), formatDelta: (d) => `${roundDecimal(d, 2) > 0 ? '+' : ''}${roundDecimal(d, 2).toFixed(2)}x` },
    revenue: { label: 'Revenue', format: (v) => formatTND(v), formatDelta: (d) => formatTND(d, true) }
  };

  const PLATFORMS = [
    { name: 'Instagram Ads', color: '#f472b6' },
    { name: 'Facebook Ads', color: '#1877f2' },
    { name: 'Meta Ads', color: '#38bdf8' },
    { name: 'TikTok Ads', color: '#a78bfa' },
    { name: 'YouTube Ads', color: '#f43f5e' },
    { name: 'Google Ads', color: '#10b981' },
    { name: 'LinkedIn Ads', color: '#60a5fa' },
    { name: 'X Ads', color: '#94a3b8' },
    { name: 'Other', color: '#f59e0b' }
  ];

  // Platform filter options map cleanly to all supported saved platform names
  const PLATFORM_FILTERS = [
    { value: 'all', label: 'All Platforms', matches: () => true },
    { value: 'Instagram', label: 'Instagram', matches: (p) => p === 'Instagram' || p === 'Instagram Ads' },
    { value: 'Facebook', label: 'Facebook', matches: (p) => p === 'Facebook' || p === 'Facebook Ads' || p === 'Meta Ads' },
    { value: 'TikTok', label: 'TikTok', matches: (p) => p === 'TikTok' || p === 'TikTok Ads' },
    { value: 'YouTube', label: 'YouTube', matches: (p) => p === 'YouTube' || p === 'YouTube Ads' },
    { value: 'Google Ads', label: 'Google Ads', matches: (p) => p === 'Google Ads' || p === 'Google' },
    { value: 'LinkedIn', label: 'LinkedIn', matches: (p) => p === 'LinkedIn' || p === 'LinkedIn Ads' },
    { value: 'X', label: 'X (Twitter)', matches: (p) => p === 'X' || p === 'X Ads' || p === 'Twitter' },
    { value: 'Other', label: 'Other', matches: (p) => p === 'Other' }
  ];

  const PLATFORM_FILTER_MAP = Object.fromEntries(PLATFORM_FILTERS.map((f) => [f.value, f]));
  const PLATFORM_COLOR_MAP = Object.fromEntries(PLATFORMS.map((p) => [p.name, p.color]));

  const VIEW_META = {
    overview: {
      title: 'Campaign Overview',
      subtitle: 'Real-time performance metrics across active campaigns in TND'
    },
    campaigns: {
      title: 'Campaign Directory',
      subtitle: 'Search, sort, edit, or delete tracked digital marketing campaigns'
    },
    analytics: {
      title: 'Performance Analytics',
      subtitle: 'Visual breakdown of spend, revenue, ROAS, and unit economics'
    },
    compare: {
      title: 'Compare Campaigns',
      subtitle: 'Side-by-side metric and KPI comparison in TND'
    },
    simulator: {
      title: 'Campaign Simulator',
      subtitle: 'Hypothetical campaign projections in TND based on your assumptions'
    },
    form: {
      title: 'Add Campaign',
      subtitle: 'Enter campaign metrics in TND with live KPI preview and validation'
    }
  };

  function createSampleCampaigns() {
    const baseTime = Date.UTC(2026, 11, 10, 9, 0, 0);
    return [
      {
        id: 'cmp-ramadan-flash',
        name: 'Ramadan Flash Sale',
        platform: 'Meta Ads',
        spend: 2500,
        impressions: 185000,
        clicks: 6290,
        conversions: 220,
        revenue: 12100,
        createdAt: baseTime + 5000
      },
      {
        id: 'cmp-search-electronics',
        name: 'Search Brand & Electronics',
        platform: 'Google Ads',
        spend: 1800,
        impressions: 64000,
        clicks: 3520,
        conversions: 148,
        revenue: 9620,
        createdAt: baseTime + 4000
      },
      {
        id: 'cmp-summer-reels',
        name: 'Summer Collection Reels',
        platform: 'TikTok Ads',
        spend: 1200,
        impressions: 240000,
        clicks: 5040,
        conversions: 86,
        revenue: 3440,
        createdAt: baseTime + 3000
      },
      {
        id: 'cmp-b2b-saas-leads',
        name: 'B2B SaaS Lead Gen',
        platform: 'LinkedIn Ads',
        spend: 1650,
        impressions: 42000,
        clicks: 756,
        conversions: 24,
        revenue: 4320,
        createdAt: baseTime + 2000
      },
      {
        id: 'cmp-carthage-launch',
        name: 'Carthage Tech Launch',
        platform: 'Instagram Ads',
        spend: 950,
        impressions: 92000,
        clicks: 1472,
        conversions: 18,
        revenue: 720,
        createdAt: baseTime + 1000
      }
    ];
  }

  /* ------------------------------------------------------------------------
     State
     ------------------------------------------------------------------------ */

  const state = {
    campaigns: [],
    activeView: 'overview',
    platformFilter: 'all',
    searchQuery: '',
    sortBy: 'newest',
    exportScope: 'all',
    chartGroupMode: 'campaign',
    compareIdA: null,
    compareIdB: null,
    compareObjective: 'roas',
    compareMode: 'quick',
    abExperiments: [],
    abSelectAId: null,
    abSelectBId: null,
    simulations: [],
    editingId: null,
    confirmCallback: null,
    confirmReturnFocusEl: null,
    importReturnFocusEl: null
  };

  // Interactive hit-test regions & active hover indices for canvas charts
  const chartHitAreas = {
    spendRevenue: [],
    roas: [],
    platformShare: [],
    efficiency: [],
    cmpSpendRev: [],
    cmpRates: [],
    cmpCosts: [],
    cmpRoas: [],
    simSpendRev: [],
    simCurve: [],
    simFunnel: [],
    scenClicks: [],
    scenConversions: [],
    scenRevenue: [],
    scenRoas: []
  };

  const chartHover = {
    spendRevenue: -1,
    roas: -1,
    platformShare: -1,
    efficiency: -1,
    cmpSpendRev: -1,
    cmpRates: -1,
    cmpCosts: -1,
    cmpRoas: -1,
    simSpendRev: -1,
    simCurve: -1,
    simFunnel: -1,
    scenClicks: -1,
    scenConversions: -1,
    scenRevenue: -1,
    scenRoas: -1
  };

  function resetChartHover() {
    Object.keys(chartHover).forEach((key) => {
      chartHover[key] = -1;
    });
    if (dom['chart-tooltip']) dom['chart-tooltip'].hidden = true;
  }

  const dom = {};
  const tndFormatter = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const intFormatter = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0
  });
  const compactFormatter = new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1
  });

  /* ------------------------------------------------------------------------
     Pure KPI Calculations & Formatters
     ------------------------------------------------------------------------ */

  function safeDivide(numerator, denominator) {
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
      return null;
    }
    return numerator / denominator;
  }

  function computeRelativeDiffPct(valA, valB) {
    if (valA === null || valB === null || !Number.isFinite(valA) || !Number.isFinite(valB)) {
      return { kind: 'missing', diffPct: null };
    }
    if (Math.abs(valA - valB) < 1e-9) {
      return { kind: 'equal', diffPct: 0 };
    }
    if (valB === 0) {
      return { kind: 'zero-base', diffPct: null };
    }
    return { kind: 'ok', diffPct: ((valA - valB) / Math.abs(valB)) * 100 };
  }

  const kpiCache = new WeakMap();
  const filteredCache = {
    campaignsRef: null,
    platformFilter: null,
    searchQuery: null,
    result: []
  };
  let lastDonutGroups = [];
  let lastDonutTotalSpend = 0;
  let focusDelayTimer = null;
  const lastCanvasSizes = new Map();

  function scheduleFocus(el, delayMs = 180) {
    clearTimeout(focusDelayTimer);
    focusDelayTimer = setTimeout(() => {
      if (el && typeof el.focus === 'function') el.focus();
    }, delayMs);
  }

  function calculateKPIs(metrics) {
    if (metrics && typeof metrics === 'object' && metrics.id && kpiCache.has(metrics)) {
      return kpiCache.get(metrics);
    }
    const { spend, impressions, clicks, conversions, revenue } = metrics;
    const ctrRatio = safeDivide(clicks, impressions);
    const cpmBase = safeDivide(spend, impressions);
    const cvrRatio = safeDivide(conversions, clicks);

    const computed = {
      ctr: ctrRatio === null ? null : ctrRatio * 100,
      cpc: safeDivide(spend, clicks),
      cpm: cpmBase === null ? null : cpmBase * 1000,
      cpa: safeDivide(spend, conversions),
      cvr: cvrRatio === null ? null : cvrRatio * 100,
      roas: safeDivide(revenue, spend),
      netReturn: revenue - spend
    };
    if (metrics && typeof metrics === 'object' && metrics.id) {
      kpiCache.set(metrics, computed);
    }
    return computed;
  }

  function calculateTotals(campaigns) {
    return campaigns.reduce(
      (acc, c) => ({
        spend: acc.spend + c.spend,
        impressions: acc.impressions + c.impressions,
        clicks: acc.clicks + c.clicks,
        conversions: acc.conversions + c.conversions,
        revenue: acc.revenue + c.revenue
      }),
      { spend: 0, impressions: 0, clicks: 0, conversions: 0, revenue: 0 }
    );
  }

  function roundDecimal(value, decimals = 2) {
    if (!Number.isFinite(value)) return value;
    const factor = Math.pow(10, decimals);
    const rounded = Math.sign(value) * (Math.round(Math.abs(value) * factor + 1e-9) / factor);
    return Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
  }

  function unitDecimals(value) {
    if (value === null || !Number.isFinite(value)) return 2;
    return Math.abs(value * 100 - Math.round(value * 100)) > 1e-4 ? 3 : 2;
  }

  function formatTND(value, showSign = false) {
    if (value === null || !Number.isFinite(value)) return 'N/A';
    const rounded = roundDecimal(value, 2);
    const abs = tndFormatter.format(Math.abs(rounded));
    if (rounded < 0) return `-${abs} ${CURRENCY}`;
    if (showSign && rounded > 0) return `+${abs} ${CURRENCY}`;
    return `${abs} ${CURRENCY}`;
  }

  function formatAmount(value) {
    if (value === null || !Number.isFinite(value)) return 'N/A';
    return tndFormatter.format(roundDecimal(value, 2));
  }

  function formatUnitTnd(value, showSign = false) {
    if (value === null || !Number.isFinite(value)) return 'N/A';
    const decimals = unitDecimals(value);
    if (decimals === 3) {
      const rounded = roundDecimal(value, 3);
      const abs = Math.abs(rounded).toFixed(3);
      if (rounded < 0) return `-${abs} ${CURRENCY}`;
      if (showSign && rounded > 0) return `+${abs} ${CURRENCY}`;
      return `${abs} ${CURRENCY}`;
    }
    return formatTND(value, showSign);
  }

  function formatUnitAmount(value, showSign = false) {
    if (value === null || !Number.isFinite(value)) return 'N/A';
    return formatUnitTnd(value, showSign).replace(` ${CURRENCY}`, '');
  }

  function formatPercent(value) {
    if (value === null || !Number.isFinite(value)) return 'N/A';
    return `${roundDecimal(value, 2).toFixed(2)}%`;
  }

  function formatRoas(value) {
    if (value === null || !Number.isFinite(value)) return 'N/A';
    return `${roundDecimal(value, 2).toFixed(2)}x`;
  }

  function formatInt(value) {
    return Number.isFinite(value) ? intFormatter.format(Math.round(value)) : '0';
  }

  function getRoasTone(roas) {
    if (roas === null) return { label: 'N/A', className: 'status-neutral', color: '#64748b' };
    if (roas >= 3) return { label: 'Strong', className: 'status-strong', color: '#10b981' };
    if (roas >= 1) return { label: 'Moderate', className: 'status-moderate', color: '#f59e0b' };
    return { label: 'Loss', className: 'status-low', color: '#f43f5e' };
  }

  function shortLabel(text, maxLen = 15) {
    return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
  }

  const CSV_HEADERS = [
    'Campaign Name',
    'Platform',
    'Ad Spend',
    'Impressions',
    'Clicks',
    'Conversions',
    'Revenue',
    'CTR',
    'CPC',
    'CPM',
    'CPA',
    'Conversion Rate',
    'ROAS'
  ];

  function csvCell(value) {
    const str = stripControlChars(value ?? '');
    const safe = CSV_FORMULA_PREFIX_RE.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  function stripCsvFormulaGuard(value) {
    const str = stripControlChars(value ?? '');
    if (str.startsWith("'") && CSV_FORMULA_PREFIX_RE.test(str.slice(1))) {
      return str.slice(1);
    }
    return str;
  }

  function csvNumberCell(value, decimals = null) {
    if (value === null || value === undefined || !Number.isFinite(value)) return '';
    if (decimals === null) {
      const rounded = Math.round(value);
      return String(Object.is(rounded, -0) ? 0 : rounded);
    }
    return roundDecimal(value, decimals).toFixed(decimals);
  }

  function getLocalDateStamp(now = new Date()) {
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function makeDatedCsvFilename(prefix, now = new Date()) {
    return `${prefix}_${getLocalDateStamp(now)}.csv`;
  }

  function getExportFilename(now = new Date()) {
    return makeDatedCsvFilename('MarketLab_Campaigns', now);
  }

  function formatCsvFromRows(headers, rowLines, filename, rowCount) {
    const lines = [headers.map(csvCell).join(','), ...rowLines];
    return {
      filename,
      rowCount,
      csv: `\uFEFF${lines.join('\r\n')}`
    };
  }

  function buildComparisonCsv(campA, campB, objectiveKey = 'roas', now = new Date()) {
    const kpisA = calculateKPIs(campA);
    const kpisB = calculateKPIs(campB);
    const objLabel = (COMPARE_OBJECTIVES[objectiveKey] || COMPARE_OBJECTIVES.roas).label;
    const headers = [
      'Data Type',
      'Objective',
      'Metric',
      'Direction',
      'Campaign A',
      'Platform A',
      'Campaign A Value',
      'Campaign B',
      'Platform B',
      'Campaign B Value',
      'Diff Pct (A vs B)',
      'Better Performing'
    ];
    const rowLines = COMPARE_METRICS.map((m) => {
      const valA = getMetricValue(campA, kpisA, m.key);
      const valB = getMetricValue(campB, kpisB, m.key);
      const res = compareMetricValues(valA, valB, m.direction);
      const isCount = m.key === 'impressions' || m.key === 'clicks' || m.key === 'conversions';
      const isUnitCost = m.key === 'cpc' || m.key === 'cpm' || m.key === 'cpa';
      const decimalsA = isCount ? null : (isUnitCost ? unitDecimals(valA) : 2);
      const decimalsB = isCount ? null : (isUnitCost ? unitDecimals(valB) : 2);
      let better = 'N/A';
      if (m.direction === 'neutral') better = 'Neutral';
      else if (res.winner === 'tie') better = 'Tie';
      else if (res.winner === 'a') better = campA.name;
      else if (res.winner === 'b') better = campB.name;

      return [
        csvCell('Actual Campaign Data (Observed)'),
        csvCell(objLabel),
        csvCell(m.label),
        csvCell(m.dirLabel),
        csvCell(campA.name),
        csvCell(campA.platform),
        csvNumberCell(valA, decimalsA),
        csvCell(campB.name),
        csvCell(campB.platform),
        csvNumberCell(valB, decimalsB),
        csvNumberCell(res.diffPct, 1),
        csvCell(better)
      ].join(',');
    });
    return formatCsvFromRows(
      headers,
      rowLines,
      makeDatedCsvFilename('MarketLab_Campaign_Comparison', now),
      rowLines.length
    );
  }

  function buildSimulationHistoryCsv(simulations, now = new Date()) {
    const headers = [
      'Data Type',
      'Simulation Name',
      'Platform',
      'Created Date',
      'Ad Budget',
      'Expected CPC',
      'Expected Conversion Rate',
      'Avg Revenue Per Conversion',
      'Estimated Clicks',
      'Estimated Conversions',
      'Estimated Revenue',
      'Estimated Revenue Minus Ad Spend',
      'Estimated ROAS',
      'Estimated CPA'
    ];
    const rowLines = simulations.map((sim) => {
      const inp = sim.inputs;
      const res = sim.results;
      const cpcDecimals = unitDecimals(inp.cpc);
      return [
        csvCell('HYPOTHETICAL ESTIMATE (NOT ACTUAL DATA)'),
        csvCell(sim.name),
        csvCell(sim.platform || ''),
        csvCell(getLocalDateStamp(new Date(sim.createdAt))),
        csvNumberCell(inp.budget, 2),
        csvNumberCell(inp.cpc, cpcDecimals),
        csvNumberCell(inp.cvr, 2),
        csvNumberCell(inp.aov, 2),
        csvNumberCell(res.clicks, res.clicks !== null && Math.abs(res.clicks - Math.round(res.clicks)) > 1e-6 ? 1 : null),
        csvNumberCell(res.conversions, res.conversions !== null && Math.abs(res.conversions - Math.round(res.conversions)) > 1e-6 ? 1 : null),
        csvNumberCell(res.revenue, 2),
        csvNumberCell(res.revMinusSpend, 2),
        csvNumberCell(res.roas, 2),
        csvNumberCell(res.cpa, unitDecimals(res.cpa))
      ].join(',');
    });
    return formatCsvFromRows(
      headers,
      rowLines,
      makeDatedCsvFilename('MarketLab_Simulation_History', now),
      simulations.length
    );
  }

  function buildAbExperimentsCsv(experiments, campaigns = [], now = new Date()) {
    const headers = [
      'Data Type',
      'Experiment Name',
      'Created Date',
      'Hypothesis',
      'Variable Tested',
      'Primary KPI',
      'Data Source',
      'Campaign A',
      'Campaign B',
      'Campaign A Value',
      'Campaign B Value',
      'Observed Diff Pct (A vs B)',
      'Raw Delta (A - B)'
    ];
    const rowLines = experiments.map((exp) => {
      const campA = campaigns.find((c) => c.id === exp.campaignAId);
      const campB = campaigns.find((c) => c.id === exp.campaignBId);
      const isLive = Boolean(campA && campB);
      const meta = AB_KPI_META[exp.primaryKpi] || AB_KPI_META.ctr;
      const valA = isLive ? getMetricValue(campA, calculateKPIs(campA), exp.primaryKpi) : exp.snapshotValA;
      const valB = isLive ? getMetricValue(campB, calculateKPIs(campB), exp.primaryKpi) : exp.snapshotValB;
      const nameA = campA ? campA.name : exp.campaignAName;
      const nameB = campB ? campB.name : exp.campaignBName;
      const diffInfo = computeRelativeDiffPct(valA, valB);
      const diffPct = diffInfo.diffPct;
      const rawDelta = diffInfo.kind === 'missing' ? null : valA - valB;

      const isUnitCost = exp.primaryKpi === 'cpc' || exp.primaryKpi === 'cpm' || exp.primaryKpi === 'cpa';
      return [
        csvCell('Observed Experiment Log (No Significance Claim)'),
        csvCell(exp.name),
        csvCell(getLocalDateStamp(new Date(exp.createdAt))),
        csvCell(exp.hypothesis),
        csvCell(exp.variable),
        csvCell(meta.label),
        csvCell(isLive ? 'Live' : 'Snapshot'),
        csvCell(nameA),
        csvCell(nameB),
        csvNumberCell(valA, isUnitCost ? unitDecimals(valA) : 2),
        csvNumberCell(valB, isUnitCost ? unitDecimals(valB) : 2),
        csvNumberCell(diffPct, 1),
        csvNumberCell(rawDelta, isUnitCost ? unitDecimals(rawDelta) : 2)
      ].join(',');
    });
    return formatCsvFromRows(
      headers,
      rowLines,
      makeDatedCsvFilename('MarketLab_AB_Experiments', now),
      experiments.length
    );
  }

  function buildCampaignsCsv(campaigns, now = new Date()) {
    const lines = [CSV_HEADERS.map(csvCell).join(',')];
    campaigns.forEach((c) => {
      const k = calculateKPIs(c);
      lines.push([
        csvCell(c.name),
        csvCell(c.platform),
        csvNumberCell(c.spend, 2),
        csvNumberCell(c.impressions),
        csvNumberCell(c.clicks),
        csvNumberCell(c.conversions),
        csvNumberCell(c.revenue, 2),
        csvNumberCell(k.ctr, 2),
        csvNumberCell(k.cpc, unitDecimals(k.cpc)),
        csvNumberCell(k.cpm, unitDecimals(k.cpm)),
        csvNumberCell(k.cpa, unitDecimals(k.cpa)),
        csvNumberCell(k.cvr, 2),
        csvNumberCell(k.roas, 2)
      ].join(','));
    });
    return {
      filename: getExportFilename(now),
      rowCount: campaigns.length,
      csv: `\uFEFF${lines.join('\r\n')}`
    };
  }

  /* ------------------------------------------------------------------------
     Validation & Normalization
     ------------------------------------------------------------------------ */

  function parseStrictNumber(raw, { allowDecimalComma = false } = {}) {
    const trimmed = String(raw ?? '').trim();
    if (trimmed === '') return { raw: '', value: null, empty: true, invalid: false };
    let normalized = trimmed;
    if (allowDecimalComma && /^-?\d+,\d+$/.test(trimmed)) {
      normalized = trimmed.replace(',', '.');
    } else if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
      return { raw: trimmed, value: null, empty: false, invalid: true };
    }
    const num = Number(normalized);
    if (!Number.isFinite(num)) return { raw: trimmed, value: null, empty: false, invalid: true };
    return { raw: trimmed, value: num, empty: false, invalid: false };
  }

  function parseFieldNumber(raw) {
    if (typeof raw !== 'string') return Number.NaN;
    const parsed = parseStrictNumber(raw);
    return parsed.empty || parsed.invalid ? Number.NaN : parsed.value;
  }

  function validateCampaignInput(raw) {
    const errors = {};
    const name = stripControlChars(raw.name ?? '').trim();
    const platform = stripControlChars(raw.platform ?? '').trim();
    const spendP = parseStrictNumber(raw.spend);
    const revenueP = parseStrictNumber(raw.revenue);
    const impressionsP = parseStrictNumber(raw.impressions);
    const clicksP = parseStrictNumber(raw.clicks);
    const conversionsP = parseStrictNumber(raw.conversions);

    const spend = spendP.empty || spendP.invalid ? Number.NaN : spendP.value;
    const revenue = revenueP.empty || revenueP.invalid ? Number.NaN : revenueP.value;
    const impressions = impressionsP.empty || impressionsP.invalid ? Number.NaN : impressionsP.value;
    const clicks = clicksP.empty || clicksP.invalid ? Number.NaN : clicksP.value;
    const conversions = conversionsP.empty || conversionsP.invalid ? Number.NaN : conversionsP.value;

    if (name.length < 2) errors.name = 'Enter at least 2 characters.';
    else if (name.length > MAX_NAME_LENGTH) errors.name = `Keep under ${MAX_NAME_LENGTH} characters.`;

    if (!PLATFORM_COLOR_MAP[platform]) errors.platform = 'Select a valid platform.';

    if (!Number.isFinite(spend) || spend < 0) errors.spend = 'Enter a non-negative TND amount.';
    else if (spend > MAX_MONETARY_VALUE) errors.spend = 'Amount exceeds maximum supported limit.';
    if (!Number.isFinite(revenue) || revenue < 0) errors.revenue = 'Enter a non-negative TND amount.';
    else if (revenue > MAX_MONETARY_VALUE) errors.revenue = 'Amount exceeds maximum supported limit.';

    if (!Number.isInteger(impressions) || impressions < 0) {
      errors.impressions = 'Enter a whole number (0 or more).';
    } else if (impressions > MAX_COUNT_VALUE) {
      errors.impressions = 'Count exceeds maximum supported limit.';
    }
    if (!Number.isInteger(clicks) || clicks < 0) {
      errors.clicks = 'Enter a whole number (0 or more).';
    } else if (clicks > MAX_COUNT_VALUE) {
      errors.clicks = 'Count exceeds maximum supported limit.';
    }
    if (!Number.isInteger(conversions) || conversions < 0) {
      errors.conversions = 'Enter a whole number (0 or more).';
    } else if (conversions > MAX_COUNT_VALUE) {
      errors.conversions = 'Count exceeds maximum supported limit.';
    }

    if (!errors.clicks && !errors.impressions && clicks > impressions) {
      errors.clicks = 'Clicks cannot exceed impressions.';
    }
    if (!errors.conversions && !errors.clicks && conversions > clicks) {
      errors.conversions = 'Conversions cannot exceed clicks.';
    }

    const isValid = Object.keys(errors).length === 0;
    return {
      isValid,
      errors,
      data: isValid
        ? {
            name,
            platform,
            spend: Math.round(spend * 100) / 100,
            revenue: Math.round(revenue * 100) / 100,
            impressions,
            clicks,
            conversions
          }
        : null
    };
  }

  function normalizeStoredCampaign(item) {
    if (!item || typeof item !== 'object') return null;
    const check = validateCampaignInput({
      name: typeof item.name === 'string' ? item.name : '',
      platform: typeof item.platform === 'string' ? item.platform : '',
      spend: item.spend,
      revenue: item.revenue,
      impressions: item.impressions,
      clicks: item.clicks,
      conversions: item.conversions
    });
    if (!check.isValid) return null;

    return {
      id: typeof item.id === 'string' && item.id ? item.id : generateId('cmp'),
      ...check.data,
      createdAt: Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : Date.now()
    };
  }

  function generateId(prefix = 'cmp') {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return `${prefix}-${window.crypto.randomUUID()}`;
    }
    return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  }

  /* ------------------------------------------------------------------------
     LocalStorage Persistence (Safe Backups & Warnings)
     ------------------------------------------------------------------------ */

  function showStorageWarning(message) {
    dom.storageWarningText.textContent = message;
    dom.storageWarning.hidden = false;
  }

  function backupCorruptStorageValue(key, raw) {
    if (typeof raw !== 'string' || raw.length === 0) return;
    try {
      window.localStorage.setItem(`${key}_backup`, raw);
    } catch (error) {
      // Best-effort backup; warning banner still informs the user
    }
  }

  function classifyStorageError(error, actionLabel, defaultMessage) {
    const name = error && error.name ? error.name : '';
    const code = error && typeof error.code === 'number' ? error.code : 0;
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22 || code === 1014) {
      return `Browser storage is full (quota exceeded) while ${actionLabel}. Export a CSV backup and remove unused items so future changes can save.`;
    }
    if (name === 'SecurityError' || name === 'InvalidStateError') {
      return `Browser LocalStorage is unavailable or blocked while ${actionLabel}. Changes work for this session only and will not persist after closing this tab.`;
    }
    return defaultMessage;
  }

  function loadStorageArray(key, normalizeFn, { label, seedWhenMissing = null, fallbackOnError = () => [] } = {}) {
    let raw = null;
    try {
      raw = window.localStorage.getItem(key);
      if (raw === null) {
        if (typeof seedWhenMissing === 'function') {
          const seeded = seedWhenMissing();
          saveStorageArray(key, seeded, `${label} could not be saved to LocalStorage.`);
          return seeded;
        }
        return [];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        throw new Error(`Stored ${label} is not an array`);
      }
      const valid = parsed.map(normalizeFn).filter(Boolean);
      const dropped = parsed.length - valid.length;
      if (parsed.length > 0 && valid.length === 0) {
        throw new Error(`Stored ${label} entries were unreadable`);
      }
      if (dropped > 0) {
        backupCorruptStorageValue(key, raw);
        showStorageWarning(`${dropped} unreadable ${label} ${dropped === 1 ? 'entry was' : 'entries were'} skipped. A backup copy was saved in LocalStorage.`);
      }
      return valid;
    } catch (error) {
      const storageErr = error && (error.name === 'SecurityError' || error.name === 'InvalidStateError');
      if (storageErr) {
        showStorageWarning(classifyStorageError(error, `reading ${label}`, `${label} storage is unavailable.`));
        return fallbackOnError();
      }
      backupCorruptStorageValue(key, raw);
      const fallback = fallbackOnError();
      const backupNote = raw ? ' A backup of the raw data was saved in LocalStorage.' : '';
      showStorageWarning(`${label} data in LocalStorage could not be read.${backupNote} Loaded defaults for this session.`);
      return fallback;
    }
  }

  function saveStorageArray(key, list, warningMessage) {
    try {
      window.localStorage.setItem(key, JSON.stringify(list));
      return true;
    } catch (error) {
      const msg = classifyStorageError(error, 'saving changes', warningMessage);
      showStorageWarning(msg);
      if (dom['toast-container']) showToast(msg, { variant: 'error' });
      return false;
    }
  }

  function loadCampaignsFromStorage() {
    return loadStorageArray(STORAGE_KEY, normalizeStoredCampaign, {
      label: 'campaign',
      seedWhenMissing: createSampleCampaigns,
      fallbackOnError: createSampleCampaigns
    });
  }

  function saveCampaignsToStorage(campaigns) {
    return saveStorageArray(
      STORAGE_KEY,
      campaigns,
      'Changes are active in memory, but LocalStorage could not be updated.'
    );
  }

  function commitCampaigns(nextCampaigns) {
    resetChartHover();
    state.campaigns = nextCampaigns;
    saveCampaignsToStorage(nextCampaigns);
    renderAll();
  }

  /* ------------------------------------------------------------------------
     Filtering & Sorting
     ------------------------------------------------------------------------ */

  function matchesPlatformFilter(platform, filterValue) {
    const matcher = PLATFORM_FILTER_MAP[filterValue];
    return matcher ? matcher.matches(platform) : platform === filterValue;
  }

  function getFilteredCampaigns() {
    if (
      filteredCache.campaignsRef === state.campaigns
      && filteredCache.platformFilter === state.platformFilter
      && filteredCache.searchQuery === state.searchQuery
    ) {
      return filteredCache.result;
    }
    const query = state.searchQuery.trim().toLowerCase();
    const matcher = PLATFORM_FILTER_MAP[state.platformFilter];
    const result = state.campaigns.filter((c) => {
      const matchesPlatform = matcher ? matcher.matches(c.platform) : c.platform === state.platformFilter;
      const matchesSearch = !query || c.name.toLowerCase().includes(query);
      return matchesPlatform && matchesSearch;
    });
    filteredCache.campaignsRef = state.campaigns;
    filteredCache.platformFilter = state.platformFilter;
    filteredCache.searchQuery = state.searchQuery;
    filteredCache.result = result;
    return result;
  }

  function compareNullable(a, b, direction = 'desc') {
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    if (Math.abs(a - b) < 1e-9) return 0;
    return direction === 'asc' ? a - b : b - a;
  }

  function sortCampaigns(list) {
    const decorated = list.map((campaign) => ({ campaign, kpis: calculateKPIs(campaign) }));
    decorated.sort((a, b) => {
      switch (state.sortBy) {
        case 'roas-desc': return compareNullable(a.kpis.roas, b.kpis.roas, 'desc');
        case 'revenue-desc': return b.campaign.revenue - a.campaign.revenue;
        case 'spend-desc': return b.campaign.spend - a.campaign.spend;
        case 'ctr-desc': return compareNullable(a.kpis.ctr, b.kpis.ctr, 'desc');
        case 'cpc-asc': return compareNullable(a.kpis.cpc, b.kpis.cpc, 'asc');
        case 'cpc-desc': return compareNullable(a.kpis.cpc, b.kpis.cpc, 'desc');
        case 'cpa-asc': return compareNullable(a.kpis.cpa, b.kpis.cpa, 'asc');
        case 'name-asc': return a.campaign.name.localeCompare(b.campaign.name);
        case 'newest':
        default: return b.campaign.createdAt - a.campaign.createdAt;
      }
    });
    return decorated.map((entry) => entry.campaign);
  }

  function getTopCampaignsByRoas(list, limit = 3) {
    return list
      .map((campaign) => ({ campaign, kpis: calculateKPIs(campaign) }))
      .filter((entry) => entry.kpis.roas !== null)
      .sort((a, b) => {
        if (Math.abs(b.kpis.roas - a.kpis.roas) > 1e-9) return b.kpis.roas - a.kpis.roas;
        if (Math.abs(b.campaign.revenue - a.campaign.revenue) > 1e-9) return b.campaign.revenue - a.campaign.revenue;
        return a.campaign.name.localeCompare(b.campaign.name);
      })
      .slice(0, limit);
  }

  /* ------------------------------------------------------------------------
     DOM Caching & Select Population
     ------------------------------------------------------------------------ */

  function cacheDom() {
    const ids = [
      'sidebar', 'sidebar-backdrop', 'sidebar-open-btn', 'sidebar-close-btn',
      'nav-campaign-count', 'storage-meta', 'export-csv-btn', 'reset-samples-btn', 'clear-all-btn',
      'page-title', 'page-subtitle', 'platform-filter', 'new-campaign-btn',
      'main-content', 'storage-warning', 'storage-warning-text', 'storage-warning-close',
      'total-spend', 'total-revenue', 'total-profit', 'total-impressions', 'total-clicks', 'total-conversions',
      'filter-status-pill', 'filter-reset-btn', 'top-campaigns-grid', 'top-campaigns-empty',
      'kpi-ctr', 'kpi-ctr-note', 'kpi-cpc', 'kpi-cpc-note', 'kpi-cpm', 'kpi-cpm-note',
      'kpi-cpa', 'kpi-cpa-note', 'kpi-cvr', 'kpi-cvr-note', 'kpi-roas', 'kpi-roas-note', 'kpi-roas-badge',
      'chart-spend-revenue', 'empty-spend-revenue', 'subtitle-spend-revenue',
      'chart-roas', 'empty-roas', 'subtitle-roas',
      'chart-platform-share', 'empty-platform-share', 'platform-share-legend',
      'chart-efficiency', 'empty-efficiency', 'subtitle-efficiency',
      'table-count-label', 'table-export-scope', 'table-export-csv-btn',
      'import-csv-btn', 'table-import-csv-btn', 'import-csv-modal', 'import-close-btn',
      'import-dropzone', 'import-file-input', 'import-browse-btn', 'import-template-btn', 'import-error-alert',
      'import-preview-panel', 'import-file-name', 'import-delimiter-pill',
      'import-encoding-pill', 'import-ignored-kpi-pill', 'import-count-ready',
      'import-count-dup', 'import-count-invalid', 'import-include-duplicates',
      'import-preview-tbody', 'import-action-note', 'import-cancel-btn', 'import-confirm-btn',
      'search-input', 'sort-select', 'campaigns-table', 'campaigns-tbody', 'campaigns-tfoot',
      'table-empty-state', 'empty-state-title', 'empty-state-text',
      'empty-add-btn', 'empty-reset-btn', 'empty-clear-filter-btn',
      'section-form', 'form-heading', 'form-subtitle', 'editing-indicator', 'campaign-form',
      'form-error-summary', 'input-name', 'input-platform', 'input-spend', 'input-revenue',
      'input-impressions', 'input-clicks', 'input-conversions',
      'submit-campaign-btn', 'cancel-edit-btn', 'clear-form-btn',
      'preview-ctr', 'preview-cpc', 'preview-cpm', 'preview-cpa', 'preview-cvr', 'preview-roas',
      'compare-select-a', 'compare-select-b', 'compare-swap-btn', 'compare-export-csv-btn', 'compare-warning',
      'compare-empty-state', 'compare-empty-title', 'compare-empty-text',
      'compare-add-btn', 'compare-reset-btn', 'compare-results', 'compare-summary-grid',
      'compare-th-a', 'compare-th-b', 'compare-tbody',
      'compare-legend-a', 'compare-legend-b',
      'compare-objective-select', 'insights-verdict', 'insights-verdict-badge',
      'insights-verdict-title', 'insights-verdict-sub', 'insights-verdict-pill',
      'insights-explanation', 'insights-observations',
      'compare-quick-mode', 'compare-ab-mode', 'compare-mode-hint', 'ab-count-badge',
      'ab-form', 'ab-insufficient-notice', 'ab-error-summary', 'ab-name', 'ab-hypothesis', 'ab-variable', 'ab-kpi',
      'ab-select-a', 'ab-select-b', 'ab-save-btn', 'ab-reset-btn',
      'ab-preview-kpi-chip', 'ab-preview-name-a', 'ab-preview-name-b',
      'ab-preview-val-a', 'ab-preview-val-b', 'ab-preview-diff', 'ab-preview-raw-delta',
      'ab-count-label', 'ab-export-csv-btn', 'ab-experiments-list', 'ab-empty-state',
      'sim-form', 'sim-name', 'sim-platform',
      'sim-budget', 'sim-cpc', 'sim-cvr', 'sim-aov',
      'sim-budget-range', 'sim-cpc-range', 'sim-cvr-range', 'sim-aov-range',
      'sim-reset-btn', 'sim-scenario-title', 'sim-scenario-meta',
      'sim-out-clicks', 'sim-note-clicks', 'sim-out-conversions', 'sim-note-conversions',
      'sim-out-revenue', 'sim-note-revenue', 'sim-out-diff', 'sim-note-diff',
      'sim-out-roas', 'sim-note-roas', 'sim-roas-badge', 'sim-out-cpa', 'sim-note-cpa',
      'chart-sim-spend-rev', 'empty-sim-spend-rev',
      'chart-sim-revenue-curve', 'empty-sim-curve',
      'chart-sim-funnel', 'empty-sim-funnel', 'sim-funnel-pill',
      'sim-scenario-analysis', 'scen-reset-btn',
      'scen-pess-cpc', 'scen-pess-cvr', 'scen-opt-cpc', 'scen-opt-cvr',
      'scen-pess-desc', 'scen-exp-pair', 'scen-exp-desc', 'scen-opt-desc',
      'scen-constants-note', 'scen-tbody',
      'chart-scen-clicks', 'empty-scen-clicks',
      'chart-scen-conversions', 'empty-scen-conversions',
      'chart-scen-revenue', 'empty-scen-revenue',
      'chart-scen-roas', 'empty-scen-roas',
      'sim-save-btn', 'sim-history-panel', 'sim-history-count', 'sim-history-export-csv-btn',
      'sim-history-table-wrap', 'sim-history-tbody', 'sim-history-empty', 'sim-history-scroll-hint',
      'chart-cmp-spend-rev', 'chart-cmp-rates', 'chart-cmp-costs', 'chart-cmp-roas',
      'chart-tooltip', 'confirm-modal', 'confirm-title', 'confirm-message',
      'confirm-cancel-btn', 'confirm-accept-btn', 'toast-container'
    ];
    ids.forEach((id) => {
      dom[id] = document.getElementById(id);
    });
    // Friendly aliases for frequently accessed nodes
    dom.storageWarning = dom['storage-warning'];
    dom.storageWarningText = dom['storage-warning-text'];
  }

  function populatePlatformSelects() {
    dom['platform-filter'].replaceChildren();
    PLATFORM_FILTERS.forEach(({ value, label }) => {
      const filterOpt = document.createElement('option');
      filterOpt.value = value;
      filterOpt.textContent = label;
      dom['platform-filter'].appendChild(filterOpt);
    });

    PLATFORMS.forEach(({ name }) => {
      const inputOpt = document.createElement('option');
      inputOpt.value = name;
      inputOpt.textContent = name;
      dom['input-platform'].appendChild(inputOpt);

      if (dom['sim-platform']) {
        const simOpt = document.createElement('option');
        simOpt.value = name;
        simOpt.textContent = name;
        dom['sim-platform'].appendChild(simOpt);
      }
    });
    if (dom['sim-platform']) {
      dom['sim-platform'].value = 'Meta Ads';
    }
  }

  /* ------------------------------------------------------------------------
     Rendering: Summary, KPI Cards, Table & Preview
     ------------------------------------------------------------------------ */

  function setKpiDisplay(valueEl, noteEl, formatted, isMissing, normalNote, zeroNote) {
    valueEl.textContent = formatted;
    valueEl.classList.toggle('kpi-value-na', isMissing);
    noteEl.textContent = isMissing ? zeroNote : normalNote;
    noteEl.classList.toggle('kpi-note-warn', isMissing);
  }

  function renderSummaryAndKPIs(visibleCampaigns) {
    const totals = calculateTotals(visibleCampaigns);
    const kpis = calculateKPIs(totals);
    const hasRows = visibleCampaigns.length > 0;

    dom['nav-campaign-count'].textContent = String(state.campaigns.length);
    if (dom['storage-meta']) {
      const noun = state.campaigns.length === 1 ? 'campaign' : 'campaigns';
      dom['storage-meta'].textContent = `${state.campaigns.length} ${noun} · ${CURRENCY}`;
    }
    dom['total-spend'].textContent = formatTND(totals.spend);
    dom['total-revenue'].textContent = formatTND(totals.revenue);
    dom['total-profit'].textContent = formatTND(kpis.netReturn, true);
    dom['total-profit'].classList.toggle('summary-value-emerald', kpis.netReturn > 0);
    dom['total-profit'].classList.toggle('summary-value-negative', kpis.netReturn < 0);
    dom['total-impressions'].textContent = formatInt(totals.impressions);
    dom['total-clicks'].textContent = formatInt(totals.clicks);
    dom['total-conversions'].textContent = formatInt(totals.conversions);

    setKpiDisplay(
      dom['kpi-ctr'], dom['kpi-ctr-note'],
      hasRows ? formatPercent(kpis.ctr) : '—',
      hasRows && kpis.ctr === null,
      'Click-through rate',
      'N/A — 0 impressions'
    );
    setKpiDisplay(
      dom['kpi-cpc'], dom['kpi-cpc-note'],
      hasRows ? formatUnitTnd(kpis.cpc) : '—',
      hasRows && kpis.cpc === null,
      'Average cost per click',
      'N/A — 0 clicks'
    );
    setKpiDisplay(
      dom['kpi-cpm'], dom['kpi-cpm-note'],
      hasRows ? formatUnitTnd(kpis.cpm) : '—',
      hasRows && kpis.cpm === null,
      'Cost per 1,000 impressions',
      'N/A — 0 impressions'
    );
    setKpiDisplay(
      dom['kpi-cpa'], dom['kpi-cpa-note'],
      hasRows ? formatUnitTnd(kpis.cpa) : '—',
      hasRows && kpis.cpa === null,
      'Cost per acquisition',
      'N/A — 0 conversions'
    );
    setKpiDisplay(
      dom['kpi-cvr'], dom['kpi-cvr-note'],
      hasRows ? formatPercent(kpis.cvr) : '—',
      hasRows && kpis.cvr === null,
      'Click-to-conversion rate',
      'N/A — 0 clicks'
    );
    setKpiDisplay(
      dom['kpi-roas'], dom['kpi-roas-note'],
      hasRows ? formatRoas(kpis.roas) : '—',
      hasRows && kpis.roas === null,
      'Revenue / Ad spend',
      'N/A — 0.00 TND spend'
    );

    const badge = dom['kpi-roas-badge'];
    if (!hasRows) {
      badge.textContent = 'No data';
      badge.className = 'status-badge status-neutral';
    } else {
      const tone = getRoasTone(kpis.roas);
      badge.textContent = tone.label;
      badge.className = `status-badge ${tone.className}`;
    }
  }

  function createNumericCell(text, isNa) {
    const td = document.createElement('td');
    td.className = isNa ? 'num cell-na' : 'num';
    td.textContent = text;
    return td;
  }

  function createSvgIcon(paths, size = 13) {
    const NS = 'http://www.w3.org/2000/svg';
    if (typeof document.createElementNS !== 'function') return null;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    paths.forEach((d) => {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    });
    return svg;
  }

  function createActionButton(label, className, iconPaths, onClick, dataAttrs = null) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn-table ${className}`;
    btn.setAttribute('aria-label', label);
    btn.title = label;
    const icon = createSvgIcon(iconPaths, 13);
    if (icon) btn.appendChild(icon);
    const span = document.createElement('span');
    span.className = 'btn-table-label';
    span.textContent = label;
    btn.appendChild(span);
    if (dataAttrs) {
      Object.entries(dataAttrs).forEach(([k, v]) => {
        btn.dataset[k] = v;
      });
    } else if (typeof onClick === 'function') {
      btn.addEventListener('click', onClick);
    }
    return btn;
  }

  function renderTableTotals(visibleCampaigns) {
    const tfoot = dom['campaigns-tfoot'];
    if (!tfoot) return;
    tfoot.replaceChildren();
    if (visibleCampaigns.length === 0) return;

    const totals = calculateTotals(visibleCampaigns);
    const k = calculateKPIs(totals);
    const tone = getRoasTone(k.roas);
    const tr = document.createElement('tr');

    const labelTd = document.createElement('td');
    labelTd.textContent = 'Totals';
    tr.appendChild(labelTd);

    const countTd = document.createElement('td');
    countTd.className = 'cell-na';
    countTd.textContent = `${visibleCampaigns.length} ${visibleCampaigns.length === 1 ? 'row' : 'rows'}`;
    tr.appendChild(countTd);

    tr.appendChild(createNumericCell(formatAmount(totals.spend), false));
    tr.appendChild(createNumericCell(formatInt(totals.impressions), false));
    tr.appendChild(createNumericCell(formatInt(totals.clicks), false));
    tr.appendChild(createNumericCell(formatInt(totals.conversions), false));
    tr.appendChild(createNumericCell(formatAmount(totals.revenue), false));
    tr.appendChild(createNumericCell(formatPercent(k.ctr), k.ctr === null));
    tr.appendChild(createNumericCell(formatUnitAmount(k.cpc), k.cpc === null));
    tr.appendChild(createNumericCell(formatUnitAmount(k.cpm), k.cpm === null));
    tr.appendChild(createNumericCell(formatUnitAmount(k.cpa), k.cpa === null));
    tr.appendChild(createNumericCell(formatPercent(k.cvr), k.cvr === null));

    const roasTd = document.createElement('td');
    roasTd.className = 'num';
    const badge = document.createElement('span');
    badge.className = `status-badge ${tone.className}`;
    badge.textContent = formatRoas(k.roas);
    roasTd.appendChild(badge);
    tr.appendChild(roasTd);

    const actTd = document.createElement('td');
    actTd.className = 'actions-col';
    actTd.textContent = 'Weighted';
    tr.appendChild(actTd);

    tfoot.appendChild(tr);
  }

  function renderTable(visibleCampaigns, preSorted = null) {
    const sorted = preSorted || sortCampaigns(visibleCampaigns);
    const totalCount = state.campaigns.length;
    const isFiltered = state.platformFilter !== 'all' || state.searchQuery.trim() !== '';

    dom['table-count-label'].textContent = isFiltered
      ? `Showing ${sorted.length} of ${totalCount} campaigns`
      : `Showing ${sorted.length} ${sorted.length === 1 ? 'campaign' : 'campaigns'}`;
    updateExportControls(visibleCampaigns);

    const tbody = dom['campaigns-tbody'];
    tbody.replaceChildren();
    if (dom['campaigns-tfoot']) dom['campaigns-tfoot'].replaceChildren();

    const tableWrap = dom['campaigns-table'].closest('.table-scroll');
    if (sorted.length === 0) {
      tableWrap.hidden = true;
      dom['table-empty-state'].hidden = false;
      if (totalCount === 0) {
        dom['empty-state-title'].textContent = 'No campaigns yet';
        dom['empty-state-text'].textContent = 'Add your first marketing campaign or load the five sample campaigns to analyze KPIs.';
        dom['empty-add-btn'].hidden = false;
        dom['empty-reset-btn'].hidden = false;
        dom['empty-clear-filter-btn'].hidden = true;
      } else {
        dom['empty-state-title'].textContent = 'No matching campaigns';
        dom['empty-state-text'].textContent = 'Try adjusting your search query or platform filter.';
        dom['empty-add-btn'].hidden = true;
        dom['empty-reset-btn'].hidden = true;
        dom['empty-clear-filter-btn'].hidden = false;
      }
      return;
    }

    tableWrap.hidden = false;
    dom['table-empty-state'].hidden = true;

    const fragment = typeof document.createDocumentFragment === 'function'
      ? document.createDocumentFragment()
      : tbody;

    sorted.forEach((campaign) => {
      const k = calculateKPIs(campaign);
      const tone = getRoasTone(k.roas);
      const tr = document.createElement('tr');
      if (state.editingId === campaign.id) tr.classList.add('is-editing');

      const nameTd = document.createElement('td');
      nameTd.className = 'campaign-name-cell';
      nameTd.textContent = campaign.name;
      nameTd.title = campaign.name;
      tr.appendChild(nameTd);

      const platTd = document.createElement('td');
      const pill = document.createElement('span');
      pill.className = 'platform-pill';
      const dot = document.createElement('span');
      dot.className = 'platform-dot';
      dot.style.backgroundColor = PLATFORM_COLOR_MAP[campaign.platform] || '#10b981';
      pill.append(dot, document.createTextNode(campaign.platform));
      platTd.appendChild(pill);
      tr.appendChild(platTd);

      tr.appendChild(createNumericCell(formatAmount(campaign.spend), false));
      tr.appendChild(createNumericCell(formatInt(campaign.impressions), false));
      tr.appendChild(createNumericCell(formatInt(campaign.clicks), false));
      tr.appendChild(createNumericCell(formatInt(campaign.conversions), false));
      tr.appendChild(createNumericCell(formatAmount(campaign.revenue), false));
      tr.appendChild(createNumericCell(formatPercent(k.ctr), k.ctr === null));
      tr.appendChild(createNumericCell(formatUnitAmount(k.cpc), k.cpc === null));
      tr.appendChild(createNumericCell(formatUnitAmount(k.cpm), k.cpm === null));
      tr.appendChild(createNumericCell(formatUnitAmount(k.cpa), k.cpa === null));
      tr.appendChild(createNumericCell(formatPercent(k.cvr), k.cvr === null));

      const roasTd = document.createElement('td');
      roasTd.className = 'num';
      const badge = document.createElement('span');
      badge.className = `status-badge ${tone.className}`;
      badge.textContent = formatRoas(k.roas);
      roasTd.appendChild(badge);
      tr.appendChild(roasTd);

      const actionsTd = document.createElement('td');
      actionsTd.className = 'actions-col';
      const wrap = document.createElement('div');
      wrap.className = 'row-actions';
      wrap.append(
        createActionButton(
          'Edit',
          'btn-table-edit',
          ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z'],
          null,
          { action: 'edit-campaign', id: campaign.id }
        ),
        createActionButton(
          'Delete',
          'btn-table-delete',
          ['M3 6h18', 'M8 6V4h8v2', 'm6 6 1 14h10l1-14'],
          null,
          { action: 'delete-campaign', id: campaign.id }
        )
      );
      actionsTd.appendChild(wrap);
      tr.appendChild(actionsTd);

      fragment.appendChild(tr);
    });

    if (fragment !== tbody) tbody.appendChild(fragment);
    renderTableTotals(sorted);
  }

  function updateLivePreview() {
    const spend = parseFieldNumber(dom['input-spend'].value);
    const revenue = parseFieldNumber(dom['input-revenue'].value);
    const impressions = parseFieldNumber(dom['input-impressions'].value);
    const clicks = parseFieldNumber(dom['input-clicks'].value);
    const conversions = parseFieldNumber(dom['input-conversions'].value);

    const k = calculateKPIs({
      spend: Number.isFinite(spend) && spend >= 0 ? spend : Number.NaN,
      revenue: Number.isFinite(revenue) && revenue >= 0 ? revenue : Number.NaN,
      impressions: Number.isFinite(impressions) && impressions >= 0 ? impressions : Number.NaN,
      clicks: Number.isFinite(clicks) && clicks >= 0 ? clicks : Number.NaN,
      conversions: Number.isFinite(conversions) && conversions >= 0 ? conversions : Number.NaN
    });

    const entries = [
      ['preview-ctr', formatPercent(k.ctr), k.ctr === null],
      ['preview-cpc', formatUnitTnd(k.cpc), k.cpc === null],
      ['preview-cpm', formatUnitTnd(k.cpm), k.cpm === null],
      ['preview-cpa', formatUnitTnd(k.cpa), k.cpa === null],
      ['preview-cvr', formatPercent(k.cvr), k.cvr === null],
      ['preview-roas', formatRoas(k.roas), k.roas === null]
    ];

    entries.forEach(([id, text, isNa]) => {
      dom[id].textContent = text;
      dom[id].classList.toggle('is-na', isNa);
    });
  }

  /* ------------------------------------------------------------------------
     Canvas Charts (HiDPI crisp rendering + interactive hover tooltips)
     ------------------------------------------------------------------------ */

  function prepareCanvas(canvas) {
    const rect = canvas.parentElement.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    return { ctx, width: rect.width, height: rect.height };
  }

  function niceMax(value) {
    if (!Number.isFinite(value) || value <= 0) return 10;
    const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
    const normalized = value / magnitude;
    if (normalized <= 1.2) return 1.2 * magnitude;
    if (normalized <= 2) return 2 * magnitude;
    if (normalized <= 5) return 5 * magnitude;
    return 10 * magnitude;
  }

  function drawRoundedRectTop(ctx, x, y, w, h, r) {
    if (h <= 0 || w <= 0) return;
    const rad = Math.min(r, w / 2, h);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
  }

  function drawRoundedRectRight(ctx, x, y, w, h, r) {
    if (w <= 0 || h <= 0) return;
    const rad = Math.min(r, w, h / 2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
  }

  function aggregateByPlatform(campaigns) {
    const map = new Map();
    campaigns.forEach((c) => {
      const prev = map.get(c.platform) || { label: c.platform, spend: 0, revenue: 0, count: 0 };
      map.set(c.platform, {
        label: c.platform,
        spend: prev.spend + c.spend,
        revenue: prev.revenue + c.revenue,
        count: prev.count + 1
      });
    });
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }

  function drawChartGrid(ctx, pad, plotW, plotH, maxVal, formatTick, { steps = 4, baseLineAlpha = 0.065 } = {}) {
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    for (let i = 0; i <= steps; i += 1) {
      const val = (maxVal / steps) * i;
      const y = pad.top + plotH - (val / maxVal) * plotH;
      ctx.strokeStyle = i === 0 ? `rgba(255, 255, 255, ${baseLineAlpha === 0.065 ? 0.065 : 0.14})` : 'rgba(255, 255, 255, 0.065)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      ctx.fillStyle = '#8da299';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatTick(val), pad.left - 8, y);
    }
  }

  function updateChartCapSubtitle(elId, totalCount, defaultText, prefix = 'Showing first') {
    const el = dom[elId];
    if (!el) return;
    el.textContent = totalCount > 10
      ? `${defaultText} · ${prefix} 10 of ${totalCount}`
      : defaultText;
  }

  function drawSpendRevenueChart(visibleCampaigns) {
    const canvas = dom['chart-spend-revenue'];
    const emptyEl = dom['empty-spend-revenue'];
    chartHitAreas.spendRevenue = [];
    updateChartCapSubtitle(
      'subtitle-spend-revenue',
      state.chartGroupMode === 'platform' ? 0 : visibleCampaigns.length,
      'Compare advertising spend and revenue in TND'
    );

    if (visibleCampaigns.length === 0) {
      emptyEl.hidden = false;
      canvas.style.visibility = 'hidden';
      return;
    }
    emptyEl.hidden = true;
    canvas.style.visibility = 'visible';

    const surface = prepareCanvas(canvas);
    if (!surface) return;
    const { ctx, width, height } = surface;

    const groups = state.chartGroupMode === 'platform'
      ? aggregateByPlatform(visibleCampaigns)
      : visibleCampaigns.slice(0, 10).map((c) => ({
          label: c.name,
          spend: c.spend,
          revenue: c.revenue,
          count: 1
        }));

    const hoverIdx = chartHover.spendRevenue >= 0 && chartHover.spendRevenue < groups.length
      ? chartHover.spendRevenue
      : -1;

    const pad = { top: 18, right: 16, bottom: 44, left: 56 };
    const plotW = Math.max(40, width - pad.left - pad.right);
    const plotH = Math.max(40, height - pad.top - pad.bottom);
    const maxVal = niceMax(Math.max(...groups.map((g) => Math.max(g.spend, g.revenue)), 1));

    drawChartGrid(ctx, pad, plotW, plotH, maxVal, (v) => compactFormatter.format(v));

    const slotW = plotW / groups.length;
    const barW = Math.min(26, Math.max(7, (slotW - 18) / 2));
    const gap = Math.min(6, barW * 0.25);

    groups.forEach((group, idx) => {
      const slotX = pad.left + slotW * idx;
      const centerX = slotX + slotW / 2;
      const spendH = (group.spend / maxVal) * plotH;
      const revH = (group.revenue / maxVal) * plotH;
      const isHovered = idx === hoverIdx;

      if (isHovered) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.fillRect(slotX + 2, pad.top, Math.max(0, slotW - 4), plotH);
      }

      ctx.save();
      ctx.globalAlpha = hoverIdx === -1 || isHovered ? 1 : 0.4;

      ctx.fillStyle = isHovered ? '#7dd3fc' : '#38bdf8';
      drawRoundedRectTop(ctx, centerX - barW - gap / 2, pad.top + plotH - spendH, barW, spendH, 5);

      ctx.fillStyle = isHovered ? '#34d399' : '#10b981';
      drawRoundedRectTop(ctx, centerX + gap / 2, pad.top + plotH - revH, barW, revH, 5);
      ctx.restore();

      ctx.fillStyle = isHovered ? '#f2f6f4' : '#a1b1aa';
      ctx.font = isHovered ? '600 11px "Segoe UI", system-ui, sans-serif' : '11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const maxChars = slotW < 58 ? 6 : slotW < 78 ? 9 : slotW < 102 ? 12 : 15;
      ctx.fillText(shortLabel(group.label, maxChars), centerX, pad.top + plotH + 10);

      const roas = safeDivide(group.revenue, group.spend);
      chartHitAreas.spendRevenue.push({
        type: 'rect',
        index: idx,
        x: slotX,
        y: pad.top,
        w: slotW,
        h: plotH,
        title: group.label,
        rows: [
          ['Ad Spend', formatTND(group.spend)],
          ['Revenue', formatTND(group.revenue)],
          ['Net Return', formatTND(group.revenue - group.spend, true)],
          ['ROAS', formatRoas(roas)]
        ]
      });
    });
  }

  function drawRoasChart(visibleCampaigns) {
    const canvas = dom['chart-roas'];
    const emptyEl = dom['empty-roas'];
    chartHitAreas.roas = [];
    updateChartCapSubtitle(
      'subtitle-roas',
      visibleCampaigns.length,
      'Return on ad spend by campaign with 1.00x break-even line',
      'Showing top'
    );

    if (visibleCampaigns.length === 0) {
      emptyEl.hidden = false;
      canvas.style.visibility = 'hidden';
      return;
    }
    emptyEl.hidden = true;
    canvas.style.visibility = 'visible';

    const surface = prepareCanvas(canvas);
    if (!surface) return;
    const { ctx, width, height } = surface;

    const items = visibleCampaigns
      .map((c) => ({ campaign: c, roas: calculateKPIs(c).roas }))
      .sort((a, b) => compareNullable(a.roas, b.roas, 'desc'))
      .slice(0, 10);

    const hoverIdx = chartHover.roas >= 0 && chartHover.roas < items.length
      ? chartHover.roas
      : -1;

    const labelPad = width >= 720 ? 176 : 126;
    const labelChars = width >= 720 ? 24 : 17;
    const pad = { top: 12, right: 58, bottom: 26, left: labelPad };
    const plotW = Math.max(40, width - pad.left - pad.right);
    const plotH = Math.max(40, height - pad.top - pad.bottom);
    const highest = Math.max(...items.map((i) => i.roas ?? 0), 1.5);
    const maxVal = niceMax(highest);

    const rowH = plotH / items.length;
    const barH = Math.min(22, Math.max(10, rowH * 0.56));

    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    // Break-even 1.0x reference line
    const breakEvenX = pad.left + (1 / maxVal) * plotW;
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(breakEvenX, pad.top);
    ctx.lineTo(breakEvenX, pad.top + plotH);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = breakEvenX - pad.left < 28 ? 'left' : 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('1.0x', breakEvenX - pad.left < 28 ? pad.left : breakEvenX, pad.top + plotH + 7);

    ctx.fillStyle = '#8da299';
    if (breakEvenX - pad.left >= 28) {
      ctx.textAlign = 'left';
      ctx.fillText('0x', pad.left, pad.top + plotH + 7);
    }
    if (pad.left + plotW - breakEvenX >= 42) {
      ctx.textAlign = 'right';
      ctx.fillText(`${maxVal.toFixed(1)}x`, pad.left + plotW, pad.top + plotH + 7);
    }

    items.forEach((item, idx) => {
      const rowY = pad.top + rowH * idx;
      const yCenter = rowY + rowH / 2;
      const tone = getRoasTone(item.roas);
      const isHovered = idx === hoverIdx;

      if (isHovered) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fillRect(0, rowY + 1, width, Math.max(0, rowH - 2));
      }

      ctx.fillStyle = isHovered ? '#f2f6f4' : '#cbd5d1';
      ctx.font = isHovered ? '600 11px "Segoe UI", system-ui, sans-serif' : '11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(shortLabel(item.campaign.name, labelChars), pad.left - 12, yCenter);

      ctx.fillStyle = isHovered ? 'rgba(255, 255, 255, 0.07)' : 'rgba(255, 255, 255, 0.04)';
      drawRoundedRectRight(ctx, pad.left, yCenter - barH / 2, plotW, barH, 5);

      ctx.save();
      ctx.globalAlpha = hoverIdx === -1 || isHovered ? 1 : 0.4;
      if (item.roas !== null) {
        const w = Math.max(3, (item.roas / maxVal) * plotW);
        ctx.fillStyle = tone.color;
        drawRoundedRectRight(ctx, pad.left, yCenter - barH / 2, w, barH, 5);
        ctx.fillStyle = isHovered ? '#ffffff' : '#e2e8f0';
        ctx.textAlign = 'left';
        ctx.fillText(formatRoas(item.roas), Math.min(pad.left + plotW + 6, pad.left + w + 8), yCenter);
      } else {
        ctx.fillStyle = '#8da299';
        ctx.textAlign = 'left';
        ctx.fillText('N/A', pad.left + 8, yCenter);
      }
      ctx.restore();

      chartHitAreas.roas.push({
        type: 'rect',
        index: idx,
        x: 0,
        y: rowY,
        w: width,
        h: rowH,
        title: item.campaign.name,
        rows: [
          ['Platform', item.campaign.platform],
          ['Ad Spend', formatTND(item.campaign.spend)],
          ['Revenue', formatTND(item.campaign.revenue)],
          ['Net Return', formatTND(item.campaign.revenue - item.campaign.spend, true)],
          ['ROAS', formatRoas(item.roas)],
          ['Status', item.roas === null ? '0.00 TND spend' : tone.label]
        ]
      });
    });
  }

  function syncDonutLegend(activeIndex) {
    const legendEl = dom['platform-share-legend'];
    if (!legendEl) return;
    legendEl.classList.toggle('has-hover', activeIndex >= 0);
    Array.from(legendEl.children).forEach((li, idx) => {
      li.classList.toggle('is-active', idx === activeIndex);
    });
  }

  function drawPlatformShareCanvas(groups, totalSpend) {
    const canvas = dom['chart-platform-share'];
    chartHitAreas.platformShare = [];
    const surface = prepareCanvas(canvas);
    if (!surface) return;
    const { ctx, width, height } = surface;

    const hoverIdx = chartHover.platformShare >= 0 && chartHover.platformShare < groups.length
      ? chartHover.platformShare
      : -1;

    const cx = width / 2;
    const cy = height / 2;
    const baseOuterR = Math.min(width, height) * 0.41;
    const innerR = baseOuterR * 0.62;
    let startAngle = -Math.PI / 2;

    groups.forEach((g, idx) => {
      const slice = (g.spend / totalSpend) * Math.PI * 2;
      const endAngle = startAngle + slice;
      const color = PLATFORM_COLOR_MAP[g.label] || '#10b981';
      const isHovered = idx === hoverIdx;
      const outerR = isHovered ? baseOuterR + 6 : baseOuterR;

      ctx.save();
      ctx.globalAlpha = hoverIdx === -1 || isHovered ? 1 : 0.42;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, startAngle, endAngle);
      ctx.arc(cx, cy, innerR, endAngle, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      ctx.strokeStyle = '#0e1513';
      ctx.lineWidth = isHovered ? 2.5 : 2;
      ctx.stroke();
      ctx.restore();

      const share = (g.spend / totalSpend) * 100;
      const roas = safeDivide(g.revenue, g.spend);
      chartHitAreas.platformShare.push({
        type: 'arc',
        index: idx,
        cx,
        cy,
        innerR,
        outerR: baseOuterR + 6,
        startAngle,
        endAngle,
        title: g.label,
        rows: [
          ['Ad Spend', formatTND(g.spend)],
          ['Share', `${share.toFixed(1)}%`],
          ['Revenue', formatTND(g.revenue)],
          ['ROAS', formatRoas(roas)],
          ['Campaigns', String(g.count)]
        ]
      });

      startAngle = endAngle;
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (hoverIdx >= 0) {
      const active = groups[hoverIdx];
      const activeShare = (active.spend / totalSpend) * 100;
      ctx.fillStyle = PLATFORM_COLOR_MAP[active.label] || '#34d399';
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(shortLabel(active.label, 14).toUpperCase(), cx, cy - 12);

      ctx.fillStyle = '#f2f6f4';
      ctx.font = '700 13.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`${activeShare.toFixed(1)}%`, cx, cy + 4);

      ctx.fillStyle = '#a1b1aa';
      ctx.font = '10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`${compactFormatter.format(active.spend)} TND`, cx, cy + 20);
    } else {
      ctx.fillStyle = '#8da299';
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('TOTAL SPEND', cx, cy - 10);

      ctx.fillStyle = '#f2f6f4';
      ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`${compactFormatter.format(totalSpend)} TND`, cx, cy + 10);
    }
  }

  function drawPlatformShareChart(visibleCampaigns) {
    const canvas = dom['chart-platform-share'];
    const emptyEl = dom['empty-platform-share'];
    const legendEl = dom['platform-share-legend'];
    chartHitAreas.platformShare = [];
    legendEl.replaceChildren();

    const groups = aggregateByPlatform(visibleCampaigns).filter((g) => g.spend > 0);
    const totalSpend = groups.reduce((sum, g) => sum + g.spend, 0);
    lastDonutGroups = groups;
    lastDonutTotalSpend = totalSpend;

    if (groups.length === 0 || totalSpend <= 0) {
      emptyEl.hidden = false;
      canvas.style.visibility = 'hidden';
      legendEl.classList.remove('has-hover');
      return;
    }
    emptyEl.hidden = true;
    canvas.style.visibility = 'visible';

    const fragment = typeof document.createDocumentFragment === 'function'
      ? document.createDocumentFragment()
      : legendEl;

    groups.forEach((g, idx) => {
      const share = (g.spend / totalSpend) * 100;
      const li = document.createElement('li');
      li.className = 'donut-legend-item';
      li.tabIndex = 0;
      li.dataset.donutIdx = String(idx);

      const swatch = document.createElement('span');
      swatch.className = 'donut-swatch';
      swatch.style.backgroundColor = PLATFORM_COLOR_MAP[g.label] || '#10b981';

      const name = document.createElement('span');
      name.className = 'donut-name';
      name.textContent = g.label;

      const val = document.createElement('span');
      val.className = 'donut-value';
      val.textContent = `${share.toFixed(1)}% · ${formatTND(g.spend)}`;

      li.append(swatch, name, val);
      fragment.appendChild(li);
    });

    if (fragment !== legendEl) legendEl.appendChild(fragment);
    drawPlatformShareCanvas(groups, totalSpend);
    syncDonutLegend(chartHover.platformShare);
  }

  function drawEfficiencyChart(visibleCampaigns) {
    const canvas = dom['chart-efficiency'];
    const emptyEl = dom['empty-efficiency'];
    chartHitAreas.efficiency = [];
    updateChartCapSubtitle(
      'subtitle-efficiency',
      visibleCampaigns.length,
      'Unit cost comparison per click and per acquisition (TND)'
    );

    if (visibleCampaigns.length === 0) {
      emptyEl.hidden = false;
      canvas.style.visibility = 'hidden';
      return;
    }
    emptyEl.hidden = true;
    canvas.style.visibility = 'visible';

    const surface = prepareCanvas(canvas);
    if (!surface) return;
    const { ctx, width, height } = surface;

    const items = visibleCampaigns.slice(0, 10).map((c) => ({
      campaign: c,
      kpis: calculateKPIs(c)
    }));
    const hoverIdx = chartHover.efficiency >= 0 && chartHover.efficiency < items.length
      ? chartHover.efficiency
      : -1;
    const allVals = items.flatMap((i) => [i.kpis.cpc ?? 0, i.kpis.cpa ?? 0]);
    const maxVal = niceMax(Math.max(...allVals, 1));

    const pad = { top: 18, right: 16, bottom: 44, left: 52 };
    const plotW = Math.max(40, width - pad.left - pad.right);
    const plotH = Math.max(40, height - pad.top - pad.bottom);

    drawChartGrid(ctx, pad, plotW, plotH, maxVal, (v) => v.toFixed(v < 10 ? 1 : 0));

    const slotW = plotW / items.length;
    const barW = Math.min(24, Math.max(7, (slotW - 18) / 2));
    const gap = Math.min(6, barW * 0.25);

    items.forEach((item, idx) => {
      const slotX = pad.left + slotW * idx;
      const centerX = slotX + slotW / 2;
      const isHovered = idx === hoverIdx;

      if (isHovered) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.fillRect(slotX + 2, pad.top, Math.max(0, slotW - 4), plotH);
      }

      ctx.save();
      ctx.globalAlpha = hoverIdx === -1 || isHovered ? 1 : 0.4;
      if (item.kpis.cpc !== null) {
        const h = (item.kpis.cpc / maxVal) * plotH;
        ctx.fillStyle = isHovered ? '#c4b5fd' : '#a78bfa';
        drawRoundedRectTop(ctx, centerX - barW - gap / 2, pad.top + plotH - h, barW, h, 5);
      }
      if (item.kpis.cpa !== null) {
        const h = (item.kpis.cpa / maxVal) * plotH;
        ctx.fillStyle = isHovered ? '#fbbf24' : '#f59e0b';
        drawRoundedRectTop(ctx, centerX + gap / 2, pad.top + plotH - h, barW, h, 5);
      }
      ctx.restore();

      ctx.fillStyle = isHovered ? '#f2f6f4' : '#a1b1aa';
      ctx.font = isHovered ? '600 11px "Segoe UI", system-ui, sans-serif' : '11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(shortLabel(item.campaign.name, slotW < 64 ? 6 : 12), centerX, pad.top + plotH + 10);

      chartHitAreas.efficiency.push({
        type: 'rect',
        index: idx,
        x: slotX,
        y: pad.top,
        w: slotW,
        h: plotH,
        title: item.campaign.name,
        rows: [
          ['CPC', formatUnitTnd(item.kpis.cpc)],
          ['CPA', formatUnitTnd(item.kpis.cpa)],
          ['CVR', formatPercent(item.kpis.cvr)],
          ['Clicks', formatInt(item.campaign.clicks)],
          ['Conversions', formatInt(item.campaign.conversions)]
        ]
      });
    });
  }

  function redrawSingleChart(key, visibleCampaigns) {
    if (key === 'spendRevenue') {
      drawSpendRevenueChart(sortCampaigns(visibleCampaigns));
    } else if (key === 'roas') {
      drawRoasChart(visibleCampaigns);
    } else if (key === 'platformShare') {
      const groups = aggregateByPlatform(visibleCampaigns).filter((g) => g.spend > 0);
      const totalSpend = groups.reduce((sum, g) => sum + g.spend, 0);
      if (groups.length > 0 && totalSpend > 0) drawPlatformShareCanvas(groups, totalSpend);
      syncDonutLegend(chartHover.platformShare);
    } else if (key === 'efficiency') {
      drawEfficiencyChart(sortCampaigns(visibleCampaigns));
    } else if (key.startsWith('cmp')) {
      renderCompareChartsByKey(key);
    } else if (key.startsWith('sim')) {
      renderSimulatorCharts({ animate: false, onlyKey: key });
    } else if (key.startsWith('scen')) {
      renderScenarioCharts(key);
    }
  }

  function renderFilterStatus(visibleCampaigns) {
    const pill = dom['filter-status-pill'];
    const resetBtn = dom['filter-reset-btn'];
    if (!pill || !resetBtn) return;

    const total = state.campaigns.length;
    const isFiltered = state.platformFilter !== 'all' || state.searchQuery.trim() !== '';
    const countLabel = isFiltered
      ? `Showing ${visibleCampaigns.length} of ${total} campaigns`
      : `${total} ${total === 1 ? 'campaign' : 'campaigns'}`;
    pill.textContent = `${countLabel} · Weighted KPIs`;
    pill.classList.toggle('is-filtered', isFiltered);
    resetBtn.hidden = !isFiltered;
  }

  function renderTopCampaigns(visibleCampaigns) {
    const grid = dom['top-campaigns-grid'];
    const emptyEl = dom['top-campaigns-empty'];
    if (!grid || !emptyEl) return;
    grid.replaceChildren();

    const ranked = getTopCampaignsByRoas(visibleCampaigns, 3);
    if (ranked.length === 0) {
      grid.hidden = true;
      emptyEl.hidden = false;
      return;
    }

    grid.hidden = false;
    emptyEl.hidden = true;

    ranked.forEach(({ campaign, kpis }, idx) => {
      const rank = idx + 1;
      const tone = getRoasTone(kpis.roas);

      const card = document.createElement('article');
      card.className = `top-campaign-card rank-${rank}`;

      const head = document.createElement('div');
      head.className = 'top-campaign-head';

      const rankGroup = document.createElement('div');
      rankGroup.className = 'top-campaign-rank-group';

      const badge = document.createElement('span');
      badge.className = `rank-badge rank-badge-${rank}`;
      badge.textContent = `#${rank}`;

      const info = document.createElement('div');
      info.className = 'top-campaign-info';

      const name = document.createElement('div');
      name.className = 'top-campaign-name';
      name.textContent = campaign.name;
      name.title = campaign.name;

      const plat = document.createElement('div');
      plat.className = 'top-campaign-platform';
      const dot = document.createElement('span');
      dot.className = 'platform-dot';
      dot.style.backgroundColor = PLATFORM_COLOR_MAP[campaign.platform] || '#10b981';
      plat.append(dot, document.createTextNode(campaign.platform));

      info.append(name, plat);
      rankGroup.append(badge, info);

      const roasPill = document.createElement('span');
      roasPill.className = `status-badge ${tone.className}`;
      roasPill.textContent = formatRoas(kpis.roas);

      head.append(rankGroup, roasPill);

      const metrics = document.createElement('div');
      metrics.className = 'top-campaign-metrics';
      const statEntries = [
        ['Revenue', formatTND(campaign.revenue)],
        ['Spend', formatTND(campaign.spend)],
        ['CTR', formatPercent(kpis.ctr)]
      ];
      statEntries.forEach(([label, val]) => {
        const box = document.createElement('div');
        box.className = 'top-metric';
        const l = document.createElement('span');
        l.className = 'top-metric-label';
        l.textContent = label;
        const v = document.createElement('span');
        v.className = 'top-metric-value';
        v.textContent = val;
        box.append(l, v);
        metrics.appendChild(box);
      });

      card.append(head, metrics);
      grid.appendChild(card);
    });
  }

  function renderCharts(visibleCampaigns, preSorted = null) {
    const ordered = preSorted || (state.activeView === 'overview' || state.activeView === 'analytics' ? sortCampaigns(visibleCampaigns) : []);
    if (state.activeView === 'overview' || state.activeView === 'analytics') {
      drawSpendRevenueChart(ordered);
      drawPlatformShareChart(visibleCampaigns);
      drawRoasChart(visibleCampaigns);
    }
    if (state.activeView === 'analytics') {
      drawEfficiencyChart(ordered);
    }
  }

  function renderTooltip(hit, clientX, clientY) {
    const tip = dom['chart-tooltip'];
    if (!hit) {
      tip.hidden = true;
      return;
    }
    const title = document.createElement('div');
    title.className = 'tooltip-title';
    title.textContent = hit.title;

    const nodes = [title];
    hit.rows.forEach(([label, val]) => {
      const row = document.createElement('div');
      row.className = 'tooltip-row';
      const l = document.createElement('span');
      l.textContent = label;
      const v = document.createElement('strong');
      v.textContent = val;
      row.append(l, v);
      nodes.push(row);
    });
    tip.replaceChildren(...nodes);
    tip.hidden = false;

    const rect = tip.getBoundingClientRect();
    const offset = 14;
    const left = Math.min(window.innerWidth - rect.width - 12, Math.max(12, clientX + offset));
    const top = Math.min(window.innerHeight - rect.height - 12, Math.max(12, clientY - rect.height / 2));
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  function findHit(key, x, y) {
    const areas = chartHitAreas[key] || [];
    for (const hit of areas) {
      if (hit.type === 'rect') {
        if (x >= hit.x && x <= hit.x + hit.w && y >= hit.y && y <= hit.y + hit.h) return hit;
      } else if (hit.type === 'arc') {
        const dx = x - hit.cx;
        const dy = y - hit.cy;
        const dist = Math.hypot(dx, dy);
        if (dist < hit.innerR || dist > hit.outerR) continue;
        let angle = Math.atan2(dy, dx);
        if (angle < -Math.PI / 2) angle += Math.PI * 2;
        if (angle >= hit.startAngle && angle <= hit.endAngle) return hit;
      }
    }
    return null;
  }

  function bindChartTooltip(canvasId, key) {
    const canvas = dom[canvasId];
    const needsCampaigns = !key.startsWith('cmp') && !key.startsWith('sim') && !key.startsWith('scen');
    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const hit = findHit(key, e.clientX - rect.left, e.clientY - rect.top);
      const nextIdx = hit ? hit.index : -1;
      canvas.style.cursor = hit ? 'pointer' : 'default';
      if (nextIdx !== chartHover[key]) {
        chartHover[key] = nextIdx;
        redrawSingleChart(key, needsCampaigns ? getFilteredCampaigns() : []);
      }
      renderTooltip(hit, e.clientX, e.clientY);
    });
    canvas.addEventListener('mouseleave', () => {
      dom['chart-tooltip'].hidden = true;
      if (chartHover[key] !== -1) {
        chartHover[key] = -1;
        redrawSingleChart(key, needsCampaigns ? getFilteredCampaigns() : []);
      }
    });
  }

  /* ------------------------------------------------------------------------
     Form CRUD, Errors & Navigation
     ------------------------------------------------------------------------ */

  function clearFieldErrors(formEl, summaryEl) {
    if (summaryEl) {
      summaryEl.hidden = true;
      summaryEl.textContent = '';
    }
    if (!formEl) return;
    formEl.querySelectorAll('.field-error').forEach((el) => {
      el.textContent = '';
    });
    formEl.querySelectorAll('.is-invalid').forEach((el) => {
      el.classList.remove('is-invalid');
      el.removeAttribute('aria-invalid');
    });
  }

  function showFieldErrors(formEl, summaryEl, errors, resolveInput, errorAttr, summaryText, focusFirst = false) {
    const entries = Object.entries(errors);
    entries.forEach(([field, msg]) => {
      const input = resolveInput(field);
      const errEl = formEl.querySelector(`[${errorAttr}="${field}"]`);
      if (input) {
        input.classList.add('is-invalid');
        input.setAttribute('aria-invalid', 'true');
      }
      if (errEl) errEl.textContent = msg;
    });
    if (summaryEl) {
      summaryEl.textContent = summaryText(entries.length);
      summaryEl.hidden = false;
    }
    if (focusFirst && entries.length > 0) {
      const firstInvalid = resolveInput(entries[0][0]);
      if (firstInvalid) firstInvalid.focus();
    }
  }

  function clearFormErrors() {
    clearFieldErrors(dom['campaign-form'], dom['form-error-summary']);
  }

  function showFormErrors(errors) {
    showFieldErrors(
      dom['campaign-form'],
      dom['form-error-summary'],
      errors,
      (field) => dom[`input-${field}`],
      'data-error-for',
      (n) => `Please fix ${n} validation ${n === 1 ? 'issue' : 'issues'} before saving.`,
      true
    );
  }

  function resetFormMode() {
    state.editingId = null;
    dom['campaign-form'].reset();
    clearFormErrors();
    dom['form-heading'].textContent = 'Add New Campaign';
    dom['form-subtitle'].textContent = 'Enter raw metrics in TND — all six KPIs calculate automatically.';
    dom['submit-campaign-btn'].textContent = 'Save Campaign';
    dom['editing-indicator'].hidden = true;
    dom['cancel-edit-btn'].hidden = true;
    dom['section-form'].classList.remove('is-editing');
    updateLivePreview();
  }

  function startEditCampaign(id) {
    const campaign = state.campaigns.find((c) => c.id === id);
    if (!campaign) return;
    state.editingId = campaign.id;
    clearFormErrors();
    dom['input-name'].value = campaign.name;
    dom['input-platform'].value = campaign.platform;
    dom['input-spend'].value = String(campaign.spend);
    dom['input-revenue'].value = String(campaign.revenue);
    dom['input-impressions'].value = String(campaign.impressions);
    dom['input-clicks'].value = String(campaign.clicks);
    dom['input-conversions'].value = String(campaign.conversions);

    dom['form-heading'].textContent = `Edit Campaign`;
    dom['form-subtitle'].textContent = `Updating "${campaign.name}" — changes save directly to LocalStorage.`;
    dom['submit-campaign-btn'].textContent = 'Update Campaign';
    dom['editing-indicator'].textContent = `Editing: ${shortLabel(campaign.name, 22)}`;
    dom['editing-indicator'].hidden = false;
    dom['cancel-edit-btn'].hidden = false;
    dom['section-form'].classList.add('is-editing');

    updateLivePreview();
    if (state.activeView === 'campaigns' || state.activeView === 'analytics') {
      setView('form');
    } else {
      dom['section-form'].scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    scheduleFocus(dom['input-name']);
    renderTable(getFilteredCampaigns());
  }

  let isSubmittingCampaign = false;

  function findExactDuplicateCampaign(data) {
    const keyName = data.name.toLowerCase();
    return state.campaigns.find((c) => (
      c.name.toLowerCase() === keyName
      && c.platform === data.platform
      && c.spend === data.spend
      && c.revenue === data.revenue
      && c.impressions === data.impressions
      && c.clicks === data.clicks
      && c.conversions === data.conversions
    )) || null;
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    if (isSubmittingCampaign) return;
    clearFormErrors();
    const validation = validateCampaignInput({
      name: dom['input-name'].value,
      platform: dom['input-platform'].value,
      spend: dom['input-spend'].value,
      revenue: dom['input-revenue'].value,
      impressions: dom['input-impressions'].value,
      clicks: dom['input-clicks'].value,
      conversions: dom['input-conversions'].value
    });

    if (!validation.isValid) {
      showFormErrors(validation.errors);
      return;
    }

    const finalizeCreate = () => {
      const created = {
        id: generateId(),
        ...validation.data,
        createdAt: Date.now()
      };
      resetFormMode();
      commitCampaigns([created, ...state.campaigns]);
      showToast(`Added "${created.name}".`);
    };

    isSubmittingCampaign = true;
    try {
      if (state.editingId) {
        const next = state.campaigns.map((c) =>
          c.id === state.editingId ? { ...c, ...validation.data } : c
        );
        const updatedName = validation.data.name;
        resetFormMode();
        commitCampaigns(next);
        showToast(`Updated "${updatedName}".`);
      } else {
        const existingDup = findExactDuplicateCampaign(validation.data);
        if (existingDup) {
          openConfirmModal(
            'Save duplicate campaign?',
            `"${existingDup.name}" (${existingDup.platform}) with identical numbers already exists. Save another copy anyway?`,
            'Save Copy',
            finalizeCreate
          );
          return;
        }
        finalizeCreate();
      }
    } finally {
      isSubmittingCampaign = false;
    }
  }

  function setView(viewName) {
    if (!VIEW_META[viewName]) return;
    if (viewName !== 'simulator' && simAnimFrameId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(simAnimFrameId);
      simAnimFrameId = null;
    }
    state.activeView = viewName;
    dom['main-content'].dataset.view = viewName;
    dom['page-title'].textContent = VIEW_META[viewName].title;
    dom['page-subtitle'].textContent = VIEW_META[viewName].subtitle;
    dom['platform-filter'].hidden = viewName === 'compare' || viewName === 'simulator' || viewName === 'form';

    document.querySelectorAll('.nav-item[data-view-target]').forEach((btn) => {
      const active = btn.dataset.viewTarget === viewName;
      btn.classList.toggle('active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    closeSidebar(false);
    resetChartHover();
    const main = dom['main-content'];
    main.classList.remove('view-enter');
    void main.offsetWidth;
    main.classList.add('view-enter');
    renderAll();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function openSidebar() {
    dom.sidebar.classList.add('open');
    dom['sidebar-backdrop'].hidden = false;
    dom['sidebar-open-btn'].setAttribute('aria-expanded', 'true');
    if (dom['sidebar-close-btn']) dom['sidebar-close-btn'].focus();
  }

  function closeSidebar(restoreFocus = false) {
    const wasOpen = dom.sidebar.classList.contains('open');
    dom.sidebar.classList.remove('open');
    dom['sidebar-backdrop'].hidden = true;
    dom['sidebar-open-btn'].setAttribute('aria-expanded', 'false');
    if (restoreFocus && wasOpen && dom['sidebar-open-btn']) {
      dom['sidebar-open-btn'].focus();
    }
  }

  /* ------------------------------------------------------------------------
     Modal, Toast & Data Tools
     ------------------------------------------------------------------------ */

  const MAX_VISIBLE_TOASTS = 3;

  function getFocusableElements(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return [];
    const selector = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(container.querySelectorAll(selector)).filter((el) => {
      if (el.hidden) return false;
      if (el.closest && el.closest('[hidden]')) return false;
      return true;
    });
  }

  function trapModalFocus(event, modalEl) {
    if (event.key !== 'Tab' || !modalEl || modalEl.hidden) return;
    const focusable = getFocusableElements(modalEl);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey) {
      if (document.activeElement === first || !modalEl.contains(document.activeElement)) {
        event.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !modalEl.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    }
  }

  function openConfirmModal(title, message, acceptLabel, onConfirm) {
    state.confirmReturnFocusEl = document.activeElement;
    state.confirmCallback = onConfirm;
    dom['confirm-title'].textContent = title;
    dom['confirm-message'].textContent = message;
    dom['confirm-accept-btn'].textContent = acceptLabel;
    dom['confirm-modal'].hidden = false;
    dom['confirm-cancel-btn'].focus();
  }

  function closeConfirmModal() {
    dom['confirm-modal'].hidden = true;
    state.confirmCallback = null;
    if (state.confirmReturnFocusEl && typeof state.confirmReturnFocusEl.focus === 'function') {
      state.confirmReturnFocusEl.focus();
    }
    state.confirmReturnFocusEl = null;
  }

  function showToast(message, options = {}) {
    const { variant = 'success', undoLabel, onUndo } = options;
    const duration = onUndo ? 6000 : 3600;
    const toast = document.createElement('div');
    toast.className = `toast ${variant === 'warning' ? 'toast-warning' : variant === 'error' ? 'toast-error' : ''}`;
    toast.setAttribute('role', variant === 'error' ? 'alert' : 'status');

    const iconWrap = document.createElement('span');
    iconWrap.className = 'toast-icon';
    const iconPaths = variant === 'warning'
      ? ['M12 9v4', 'M12 17h.01', 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z']
      : variant === 'error'
        ? ['M18 6 6 18', 'm6 6 12 12']
        : ['m5 12 5 5L20 7'];
    const svg = createSvgIcon(iconPaths, 14);
    if (svg) iconWrap.appendChild(svg);
    toast.appendChild(iconWrap);

    const text = document.createElement('span');
    text.className = 'toast-text';
    text.textContent = message;
    toast.appendChild(text);

    let timer = null;
    let leaveTimer = null;
    const cancelTimers = () => {
      clearTimeout(timer);
      clearTimeout(leaveTimer);
    };
    const dismiss = () => {
      cancelTimers();
      toast.classList.add('is-leaving');
      leaveTimer = setTimeout(() => toast.remove(), 190);
    };
    toast.__cancelTimers = cancelTimers;

    if (undoLabel && typeof onUndo === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-undo';
      btn.textContent = undoLabel;
      btn.addEventListener('click', () => {
        dismiss();
        onUndo();
      });
      toast.appendChild(btn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    const closeSvg = createSvgIcon(['M18 6 6 18', 'm6 6 12 12'], 13);
    if (closeSvg) closeBtn.appendChild(closeSvg);
    closeBtn.addEventListener('click', dismiss);
    toast.appendChild(closeBtn);

    const progress = document.createElement('span');
    progress.className = 'toast-progress';
    progress.style.animationDuration = `${duration}ms`;
    toast.appendChild(progress);

    const container = dom['toast-container'];
    const existingToasts = Array.from(container.children).filter((el) => !el.classList.contains('is-leaving'));
    while (existingToasts.length >= MAX_VISIBLE_TOASTS) {
      const oldest = existingToasts.shift();
      if (oldest) {
        if (typeof oldest.__cancelTimers === 'function') oldest.__cancelTimers();
        oldest.remove();
      }
    }
    container.appendChild(toast);
    timer = setTimeout(dismiss, duration);
  }

  function promptDeleteCampaign(id) {
    const target = state.campaigns.find((c) => c.id === id);
    if (!target) return;
    openConfirmModal(
      'Delete campaign?',
      `Remove "${target.name}" (${target.platform}) from MarketLab? You can undo right after deleting.`,
      'Delete',
      () => {
        const index = state.campaigns.findIndex((c) => c.id === id);
        if (index === -1) return;
        const removed = state.campaigns[index];
        const removedIndex = index;
        if (state.editingId === id) resetFormMode();
        commitCampaigns(state.campaigns.filter((c) => c.id !== id));
        let undone = false;
        showToast(`Deleted "${removed.name}".`, {
          undoLabel: 'Undo',
          onUndo: () => {
            if (undone || state.campaigns.some((c) => c.id === removed.id)) return;
            undone = true;
            const restored = state.campaigns.slice();
            restored.splice(Math.min(removedIndex, restored.length), 0, removed);
            commitCampaigns(restored);
            showToast(`Restored "${removed.name}".`);
          }
        });
      }
    );
  }

  function promptResetSamples() {
    openConfirmModal(
      'Reset to sample data?',
      'This replaces all current campaigns in LocalStorage with the five fictional MarketLab sample campaigns.',
      'Reset Samples',
      () => {
        clearTimeout(searchDebounceTimer);
        state.platformFilter = 'all';
        state.searchQuery = '';
        dom['platform-filter'].value = 'all';
        dom['search-input'].value = '';
        resetFormMode();
        commitCampaigns(createSampleCampaigns());
        showToast('Loaded 5 sample campaigns.');
      }
    );
  }

  function promptClearAll() {
    if (state.campaigns.length === 0) {
      showToast('No campaigns to clear.', { variant: 'warning' });
      return;
    }
    openConfirmModal(
      'Clear all campaigns?',
      `Permanently remove all ${state.campaigns.length} campaigns from this browser's LocalStorage?`,
      'Clear All',
      () => {
        resetFormMode();
        commitCampaigns([]);
        showToast('All campaign data cleared.', { variant: 'warning' });
      }
    );
  }

  function getCampaignsForExport(scope = state.exportScope) {
    return scope === 'filtered'
      ? sortCampaigns(getFilteredCampaigns())
      : sortCampaigns(state.campaigns);
  }

  function updateExportControls(visibleCampaigns) {
    const totalCount = state.campaigns.length;
    const filteredCount = Array.isArray(visibleCampaigns)
      ? visibleCampaigns.length
      : getFilteredCampaigns().length;
    const scopeEl = dom['table-export-scope'];
    if (scopeEl) {
      scopeEl.value = state.exportScope;
      scopeEl.disabled = totalCount === 0;
      const allOpt = scopeEl.querySelector('option[value="all"]');
      const filteredOpt = scopeEl.querySelector('option[value="filtered"]');
      if (allOpt) allOpt.textContent = `All campaigns (${totalCount})`;
      if (filteredOpt) filteredOpt.textContent = `Filtered campaigns (${filteredCount})`;
    }

    const activeCount = state.exportScope === 'filtered' ? filteredCount : totalCount;
    const hasExportData = activeCount > 0;
    const title = hasExportData
      ? `Export ${activeCount} ${activeCount === 1 ? 'campaign' : 'campaigns'} to CSV`
      : 'No campaigns available to export';

    [dom['table-export-csv-btn'], dom['export-csv-btn']].forEach((btn) => {
      if (!btn) return;
      btn.disabled = !hasExportData;
      btn.title = title;
    });
  }

  function triggerCsvDownload(csvContent, filename) {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCsv(scopeOverride) {
    const scope = scopeOverride === 'filtered' || scopeOverride === 'all'
      ? scopeOverride
      : state.exportScope;
    const rows = getCampaignsForExport(scope);
    if (rows.length === 0) {
      showToast('No campaigns available to export.', { variant: 'warning' });
      return;
    }

    const payload = buildCampaignsCsv(rows);
    triggerCsvDownload(payload.csv, payload.filename);
    const noun = payload.rowCount === 1 ? 'campaign' : 'campaigns';
    showToast(`Exported ${payload.rowCount} ${noun} to ${payload.filename}.`);
  }

  const IMPORT_TEMPLATE_HEADERS = [
    'Campaign Name',
    'Platform',
    'Ad Spend',
    'Impressions',
    'Clicks',
    'Conversions',
    'Revenue'
  ];

  const IMPORT_TEMPLATE_ROWS = [
    { name: 'Spring Beauty Launch', platform: 'Instagram Ads', spend: 850, impressions: 62000, clicks: 2170, conversions: 87, revenue: 3915 },
    { name: 'Tunis Tech Search', platform: 'Google Ads', spend: 1400, impressions: 48000, clicks: 2400, conversions: 96, revenue: 6720 },
    { name: 'Weekend Flash Reels', platform: 'TikTok Ads', spend: 600, impressions: 95000, clicks: 1900, conversions: 38, revenue: 1520 }
  ];

  function buildImportTemplateCsv() {
    const lines = [IMPORT_TEMPLATE_HEADERS.map(csvCell).join(',')];
    IMPORT_TEMPLATE_ROWS.forEach((r) => {
      lines.push([
        csvCell(r.name),
        csvCell(r.platform),
        csvNumberCell(r.spend, 2),
        csvNumberCell(r.impressions),
        csvNumberCell(r.clicks),
        csvNumberCell(r.conversions),
        csvNumberCell(r.revenue, 2)
      ].join(','));
    });
    return {
      filename: 'MarketLab_Import_Template.csv',
      rowCount: IMPORT_TEMPLATE_ROWS.length,
      csv: `\uFEFF${lines.join('\r\n')}`
    };
  }

  function downloadCsvTemplate() {
    const tpl = buildImportTemplateCsv();
    triggerCsvDownload(tpl.csv, tpl.filename);
    showToast(`Downloaded ${tpl.filename} with ${tpl.rowCount} example campaigns.`);
  }

  function exportComparisonCsv() {
    const campA = state.campaigns.find((c) => c.id === state.compareIdA);
    const campB = state.campaigns.find((c) => c.id === state.compareIdB);
    if (!campA || !campB || campA.id === campB.id) {
      showToast('Select two different campaigns to export.', { variant: 'warning' });
      return;
    }
    const payload = buildComparisonCsv(campA, campB, state.compareObjective);
    triggerCsvDownload(payload.csv, payload.filename);
    showToast(`Exported ${payload.rowCount} comparison metrics to ${payload.filename}.`);
  }

  function exportSimulationHistoryCsv() {
    if (state.simulations.length === 0) {
      showToast('No saved simulations to export.', { variant: 'warning' });
      return;
    }
    const payload = buildSimulationHistoryCsv(state.simulations);
    triggerCsvDownload(payload.csv, payload.filename);
    const noun = payload.rowCount === 1 ? 'simulation' : 'simulations';
    showToast(`Exported ${payload.rowCount} hypothetical ${noun} to ${payload.filename}.`);
  }

  function exportAbExperimentsCsv() {
    if (state.abExperiments.length === 0) {
      showToast('No saved A/B experiments to export.', { variant: 'warning' });
      return;
    }
    const payload = buildAbExperimentsCsv(state.abExperiments, state.campaigns);
    triggerCsvDownload(payload.csv, payload.filename);
    const noun = payload.rowCount === 1 ? 'experiment' : 'experiments';
    showToast(`Exported ${payload.rowCount} ${noun} to ${payload.filename}.`);
  }

  /* ------------------------------------------------------------------------
     CSV Import (RFC 4180 · Comma/Semicolon · UTF-8 BOM · Preview & Validation)
     ------------------------------------------------------------------------ */

  const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
  const MAX_IMPORT_ROWS = 5000;
  const MAX_IMPORT_CELL_LENGTH = 500;
  let isImportingCsv = false;
  const REQUIRED_IMPORT_FIELDS = [
    { key: 'name', label: 'Campaign Name', aliases: ['campaign name', 'campaign', 'name'] },
    { key: 'platform', label: 'Platform', aliases: ['platform'] },
    { key: 'spend', label: 'Ad Spend', aliases: ['ad spend', 'spend', 'spend (tnd)', 'ad spend (tnd)'] },
    { key: 'impressions', label: 'Impressions', aliases: ['impressions', 'impr.', 'impr'] },
    { key: 'clicks', label: 'Clicks', aliases: ['clicks'] },
    { key: 'conversions', label: 'Conversions', aliases: ['conversions', 'conv.', 'conv'] },
    { key: 'revenue', label: 'Revenue', aliases: ['revenue', 'revenue (tnd)'] }
  ];
  const KNOWN_KPI_HEADER_KEYS = new Set([
    'ctr', 'ctr (%)', 'cpc', 'cpc (tnd)', 'cpm', 'cpm (tnd)', 'cpa', 'cpa (tnd)',
    'conversion rate', 'cvr', 'cvr (%)', 'roas', 'roas (x)', 'profit', 'net return',
    'rev. - spend', 'rev. − spend'
  ]);
  const PLATFORM_ALIAS_MAP = new Map([
    ...PLATFORMS.map((p) => [p.name.toLowerCase(), p.name]),
    ['instagram', 'Instagram Ads'],
    ['facebook', 'Facebook Ads'],
    ['meta', 'Meta Ads'],
    ['tiktok', 'TikTok Ads'],
    ['youtube', 'YouTube Ads'],
    ['google', 'Google Ads'],
    ['linkedin', 'LinkedIn Ads'],
    ['x', 'X Ads'],
    ['twitter', 'X Ads'],
    ['other', 'Other']
  ]);

  let pendingCsvImport = null;

  function detectCsvDelimiter(text) {
    let inQuotes = false;
    let commas = 0;
    let semicolons = 0;
    let lineHasContent = false;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '"') {
        lineHasContent = true;
        if (inQuotes && text[i + 1] === '"') i += 1;
        else inQuotes = !inQuotes;
      } else if (!inQuotes && (ch === '\n' || ch === '\r')) {
        if (lineHasContent) break;
      } else if (!inQuotes && ch === ',') {
        lineHasContent = true;
        commas += 1;
      } else if (!inQuotes && ch === ';') {
        lineHasContent = true;
        semicolons += 1;
      } else if (ch !== ' ' && ch !== '\t') {
        lineHasContent = true;
      }
    }
    return semicolons > commas ? ';' : ',';
  }

  function parseCsvRecords(text, delimiter) {
    const records = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    let line = 1;
    let rowStartLine = 1;

    const pushRow = () => {
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) {
        records.push({ rowNumber: rowStartLine, cells: row });
      }
      row = [];
    };

    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          if (ch === '\r') {
            if (text[i + 1] === '\n') {
              field += '\n';
              i += 1;
            } else {
              field += '\n';
            }
            line += 1;
          } else {
            if (ch === '\n') line += 1;
            field += ch;
          }
        }
      } else if (ch === '"' && field === '') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i += 1;
        pushRow();
        line += 1;
        rowStartLine = line;
      } else {
        field += ch;
      }
    }

    if (inQuotes) {
      return { ok: false, error: 'Malformed CSV: unclosed quotation mark found.', records: [] };
    }
    if (field !== '' || row.length > 0) pushRow();
    return { ok: true, error: '', records };
  }

  function parseImportNumber(raw, delimiter) {
    return parseStrictNumber(raw, { allowDecimalComma: delimiter === ';' });
  }

  function resolveImportPlatform(rawPlatform) {
    const trimmed = String(rawPlatform ?? '').trim();
    if (!trimmed) return { value: '', error: 'Missing Platform.' };
    const matched = PLATFORM_ALIAS_MAP.get(trimmed.toLowerCase());
    if (!matched) {
      return { value: trimmed, error: `Unsupported platform "${trimmed}".` };
    }
    return { value: matched, error: '' };
  }

  function makeDuplicateKey(name, platform) {
    return `${String(name).trim().toLowerCase()}|${String(platform).trim().toLowerCase()}`;
  }

  function analyzeCsvImport(csvText, existingCampaigns = [], options = {}) {
    const rawStr = String(csvText ?? '');
    const strHasBom = rawStr.charCodeAt(0) === 0xFEFF;
    const hadBom = Boolean(options.hadBom || strHasBom);
    const cleanText = strHasBom ? rawStr.slice(1) : rawStr;
    if (cleanText.includes('\0')) {
      return { ok: false, error: 'Binary or corrupted file detected. Please upload a plain UTF-8 .csv file.', hadBom, delimiter: ',' };
    }
    if (cleanText.trim() === '') {
      return { ok: false, error: 'CSV file is empty.', hadBom, delimiter: ',' };
    }

    const delimiter = detectCsvDelimiter(cleanText);
    const parsed = parseCsvRecords(cleanText, delimiter);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error, hadBom, delimiter };
    }
    if (parsed.records.length === 0) {
      return { ok: false, error: 'CSV file is empty.', hadBom, delimiter };
    }
    if (parsed.records.length - 1 > MAX_IMPORT_ROWS) {
      return {
        ok: false,
        error: `CSV file has too many rows (maximum ${MAX_IMPORT_ROWS.toLocaleString('en-US')} campaigns per import). Split the file and try again.`,
        hadBom,
        delimiter
      };
    }

    const headerCells = parsed.records[0].cells.map((c) => c.trim());
    const headerKeys = headerCells.map((c) => c.toLowerCase());
    const colIndex = {};
    const missing = [];
    const duplicates = [];

    REQUIRED_IMPORT_FIELDS.forEach((req) => {
      const matched = [];
      headerKeys.forEach((h, idx) => {
        if (req.aliases.includes(h)) matched.push(idx);
      });
      if (matched.length === 0) missing.push(req.label);
      else if (matched.length > 1) duplicates.push(req.label);
      else colIndex[req.key] = matched[0];
    });

    if (duplicates.length > 0) {
      return {
        ok: false,
        error: `Duplicate required ${duplicates.length === 1 ? 'column' : 'columns'} found: ${duplicates.join(', ')}. Keep only one copy of each column.`,
        hadBom,
        delimiter
      };
    }

    if (missing.length > 0) {
      return {
        ok: false,
        error: `Missing required ${missing.length === 1 ? 'column' : 'columns'}: ${missing.join(', ')}.`,
        hadBom,
        delimiter
      };
    }

    const ignoredKpiColumns = headerCells.filter((h) => KNOWN_KPI_HEADER_KEYS.has(h.toLowerCase()));
    const dataRecords = parsed.records.slice(1);
    if (dataRecords.length === 0) {
      return { ok: false, error: 'CSV file contains headers only — add at least one campaign row.', hadBom, delimiter };
    }

    const existingKeys = new Set(existingCampaigns.map((c) => makeDuplicateKey(c.name, c.platform)));
    const seenInFile = new Map();
    const counts = { total: dataRecords.length, ready: 0, duplicate: 0, invalid: 0 };

    const checkNumberField = (cellValue, label, isInt, errors) => {
      const numObj = parseImportNumber(cellValue, delimiter);
      if (numObj.empty) {
        errors.push(`Missing ${label}.`);
        return null;
      }
      if (numObj.invalid) {
        errors.push(`Invalid ${label} ("${numObj.raw}").`);
        return null;
      }
      if (numObj.value < 0) {
        errors.push(`${label} cannot be negative.`);
        return null;
      }
      if (isInt && !Number.isInteger(numObj.value)) {
        errors.push(`${label} must be a whole number.`);
        return null;
      }
      const limit = isInt ? MAX_COUNT_VALUE : MAX_MONETARY_VALUE;
      if (numObj.value > limit) {
        errors.push(`${label} exceeds maximum supported limit.`);
        return null;
      }
      return numObj.value;
    };

    const rows = dataRecords.map((rec) => {
      const getCell = (key) => stripControlChars(rec.cells[colIndex[key]] ?? '').trim();
      const errors = [];
      const hasOversizedCell = rec.cells.some((cell) => String(cell ?? '').length > MAX_IMPORT_CELL_LENGTH);
      if (hasOversizedCell) {
        errors.push(`Row contains a cell longer than ${MAX_IMPORT_CELL_LENGTH} characters.`);
      }

      const name = stripCsvFormulaGuard(getCell('name')).trim();
      if (name === '') errors.push('Missing Campaign Name.');
      else if (name.length < 2) errors.push('Campaign Name must be at least 2 characters.');
      else if (name.length > MAX_NAME_LENGTH) errors.push(`Campaign Name exceeds ${MAX_NAME_LENGTH} characters.`);

      const platRes = resolveImportPlatform(getCell('platform'));
      if (platRes.error) errors.push(platRes.error);

      const spend = checkNumberField(getCell('spend'), 'Ad Spend', false, errors);
      const impressions = checkNumberField(getCell('impressions'), 'Impressions', true, errors);
      const clicks = checkNumberField(getCell('clicks'), 'Clicks', true, errors);
      const conversions = checkNumberField(getCell('conversions'), 'Conversions', true, errors);
      const revenue = checkNumberField(getCell('revenue'), 'Revenue', false, errors);

      if (clicks !== null && impressions !== null && clicks > impressions) {
        errors.push('Clicks cannot exceed impressions.');
      }
      if (conversions !== null && clicks !== null && conversions > clicks) {
        errors.push('Conversions cannot exceed clicks.');
      }

      if (errors.length > 0) {
        counts.invalid += 1;
        return {
          rowNumber: rec.rowNumber,
          status: 'invalid',
          raw: {
            name: name || '—',
            platform: platRes.value || '—',
            spend: getCell('spend') || '—',
            impressions: getCell('impressions') || '—',
            clicks: getCell('clicks') || '—',
            conversions: getCell('conversions') || '—',
            revenue: getCell('revenue') || '—'
          },
          data: null,
          kpis: null,
          details: errors.join(' ')
        };
      }

      const data = {
        name,
        platform: platRes.value,
        spend: Math.round(spend * 100) / 100,
        revenue: Math.round(revenue * 100) / 100,
        impressions,
        clicks,
        conversions
      };
      const kpis = calculateKPIs(data);
      const dupKey = makeDuplicateKey(data.name, data.platform);
      let status = 'ready';
      let details = 'Ready · KPIs recalculated automatically.';

      if (existingKeys.has(dupKey)) {
        status = 'duplicate';
        details = 'Potential duplicate — matches an existing campaign (never overwritten).';
        counts.duplicate += 1;
      } else if (seenInFile.has(dupKey)) {
        status = 'duplicate';
        details = `Potential duplicate — matches row ${seenInFile.get(dupKey)} in this CSV.`;
        counts.duplicate += 1;
      } else {
        seenInFile.set(dupKey, rec.rowNumber);
        counts.ready += 1;
      }

      return { rowNumber: rec.rowNumber, status, raw: null, data, kpis, details };
    });

    return { ok: true, hadBom, delimiter, ignoredKpiColumns, rows, counts };
  }

  function executeCsvImport(analysis, includeDuplicates, existingCampaigns, now = Date.now()) {
    const importedRecords = [];
    let skippedInvalid = 0;
    let skippedDuplicate = 0;

    analysis.rows.forEach((row, idx) => {
      if (row.status === 'invalid') {
        skippedInvalid += 1;
        return;
      }
      if (row.status === 'duplicate' && !includeDuplicates) {
        skippedDuplicate += 1;
        return;
      }
      importedRecords.push({
        id: generateId('cmp-imp'),
        ...row.data,
        createdAt: now + idx
      });
    });

    return {
      importedRecords,
      nextCampaigns: [...importedRecords, ...existingCampaigns],
      importedCount: importedRecords.length,
      skippedCount: skippedInvalid + skippedDuplicate,
      skippedInvalid,
      skippedDuplicate
    };
  }

  function resetImportModalState() {
    pendingCsvImport = null;
    if (dom['import-file-input']) dom['import-file-input'].value = '';
    if (dom['import-error-alert']) {
      dom['import-error-alert'].hidden = true;
      dom['import-error-alert'].textContent = '';
    }
    if (dom['import-preview-panel']) dom['import-preview-panel'].hidden = true;
    if (dom['import-preview-tbody']) dom['import-preview-tbody'].replaceChildren();
    if (dom['import-include-duplicates']) dom['import-include-duplicates'].checked = false;
    if (dom['import-confirm-btn']) {
      dom['import-confirm-btn'].disabled = true;
      dom['import-confirm-btn'].textContent = 'Import Campaigns';
    }
    if (dom['import-action-note']) {
      dom['import-action-note'].textContent = 'Select a CSV file to preview rows before importing.';
    }
    if (dom['import-dropzone']) dom['import-dropzone'].classList.remove('is-dragover');
  }

  function openImportModal() {
    if (!dom['import-csv-modal']) return;
    closeSidebar();
    state.importReturnFocusEl = document.activeElement;
    resetImportModalState();
    dom['import-csv-modal'].hidden = false;
    if (dom['import-browse-btn']) dom['import-browse-btn'].focus();
  }

  function closeImportModal() {
    if (!dom['import-csv-modal']) return;
    dom['import-csv-modal'].hidden = true;
    resetImportModalState();
    if (state.importReturnFocusEl && typeof state.importReturnFocusEl.focus === 'function') {
      state.importReturnFocusEl.focus();
    }
    state.importReturnFocusEl = null;
  }

  function updateImportActionSummary() {
    if (!pendingCsvImport || !dom['import-confirm-btn']) return;
    const includeDup = Boolean(dom['import-include-duplicates']?.checked);
    const { ready, duplicate, invalid } = pendingCsvImport.counts;
    const willImport = ready + (includeDup ? duplicate : 0);
    const willSkip = invalid + (includeDup ? 0 : duplicate);
    const noun = willImport === 1 ? 'campaign' : 'campaigns';

    dom['import-confirm-btn'].disabled = willImport === 0;
    dom['import-confirm-btn'].textContent = willImport > 0 ? `Import ${willImport} ${noun}` : 'Import Campaigns';

    if (dom['import-action-note']) {
      const skipReasons = [];
      if (invalid > 0) skipReasons.push(`${invalid} invalid`);
      if (!includeDup && duplicate > 0) skipReasons.push(`${duplicate} duplicate`);
      const skipSuffix = skipReasons.length > 0 ? ` (${skipReasons.join(', ')})` : '';
      dom['import-action-note'].textContent = `${willImport} to import · ${willSkip} skipped${skipSuffix}.`;
    }
  }

  function renderImportPreview(fileName, analysis) {
    dom['import-error-alert'].hidden = true;
    dom['import-preview-panel'].hidden = false;
    dom['import-file-name'].textContent = fileName;
    dom['import-delimiter-pill'].textContent = analysis.delimiter === ';' ? 'Semicolon (;)' : 'Comma (,)';
    dom['import-encoding-pill'].textContent = analysis.hadBom ? 'UTF-8 (BOM stripped)' : 'UTF-8';

    const ignoredPill = dom['import-ignored-kpi-pill'];
    if (analysis.ignoredKpiColumns.length > 0) {
      ignoredPill.textContent = `Recalculating: ${analysis.ignoredKpiColumns.join(', ')}`;
      ignoredPill.hidden = false;
    } else {
      ignoredPill.hidden = true;
    }

    dom['import-count-ready'].textContent = `${analysis.counts.ready} ready`;
    dom['import-count-dup'].textContent = `${analysis.counts.duplicate} ${analysis.counts.duplicate === 1 ? 'duplicate' : 'duplicates'}`;
    dom['import-count-invalid'].textContent = `${analysis.counts.invalid} invalid`;

    const tbody = dom['import-preview-tbody'];
    tbody.replaceChildren();
    analysis.rows.forEach((row) => {
      const tr = document.createElement('tr');
      if (row.status === 'invalid') tr.className = 'is-invalid-row';
      else if (row.status === 'duplicate') tr.className = 'is-dup-row';

      tr.appendChild(createNumericCell(String(row.rowNumber), false));

      const statusTd = document.createElement('td');
      const badge = document.createElement('span');
      if (row.status === 'ready') {
        badge.className = 'import-status-badge import-stat-ready';
        badge.textContent = 'Ready';
      } else if (row.status === 'duplicate') {
        badge.className = 'import-status-badge import-stat-dup';
        badge.textContent = 'Duplicate';
      } else {
        badge.className = 'import-status-badge import-stat-invalid';
        badge.textContent = 'Invalid';
      }
      statusTd.appendChild(badge);
      tr.appendChild(statusTd);

      const d = row.data || row.raw;
      const nameTd = document.createElement('td');
      nameTd.textContent = d.name;
      const platTd = document.createElement('td');
      platTd.textContent = d.platform;
      tr.append(nameTd, platTd);

      if (row.data) {
        tr.append(
          createNumericCell(formatAmount(row.data.spend), false),
          createNumericCell(formatInt(row.data.impressions), false),
          createNumericCell(formatInt(row.data.clicks), false),
          createNumericCell(formatInt(row.data.conversions), false),
          createNumericCell(formatAmount(row.data.revenue), false),
          createNumericCell(formatRoas(row.kpis.roas), row.kpis.roas === null)
        );
      } else {
        tr.append(
          createNumericCell(d.spend, true),
          createNumericCell(d.impressions, true),
          createNumericCell(d.clicks, true),
          createNumericCell(d.conversions, true),
          createNumericCell(d.revenue, true),
          createNumericCell('—', true)
        );
      }

      const detailTd = document.createElement('td');
      detailTd.className = 'import-detail-cell';
      detailTd.textContent = row.details;
      tr.appendChild(detailTd);
      tbody.appendChild(tr);
    });

    updateImportActionSummary();
  }

  function showImportError(message) {
    pendingCsvImport = null;
    dom['import-preview-panel'].hidden = true;
    dom['import-error-alert'].textContent = message;
    dom['import-error-alert'].hidden = false;
    dom['import-confirm-btn'].disabled = true;
    dom['import-confirm-btn'].textContent = 'Import Campaigns';
    dom['import-action-note'].textContent = 'Fix the file and try again.';
  }

  function handleImportFile(file) {
    if (!file) return;
    const isCsvExt = /\.csv$/i.test(file.name || '');
    const isCsvMime = !file.type || file.type === 'text/csv' || file.type === 'application/vnd.ms-excel' || file.type === 'text/plain';
    if (!isCsvExt && !isCsvMime) {
      showImportError('Please select a valid .csv file.');
      return;
    }
    if (file.size === 0) {
      showImportError('CSV file is empty.');
      return;
    }
    if (file.size > MAX_IMPORT_BYTES) {
      showImportError('File is too large. Please upload a CSV smaller than 5 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      let text = '';
      let byteBom = false;
      if (reader.result instanceof ArrayBuffer) {
        const bytes = new Uint8Array(reader.result);
        byteBom = bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF;
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(byteBom ? bytes.subarray(3) : bytes);
        } catch (decodeErr) {
          showImportError('File is not valid UTF-8. In Excel, use File → Save As → "CSV UTF-8 (Comma delimited) (*.csv)" and try again.');
          return;
        }
      } else if (typeof reader.result === 'string') {
        text = reader.result;
      }
      const analysis = analyzeCsvImport(text, state.campaigns, { hadBom: byteBom });
      if (!analysis.ok) {
        showImportError(analysis.error);
        return;
      }
      pendingCsvImport = analysis;
      renderImportPreview(file.name || 'import.csv', analysis);
    };
    reader.onerror = () => showImportError('Could not read the selected file.');
    reader.readAsArrayBuffer(file);
  }

  function handleConfirmImport() {
    if (!pendingCsvImport || isImportingCsv) return;
    isImportingCsv = true;
    if (dom['import-confirm-btn']) dom['import-confirm-btn'].disabled = true;
    try {
      const includeDup = Boolean(dom['import-include-duplicates']?.checked);
      const result = executeCsvImport(pendingCsvImport, includeDup, state.campaigns);
      if (result.importedCount === 0) {
        showToast('No campaigns imported.', { variant: 'warning' });
        updateImportActionSummary();
        return;
      }

      commitCampaigns(result.nextCampaigns);
      closeImportModal();
      const impNoun = result.importedCount === 1 ? 'campaign' : 'campaigns';
      const skipParts = [];
      if (result.skippedInvalid > 0) skipParts.push(`${result.skippedInvalid} invalid`);
      if (result.skippedDuplicate > 0) skipParts.push(`${result.skippedDuplicate} duplicate`);
      const skipNote = result.skippedCount > 0
        ? ` Skipped ${result.skippedCount}${skipParts.length ? ` (${skipParts.join(', ')})` : ''}.`
        : '';
      showToast(`Imported ${result.importedCount} ${impNoun}.${skipNote}`);
    } finally {
      isImportingCsv = false;
    }
  }

  /* ------------------------------------------------------------------------
     Render Orchestration & Event Binding
     ------------------------------------------------------------------------ */

  let searchDebounceTimer = null;

  function clearAllFilters() {
    clearTimeout(searchDebounceTimer);
    resetChartHover();
    state.platformFilter = 'all';
    state.searchQuery = '';
    dom['platform-filter'].value = 'all';
    dom['search-input'].value = '';
    renderAll();
  }

  /* ------------------------------------------------------------------------
     Compare Campaigns (Side-by-Side Matrix & Percentage Difference)
     ------------------------------------------------------------------------ */

  const COMPARE_METRICS = [
    { group: 'Volume & Spend', key: 'spend', label: 'Ad Spend', direction: 'neutral', dirLabel: 'Neutral', format: (v) => formatTND(v) },
    { group: 'Volume & Spend', key: 'impressions', label: 'Impressions', direction: 'higher', dirLabel: 'Higher better', format: (v) => formatInt(v) },
    { group: 'Volume & Spend', key: 'clicks', label: 'Clicks', direction: 'higher', dirLabel: 'Higher better', format: (v) => formatInt(v) },
    { group: 'Volume & Spend', key: 'conversions', label: 'Conversions', direction: 'higher', dirLabel: 'Higher better', format: (v) => formatInt(v) },
    { group: 'Volume & Spend', key: 'revenue', label: 'Revenue', direction: 'higher', dirLabel: 'Higher better', format: (v) => formatTND(v) },
    { group: 'Performance KPIs', key: 'ctr', label: 'CTR', direction: 'higher', dirLabel: 'Higher better', format: (v) => formatPercent(v) },
    { group: 'Performance KPIs', key: 'cpc', label: 'CPC', direction: 'lower', dirLabel: 'Lower better', format: (v) => formatUnitTnd(v) },
    { group: 'Performance KPIs', key: 'cpm', label: 'CPM', direction: 'lower', dirLabel: 'Lower better', format: (v) => formatUnitTnd(v) },
    { group: 'Performance KPIs', key: 'cpa', label: 'CPA', direction: 'lower', dirLabel: 'Lower better', format: (v) => formatUnitTnd(v) },
    { group: 'Performance KPIs', key: 'cvr', label: 'Conversion Rate', direction: 'higher', dirLabel: 'Higher better', format: (v) => formatPercent(v) },
    { group: 'Performance KPIs', key: 'roas', label: 'ROAS', direction: 'higher', dirLabel: 'Higher better', format: (v) => formatRoas(v) }
  ];

  function getMetricValue(campaign, kpis, key) {
    if (key in kpis) return kpis[key];
    return Number.isFinite(campaign[key]) ? campaign[key] : null;
  }

  function compareMetricValues(valA, valB, direction) {
    const rel = computeRelativeDiffPct(valA, valB);
    if (rel.kind === 'missing') {
      return { winner: null, diffPct: null, diffText: 'N/A', diffClass: 'compare-diff-na' };
    }
    if (rel.kind === 'equal') {
      return {
        winner: direction === 'neutral' ? null : 'tie',
        diffPct: 0,
        diffText: '0.0% · Equal',
        diffClass: 'compare-diff-neutral'
      };
    }

    let winner = null;
    if (direction === 'higher') winner = valA > valB ? 'a' : 'b';
    else if (direction === 'lower') winner = valA < valB ? 'a' : 'b';

    if (rel.kind === 'zero-base') {
      return { winner, diffPct: null, diffText: 'N/A (vs. 0)', diffClass: 'compare-diff-na' };
    }

    const diffPct = rel.diffPct;
    const absPct = Math.abs(diffPct);
    const formatted = absPct < 0.05
      ? `${diffPct > 0 ? '+' : ''}${roundDecimal(diffPct, 2).toFixed(2)}%`
      : `${diffPct > 0 ? '+' : ''}${roundDecimal(diffPct, 1).toFixed(1)}%`;
    const diffClass = winner === 'a'
      ? 'compare-diff-a'
      : winner === 'b'
        ? 'compare-diff-b'
        : 'compare-diff-neutral';

    return { winner, diffPct, diffText: formatted, diffClass };
  }

  function ensureValidCompareSelections() {
    const list = state.campaigns;
    if (list.length < 2) {
      state.compareIdA = null;
      state.compareIdB = null;
      return false;
    }

    const validIds = new Set(list.map((c) => c.id));
    const ranked = getTopCampaignsByRoas(list, list.length).map((x) => x.campaign.id);
    const orderedIds = [...ranked, ...list.map((c) => c.id).filter((id) => !ranked.includes(id))];

    if (!state.compareIdA || !validIds.has(state.compareIdA)) {
      state.compareIdA = orderedIds[0];
    }
    if (!state.compareIdB || !validIds.has(state.compareIdB) || state.compareIdB === state.compareIdA) {
      state.compareIdB = orderedIds.find((id) => id !== state.compareIdA) || null;
    }
    return Boolean(state.compareIdA && state.compareIdB && state.compareIdA !== state.compareIdB);
  }

  function populateCompareSelect(selectEl, selectedId, disabledId) {
    if (!selectEl) return;
    selectEl.replaceChildren();
    state.campaigns.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.id;
      const isDisabled = c.id === disabledId;
      opt.disabled = isDisabled;
      opt.textContent = isDisabled
        ? `${c.name} · ${c.platform} (Selected)`
        : `${c.name} · ${c.platform}`;
      if (c.id === selectedId) opt.selected = true;
      selectEl.appendChild(opt);
    });
  }

  function showCompareWarning(msg) {
    const el = dom['compare-warning'];
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = '';
    } else {
      el.textContent = msg;
      el.hidden = false;
    }
  }

  function buildCompareSummaryCard(slot, campaign, kpis, wins, otherWins) {
    const card = document.createElement('article');
    card.className = `compare-card compare-card-${slot}`;

    const head = document.createElement('div');
    head.className = 'compare-card-head';

    const identity = document.createElement('div');
    identity.className = 'compare-card-identity';

    const tag = document.createElement('span');
    tag.className = `compare-tag compare-tag-${slot}`;
    tag.textContent = slot.toUpperCase();

    const textWrap = document.createElement('div');
    textWrap.style.minWidth = '0';

    const name = document.createElement('h3');
    name.className = 'compare-card-name';
    name.textContent = campaign.name;
    name.title = campaign.name;

    const meta = document.createElement('div');
    meta.className = 'compare-card-meta';

    const plat = document.createElement('span');
    plat.className = 'platform-pill';
    const dot = document.createElement('span');
    dot.className = 'platform-dot';
    dot.style.backgroundColor = PLATFORM_COLOR_MAP[campaign.platform] || '#10b981';
    plat.append(dot, document.createTextNode(campaign.platform));

    const tone = getRoasTone(kpis.roas);
    const roasBadge = document.createElement('span');
    roasBadge.className = `status-badge ${tone.className}`;
    roasBadge.textContent = kpis.roas === null ? 'ROAS: N/A' : `ROAS ${formatRoas(kpis.roas)}`;

    meta.append(plat, roasBadge);
    textWrap.append(name, meta);
    identity.append(tag, textWrap);

    const winsPill = document.createElement('span');
    winsPill.className = `compare-wins-pill ${wins > otherWins ? 'is-leader' : ''}`;
    winsPill.textContent = `${wins} ${wins === 1 ? 'win' : 'wins'}`;

    head.append(identity, winsPill);

    const stats = document.createElement('div');
    stats.className = 'compare-card-stats';
    [
      ['Ad Spend', formatTND(campaign.spend)],
      ['Revenue', formatTND(campaign.revenue)],
      ['Net Return', formatTND(kpis.netReturn, true)]
    ].forEach(([label, val]) => {
      const box = document.createElement('div');
      box.className = 'compare-card-stat';
      const l = document.createElement('span');
      l.className = 'compare-card-stat-label';
      l.textContent = label;
      const v = document.createElement('span');
      v.className = 'compare-card-stat-val';
      v.textContent = val;
      box.append(l, v);
      stats.appendChild(box);
    });

    card.append(head, stats);
    return card;
  }

  function buildCompareValueCell(text, isNa, isWinner, isTie) {
    const td = document.createElement('td');
    td.className = 'num';
    if (isWinner) td.classList.add('compare-val-better');
    else if (isNa) td.classList.add('cell-na');

    const wrap = document.createElement('span');
    wrap.className = 'compare-val-wrap';
    if (isWinner) {
      const badge = document.createElement('span');
      badge.className = 'compare-winner-badge';
      badge.textContent = 'Better';
      wrap.appendChild(badge);
    } else if (isTie) {
      const tie = document.createElement('span');
      tie.className = 'compare-dir-chip';
      tie.textContent = 'Equal';
      wrap.appendChild(tie);
    }
    const valSpan = document.createElement('span');
    valSpan.textContent = text;
    wrap.appendChild(valSpan);
    td.appendChild(wrap);
    return td;
  }

  function renderCompare() {
    const emptyEl = dom['compare-empty-state'];
    const resultsEl = dom['compare-results'];
    const selectA = dom['compare-select-a'];
    const selectB = dom['compare-select-b'];
    if (!emptyEl || !resultsEl || !selectA || !selectB) return;

    if (dom['ab-count-badge']) dom['ab-count-badge'].textContent = String(state.abExperiments.length);
    if (state.compareMode === 'ab') renderAbMode();

    const hasPair = ensureValidCompareSelections();
    dom['compare-swap-btn'].disabled = !hasPair;
    if (dom['compare-export-csv-btn']) {
      dom['compare-export-csv-btn'].disabled = !hasPair;
      dom['compare-export-csv-btn'].title = hasPair
        ? 'Export side-by-side comparison to CSV'
        : 'Select two different campaigns to export';
    }
    selectA.disabled = !hasPair;
    selectB.disabled = !hasPair;

    if (!hasPair) {
      selectA.replaceChildren();
      selectB.replaceChildren();
      showCompareWarning('');
      emptyEl.hidden = false;
      resultsEl.hidden = true;
      if (state.campaigns.length === 1) {
        dom['compare-empty-title'].textContent = 'Add one more campaign to compare';
        dom['compare-empty-text'].textContent = `You currently have "${state.campaigns[0].name}". Add a second campaign to unlock side-by-side comparison.`;
      } else {
        dom['compare-empty-title'].textContent = 'Need at least two campaigns';
        dom['compare-empty-text'].textContent = 'Add two campaigns (or load the five sample campaigns) to compare metrics and KPIs side by side.';
      }
      return;
    }

    emptyEl.hidden = true;
    resultsEl.hidden = false;

    populateCompareSelect(selectA, state.compareIdA, state.compareIdB);
    populateCompareSelect(selectB, state.compareIdB, state.compareIdA);

    const campA = state.campaigns.find((c) => c.id === state.compareIdA);
    const campB = state.campaigns.find((c) => c.id === state.compareIdB);
    if (!campA || !campB) return;

    const kpisA = calculateKPIs(campA);
    const kpisB = calculateKPIs(campB);

    dom['compare-th-a'].textContent = shortLabel(campA.name, 22);
    dom['compare-th-a'].title = campA.name;
    dom['compare-th-b'].textContent = shortLabel(campB.name, 22);
    dom['compare-th-b'].title = campB.name;

    let winsA = 0;
    let winsB = 0;
    const rows = COMPARE_METRICS.map((m) => {
      const valA = getMetricValue(campA, kpisA, m.key);
      const valB = getMetricValue(campB, kpisB, m.key);
      const result = compareMetricValues(valA, valB, m.direction);
      if (result.winner === 'a') winsA += 1;
      if (result.winner === 'b') winsB += 1;
      return { metric: m, valA, valB, result };
    });

    dom['compare-summary-grid'].replaceChildren(
      buildCompareSummaryCard('a', campA, kpisA, winsA, winsB),
      buildCompareSummaryCard('b', campB, kpisB, winsB, winsA)
    );

    if (dom['compare-objective-select']) {
      dom['compare-objective-select'].value = state.compareObjective;
    }
    renderCompareInsights(campA, campB, kpisA, kpisB);
    updateCompareLegends(campA.name, campB.name);
    renderCompareChartsByKey(null);

    const tbody = dom['compare-tbody'];
    tbody.replaceChildren();
    let currentGroup = '';

    rows.forEach(({ metric, valA, valB, result }) => {
      if (metric.group !== currentGroup) {
        currentGroup = metric.group;
        const groupTr = document.createElement('tr');
        groupTr.className = 'compare-group-row';
        const groupTd = document.createElement('td');
        groupTd.colSpan = 4;
        groupTd.textContent = currentGroup;
        groupTr.appendChild(groupTd);
        tbody.appendChild(groupTr);
      }

      const tr = document.createElement('tr');

      const labelTd = document.createElement('td');
      const labelWrap = document.createElement('div');
      labelWrap.className = 'compare-metric-cell';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'compare-metric-name';
      nameSpan.textContent = metric.label;
      const dirChip = document.createElement('span');
      dirChip.className = 'compare-dir-chip';
      dirChip.textContent = metric.dirLabel;
      labelWrap.append(nameSpan, dirChip);
      labelTd.appendChild(labelWrap);
      tr.appendChild(labelTd);

      const textA = valA === null ? 'N/A' : metric.format(valA);
      const textB = valB === null ? 'N/A' : metric.format(valB);

      tr.appendChild(buildCompareValueCell(textA, valA === null, result.winner === 'a', result.winner === 'tie'));
      tr.appendChild(buildCompareValueCell(textB, valB === null, result.winner === 'b', result.winner === 'tie'));

      const diffTd = document.createElement('td');
      diffTd.className = 'num';
      const diffSpan = document.createElement('span');
      diffSpan.className = result.diffClass === 'compare-diff-na'
        ? 'compare-diff-na'
        : `compare-diff-pill ${result.diffClass}`;
      diffSpan.textContent = result.diffText;
      diffTd.appendChild(diffSpan);
      tr.appendChild(diffTd);

      tbody.appendChild(tr);
    });
  }

  /* ------------------------------------------------------------------------
     Automatic Rule-Based Insights (Compare Campaigns, zero external AI)
     ------------------------------------------------------------------------ */

  const COMPARE_OBJECTIVES = {
    revenue: {
      label: 'Maximize revenue',
      metricName: 'revenue',
      key: 'revenue',
      direction: 'higher',
      format: (v) => formatTND(v),
      missingReason: (c) => `${c.name} has unavailable revenue`
    },
    roas: {
      label: 'Maximize ROAS',
      metricName: 'ROAS',
      key: 'roas',
      direction: 'higher',
      format: (v) => formatRoas(v),
      missingReason: (c) => (c.spend === 0 ? `${c.name} has 0.00 TND ad spend` : `${c.name} has unavailable ROAS`)
    },
    cpa: {
      label: 'Minimize cost per acquisition',
      metricName: 'CPA',
      key: 'cpa',
      direction: 'lower',
      format: (v) => formatUnitTnd(v),
      missingReason: (c) => (c.conversions === 0 ? `${c.name} has 0 conversions` : `${c.name} has unavailable CPA`)
    },
    ctr: {
      label: 'Maximize click-through rate',
      metricName: 'CTR',
      key: 'ctr',
      direction: 'higher',
      format: (v) => formatPercent(v),
      missingReason: (c) => (c.impressions === 0 ? `${c.name} has 0 impressions` : `${c.name} has unavailable CTR`)
    },
    cvr: {
      label: 'Maximize conversion rate',
      metricName: 'conversion rate',
      key: 'cvr',
      direction: 'higher',
      format: (v) => formatPercent(v),
      missingReason: (c) => (c.clicks === 0 ? `${c.name} has 0 clicks` : `${c.name} has unavailable conversion rate`)
    }
  };

  function relativeDiffPhrase(val, otherVal) {
    const rel = computeRelativeDiffPct(val, otherVal);
    if (rel.kind === 'missing') {
      return { pill: 'N/A', phrase: 'with an unavailable percentage difference' };
    }
    if (rel.kind === 'zero-base') {
      return { pill: 'N/A vs. 0', phrase: 'compared to 0 (percentage difference undefined)' };
    }
    const pct = rel.diffPct;
    const absText = Math.abs(pct).toFixed(1);
    if (rel.kind === 'equal' || Math.abs(pct) < 0.05) {
      return { pill: '0.0% diff', phrase: 'virtually equal to' };
    }
    if (val > otherVal) {
      return { pill: `+${absText}% higher`, phrase: `${absText}% higher than` };
    }
    return { pill: `${absText}% lower`, phrase: `${absText}% lower than` };
  }

  function formatPhraseList(items) {
    if (items.length <= 1) return items[0] || '';
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
  }

  function buildObjectiveExplanation(objKey, w, l, wk, lk) {
    const wRevPerConv = safeDivide(w.revenue, w.conversions);
    const lRevPerConv = safeDivide(l.revenue, l.conversions);

    if (objKey === 'revenue') {
      const drivers = [];
      if (w.spend > l.spend) drivers.push(`higher ad spend (${formatTND(w.spend)} vs. ${formatTND(l.spend)})`);
      else if (w.spend < l.spend) drivers.push(`lower ad spend (${formatTND(w.spend)} vs. ${formatTND(l.spend)})`);
      if (w.conversions > l.conversions) drivers.push(`more conversions (${formatInt(w.conversions)} vs. ${formatInt(l.conversions)})`);
      if (wRevPerConv !== null && lRevPerConv !== null && wRevPerConv > lRevPerConv) {
        drivers.push(`higher revenue per conversion (${formatTND(wRevPerConv)} vs. ${formatTND(lRevPerConv)})`);
      }
      const tail = drivers.length > 0 ? ` alongside ${formatPhraseList(drivers)}` : '';
      return `${w.name} recorded more total revenue (${formatTND(w.revenue)} vs. ${formatTND(l.revenue)})${tail}.`;
    }

    if (objKey === 'roas') {
      const parts = [];
      if (w.spend < l.spend) parts.push(`spent less (${formatTND(w.spend)} vs. ${formatTND(l.spend)})`);
      else if (w.revenue > l.revenue) parts.push(`generated more revenue (${formatTND(w.revenue)} vs. ${formatTND(l.revenue)})`);
      if (wRevPerConv !== null && lRevPerConv !== null && wRevPerConv > lRevPerConv) {
        parts.push(`earned more revenue per conversion (${formatTND(wRevPerConv)} vs. ${formatTND(lRevPerConv)})`);
      }
      if (wk.cpa !== null && lk.cpa !== null && wk.cpa < lk.cpa) {
        parts.push(`maintained a lower CPA (${formatUnitTnd(wk.cpa)} vs. ${formatUnitTnd(lk.cpa)})`);
      }
      const reason = parts.length > 0 ? ` because it ${formatPhraseList(parts)}` : ' based on its recorded revenue-to-spend ratio';
      return `${w.name} achieved a higher observed ROAS (${formatRoas(wk.roas)} vs. ${formatRoas(lk.roas)})${reason}.`;
    }

    if (objKey === 'cpa') {
      const drivers = [];
      if (wk.cpc !== null && lk.cpc !== null && wk.cpc < lk.cpc) {
        drivers.push(`a lower CPC (${formatUnitTnd(wk.cpc)} vs. ${formatUnitTnd(lk.cpc)})`);
      }
      if (wk.cvr !== null && lk.cvr !== null && wk.cvr > lk.cvr) {
        drivers.push(`a higher conversion rate (${formatPercent(wk.cvr)} vs. ${formatPercent(lk.cvr)})`);
      }
      const reason = drivers.length > 0 ? ` driven by ${drivers.join(' and ')}` : ` from its recorded spend-to-conversion ratio (${formatTND(w.spend)} / ${formatInt(w.conversions)})`;
      return `${w.name} recorded a lower observed CPA (${formatUnitTnd(wk.cpa)} vs. ${formatUnitTnd(lk.cpa)})${reason}.`;
    }

    if (objKey === 'ctr') {
      const cpcNote = wk.cpc !== null && lk.cpc !== null
        ? `, with an observed CPC of ${formatUnitTnd(wk.cpc)} vs. ${formatUnitTnd(lk.cpc)}`
        : '';
      return `${w.name} converted a larger share of impressions into clicks (${formatInt(w.clicks)} of ${formatInt(w.impressions)} = ${formatPercent(wk.ctr)}, vs. ${formatInt(l.clicks)} of ${formatInt(l.impressions)} = ${formatPercent(lk.ctr)})${cpcNote}.`;
    }

    const cpaNote = wk.cpa !== null && lk.cpa !== null
      ? `, resulting in an observed CPA of ${formatUnitTnd(wk.cpa)} vs. ${formatUnitTnd(lk.cpa)}`
      : '';
    return `${w.name} turned a larger share of clicks into conversions (${formatInt(w.conversions)} of ${formatInt(w.clicks)} = ${formatPercent(wk.cvr)}, vs. ${formatInt(l.conversions)} of ${formatInt(l.clicks)} = ${formatPercent(lk.cvr)})${cpaNote}.`;
  }

  function generateCompareInsights(campA, campB, kpisA, kpisB, objectiveKey) {
    const obj = COMPARE_OBJECTIVES[objectiveKey] || COMPARE_OBJECTIVES.roas;
    const valA = getMetricValue(campA, kpisA, obj.key);
    const valB = getMetricValue(campB, kpisB, obj.key);
    const observations = [];

    let status = 'winner';
    let winnerSlot = null;
    let verdictTitle = '';
    let verdictSub = '';
    let pillText = '—';
    let explanation = '';

    if (valA === null || valB === null) {
      status = 'insufficient';
      const reasons = [];
      if (valA === null) reasons.push(obj.missingReason(campA));
      if (valB === null) reasons.push(obj.missingReason(campB));
      verdictTitle = `Insufficient data to compare ${obj.metricName}`;
      verdictSub = `${reasons.join('; ')}.`;
      pillText = 'N/A';
      explanation = `One or both campaigns are missing the denominator needed to compute ${obj.metricName}, so no better-performing campaign can be determined for "${obj.label}".`;
    } else if (Math.abs(valA - valB) < 1e-9) {
      status = 'tie';
      verdictTitle = `Tie on observed ${obj.metricName}`;
      verdictSub = `${campA.name} and ${campB.name} both recorded ${obj.format(valA)}.`;
      pillText = '0.0% · Equal';
      explanation = `Both campaigns produced identical observed ${obj.metricName} (${obj.format(valA)}). Review the additional volume and efficiency observations below to distinguish them.`;
    } else {
      const aWins = obj.direction === 'higher' ? valA > valB : valA < valB;
      winnerSlot = aWins ? 'a' : 'b';
      const w = aWins ? campA : campB;
      const l = aWins ? campB : campA;
      const wk = aWins ? kpisA : kpisB;
      const lk = aWins ? kpisB : kpisA;
      const wVal = aWins ? valA : valB;
      const lVal = aWins ? valB : valA;
      const rel = relativeDiffPhrase(wVal, lVal);

      verdictTitle = `${w.name} performed better`;
      verdictSub = `${obj.format(wVal)} vs. ${obj.format(lVal)} (${rel.phrase} ${l.name})`;
      pillText = rel.pill;
      explanation = buildObjectiveExplanation(obj.key, w, l, wk, lk);
    }

    // Observation 1: Spend, revenue & net return comparison
    if (campA.spend === campB.spend && campA.revenue === campB.revenue) {
      observations.push(`Both campaigns recorded identical spend (${formatTND(campA.spend)}), revenue (${formatTND(campA.revenue)}), and net return (${formatTND(kpisA.netReturn, true)}).`);
    } else {
      const revLeader = campA.revenue >= campB.revenue ? campA : campB;
      const revOther = revLeader === campA ? campB : campA;
      const revRel = relativeDiffPhrase(revLeader.revenue, revOther.revenue);
      const revClause = revLeader.revenue === revOther.revenue
        ? `equal revenue (${formatTND(campA.revenue)})`
        : `${revLeader.name} recorded ${formatTND(revLeader.revenue)} revenue (${revRel.phrase} ${revOther.name}'s ${formatTND(revOther.revenue)})`;
      observations.push(`Spend & return: ${campA.name} spent ${formatTND(campA.spend)} (net ${formatTND(kpisA.netReturn, true)}) and ${campB.name} spent ${formatTND(campB.spend)} (net ${formatTND(kpisB.netReturn, true)}); ${revClause}.`);
    }

    // Observation 2: Traffic & engagement (CTR + CPC)
    if (kpisA.ctr === null || kpisB.ctr === null) {
      observations.push(`Engagement (CTR / CPC): ${campA.name} shows ${formatPercent(kpisA.ctr)} CTR / ${formatUnitTnd(kpisA.cpc)} CPC, and ${campB.name} shows ${formatPercent(kpisB.ctr)} CTR / ${formatUnitTnd(kpisB.cpc)} CPC.`);
    } else {
      const ctrHigh = kpisA.ctr >= kpisB.ctr ? { c: campA, k: kpisA } : { c: campB, k: kpisB };
      const ctrLow = ctrHigh.c === campA ? { c: campB, k: kpisB } : { c: campA, k: kpisA };
      const ctrRel = relativeDiffPhrase(ctrHigh.k.ctr, ctrLow.k.ctr);
      const ctrText = Math.abs(kpisA.ctr - kpisB.ctr) < 1e-9
        ? `Equal CTR of ${formatPercent(kpisA.ctr)}`
        : `${ctrHigh.c.name} had higher CTR (${formatPercent(ctrHigh.k.ctr)} vs. ${formatPercent(ctrLow.k.ctr)}, ${ctrRel.phrase} ${ctrLow.c.name})`;
      observations.push(`Traffic & engagement: ${ctrText}; observed CPC was ${formatUnitTnd(kpisA.cpc)} vs. ${formatUnitTnd(kpisB.cpc)}.`);
    }

    // Observation 3: Conversion efficiency (CVR + CPA)
    if (kpisA.cvr === null || kpisB.cvr === null) {
      observations.push(`Conversions: ${campA.name} recorded ${formatInt(campA.conversions)} conversions (${formatPercent(kpisA.cvr)} CVR, ${formatUnitTnd(kpisA.cpa)} CPA) vs. ${campB.name} with ${formatInt(campB.conversions)} conversions (${formatPercent(kpisB.cvr)} CVR, ${formatUnitTnd(kpisB.cpa)} CPA).`);
    } else if (kpisA.cpa !== null && kpisB.cpa !== null && Math.abs(kpisA.cpa - kpisB.cpa) >= 1e-9) {
      const cpaBest = kpisA.cpa < kpisB.cpa ? { c: campA, k: kpisA } : { c: campB, k: kpisB };
      const cpaOther = cpaBest.c === campA ? { c: campB, k: kpisB } : { c: campA, k: kpisA };
      const cpaRel = relativeDiffPhrase(cpaBest.k.cpa, cpaOther.k.cpa);
      observations.push(`Conversion efficiency: ${cpaBest.c.name} achieved ${formatUnitTnd(cpaBest.k.cpa)} CPA (${cpaRel.phrase} ${cpaOther.c.name}'s ${formatUnitTnd(cpaOther.k.cpa)}), with CVR at ${formatPercent(kpisA.cvr)} vs. ${formatPercent(kpisB.cvr)}.`);
    } else {
      observations.push(`Conversion efficiency: ${campA.name} recorded ${formatPercent(kpisA.cvr)} CVR / ${formatUnitTnd(kpisA.cpa)} CPA vs. ${campB.name} at ${formatPercent(kpisB.cvr)} CVR / ${formatUnitTnd(kpisB.cpa)} CPA.`);
    }

    // Observation 4: Break-even check (ROAS vs. 1.00x)
    if (kpisA.roas === null || kpisB.roas === null) {
      observations.push(`Break-even check: ROAS is ${formatRoas(kpisA.roas)} for ${campA.name} and ${formatRoas(kpisB.roas)} for ${campB.name} (requires ad spend > 0.00 TND).`);
    } else if (kpisA.roas >= 1 && kpisB.roas >= 1) {
      observations.push(`Break-even check: Both campaigns exceeded 1.00x ROAS in the recorded data (${campA.name}: ${formatRoas(kpisA.roas)}; ${campB.name}: ${formatRoas(kpisB.roas)}).`);
    } else if (kpisA.roas < 1 && kpisB.roas < 1) {
      observations.push(`Break-even check: Both campaigns recorded less revenue than ad spend (${campA.name}: ${formatRoas(kpisA.roas)}; ${campB.name}: ${formatRoas(kpisB.roas)}).`);
    } else {
      const prof = kpisA.roas >= 1 ? { c: campA, k: kpisA } : { c: campB, k: kpisB };
      const loss = prof.c === campA ? { c: campB, k: kpisB } : { c: campA, k: kpisA };
      observations.push(`Break-even check: ${prof.c.name} stayed above 1.00x (${formatRoas(prof.k.roas)}), while ${loss.c.name} remained below break-even (${formatRoas(loss.k.roas)}, net ${formatTND(loss.k.netReturn, true)}).`);
    }

    // Observation 5 (optional, capped at 5): Objective vs. Total Revenue tradeoff
    if (winnerSlot && objectiveKey !== 'revenue' && campA.revenue !== campB.revenue) {
      const w = winnerSlot === 'a' ? campA : campB;
      const revLeader = campA.revenue > campB.revenue ? campA : campB;
      if (revLeader.id !== w.id) {
        observations.push(`Tradeoff: ${w.name} led on ${obj.metricName}, while ${revLeader.name} brought in more total revenue (${formatTND(revLeader.revenue)} vs. ${formatTND(w.revenue)}).`);
      }
    }

    return {
      status,
      winnerSlot,
      verdictTitle,
      verdictSub,
      pillText,
      explanation,
      observations: observations.slice(0, 5)
    };
  }

  function renderCompareInsights(campA, campB, kpisA, kpisB) {
    const verdictEl = dom['insights-verdict'];
    if (!verdictEl) return;

    const insights = generateCompareInsights(campA, campB, kpisA, kpisB, state.compareObjective);
    verdictEl.className = 'insights-verdict';
    const badgeEl = dom['insights-verdict-badge'];

    if (insights.status === 'winner' && insights.winnerSlot === 'a') {
      verdictEl.classList.add('is-winner-a');
      badgeEl.className = 'compare-tag compare-tag-a';
      badgeEl.textContent = 'A';
    } else if (insights.status === 'winner' && insights.winnerSlot === 'b') {
      verdictEl.classList.add('is-winner-b');
      badgeEl.className = 'compare-tag compare-tag-b';
      badgeEl.textContent = 'B';
    } else {
      verdictEl.classList.add('is-neutral');
      badgeEl.className = 'compare-tag';
      badgeEl.textContent = insights.status === 'tie' ? '=' : '—';
    }

    dom['insights-verdict-title'].textContent = insights.verdictTitle;
    dom['insights-verdict-sub'].textContent = insights.verdictSub;
    dom['insights-verdict-pill'].textContent = insights.pillText;
    dom['insights-explanation'].textContent = insights.explanation;

    const listEl = dom['insights-observations'];
    listEl.replaceChildren();
    insights.observations.forEach((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      listEl.appendChild(li);
    });
  }

  function updateCompareLegends(nameA, nameB) {
    if (dom['compare-legend-a']) {
      dom['compare-legend-a'].textContent = nameA;
      dom['compare-legend-a'].title = nameA;
    }
    if (dom['compare-legend-b']) {
      dom['compare-legend-b'].textContent = nameB;
      dom['compare-legend-b'].title = nameB;
    }
    document.querySelectorAll('[data-cmp-legend="a"]').forEach((el) => {
      el.textContent = shortLabel(nameA, 22);
      el.title = nameA;
    });
    document.querySelectorAll('[data-cmp-legend="b"]').forEach((el) => {
      el.textContent = shortLabel(nameB, 22);
      el.title = nameB;
    });
  }

  const CMP_COLOR_A = '#10b981';
  const CMP_COLOR_A_HOVER = '#34d399';
  const CMP_COLOR_B = '#a78bfa';
  const CMP_COLOR_B_HOVER = '#c4b5fd';

  function drawCompareGroupedChart(canvasId, hitKey, groups, campA, campB, options = {}) {
    const canvas = dom[canvasId];
    if (!canvas) return;
    chartHitAreas[hitKey] = [];
    const surface = prepareCanvas(canvas);
    if (!surface) return;
    const { ctx, width, height } = surface;

    const { formatTick, formatBarLabel, formatTooltipVal } = options;
    const rawVals = groups.flatMap((g) => [g.valA ?? 0, g.valB ?? 0]);
    const maxVal = niceMax(Math.max(...rawVals, 1));
    const hoverIdx = chartHover[hitKey] >= 0 && chartHover[hitKey] < groups.length ? chartHover[hitKey] : -1;

    const pad = { top: 28, right: 16, bottom: 38, left: 54 };
    const plotW = Math.max(40, width - pad.left - pad.right);
    const plotH = Math.max(40, height - pad.top - pad.bottom);

    drawChartGrid(ctx, pad, plotW, plotH, maxVal, formatTick);

    const slotW = plotW / groups.length;
    const barW = Math.min(44, Math.max(18, (slotW - 44) / 2));
    const gap = Math.min(12, Math.max(6, barW * 0.28));

    groups.forEach((g, idx) => {
      const slotX = pad.left + slotW * idx;
      const centerX = slotX + slotW / 2;
      const isHovered = idx === hoverIdx;
      const diff = compareMetricValues(g.valA, g.valB, g.direction);

      if (isHovered) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fillRect(slotX + 4, pad.top - 4, Math.max(0, slotW - 8), plotH + 4);
      }

      const drawSide = (val, x, color, hoverColor) => {
        ctx.save();
        ctx.globalAlpha = hoverIdx === -1 || isHovered ? 1 : 0.42;
        if (val !== null && Number.isFinite(val)) {
          const h = Math.max(val > 0 ? 3 : 0, (val / maxVal) * plotH);
          const y = pad.top + plotH - h;
          ctx.fillStyle = isHovered ? hoverColor : color;
          drawRoundedRectTop(ctx, x, y, barW, h, 6);

          ctx.fillStyle = isHovered ? '#ffffff' : '#dbe4df';
          ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(formatBarLabel(val), x + barW / 2, y - 5);
        } else {
          ctx.fillStyle = '#8da299';
          ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText('N/A', x + barW / 2, pad.top + plotH - 5);
        }
        ctx.restore();
      };

      drawSide(g.valA, centerX - barW - gap / 2, CMP_COLOR_A, CMP_COLOR_A_HOVER);
      drawSide(g.valB, centerX + gap / 2, CMP_COLOR_B, CMP_COLOR_B_HOVER);

      ctx.fillStyle = isHovered ? '#f2f6f4' : '#a1b1aa';
      ctx.font = isHovered ? '600 11.5px "Segoe UI", system-ui, sans-serif' : '11.5px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(g.label, centerX, pad.top + plotH + 10);

      chartHitAreas[hitKey].push({
        type: 'rect',
        index: idx,
        x: slotX,
        y: pad.top - 4,
        w: slotW,
        h: plotH + 4,
        title: g.label,
        rows: [
          [`A · ${shortLabel(campA.name, 14)}`, g.valA === null ? 'N/A' : formatTooltipVal(g.valA)],
          [`B · ${shortLabel(campB.name, 14)}`, g.valB === null ? 'N/A' : formatTooltipVal(g.valB)],
          ['Diff (A vs B)', diff.diffText]
        ]
      });
    });
  }

  function drawCompareRoasChart(campA, campB, kpisA, kpisB) {
    const canvas = dom['chart-cmp-roas'];
    if (!canvas) return;
    chartHitAreas.cmpRoas = [];
    const surface = prepareCanvas(canvas);
    if (!surface) return;
    const { ctx, width, height } = surface;

    const bars = [
      { label: campA.name, tag: 'A', val: kpisA.roas, color: CMP_COLOR_A, hoverColor: CMP_COLOR_A_HOVER, camp: campA, kpis: kpisA },
      { label: campB.name, tag: 'B', val: kpisB.roas, color: CMP_COLOR_B, hoverColor: CMP_COLOR_B_HOVER, camp: campB, kpis: kpisB }
    ];
    const diff = compareMetricValues(kpisA.roas, kpisB.roas, 'higher');
    const maxVal = niceMax(Math.max(kpisA.roas ?? 0, kpisB.roas ?? 0, 1.5));
    const hoverIdx = chartHover.cmpRoas >= 0 && chartHover.cmpRoas < bars.length ? chartHover.cmpRoas : -1;

    const pad = { top: 28, right: 42, bottom: 40, left: 48 };
    const plotW = Math.max(40, width - pad.left - pad.right);
    const plotH = Math.max(40, height - pad.top - pad.bottom);

    drawChartGrid(ctx, pad, plotW, plotH, maxVal, (v) => `${v.toFixed(1)}x`);

    // Horizontal 1.0x break-even reference line
    const breakY = pad.top + plotH - (1 / maxVal) * plotH;
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(pad.left, breakY);
    ctx.lineTo(pad.left + plotW, breakY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#fbbf24';
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('1.0x', pad.left + plotW + 6, breakY);

    const slotW = plotW / 2;
    const barW = Math.min(72, Math.max(36, slotW * 0.42));

    bars.forEach((b, idx) => {
      const slotX = pad.left + slotW * idx;
      const x = slotX + (slotW - barW) / 2;
      const centerX = slotX + slotW / 2;
      const isHovered = idx === hoverIdx;

      if (isHovered) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fillRect(slotX + 8, pad.top - 4, Math.max(0, slotW - 16), plotH + 4);
      }

      ctx.save();
      ctx.globalAlpha = hoverIdx === -1 || isHovered ? 1 : 0.42;
      if (b.val !== null && Number.isFinite(b.val)) {
        const h = Math.max(b.val > 0 ? 3 : 0, (b.val / maxVal) * plotH);
        const y = pad.top + plotH - h;
        ctx.fillStyle = isHovered ? b.hoverColor : b.color;
        drawRoundedRectTop(ctx, x, y, barW, h, 8);

        ctx.fillStyle = isHovered ? '#ffffff' : '#e2e8f0';
        ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(formatRoas(b.val), centerX, y - 6);
      } else {
        ctx.fillStyle = '#8da299';
        ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('N/A', centerX, pad.top + plotH - 6);
      }
      ctx.restore();

      ctx.fillStyle = isHovered ? '#f2f6f4' : '#a1b1aa';
      ctx.font = isHovered ? '600 11.5px "Segoe UI", system-ui, sans-serif' : '11.5px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${b.tag}: ${shortLabel(b.label, slotW < 140 ? 11 : 18)}`, centerX, pad.top + plotH + 10);

      chartHitAreas.cmpRoas.push({
        type: 'rect',
        index: idx,
        x: slotX,
        y: pad.top - 4,
        w: slotW,
        h: plotH + 4,
        title: `${b.tag} · ${b.label}`,
        rows: [
          ['ROAS', formatRoas(b.val)],
          ['Status', b.val === null ? '0.00 TND spend' : getRoasTone(b.val).label],
          ['Ad Spend', formatTND(b.camp.spend)],
          ['Revenue', formatTND(b.camp.revenue)],
          ['Net Return', formatTND(b.kpis.netReturn, true)],
          ['A vs B Diff', diff.diffText]
        ]
      });
    });
  }

  function getActiveComparePair() {
    if (!state.compareIdA || !state.compareIdB || state.compareIdA === state.compareIdB) return null;
    const campA = state.campaigns.find((c) => c.id === state.compareIdA);
    const campB = state.campaigns.find((c) => c.id === state.compareIdB);
    if (!campA || !campB) return null;
    return { campA, campB, kpisA: calculateKPIs(campA), kpisB: calculateKPIs(campB) };
  }

  function renderCompareChartsByKey(onlyKey) {
    if (state.activeView !== 'compare') return;
    const pair = getActiveComparePair();
    if (!pair) return;
    const { campA, campB, kpisA, kpisB } = pair;

    if (!onlyKey || onlyKey === 'cmpSpendRev') {
      drawCompareGroupedChart(
        'chart-cmp-spend-rev',
        'cmpSpendRev',
        [
          { label: 'Ad Spend', valA: campA.spend, valB: campB.spend, direction: 'neutral' },
          { label: 'Revenue', valA: campA.revenue, valB: campB.revenue, direction: 'higher' }
        ],
        campA,
        campB,
        {
          formatTick: (v) => compactFormatter.format(v),
          formatBarLabel: (v) => (v >= 1000 ? compactFormatter.format(v) : (Number.isInteger(roundDecimal(v, 2)) ? String(roundDecimal(v, 2)) : roundDecimal(v, 2).toFixed(2))),
          formatTooltipVal: (v) => formatTND(v)
        }
      );
    }

    if (!onlyKey || onlyKey === 'cmpRates') {
      drawCompareGroupedChart(
        'chart-cmp-rates',
        'cmpRates',
        [
          { label: 'CTR', valA: kpisA.ctr, valB: kpisB.ctr, direction: 'higher' },
          { label: 'Conv. Rate', valA: kpisA.cvr, valB: kpisB.cvr, direction: 'higher' }
        ],
        campA,
        campB,
        {
          formatTick: (v) => `${v.toFixed(v < 10 ? 1 : 0)}%`,
          formatBarLabel: (v) => formatPercent(v),
          formatTooltipVal: (v) => formatPercent(v)
        }
      );
    }

    if (!onlyKey || onlyKey === 'cmpCosts') {
      drawCompareGroupedChart(
        'chart-cmp-costs',
        'cmpCosts',
        [
          { label: 'CPC', valA: kpisA.cpc, valB: kpisB.cpc, direction: 'lower' },
          { label: 'CPA', valA: kpisA.cpa, valB: kpisB.cpa, direction: 'lower' }
        ],
        campA,
        campB,
        {
          formatTick: (v) => (v >= 1000 ? compactFormatter.format(v) : v.toFixed(v < 10 ? 1 : 0)),
          formatBarLabel: (v) => (v >= 1000 ? compactFormatter.format(v) : formatUnitAmount(v)),
          formatTooltipVal: (v) => formatUnitTnd(v)
        }
      );
    }

    if (!onlyKey || onlyKey === 'cmpRoas') {
      drawCompareRoasChart(campA, campB, kpisA, kpisB);
    }
  }

  /* ------------------------------------------------------------------------
     A/B Testing Mode (LocalStorage persistence, no significance claims)
     ------------------------------------------------------------------------ */

  function normalizeStoredExperiment(item) {
    if (!item || typeof item !== 'object') return null;
    const name = stripControlChars(typeof item.name === 'string' ? item.name : '').trim();
    const hypothesis = stripControlChars(typeof item.hypothesis === 'string' ? item.hypothesis : '').trim();
    const variable = typeof item.variable === 'string' && AB_VARIABLES.includes(item.variable) ? item.variable : 'Other';
    const primaryKpi = typeof item.primaryKpi === 'string' && AB_KPI_META[item.primaryKpi] ? item.primaryKpi : null;
    if (!name || !hypothesis || !primaryKpi || !item.campaignAId || !item.campaignBId) return null;

    const numOrNull = (v) => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n <= MAX_MONETARY_VALUE ? n : null;
    };
    return {
      id: typeof item.id === 'string' && item.id ? item.id : generateId('ab'),
      name: name.slice(0, MAX_NAME_LENGTH),
      hypothesis: hypothesis.slice(0, MAX_HYPOTHESIS_LENGTH),
      variable,
      primaryKpi,
      campaignAId: String(item.campaignAId),
      campaignBId: String(item.campaignBId),
      campaignAName: typeof item.campaignAName === 'string' ? item.campaignAName : 'Campaign A',
      campaignBName: typeof item.campaignBName === 'string' ? item.campaignBName : 'Campaign B',
      snapshotValA: numOrNull(item.snapshotValA),
      snapshotValB: numOrNull(item.snapshotValB),
      createdAt: Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : Date.now()
    };
  }

  function loadExperimentsFromStorage() {
    return loadStorageArray(AB_STORAGE_KEY, normalizeStoredExperiment, {
      label: 'A/B experiment'
    });
  }

  function saveExperimentsToStorage(list) {
    return saveStorageArray(
      AB_STORAGE_KEY,
      list,
      'A/B experiments are active in memory, but LocalStorage could not be updated.'
    );
  }

  function computeObservedKpiDiff(valA, valB, kpiKey) {
    const meta = AB_KPI_META[kpiKey] || AB_KPI_META.ctr;
    const valAText = valA === null || !Number.isFinite(valA) ? 'N/A' : meta.format(valA);
    const valBText = valB === null || !Number.isFinite(valB) ? 'N/A' : meta.format(valB);
    const rel = computeRelativeDiffPct(valA, valB);

    if (rel.kind === 'missing') {
      return { valAText, valBText, diffText: 'N/A', rawDeltaText: 'Missing denominator for selected KPI' };
    }
    if (rel.kind === 'equal') {
      return { valAText, valBText, diffText: '0.0% · Equal', rawDeltaText: 'No observed difference' };
    }
    const rawDeltaText = `Delta (A − B): ${meta.formatDelta(valA - valB)}`;
    if (rel.kind === 'zero-base') {
      return { valAText, valBText, diffText: 'N/A (vs. 0)', rawDeltaText };
    }
    const pct = rel.diffPct;
    const diffText = Math.abs(pct) < 0.05 ? '0.0%' : `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
    return { valAText, valBText, diffText, rawDeltaText };
  }

  function validateAbExperimentInput(raw) {
    const errors = {};
    const name = stripControlChars(raw.name ?? '').trim();
    const hypothesis = stripControlChars(raw.hypothesis ?? '').trim();
    const variable = String(raw.variable ?? '').trim();
    const primaryKpi = String(raw.primaryKpi ?? '').trim();
    const campaignAId = String(raw.campaignAId ?? '').trim();
    const campaignBId = String(raw.campaignBId ?? '').trim();

    if (name.length < 2) errors.name = 'Enter at least 2 characters.';
    else if (name.length > MAX_NAME_LENGTH) errors.name = `Keep under ${MAX_NAME_LENGTH} characters.`;

    if (hypothesis.length < 5) errors.hypothesis = 'Enter at least 5 characters.';
    else if (hypothesis.length > MAX_HYPOTHESIS_LENGTH) errors.hypothesis = `Keep under ${MAX_HYPOTHESIS_LENGTH} characters.`;

    if (!AB_VARIABLES.includes(variable)) errors.variable = 'Select a variable.';
    if (!AB_KPI_META[primaryKpi]) errors.primaryKpi = 'Select a primary KPI.';

    const validIds = new Set(state.campaigns.map((c) => c.id));
    if (!campaignAId || !validIds.has(campaignAId)) errors.campaignAId = 'Select Campaign A.';
    if (!campaignBId || !validIds.has(campaignBId)) errors.campaignBId = 'Select Campaign B.';
    if (!errors.campaignAId && !errors.campaignBId && campaignAId === campaignBId) {
      errors.campaignBId = 'Choose a different campaign from A.';
    }

    const isValid = Object.keys(errors).length === 0;
    return {
      isValid,
      errors,
      data: isValid ? { name, hypothesis, variable, primaryKpi, campaignAId, campaignBId } : null
    };
  }

  function ensureValidAbSelections() {
    const list = state.campaigns;
    if (list.length < 2) {
      state.abSelectAId = null;
      state.abSelectBId = null;
      return false;
    }
    const validIds = new Set(list.map((c) => c.id));
    if (!state.abSelectAId || !validIds.has(state.abSelectAId)) {
      state.abSelectAId = state.compareIdA && validIds.has(state.compareIdA) ? state.compareIdA : list[0].id;
    }
    if (!state.abSelectBId || !validIds.has(state.abSelectBId) || state.abSelectBId === state.abSelectAId) {
      state.abSelectBId = list.find((c) => c.id !== state.abSelectAId)?.id || null;
    }
    return Boolean(state.abSelectAId && state.abSelectBId && state.abSelectAId !== state.abSelectBId);
  }

  function clearAbErrors() {
    clearFieldErrors(dom['ab-form'], dom['ab-error-summary']);
  }

  function showAbErrors(errors) {
    const idMap = {
      name: 'ab-name',
      hypothesis: 'ab-hypothesis',
      variable: 'ab-variable',
      primaryKpi: 'ab-kpi',
      campaignAId: 'ab-select-a',
      campaignBId: 'ab-select-b'
    };
    showFieldErrors(
      dom['ab-form'],
      dom['ab-error-summary'],
      errors,
      (field) => dom[idMap[field]],
      'data-ab-error-for',
      (n) => `Please fix ${n} ${n === 1 ? 'issue' : 'issues'} before saving.`
    );
  }

  function updateAbPreview() {
    if (!dom['ab-preview-kpi-chip']) return;
    const kpiKey = dom['ab-kpi'].value || 'ctr';
    const meta = AB_KPI_META[kpiKey] || AB_KPI_META.ctr;
    dom['ab-preview-kpi-chip'].textContent = meta.label;

    const campA = state.campaigns.find((c) => c.id === state.abSelectAId);
    const campB = state.campaigns.find((c) => c.id === state.abSelectBId);
    if (!campA || !campB) {
      dom['ab-preview-name-a'].textContent = 'Campaign A';
      dom['ab-preview-name-b'].textContent = 'Campaign B';
      dom['ab-preview-val-a'].textContent = 'N/A';
      dom['ab-preview-val-b'].textContent = 'N/A';
      dom['ab-preview-diff'].textContent = 'N/A';
      dom['ab-preview-raw-delta'].textContent = 'Select two different campaigns';
      return;
    }

    const valA = getMetricValue(campA, calculateKPIs(campA), kpiKey);
    const valB = getMetricValue(campB, calculateKPIs(campB), kpiKey);
    const diff = computeObservedKpiDiff(valA, valB, kpiKey);
    dom['ab-preview-name-a'].textContent = shortLabel(campA.name, 18);
    dom['ab-preview-name-b'].textContent = shortLabel(campB.name, 18);
    dom['ab-preview-val-a'].textContent = diff.valAText;
    dom['ab-preview-val-b'].textContent = diff.valBText;
    dom['ab-preview-diff'].textContent = diff.diffText;
    dom['ab-preview-raw-delta'].textContent = diff.rawDeltaText;
  }

  function setCompareMode(mode) {
    state.compareMode = mode === 'ab' ? 'ab' : 'quick';
    document.querySelectorAll('[data-compare-mode]').forEach((btn) => {
      const isActive = btn.dataset.compareMode === state.compareMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
      btn.setAttribute('tabindex', isActive ? '0' : '-1');
    });
    if (dom['compare-quick-mode']) dom['compare-quick-mode'].hidden = state.compareMode !== 'quick';
    if (dom['compare-ab-mode']) dom['compare-ab-mode'].hidden = state.compareMode !== 'ab';
    if (dom['compare-export-csv-btn']) dom['compare-export-csv-btn'].hidden = state.compareMode !== 'quick';
    if (dom['compare-mode-hint']) {
      dom['compare-mode-hint'].textContent = state.compareMode === 'ab'
        ? 'Log hypotheses, tested variables, and observed KPI differences'
        : 'Side-by-side KPIs, charts, and automatic rule-based insights';
    }
    if (state.compareMode === 'quick') {
      renderCompare();
    } else {
      renderAbMode();
    }
  }

  function commitExperiments(nextList) {
    state.abExperiments = nextList;
    saveExperimentsToStorage(nextList);
    if (dom['ab-count-badge']) dom['ab-count-badge'].textContent = String(state.abExperiments.length);
    if (state.compareMode === 'ab') renderAbMode();
  }

  function promptDeleteExperiment(id) {
    const target = state.abExperiments.find((x) => x.id === id);
    if (!target) return;
    openConfirmModal(
      'Delete experiment?',
      `Remove "${target.name}" from your saved A/B experiments?`,
      'Delete',
      () => {
        const index = state.abExperiments.findIndex((x) => x.id === id);
        if (index === -1) return;
        const removed = state.abExperiments[index];
        const removedIndex = index;
        commitExperiments(state.abExperiments.filter((x) => x.id !== id));
        let undone = false;
        showToast(`Deleted experiment "${removed.name}".`, {
          undoLabel: 'Undo',
          onUndo: () => {
            if (undone || state.abExperiments.some((x) => x.id === removed.id)) return;
            undone = true;
            const restored = state.abExperiments.slice();
            restored.splice(Math.min(removedIndex, restored.length), 0, removed);
            commitExperiments(restored);
            showToast(`Restored "${removed.name}".`);
          }
        });
      }
    );
  }

  function renderExperimentsList() {
    const listEl = dom['ab-experiments-list'];
    const emptyEl = dom['ab-empty-state'];
    const countLabel = dom['ab-count-label'];
    const badge = dom['ab-count-badge'];
    if (!listEl || !emptyEl) return;

    const count = state.abExperiments.length;
    if (badge) badge.textContent = String(count);
    if (dom['ab-export-csv-btn']) {
      dom['ab-export-csv-btn'].disabled = count === 0;
      dom['ab-export-csv-btn'].title = count === 0 ? 'No saved experiments to export' : `Export ${count} experiments to CSV`;
    }
    if (countLabel) {
      countLabel.textContent = `${count} ${count === 1 ? 'experiment' : 'experiments'} saved locally`;
    }

    listEl.replaceChildren();
    if (count === 0) {
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;

    state.abExperiments.forEach((exp) => {
      const campA = state.campaigns.find((c) => c.id === exp.campaignAId);
      const campB = state.campaigns.find((c) => c.id === exp.campaignBId);
      const isLive = Boolean(campA && campB);
      const meta = AB_KPI_META[exp.primaryKpi] || AB_KPI_META.ctr;
      const valA = isLive ? getMetricValue(campA, calculateKPIs(campA), exp.primaryKpi) : exp.snapshotValA;
      const valB = isLive ? getMetricValue(campB, calculateKPIs(campB), exp.primaryKpi) : exp.snapshotValB;
      const nameA = campA ? campA.name : exp.campaignAName;
      const nameB = campB ? campB.name : exp.campaignBName;
      const diff = computeObservedKpiDiff(valA, valB, exp.primaryKpi);

      const card = document.createElement('article');
      card.className = 'ab-exp-card';

      const head = document.createElement('div');
      head.className = 'ab-exp-head';
      const titleBlock = document.createElement('div');
      const title = document.createElement('h3');
      title.className = 'ab-exp-title';
      title.textContent = exp.name;

      const chips = document.createElement('div');
      chips.className = 'ab-exp-chips';
      const varChip = document.createElement('span');
      varChip.className = 'chart-pill';
      varChip.textContent = `Variable: ${exp.variable}`;
      const kpiChip = document.createElement('span');
      kpiChip.className = 'chart-pill';
      kpiChip.textContent = `Primary KPI: ${meta.label}`;
      const sourceChip = document.createElement('span');
      sourceChip.className = `status-badge ${isLive ? 'status-strong' : 'status-neutral'}`;
      sourceChip.textContent = isLive ? 'Live' : 'Snapshot';
      chips.append(varChip, kpiChip, sourceChip);
      titleBlock.append(title, chips);
      head.appendChild(titleBlock);

      const hyp = document.createElement('p');
      hyp.className = 'ab-exp-hypothesis';
      hyp.textContent = exp.hypothesis;

      const metrics = document.createElement('div');
      metrics.className = 'ab-exp-metrics';

      const makeMetric = (tagLetter, tagClass, labelText, valueText) => {
        const box = document.createElement('div');
        box.className = 'ab-exp-metric';
        const l = document.createElement('span');
        l.className = 'ab-exp-metric-label';
        if (tagLetter) {
          const t = document.createElement('span');
          t.className = `compare-tag ${tagClass}`;
          t.textContent = tagLetter;
          l.appendChild(t);
        }
        l.appendChild(document.createTextNode(labelText));
        const v = document.createElement('strong');
        v.className = 'ab-exp-metric-val';
        v.textContent = valueText;
        box.append(l, v);
        return box;
      };

      metrics.append(
        makeMetric('A', 'compare-tag-a', nameA, diff.valAText),
        makeMetric('B', 'compare-tag-b', nameB, diff.valBText),
        makeMetric('', '', 'Observed diff (no significance test)', diff.diffText)
      );

      const foot = document.createElement('div');
      foot.className = 'ab-exp-foot';
      const dateStr = new Date(exp.createdAt).toLocaleDateString('en-US', {
        year: 'numeric', month: 'short', day: 'numeric'
      });
      const metaEl = document.createElement('span');
      metaEl.className = 'ab-exp-meta';
      metaEl.textContent = `Logged ${dateStr} · ${diff.rawDeltaText}`;

      const actions = document.createElement('div');
      actions.className = 'ab-exp-actions';
      if (isLive) {
        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = 'btn-table btn-table-edit';
        viewBtn.textContent = 'View in Compare';
        viewBtn.addEventListener('click', () => {
          state.compareIdA = exp.campaignAId;
          state.compareIdB = exp.campaignBId;
          if (COMPARE_OBJECTIVES[exp.primaryKpi]) {
            state.compareObjective = exp.primaryKpi;
          }
          setCompareMode('quick');
        });
        actions.appendChild(viewBtn);
      }
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-table btn-table-delete';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => promptDeleteExperiment(exp.id));
      actions.appendChild(delBtn);

      foot.append(metaEl, actions);
      card.append(head, hyp, metrics, foot);
      listEl.appendChild(card);
    });
  }

  function renderAbMode() {
    const selectA = dom['ab-select-a'];
    const selectB = dom['ab-select-b'];
    if (!selectA || !selectB) return;

    const hasPair = ensureValidAbSelections();
    selectA.disabled = !hasPair;
    selectB.disabled = !hasPair;
    dom['ab-save-btn'].disabled = !hasPair;
    if (dom['ab-insufficient-notice']) dom['ab-insufficient-notice'].hidden = hasPair;

    if (hasPair) {
      populateCompareSelect(selectA, state.abSelectAId, state.abSelectBId);
      populateCompareSelect(selectB, state.abSelectBId, state.abSelectAId);
    } else {
      selectA.replaceChildren();
      selectB.replaceChildren();
    }

    updateAbPreview();
    renderExperimentsList();
  }

  let isSubmittingAb = false;

  function findExactDuplicateExperiment(d) {
    const keyName = d.name.toLowerCase();
    return state.abExperiments.find((x) => (
      x.name.toLowerCase() === keyName
      && x.variable === d.variable
      && x.primaryKpi === d.primaryKpi
      && x.campaignAId === d.campaignAId
      && x.campaignBId === d.campaignBId
    )) || null;
  }

  function handleAbFormSubmit(event) {
    event.preventDefault();
    if (isSubmittingAb) return;
    clearAbErrors();
    const validation = validateAbExperimentInput({
      name: dom['ab-name'].value,
      hypothesis: dom['ab-hypothesis'].value,
      variable: dom['ab-variable'].value,
      primaryKpi: dom['ab-kpi'].value,
      campaignAId: dom['ab-select-a'].value,
      campaignBId: dom['ab-select-b'].value
    });

    if (!validation.isValid) {
      showAbErrors(validation.errors);
      return;
    }

    const d = validation.data;
    const finalizeSave = () => {
      const campA = state.campaigns.find((c) => c.id === d.campaignAId);
      const campB = state.campaigns.find((c) => c.id === d.campaignBId);
      const valA = campA ? getMetricValue(campA, calculateKPIs(campA), d.primaryKpi) : null;
      const valB = campB ? getMetricValue(campB, calculateKPIs(campB), d.primaryKpi) : null;

      const created = {
        id: generateId('ab'),
        ...d,
        campaignAName: campA ? campA.name : 'Campaign A',
        campaignBName: campB ? campB.name : 'Campaign B',
        snapshotValA: valA,
        snapshotValB: valB,
        createdAt: Date.now()
      };

      dom['ab-name'].value = '';
      dom['ab-hypothesis'].value = '';
      commitExperiments([created, ...state.abExperiments]);
      showToast(`Saved experiment "${created.name}".`);
    };

    isSubmittingAb = true;
    try {
      const existingDup = findExactDuplicateExperiment(d);
      if (existingDup) {
        openConfirmModal(
          'Save duplicate experiment?',
          `An experiment named "${existingDup.name}" comparing the same campaigns, variable, and KPI already exists. Save another copy?`,
          'Save Copy',
          finalizeSave
        );
        return;
      }
      finalizeSave();
    } finally {
      isSubmittingAb = false;
    }
  }

  /* ------------------------------------------------------------------------
     Campaign Simulator (Hypothetical Estimates — Real-Time Projections)
     ------------------------------------------------------------------------ */

  const SIM_SLIDER_CONFIG = {
    budget: { inputId: 'sim-budget', rangeId: 'sim-budget-range', min: 0, max: 10000 },
    cpc: { inputId: 'sim-cpc', rangeId: 'sim-cpc-range', min: 0.01, max: 20 },
    cvr: { inputId: 'sim-cvr', rangeId: 'sim-cvr-range', min: 0, max: 100 },
    aov: { inputId: 'sim-aov', rangeId: 'sim-aov-range', min: 0, max: 1000 }
  };

  let simLastResult = null;
  let simAnimFrameId = null;
  let simDisplayState = null;

  function prefersReducedMotion() {
    return typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function formatSimCount(value) {
    if (value === null || !Number.isFinite(value)) return 'N/A';
    if (Math.abs(value - Math.round(value)) < 1e-6) return formatInt(value);
    return value.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }

  function parseSimField(rawValue, { max, maxMessage } = {}) {
    const parsed = parseStrictNumber(rawValue);
    if (parsed.empty) return { value: null, error: '' };
    if (parsed.invalid) return { value: null, error: 'Enter a valid number.' };
    if (parsed.value < 0) return { value: null, error: 'Cannot be negative.' };
    if (max !== undefined && parsed.value > max) {
      return { value: null, error: maxMessage || `Must be between 0% and ${max}%.` };
    }
    return { value: parsed.value, error: '' };
  }

  function calculateSimulation(rawInputs) {
    const budgetF = parseSimField(rawInputs.budget, { max: 1e9, maxMessage: 'Enter a budget up to 1,000,000,000 TND.' });
    const cpcF = parseSimField(rawInputs.cpc, { max: 1e6, maxMessage: 'Enter a CPC up to 1,000,000 TND.' });
    const cvrF = parseSimField(rawInputs.cvr, { max: 100 });
    const aovF = parseSimField(rawInputs.aov, { max: 1e9, maxMessage: 'Enter an average revenue up to 1,000,000,000 TND.' });

    const budget = budgetF.value;
    const cpc = cpcF.value;
    const cvr = cvrF.value;
    const aov = aovF.value;

    const clicks = budget !== null && cpc !== null && cpc > 0 ? budget / cpc : null;
    const conversions = clicks !== null && cvr !== null ? (clicks * cvr) / 100 : null;
    const revenue = conversions !== null && aov !== null ? conversions * aov : null;
    const revMinusSpend = revenue !== null && budget !== null ? revenue - budget : null;
    const roas = revenue !== null && budget !== null && budget > 0 ? revenue / budget : null;
    const cpa = budget !== null && conversions !== null && conversions > 0 ? budget / conversions : null;

    return {
      inputs: { budget, cpc, cvr, aov },
      errors: {
        budget: budgetF.error,
        cpc: cpcF.error,
        cvr: cvrF.error,
        aov: aovF.error
      },
      metrics: { clicks, conversions, revenue, revMinusSpend, roas, cpa }
    };
  }

  function buildRevenueCurvePoints(res, pointCount = 24) {
    if (!res || !res.inputs) return null;
    const { budget, cpc, cvr, aov } = res.inputs;
    if (cpc === null || cpc <= 0 || cvr === null || aov === null) return null;
    const steps = Math.max(4, Math.floor(pointCount));
    const maxBudget = Math.max(
      10000,
      budget !== null && budget > 0 ? Math.ceil(budget / 1000) * 1000 : 10000
    );
    const slope = ((cvr / 100) * aov) / cpc;
    const points = [];
    for (let i = 0; i <= steps; i += 1) {
      const b = (maxBudget / steps) * i;
      const clicks = b / cpc;
      const conversions = (clicks * cvr) / 100;
      const revenue = conversions * aov;
      points.push({
        budget: b,
        clicks,
        conversions,
        revenue,
        revMinusSpend: revenue - b,
        roas: b > 0 ? revenue / b : null
      });
    }
    return {
      maxBudget,
      currentBudget: budget,
      currentRevenue: res.metrics.revenue,
      slope,
      points
    };
  }

  function syncSimSlider(key, rawValue) {
    const cfg = SIM_SLIDER_CONFIG[key];
    if (!cfg) return;
    const rangeEl = dom[cfg.rangeId];
    if (!rangeEl) return;
    const raw = String(rawValue ?? '').trim();
    const num = Number(raw);
    if (raw === '' || !Number.isFinite(num) || num < 0 || num < cfg.min) {
      rangeEl.value = String(cfg.min);
      rangeEl.style.setProperty('--fill-pct', '0%');
      rangeEl.classList.remove('is-out-of-bounds');
      return;
    }
    const clamped = Math.min(cfg.max, Math.max(cfg.min, num));
    const pct = ((clamped - cfg.min) / (cfg.max - cfg.min)) * 100;
    rangeEl.value = String(clamped);
    rangeEl.style.setProperty('--fill-pct', `${pct.toFixed(2)}%`);
    rangeEl.classList.toggle('is-out-of-bounds', num > cfg.max);
  }

  function syncAllSimSliders() {
    Object.keys(SIM_SLIDER_CONFIG).forEach((key) => {
      const inputEl = dom[SIM_SLIDER_CONFIG[key].inputId];
      if (inputEl) syncSimSlider(key, inputEl.value);
    });
  }

  function setSimFieldError(fieldKey, inputEl, errorMsg) {
    if (!inputEl || !dom['sim-form']) return;
    const errEl = dom['sim-form'].querySelector(`[data-sim-error-for="${fieldKey}"]`);
    if (errEl) errEl.textContent = errorMsg;
    if (errorMsg) {
      inputEl.classList.add('is-invalid');
      inputEl.setAttribute('aria-invalid', 'true');
    } else {
      inputEl.classList.remove('is-invalid');
      inputEl.removeAttribute('aria-invalid');
    }
  }

  function drawRoundedRectLeft(ctx, x, y, w, h, r) {
    if (w <= 0 || h <= 0) return;
    const rad = Math.min(r, w, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
    ctx.fill();
  }

  function drawSimSpendRevenueChart(res, disp) {
    const canvas = dom['chart-sim-spend-rev'];
    const emptyEl = dom['empty-sim-spend-rev'];
    if (!canvas || !emptyEl) return;
    chartHitAreas.simSpendRev = [];

    const { budget } = res.inputs;
    const { revenue, revMinusSpend, roas } = res.metrics;
    if (budget === null || revenue === null) {
      emptyEl.hidden = false;
      canvas.style.visibility = 'hidden';
      return;
    }
    emptyEl.hidden = true;
    canvas.style.visibility = 'visible';

    const surface = prepareCanvas(canvas);
    if (!surface) return;
    const { ctx, width, height } = surface;

    const animBudget = disp && Number.isFinite(disp.budget) ? disp.budget : budget;
    const animRevenue = disp && Number.isFinite(disp.revenue) ? disp.revenue : revenue;
    const maxVal = niceMax(Math.max(budget, revenue, animBudget, animRevenue, 100));

    const pad = { top: 30, right: 20, bottom: 38, left: 56 };
    const plotW = Math.max(40, width - pad.left - pad.right);
    const plotH = Math.max(40, height - pad.top - pad.bottom);

    drawChartGrid(ctx, pad, plotW, plotH, maxVal, (v) => compactFormatter.format(v), { baseLineAlpha: 0.14 });

    const bars = [
      { label: 'Ad Spend', value: budget, drawVal: animBudget, color: '#38bdf8', hoverColor: '#7dd3fc' },
      { label: 'Est. Revenue', value: revenue, drawVal: animRevenue, color: '#10b981', hoverColor: '#34d399' }
    ];
    const hoverIdx = chartHover.simSpendRev >= 0 && chartHover.simSpendRev < bars.length ? chartHover.simSpendRev : -1;
    const slotW = plotW / bars.length;
    const barW = Math.min(72, Math.max(32, slotW * 0.52));

    bars.forEach((bar, idx) => {
      const slotX = pad.left + slotW * idx;
      const centerX = slotX + slotW / 2;
      const isHovered = idx === hoverIdx;

      if (isHovered) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fillRect(slotX + 6, pad.top - 4, Math.max(0, slotW - 12), plotH + 4);
      }

      const h = Math.max(bar.drawVal > 0 ? 3 : 0, (Math.max(0, bar.drawVal) / maxVal) * plotH);
      const y = pad.top + plotH - h;
      ctx.save();
      ctx.globalAlpha = hoverIdx === -1 || isHovered ? 1 : 0.45;
      ctx.fillStyle = isHovered ? bar.hoverColor : bar.color;
      drawRoundedRectTop(ctx, centerX - barW / 2, y, barW, h, 8);
      ctx.restore();

      const valueLabel = width < 360
        ? `${compactFormatter.format(bar.value)} TND`
        : formatTND(bar.value);
      ctx.fillStyle = isHovered ? '#ffffff' : '#dbe4df';
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(valueLabel, centerX, y - 7);

      ctx.fillStyle = isHovered ? '#f2f6f4' : '#a1b1aa';
      ctx.font = isHovered ? '600 11.5px "Segoe UI", system-ui, sans-serif' : '11.5px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(bar.label, centerX, pad.top + plotH + 10);

      chartHitAreas.simSpendRev.push({
        type: 'rect',
        index: idx,
        x: slotX,
        y: pad.top - 4,
        w: slotW,
        h: plotH + 4,
        title: `${bar.label} (Hypothetical)`,
        rows: [
          ['Ad Spend', formatTND(budget)],
          ['Est. Revenue', formatTND(revenue)],
          ['Rev. − Ad Spend', formatTND(revMinusSpend, true)],
          ['Est. ROAS', formatRoas(roas)]
        ]
      });
    });
  }

  function drawSimRevenueCurveChart(res, disp) {
    const canvas = dom['chart-sim-revenue-curve'];
    const emptyEl = dom['empty-sim-curve'];
    if (!canvas || !emptyEl) return;
    chartHitAreas.simCurve = [];

    const curve = buildRevenueCurvePoints(res, 24);
    if (!curve) {
      emptyEl.hidden = false;
      canvas.style.visibility = 'hidden';
      return;
    }
    emptyEl.hidden = true;
    canvas.style.visibility = 'visible';

    const surface = prepareCanvas(canvas);
    if (!surface) return;
    const { ctx, width, height } = surface;

    const animSlope = disp && Number.isFinite(disp.slope) ? disp.slope : curve.slope;
    const animBudget = disp && Number.isFinite(disp.budget) ? disp.budget : curve.currentBudget;
    const maxBudget = curve.maxBudget;
    const maxCurveRev = Math.max(curve.slope * maxBudget, animSlope * maxBudget);
    const maxY = niceMax(Math.max(maxBudget, maxCurveRev, 100));

    const pad = { top: 28, right: 26, bottom: 44, left: 58 };
    const plotW = Math.max(40, width - pad.left - pad.right);
    const plotH = Math.max(40, height - pad.top - pad.bottom);

    const xFor = (b) => pad.left + (Math.min(maxBudget, Math.max(0, b)) / maxBudget) * plotW;
    const yFor = (r) => pad.top + plotH - (Math.max(0, r) / maxY) * plotH;

    drawChartGrid(ctx, pad, plotW, plotH, maxY, (v) => compactFormatter.format(v), { baseLineAlpha: 0.14 });

    // X-axis ticks (5 marks)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i <= 4; i += 1) {
      const b = (maxBudget / 4) * i;
      const x = xFor(b);
      ctx.fillStyle = '#8da299';
      ctx.font = '10.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(i === 0 ? '0' : compactFormatter.format(b), x, pad.top + plotH + 8);
    }
    ctx.fillStyle = '#8da299';
    ctx.font = '10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Advertising Budget (TND)', pad.left + plotW / 2, pad.top + plotH + 25);

    // Area fill under estimated revenue line
    const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
    grad.addColorStop(0, 'rgba(16, 185, 129, 0.24)');
    grad.addColorStop(1, 'rgba(16, 185, 129, 0.01)');
    ctx.beginPath();
    ctx.moveTo(xFor(0), pad.top + plotH);
    curve.points.forEach((pt) => {
      ctx.lineTo(xFor(pt.budget), yFor(pt.budget * animSlope));
    });
    ctx.lineTo(xFor(maxBudget), pad.top + plotH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Dashed break-even reference line (Revenue = Budget)
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(xFor(0), yFor(0));
    ctx.lineTo(xFor(maxBudget), yFor(maxBudget));
    ctx.stroke();
    ctx.restore();

    const endBreakY = yFor(maxBudget);
    const endCurveY = yFor(maxBudget * animSlope);
    if (Math.abs(endBreakY - endCurveY) >= 18) {
      ctx.fillStyle = '#7dd3fc';
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = endBreakY > endCurveY ? 'top' : 'bottom';
      ctx.fillText('Break-even', xFor(maxBudget) - 2, endBreakY + (endBreakY > endCurveY ? 5 : -5));
    }

    // Estimated revenue line
    ctx.save();
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    curve.points.forEach((pt, idx) => {
      const px = xFor(pt.budget);
      const py = yFor(pt.budget * animSlope);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();

    // Current budget marker
    if (curve.currentBudget !== null && Number.isFinite(animBudget)) {
      const cx = xFor(animBudget);
      const cy = yFor(animBudget * animSlope);
      ctx.save();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, cy + 6);
      ctx.lineTo(cx, pad.top + plotH);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, 4.8, 0, Math.PI * 2);
      ctx.fillStyle = '#0d1613';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#34d399';
      ctx.stroke();

      const shownRev = animBudget * animSlope;
      const callout = `${compactFormatter.format(animBudget)} → ${compactFormatter.format(shownRev)} TND`;
      ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
      const labelW = ctx.measureText(callout).width + 12;
      const boxX = Math.min(pad.left + plotW - labelW, Math.max(pad.left, cx - labelW / 2));
      const boxY = cy - 30 < pad.top - 12 ? cy + 12 : cy - 28;
      ctx.fillStyle = 'rgba(11, 18, 16, 0.9)';
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(boxX, boxY, labelW, 19, 5) : ctx.rect(boxX, boxY, labelW, 19);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d1fae5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(callout, boxX + labelW / 2, boxY + 9.5);
    }

    // Hover crosshair & hit areas
    const hoverIdx = chartHover.simCurve >= 0 && chartHover.simCurve < curve.points.length
      ? chartHover.simCurve
      : -1;
    if (hoverIdx >= 0) {
      const hpt = curve.points[hoverIdx];
      const hx = xFor(hpt.budget);
      const hy = yFor(hpt.revenue);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(hx, pad.top);
      ctx.lineTo(hx, pad.top + plotH);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#34d399';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#09110e';
      ctx.stroke();
    }

    const sliceW = plotW / curve.points.length;
    curve.points.forEach((pt, idx) => {
      const px = xFor(pt.budget);
      chartHitAreas.simCurve.push({
        type: 'rect',
        index: idx,
        x: idx === 0 ? pad.left : px - sliceW / 2,
        y: pad.top,
        w: idx === 0 || idx === curve.points.length - 1 ? sliceW / 2 : sliceW,
        h: plotH,
        title: `Budget: ${formatTND(pt.budget)}`,
        rows: [
          ['Est. Clicks', formatSimCount(pt.clicks)],
          ['Est. Conversions', formatSimCount(pt.conversions)],
          ['Est. Revenue', formatTND(pt.revenue)],
          ['Rev. − Ad Spend', formatTND(pt.revMinusSpend, true)],
          ['Est. ROAS', formatRoas(pt.roas)]
        ]
      });
    });
  }

  function drawSimFunnelChart(res, disp) {
    const canvas = dom['chart-sim-funnel'];
    const emptyEl = dom['empty-sim-funnel'];
    const pillEl = dom['sim-funnel-pill'];
    if (!canvas || !emptyEl) return;
    chartHitAreas.simFunnel = [];

    const { budget, cpc, cvr, aov } = res.inputs;
    const { clicks, conversions, revenue, cpa } = res.metrics;
    if (clicks === null) {
      if (pillEl) pillEl.textContent = 'Hypothetical funnel';
      emptyEl.hidden = false;
      canvas.style.visibility = 'hidden';
      return;
    }
    emptyEl.hidden = true;
    canvas.style.visibility = 'visible';

    const surface = prepareCanvas(canvas);
    if (!surface) return;
    const { ctx, width, height } = surface;

    const animCvr = disp && Number.isFinite(disp.cvr) ? disp.cvr : (cvr ?? 0);
    const hasConv = conversions !== null;
    const isVisualScaled = hasConv && clicks > 0 && conversions > 0 && cvr !== null && cvr < 22;
    if (pillEl) {
      pillEl.textContent = isVisualScaled ? 'Visual scale · Min bar floor' : 'Hypothetical funnel';
    }

    const padX = Math.min(28, Math.max(12, width * 0.04));
    const plotW = Math.max(120, width - padX * 2);
    const stage1W = plotW * 0.34;
    const bridgeW = plotW * 0.32;
    const stage2W = plotW * 0.34;
    const x1 = padX;
    const x2 = x1 + stage1W;
    const x3 = x2 + bridgeW;
    const midY = height / 2 - 4;
    const maxH = Math.min(92, Math.max(58, height - 96));
    const stage1H = clicks > 0 ? maxH : 16;

    let stage2H = 14;
    if (hasConv && clicks > 0 && animCvr > 0) {
      const trueRatio = Math.min(1, Math.max(0, animCvr / 100));
      const visualRatio = Math.max(0.22, trueRatio);
      stage2H = Math.max(18, stage1H * visualRatio);
    } else if (hasConv && clicks === 0) {
      stage2H = 16;
    }

    const hoverIdx = chartHover.simFunnel;

    // Top row headings
    ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = hoverIdx === 0 ? '#7dd3fc' : '#8da299';
    ctx.textAlign = 'center';
    ctx.fillText('EST. CLICKS', x1 + stage1W / 2, midY - maxH / 2 - 12);

    ctx.fillStyle = hoverIdx === 1 ? '#f2f6f4' : '#8da299';
    ctx.fillText(width < 420 ? 'CVR %' : 'CONVERSION RATE', x2 + bridgeW / 2, midY - maxH / 2 - 12);

    ctx.fillStyle = hoverIdx === 2 ? '#34d399' : '#8da299';
    ctx.fillText('EST. CONVERSIONS', x3 + stage2W / 2, midY - maxH / 2 - 12);

    // Stage 1: Est. Clicks
    const g1 = ctx.createLinearGradient(x1, 0, x2, 0);
    g1.addColorStop(0, hoverIdx === 0 ? '#0ea5e9' : '#0284c7');
    g1.addColorStop(1, hoverIdx === 0 ? '#7dd3fc' : '#38bdf8');
    ctx.fillStyle = clicks > 0 ? g1 : 'rgba(148, 163, 184, 0.28)';
    drawRoundedRectLeft(ctx, x1, midY - stage1H / 2, stage1W, stage1H, 10);

    // Tapered bridge connecting Clicks -> Conversions
    const bg = ctx.createLinearGradient(x2, 0, x3, 0);
    bg.addColorStop(0, hoverIdx === 1 ? 'rgba(56, 189, 248, 0.42)' : 'rgba(56, 189, 248, 0.26)');
    bg.addColorStop(1, hoverIdx === 1 ? 'rgba(16, 185, 129, 0.48)' : 'rgba(16, 185, 129, 0.28)');
    ctx.beginPath();
    ctx.moveTo(x2, midY - stage1H / 2);
    ctx.lineTo(x3, midY - stage2H / 2);
    ctx.lineTo(x3, midY + stage2H / 2);
    ctx.lineTo(x2, midY + stage1H / 2);
    ctx.closePath();
    ctx.fillStyle = hasConv && clicks > 0 ? bg : 'rgba(148, 163, 184, 0.14)';
    ctx.fill();

    // Stage 2: Est. Conversions
    const g2 = ctx.createLinearGradient(x3, 0, x3 + stage2W, 0);
    g2.addColorStop(0, hoverIdx === 2 ? '#10b981' : '#059669');
    g2.addColorStop(1, hoverIdx === 2 ? '#6ee7b7' : '#10b981');
    ctx.fillStyle = hasConv && conversions > 0 ? g2 : 'rgba(148, 163, 184, 0.28)';
    drawRoundedRectRight(ctx, x3, midY - stage2H / 2, stage2W, stage2H, hasConv && conversions > 0 ? 10 : 6);

    // Crisp pill centered in bridge showing CVR%
    const cvrLabel = cvr !== null ? `${formatPercent(cvr)} CVR` : 'CVR N/A';
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    const pillW = Math.min(bridgeW - 8, ctx.measureText(cvrLabel).width + 18);
    ctx.fillStyle = 'rgba(10, 17, 15, 0.92)';
    ctx.strokeStyle = hoverIdx === 1 ? 'rgba(52, 211, 153, 0.7)' : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x2 + (bridgeW - pillW) / 2, midY - 13, pillW, 26, 13) : ctx.rect(x2 + (bridgeW - pillW) / 2, midY - 13, pillW, 26);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e6f4ee';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cvrLabel, x2 + bridgeW / 2, midY);

    // Inside labels (only when bars are tall enough)
    if (stage1H >= 48) {
      ctx.fillStyle = '#04121b';
      ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatSimCount(clicks), x1 + stage1W / 2, midY);
    }
    if (hasConv && conversions > 0 && stage2H >= 40) {
      ctx.fillStyle = '#04150f';
      ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatSimCount(conversions), x3 + stage2W / 2, midY);
    }

    // Bottom readout row (always visible, compact on narrow mobile screens)
    const isNarrow = width < 460;
    const bottomY = midY + maxH / 2 + 16;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2f6f4';
    ctx.font = isNarrow ? '700 11px "Segoe UI", system-ui, sans-serif' : '700 12.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(isNarrow ? formatSimCount(clicks) : `${formatSimCount(clicks)} clicks`, x1 + stage1W / 2, bottomY);
    ctx.fillStyle = '#a1b1aa';
    ctx.font = isNarrow ? '9.5px "Segoe UI", system-ui, sans-serif' : '10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(isNarrow ? `100% · ${formatUnitTnd(cpc)}` : `100.0% · CPC ${formatUnitTnd(cpc)}`, x1 + stage1W / 2, bottomY + 17);

    const dropCount = hasConv ? Math.max(0, clicks - conversions) : null;
    const dropPct = cvr !== null ? Math.max(0, 100 - cvr) : null;
    ctx.fillStyle = '#dbe4df';
    ctx.font = isNarrow ? '600 10.5px "Segoe UI", system-ui, sans-serif' : '600 11.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      dropCount === null ? '—' : (isNarrow ? `${formatSimCount(dropCount)} left` : `${formatSimCount(dropCount)} drop-off`),
      x2 + bridgeW / 2,
      bottomY
    );
    ctx.fillStyle = '#8da299';
    ctx.font = isNarrow ? '9.5px "Segoe UI", system-ui, sans-serif' : '10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      dropPct === null ? 'Fix CVR (0–100%)' : (isNarrow ? `${dropPct.toFixed(1)}% drop` : `${dropPct.toFixed(1)}% non-converting`),
      x2 + bridgeW / 2,
      bottomY + 17
    );

    ctx.fillStyle = hasConv ? '#34d399' : '#8da299';
    ctx.font = isNarrow ? '700 11px "Segoe UI", system-ui, sans-serif' : '700 12.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(hasConv ? `${formatSimCount(conversions)} conv.` : 'N/A', x3 + stage2W / 2, bottomY);
    ctx.fillStyle = '#a1b1aa';
    ctx.font = isNarrow ? '9.5px "Segoe UI", system-ui, sans-serif' : '10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      !hasConv ? 'Valid CVR req.' : (isNarrow ? `${formatUnitTnd(cpa)}` : `CPA ${formatUnitTnd(cpa)}`),
      x3 + stage2W / 2,
      bottomY + 17
    );

    const topHit = midY - maxH / 2 - 20;
    const hHit = maxH + 62;
    chartHitAreas.simFunnel = [
      {
        type: 'rect',
        index: 0,
        x: x1,
        y: topHit,
        w: stage1W,
        h: hHit,
        title: 'Stage 1 · Est. Clicks',
        rows: [
          ['Est. Clicks', formatSimCount(clicks)],
          ['Budget', formatTND(budget)],
          ['Expected CPC', formatUnitTnd(cpc)],
          ['Share of Clicks', '100.0%']
        ]
      },
      {
        type: 'rect',
        index: 1,
        x: x2,
        y: topHit,
        w: bridgeW,
        h: hHit,
        title: 'Click-to-Conversion Step',
        rows: [
          ['Conversion Rate', formatPercent(cvr)],
          ['Non-converting Clicks', dropCount === null ? 'N/A' : formatSimCount(dropCount)],
          ['Drop-off Rate', dropPct === null ? 'N/A' : formatPercent(dropPct)]
        ]
      },
      {
        type: 'rect',
        index: 2,
        x: x3,
        y: topHit,
        w: stage2W,
        h: hHit,
        title: 'Stage 2 · Est. Conversions',
        rows: [
          ['Est. Conversions', formatSimCount(conversions)],
          ['Conversion Rate', formatPercent(cvr)],
          ['Est. CPA', formatUnitTnd(cpa)],
          ['Avg. Rev. / Conv.', formatTND(aov)],
          ['Est. Revenue', formatTND(revenue)]
        ]
      }
    ];
  }

  function renderSimulatorCharts(options = {}) {
    const { animate = false, onlyKey = null } = options;
    if (!simLastResult || state.activeView !== 'simulator') return;

    const targetCurve = buildRevenueCurvePoints(simLastResult, 24);
    const target = {
      budget: simLastResult.inputs.budget,
      revenue: simLastResult.metrics.revenue,
      slope: targetCurve ? targetCurve.slope : null,
      cvr: simLastResult.inputs.cvr,
      maxBudget: targetCurve ? targetCurve.maxBudget : null
    };

    const drawAll = (disp) => {
      if (!onlyKey || onlyKey === 'simSpendRev') drawSimSpendRevenueChart(simLastResult, disp);
      if (!onlyKey || onlyKey === 'simCurve') drawSimRevenueCurveChart(simLastResult, disp);
      if (!onlyKey || onlyKey === 'simFunnel') drawSimFunnelChart(simLastResult, disp);
    };

    const canAnimate = animate
      && !onlyKey
      && !prefersReducedMotion()
      && typeof requestAnimationFrame === 'function'
      && simDisplayState !== null
      && target.budget !== null
      && simDisplayState.budget !== null
      && target.maxBudget === simDisplayState.maxBudget;

    if (simAnimFrameId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(simAnimFrameId);
      simAnimFrameId = null;
    }

    if (!canAnimate) {
      simDisplayState = target;
      drawAll(target);
      return;
    }

    const from = { ...simDisplayState };
    const startTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const duration = 220;
    const lerp = (a, b, t) => (a !== null && b !== null && Number.isFinite(a) && Number.isFinite(b) ? a + (b - a) * t : b);

    const step = (now) => {
      const elapsed = now - startTs;
      const rawT = Math.min(1, Math.max(0, elapsed / duration));
      const eased = 1 - Math.pow(1 - rawT, 3);
      simDisplayState = {
        budget: lerp(from.budget, target.budget, eased),
        revenue: lerp(from.revenue, target.revenue, eased),
        slope: lerp(from.slope, target.slope, eased),
        cvr: lerp(from.cvr, target.cvr, eased),
        maxBudget: target.maxBudget
      };
      drawAll(simDisplayState);
      if (rawT < 1) {
        simAnimFrameId = requestAnimationFrame(step);
      } else {
        simAnimFrameId = null;
        simDisplayState = target;
      }
    };
    simAnimFrameId = requestAnimationFrame(step);
  }

  function renderSimulator(options = {}) {
    if (!dom['sim-form']) return;
    const { animateCharts = false } = options;
    const res = calculateSimulation({
      budget: dom['sim-budget'].value,
      cpc: dom['sim-cpc'].value,
      cvr: dom['sim-cvr'].value,
      aov: dom['sim-aov'].value
    });
    simLastResult = res;

    setSimFieldError('budget', dom['sim-budget'], res.errors.budget);
    setSimFieldError('cpc', dom['sim-cpc'], res.errors.cpc);
    setSimFieldError('cvr', dom['sim-cvr'], res.errors.cvr);
    setSimFieldError('aov', dom['sim-aov'], res.errors.aov);

    const simName = dom['sim-name'].value.trim();
    const simPlatform = dom['sim-platform'].value.trim();
    dom['sim-scenario-title'].textContent = simName ? `${simName} (Estimate)` : 'Projected Metrics';
    dom['sim-scenario-meta'].textContent = simPlatform
      ? `${simPlatform} · Hypothetical scenario in ${CURRENCY}`
      : `Hypothetical scenario · All monetary values in ${CURRENCY}`;

    const { budget, cpc, aov } = res.inputs;
    const { clicks, conversions, revenue, revMinusSpend, roas, cpa } = res.metrics;

    setKpiDisplay(
      dom['sim-out-clicks'],
      dom['sim-note-clicks'],
      formatSimCount(clicks),
      clicks === null,
      'Hypothetical click volume',
      cpc === 0 ? 'N/A — CPC is 0' : 'Enter valid budget & CPC'
    );

    setKpiDisplay(
      dom['sim-out-conversions'],
      dom['sim-note-conversions'],
      formatSimCount(conversions),
      conversions === null,
      'Hypothetical conversions',
      res.errors.cvr ? 'Fix conversion rate (0–100%)' : 'Requires valid clicks & CVR'
    );

    setKpiDisplay(
      dom['sim-out-revenue'],
      dom['sim-note-revenue'],
      formatTND(revenue),
      revenue === null,
      'Hypothetical gross revenue',
      aov === null ? 'Enter valid avg. revenue / conv.' : 'Requires valid conversions'
    );

    dom['sim-out-diff'].textContent = formatTND(revMinusSpend, true);
    dom['sim-out-diff'].classList.toggle('kpi-value-na', revMinusSpend === null);
    dom['sim-out-diff'].classList.toggle('sim-value-emerald', revMinusSpend !== null && revMinusSpend > 0);
    dom['sim-out-diff'].classList.toggle('sim-value-negative', revMinusSpend !== null && revMinusSpend < 0);
    dom['sim-note-diff'].textContent = revMinusSpend === null
      ? 'Requires valid budget & revenue'
      : 'Excludes other business costs';
    dom['sim-note-diff'].classList.toggle('kpi-note-warn', revMinusSpend === null);

    setKpiDisplay(
      dom['sim-out-roas'],
      dom['sim-note-roas'],
      formatRoas(roas),
      roas === null,
      'Est. revenue / budget',
      budget === 0 ? 'N/A — Budget is 0' : 'Requires valid budget & revenue'
    );

    const badge = dom['sim-roas-badge'];
    if (roas === null) {
      badge.textContent = 'No data';
      badge.className = 'status-badge status-neutral';
    } else {
      const tone = getRoasTone(roas);
      badge.textContent = `${tone.label} est.`;
      badge.className = `status-badge ${tone.className}`;
    }

    setKpiDisplay(
      dom['sim-out-cpa'],
      dom['sim-note-cpa'],
      formatUnitTnd(cpa),
      cpa === null,
      'Hypothetical cost per conversion',
      conversions === 0 ? 'N/A — 0 conversions' : 'Requires valid budget & conversions'
    );

    renderSimulatorCharts({ animate: animateCharts });
    renderScenarioAnalysis();
  }

  /* ------------------------------------------------------------------------
     Scenario Analysis (Illustrative Pessimistic / Expected / Optimistic)
     ------------------------------------------------------------------------ */

  const SCENARIO_DEFAULTS = {
    pessCpc: 25,
    pessCvr: -20,
    optCpc: -20,
    optCvr: 20
  };

  const SCENARIO_META = {
    pessimistic: { key: 'pessimistic', label: 'Pessimistic', color: '#f43f5e', hoverColor: '#fb7185' },
    expected: { key: 'expected', label: 'Expected', color: '#38bdf8', hoverColor: '#7dd3fc' },
    optimistic: { key: 'optimistic', label: 'Optimistic', color: '#10b981', hoverColor: '#34d399' }
  };

  let lastScenarioAnalysis = null;

  function formatSimUnitTnd(value) {
    return formatUnitTnd(value);
  }

  function formatSignedPct(value) {
    if (value === null || !Number.isFinite(value)) return 'N/A';
    if (Math.abs(value) < 1e-9) return '0%';
    return `${value > 0 ? '+' : ''}${Number.isInteger(value) ? value : value.toFixed(1)}%`;
  }

  function parseScenarioAdj(rawValue) {
    const parsed = parseStrictNumber(rawValue);
    if (parsed.empty) return { value: null, error: 'Enter a number.' };
    if (parsed.invalid) return { value: null, error: 'Enter a valid number.' };
    if (parsed.value < -100) return { value: null, error: 'Cannot be below -100%.' };
    if (parsed.value > 1000) return { value: null, error: 'Keep within 1,000%.' };
    return { value: parsed.value, error: '' };
  }

  function describeScenarioAdjustment(meta, baseInputs, cpcAdjPct, cvrAdjPct, adjCpc, adjCvr, cvrCapped) {
    if (meta.key === 'expected') {
      if (baseInputs.cpc === null || baseInputs.cvr === null) {
        return 'Mirrors your Simulator CPC and conversion rate inputs above.';
      }
      return `Original inputs: CPC ${formatSimUnitTnd(baseInputs.cpc)} and Conv. Rate ${formatPercent(baseInputs.cvr)}, with constant budget and avg. rev./conv.`;
    }

    if (cpcAdjPct === null || cvrAdjPct === null) {
      return 'Fix the adjustment percentages above to compute this illustrative scenario.';
    }

    const cpcPhrase = cpcAdjPct === 0
      ? 'keeps CPC unchanged'
      : cpcAdjPct > 0
        ? `increases CPC by ${cpcAdjPct}%`
        : `decreases CPC by ${Math.abs(cpcAdjPct)}%`;
    const cpcVal = adjCpc === null ? '' : ` (${formatSimUnitTnd(adjCpc)})`;

    const cvrPhrase = cvrAdjPct === 0
      ? 'keeps conversion rate unchanged'
      : cvrAdjPct > 0
        ? `increases conversion rate by ${cvrAdjPct}% relative`
        : `decreases conversion rate by ${Math.abs(cvrAdjPct)}% relative`;
    const cvrVal = adjCvr === null ? '' : ` (${formatPercent(adjCvr)}${cvrCapped ? ', capped at 100%' : ''})`;

    const text = `${cpcPhrase}${cpcVal} and ${cvrPhrase}${cvrVal}.`;
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function computeScenarioCase(meta, baseInputs, cpcAdjPct, cvrAdjPct) {
    const budget = baseInputs.budget;
    const aov = baseInputs.aov;
    const adjCpc = baseInputs.cpc !== null && cpcAdjPct !== null
      ? baseInputs.cpc * (1 + cpcAdjPct / 100)
      : null;
    const rawCvr = baseInputs.cvr !== null && cvrAdjPct !== null
      ? baseInputs.cvr * (1 + cvrAdjPct / 100)
      : null;
    const cvrCapped = rawCvr !== null && rawCvr > 100;
    const adjCvr = rawCvr === null ? null : Math.min(100, Math.max(0, rawCvr));

    const clicks = budget !== null && adjCpc !== null && adjCpc > 0 ? budget / adjCpc : null;
    const conversions = clicks !== null && adjCvr !== null ? (clicks * adjCvr) / 100 : null;
    const revenue = conversions !== null && aov !== null ? conversions * aov : null;
    const revMinusSpend = revenue !== null && budget !== null ? revenue - budget : null;
    const roas = revenue !== null && budget !== null && budget > 0 ? revenue / budget : null;
    const cpa = budget !== null && conversions !== null && conversions > 0 ? budget / conversions : null;

    return {
      meta,
      cpcAdjPct,
      cvrAdjPct,
      adjCpc,
      adjCvr,
      cvrCapped,
      budget,
      aov,
      clicks,
      conversions,
      revenue,
      revMinusSpend,
      roas,
      cpa,
      description: describeScenarioAdjustment(meta, baseInputs, cpcAdjPct, cvrAdjPct, adjCpc, adjCvr, cvrCapped)
    };
  }

  function calculateScenarioAnalysis(baseResult, rawAdjustments) {
    const baseInputs = baseResult && baseResult.inputs
      ? baseResult.inputs
      : { budget: null, cpc: null, cvr: null, aov: null };
    const pessCpcF = parseScenarioAdj(rawAdjustments.pessCpc);
    const pessCvrF = parseScenarioAdj(rawAdjustments.pessCvr);
    const optCpcF = parseScenarioAdj(rawAdjustments.optCpc);
    const optCvrF = parseScenarioAdj(rawAdjustments.optCvr);

    return {
      baseInputs,
      errors: {
        'pess-cpc': pessCpcF.error,
        'pess-cvr': pessCvrF.error,
        'opt-cpc': optCpcF.error,
        'opt-cvr': optCvrF.error
      },
      scenarios: [
        computeScenarioCase(SCENARIO_META.pessimistic, baseInputs, pessCpcF.value, pessCvrF.value),
        computeScenarioCase(SCENARIO_META.expected, baseInputs, 0, 0),
        computeScenarioCase(SCENARIO_META.optimistic, baseInputs, optCpcF.value, optCvrF.value)
      ]
    };
  }

  function setScenarioError(errKey, inputEl, errorMsg) {
    if (!dom['sim-scenario-analysis'] || !inputEl) return;
    const errEl = dom['sim-scenario-analysis'].querySelector(`[data-scen-error-for="${errKey}"]`);
    if (errEl) errEl.textContent = errorMsg;
    if (errorMsg) {
      inputEl.classList.add('is-invalid');
      inputEl.setAttribute('aria-invalid', 'true');
    } else {
      inputEl.classList.remove('is-invalid');
      inputEl.removeAttribute('aria-invalid');
    }
  }

  function renderScenarioTable(analysis) {
    const tbody = dom['scen-tbody'];
    if (!tbody) return;
    tbody.replaceChildren();

    const [pess, exp, opt] = analysis.scenarios;
    const groups = [
      {
        title: 'Assumptions (Budget & Avg. Rev./Conv. held constant)',
        rows: [
          {
            label: 'CPC Adjustment',
            cells: [
              { text: formatSignedPct(pess.cpcAdjPct), isNa: pess.cpcAdjPct === null },
              { text: '0% (Base)', isNa: false },
              { text: formatSignedPct(opt.cpcAdjPct), isNa: opt.cpcAdjPct === null }
            ]
          },
          {
            label: 'Adjusted CPC',
            cells: [pess, exp, opt].map((s) => ({ text: formatSimUnitTnd(s.adjCpc), isNa: s.adjCpc === null }))
          },
          {
            label: 'Conv. Rate Adj. (relative)',
            cells: [
              { text: pess.cvrAdjPct === null ? 'N/A' : `${formatSignedPct(pess.cvrAdjPct)} rel.`, isNa: pess.cvrAdjPct === null },
              { text: '0% (Base)', isNa: false },
              { text: opt.cvrAdjPct === null ? 'N/A' : `${formatSignedPct(opt.cvrAdjPct)} rel.`, isNa: opt.cvrAdjPct === null }
            ]
          },
          {
            label: 'Adjusted Conv. Rate',
            cells: [pess, exp, opt].map((s) => ({
              text: formatPercent(s.adjCvr),
              isNa: s.adjCvr === null,
              badge: s.cvrCapped ? 'Capped 100%' : ''
            }))
          },
          {
            label: 'Advertising Budget',
            cells: [pess, exp, opt].map((s) => ({ text: formatTND(s.budget), isNa: s.budget === null }))
          },
          {
            label: 'Avg. Rev. / Conv.',
            cells: [pess, exp, opt].map((s) => ({ text: formatTND(s.aov), isNa: s.aov === null }))
          }
        ]
      },
      {
        title: 'Projected Outcomes (Hypothetical)',
        rows: [
          {
            label: 'Est. Clicks',
            cells: [pess, exp, opt].map((s) => ({ text: formatSimCount(s.clicks), isNa: s.clicks === null }))
          },
          {
            label: 'Est. Conversions',
            cells: [pess, exp, opt].map((s) => ({ text: formatSimCount(s.conversions), isNa: s.conversions === null }))
          },
          {
            label: 'Est. Revenue',
            cells: [pess, exp, opt].map((s) => ({ text: formatTND(s.revenue), isNa: s.revenue === null }))
          },
          {
            label: 'Rev. − Ad Spend',
            cells: [pess, exp, opt].map((s) => ({
              text: formatTND(s.revMinusSpend, true),
              isNa: s.revMinusSpend === null,
              toneClass: s.revMinusSpend === null ? '' : (s.revMinusSpend > 0 ? 'sim-value-emerald' : s.revMinusSpend < 0 ? 'sim-value-negative' : '')
            }))
          },
          {
            label: 'Est. ROAS',
            cells: [pess, exp, opt].map((s) => ({ text: formatRoas(s.roas), isNa: s.roas === null }))
          },
          {
            label: 'Est. CPA',
            cells: [pess, exp, opt].map((s) => ({ text: formatUnitTnd(s.cpa), isNa: s.cpa === null }))
          }
        ]
      }
    ];

    groups.forEach((group) => {
      const gTr = document.createElement('tr');
      gTr.className = 'scen-group-row';
      const gTd = document.createElement('td');
      gTd.colSpan = 4;
      gTd.textContent = group.title;
      gTr.appendChild(gTd);
      tbody.appendChild(gTr);

      group.rows.forEach((row) => {
        const tr = document.createElement('tr');
        const labelTd = document.createElement('td');
        labelTd.textContent = row.label;
        tr.appendChild(labelTd);

        row.cells.forEach((cell) => {
          const td = document.createElement('td');
          td.className = 'num';
          if (cell.isNa) td.classList.add('cell-na');
          if (cell.toneClass) td.classList.add(cell.toneClass);
          td.textContent = cell.text;
          if (cell.badge) {
            const chip = document.createElement('span');
            chip.className = 'scen-cap-chip';
            chip.textContent = cell.badge;
            td.appendChild(chip);
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    });
  }

  function drawScenarioBarChart(canvasId, emptyId, hitKey, scenarios, options) {
    const canvas = dom[canvasId];
    const emptyEl = dom[emptyId];
    if (!canvas || !emptyEl) return;
    chartHitAreas[hitKey] = [];

    const { valueKey, formatTick, formatBarLabel, formatTooltipVal, breakEven = null } = options;
    const values = scenarios.map((s) => s[valueKey]);
    const hasAny = values.some((v) => v !== null && Number.isFinite(v));
    if (!hasAny) {
      emptyEl.hidden = false;
      canvas.style.visibility = 'hidden';
      return;
    }
    emptyEl.hidden = true;
    canvas.style.visibility = 'visible';

    const surface = prepareCanvas(canvas);
    if (!surface) return;
    const { ctx, width, height } = surface;

    const rawMax = Math.max(...values.map((v) => (v !== null && Number.isFinite(v) ? v : 0)), breakEven ?? 0, 1);
    const maxVal = niceMax(rawMax);
    const hoverIdx = chartHover[hitKey] >= 0 && chartHover[hitKey] < scenarios.length ? chartHover[hitKey] : -1;

    const pad = { top: 28, right: breakEven !== null ? 42 : 18, bottom: 36, left: 54 };
    const plotW = Math.max(40, width - pad.left - pad.right);
    const plotH = Math.max(40, height - pad.top - pad.bottom);

    drawChartGrid(ctx, pad, plotW, plotH, maxVal, formatTick, { baseLineAlpha: 0.14 });

    if (breakEven !== null && breakEven <= maxVal) {
      const beY = pad.top + plotH - (breakEven / maxVal) * plotH;
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(pad.left, beY);
      ctx.lineTo(pad.left + plotW, beY);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#fbbf24';
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('1.00x', pad.left + plotW + 5, beY);
    }

    const slotW = plotW / scenarios.length;
    const barW = Math.min(58, Math.max(24, slotW * 0.54));

    scenarios.forEach((s, idx) => {
      const val = s[valueKey];
      const slotX = pad.left + slotW * idx;
      const centerX = slotX + slotW / 2;
      const isHovered = idx === hoverIdx;

      if (isHovered) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fillRect(slotX + 4, pad.top - 4, Math.max(0, slotW - 8), plotH + 4);
      }

      ctx.save();
      ctx.globalAlpha = hoverIdx === -1 || isHovered ? 1 : 0.42;
      if (val !== null && Number.isFinite(val)) {
        const h = Math.max(val > 0 ? 3 : 0, (val / maxVal) * plotH);
        const y = pad.top + plotH - h;
        ctx.fillStyle = isHovered ? s.meta.hoverColor : s.meta.color;
        drawRoundedRectTop(ctx, centerX - barW / 2, y, barW, h, 7);

        ctx.fillStyle = isHovered ? '#ffffff' : '#dbe4df';
        ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(formatBarLabel(val), centerX, y - 6);
      } else {
        ctx.fillStyle = '#8da299';
        ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('N/A', centerX, pad.top + plotH - 6);
      }
      ctx.restore();

      ctx.fillStyle = isHovered ? '#f2f6f4' : '#a1b1aa';
      ctx.font = isHovered ? '600 11px "Segoe UI", system-ui, sans-serif' : '11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(s.meta.label, centerX, pad.top + plotH + 10);

      const detailRows = [
        ['Adjusted CPC', formatSimUnitTnd(s.adjCpc)],
        ['Adjusted CVR', s.adjCvr === null ? 'N/A' : `${formatPercent(s.adjCvr)}${s.cvrCapped ? ' (capped)' : ''}`],
        ['Est. Clicks', formatSimCount(s.clicks)],
        ['Est. Conversions', formatSimCount(s.conversions)],
        ['Est. Revenue', formatTND(s.revenue)],
        ['Rev. − Ad Spend', formatTND(s.revMinusSpend, true)],
        ['Est. ROAS', formatRoas(s.roas)]
      ].filter(([label]) => label !== options.metricLabel);

      chartHitAreas[hitKey].push({
        type: 'rect',
        index: idx,
        x: slotX,
        y: pad.top - 4,
        w: slotW,
        h: plotH + 4,
        title: `${s.meta.label} Scenario`,
        rows: [
          [options.metricLabel, val === null ? 'N/A' : formatTooltipVal(val)],
          ...detailRows
        ]
      });
    });
  }

  function renderScenarioCharts(onlyKey = null) {
    if (!lastScenarioAnalysis || state.activeView !== 'simulator') return;
    const { scenarios } = lastScenarioAnalysis;

    if (!onlyKey || onlyKey === 'scenClicks') {
      drawScenarioBarChart('chart-scen-clicks', 'empty-scen-clicks', 'scenClicks', scenarios, {
        valueKey: 'clicks',
        metricLabel: 'Est. Clicks',
        formatTick: (v) => compactFormatter.format(v),
        formatBarLabel: (v) => formatSimCount(v),
        formatTooltipVal: (v) => formatSimCount(v)
      });
    }
    if (!onlyKey || onlyKey === 'scenConversions') {
      drawScenarioBarChart('chart-scen-conversions', 'empty-scen-conversions', 'scenConversions', scenarios, {
        valueKey: 'conversions',
        metricLabel: 'Est. Conversions',
        formatTick: (v) => compactFormatter.format(v),
        formatBarLabel: (v) => formatSimCount(v),
        formatTooltipVal: (v) => formatSimCount(v)
      });
    }
    if (!onlyKey || onlyKey === 'scenRevenue') {
      drawScenarioBarChart('chart-scen-revenue', 'empty-scen-revenue', 'scenRevenue', scenarios, {
        valueKey: 'revenue',
        metricLabel: 'Est. Revenue',
        formatTick: (v) => compactFormatter.format(v),
        formatBarLabel: (v) => compactFormatter.format(v),
        formatTooltipVal: (v) => formatTND(v)
      });
    }
    if (!onlyKey || onlyKey === 'scenRoas') {
      drawScenarioBarChart('chart-scen-roas', 'empty-scen-roas', 'scenRoas', scenarios, {
        valueKey: 'roas',
        metricLabel: 'Est. ROAS',
        formatTick: (v) => `${v.toFixed(v < 10 ? 1 : 0)}x`,
        formatBarLabel: (v) => formatRoas(v),
        formatTooltipVal: (v) => formatRoas(v),
        breakEven: 1
      });
    }
  }

  function renderScenarioAnalysis() {
    if (!dom['sim-scenario-analysis'] || !simLastResult) return;
    const analysis = calculateScenarioAnalysis(simLastResult, {
      pessCpc: dom['scen-pess-cpc'].value,
      pessCvr: dom['scen-pess-cvr'].value,
      optCpc: dom['scen-opt-cpc'].value,
      optCvr: dom['scen-opt-cvr'].value
    });
    lastScenarioAnalysis = analysis;

    setScenarioError('pess-cpc', dom['scen-pess-cpc'], analysis.errors['pess-cpc']);
    setScenarioError('pess-cvr', dom['scen-pess-cvr'], analysis.errors['pess-cvr']);
    setScenarioError('opt-cpc', dom['scen-opt-cpc'], analysis.errors['opt-cpc']);
    setScenarioError('opt-cvr', dom['scen-opt-cvr'], analysis.errors['opt-cvr']);

    const [pess, exp, opt] = analysis.scenarios;
    dom['scen-pess-desc'].textContent = pess.description;
    dom['scen-exp-desc'].textContent = exp.description;
    dom['scen-opt-desc'].textContent = opt.description;

    const { budget, cpc, cvr, aov } = analysis.baseInputs;
    dom['scen-exp-pair'].textContent = cpc !== null && cvr !== null
      ? `CPC ${formatSimUnitTnd(cpc)} · CVR ${formatPercent(cvr)}`
      : 'Enter base CPC & CVR';
    dom['scen-constants-note'].textContent = budget !== null && aov !== null
      ? `Constant across all scenarios: Budget ${formatTND(budget)} · Avg. Rev./Conv. ${formatTND(aov)}.`
      : 'Advertising budget and avg. revenue per conversion remain constant across all scenarios.';

    renderScenarioTable(analysis);
    renderScenarioCharts();
  }

  function resetScenarioDefaults() {
    if (!dom['sim-scenario-analysis']) return;
    dom['scen-pess-cpc'].value = String(SCENARIO_DEFAULTS.pessCpc);
    dom['scen-pess-cvr'].value = String(SCENARIO_DEFAULTS.pessCvr);
    dom['scen-opt-cpc'].value = String(SCENARIO_DEFAULTS.optCpc);
    dom['scen-opt-cvr'].value = String(SCENARIO_DEFAULTS.optCvr);
    renderScenarioAnalysis();
  }

  /* ------------------------------------------------------------------------
     Simulation History (Isolated LocalStorage — Excluded from Dashboard)
     ------------------------------------------------------------------------ */

  function buildSimulationCopyName(originalName) {
    const suffix = ' (Copy)';
    const clean = String(originalName || 'Untitled Simulation').trim() || 'Untitled Simulation';
    const maxBase = MAX_NAME_LENGTH - suffix.length;
    const base = clean.length > maxBase ? clean.slice(0, maxBase).trimEnd() : clean;
    return `${base}${suffix}`;
  }

  function normalizeStoredSimulation(item) {
    if (!item || typeof item !== 'object' || !item.inputs || typeof item.inputs !== 'object') {
      return null;
    }
    const simCheck = calculateSimulation({
      budget: item.inputs.budget,
      cpc: item.inputs.cpc,
      cvr: item.inputs.cvr,
      aov: item.inputs.aov
    });
    const hasAllInputs = simCheck.inputs.budget !== null
      && simCheck.inputs.cpc !== null
      && simCheck.inputs.cvr !== null
      && simCheck.inputs.aov !== null;
    const hasErrors = Object.values(simCheck.errors).some(Boolean);
    if (!hasAllInputs || hasErrors) return null;

    const rawName = typeof item.name === 'string' ? item.name.trim() : '';
    const name = (rawName || 'Untitled Simulation').slice(0, MAX_NAME_LENGTH);
    const platform = typeof item.platform === 'string' ? item.platform.trim().slice(0, 40) : '';
    const createdAt = Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : Date.now();
    return {
      id: typeof item.id === 'string' && item.id ? item.id : generateId('sim'),
      name,
      platform,
      inputs: { ...simCheck.inputs },
      results: { ...simCheck.metrics },
      createdAt
    };
  }

  function loadSimulationsFromStorage() {
    return loadStorageArray(SIM_STORAGE_KEY, normalizeStoredSimulation, {
      label: 'simulation history'
    });
  }

  function saveSimulationsToStorage(list) {
    return saveStorageArray(
      SIM_STORAGE_KEY,
      list,
      'Simulation history is active in memory, but LocalStorage could not be updated.'
    );
  }

  function createSimulationRecord(rawInputs, now = Date.now()) {
    const calc = calculateSimulation(rawInputs);
    const requiredFields = ['budget', 'cpc', 'cvr', 'aov'];
    for (const key of requiredFields) {
      if (calc.errors[key]) {
        return { isValid: false, errorField: key, errorMessage: calc.errors[key], record: null };
      }
      if (calc.inputs[key] === null) {
        return { isValid: false, errorField: key, errorMessage: 'Enter all four simulation values before saving.', record: null };
      }
    }

    const rawName = stripControlChars(rawInputs.name ?? '').trim();
    const rawPlatform = stripControlChars(rawInputs.platform ?? '').trim();
    if (rawPlatform && !PLATFORM_COLOR_MAP[rawPlatform]) {
      return { isValid: false, errorField: 'platform', errorMessage: 'Select a valid platform or leave blank.', record: null };
    }
    const fallbackName = rawPlatform ? `${rawPlatform} Simulation` : 'Untitled Simulation';
    return {
      isValid: true,
      errorField: null,
      errorMessage: '',
      record: {
        id: generateId('sim'),
        name: (rawName || fallbackName).slice(0, MAX_NAME_LENGTH),
        platform: rawPlatform.slice(0, 40),
        inputs: { ...calc.inputs },
        results: { ...calc.metrics },
        createdAt: now
      }
    };
  }

  function duplicateSimulationRecord(source, now = Date.now()) {
    return {
      ...source,
      id: generateId('sim'),
      name: buildSimulationCopyName(source.name),
      inputs: { ...source.inputs },
      results: { ...source.results },
      createdAt: now
    };
  }

  function commitSimulations(nextList) {
    state.simulations = nextList;
    saveSimulationsToStorage(nextList);
    renderSimulationHistory();
  }

  let isSavingSim = false;

  function findExactDuplicateSimulation(rec) {
    const keyName = rec.name.toLowerCase();
    return state.simulations.find((s) => (
      s.name.toLowerCase() === keyName
      && s.platform === rec.platform
      && s.inputs.budget === rec.inputs.budget
      && s.inputs.cpc === rec.inputs.cpc
      && s.inputs.cvr === rec.inputs.cvr
      && s.inputs.aov === rec.inputs.aov
    )) || null;
  }

  function handleSaveSimulation() {
    if (!dom['sim-form'] || isSavingSim) return;
    const outcome = createSimulationRecord({
      name: dom['sim-name'].value,
      platform: dom['sim-platform'].value,
      budget: dom['sim-budget'].value,
      cpc: dom['sim-cpc'].value,
      cvr: dom['sim-cvr'].value,
      aov: dom['sim-aov'].value
    });

    if (!outcome.isValid) {
      const targetInput = dom[`sim-${outcome.errorField}`];
      if (targetInput && typeof targetInput.focus === 'function') targetInput.focus();
      showToast(outcome.errorMessage, { variant: 'error' });
      return;
    }

    const finalizeSave = () => {
      commitSimulations([outcome.record, ...state.simulations]);
      showToast(`Saved simulation "${outcome.record.name}".`);
    };

    isSavingSim = true;
    try {
      const existingDup = findExactDuplicateSimulation(outcome.record);
      if (existingDup) {
        openConfirmModal(
          'Save duplicate simulation?',
          `A saved simulation named "${existingDup.name}" with identical assumptions already exists. Save another copy?`,
          'Save Copy',
          finalizeSave
        );
        return;
      }
      finalizeSave();
    } finally {
      isSavingSim = false;
    }
  }

  function reopenSimulation(id) {
    const sim = state.simulations.find((item) => item.id === id);
    if (!sim || !dom['sim-form']) return;
    dom['sim-name'].value = sim.name;
    const targetPlatform = sim.platform || '';
    dom['sim-platform'].value = targetPlatform;
    const unknownPlatform = Boolean(targetPlatform) && dom['sim-platform'].value !== targetPlatform;
    if (unknownPlatform) dom['sim-platform'].value = '';
    dom['sim-budget'].value = String(sim.inputs.budget);
    dom['sim-cpc'].value = String(sim.inputs.cpc);
    dom['sim-cvr'].value = String(sim.inputs.cvr);
    dom['sim-aov'].value = String(sim.inputs.aov);
    syncAllSimSliders();
    renderSimulator({ animateCharts: true });
    const section = document.getElementById('section-simulator');
    if (section && typeof section.scrollIntoView === 'function') {
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    scheduleFocus(dom['sim-name']);
    if (unknownPlatform) {
      showToast(`Loaded "${sim.name}". Platform "${targetPlatform}" is unavailable in the dropdown.`, { variant: 'warning' });
    } else {
      showToast(`Loaded "${sim.name}" into Simulator.`);
    }
  }

  function duplicateSimulation(id) {
    const sim = state.simulations.find((item) => item.id === id);
    if (!sim) return;
    const copy = duplicateSimulationRecord(sim);
    commitSimulations([copy, ...state.simulations]);
    showToast(`Duplicated "${copy.name}".`);
  }

  function promptDeleteSimulation(id) {
    const target = state.simulations.find((item) => item.id === id);
    if (!target) return;
    openConfirmModal(
      'Delete simulation?',
      `Remove "${target.name}" from simulation history? This does not affect your real campaigns.`,
      'Delete',
      () => {
        const index = state.simulations.findIndex((item) => item.id === id);
        if (index === -1) return;
        const removed = state.simulations[index];
        const removedIndex = index;
        commitSimulations(state.simulations.filter((item) => item.id !== id));
        let undone = false;
        showToast(`Deleted "${removed.name}".`, {
          undoLabel: 'Undo',
          onUndo: () => {
            if (undone || state.simulations.some((item) => item.id === removed.id)) return;
            undone = true;
            const restored = state.simulations.slice();
            restored.splice(Math.min(removedIndex, restored.length), 0, removed);
            commitSimulations(restored);
            showToast(`Restored "${removed.name}".`);
          }
        });
      }
    );
  }

  function updateSimHistoryScrollHint() {
    const wrapEl = dom['sim-history-table-wrap'];
    const hintEl = dom['sim-history-scroll-hint'];
    if (!wrapEl || !hintEl || wrapEl.hidden) {
      if (hintEl) hintEl.hidden = true;
      return;
    }
    hintEl.hidden = !(wrapEl.scrollWidth > wrapEl.clientWidth + 4);
  }

  function renderSimulationHistory() {
    const countEl = dom['sim-history-count'];
    const wrapEl = dom['sim-history-table-wrap'];
    const emptyEl = dom['sim-history-empty'];
    const tbody = dom['sim-history-tbody'];
    if (!tbody || !wrapEl || !emptyEl) return;

    const count = state.simulations.length;
    if (countEl) countEl.textContent = `${count} saved`;
    if (dom['sim-history-export-csv-btn']) {
      dom['sim-history-export-csv-btn'].disabled = count === 0;
      dom['sim-history-export-csv-btn'].title = count === 0
        ? 'No saved simulations to export'
        : `Export ${count} hypothetical simulations to CSV`;
    }

    tbody.replaceChildren();
    if (count === 0) {
      wrapEl.hidden = true;
      if (dom['sim-history-scroll-hint']) dom['sim-history-scroll-hint'].hidden = true;
      emptyEl.hidden = false;
      return;
    }

    wrapEl.hidden = false;
    emptyEl.hidden = true;

    state.simulations.forEach((sim) => {
      const tr = document.createElement('tr');
      const r = sim.results;
      const inp = sim.inputs;

      const titleTd = document.createElement('td');
      const titleBox = document.createElement('div');
      titleBox.className = 'sim-history-title-cell';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'sim-history-name';
      nameSpan.textContent = sim.name;
      nameSpan.title = sim.name;
      const platSpan = document.createElement('span');
      platSpan.className = 'sim-history-platform';
      platSpan.textContent = sim.platform || 'No platform specified';
      titleBox.append(nameSpan, platSpan);
      titleTd.appendChild(titleBox);
      tr.appendChild(titleTd);

      const dateTd = document.createElement('td');
      dateTd.className = 'sim-history-date';
      dateTd.textContent = new Date(sim.createdAt).toLocaleDateString('en-US', {
        year: 'numeric', month: 'short', day: 'numeric'
      });
      tr.appendChild(dateTd);

      tr.appendChild(createNumericCell(formatAmount(inp.budget), false));
      tr.appendChild(createNumericCell(formatSimUnitTnd(inp.cpc).replace(` ${CURRENCY}`, ''), false));
      tr.appendChild(createNumericCell(formatPercent(inp.cvr), false));
      tr.appendChild(createNumericCell(formatAmount(inp.aov), false));
      tr.appendChild(createNumericCell(formatSimCount(r.clicks), r.clicks === null));
      tr.appendChild(createNumericCell(formatSimCount(r.conversions), r.conversions === null));
      tr.appendChild(createNumericCell(formatAmount(r.revenue), r.revenue === null));

      const diffTd = createNumericCell(
        r.revMinusSpend === null ? 'N/A' : formatTND(r.revMinusSpend, true).replace(` ${CURRENCY}`, ''),
        r.revMinusSpend === null
      );
      if (r.revMinusSpend !== null && r.revMinusSpend > 0) diffTd.classList.add('sim-value-emerald');
      else if (r.revMinusSpend !== null && r.revMinusSpend < 0) diffTd.classList.add('sim-value-negative');
      tr.appendChild(diffTd);

      const roasTd = document.createElement('td');
      roasTd.className = 'num';
      const tone = getRoasTone(r.roas);
      const badge = document.createElement('span');
      badge.className = `status-badge ${tone.className}`;
      badge.textContent = formatRoas(r.roas);
      roasTd.appendChild(badge);
      tr.appendChild(roasTd);

      tr.appendChild(createNumericCell(formatUnitAmount(r.cpa), r.cpa === null));

      const actTd = document.createElement('td');
      actTd.className = 'actions-col';
      const actWrap = document.createElement('div');
      actWrap.className = 'sim-history-actions';
      actWrap.append(
        createActionButton(
          'Open',
          'btn-table-open',
          ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'],
          null,
          { action: 'open-sim', id: sim.id }
        ),
        createActionButton(
          'Duplicate',
          'btn-table-dup',
          ['M9 9h11v11H9z', 'M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1'],
          null,
          { action: 'dup-sim', id: sim.id }
        ),
        createActionButton(
          'Delete',
          'btn-table-delete',
          ['M3 6h18', 'M8 6V4h8v2', 'm6 6 1 14h10l1-14'],
          null,
          { action: 'delete-sim', id: sim.id }
        )
      );
      actTd.appendChild(actWrap);
      tr.appendChild(actTd);

      tbody.appendChild(tr);
    });
    updateSimHistoryScrollHint();
  }

  function resetSimulator() {
    if (!dom['sim-form']) return;
    dom['sim-name'].value = '';
    dom['sim-platform'].value = '';
    dom['sim-budget'].value = '';
    dom['sim-cpc'].value = '';
    dom['sim-cvr'].value = '';
    dom['sim-aov'].value = '';
    syncAllSimSliders();
    resetChartHover();
    renderSimulator({ animateCharts: false });
    dom['sim-name'].focus();
  }

  function renderAll() {
    const visible = getFilteredCampaigns();
    const view = state.activeView;
    const needSorted = view === 'overview' || view === 'analytics' || view === 'campaigns';
    const sorted = needSorted ? sortCampaigns(visible) : [];

    if (dom['nav-campaign-count']) dom['nav-campaign-count'].textContent = String(state.campaigns.length);
    if (dom['storage-meta']) {
      const noun = state.campaigns.length === 1 ? 'campaign' : 'campaigns';
      dom['storage-meta'].textContent = `${state.campaigns.length} ${noun} · ${CURRENCY}`;
    }
    if (dom['ab-count-badge']) dom['ab-count-badge'].textContent = String(state.abExperiments.length);
    updateExportControls(visible);

    if (view === 'overview' || view === 'analytics' || view === 'campaigns') {
      renderFilterStatus(visible);
    }
    if (view === 'overview' || view === 'analytics') {
      renderSummaryAndKPIs(visible);
      renderCharts(visible, sorted);
    }
    if (view === 'overview') {
      renderTopCampaigns(visible);
    }
    if (view === 'overview' || view === 'campaigns') {
      renderTable(visible, sorted);
    }
    if (view === 'compare') {
      renderCompare();
    }
    if (view === 'simulator') {
      if (!simLastResult) renderSimulator({ animateCharts: false });
      else {
        renderSimulatorCharts({ animate: false });
        renderScenarioCharts();
      }
      updateSimHistoryScrollHint();
    }
  }

  function bindEvents() {
    document.querySelectorAll('.nav-item[data-view-target]').forEach((btn) => {
      btn.addEventListener('click', () => setView(btn.dataset.viewTarget));
    });

    dom['sidebar-open-btn'].addEventListener('click', openSidebar);
    dom['sidebar-close-btn'].addEventListener('click', () => closeSidebar(true));
    dom['sidebar-backdrop'].addEventListener('click', () => closeSidebar(true));

    if (dom['campaigns-tbody']) {
      dom['campaigns-tbody'].addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action][data-id]');
        if (!btn) return;
        const { action, id } = btn.dataset;
        if (action === 'edit-campaign') startEditCampaign(id);
        else if (action === 'delete-campaign') promptDeleteCampaign(id);
      });
    }

    if (dom['sim-history-tbody']) {
      dom['sim-history-tbody'].addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action][data-id]');
        if (!btn) return;
        const { action, id } = btn.dataset;
        if (action === 'open-sim') reopenSimulation(id);
        else if (action === 'dup-sim') duplicateSimulation(id);
        else if (action === 'delete-sim') promptDeleteSimulation(id);
      });
    }

    if (dom['platform-share-legend']) {
      const legendEl = dom['platform-share-legend'];
      const handleLegendActivate = (e) => {
        const item = e.target.closest('.donut-legend-item[data-donut-idx]');
        if (!item || lastDonutGroups.length === 0) return;
        const idx = Number(item.dataset.donutIdx);
        if (!Number.isInteger(idx) || idx === chartHover.platformShare) return;
        chartHover.platformShare = idx;
        drawPlatformShareCanvas(lastDonutGroups, lastDonutTotalSpend);
        syncDonutLegend(idx);
      };
      const handleLegendDeactivate = (e) => {
        const item = e.target.closest('.donut-legend-item[data-donut-idx]');
        if (!item || lastDonutGroups.length === 0) return;
        if (chartHover.platformShare === -1) return;
        chartHover.platformShare = -1;
        drawPlatformShareCanvas(lastDonutGroups, lastDonutTotalSpend);
        syncDonutLegend(-1);
      };
      legendEl.addEventListener('mouseover', handleLegendActivate);
      legendEl.addEventListener('mouseleave', handleLegendDeactivate);
      legendEl.addEventListener('focusin', handleLegendActivate);
      legendEl.addEventListener('focusout', handleLegendDeactivate);
    }

    dom['platform-filter'].addEventListener('change', (e) => {
      resetChartHover();
      state.platformFilter = e.target.value;
      renderAll();
    });

    dom['search-input'].addEventListener('input', (e) => {
      resetChartHover();
      state.searchQuery = e.target.value;
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        renderAll();
      }, 120);
    });

    dom['sort-select'].addEventListener('change', (e) => {
      resetChartHover();
      state.sortBy = e.target.value;
      const visible = getFilteredCampaigns();
      const sorted = sortCampaigns(visible);
      if (state.activeView === 'overview' || state.activeView === 'campaigns') {
        renderTable(visible, sorted);
      }
      if (state.activeView === 'overview' || state.activeView === 'analytics') {
        renderCharts(visible, sorted);
      }
    });

    const openNewCampaignForm = () => {
      resetFormMode();
      if (state.activeView !== 'overview' && state.activeView !== 'form') {
        setView('form');
      } else {
        dom['section-form'].scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      scheduleFocus(dom['input-name']);
    };

    dom['new-campaign-btn'].addEventListener('click', openNewCampaignForm);
    dom['empty-add-btn'].addEventListener('click', openNewCampaignForm);
    dom['empty-reset-btn'].addEventListener('click', promptResetSamples);
    dom['empty-clear-filter-btn'].addEventListener('click', clearAllFilters);
    if (dom['filter-reset-btn']) {
      dom['filter-reset-btn'].addEventListener('click', clearAllFilters);
    }

    dom['compare-select-a'].addEventListener('change', (e) => {
      const nextId = e.target.value;
      if (nextId === state.compareIdB) {
        e.target.value = state.compareIdA || '';
        showCompareWarning('Please choose two different campaigns to compare.');
        return;
      }
      state.compareIdA = nextId;
      showCompareWarning('');
      renderCompare();
    });

    dom['compare-select-b'].addEventListener('change', (e) => {
      const nextId = e.target.value;
      if (nextId === state.compareIdA) {
        e.target.value = state.compareIdB || '';
        showCompareWarning('Please choose two different campaigns to compare.');
        return;
      }
      state.compareIdB = nextId;
      showCompareWarning('');
      renderCompare();
    });

    dom['compare-swap-btn'].addEventListener('click', () => {
      if (!state.compareIdA || !state.compareIdB) return;
      const temp = state.compareIdA;
      state.compareIdA = state.compareIdB;
      state.compareIdB = temp;
      showCompareWarning('');
      renderCompare();
    });

    if (dom['compare-objective-select']) {
      dom['compare-objective-select'].addEventListener('change', (e) => {
        state.compareObjective = e.target.value;
        renderCompare();
      });
    }

    dom['compare-add-btn'].addEventListener('click', () => {
      resetFormMode();
      setView('form');
      scheduleFocus(dom['input-name']);
    });

    dom['compare-reset-btn'].addEventListener('click', promptResetSamples);

    const compareTabs = Array.from(document.querySelectorAll('[data-compare-mode]'));
    compareTabs.forEach((btn, idx) => {
      btn.addEventListener('click', () => setCompareMode(btn.dataset.compareMode));
      btn.addEventListener('keydown', (e) => {
        let nextIdx = -1;
        if (e.key === 'ArrowRight') nextIdx = (idx + 1) % compareTabs.length;
        else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + compareTabs.length) % compareTabs.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = compareTabs.length - 1;
        if (nextIdx >= 0) {
          e.preventDefault();
          setCompareMode(compareTabs[nextIdx].dataset.compareMode);
          compareTabs[nextIdx].focus();
        }
      });
    });

    dom['ab-form'].addEventListener('submit', handleAbFormSubmit);
    dom['ab-reset-btn'].addEventListener('click', () => {
      clearAbErrors();
      dom['ab-name'].value = '';
      dom['ab-hypothesis'].value = '';
      dom['ab-variable'].value = 'Headline';
      dom['ab-kpi'].value = 'ctr';
      updateAbPreview();
      dom['ab-name'].focus();
    });
    dom['ab-kpi'].addEventListener('change', updateAbPreview);
    dom['ab-select-a'].addEventListener('change', (e) => {
      if (e.target.value === state.abSelectBId) {
        e.target.value = state.abSelectAId || '';
        showAbErrors({ campaignAId: 'Choose a different campaign from B.' });
        return;
      }
      clearAbErrors();
      state.abSelectAId = e.target.value;
      renderAbMode();
    });
    dom['ab-select-b'].addEventListener('change', (e) => {
      if (e.target.value === state.abSelectAId) {
        e.target.value = state.abSelectBId || '';
        showAbErrors({ campaignBId: 'Choose a different campaign from A.' });
        return;
      }
      clearAbErrors();
      state.abSelectBId = e.target.value;
      renderAbMode();
    });

    document.querySelectorAll('.segment-btn[data-group-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.chartGroupMode = btn.dataset.groupMode;
        document.querySelectorAll('.segment-btn[data-group-mode]').forEach((other) => {
          const isActive = other === btn;
          other.classList.toggle('active', isActive);
          other.setAttribute('aria-pressed', String(isActive));
        });
        chartHover.spendRevenue = -1;
        drawSpendRevenueChart(sortCampaigns(getFilteredCampaigns()));
      });
    });

    dom['export-csv-btn'].addEventListener('click', () => exportCsv());
    if (dom['table-export-scope']) {
      dom['table-export-scope'].addEventListener('change', (e) => {
        state.exportScope = e.target.value === 'filtered' ? 'filtered' : 'all';
        updateExportControls(getFilteredCampaigns());
      });
    }
    if (dom['table-export-csv-btn']) {
      dom['table-export-csv-btn'].addEventListener('click', () => exportCsv());
    }
    if (dom['compare-export-csv-btn']) {
      dom['compare-export-csv-btn'].addEventListener('click', exportComparisonCsv);
    }
    if (dom['ab-export-csv-btn']) {
      dom['ab-export-csv-btn'].addEventListener('click', exportAbExperimentsCsv);
    }
    if (dom['sim-history-export-csv-btn']) {
      dom['sim-history-export-csv-btn'].addEventListener('click', exportSimulationHistoryCsv);
    }
    if (dom['import-csv-btn']) dom['import-csv-btn'].addEventListener('click', openImportModal);
    if (dom['table-import-csv-btn']) dom['table-import-csv-btn'].addEventListener('click', openImportModal);
    if (dom['import-close-btn']) dom['import-close-btn'].addEventListener('click', closeImportModal);
    if (dom['import-cancel-btn']) dom['import-cancel-btn'].addEventListener('click', closeImportModal);
    if (dom['import-confirm-btn']) dom['import-confirm-btn'].addEventListener('click', handleConfirmImport);
    if (dom['import-include-duplicates']) {
      dom['import-include-duplicates'].addEventListener('change', updateImportActionSummary);
    }
    if (dom['import-browse-btn'] && dom['import-file-input']) {
      dom['import-browse-btn'].addEventListener('click', () => dom['import-file-input'].click());
      dom['import-file-input'].addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) handleImportFile(file);
      });
    }
    if (dom['import-template-btn']) {
      dom['import-template-btn'].addEventListener('click', downloadCsvTemplate);
    }
    if (dom['import-csv-modal']) {
      dom['import-csv-modal'].addEventListener('click', (e) => {
        if (e.target === dom['import-csv-modal']) closeImportModal();
      });
    }
    if (dom['import-dropzone']) {
      const dz = dom['import-dropzone'];
      ['dragenter', 'dragover'].forEach((evtName) => {
        dz.addEventListener(evtName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          dz.classList.add('is-dragover');
        });
      });
      ['dragleave', 'dragend'].forEach((evtName) => {
        dz.addEventListener(evtName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          dz.classList.remove('is-dragover');
        });
      });
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dz.classList.remove('is-dragover');
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) handleImportFile(file);
      });
    }
    dom['reset-samples-btn'].addEventListener('click', promptResetSamples);
    dom['clear-all-btn'].addEventListener('click', promptClearAll);
    dom['storage-warning-close'].addEventListener('click', () => {
      dom.storageWarning.hidden = true;
    });

    dom['campaign-form'].addEventListener('submit', handleFormSubmit);
    dom['cancel-edit-btn'].addEventListener('click', () => {
      resetFormMode();
      renderTable(getFilteredCampaigns());
    });
    dom['clear-form-btn'].addEventListener('click', () => {
      resetFormMode();
      renderTable(getFilteredCampaigns());
      dom['input-name'].focus();
    });

    ['input-spend', 'input-revenue', 'input-impressions', 'input-clicks', 'input-conversions'].forEach((id) => {
      dom[id].addEventListener('input', updateLivePreview);
    });

    if (dom['sim-form']) {
      dom['sim-form'].addEventListener('submit', (e) => e.preventDefault());
      ['sim-name', 'sim-platform'].forEach((id) => {
        dom[id].addEventListener('input', () => renderSimulator({ animateCharts: false }));
        dom[id].addEventListener('change', () => renderSimulator({ animateCharts: false }));
      });
      Object.keys(SIM_SLIDER_CONFIG).forEach((key) => {
        const cfg = SIM_SLIDER_CONFIG[key];
        const numEl = dom[cfg.inputId];
        const rangeEl = dom[cfg.rangeId];
        if (numEl) {
          numEl.addEventListener('input', () => {
            syncSimSlider(key, numEl.value);
            renderSimulator({ animateCharts: true });
          });
          numEl.addEventListener('change', () => {
            syncSimSlider(key, numEl.value);
            renderSimulator({ animateCharts: true });
          });
        }
        if (rangeEl) {
          rangeEl.addEventListener('input', () => {
            if (numEl) numEl.value = rangeEl.value;
            syncSimSlider(key, rangeEl.value);
            renderSimulator({ animateCharts: false });
          });
        }
      });
      dom['sim-reset-btn'].addEventListener('click', resetSimulator);
      if (dom['sim-save-btn']) {
        dom['sim-save-btn'].addEventListener('click', handleSaveSimulation);
      }
    }

    if (dom['sim-scenario-analysis']) {
      ['scen-pess-cpc', 'scen-pess-cvr', 'scen-opt-cpc', 'scen-opt-cvr'].forEach((id) => {
        dom[id].addEventListener('input', renderScenarioAnalysis);
        dom[id].addEventListener('change', renderScenarioAnalysis);
      });
      dom['scen-reset-btn'].addEventListener('click', resetScenarioDefaults);
    }

    dom['confirm-cancel-btn'].addEventListener('click', closeConfirmModal);
    dom['confirm-accept-btn'].addEventListener('click', () => {
      const cb = state.confirmCallback;
      closeConfirmModal();
      if (typeof cb === 'function') cb();
    });
    dom['confirm-modal'].addEventListener('click', (e) => {
      if (e.target === dom['confirm-modal']) closeConfirmModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        if (!dom['confirm-modal'].hidden) trapModalFocus(e, dom['confirm-modal']);
        else if (dom['import-csv-modal'] && !dom['import-csv-modal'].hidden) trapModalFocus(e, dom['import-csv-modal']);
        return;
      }
      if (e.key === 'Escape') {
        if (!dom['confirm-modal'].hidden) closeConfirmModal();
        else if (dom['import-csv-modal'] && !dom['import-csv-modal'].hidden) closeImportModal();
        else if (dom.sidebar.classList.contains('open')) closeSidebar(true);
      }
    });

    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY) {
        state.campaigns = loadCampaignsFromStorage();
        if (state.editingId && !state.campaigns.some((c) => c.id === state.editingId)) {
          resetFormMode();
        }
        renderAll();
        showToast('Campaigns updated from another open tab.', { variant: 'warning' });
      } else if (e.key === AB_STORAGE_KEY) {
        state.abExperiments = loadExperimentsFromStorage();
        if (dom['ab-count-badge']) dom['ab-count-badge'].textContent = String(state.abExperiments.length);
        if (state.activeView === 'compare' && state.compareMode === 'ab') renderAbMode();
        showToast('A/B experiments updated from another open tab.', { variant: 'warning' });
      } else if (e.key === SIM_STORAGE_KEY) {
        state.simulations = loadSimulationsFromStorage();
        renderSimulationHistory();
        showToast('Simulation history updated from another open tab.', { variant: 'warning' });
      }
    });

    bindChartTooltip('chart-spend-revenue', 'spendRevenue');
    bindChartTooltip('chart-roas', 'roas');
    bindChartTooltip('chart-platform-share', 'platformShare');
    bindChartTooltip('chart-efficiency', 'efficiency');
    bindChartTooltip('chart-cmp-spend-rev', 'cmpSpendRev');
    bindChartTooltip('chart-cmp-rates', 'cmpRates');
    bindChartTooltip('chart-cmp-costs', 'cmpCosts');
    bindChartTooltip('chart-cmp-roas', 'cmpRoas');
    bindChartTooltip('chart-sim-spend-rev', 'simSpendRev');
    bindChartTooltip('chart-sim-revenue-curve', 'simCurve');
    bindChartTooltip('chart-sim-funnel', 'simFunnel');
    bindChartTooltip('chart-scen-clicks', 'scenClicks');
    bindChartTooltip('chart-scen-conversions', 'scenConversions');
    bindChartTooltip('chart-scen-revenue', 'scenRevenue');
    bindChartTooltip('chart-scen-roas', 'scenRoas');

    const redrawAllVisibleCharts = () => {
      renderCharts(getFilteredCampaigns());
      renderCompareChartsByKey(null);
      renderSimulatorCharts({ animate: false });
      renderScenarioCharts();
      updateSimHistoryScrollHint();
    };

    if (typeof ResizeObserver === 'function') {
      let observerRaf = null;
      const chartObserver = new ResizeObserver((entries) => {
        let shouldRedraw = false;
        let checkHistoryHint = false;
        entries.forEach((entry) => {
          const target = entry.target;
          const w = Math.round(entry.contentRect.width);
          const h = Math.round(entry.contentRect.height);
          if (target === dom['sim-history-table-wrap']) {
            if (w >= 10) checkHistoryHint = true;
            return;
          }
          if (w < 10 || h < 10) return;
          const prev = lastCanvasSizes.get(target);
          if (!prev || prev.w !== w || prev.h !== h) {
            lastCanvasSizes.set(target, { w, h });
            shouldRedraw = true;
          }
        });
        if (!shouldRedraw && !checkHistoryHint) return;
        if (observerRaf !== null) return;
        observerRaf = typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame(() => {
              observerRaf = null;
              if (shouldRedraw) redrawAllVisibleCharts();
              else updateSimHistoryScrollHint();
            })
          : null;
        if (observerRaf === null) {
          if (shouldRedraw) redrawAllVisibleCharts();
          else updateSimHistoryScrollHint();
        }
      });
      document.querySelectorAll('.chart-canvas-wrap').forEach((wrap) => {
        chartObserver.observe(wrap);
      });
      if (dom['sim-history-table-wrap']) chartObserver.observe(dom['sim-history-table-wrap']);
    } else {
      let resizeTimer = null;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(redrawAllVisibleCharts, 60);
      });
    }
  }

  function init() {
    cacheDom();
    populatePlatformSelects();
    state.campaigns = loadCampaignsFromStorage();
    state.abExperiments = loadExperimentsFromStorage();
    state.simulations = loadSimulationsFromStorage();
    bindEvents();
    updateLivePreview();
    syncAllSimSliders();
    renderSimulationHistory();
    dom['main-content'].classList.add('view-enter');
    renderAll();
  }

  init();
})();
