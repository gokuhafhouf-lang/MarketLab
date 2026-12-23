const path = require('path');
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

// 1. Verify fatal UTF-8 decoding rejects Windows-1252 byte 0xE9
let utf8Threw = false;
try {
  new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array([0x43, 0x61, 0x66, 0xE9]));
} catch (e) {
  utf8Threw = true;
}
assert.strictEqual(utf8Threw, true, 'Fatal UTF-8 decoder must reject invalid byte 0xE9');

// 2. Verify no inline non-sprite <path>-duplicated SVGs remain in index.html
const html = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8');
const svgs = html.match(/<svg[\s\S]*?<\/svg>/g) || [];
const rawPathSvgs = new Map();
for (const s of svgs) {
  if (s.includes('<symbol') || s.includes('<use ')) continue;
  const norm = s.replace(/\s+/g, ' ').trim();
  rawPathSvgs.set(norm, (rawPathSvgs.get(norm) || 0) + 1);
}
const dupRawSvgs = [...rawPathSvgs.entries()].filter(([, c]) => c > 1);
assert.strictEqual(dupRawSvgs.length, 0, `Found duplicated non-sprite SVGs: ${JSON.stringify(dupRawSvgs)}`);

// 3. Test M1 (consecutive delete undo), M2 (storage event listener), M9 (trapModalFocus) in VM
const src = fs.readFileSync(path.resolve(__dirname, '..', 'script.js'), 'utf8');
const exposed = src.replace(
  'init();\n})();',
  `globalThis.__T = {
    state, createSampleCampaigns, promptDeleteCampaign, promptDeleteExperiment,
    promptDeleteSimulation, trapModalFocus, handleFormSubmit, setCompareMode
  };
  init();
})();`
);

const storageMap = new Map();
const elements = new Map();
const windowListeners = new Map();
const docListeners = new Map();
const toasts = [];

function makeEl(id) {
  const listeners = new Map();
  const el = {
    id,
    value: '',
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
    removeAttribute(k) { this.attributes.delete(k); },
    remove() { this.removed = true; },
    focus() { sandbox.document.activeElement = el; },
    scrollIntoView() {},
    reset() {},
    contains(other) { return this.children.includes(other); },
    querySelector() { return makeEl('q'); },
    querySelectorAll(sel) {
      if (sel.includes('button:not([disabled])')) return this._focusable || [];
      return [];
    },
    closest(sel) { return sel === '.table-scroll' ? makeEl('table-wrap') : null; },
    getBoundingClientRect() { return { width: 0, height: 0, left: 0, top: 0 }; },
    parentElement: { getBoundingClientRect() { return { width: 0, height: 0 }; } },
    getContext() { return null; }
  };
  return el;
}

const sandbox = {
  console, Math, Date, Intl, Number, String, Array, Object, Map, Set, JSON, Error,
  Blob: class Blob { constructor(p) { this.p = p; } },
  URL: { createObjectURL: () => 'blob:mock', revokeObjectURL() {} },
  setTimeout: () => 1,
  clearTimeout() {},
  window: {
    devicePixelRatio: 1, innerWidth: 1440, innerHeight: 900, scrollTo() {},
    addEventListener(evt, fn) { windowListeners.set(evt, fn); },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k)
    }
  },
  document: {
    activeElement: null,
    body: makeEl('body'),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    },
    createElement: (tag) => makeEl(tag),
    createTextNode: (t) => ({ textContent: t }),
    querySelectorAll: () => [],
    addEventListener(evt, fn) { docListeners.set(evt, fn); }
  }
};

vm.runInNewContext(exposed, sandbox);
const T = sandbox.__T;

// M1: Delete Campaign A then Campaign B -> click Undo on A restores A (not B), Undo on B restores B!
const initial = T.createSampleCampaigns();
T.state.campaigns = initial.slice();
const idA = initial[0].id;
const idB = initial[1].id;
const nameA = initial[0].name;
const nameB = initial[1].name;

toasts.length = 0;
T.promptDeleteCampaign(idA);
T.state.confirmCallback();
const undoToastA = toasts.find((t) => t.children.some((c) => c.className === 'toast-text' && c.textContent.includes(nameA)));
const undoBtnA = undoToastA.children.find((c) => c.className === 'toast-undo');

T.promptDeleteCampaign(idB);
T.state.confirmCallback();
const undoToastB = toasts.find((t) => t.children.some((c) => c.className === 'toast-text' && c.textContent.includes(nameB)));
const undoBtnB = undoToastB.children.find((c) => c.className === 'toast-undo');

assert.strictEqual(T.state.campaigns.length, 3);
undoBtnA.dispatch('click');
assert.ok(T.state.campaigns.some((c) => c.id === idA), 'Undo A must restore Campaign A');
assert.ok(!T.state.campaigns.some((c) => c.id === idB), 'Undo A must NOT restore Campaign B');
assert.strictEqual(T.state.campaigns.length, 4);

undoBtnB.dispatch('click');
assert.ok(T.state.campaigns.some((c) => c.id === idB), 'Undo B must restore Campaign B');
assert.strictEqual(T.state.campaigns.length, 5);

// Double-click guard: clicking Undo A again must NOT duplicate Campaign A
undoBtnA.dispatch('click');
assert.strictEqual(T.state.campaigns.length, 5, 'Double-clicking Undo must not duplicate');

// m3: Toast cap max 3 active non-leaving toasts
const container = elements.get('toast-container');
container.children = [];
toasts.length = 0;
for (let i = 0; i < 5; i += 1) {
  T.state.campaigns = T.createSampleCampaigns();
  T.promptDeleteCampaign(T.state.campaigns[0].id);
  T.state.confirmCallback();
}
assert.ok(container.children.filter((c) => !c.removed).length <= 3, 'Toast container must cap at 3');

// M2: Cross-tab storage event reloads campaigns
assert.ok(windowListeners.has('storage'), 'Must register window storage event listener');
const remoteList = [initial[0], initial[1]];
storageMap.set('marketlab_campaigns_v1', JSON.stringify(remoteList));
windowListeners.get('storage')({ key: 'marketlab_campaigns_v1' });
assert.strictEqual(T.state.campaigns.length, 2, 'Cross-tab storage event must sync campaigns');

// M9: Modal focus trap cycles Tab and Shift+Tab
const modal = makeEl('confirm-modal');
modal.hidden = false;
const firstBtn = makeEl('btn-1');
const lastBtn = makeEl('btn-2');
modal.children = [firstBtn, lastBtn];
modal._focusable = [firstBtn, lastBtn];

sandbox.document.activeElement = lastBtn;
let prevented = false;
T.trapModalFocus({ key: 'Tab', shiftKey: false, preventDefault() { prevented = true; } }, modal);
assert.strictEqual(prevented, true);
assert.strictEqual(sandbox.document.activeElement, firstBtn, 'Tab from last wraps to first');

prevented = false;
T.trapModalFocus({ key: 'Tab', shiftKey: true, preventDefault() { prevented = true; } }, modal);
assert.strictEqual(prevented, true);
assert.strictEqual(sandbox.document.activeElement, lastBtn, 'Shift+Tab from first wraps to last');

console.log('ALL BEHAVIORAL AUDIT FIX TESTS PASSED');
