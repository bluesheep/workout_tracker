'use strict';
/* ===== core: state, helpers, calculations, UI primitives, rest timer ===== */
const APP_VERSION = '1.2.0';
const STORE_KEY = 'gymlog.v1';
const KG_LB = 2.20462262185;
const DAY = 864e5;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const rnd = (n, d = 2) => { const m = 10 ** d; return Math.round(n * m) / m; };
const sum = a => a.reduce((x, y) => x + y, 0);

/* ---------- state ---------- */
function defaultState() {
  return {
    v: 1, created: Date.now(), seeded: false,
    settings: {
      tips: true, budget: 60, units: 'kg', rest: 90, autoRest: true, sound: true, vibrate: true, wake: true,
      theme: 'auto', accent: '#ff7a3d', goal: 4, lastBackup: 0,
      bar: { kg: 20, lb: 45 },
      plates: { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] },
    },
    customEx: [], templates: [], workouts: [], bodyweight: [], goals: {}, active: null, rest: null,
  };
}
function normalizeState(d) {
  const base = defaultState();
  const s = Object.assign(base, d || {});
  const ds = (d && d.settings) || {};
  s.settings = Object.assign(defaultState().settings, ds);
  s.settings.bar = Object.assign({ kg: 20, lb: 45 }, ds.bar);
  s.settings.plates = Object.assign(defaultState().settings.plates, ds.plates);
  ['customEx', 'templates', 'workouts', 'bodyweight'].forEach(k => { if (!Array.isArray(s[k])) s[k] = []; });
  if (!s.goals || typeof s.goals !== 'object') s.goals = {};
  s.workouts.sort((a, b) => b.start - a.start);
  return s;
}
function seedTemplates(st, minV = 0) {
  SEED_TEMPLATES.filter(t => t.v > minV && !st.templates.some(x => x.name === t.name)).forEach(t => st.templates.push({
    id: uid(), name: t.name, created: Date.now(), ...(t.rot ? { rot: t.rot, order: t.order } : {}),
    ex: t.ex.map(([n, e, sets, reps, rest]) => ({ exId: exId(n, e), rest: rest || null, sets: Array.from({ length: sets }, () => ({ t: 'N', w: null, r: reps })) })),
  }));
  st.seeded = true; st.seedV = SEED_VERSION;
}
function loadState() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { console.warn('load failed', e); }
  const st = normalizeState(d);
  if (!d) seedTemplates(st);
  else if ((st.seedV || 1) < SEED_VERSION) seedTemplates(st, st.seedV || 1);   // add newly shipped starter templates once
  return st;
}
let S = loadState();
let storageOK = true, saveTimer = 0;
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 120); }
function saveNow() {
  clearTimeout(saveTimer);
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); storageOK = true; }
  catch (e) { if (storageOK) { storageOK = false; toast('⚠️ Could not save – storage is full or blocked. Export a backup!', 6000); } }
}
addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

/* ---------- units & formatting ---------- */
const isKg = () => S.settings.units === 'kg';
const unitLbl = () => S.settings.units;
const toDisp = kg => isKg() ? kg : kg * KG_LB;
const fromDisp = v => isKg() ? v : v / KG_LB;
const fmtNum = n => String(rnd(n, 2));
const fmtW = kg => (kg == null || isNaN(kg)) ? '' : fmtNum(toDisp(kg));
const parseNum = s => { const n = parseFloat(String(s).replace(',', '.')); return isFinite(n) ? n : null; };
const parseW = s => { const n = parseNum(s); return n == null ? null : fromDisp(n); };
const fmtVol = kg => Math.round(toDisp(kg)).toLocaleString('en-GB') + ' ' + unitLbl();
const fmtClock = sec => {
  sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
};
const fmtDur = ms => { const m = Math.round(ms / 60000); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm'; };
const startOfDay = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
const weekStart = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); };
const fmtDate = ts => {
  const d = new Date(ts), o = { weekday: 'short', day: 'numeric', month: 'short' };
  if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
  return d.toLocaleDateString('en-GB', o);
};
const fmtShort = ts => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const fmtTime = ts => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayDiff = (a, b) => Math.round((startOfDay(a) - startOfDay(b)) / DAY);
const relDay = ts => { const n = dayDiff(Date.now(), ts); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n + ' days ago'; };
const toLocalInput = ts => new Date(ts - new Date(ts).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const dayKey = ts => { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const defaultName = ts => { const h = new Date(ts).getHours(); return (h < 5 ? 'Night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening') + ' workout'; };

/* ---------- exercise lookups ---------- */
const LIBMAP = new Map(LIB.map(e => [e.id, e]));
function getEx(id) {
  return LIBMAP.get(id) || S.customEx.find(e => e.id === id) || { id, name: 'Unknown exercise', muscle: 'Other', equip: '', type: 'wr' };
}
const exLabel = e => e.equip && e.equip !== 'Bodyweight' ? `${e.name} (${e.equip})` : e.name;
const allEx = () => LIB.concat(S.customEx);

/* ---------- calculations ---------- */
const isWork = s => s.done && s.t !== 'W';
const e1rm = (w, r) => (!(w > 0) || !(r > 0)) ? 0 : r === 1 ? w : w * (1 + r / 30);
function setVol(exId_, s) { return getEx(exId_).type === 'time' ? 0 : (s.w || 0) * (s.r || 0); }
function workoutVolume(w) { return sum(w.exercises.map(e => sum(e.sets.filter(isWork).map(s => setVol(e.exId, s))))); }
function workoutSets(w) { return sum(w.exercises.map(e => e.sets.filter(isWork).length)); }

/** past sessions (newest first) containing completed sets of an exercise */
function sessionsFor(id, { before = Infinity, exclude = null } = {}) {
  const out = [];
  for (const w of S.workouts) {
    if (w.start >= before || w.id === exclude) continue;
    for (const ex of w.exercises) {
      if (ex.exId !== id) continue;
      const sets = ex.sets.filter(s => s.done);
      if (sets.length) out.push({ w, ex, sets });
    }
  }
  return out;
}
function prevOf(id, w) {
  const s = sessionsFor(id, { before: w.start, exclude: w.id })[0];
  const sets = s ? s.sets : [];
  return { date: s ? s.w.start : null, W: sets.filter(x => x.t === 'W'), N: sets.filter(x => x.t !== 'W'), all: sets };
}
function prLabel(type, s, past) {
  const w = s.w || 0, r = s.r || 0;
  if (type === 'cardio') {
    const d = s.d || 0; if (!(d > 0)) return null;
    if (d > Math.max(...past.map(p => p.d || 0))) return 'Distance PR';
    const cmp = past.filter(p => (p.d || 0) >= d * 0.95 && p.r > 0);
    return cmp.length && splitOf(s) < Math.min(...cmp.map(splitOf)) - 1e-6 ? 'Pace PR' : null;
  }
  if (type === 'time') return r > Math.max(...past.map(p => p.r || 0)) ? 'Time PR' : null;
  if (w > 0 && w > Math.max(...past.map(p => p.w || 0))) return 'Weight PR';
  if (type === 'wr' && e1rm(w, r) > Math.max(...past.map(p => e1rm(p.w || 0, p.r || 0))) + 1e-6) return '1RM PR';
  const cmp = past.filter(p => (p.w || 0) >= w);
  if (cmp.length && r > Math.max(...cmp.map(p => p.r || 0))) return 'Rep PR';
  return null;
}
/** map "exIdx:setIdx" -> PR label, comparing against everything logged before this workout */
function computePRs(w) {
  const map = {};
  w.exercises.forEach((ex, ei) => {
    const type = getEx(ex.exId).type, past = [];
    for (const sess of sessionsFor(ex.exId, { before: w.start, exclude: w.id }))
      for (const s of sess.sets) if (s.t !== 'W') past.push(s);
    const had = past.length > 0;
    ex.sets.forEach((s, si) => {
      if (!s.done || s.t === 'W' || !(s.r > 0)) return;
      if (had) { const l = prLabel(type, s, past); if (l) map[ei + ':' + si] = l; }
      past.push(s);
    });
  });
  return map;
}
function cleanWorkout(w) {
  const c = clone(w);
  c.exercises = c.exercises
    .map(ex => ({ ...ex, sets: ex.sets.filter(s => s.done && s.r > 0).map(s => ({ w: s.w ?? null, r: s.r, ...(s.d > 0 ? { d: s.d } : {}), t: s.t || 'N', done: true })) }))
    .filter(ex => ex.sets.length);
  return c;
}
const sortWorkouts = () => S.workouts.sort((a, b) => b.start - a.start);


/* ---------- cardio helpers ---------- */
const splitOf = s => (s && s.d > 0 && s.r > 0) ? s.r / s.d * 500 : 0;          // seconds per 500 m
const fmtSplit = sec => {
  if (!(sec > 0) || !isFinite(sec)) return '–';
  const t = Math.round(sec * 10) / 10, m = Math.floor(t / 60), x = t - m * 60;
  return m + ':' + (x < 10 ? '0' : '') + x.toFixed(1);
};
function parseTime(str) {            // "20:00", "1:05:30" or a plain number of minutes
  str = String(str).trim(); if (!str) return null;
  if (str.includes(':')) { const p = str.split(':').map(parseFloat); if (p.some(isNaN)) return null; return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; }
  const n = parseNum(str); return n == null ? null : n * 60;
}
function parseDist(str) { str = String(str).trim(); const n = parseNum(str); return n == null ? null : /k/i.test(str) ? n * 1000 : n; }
const fmtDist = m => m >= 10000 ? rnd(m / 1000, 2) + ' km' : Math.round(m).toLocaleString('en-GB', { useGrouping: false }) + ' m';   // rowers think in 2000 m / 5000 m
function workoutDist(w) { return sum(w.exercises.map(e => getEx(e.exId).type === 'cardio' ? sum(e.sets.filter(s => s.done).map(s => s.d || 0)) : 0)); }

/* ---------- progression guidance (rule based, only after enough history) ---------- */
const TIP_MIN_SESSIONS = 2;
const LOWER = ['Quads', 'Hamstrings', 'Glutes', 'Calves'];
const isDeadlifty = n => /deadlift|rack pull/i.test(n) && !/romanian|stiff/i.test(n);
/** rep target + weight step for an exercise. Barbell lifts default to 5x5; everything else 8-12. */
function progGoal(id) {
  const def = getEx(id), g = S.goals[id] || {};
  let lo, hi;
  if (def.equip === 'Barbell') { lo = hi = 5; } else { lo = 8; hi = 12; }
  if (g.min) lo = g.min; if (g.max) hi = Math.max(g.max, lo);
  const lower = LOWER.includes(def.muscle) || isDeadlifty(def.name);
  const inc = g.inc || fromDisp(isKg() ? (lower ? 5 : 2.5) : (lower ? 10 : 5));
  return { lo, hi, inc, custom: !!(g.min || g.max || g.inc) };
}
const barKg = () => fromDisp(S.settings.bar[unitLbl()]);
/** smallest change a barbell can make: a pair of your smallest plates */
const loadStep = () => fromDisp(Math.min(...S.settings.plates[unitLbl()]) * 2) || 0;
const isPlateLoaded = def => def.equip === 'Barbell' || def.equip === 'Smith Machine';
/** round a target weight to one you can actually use. Barbells snap to plate pairs on top of the bar; Smith machines to
 *  plate pairs; dumbbells, cables and machines stay on the grid of the weight you last used, in steps of that exercise's increment. */
function roundLoad(id, kg, from) {
  const def = getEx(id), eps = 1e-6;
  if (isPlateLoaded(def)) {
    const step = loadStep(); if (!step) return kg;
    const bar = def.equip === 'Barbell' ? barKg() : 0;
    return Math.max(bar, bar + Math.round((kg - bar) / step + eps) * step);
  }
  const inc = progGoal(id).inc; if (!(inc > 0)) return kg;
  return Math.max(0, from + Math.round((kg - from) / inc + eps) * inc);
}
/** one step up from `from`, never a no-op: if the increment is smaller than the plates allow, the smallest loadable jump is used */
function stepUp(id, from, inc) {
  const w = roundLoad(id, from + inc, from);
  return w > from + 1e-6 ? w : from + (isPlateLoaded(getEx(id)) ? loadStep() || inc : inc);
}
/** about 10% lighter, and always at least one step lighter */
function stepDown(id, from) {
  const w = roundLoad(id, from * 0.9, from);
  if (w < from - 1e-6) return w;
  const def = getEx(id), step = isPlateLoaded(def) ? loadStep() : progGoal(id).inc, floor = def.equip === 'Barbell' ? barKg() : 0;
  return Math.max(floor, from - step);
}
const sessionWork = sess => { const n = sess.sets.filter(s => s.t === 'N' || s.t === 'F'); return n.length ? n : sess.sets.filter(s => s.t !== 'W'); };
function suggestNext(id, w) {
  const def = getEx(id); if (!S.settings.tips) return null;
  const ss = sessionsFor(id, { before: w.start, exclude: w.id });
  if (ss.length < TIP_MIN_SESSIONS) return null;
  if (def.type === 'cardio') return suggestCardio(ss, w);
  if (def.type !== 'wr') return null;
  const g = progGoal(id), last = ss[0], work = sessionWork(last);
  const ww = Math.max(0, ...work.map(s => s.w || 0)); if (!(ww > 0)) return null;
  const at = work.filter(s => (s.w || 0) >= ww - 1e-6), minR = Math.min(...at.map(s => s.r || 0)), gap = dayDiff(w.start, last.w.start);
  const base = { last: { w: ww, reps: at.map(s => s.r) }, goal: g, gap, n: at.length };
  const u = unitLbl(), tgt = g.lo === g.hi ? g.hi : g.lo + '–' + g.hi;
  if (gap >= 28) return { ...base, kind: 'return', w: roundLoad(id, ww * 0.9, ww), reps: g.lo, why: `${gap} days since you last did this – ease back in at about 90% and build up again.` };
  if (minR >= g.hi) { const up = stepUp(id, ww, g.inc); return { ...base, kind: 'up', w: up, reps: g.lo, why: `Every set hit ${g.hi} reps at ${fmtW(ww)} ${u} – time to go up ${fmtNum(toDisp(up - ww))} ${u}.` }; }
  if (minR >= g.lo) return { ...base, kind: 'reps', w: ww, reps: Math.min(g.hi, minR + 1), why: `Stay at ${fmtW(ww)} ${u} and aim for ${Math.min(g.hi, minR + 1)} reps on every set. Go up once all sets reach ${g.hi}.` };
  const prev = ss[1]; let twice = false;
  if (prev) { const pw = sessionWork(prev), pww = Math.max(0, ...pw.map(s => s.w || 0)); twice = pww >= ww - 1e-6 && Math.min(...pw.filter(s => (s.w || 0) >= pww - 1e-6).map(s => s.r || 0)) < g.lo; }
  if (twice) return { ...base, kind: 'deload', w: stepDown(id, ww), reps: Math.round((g.lo + g.hi) / 2), why: `You missed ${g.lo} reps at this weight two sessions in a row – drop about 10% and rebuild.` };
  return { ...base, kind: 'hold', w: ww, reps: g.lo, why: `A set came up short of ${g.lo} reps – repeat ${fmtW(ww)} ${u} and get ${tgt} on every set.` };
}
function suggestCardio(ss, w) {
  const sets = ss[0].sets.filter(s => s.d > 0 && s.r > 0); if (!sets.length) return null;
  const b = sets.reduce((a, s) => s.d > a.d ? s : a), sp = splitOf(b), target = Math.max(1, sp - 1);
  return { kind: 'pace', d: b.d, r: Math.round(b.d * target / 500), split: target, last: { d: b.d, r: b.r, split: sp },
    why: `Last time: ${fmtDist(b.d)} in ${fmtClock(b.r)} (${fmtSplit(sp)}/500m). Try the same distance about 1 s/500m faster, or hold the pace for ~10% more distance.` };
}

/* ---------- time planning (for people with an hour at the gym) ---------- */
const SET_SECS = 45;         // time under the bar per set, excluding rest
const WARMUP_SECS = 120;     // allowance per weighted exercise for warm-up sets
const CARDIO_DEFAULT = 600;  // 10 min when there is no history
/** estimated seconds to complete the undone sets of a workout */
function estLeft(w) {
  let t = 0;
  w.exercises.forEach(ex => {
    const type = getEx(ex.exId).type, rest = ex.rest || S.settings.rest;
    const prev = (type === 'cardio' || type === 'time') ? prevOf(ex.exId, w) : null;
    ex.sets.forEach((s, i) => {
      if (s.done) return;
      if (type === 'cardio') { const p = prev.N[i]; t += p && p.r ? p.r : CARDIO_DEFAULT; }
      else if (type === 'time') t += 60;
      else t += SET_SECS + (s.t === 'W' ? rest / 2 : rest);
    });
    if ((type === 'wr') && ex.sets.some(s => !s.done && s.t !== 'W') && !ex.sets.some(s => s.t === 'W')) t += WARMUP_SECS;
  });
  return t;
}
function estTemplate(tpl) {
  const w = { id: '', start: Date.now(), exercises: tpl.ex.map(e => ({ exId: e.exId, rest: e.rest, sets: e.sets.map(s => ({ ...s, done: false })) })) };
  return estLeft(w);
}
/** the next template in an alternating rotation (A -> B -> A ...) */
function nextInRotation() {
  const grp = S.templates.filter(t => t.rot).sort((a, b) => (a.order || 0) - (b.order || 0));
  if (grp.length < 2) return null;
  const last = S.workouts.find(w => grp.some(t => t.id === w.tplId));
  if (!last) return grp[0];
  const i = grp.findIndex(t => t.id === last.tplId);
  return grp[(i + 1) % grp.length];
}

/* ---------- toasts, sheets, dialogs ---------- */
function toast(msg, ms = 2400) {
  const box = $('#toasts'); while (box.children.length >= 2) box.firstChild.remove();
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, ms);
}
function syncScrollLock() {
  document.body.classList.toggle('noscroll', !$('#editor').hidden || $('#sheets').children.length > 0);
}
function openSheet({ title = '', body = '', cls = '', onClose } = {}) {
  const bd = document.createElement('div'); bd.className = 'backdrop';
  bd.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grab"></div>${title ? `<h3 class="sheet-title">${esc(title)}</h3>` : ''}<div class="sheet-body">${body}</div></div>`;
  $('#sheets').appendChild(bd);
  let closed = false;
  const api = {
    el: bd.firstElementChild, body: bd.querySelector('.sheet-body'), backdrop: bd,
    close(res) {
      if (closed) return; closed = true;
      bd.classList.add('out');
      setTimeout(() => { bd.remove(); syncScrollLock(); }, 160);
      if (onClose) onClose(res);
    },
  };
  bd.addEventListener('click', e => { if (e.target === bd) api.close(); });
  syncScrollLock();
  return api;
}
function closeTopSheet() {
  const all = $$('#sheets .backdrop:not(.out)'); const top = all[all.length - 1];
  if (top) { top.dispatchEvent(new MouseEvent('click', { bubbles: false })); return true; }
  return false;
}
function confirmDlg({ title, msg = '', ok = 'OK', danger = false }) {
  return new Promise(res => {
    let yes = false;
    const sh = openSheet({ title, cls: 'dlg', onClose: () => res(yes),
      body: `${msg ? `<p class="muted">${esc(msg)}</p>` : ''}<div class="btnrow"><button class="btn ghost" data-r="0">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${esc(ok)}</button></div>` });
    sh.el.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) { yes = b.dataset.r === '1'; sh.close(); } });
  });
}
function promptDlg({ title, label = '', value = '', ok = 'Save', type = 'text', placeholder = '', inputmode = '' }) {
  return new Promise(res => {
    let out = null;
    const sh = openSheet({ title, cls: 'dlg', onClose: () => res(out),
      body: `${label ? `<label>${esc(label)}</label>` : ''}<input class="field" type="${type}" ${inputmode ? `inputmode="${inputmode}"` : ''} value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="60"><div class="btnrow"><button class="btn ghost" data-r="0">Cancel</button><button class="btn primary" data-r="1">${esc(ok)}</button></div>` });
    const inp = $('input', sh.el);
    const go = () => { out = inp.value; sh.close(); };
    sh.el.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) { if (b.dataset.r === '1') go(); else sh.close(); } });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    setTimeout(() => { inp.focus(); inp.select(); }, 60);
  });
}
function choiceDlg(title, items, note) {
  return new Promise(res => {
    let out = null;
    const sh = openSheet({ title, cls: 'dlg', onClose: () => res(out),
      body: (note ? `<p class="muted">${esc(note)}</p>` : '') + '<div class="menu">' + items.map(i =>
        `<button class="mi ${i.danger ? 'danger' : ''} ${i.on ? 'on' : ''}" data-k="${esc(i.key)}"><span>${esc(i.label)}</span>${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</button>`).join('') + '</div>' });
    sh.el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { out = b.dataset.k; sh.close(); } });
  });
}

/* ---------- audio / haptics / wake lock ---------- */
let actx = null;
function unlockAudio() {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { /* ignore */ }
}
function beep(freq = 880, dur = 0.14, when = 0, vol = 0.35) {
  if (!actx || !S.settings.sound) return;
  const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + when;
  o.type = 'sine'; o.frequency.value = freq; o.connect(g); g.connect(actx.destination);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.start(t); o.stop(t + dur + 0.03);
}
const buzz = p => { if (S.settings.vibrate && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* ignore */ } };
let wl = null;
async function wakeOn() {
  if (!S.settings.wake || !S.active || !('wakeLock' in navigator) || wl || document.hidden) return;
  try { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); } catch (e) { wl = null; }
}
function wakeOff() { try { if (wl) wl.release(); } catch (e) { /* ignore */ } wl = null; }
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.active) wakeOn(); });

/* ---------- rest timer (timestamp based so it survives backgrounding) ---------- */
let restInt = 0, lastBeepSec = -1;
function startRest(sec) {
  if (!(sec > 0)) return;
  S.rest = { end: Date.now() + sec * 1000, total: sec, done: false, doneAt: 0 };
  lastBeepSec = -1; save(); showRestBar();
}
function adjustRest(d) {
  const r = S.rest; if (!r) return;
  if (r.done) { r.end = Date.now() + Math.max(5, d) * 1000; r.total = Math.max(5, d); r.done = false; }
  else { r.end += d * 1000; r.total = Math.max(5, r.total + d); }
  lastBeepSec = -1; save(); tickRest();
}
function stopRest() { S.rest = null; save(); hideRestBar(); }
function showRestBar() {
  const el = $('#restbar'); el.hidden = false; document.body.classList.add('has-rest');
  el.innerHTML = `<div class="rest-fill" id="rest-fill"></div><div class="rest-row">
    <button class="rbtn" data-act="rest-adj" data-d="-15">−15</button>
    <div class="rest-time"><small id="rest-lbl">REST</small><b id="rest-t">0:00</b></div>
    <button class="rbtn" data-act="rest-adj" data-d="15">+15</button>
    <button class="rbtn skip" data-act="rest-skip">Skip</button></div>`;
  if (!restInt) restInt = setInterval(tickRest, 250);
  tickRest();
}
function hideRestBar() {
  const el = $('#restbar'); el.hidden = true; el.innerHTML = ''; document.body.classList.remove('has-rest');
  clearInterval(restInt); restInt = 0;
}
function tickRest() {
  const r = S.rest; if (!r) return hideRestBar();
  const now = Date.now(), leftMs = r.end - now, left = Math.ceil(leftMs / 1000);
  const t = $('#rest-t'), fill = $('#rest-fill'), lbl = $('#rest-lbl'), bar = $('#restbar');
  if (!t) return showRestBar();
  if (leftMs > 0) {
    t.textContent = fmtClock(left); lbl.textContent = 'REST';
    fill.style.transform = `scaleX(${Math.max(0, Math.min(1, leftMs / (r.total * 1000)))})`;
    bar.classList.remove('done');
    if (left <= 3 && left !== lastBeepSec) { lastBeepSec = left; beep(660, 0.08, 0, 0.2); }
  } else {
    if (now - r.end > 12000 && !r.done) return stopRest();         // came back long after it finished
    if (!r.done) { r.done = true; r.doneAt = now; save(); beep(988, 0.16, 0); beep(988, 0.16, 0.22); beep(1318, 0.3, 0.44); buzz([200, 100, 200, 100, 300]); }
    t.textContent = 'GO!'; lbl.textContent = 'REST OVER'; fill.style.transform = 'scaleX(0)'; bar.classList.add('done');
    if (now - r.doneAt > 8000) stopRest();
  }
}
