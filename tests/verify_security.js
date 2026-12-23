const path = require('path');
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const src = fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8');

let passed = 0;
let failed = 0;

function check(label, fn) {
  try {
    fn();
    passed += 1;
    console.log(`[PASS] ${label}`);
  } catch (err) {
    failed += 1;
    console.error(`[FAIL] ${label}: ${err.message}`);
  }
}

// ---------- Static Security Checks ----------
check('CSP meta tag present with strict local directives', () => {
  const m = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
  assert.ok(m, 'Missing CSP meta tag');
  const csp = m[1];
  for (const part of [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "connect-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'"
  ]) {
    assert.ok(csp.includes(part), `CSP missing directive: ${part}`);
  }
});

check('Zero unsafe DOM/JS sinks in script.js', () => {
  for (const pattern of [
    /\.innerHTML\s*=/,
    /\.outerHTML\s*=/,
    /insertAdjacentHTML\s*\(/,
    /document\.write\s*\(/,
    /\beval\s*\(/,
    /new\s+Function\s*\(/
  ]) {
    assert.strictEqual(pattern.test(src), false, `Found forbidden sink matching ${pattern}`);
  }
});

check('Zero inline event handlers (on*=) in index.html', () => {
  const hits = html.match(/\son[a-z]+\s*=/gi) || [];
  assert.deepStrictEqual(hits, [], `Found inline handlers: ${hits.join(', ')}`);
});

// ---------- VM Harness (isolated fictional storage) ----------
function createHarness({ storageImpl } = {}) {
  const storageMap = new Map();
  const elements = new Map();
  const toasts = [];
  let createdBlob = null;

  function makeEl(id) {
    const listeners = new Map();
    const el = {
      id,
      tagName: String(id).toUpperCase(),
      value: '',
      checked: false,
      textContent: '',
      className: '',
      hidden: false,
      disabled: false,
      dataset: {},
      style: { setProperty() {} },
      attributes: new Map(),
      children: [],
      classList: {
        set: new Set(),
        add(...cs) { cs.forEach((c) => this.set.add(c)); },
        remove(...cs) { cs.forEach((c) => this.set.delete(c)); },
        toggle(c, force) {
          if (force === undefined) this.set.has(c) ? this.set.delete(c) : this.set.add(c);
          else if (force) this.set.add(c);
          else this.set.delete(c);
        },
        contains(c) { return this.set.has(c); }
      },
      appendChild(child) {
        this.children.push(child);
        if (id === 'toast-container') toasts.push(child);
        return child;
      },
      append(...kids) { kids.forEach((k) => this.appendChild(k)); },
      replaceChildren(...kids) { this.children = [...kids]; },
      addEventListener(evt, fn) {
        if (!listeners.has(evt)) listeners.set(evt, []);
        listeners.get(evt).push(fn);
      },
      dispatch(evt, arg = {}) {
        (listeners.get(evt) || []).forEach((fn) => fn(arg));
      },
      setAttribute(k, v) { this.attributes.set(k, v); },
      getAttribute(k) { return this.attributes.get(k); },
      removeAttribute(k) { this.attributes.delete(k); },
      remove() { this.removed = true; },
      focus() { sandbox.document.activeElement = el; },
      scrollIntoView() {},
      reset() {},
      click() {},
      contains(other) { return this.children.includes(other); },
      querySelector() { return makeEl('q'); },
      querySelectorAll() { return []; },
      closest(sel) { return sel === '.table-scroll' ? makeEl('table-wrap') : null; },
      getBoundingClientRect() { return { width: 400, height: 260, left: 0, top: 0 }; },
      parentElement: { getBoundingClientRect() { return { width: 400, height: 260 }; } },
      getContext() {
        return {
          setTransform() {}, clearRect() {}, beginPath() {}, closePath() {},
          moveTo() {}, lineTo() {}, arc() {}, rect() {}, roundRect() {},
          fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, fillText() {},
          save() {}, restore() {}, setLineDash() {}, quadraticCurveTo() {},
          measureText(t) { return { width: String(t).length * 7 }; },
          createLinearGradient() { return { addColorStop() {} }; }
        };
      }
    };
    return el;
  }

  const defaultStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k)
  };

  let lastFileReader = null;
  class MockFileReader {
    constructor() {
      this.onload = null;
      this.onerror = null;
      this.result = null;
      lastFileReader = this;
    }
    readAsArrayBuffer(file) {
      this.result = file._buffer;
      if (this.onload) this.onload();
    }
  }

  const exposed = src.replace(
    'init();\n})();',
    `globalThis.__SEC = {
      state, dom, MAX_MONETARY_VALUE, MAX_COUNT_VALUE,
      stripControlChars, csvCell, stripCsvFormulaGuard,
      validateCampaignInput, normalizeStoredCampaign,
      validateAbExperimentInput, normalizeStoredExperiment,
      calculateSimulation, parseScenarioAdj,
      createSimulationRecord, normalizeStoredSimulation,
      analyzeCsvImport, executeCsvImport, handleImportFile, handleConfirmImport,
      loadStorageArray, saveStorageArray, classifyStorageError,
      handleFormSubmit, handleAbFormSubmit, handleSaveSimulation,
      promptDeleteCampaign, promptClearAll, promptResetSamples,
      promptDeleteExperiment, promptDeleteSimulation, closeConfirmModal,
      renderAll, renderTable, renderAbMode, renderCompare, renderTopCampaigns, renderSimulationHistory,
      createSampleCampaigns, buildCampaignsCsv,
      setPendingImport(a) { pendingCsvImport = a; },
      getPendingImport() { return pendingCsvImport; }
    };
    init();
  })();`
  );

  const sandbox = {
    console, Math, Date, Intl, Number, String, Array, Object, Map, Set, JSON, Error, RegExp,
    Uint8Array, ArrayBuffer, TextDecoder,
    FileReader: MockFileReader,
    Blob: class Blob { constructor(p) { this.p = p; createdBlob = p; } },
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL() {} },
    setTimeout: () => 1,
    clearTimeout() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    window: {
      devicePixelRatio: 1, innerWidth: 1440, innerHeight: 900, scrollTo() {},
      addEventListener() {},
      localStorage: storageImpl || defaultStorage
    },
    document: {
      activeElement: null,
      body: makeEl('body'),
      documentElement: makeEl('html'),
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, makeEl(id));
        return elements.get(id);
      },
      createElement: (tag) => makeEl(tag),
      createDocumentFragment: () => makeEl('frag'),
      createTextNode: (t) => ({ textContent: t }),
      querySelectorAll: () => [],
      addEventListener() {}
    }
  };

  vm.runInNewContext(exposed, sandbox);
  return {
    S: sandbox.__SEC,
    storageMap,
    elements,
    toasts,
    getLastFileReader: () => lastFileReader,
    getCreatedBlob: () => createdBlob
  };
}

function collectText(node, out = []) {
  if (!node) return out;
  if (typeof node.textContent === 'string' && node.textContent) out.push(node.textContent);
  if (Array.isArray(node.children)) node.children.forEach((c) => collectText(c, out));
  return out;
}

const h = createHarness();
const { S, elements, toasts } = h;

// ---------- 1 & 2. Form Validation & Negative/Invalid/Overflow Numbers ----------
check('Campaign validation rejects negative, hex, sci-notation, overflow, funnel errors, invalid platform', () => {
  const base = { name: 'Valid Test', platform: 'Instagram Ads', spend: '100', revenue: '300', impressions: '1000', clicks: '50', conversions: '5' };
  assert.strictEqual(S.validateCampaignInput(base).isValid, true);
  assert.strictEqual(S.validateCampaignInput({ ...base, name: 'A' }).isValid, false);
  assert.strictEqual(S.validateCampaignInput({ ...base, platform: 'FakeNet' }).isValid, false);
  assert.strictEqual(S.validateCampaignInput({ ...base, spend: '-1' }).isValid, false);
  assert.strictEqual(S.validateCampaignInput({ ...base, revenue: '-0.01' }).isValid, false);
  assert.strictEqual(S.validateCampaignInput({ ...base, spend: '0x10' }).isValid, false);
  assert.strictEqual(S.validateCampaignInput({ ...base, revenue: '1e3' }).isValid, false);
  assert.strictEqual(S.validateCampaignInput({ ...base, spend: '1000000000001' }).isValid, false);
  assert.strictEqual(S.validateCampaignInput({ ...base, impressions: '1000000000001' }).isValid, false);
  assert.strictEqual(S.validateCampaignInput({ ...base, impressions: '10.5' }).isValid, false);
  assert.strictEqual(S.validateCampaignInput({ ...base, clicks: '1001' }).isValid, false);
  assert.strictEqual(S.validateCampaignInput({ ...base, conversions: '51' }).isValid, false);
  const ctrl = S.validateCampaignInput({ ...base, name: 'Hello\u0007\u001FWorld' });
  assert.strictEqual(ctrl.isValid, true);
  assert.strictEqual(ctrl.data.name, 'HelloWorld');
});

check('A/B validation rejects short text, same campaign pair, bad variable/KPI, negative/overflow snapshots', () => {
  const c1 = S.state.campaigns[0].id;
  const c2 = S.state.campaigns[1].id;
  const valid = { name: 'CTA Color', hypothesis: 'Emerald beats gray CTA button', variable: 'Call to action', primaryKpi: 'roas', campaignAId: c1, campaignBId: c2 };
  assert.strictEqual(S.validateAbExperimentInput(valid).isValid, true);
  assert.strictEqual(S.validateAbExperimentInput({ ...valid, name: 'X' }).isValid, false);
  assert.strictEqual(S.validateAbExperimentInput({ ...valid, hypothesis: 'abc' }).isValid, false);
  assert.strictEqual(S.validateAbExperimentInput({ ...valid, campaignBId: c1 }).isValid, false);
  assert.strictEqual(S.validateAbExperimentInput({ ...valid, variable: 'invalid' }).isValid, false);
  assert.strictEqual(S.validateAbExperimentInput({ ...valid, primaryKpi: 'invalid' }).isValid, false);
  const normNeg = S.normalizeStoredExperiment({ id: 'ab1', ...valid, snapshotValA: -5, snapshotValB: 2, createdAt: 1 });
  assert.strictEqual(normNeg.snapshotValA, null, 'Negative snapshot must sanitize to null');
  assert.strictEqual(normNeg.snapshotValB, 2);
  const normBig = S.normalizeStoredExperiment({ id: 'ab2', ...valid, snapshotValA: 1e13, snapshotValB: 2, createdAt: 1 });
  assert.strictEqual(normBig.snapshotValA, null, 'Overflow snapshot must sanitize to null');
});

check('Simulator validation enforces non-negative and upper bounds (budget/aov 1e9, cpc 1e6, cvr 100%)', () => {
  const neg = S.calculateSimulation({ budget: '-5', cpc: '-1', cvr: '101', aov: '1000000001' });
  assert.strictEqual(neg.errors.budget, 'Cannot be negative.');
  assert.strictEqual(neg.errors.cpc, 'Cannot be negative.');
  assert.ok(neg.errors.cvr.includes('100%'));
  assert.ok(neg.errors.aov.includes('1,000,000,000'));
  const big = S.calculateSimulation({ budget: '1000000001', cpc: '1000001', cvr: '5', aov: '10' });
  assert.ok(big.errors.budget.includes('1,000,000,000'));
  assert.ok(big.errors.cpc.includes('1,000,000'));
  const badPlat = S.createSimulationRecord({ name: 'Test', platform: 'Malicious', budget: '100', cpc: '0.5', cvr: '2', aov: '50' });
  assert.strictEqual(badPlat.isValid, false);
  assert.strictEqual(badPlat.errorField, 'platform');
});

check('Scenario adjustments reject below -100%, above 1000%, and non-numeric strings', () => {
  assert.strictEqual(S.parseScenarioAdj('-101').value, null);
  assert.strictEqual(S.parseScenarioAdj('1001').value, null);
  assert.strictEqual(S.parseScenarioAdj('abc').value, null);
  assert.strictEqual(S.parseScenarioAdj('25').value, 25);
});

// ---------- 3. Safe Rendering of User-Provided Text ----------
check('XSS payload renders as literal textContent in campaign table without HTML execution', () => {
  const payload = '<img src=x onerror="alert(1)">';
  const camp = {
    id: 'xss-1', name: payload, platform: 'Instagram',
    spend: 100, revenue: 200, impressions: 1000, clicks: 50, conversions: 5, createdAt: Date.now()
  };
  S.renderTable([camp]);
  const rendered = collectText(elements.get('campaigns-tbody')).join(' ');
  assert.ok(rendered.includes(payload), 'XSS payload should appear literally as textContent');
});

// ---------- 4. CSV Formula Injection Protection ----------
check('csvCell neutralizes =, +, -, @, tab, CR, LF, and NBSP prefixes; stripCsvFormulaGuard round-trips', () => {
  const vectors = ['=CMD()', '+cmd|calc', '-20%', '@SUM(1,2)', '\t=1+1', '\r=1+1', '\u00A0=1+1', '\n=1+1'];
  for (const v of vectors) {
    const out = S.csvCell(v);
    assert.ok(out.startsWith('"\''), `Expected formula guard prefix for ${JSON.stringify(v)}, got ${out}`);
  }
  assert.strictEqual(S.csvCell('Normal Campaign'), '"Normal Campaign"');
  assert.strictEqual(S.stripCsvFormulaGuard("'=CMD()"), '=CMD()');
  assert.strictEqual(S.stripCsvFormulaGuard("'\u00A0=1+1"), '\u00A0=1+1');
  assert.strictEqual(S.stripCsvFormulaGuard('Plain'), 'Plain');
});

// ---------- 5. Malformed CSV Handling ----------
check('analyzeCsvImport rejects NUL bytes, >5000 rows, >500 char cell, unclosed quote, missing/dup headers, empty file', () => {
  const header = 'Campaign Name,Platform,Ad Spend,Impressions,Clicks,Conversions,Revenue\n';
  assert.strictEqual(S.analyzeCsvImport('', []).ok, false);
  assert.strictEqual(S.analyzeCsvImport(header + 'Bad\0Name,Instagram Ads,10,100,10,1,20', []).ok, false);
  const longCell = S.analyzeCsvImport(header + `${'A'.repeat(501)},Instagram Ads,10,100,10,1,20`, []);
  assert.strictEqual(longCell.ok, true);
  assert.strictEqual(longCell.counts.ready, 0);
  assert.strictEqual(longCell.counts.invalid, 1);
  assert.ok(longCell.rows[0].details.includes('500'), `Expected 500-char detail, got: ${longCell.rows[0].details}`);
  assert.strictEqual(S.analyzeCsvImport(header + '"Unclosed,Instagram Ads,10,100,10,1,20', []).ok, false);
  assert.strictEqual(S.analyzeCsvImport('Campaign Name,Platform\nTest,Instagram Ads', []).ok, false);
  assert.strictEqual(S.analyzeCsvImport('Campaign Name,Campaign Name,Platform,Ad Spend,Impressions,Clicks,Conversions,Revenue\nA,B,Instagram Ads,1,1,1,1,1', []).ok, false);

  const manyRows = header + Array.from({ length: 5001 }, (_, i) => `C${i},Instagram Ads,10,100,10,1,20`).join('\n');
  const tooMany = S.analyzeCsvImport(manyRows, []);
  assert.strictEqual(tooMany.ok, false);
  assert.ok(/5,000|5000/.test(tooMany.error), `Unexpected too-many error: ${tooMany.error}`);

  // Reject oversized numbers at row level
  const bigNum = S.analyzeCsvImport(header + 'Huge,Instagram Ads,1000000000001,100,10,1,20', []);
  assert.strictEqual(bigNum.ok, true);
  assert.strictEqual(bigNum.counts.ready, 0);
  assert.strictEqual(bigNum.counts.invalid, 1);

  // Empty FileReader guard
  elements.get('import-error-alert').hidden = true;
  S.handleImportFile({ name: 'empty.csv', type: 'text/csv', size: 0 });
  assert.strictEqual(elements.get('import-error-alert').hidden, false);
  assert.ok(elements.get('import-error-alert').textContent.toLowerCase().includes('empty'));

  // Invalid UTF-8 bytes (Windows-1252 0xE9)
  elements.get('import-error-alert').hidden = true;
  S.handleImportFile({ name: 'win1252.csv', type: 'text/csv', size: 4, _buffer: new Uint8Array([0x43, 0x61, 0x66, 0xE9]).buffer });
  assert.strictEqual(elements.get('import-error-alert').hidden, false);
  assert.ok(elements.get('import-error-alert').textContent.includes('UTF-8'));
});

// ---------- 6. Confirmation Before Deleting ----------
check('All 5 delete/clear/reset actions open confirm modal and keep data untouched until confirmed', () => {
  S.state.campaigns = S.createSampleCampaigns();
  S.state.abExperiments = [{
    id: 'ab-del', name: 'Exp 1', hypothesis: 'Valid hypothesis text',
    variable: 'cta', primaryKpi: 'roas',
    campaignAId: S.state.campaigns[0].id, campaignBId: S.state.campaigns[1].id,
    campaignAName: 'A', campaignBName: 'B', snapshotValA: 1, snapshotValB: 2, createdAt: 1
  }];
  S.state.simulations = [S.createSimulationRecord({
    name: 'Sim 1', platform: 'Instagram Ads', budget: '100', cpc: '0.5', cvr: '2', aov: '50'
  }).record];

  const cases = [
    () => S.promptDeleteCampaign(S.state.campaigns[0].id),
    () => S.promptClearAll(),
    () => S.promptResetSamples(),
    () => S.promptDeleteExperiment('ab-del'),
    () => S.promptDeleteSimulation(S.state.simulations[0].id)
  ];
  for (const trigger of cases) {
    elements.get('confirm-modal').hidden = true;
    S.state.confirmCallback = null;
    trigger();
    assert.strictEqual(elements.get('confirm-modal').hidden, false, 'Confirm modal must open');
    assert.strictEqual(typeof S.state.confirmCallback, 'function', 'Must set confirmCallback');
    S.closeConfirmModal();
  }
  assert.strictEqual(S.state.campaigns.length, 5);
  assert.strictEqual(S.state.abExperiments.length, 1);
  assert.strictEqual(S.state.simulations.length, 1);
});

// ---------- 7. Graceful Handling of Corrupted localStorage ----------
check('Corrupted JSON backs up raw value to _backup and warns user; partial bad entries skipped cleanly', () => {
  const ch = createHarness();
  ch.storageMap.set('bad_key', '{not valid json');
  const out = ch.S.loadStorageArray('bad_key', ch.S.normalizeStoredCampaign, {
    label: 'campaign',
    fallbackOnError: () => []
  });
  assert.deepStrictEqual(out, []);
  assert.strictEqual(ch.storageMap.get('bad_key_backup'), '{not valid json');
  assert.strictEqual(ch.elements.get('storage-warning').hidden, false);

  const validCamp = ch.S.createSampleCampaigns()[0];
  ch.storageMap.set('mixed_key', JSON.stringify([validCamp, { name: 'bad', spend: -10 }]));
  const mixed = ch.S.loadStorageArray('mixed_key', ch.S.normalizeStoredCampaign, { label: 'campaign' });
  assert.strictEqual(mixed.length, 1);
  assert.ok(ch.elements.get('storage-warning-text').textContent.includes('1 unreadable'));
});

// ---------- 8. Unavailable & Quota-Exceeded Storage ----------
check('SecurityError warns without crashing on _backup; QuotaExceededError (name and code 22) shows banner + error toast', () => {
  let setCalls = 0;
  const blocked = createHarness({
    storageImpl: {
      getItem() { const e = new Error('blocked'); e.name = 'SecurityError'; throw e; },
      setItem() { setCalls += 1; const e = new Error('blocked'); e.name = 'SecurityError'; throw e; },
      removeItem() {}
    }
  });
  assert.strictEqual(blocked.elements.get('storage-warning').hidden, false);
  assert.ok(blocked.elements.get('storage-warning-text').textContent.toLowerCase().includes('unavailable or blocked'));
  assert.strictEqual(setCalls, 0, 'Must NOT attempt _backup write on SecurityError during read');

  const qh = createHarness({
    storageImpl: {
      getItem: () => '[]',
      setItem() { const e = new Error('full'); e.name = 'QuotaExceededError'; e.code = 22; throw e; },
      removeItem() {}
    }
  });
  qh.toasts.length = 0;
  const ok = qh.S.saveStorageArray('marketlab_campaigns_v1', [], 'fallback');
  assert.strictEqual(ok, false);
  assert.strictEqual(qh.elements.get('storage-warning').hidden, false);
  assert.ok(qh.elements.get('storage-warning-text').textContent.toLowerCase().includes('quota exceeded'));
  assert.ok(qh.toasts.length >= 1, 'Expected error toast on quota failure');

  const msg1014 = qh.S.classifyStorageError({ code: 1014 }, 'saving changes', 'default');
  assert.ok(msg1014.toLowerCase().includes('quota exceeded'));
});

// ---------- 9. Accidental Duplicate Submission Prevention ----------
check('Duplicate campaign, A/B experiment, and simulation open confirm modal instead of silently duplicating', () => {
  S.state.campaigns = S.createSampleCampaigns();
  const c0 = S.state.campaigns[0];
  elements.get('input-name').value = c0.name;
  elements.get('input-platform').value = c0.platform;
  elements.get('input-spend').value = String(c0.spend);
  elements.get('input-revenue').value = String(c0.revenue);
  elements.get('input-impressions').value = String(c0.impressions);
  elements.get('input-clicks').value = String(c0.clicks);
  elements.get('input-conversions').value = String(c0.conversions);
  elements.get('confirm-modal').hidden = true;
  S.handleFormSubmit({ preventDefault() {} });
  assert.strictEqual(S.state.campaigns.length, 5, 'Duplicate campaign must not auto-insert');
  assert.strictEqual(elements.get('confirm-modal').hidden, false, 'Must ask confirmation on duplicate campaign');
  S.closeConfirmModal();

  // Duplicate A/B experiment
  const c1 = S.state.campaigns[1];
  S.state.abExperiments = [{
    id: 'ab-dup', name: 'Hero Video', hypothesis: 'Video drives stronger click through rate',
    variable: 'Video', primaryKpi: 'ctr',
    campaignAId: c0.id, campaignBId: c1.id, campaignAName: c0.name, campaignBName: c1.name,
    snapshotValA: 1, snapshotValB: 2, createdAt: 1
  }];
  elements.get('ab-name').value = 'hero video';
  elements.get('ab-hypothesis').value = 'Video drives stronger click through rate';
  elements.get('ab-variable').value = 'Video';
  elements.get('ab-kpi').value = 'ctr';
  elements.get('ab-select-a').value = c0.id;
  elements.get('ab-select-b').value = c1.id;
  elements.get('confirm-modal').hidden = true;
  S.handleAbFormSubmit({ preventDefault() {} });
  assert.strictEqual(S.state.abExperiments.length, 1, 'Duplicate experiment must not auto-insert');
  assert.strictEqual(elements.get('confirm-modal').hidden, false, 'Must ask confirmation on duplicate experiment');
  S.closeConfirmModal();

  // Duplicate simulation
  const simRec = S.createSimulationRecord({ name: 'Eid Promo', platform: 'Instagram Ads', budget: '500', cpc: '0.5', cvr: '3', aov: '100' }).record;
  S.state.simulations = [simRec];
  elements.get('sim-name').value = 'eid promo';
  elements.get('sim-platform').value = 'Instagram Ads';
  elements.get('sim-budget').value = '500';
  elements.get('sim-cpc').value = '0.5';
  elements.get('sim-cvr').value = '3';
  elements.get('sim-aov').value = '100';
  elements.get('confirm-modal').hidden = true;
  S.handleSaveSimulation();
  assert.strictEqual(S.state.simulations.length, 1, 'Duplicate simulation must not auto-insert');
  assert.strictEqual(elements.get('confirm-modal').hidden, false, 'Must ask confirmation on duplicate simulation');
  S.closeConfirmModal();

  // Import button disables on empty confirm execution
  const header = 'Campaign Name,Platform,Ad Spend,Impressions,Clicks,Conversions,Revenue\n';
  const analysis = S.analyzeCsvImport(header + 'BadRow,Instagram Ads,-5,100,10,1,20', []);
  S.setPendingImport(analysis);
  elements.get('import-confirm-btn').disabled = false;
  S.handleConfirmImport();
  assert.strictEqual(elements.get('import-confirm-btn').disabled, true, 'Confirm button stays disabled when 0 valid rows remain');
});

// ---------- 10. Friendly Empty States ----------
check('Empty states toggle cleanly when 0 campaigns/simulations/experiments exist and >=2 hides AB notice', () => {
  S.state.campaigns = [];
  S.state.simulations = [];
  S.state.abExperiments = [];
  S.renderTable([]);
  S.renderTopCampaigns([]);
  S.renderCompare();
  S.renderAbMode();
  S.renderSimulationHistory();
  assert.strictEqual(elements.get('table-empty-state').hidden, false);
  assert.strictEqual(elements.get('top-campaigns-empty').hidden, false);
  assert.strictEqual(elements.get('compare-empty-state').hidden, false);
  assert.strictEqual(elements.get('ab-insufficient-notice').hidden, false);
  assert.strictEqual(elements.get('sim-history-empty').hidden, false);

  S.state.campaigns = S.createSampleCampaigns().slice(0, 2);
  S.renderAbMode();
  assert.strictEqual(elements.get('ab-insufficient-notice').hidden, true);
});

console.log(`\nSECURITY SUMMARY: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
