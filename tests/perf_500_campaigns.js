const path = require('path');
const fs = require('fs');
const vm = require('vm');
const { performance } = require('perf_hooks');

function lum(h) {
  const rgb = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function cr(a, b) {
  const la = lum(a);
  const lb = lum(b);
  return ((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)).toFixed(2);
}

console.log('--- CONTRAST CHECK ---');
for (const [label, fg, bg] of [
  ['old muted #768880 vs surface #0e1513', '#768880', '#0e1513'],
  ['old muted #768880 vs elevated #141d1a', '#768880', '#141d1a'],
  ['old muted #768880 vs hover #192420', '#768880', '#192420'],
  ['new muted #8da299 vs surface #0e1513', '#8da299', '#0e1513'],
  ['new muted #8da299 vs elevated #141d1a', '#8da299', '#141d1a'],
  ['new muted #8da299 vs hover #192420', '#8da299', '#192420'],
  ['secondary #a1b1aa vs elevated #141d1a', '#a1b1aa', '#141d1a'],
  ['secondary #b0bfb8 vs elevated #141d1a', '#b0bfb8', '#141d1a']
]) {
  console.log(`  ${label}: ${cr(fg, bg)}:1`);
}

// --- 500-CAMPAIGN ISOLATED PERFORMANCE BENCHMARK ---
const src = fs.readFileSync(path.resolve(__dirname, '..', 'script.js'), 'utf8');
const exposed = src.replace(
  'init();\n})();',
  `globalThis.__P = {
    state, calculateKPIs, calculateTotals, getFilteredCampaigns, sortCampaigns,
    getTopCampaignsByRoas, renderAll, renderTable, renderSummaryAndKPIs,
    renderTopCampaigns, buildCampaignsCsv, analyzeCsvImport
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
  console, Math, Date, Intl, Number, String, Array, Object, Map, Set, WeakMap, JSON, Error,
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
    createElement: (t) => makeEl(t),
    createDocumentFragment: () => makeEl('frag'),
    createTextNode: (t) => ({ textContent: t }),
    querySelectorAll: () => [], addEventListener() {}
  }
};
vm.runInNewContext(exposed, sandbox);
const P = sandbox.__P;

const platforms = ['Instagram Ads', 'Facebook Ads', 'Meta Ads', 'TikTok Ads', 'YouTube Ads', 'Google Ads', 'LinkedIn Ads', 'X Ads', 'Other'];
const campaigns500 = Array.from({ length: 500 }, (_, i) => {
  const spend = 100 + ((i * 73) % 4900);
  const impressions = 5000 + ((i * 1973) % 245000);
  const clicks = Math.min(impressions, Math.max(10, Math.floor(impressions * (0.01 + (i % 5) * 0.01))));
  const conversions = Math.min(clicks, Math.max(0, Math.floor(clicks * (0.005 + (i % 6) * 0.008))));
  const revenue = Math.round(conversions * (30 + (i % 90)) * 100) / 100;
  return {
    id: `perf-${i}`,
    name: `Campaign ${i + 1} ${['Launch', 'Promo', 'Retarget', 'Brand', 'Flash'][i % 5]}`,
    platform: platforms[i % platforms.length],
    spend,
    impressions,
    clicks,
    conversions,
    revenue,
    createdAt: Date.now() - i * 1000
  };
});

P.state.campaigns = campaigns500;
P.state.activeView = 'overview';

function bench(label, fn, runs = 10) {
  const t0 = performance.now();
  let last;
  for (let i = 0; i < runs; i += 1) last = fn(i);
  const avg = (performance.now() - t0) / runs;
  console.log(`  ${label}: ${avg.toFixed(2)} ms/op (avg of ${runs})`);
  return last;
}

console.log('\n--- 500-CAMPAIGN BENCHMARK (isolated Node VM, 0 localStorage writes) ---');
bench('calculateTotals(500)', () => P.calculateTotals(campaigns500), 50);
bench('getFilteredCampaigns (all)', () => P.getFilteredCampaigns(), 50);
bench('getFilteredCampaigns (search "promo")', () => {
  P.state.searchQuery = 'promo';
  return P.getFilteredCampaigns();
}, 50);
P.state.searchQuery = '';
P.state.platformFilter = 'Facebook';
bench('getFilteredCampaigns (platform=Facebook)', () => P.getFilteredCampaigns(), 50);
P.state.platformFilter = 'all';
P.state.sortBy = 'roas-desc';
bench('sortCampaigns(500, roas-desc)', () => P.sortCampaigns(campaigns500), 30);
bench('getTopCampaignsByRoas(500, 3)', () => P.getTopCampaignsByRoas(campaigns500, 3), 30);
bench('renderAll(500, overview)', () => P.renderAll(), 15);
const csvOut = bench('buildCampaignsCsv(500)', () => P.buildCampaignsCsv(campaigns500), 10);
bench('analyzeCsvImport(500 rows)', () => P.analyzeCsvImport(csvOut.csv, []), 5);

// Verify zero writes to localStorage
console.log('  localStorage keys written during benchmark:', storageMap.size);
console.log('  CSV size (500 rows):', csvOut.csv.length, 'bytes,', csvOut.rowCount, 'rows');
