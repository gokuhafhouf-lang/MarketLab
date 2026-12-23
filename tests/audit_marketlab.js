const path = require('path');
const fs = require('fs');
const dir = path.resolve(__dirname, '..');
const html = fs.readFileSync(dir + '/index.html', 'utf8');
const css = fs.readFileSync(dir + '/style.css', 'utf8');
const js = fs.readFileSync(dir + '/script.js', 'utf8');

// 1. HTML IDs & labels
const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
const badLabels = [...html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)].filter(m => !htmlIds.has(m[1])).map(m => m[1]);
console.log('BAD_LABEL_FOR:', badLabels);

const scriptTags = [...html.matchAll(/<\/?script[^>]*>/gi)].map(m => m[0]);
console.log('SCRIPT_TAGS:', scriptTags);
console.log('CSS_LINKS:', [...html.matchAll(/<link[^>]*stylesheet[^>]*>/gi)].map(m => m[0]));

// Check button types missing type=
const btnNoType = [...html.matchAll(/<button(?![^>]*\btype=)[^>]*>/gi)].map(m => m[0]);
console.log('BUTTON_WITHOUT_TYPE:', btnNoType);

// Check HTML unescaped / aria-controls / aria-labelledby mismatches
for (const attr of ['aria-labelledby', 'aria-describedby', 'aria-controls']) {
  const re = new RegExp(`${attr}="([^"]+)"`, 'g');
  for (const m of html.matchAll(re)) {
    for (const target of m[1].split(/\s+/)) {
      if (!htmlIds.has(target)) console.log(`BROKEN_${attr.toUpperCase()}: ${target}`);
    }
  }
}

// 2. JS duplicate functions & large functions & unused functions
const fnMatches = [...js.matchAll(/^  function\s+([a-zA-Z0-9_]+)\s*\(/gm)];
const fnCounts = {};
const fnLines = {};
for (const m of fnMatches) {
  const line = js.slice(0, m.index).split('\n').length;
  fnCounts[m[1]] = (fnCounts[m[1]] || 0) + 1;
  (fnLines[m[1]] ||= []).push(line);
}
console.log('TOTAL_TOP_FUNCTIONS:', fnMatches.length);
console.log('DUP_FUNCTIONS:', Object.entries(fnCounts).filter(([, c]) => c > 1).map(([k]) => [k, fnLines[k]]));

// Unused top-level functions (referenced only once — its declaration)
const unusedFns = [];
for (const m of fnMatches) {
  const name = m[1];
  const occ = [...js.matchAll(new RegExp(`\\b${name}\\b`, 'g'))].length;
  if (occ <= 1) unusedFns.push([name, fnLines[name][0]]);
}
console.log('UNUSED_FUNCTIONS:', unusedFns);

// Large functions > 60 lines
const lines = js.split('\n');
const largeFns = [];
for (let i = 0; i < lines.length; i++) {
  const m = lines[i].match(/^  function\s+([a-zA-Z0-9_]+)\s*\(/);
  if (m) {
    let depth = 0, started = false, end = i;
    for (let j = i; j < lines.length; j++) {
      for (const ch of lines[j]) {
        if (ch === '{') { depth++; started = true; }
        else if (ch === '}') depth--;
      }
      if (started && depth === 0) { end = j; break; }
    }
    const len = end - i + 1;
    if (len > 60) largeFns.push({ name: m[1], start: i + 1, end: end + 1, len });
  }
}
largeFns.sort((a, b) => b.len - a.len);
console.log('LARGE_FNS_GT60:', largeFns);

// Cached DOM IDs vs HTML IDs
const domIds = [...new Set([...js.matchAll(/dom\['([^']+)'\]/g)].map(m => m[1]))];
console.log('MISSING_DOM_IDS:', domIds.filter(id => !htmlIds.has(id)));
const cachedMatches = js.match(/function cacheDom\(\)[\s\S]*?ids\.forEach/);
const cachedIds = cachedMatches ? [...cachedMatches[0].matchAll(/'([^']+)'/g)].map(m => m[1]) : [];
const dupCached = cachedIds.filter((id, i) => cachedIds.indexOf(id) !== i);
console.log('DUP_CACHED_IDS:', dupCached);
console.log('HTML_MISSING_CACHED:', cachedIds.filter(id => !htmlIds.has(id)));

// Check JS references to undefined/stale IDs via getElementById
const getById = [...new Set([...js.matchAll(/getElementById\('([^']+)'\)/g)].map(m => m[1]))];
console.log('MISSING_GETBYID:', getById.filter(id => !htmlIds.has(id)));

// Check CSS duplicate exact selectors (outside @media, crude brace depth tracker)
let depth = 0;
let inMedia = false;
const topSel = {};
const cssLines = css.split('\n');
let selBuf = '';
for (let i = 0; i < cssLines.length; i++) {
  const ln = cssLines[i].trim();
  if (ln.startsWith('@media')) { inMedia = true; }
  if (ln.includes('{')) {
    if (depth === 0 && !inMedia) {
      const sel = (selBuf + ' ' + ln.slice(0, ln.indexOf('{'))).replace(/\/\*[\s\S]*?\*\//g, '').trim().replace(/\s+/g, ' ');
      if (sel && !sel.startsWith('@')) {
        (topSel[sel] ||= []).push(i + 1);
      }
    }
    depth += (ln.match(/\{/g) || []).length;
    selBuf = '';
  } else if (depth === 0 && !ln.startsWith('/*') && !ln.endsWith('*/') && ln) {
    selBuf += ' ' + ln;
  }
  if (ln.includes('}')) {
    depth -= (ln.match(/\}/g) || []).length;
    if (depth <= 0) { depth = 0; inMedia = false; selBuf = ''; }
  }
}
const dupCss = Object.entries(topSel).filter(([, arr]) => arr.length > 1);
console.log('DUP_TOP_CSS_SELECTORS:', dupCss);

// Check duplicate code / SVG icons in HTML
const svgMatches = [...html.matchAll(/<svg[\s\S]*?<\/svg>/g)].map(m => m[0].replace(/\s+/g, ' '));
const svgCounts = {};
for (const s of svgMatches) svgCounts[s] = (svgCounts[s] || 0) + 1;
console.log('REPEATED_SVGS:', Object.values(svgCounts).filter(c => c > 1).length, 'instances total:', Object.values(svgCounts).reduce((a, c) => a + (c > 1 ? c : 0), 0));

// Check dead/unused CSS classes (very approximate: class defined in CSS never in HTML or JS)
const cssClasses = new Set([...css.matchAll(/\.([a-z][a-z0-9_-]*)/gi)].map(m => m[1]));
const unusedCss = [...cssClasses].filter(cls => !html.includes(cls) && !js.includes(cls));
console.log('POSSIBLY_UNUSED_CSS_CLASSES:', unusedCss);

// Check JS event listeners added on null-unchecked dom[]
const riskyBindings = [...js.matchAll(/dom\['([^']+)'\]\.addEventListener/g)].map(m => m[1]);
console.log('DIRECT_ADDEVENTLISTENER_COUNT:', riskyBindings.length);

// Check localStorage keys used
console.log('LOCALSTORAGE_CALLS:', [...js.matchAll(/localStorage\.\w+\([^)]*\)/g)].map(m => m[0]));

// Check nested setTimeout/rAF/global listeners
console.log('SET_TIMEOUT_COUNT:', [...js.matchAll(/\bsetTimeout\s*\(/g)].length);
console.log('RAF_COUNT:', [...js.matchAll(/\brequestAnimationFrame\s*\(/g)].length);
console.log('RESIZE_OBSERVER_COUNT:', [...js.matchAll(/new ResizeObserver/g)].length);
console.log('CATCH_BLOCKS:', [...js.matchAll(/catch\s*\([^)]*\)\s*\{[^}]*\}/g)].map((m, i) => [i, m[0].replace(/\s+/g, ' ').slice(0, 120)]));
