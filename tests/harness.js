'use strict';
// Loads the browser scripts that hold the app's logic (data.js, core.js) into a sandbox with just enough
// browser stubs for them to run, so the calculations can be tested under plain `node --test`.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

function load(state) {
  const store = new Map();
  if (state) store.set('gymlog.v1', JSON.stringify(state));
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout,
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
    addEventListener() {}, document: { addEventListener() {} }, navigator: {},
  });
  for (const f of ['js/data.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return { run: code => vm.runInContext(code, ctx) };
}

const DAY = 864e5;
/** a saved workout with one exercise: sets given as [kg, reps] */
function workout(exId, daysAgo, sets) {
  const start = Date.now() - daysAgo * DAY;
  return { id: 'w' + daysAgo + exId, name: 'x', start, end: start + 3600e3, exercises: [{ exId, sets: sets.map(([w, r]) => ({ w, r, t: 'N', done: true })) }] };
}
const five = kg => Array.from({ length: 5 }, () => [kg, 5]);

module.exports = { ROOT, load, workout, five };
