'use strict';
// The service worker only installs a fresh cache when its VERSION changes, so it has to move with APP_VERSION,
// and it has to precache every file the page loads.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./harness');

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sw = read('sw.js');

test('sw.js VERSION matches APP_VERSION', () => {
  const app = read('js/core.js').match(/const APP_VERSION = '([^']+)'/)[1];
  const cache = sw.match(/const VERSION = '([^']+)'/)[1];
  assert.equal(cache, 'gymlog-v' + app);
});

test('every script and stylesheet in index.html is precached, and every precached file exists', () => {
  const assets = JSON.parse(sw.match(/const ASSETS = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
  const html = read('index.html');
  const used = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css|webmanifest|svg|png))"/g)].map(m => m[1]);
  for (const u of used) assert.ok(assets.includes(u), `${u} is loaded by index.html but not in sw.js ASSETS`);
  for (const a of assets) if (a !== './') assert.ok(fs.existsSync(path.join(ROOT, a)), `${a} is in ASSETS but does not exist`);
});
