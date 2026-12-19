'use strict';
/* ===== workout editor: used for the live workout (in #view) and for editing/logging past workouts (#editor overlay) ===== */
const ACT = {};   // data-act handlers
const INP = {};   // data-in handlers
let EDIT = null;  // {w, isNew} while the overlay is open
const curW = () => EDIT ? EDIT.w : S.active;
const isLive = () => !EDIT;
const ix = el => ({ ei: +el.dataset.ei, si: +el.dataset.si });

function timeLine(w) {
  const left = estLeft(w); if (!(left > 0)) return '';
  const elapsed = (Date.now() - w.start) / 1000, total = elapsed + left, budget = (S.settings.budget || 60) * 60;
  const over = total - budget;
  return over > 60
    ? `<span class="over">⏱ ~${Math.round(left / 60)} min left · finishing ≈ ${Math.round(over / 60)} min over your ${S.settings.budget} min</span>`
    : `<span>⏱ ~${Math.round(left / 60)} min left · on track for ≈ ${Math.round(total / 60)} min</span>`;
}
function setHTML(el, html) {
  const ov = el.id === 'editor', y = ov ? el.scrollTop : window.scrollY;
  el.innerHTML = html;
  if (ov) el.scrollTop = y; else window.scrollTo(0, y);
}
function refresh() { if (EDIT) paintEditor(); else renderView(); }
function paintEditor() { setHTML($('#editor'), edHTML()); }

/* ---------- creating workouts ---------- */
function newWorkout(name) {
  const now = Date.now();
  return { id: uid(), name: name || defaultName(now), start: now, end: null, notes: '', tplId: null, exercises: [] };
}
function buildSets(id, w, tplSets, done) {
  const last = sessionsFor(id, { before: w.start, exclude: w.id })[0];
  const prevW = last ? last.sets.filter(s => s.t === 'W') : [], prevN = last ? last.sets.filter(s => s.t !== 'W') : [];
  const def = getEx(id);
  const blank = () => def.type === 'cardio' || def.type === 'time' ? [{ t: 'N' }]
    : def.type === 'wr' && def.equip === 'Barbell' ? Array.from({ length: 5 }, () => ({ t: 'N', r: progGoal(id).lo }))
    : [{ t: 'N' }, { t: 'N' }, { t: 'N' }];
  const base = tplSets && tplSets.length ? tplSets : last ? last.sets.map(s => ({ t: s.t, w: s.w, r: s.r, d: s.d })) : blank();
  let iw = 0, inn = 0;
  return base.map(b => {
    const p = (b.t === 'W' ? prevW : prevN)[b.t === 'W' ? iw++ : inn++];
    const o = { w: p ? p.w : (b.w ?? null), r: p ? p.r : (b.r ?? null), t: b.t || 'N', done: !!done };
    const dd = p ? p.d : b.d; if (def.type === 'cardio') o.d = dd ?? null;
    return o;
  });
}
function startWorkout(tpl) {
  if (S.active) { toast('Finish or discard your current workout first'); setTab('train'); return; }
  const w = newWorkout(tpl ? tpl.name : null);
  if (tpl) { w.tplId = tpl.id; tpl.ex.forEach(te => w.exercises.push({ exId: te.exId, note: null, rest: te.rest || null, sets: buildSets(te.exId, w, te.sets, false) })); }
  S.active = w; save(); wakeOn(); setTab('train');
}
function repeatWorkout(src) {
  if (S.active) { toast('Finish or discard your current workout first'); return; }
  const w = newWorkout(src.name);
  src.exercises.forEach(e => w.exercises.push({ exId: e.exId, note: null, rest: e.rest || null, sets: buildSets(e.exId, w, e.sets.map(s => ({ t: s.t, w: s.w, r: s.r, d: s.d })), false) }));
  S.active = w; save(); wakeOn(); setTab('train');
}
function addExercises(ids) {
  const w = curW();
  ids.forEach(id => w.exercises.push({ exId: id, note: null, rest: null, sets: buildSets(id, w, null, !isLive()) }));
  save(); refresh();
}
function templateFrom(c) {
  return { id: uid(), name: c.name, created: Date.now(),
    ex: c.exercises.map(e => ({ exId: e.exId, rest: e.rest || null, sets: e.sets.map(s => ({ t: s.t, w: s.w, r: s.r, ...(s.d ? { d: s.d } : {}) })) })) };
}

/* ---------- overlay (edit / log past workout) ---------- */
function openEditor(draft, isNew) {
  EDIT = { w: draft, isNew: !!isNew };
  const el = $('#editor'); el.hidden = false; el.scrollTop = 0; paintEditor(); syncScrollLock();
}
function closeEditor() { EDIT = null; const el = $('#editor'); el.hidden = true; el.innerHTML = ''; syncScrollLock(); renderView(); }

/* ---------- rendering ---------- */
function edHTML() {
  const w = curW(), live = isLive(), prs = computePRs(w);
  const sets = workoutSets(w), vol = workoutVolume(w);
  let h = '';
  if (live) {
    h += `<div class="ed-top"><input class="wname" data-in="wname" value="${esc(w.name)}" aria-label="Workout name" maxlength="60"><button class="btn primary sm" data-act="finish">Finish</button></div>
      <div class="ed-stats"><div><small>Time</small><b id="el-clock">${fmtClock((Date.now() - w.start) / 1000)}</b></div><div><small>Volume</small><b>${fmtVol(vol)}</b></div><div><small>Sets</small><b>${sets}</b></div></div><div class="timeline" id="el-est">${timeLine(w)}</div>`;
  } else {
    const mins = Math.max(1, Math.round(((w.end || w.start) - w.start) / 6e4));
    h += `<div class="ed-top"><button class="btn ghost sm" data-act="ed-cancel">Cancel</button><b>${EDIT.isNew ? 'Log workout' : 'Edit workout'}</b><button class="btn primary sm" data-act="ed-save">Save</button></div>
      <div class="card"><label>Name</label><input class="field" data-in="wname" value="${esc(w.name)}" maxlength="60">
      <div class="two"><div><label>Started</label><input class="field" type="datetime-local" data-in="wdate" value="${toLocalInput(w.start)}"></div>
      <div><label>Minutes</label><input class="field" type="number" inputmode="numeric" min="1" data-in="wdur" value="${mins}"></div></div></div>`;
  }
  w.exercises.forEach((ex, ei) => { h += exCard(w, ex, ei, prs); });
  h += `<button class="btn block big ghost" data-act="addex">＋ Add exercise</button>
    <div class="card"><label>Workout notes</label><textarea class="field" rows="2" data-in="wnotes" placeholder="How did it feel?">${esc(w.notes)}</textarea></div>`;
  h += live ? `<button class="btn block text-danger" data-act="discard">Discard workout</button>`
    : (!EDIT.isNew ? `<button class="btn block text-danger" data-act="ed-delete">Delete workout</button>` : '');
  return `<div class="ed-wrap">${h}</div>`;
}
const fmtSecs = s => s >= 60 ? fmtClock(s) : s + 's';
function prevTxt(type, p, long) {
  if (!p) return '–';
  if (type === 'time') return fmtSecs(p.r);
  if (type === 'cardio') return long ? [p.d ? fmtDist(p.d) : '', fmtClock(p.r), p.d ? fmtSplit(splitOf(p)) + '/500m' : ''].filter(Boolean).join(' · ') : (p.d ? Math.round(p.d) + 'm' : fmtClock(p.r));
  if (type === 'bw') return (p.w ? '+' + fmtW(p.w) : 'BW') + '×' + p.r;
  return fmtW(p.w) + '×' + p.r;
}
const TIP_TITLE = { up: '📈 Time to go up', reps: '🎯 Same weight, more reps', hold: '🔁 Repeat the weight', deload: '⬇️ Deload', return: '👋 Ease back in', pace: '🚣 Beat last time' };
function tipHTML(ex, ei, w, def) {
  if (!isLive()) return '';
  const g = suggestNext(ex.exId, w); if (!g) return '';
  const label = def.type === 'cardio' ? `${fmtDist(g.d)} @ ${fmtSplit(g.split)}/500m` : `${fmtW(g.w)} ${unitLbl()} × ${g.reps}`;
  const open = ex.sets.some(s => !s.done && s.t !== 'W' && (def.type === 'cardio' ? (s.d !== Math.round(g.d) || s.r !== g.r) : (Math.abs((s.w || 0) - g.w) > 1e-6 || s.r !== g.reps)));
  return `<div class="tip ${g.kind}"><div class="tip-t"><span><b>${TIP_TITLE[g.kind]}</b><br><span class="tip-v">${label}</span></span>${open ? `<button class="btn sm" data-act="applytip" data-ei="${ei}">Apply</button>` : '<small>✓ applied</small>'}</div><small>${esc(g.why)}</small></div>`;
}
function exCard(w, ex, ei, prs) {
  const def = getEx(ex.exId), prev = prevOf(ex.exId, w), t = def.type;
  const head = t === 'time' ? ['', 'SECS'] : t === 'cardio' ? ['METRES', 'TIME'] : [(t === 'bw' ? '+' : '') + unitLbl().toUpperCase(), 'REPS'];
  const rows = ex.sets.map((s, si) => setRow(ex, ei, s, si, t, prev, prs[ei + ':' + si])).join('');
  return `<section class="card ex">
    <header class="ex-h"><button class="ex-n" data-act="exstats" data-ei="${ei}"><b>${esc(exLabel(def))}</b><small>${esc(def.muscle)}${ex.rest ? ' · ⏱ ' + fmtClock(ex.rest) : ''}</small></button>
    <button class="icon" data-act="exmenu" data-ei="${ei}" aria-label="Exercise options">⋯</button></header>
    ${tipHTML(ex, ei, w, def)}
    ${ex.note != null ? `<input class="note-in" data-in="exnote" data-ei="${ei}" value="${esc(ex.note)}" placeholder="Note (seat height, tempo…)" maxlength="120">` : ''}
    <div class="sets-head ${t === 'time' ? 'tm' : ''}"><span>SET</span><span>PREVIOUS</span>${t === 'time' ? '' : `<span>${head[0]}</span>`}<span>${head[1]}</span><span></span></div>
    ${rows}
    <button class="btn block ghost sm addset" data-act="addset" data-ei="${ei}">＋ Add set</button></section>`;
}
function setRow(ex, ei, s, si, t, prev, pr) {
  const nIdx = ex.sets.slice(0, si).filter(x => x.t !== 'W').length, wIdx = ex.sets.slice(0, si).filter(x => x.t === 'W').length;
  const p = s.t === 'W' ? prev.W[wIdx] : prev.N[nIdx];
  const lab = s.t === 'N' ? nIdx + 1 : s.t;
  const d = `data-ei="${ei}" data-si="${si}"`;
  if (t === 'cardio') {
    const sp = splitOf(s), ps = splitOf(p);
    return `<div class="set cardio ${s.done ? 'done' : ''} ${pr ? 'pr' : ''} t-${s.t}">
    <button class="sn" data-act="setmenu" ${d} aria-label="Set options">${lab}</button>
    <button class="prev" data-act="useprev" ${d} ${p ? '' : 'disabled'}>${prevTxt(t, p)}</button>
    <input class="num" inputmode="numeric" data-in="d" ${d} value="${s.d ?? ''}" placeholder="${p && p.d ? Math.round(p.d) : 'm'}" aria-label="Distance in metres">
    <input class="num" inputmode="text" data-in="t" ${d} value="${s.r ? fmtClock(s.r) : ''}" placeholder="${p && p.r ? fmtClock(p.r) : 'mm:ss'}" aria-label="Time">
    <button class="chk ${s.done ? 'on' : ''}" data-act="chk" ${d} aria-label="Complete set">✓</button>
    <div class="splitline">Split <b data-split>${fmtSplit(sp)}</b> /500m${ps ? ` · last ${fmtSplit(ps)}` : ''}${pr ? ` · <span class="gold">🏆 ${pr}</span>` : ''}</div></div>`;
  }
  const wIn = t === 'time' ? '' : `<input class="num" inputmode="decimal" data-in="w" ${d} value="${esc(fmtW(s.w))}" placeholder="${p && p.w != null ? esc(fmtW(p.w)) : '–'}" aria-label="Weight">`;
  const rIn = `<input class="num ${t === 'time' ? 'span2' : ''}" inputmode="numeric" data-in="r" ${d} value="${s.r ?? ''}" placeholder="${p && p.r != null ? p.r : '–'}" aria-label="${t === 'time' ? 'Seconds' : 'Reps'}">`;
  return `<div class="set ${s.done ? 'done' : ''} ${pr ? 'pr' : ''} ${t === 'time' ? 'tm' : ''} t-${s.t}">
    <button class="sn" data-act="setmenu" ${d} aria-label="Set options">${lab}</button>
    <button class="prev" data-act="useprev" ${d} ${p ? '' : 'disabled'}>${prevTxt(t, p)}</button>${wIn}${rIn}
    <button class="chk ${s.done ? 'on' : ''}" data-act="chk" ${d} aria-label="Complete set">✓</button>
    ${pr ? `<div class="prline">🏆 ${pr}</div>` : ''}</div>`;
}

/* ---------- input handlers ---------- */
INP.wname = el => { curW().name = el.value; save(); };
INP.wnotes = el => { curW().notes = el.value; save(); };
INP.exnote = el => { curW().exercises[+el.dataset.ei].note = el.value; save(); };
INP.w = el => { const { ei, si } = ix(el); curW().exercises[ei].sets[si].w = parseW(el.value); save(); };
INP.r = el => { const { ei, si } = ix(el); const n = parseNum(el.value); curW().exercises[ei].sets[si].r = n == null ? null : Math.max(0, Math.round(n)); save(); };
INP.d = el => { const { ei, si } = ix(el); const s = curW().exercises[ei].sets[si]; const n = parseDist(el.value); s.d = n == null ? null : Math.max(0, Math.round(n)); splitLive(el, s); save(); };
INP.t = el => { const { ei, si } = ix(el); const s = curW().exercises[ei].sets[si]; const n = parseTime(el.value); s.r = n == null ? null : Math.max(0, Math.round(n)); splitLive(el, s); save(); };
function splitLive(el, s) { const b = el.closest('.set').querySelector('[data-split]'); if (b) b.textContent = fmtSplit(splitOf(s)); }
INP.wdate = el => { const w = curW(), t = new Date(el.value).getTime(); if (!isNaN(t)) { const d = (w.end || w.start) - w.start; w.start = t; w.end = t + d; save(); } };
INP.wdur = el => { const w = curW(), m = parseNum(el.value); if (m > 0) { w.end = w.start + m * 6e4; save(); } };

/* ---------- actions ---------- */
ACT.chk = el => {
  const { ei, si } = ix(el), w = curW(), ex = w.exercises[ei], s = ex.sets[si], t = getEx(ex.exId).type;
  if (!s.done) {
    const prev = prevOf(ex.exId, w);
    const nIdx = ex.sets.slice(0, si).filter(x => x.t !== 'W').length, wIdx = ex.sets.slice(0, si).filter(x => x.t === 'W').length;
    const p = s.t === 'W' ? prev.W[wIdx] : prev.N[nIdx];
    if (p) { if (s.w == null && (t === 'wr' || t === 'bw')) s.w = p.w; if (s.r == null) s.r = p.r; if (t === 'cardio' && s.d == null) s.d = p.d ?? null; }
    if (!(s.r > 0)) {
      const inp = el.closest('.set').querySelector('[data-in=r],[data-in=t]'); inp.classList.add('shake'); inp.focus();
      setTimeout(() => inp.classList.remove('shake'), 400); return;
    }
    s.done = true;
    if (isLive() && S.settings.autoRest && (t === 'wr' || t === 'bw')) { const base = ex.rest || S.settings.rest; startRest(s.t === 'W' ? Math.round(base / 2) : base); }
    const lab = computePRs(w)[ei + ':' + si];
    if (lab) { toast('🏆 ' + lab + '!'); buzz([60, 40, 60]); }
  } else s.done = false;
  save(); refresh();
};
ACT.useprev = el => {
  const { ei, si } = ix(el), w = curW(), ex = w.exercises[ei], s = ex.sets[si], prev = prevOf(ex.exId, w);
  const nIdx = ex.sets.slice(0, si).filter(x => x.t !== 'W').length, wIdx = ex.sets.slice(0, si).filter(x => x.t === 'W').length;
  const p = s.t === 'W' ? prev.W[wIdx] : prev.N[nIdx]; if (!p) return;
  s.w = p.w; s.r = p.r; if (p.d != null) s.d = p.d; save(); refresh();
};
ACT.addset = el => {
  const { ei } = ix(el), w = curW(), ex = w.exercises[ei], prev = prevOf(ex.exId, w);
  const nIdx = ex.sets.filter(x => x.t !== 'W').length, p = prev.N[nIdx], last = [...ex.sets].reverse().find(x => x.t !== 'W') || ex.sets[ex.sets.length - 1];
  const ns = { w: p ? p.w : (last ? last.w : null), r: p ? p.r : (last ? last.r : null), t: 'N', done: !isLive() };
  if (getEx(ex.exId).type === 'cardio') ns.d = p ? p.d : (last ? last.d : null);
  ex.sets.push(ns);
  save(); refresh();
};
ACT.setmenu = async el => {
  const { ei, si } = ix(el), s = curW().exercises[ei].sets[si];
  const k = await choiceDlg('Set type', [
    { key: 'N', label: 'Normal set', on: s.t === 'N' }, { key: 'W', label: 'Warm-up', on: s.t === 'W' },
    { key: 'D', label: 'Drop set', on: s.t === 'D' }, { key: 'F', label: 'To failure', on: s.t === 'F' },
    { key: 'del', label: 'Delete set', danger: true }]);
  if (!k) return;
  const ex = curW().exercises[ei];
  if (k === 'del') ex.sets.splice(si, 1); else ex.sets[si].t = k;
  save(); refresh();
};
ACT.applytip = el => {
  const w = curW(), ex = w.exercises[+el.dataset.ei], g = suggestNext(ex.exId, w); if (!g) return;
  if (getEx(ex.exId).type === 'cardio') { const s = ex.sets.find(x => !x.done); if (s) { s.d = Math.round(g.d); s.r = g.r; } }
  else ex.sets.forEach(s => { if (!s.done && s.t !== 'W') { s.w = g.w; s.r = g.reps; } });
  save(); refresh(); toast('Applied – good luck 💪');
};
function goalSheet(id) {
  const g = progGoal(id), u = unitLbl();
  const sh = openSheet({ title: 'Progression target', cls: 'dlg', body: `<p class="muted">Used for the “time to go up” guidance. Barbell lifts default to 5 × 5: hit every rep on every set and you’ll be prompted to add weight.</p>
    <div class="two"><div><label>Min reps</label><input class="field" id="g-lo" inputmode="numeric" value="${g.lo}"></div><div><label>Top reps</label><input class="field" id="g-hi" inputmode="numeric" value="${g.hi}"></div></div>
    <label>Weight step (${u})</label><input class="field" id="g-inc" inputmode="decimal" value="${fmtNum(toDisp(g.inc))}">
    ${isPlateLoaded(getEx(id)) && loadStep() ? `<small class="muted">Smallest jump your plates allow: ${fmtNum(toDisp(loadStep()))} ${u} (a pair of ${fmtNum(Math.min(...S.settings.plates[u]))} ${u}). Steps that can’t be loaded are rounded to it – add fractional plates in Settings to go smaller.</small>` : ''}
    <div class="btnrow"><button class="btn ghost" data-r="reset">Reset</button><button class="btn primary" data-r="ok">Save</button></div>` });
  sh.el.addEventListener('click', e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === 'reset') delete S.goals[id];
    else {
      const lo = parseInt($('#g-lo', sh.el).value), hi = parseInt($('#g-hi', sh.el).value), inc = parseNum($('#g-inc', sh.el).value);
      if (!(lo >= 1 && hi >= lo && inc > 0)) { toast('Check the numbers'); return; }
      S.goals[id] = { min: lo, max: hi, inc: fromDisp(inc) };
    }
    save(); sh.close(); refresh();
  });
}
ACT.exstats = el => showExerciseStats(curW().exercises[+el.dataset.ei].exId);
ACT.exmenu = async el => {
  const ei = +el.dataset.ei, w = curW(), ex = w.exercises[ei];
  const k = await choiceDlg(exLabel(getEx(ex.exId)), [
    { key: 'stats', label: 'History & records' },
    { key: 'note', label: ex.note != null ? 'Hide note' : 'Add note' },
    { key: 'rest', label: 'Rest timer for this exercise', sub: ex.rest ? fmtClock(ex.rest) : 'Default ' + fmtClock(S.settings.rest) },
    ...(getEx(ex.exId).type === 'wr' ? [{ key: 'goal', label: 'Progression target', sub: (g => (g.lo === g.hi ? g.lo : g.lo + '–' + g.hi) + ' reps · +' + fmtNum(toDisp(g.inc)) + ' ' + unitLbl())(progGoal(ex.exId)) }] : []),
    ...(getEx(ex.exId).type === 'wr' ? [{ key: 'warm', label: 'Add warm-up sets', sub: 'Ramp up to your top working weight' }, { key: 'plates', label: 'Plate calculator' }] : []),
    { key: 'replace', label: 'Replace exercise' },
    { key: 'up', label: 'Move up' }, { key: 'down', label: 'Move down' },
    { key: 'remove', label: 'Remove exercise', danger: true }]);
  if (!k) return;
  if (k === 'stats') return showExerciseStats(ex.exId);
  if (k === 'note') { ex.note = ex.note != null ? null : ''; }
  else if (k === 'rest') {
    const v = await promptDlg({ title: 'Rest timer (seconds)', value: ex.rest || S.settings.rest, type: 'number', inputmode: 'numeric', ok: 'Set' });
    if (v == null) return; const n = parseInt(v); ex.rest = n > 0 ? Math.min(n, 1200) : null;
  } else if (k === 'goal') return goalSheet(ex.exId);
  else if (k === 'warm') return addWarmups(ei);
  else if (k === 'plates') { const t = Math.max(0, ...ex.sets.map(s => s.w || 0)); return plateSheet(t ? toDisp(t) : null); }
  else if (k === 'replace') {
    return pickExercise({ title: 'Replace with…', multi: false, onDone: ids => { ex.exId = ids[0]; save(); refresh(); } });
  } else if (k === 'up' && ei > 0) [w.exercises[ei - 1], w.exercises[ei]] = [w.exercises[ei], w.exercises[ei - 1]];
  else if (k === 'down' && ei < w.exercises.length - 1) [w.exercises[ei + 1], w.exercises[ei]] = [w.exercises[ei], w.exercises[ei + 1]];
  else if (k === 'remove') {
    if (ex.sets.some(s => s.done) && !await confirmDlg({ title: 'Remove exercise?', msg: 'Its completed sets will be lost.', ok: 'Remove', danger: true })) return;
    w.exercises.splice(ei, 1);
  }
  save(); refresh();
};
function addWarmups(ei) {
  const w = curW(), ex = w.exercises[ei];
  const top = Math.max(0, ...ex.sets.filter(s => s.t !== 'W').map(s => s.w || 0));
  if (!(top > 0)) { toast('Enter a working weight first'); return; }
  const bar = barKg(), plates = S.settings.plates[unitLbl()], step = fromDisp(Math.min(...plates) * 2) || 1;
  if (top <= bar * 1.2) { toast('Working weight is close to the bar – no warm-up needed'); return; }
  const out = []; const done = !isLive();
  [[0.4, 8], [0.6, 5], [0.75, 3], [0.9, 1]].forEach(([pc, r]) => {
    const v = Math.max(Math.round(top * pc / step) * step, bar);
    if (v < top - 1e-6 && !out.some(s => Math.abs(s.w - v) < 1e-6)) out.push({ w: v, r, t: 'W', done });
  });
  ex.sets = out.concat(ex.sets.filter(s => s.t !== 'W'));
  save(); refresh(); toast('Warm-up sets added');
}
ACT.addex = () => pickExercise({ title: 'Add exercises', onDone: addExercises });

/* ---------- finishing / discarding / saving ---------- */
async function doDiscard() {
  S.active = null; stopRest(); wakeOff(); save(); renderView();
}
ACT.discard = async () => {
  if (await confirmDlg({ title: 'Discard workout?', msg: 'This workout will be deleted and nothing is saved.', ok: 'Discard', danger: true })) doDiscard();
};
ACT.finish = async () => {
  const w = S.active, c = cleanWorkout(w);
  const total = sum(w.exercises.map(e => e.sets.length)), kept = sum(c.exercises.map(e => e.sets.length)), skipped = total - kept;
  if (!c.exercises.length) {
    if (await confirmDlg({ title: 'No completed sets', msg: 'Nothing has been ticked off yet. Discard this workout?', ok: 'Discard', danger: true })) doDiscard();
    return;
  }
  c.end = Date.now();
  const prs = computePRs(c), prList = [];
  c.exercises.forEach((e, ei) => e.sets.forEach((s, si) => { const l = prs[ei + ':' + si]; if (l) prList.push(`🏆 ${exLabel(getEx(e.exId))} — ${l} · ${prevTxt(getEx(e.exId).type, s, true)}`); }));
  const tpl = w.tplId && S.templates.find(t => t.id === w.tplId);
  const sh = openSheet({ title: 'Finish workout', cls: 'tall', body: `
    <div class="sumgrid"><div><b>${fmtDur(c.end - c.start)}</b><small>Time</small></div><div><b>${fmtVol(workoutVolume(c))}</b><small>Volume</small></div><div><b>${workoutSets(c)}</b><small>Sets</small></div><div><b>${prList.length}</b><small>PRs</small></div></div>
    ${prList.length ? `<ul class="prlist">${prList.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
    ${skipped ? `<p class="muted">${skipped} unticked set${skipped > 1 ? 's' : ''} will be discarded.</p>` : ''}
    <label>Workout name</label><input class="field" id="f-name" value="${esc(c.name)}" maxlength="60">
    ${tpl ? `<label class="chkrow"><input type="checkbox" id="f-upd"> Update “${esc(tpl.name)}” template with this workout</label>` : ''}
    <label class="chkrow"><input type="checkbox" id="f-new"> Save as new template</label>
    ${syncOn() ? '' : `<label class="chkrow"><input type="checkbox" id="f-bak" ${Date.now() - (S.settings.lastBackup || 0) > 7 * DAY ? 'checked' : ''}> Save a backup copy</label>`}
    <div class="btnrow"><button class="btn ghost" data-r="0">Keep training</button><button class="btn primary" data-r="1">Save workout</button></div>`});
  sh.el.addEventListener('click', e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === '0') return sh.close();
    c.name = ($('#f-name', sh.el).value || '').trim() || c.name;
    if (tpl && $('#f-upd', sh.el) && $('#f-upd', sh.el).checked) { const n = templateFrom(c); tpl.ex = n.ex; }
    if ($('#f-new', sh.el).checked) S.templates.push(templateFrom(c));
    S.workouts.push(c); sortWorkouts();
    S.active = null; stopRest(); wakeOff(); saveNow(); sh.close();
    if ($('#f-bak', sh.el) && $('#f-bak', sh.el).checked) saveBackupFile();   // synchronous with the tap, so the share sheet is allowed
    syncBackup();
    toast(prList.length ? `Saved · 🏆 ${prList.length} PR${prList.length > 1 ? 's' : ''}!` : 'Workout saved 💪', 3200);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    renderView(); window.scrollTo(0, 0);
  });
};
ACT['ed-cancel'] = async () => {
  if (!await confirmDlg({ title: 'Discard changes?', ok: 'Discard', danger: true })) return;
  closeEditor();
};
ACT['ed-save'] = () => {
  const w = curW(), c = cleanWorkout(w);
  if (!c.exercises.length) { toast('Add at least one completed set'); return; }
  if (!c.end || c.end <= c.start) c.end = c.start + 3600e3;
  c.name = (c.name || '').trim() || defaultName(c.start);
  const i = S.workouts.findIndex(x => x.id === c.id);
  if (i >= 0) S.workouts[i] = c; else S.workouts.push(c);
  sortWorkouts(); saveNow(); closeEditor(); toast('Workout saved'); syncBackup();
};
ACT['ed-delete'] = async () => {
  if (!await confirmDlg({ title: 'Delete workout?', msg: 'This cannot be undone.', ok: 'Delete', danger: true })) return;
  S.workouts = S.workouts.filter(x => x.id !== curW().id); saveNow(); closeEditor(); toast('Workout deleted'); syncBackup();
};
ACT['rest-adj'] = el => adjustRest(+el.dataset.d);
ACT['rest-skip'] = () => stopRest();

/* ---------- exercise picker ---------- */
function pickExercise({ title = 'Add exercises', multi = true, onDone }) {
  let q = '', mus = 'All'; const sel = [];
  const usage = new Map();
  S.workouts.forEach(w => w.exercises.forEach(e => usage.set(e.exId, (usage.get(e.exId) || 0) + 1)));
  const sh = openSheet({ title, cls: 'tall', body: `
    <div class="pick-top"><input class="field search" type="search" placeholder="Search exercises" autocomplete="off">
    <div class="chips">${['All', ...MUSCLES].map(m => `<button class="chip ${m === 'All' ? 'on' : ''}" data-m="${m}">${m}</button>`).join('')}</div></div>
    <div class="plist"></div>
    ${multi ? '<div class="sheet-foot"><button class="btn primary block" data-go disabled>Add</button></div>' : ''}` });
  const list = $('.plist', sh.el), go = $('[data-go]', sh.el);
  function paint() {
    const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
    const items = allEx().filter(e => (mus === 'All' || e.muscle === mus) && toks.every(t => (e.name + ' ' + e.equip + ' ' + e.muscle).toLowerCase().includes(t)))
      .sort((a, b) => (usage.get(b.id) || 0) - (usage.get(a.id) || 0) || a.name.localeCompare(b.name));
    list.innerHTML = `<button class="pi create" data-new><span class="pn">＋ Create custom exercise${q ? ` “${esc(q)}”` : ''}</span></button>` +
      items.map(e => `<button class="pi ${sel.includes(e.id) ? 'on' : ''}" data-id="${esc(e.id)}"><span class="pn">${esc(exLabel(e))}</span><small>${esc(e.muscle)}${usage.get(e.id) ? ' · ' + usage.get(e.id) + '×' : ''}</small><i class="tick">✓</i></button>`).join('') +
      (items.length ? '' : '<p class="muted center">No matches</p>');
    if (go) { go.disabled = !sel.length; go.textContent = sel.length ? `Add ${sel.length} exercise${sel.length > 1 ? 's' : ''}` : 'Add'; }
  }
  sh.el.addEventListener('input', e => { if (e.target.matches('.search')) { q = e.target.value; paint(); } });
  sh.el.addEventListener('click', e => {
    const m = e.target.closest('[data-m]');
    if (m) { mus = m.dataset.m; $$('.chip', sh.el).forEach(c => c.classList.toggle('on', c === m)); paint(); return; }
    if (e.target.closest('[data-new]')) { createExerciseSheet(q, ex => { if (multi) { sel.push(ex.id); q = ''; $('.search', sh.el).value = ''; paint(); } else { sh.close(); onDone([ex.id]); } }); return; }
    const pi = e.target.closest('[data-id]');
    if (pi) {
      if (!multi) { sh.close(); onDone([pi.dataset.id]); return; }
      const id = pi.dataset.id, i = sel.indexOf(id); if (i >= 0) sel.splice(i, 1); else sel.push(id); paint(); return;
    }
    if (e.target.closest('[data-go]')) { sh.close(); onDone(sel.slice()); }
  });
  paint();
}
function createExerciseSheet(name, cb) {
  const sh = openSheet({ title: 'New exercise', cls: 'dlg', body: `
    <label>Name</label><input class="field" id="cx-name" value="${esc(name || '')}" maxlength="50">
    <label>Muscle group</label><select class="field" id="cx-mus">${MUSCLES.map(m => `<option>${m}</option>`).join('')}</select>
    <label>Tracking</label><select class="field" id="cx-type"><option value="wr">Weight × reps</option><option value="bw">Bodyweight reps (+ optional weight)</option><option value="time">Time (seconds)</option></select>
    <label>Equipment (optional)</label><input class="field" id="cx-eq" maxlength="30" placeholder="e.g. Cable, Machine">
    <div class="btnrow"><button class="btn ghost" data-r="0">Cancel</button><button class="btn primary" data-r="1">Create</button></div>` });
  sh.el.addEventListener('click', e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === '0') return sh.close();
    const n = $('#cx-name', sh.el).value.trim(); if (!n) { toast('Give it a name'); return; }
    const ex = { id: 'c_' + uid(), name: n, muscle: $('#cx-mus', sh.el).value, type: $('#cx-type', sh.el).value, equip: $('#cx-eq', sh.el).value.trim(), custom: true };
    S.customEx.push(ex); save(); sh.close(); cb(ex);
  });
  setTimeout(() => { const i = $('#cx-name', sh.el); if (i) i.focus(); }, 80);
}
