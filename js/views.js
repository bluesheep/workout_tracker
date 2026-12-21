'use strict';
/* ===== tab views: Train, History, Stats, Tools, Settings ===== */
let TAB = 'train';
const HIST = { y: new Date().getFullYear(), m: new Date().getMonth(), day: null };
const STAT = { metric: 'sessions', q: '' };
const ICONS = {
  train: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  history: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  stats: '<path d="M5 21V11M12 21V4M19 21v-7"/>',
  tools: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>',
  settings: '<path d="M3 6h9M18 6h3M3 12h3M12 12h9M3 18h11M20 18h1"/><circle cx="15" cy="6" r="2.2"/><circle cx="9" cy="12" r="2.2"/><circle cx="17" cy="18" r="2.2"/>',
};
const TABS = [['train', 'Train'], ['history', 'History'], ['stats', 'Stats'], ['tools', 'Tools'], ['settings', 'Settings']];

function renderNav() {
  $('#nav').innerHTML = TABS.map(([k, l]) =>
    `<button class="${TAB === k ? 'on' : ''}" data-act="tab" data-t="${k}" aria-label="${l}"><svg viewBox="0 0 24 24">${ICONS[k]}</svg>${l}</button>`).join('');
}
function setTab(t) { TAB = t; renderNav(); renderView(); window.scrollTo(0, 0); }
ACT.tab = el => setTab(el.dataset.t);

function renderView() {
  let h = '';
  if (S.active && TAB !== 'train') h += `<button class="card resume" data-act="tab" data-t="train"><span><b>${esc(S.active.name)}</b><small>Workout in progress</small></span><b id="resume-clock">${fmtClock((Date.now() - S.active.start) / 1000)}</b><span class="go">Resume ›</span></button>`;
  switch (TAB) {
    case 'train': h += S.active ? edHTML() : trainHTML(); break;
    case 'history': h += historyHTML(); break;
    case 'stats': h += statsHTML(); break;
    case 'tools': h += toolsHTML(); break;
    case 'settings': h += settingsHTML(); break;
  }
  setHTML($('#view'), h);
  if (TAB === 'tools') { calcPlates(); calc1RM(); }
}
setInterval(() => {   // live clocks
  if (!S.active) return;
  const t = fmtClock((Date.now() - S.active.start) / 1000);
  const a = $('#el-clock'), b = $('#resume-clock'), c = $('#el-est');
  if (a && !EDIT) a.textContent = t; if (b) b.textContent = t;
  if (c && !EDIT) c.innerHTML = timeLine(S.active);
}, 1000);

/* ============ TRAIN ============ */
function weekStreak() {
  const g = S.settings.goal || 1, cnt = {};
  S.workouts.forEach(w => { const k = weekStart(w.start); cnt[k] = (cnt[k] || 0) + 1; });
  const d = new Date(weekStart(Date.now())); let n = (cnt[d.getTime()] || 0) >= g ? 1 : 0;
  for (; ;) { d.setDate(d.getDate() - 7); if ((cnt[d.getTime()] || 0) >= g) n++; else break; }
  return n;
}
function muscleRecency() {
  const last = {}, now = Date.now();
  for (const w of S.workouts) for (const e of w.exercises) {
    for (const [m] of musclesOf(getEx(e.exId))) if (!(m in last)) last[m] = w.start;
  }
  return MUSCLES.filter(m => m !== 'Cardio' && m !== 'Full Body').map(m => {
    const d = m in last ? dayDiff(now, last[m]) : null;
    return { m, d, cls: d == null ? 'never' : d < 2 ? 'hot' : d < 4 ? 'warm' : 'ready' };
  });
}
function trainHTML() {
  const wk = weekStart(Date.now()), n = S.workouts.filter(w => w.start >= wk).length, g = S.settings.goal, streak = weekStreak();
  const dots = Array.from({ length: Math.max(g, n) }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
  const last = S.workouts[0];
  const needBackup = S.workouts.length && Date.now() - (S.settings.lastBackup || 0) > 14 * DAY;
  let h = `<h1>${new Date().getHours() < 12 ? 'Morning' : new Date().getHours() < 18 ? 'Afternoon' : 'Evening'} 👋</h1>`;
  if (!storageOK) h += `<div class="card warn">⚠️ Saving is blocked in this browser (private mode?). Your data will be lost when you close the page.</div>`;
  if (needBackup) h += `<div class="card warn"><b>Back up your data</b><p class="muted">Everything lives in this browser only. ${S.settings.lastBackup ? 'Last backup ' + relDay(S.settings.lastBackup).toLowerCase() + '.' : 'You have never exported a backup.'}</p><button class="btn sm primary" data-act="export-json">Export backup</button></div>`;
  h += `<div class="card goal"><div><small>This week</small><div class="big">${n}<span class="muted"> / ${g} sessions</span></div><div class="dots">${dots}</div></div>
    <div class="streak"><b>${streak}</b><small>week streak 🔥</small></div></div>`;
  const nx = nextInRotation();
  if (nx) h += `<div class="card next"><div><small>Up next · ${S.workouts.find(w => w.tplId && S.templates.some(t => t.rot && t.id === w.tplId)) ? 'alternating' : 'start here'}</small><div class="big">${esc(nx.name)}</div><small>${nx.ex.map(e => getEx(e.exId).name).join(' · ')}</small></div><button class="btn primary" data-act="tpl-start" data-id="${nx.id}">Start<small>~${Math.round(estTemplate(nx) / 60)} min</small></button></div>`;
  h += `<button class="btn ${nx ? 'ghost' : 'primary'} block big" data-act="start-empty">Start empty workout</button>`;
  h += `<h2>Templates</h2>`;
  const ready = t => t.ex.map(e => ({ e, g: suggestNext(e.exId, { start: Date.now(), id: '' }) })).filter(x => x.g && x.g.kind === 'up').map(x => getEx(x.e.exId).name);
  h += S.templates.length ? S.templates.map(t => `<div class="card tpl"><div class="tpl-main"><b>${esc(t.name)}</b><small>${t.ex.length} exercises · ~${Math.round(estTemplate(t) / 60)} min · ${esc(t.ex.slice(0, 3).map(e => getEx(e.exId).name).join(', '))}${t.ex.length > 3 ? '…' : ''}</small>${ready(t).length ? `<small class="gold">📈 Ready to go up: ${esc(ready(t).join(', '))}</small>` : ''}</div>
    <button class="btn sm primary" data-act="tpl-start" data-id="${t.id}">Start</button><button class="icon" data-act="tpl-menu" data-id="${t.id}" aria-label="Template options">⋯</button></div>`).join('')
    : `<p class="muted">No templates yet. Finish a workout and tick “Save as new template”.</p>`;
  h += `<h2>Days since trained</h2><div class="rec">${muscleRecency().map(r => `<span class="rc ${r.cls}"><b>${r.d == null ? '–' : r.d}</b>${r.m}</span>`).join('')}</div>`;
  if (last) h += `<h2>Last workout</h2>${workoutCard(last)}`;
  return h;
}
ACT['start-empty'] = () => startWorkout(null);
ACT['tpl-start'] = el => startWorkout(S.templates.find(t => t.id === el.dataset.id));
ACT['tpl-menu'] = async el => {
  const t = S.templates.find(x => x.id === el.dataset.id);
  const k = await choiceDlg(t.name, [{ key: 'start', label: 'Start workout' }, { key: 'rename', label: 'Rename' }, { key: 'dup', label: 'Duplicate' }, { key: 'del', label: 'Delete', danger: true }]);
  if (k === 'start') startWorkout(t);
  else if (k === 'rename') { const v = await promptDlg({ title: 'Rename template', value: t.name }); if (v && v.trim()) { t.name = v.trim(); save(); renderView(); } }
  else if (k === 'dup') { const c = clone(t); c.id = uid(); c.name += ' copy'; delete c.rot; delete c.order; S.templates.push(c); save(); renderView(); }
  else if (k === 'del' && await confirmDlg({ title: 'Delete template?', ok: 'Delete', danger: true })) { S.templates = S.templates.filter(x => x !== t); save(); renderView(); }
};

/* ============ HISTORY ============ */
function workoutCard(w) {
  const prs = Object.keys(computePRs(w)).length;
  return `<button class="card wcard" data-act="wo-open" data-id="${w.id}">
    <div class="wc-top"><b>${esc(w.name)}</b><small>${fmtDate(w.start)}</small></div>
    <div class="wc-stats"><span>⏱ ${fmtDur((w.end || w.start) - w.start)}</span>${workoutVolume(w) ? `<span>🏋️ ${fmtVol(workoutVolume(w))}</span>` : ''}${workoutDist(w) ? `<span>🚣 ${fmtDist(workoutDist(w))}</span>` : ''}<span>${workoutSets(w)} sets</span>${prs ? `<span class="gold">🏆 ${prs}</span>` : ''}</div>
    <div class="wc-ex">${esc(w.exercises.map(e => getEx(e.exId).name).join(' · '))}</div></button>`;
}
function historyHTML() {
  const { y, m } = HIST, first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate(), off = (first.getDay() + 6) % 7;
  const has = {}; S.workouts.forEach(w => { has[dayKey(w.start)] = (has[dayKey(w.start)] || 0) + 1; });
  const today = dayKey(Date.now());
  let cells = '';
  for (let i = 0; i < off; i++) cells += '<span></span>';
  for (let d = 1; d <= days; d++) {
    const k = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    cells += `<button class="cd ${has[k] ? 'has' : ''} ${k === today ? 'today' : ''} ${HIST.day === k ? 'sel' : ''}" data-act="cal-day" data-d="${k}">${d}</button>`;
  }
  const inMonth = S.workouts.filter(w => { const d = new Date(w.start); return d.getFullYear() === y && d.getMonth() === m; });
  const shown = HIST.day ? S.workouts.filter(w => dayKey(w.start) === HIST.day) : inMonth;
  return `<h1>History</h1>
    <div class="card cal"><div class="cal-h"><button class="icon" data-act="cal-nav" data-d="-1" aria-label="Previous month">‹</button><b>${first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</b><button class="icon" data-act="cal-nav" data-d="1" aria-label="Next month">›</button></div>
    <div class="cal-g dow">${'MTWTFSS'.split('').map(c => `<span>${c}</span>`).join('')}</div><div class="cal-g">${cells}</div>
    <small class="muted">${inMonth.length} workout${inMonth.length === 1 ? '' : 's'} this month${HIST.day ? ' · showing ' + HIST.day + ' (tap again to clear)' : ''}</small></div>
    <button class="btn block ghost" data-act="log-past">＋ Log a past workout</button>
    <h2>${HIST.day ? 'Selected day' : 'Workouts'}</h2>
    ${shown.length ? shown.map(workoutCard).join('') : '<p class="muted center">Nothing logged.</p>'}`;
}
ACT['cal-nav'] = el => { let m = HIST.m + +el.dataset.d, y = HIST.y; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } HIST.m = m; HIST.y = y; HIST.day = null; renderView(); };
ACT['cal-day'] = el => { HIST.day = HIST.day === el.dataset.d ? null : el.dataset.d; renderView(); };
ACT['log-past'] = () => {
  const w = newWorkout('Workout'); w.start = Math.round(Date.now() / 6e4) * 6e4 - 3600e3; w.end = w.start + 3600e3;
  openEditor(w, true);
};
ACT['wo-open'] = el => showWorkout(el.dataset.id);
function showWorkout(id) {
  const w = S.workouts.find(x => x.id === id); if (!w) return;
  const prs = computePRs(w);
  const body = w.exercises.map((e, ei) => {
    const t = getEx(e.exId).type;
    return `<div class="dx"><b>${esc(exLabel(getEx(e.exId)))}</b>${e.note ? `<div class="muted">${esc(e.note)}</div>` : ''}${e.sets.map((s, si) =>
      `<div class="ds ${s.t === 'W' ? 'w' : ''}"><span>${s.t === 'N' ? e.sets.slice(0, si + 1).filter(x => x.t !== 'W').length : s.t}</span><span>${prevTxt(t, s, true)}</span><span class="gold">${prs[ei + ':' + si] ? '🏆 ' + prs[ei + ':' + si] : ''}</span></div>`).join('')}</div>`;
  }).join('');
  const sh = openSheet({ title: w.name, cls: 'tall', body: `<p class="muted">${fmtDate(w.start)} · ${fmtTime(w.start)} · ${fmtDur((w.end || w.start) - w.start)}${workoutVolume(w) ? ' · ' + fmtVol(workoutVolume(w)) : ''}${workoutDist(w) ? ' · ' + fmtDist(workoutDist(w)) : ''} · ${workoutSets(w)} sets</p>
    ${w.notes ? `<p class="note-box">${esc(w.notes)}</p>` : ''}${body}
    <div class="btnrow wrap"><button class="btn primary" data-r="repeat">Repeat</button><button class="btn" data-r="edit">Edit</button><button class="btn" data-r="tpl">Save as template</button></div>` });
  sh.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-r]'); if (!b) return; const r = b.dataset.r;
    sh.close();
    if (r === 'repeat') repeatWorkout(w);
    else if (r === 'edit') openEditor(clone(w), false);
    else if (r === 'tpl') { S.templates.push(templateFrom(w)); save(); toast('Template saved'); renderView(); }
  });
}

/* ============ STATS ============ */
function weeklySeries(n, fn) {
  const cur = new Date(weekStart(Date.now())), res = [];
  for (let i = n - 1; i >= 0; i--) { const d = new Date(cur); d.setDate(d.getDate() - 7 * i); res.push({ ts: d.getTime(), value: 0 }); }
  const byTs = new Map(res.map(r => [r.ts, r]));
  S.workouts.forEach(w => { const b = byTs.get(weekStart(w.start)); if (b) b.value += fn(w); });
  return res;
}
function statsHTML() {
  const ws = S.workouts, now = Date.now(), monthAgo = now - 30 * DAY;
  if (!ws.length) return `<h1>Stats</h1><div class="card center muted">Log a workout and your stats will appear here.</div>`;
  const totalMs = sum(ws.map(w => (w.end || w.start) - w.start));
  const M = STAT.metric;
  const fn = M === 'sessions' ? () => 1 : M === 'volume' ? w => toDisp(workoutVolume(w)) : w => ((w.end || w.start) - w.start) / 6e4;
  const series = weeklySeries(12, fn).map(r => ({ label: fmtShort(r.ts).replace(' ', '\u00a0'), value: rnd(r.value, 0), tip: `Week of ${fmtShort(r.ts)}: <b>${Math.round(r.value).toLocaleString('en-GB')}${M === 'volume' ? ' ' + unitLbl() : M === 'time' ? ' min' : ' sessions'}</b>` }));
  const mus = {}; ws.filter(w => w.start > monthAgo).forEach(w => w.exercises.forEach(e => { const n = e.sets.filter(isWork).length; if (n) musclesOf(getEx(e.exId)).forEach(([k, f]) => { mus[k] = (mus[k] || 0) + n * f; }); }));
  const musRows = Object.entries(mus).sort((a, b) => b[1] - a[1]), mmax = musRows.length ? musRows[0][1] : 1;
  const exStat = new Map();
  ws.forEach(w => w.exercises.forEach(e => { const s = exStat.get(e.exId) || { n: 0, last: 0 }; s.n++; s.last = Math.max(s.last, w.start); exStat.set(e.exId, s); }));
  const recent = ws.slice(0, 10).flatMap(w => { const p = computePRs(w); return Object.entries(p).map(([k, l]) => { const [ei, si] = k.split(':'); const e = w.exercises[ei]; return { w, e, s: e.sets[si], l }; }); }).slice(0, 6);
  return `<h1>Stats</h1>
    <div class="tiles"><div class="tile"><b>${ws.length}</b><small>Workouts</small></div><div class="tile"><b>${ws.filter(w => w.start > monthAgo).length}</b><small>Last 30 days</small></div>
    <div class="tile"><b>${fmtVol(sum(ws.map(workoutVolume)))}</b><small>Total lifted</small></div><div class="tile"><b>${fmtDur(totalMs)}</b><small>Time training</small></div></div>
    ${liftProgressHTML()}
    <h2>Weekly</h2><div class="card"><div class="seg" id="stat-seg">${[['sessions', 'Sessions'], ['volume', 'Volume'], ['time', 'Time']].map(([k, l]) => `<button class="${M === k ? 'on' : ''}" data-act="stat-metric" data-k="${k}">${l}</button>`).join('')}</div>
    ${Charts.bars(series, { goal: M === 'sessions' ? S.settings.goal : 0, label: 'Weekly ' + M })}</div>
    <h2>Sets per muscle · 30 days</h2><div class="card bars-h">${musRows.length ? musRows.map(([k, v]) => `<div class="bh"><span>${k}</span><div><i style="width:${v / mmax * 100}%"></i></div><b>${rnd(v, 1)}</b></div>`).join('') + '<small class="muted">Secondary muscles count as ½ set (e.g. rows → biceps).</small>' : '<p class="muted">Nothing in the last 30 days.</p>'}</div>
    ${recent.length ? `<h2>Recent PRs</h2><div class="card">${recent.map(r => `<div class="prrow"><span>🏆 ${esc(getEx(r.e.exId).name)}</span><span>${prevTxt(getEx(r.e.exId).type, r.s, true)}</span><small>${fmtShort(r.w.start)}</small></div>`).join('')}</div>` : ''}
    <h2>Exercises</h2><input class="field search" type="search" placeholder="Search your exercises" data-in="statq" value="${esc(STAT.q)}"><div id="stat-exlist">${exListHTML(exStat)}</div>`;
}
/* ---------- lift progress: weighted lifts trained in the last 6 weeks ---------- */
const PROG_WINDOW = 42 * DAY, PROG_POINTS = 12;
const NEXT_TXT = { up: g => `Next: ${fmtW(g.w)} ${unitLbl()} ↑`, reps: g => `Next: ${fmtW(g.w)} ${unitLbl()}, aim ${g.reps} reps`,
  hold: g => `Next: repeat ${fmtW(g.w)} ${unitLbl()}`, deload: g => `Next: deload to ${fmtW(g.w)} ${unitLbl()}`, return: g => `Next: ease back at ${fmtW(g.w)} ${unitLbl()}` };
function liftProgress() {
  const since = Date.now() - PROG_WINDOW, ids = new Map();
  for (const w of S.workouts) if (w.start >= since) for (const e of w.exercises) if (getEx(e.exId).type === 'wr' && e.sets.some(isWork)) ids.set(e.exId, (ids.get(e.exId) || 0) + 1);
  return [...ids.entries()].map(([id, recent]) => {
    const ss = sessionsFor(id).reverse().map(x => { const work = sessionWork(x).filter(isWork), top = Math.max(0, ...work.map(s => s.w || 0)); return { x, work, top }; }).filter(r => r.top > 0);
    if (!ss.length) return null;
    const last = ss[ss.length - 1], at = last.work.filter(s => (s.w || 0) >= last.top - 1e-6), reps = at.map(s => s.r || 0);
    return { id, def: getEx(id), recent, ss, last, first: ss[0], scheme: reps.every(r => r === reps[0]) ? `${reps.length}×${reps[0]}` : reps.join('/'),
      next: suggestNext(id, { start: Date.now(), id: '' }) };
  }).filter(Boolean).sort((a, b) => b.recent - a.recent || b.last.x.w.start - a.last.x.w.start);
}
function liftProgressHTML() {
  const rows = liftProgress(); if (!rows.length) return '';
  const u = unitLbl();
  return `<h2>Lift progress · 6 weeks</h2>` + rows.map(r => {
    const delta = r.last.top - r.first.top, n = r.ss.length;
    const nxt = r.next && NEXT_TXT[r.next.kind] ? `<small class="pg-n ${r.next.kind}">${NEXT_TXT[r.next.kind](r.next)}</small>`
      : S.settings.tips && n < TIP_MIN_SESSIONS ? `<small class="pg-n muted">Next-weight tip after ${TIP_MIN_SESSIONS} sessions</small>` : '';
    return `<button class="card prog" data-act="exstat-open" data-id="${esc(r.id)}">
      <b class="pg-t">${esc(exLabel(r.def))}</b><span class="pg-l"><small class="muted">Last ${r.scheme} @ ${fmtW(r.last.top)} ${u} · ${relDay(r.last.x.w.start).toLowerCase()}</small>${nxt}</span>
      ${Charts.spark(r.ss.slice(-PROG_POINTS).map(x => x.top))}
      <span class="pg-r"><b>${fmtW(r.last.top)}<small> ${u}</small></b><small class="${delta > 0 ? 'ok' : 'muted'}">${n < 2 ? 'first' : (delta > 0 ? '+' : delta < 0 ? '−' : '±') + fmtW(Math.abs(delta)) + ' since ' + fmtShort(r.first.x.w.start)}</small></span></button>`;
  }).join('');
}
function exListHTML(map) {
  if (!map) { map = new Map(); S.workouts.forEach(w => w.exercises.forEach(e => { const s = map.get(e.exId) || { n: 0, last: 0 }; s.n++; s.last = Math.max(s.last, w.start); map.set(e.exId, s); })); }
  const q = STAT.q.toLowerCase().trim();
  const rows = [...map.entries()].map(([id, s]) => ({ id, def: getEx(id), ...s })).filter(r => !q || exLabel(r.def).toLowerCase().includes(q)).sort((a, b) => b.last - a.last);
  return rows.map(r => `<button class="card li" data-act="exstat-open" data-id="${esc(r.id)}"><span><b>${esc(exLabel(r.def))}</b><small>${esc(musLabel(r.def))} · ${r.n}×</small></span><small>${relDay(r.last)} ›</small></button>`).join('') || '<p class="muted center">No matches</p>';
}
INP.statq = el => { STAT.q = el.value; $('#stat-exlist').innerHTML = exListHTML(); };
ACT['stat-metric'] = el => { STAT.metric = el.dataset.k; renderView(); };
ACT['exstat-open'] = el => showExerciseStats(el.dataset.id);
ACT.chartpt = el => { const r = el.closest('.chart').querySelector('.chart-readout'); if (r && el.dataset.txt) r.innerHTML = el.dataset.txt; };

function exMetrics(type) {
  return type === 'cardio' ? [['split', 'Avg split'], ['dist', 'Distance'], ['time', 'Time']]
    : type === 'time' ? [['best', 'Best time'], ['total', 'Total time']]
    : type === 'bw' ? [['reps', 'Best reps'], ['max', 'Added weight'], ['vol', 'Volume']]
      : [['e1rm', 'Est. 1RM'], ['max', 'Max weight'], ['vol', 'Volume']];
}
function exStatsHTML(id, metric) {
  const def = getEx(id), type = def.type;
  const ss = sessionsFor(id).reverse().map(s => ({ ...s, work: s.sets.filter(x => x.t !== 'W') })).filter(s => s.work.length);
  if (!ss.length) return '<p class="muted">No history for this exercise yet.</p>';
  const ms = exMetrics(type); if (!ms.some(m => m[0] === metric)) metric = ms[0][0];
  if (type === 'cardio') return cardioStatsHTML(id, ss, metric, ms);
  const val = sets => ({
    e1rm: () => Math.max(...sets.map(s => e1rm(s.w || 0, s.r || 0))), max: () => Math.max(...sets.map(s => s.w || 0)),
    vol: () => sum(sets.map(s => (s.w || 0) * (s.r || 0))), reps: () => Math.max(...sets.map(s => s.r || 0)),
    best: () => Math.max(...sets.map(s => s.r || 0)), total: () => sum(sets.map(s => s.r || 0)),
  }[metric]());
  const kgMetric = ['e1rm', 'max', 'vol'].includes(metric);
  const pts = ss.map(s => { const v = val(s.work), y = kgMetric ? toDisp(v) : v; return { x: s.w.start, y: rnd(y, 1), tip: `${fmtDate(s.w.start)}: <b>${metric === 'best' || metric === 'total' ? fmtSecs(v) : fmtNum(y) + (kgMetric ? ' ' + unitLbl() : '')}</b>` }; });
  let rec = '';
  if (type !== 'time') {
    const all = ss.flatMap(s => s.work), rows = [];
    [1, 2, 3, 5, 8, 10, 12, 15].forEach(n => { const c = all.filter(s => (s.r || 0) >= n); if (c.length) { const b = Math.max(...c.map(s => s.w || 0)); rows.push(`<div class="prrow"><span>${n} rep${n > 1 ? 's' : ''}+</span><b>${type === 'bw' && !b ? 'Bodyweight' : fmtW(b) + ' ' + unitLbl()}</b></div>`); } });
    const best = Math.max(...all.map(s => e1rm(s.w || 0, s.r || 0)));
    rec = `<h4>Records</h4>${best ? `<div class="prrow"><span>Best est. 1RM</span><b>${fmtW(best)} ${unitLbl()}</b></div>` : ''}${rows.join('')}`;
  } else rec = `<h4>Records</h4><div class="prrow"><span>Best time</span><b>${fmtSecs(Math.max(...ss.flatMap(s => s.work.map(x => x.r || 0))))}</b></div>`;
  const recent = ss.slice(-5).reverse().map(s => `<div class="rs"><small>${fmtDate(s.w.start)}</small><div>${s.sets.map(x => `<span class="${x.t === 'W' ? 'w' : ''}">${prevTxt(type, x)}</span>`).join('')}</div></div>`).join('');
  return tipBox(id) + `<div class="seg">${ms.map(([k, l]) => `<button class="${metric === k ? 'on' : ''}" data-act="exmetric" data-ex="${esc(id)}" data-k="${k}">${l}</button>`).join('')}</div>
    ${Charts.line(pts, { fmtY: v => fmtNum(v), label: def.name + ' progress' })}${rec}<h4>Recent sessions</h4>${recent}`;
}
function tipBox(id) {
  const g = suggestNext(id, { start: Date.now(), id: '' }); if (!g) return '';
  const label = g.kind === 'pace' ? `${fmtDist(g.d)} @ ${fmtSplit(g.split)}/500m` : `${fmtW(g.w)} ${unitLbl()} × ${g.reps}`;
  return `<div class="tip ${g.kind}"><div class="tip-t"><span><b>${TIP_TITLE[g.kind]}</b><br><span class="tip-v">Next time: ${label}</span></span></div><small>${esc(g.why)}</small></div>`;
}
function cardioStatsHTML(id, ss, metric, ms) {
  const def = getEx(id), rows = ss.map(s => ({ s, d: sum(s.work.map(x => x.d || 0)), t: sum(s.work.map(x => x.r || 0)), dd: sum(s.work.filter(x => x.d > 0).map(x => x.d)), td: sum(s.work.filter(x => x.d > 0).map(x => x.r || 0)) }));
  const pts = rows.filter(r => metric !== 'split' || r.dd > 0).map(r => {
    const y = metric === 'split' ? r.td / r.dd * 500 : metric === 'dist' ? r.d : r.t;
    const txt = metric === 'split' ? fmtSplit(y) + ' /500m' : metric === 'dist' ? fmtDist(y) : fmtClock(y);
    return { x: r.s.w.start, y: rnd(y, 1), tip: `${fmtDate(r.s.w.start)}: <b>${txt}</b>` };
  });
  const all = ss.flatMap(s => s.work), recs = [];
  [500, 1000, 2000, 5000, 6000, 10000].forEach(n => { const c = all.filter(x => (x.d || 0) >= n && x.r > 0); if (c.length) { const b = c.reduce((a, x) => splitOf(x) < splitOf(a) ? x : a); recs.push(`<div class="prrow"><span>Best split · ${fmtDist(n)}+</span><b>${fmtSplit(splitOf(b))}</b></div>`); } });
  const far = all.reduce((a, x) => (x.d || 0) > (a.d || 0) ? x : a, all[0]);
  const recent = ss.slice(-5).reverse().map(s => `<div class="rs"><small>${fmtDate(s.w.start)}</small><div>${s.sets.map(x => `<span>${prevTxt('cardio', x, true)}</span>`).join('')}</div></div>`).join('');
  return tipBox(id) + `<div class="seg">${ms.map(([k, l]) => `<button class="${metric === k ? 'on' : ''}" data-act="exmetric" data-ex="${esc(id)}" data-k="${k}">${l}</button>`).join('')}</div>
    ${Charts.line(pts, { fmtY: metric === 'dist' ? v => fmtNum(v) : v => fmtClock(v), label: def.name + ' progress' })}
    ${metric === 'split' ? '<small class="muted">Lower is faster – a falling line means you are getting quicker.</small>' : ''}
    <h4>Records</h4>${far && far.d ? `<div class="prrow"><span>Longest piece</span><b>${fmtDist(far.d)} · ${fmtClock(far.r)}</b></div>` : ''}${recs.join('')}<h4>Recent sessions</h4>${recent}`;
}
function showExerciseStats(id) {
  openSheet({ title: exLabel(getEx(id)), cls: 'tall', body: `<div class="exstats">${exStatsHTML(id, '')}</div>` });
}
ACT.exmetric = el => { $('.exstats', el.closest('.sheet')).innerHTML = exStatsHTML(el.dataset.ex, el.dataset.k); };

/* ============ TOOLS ============ */
const PLATE_COL = { 25: '#e53935', 20: '#1e66d6', 15: '#f2c200', 10: '#2e9e4f', 5: '#e8e8e8', 2.5: '#555', 1.25: '#aaa', 45: '#1e66d6', 35: '#f2c200' };
function platesFor(target, bar, plates) {
  const side = (target - bar) / 2; if (side < 0) return { err: 'Target is below the bar weight' };
  let rem = side; const out = [];
  [...plates].sort((a, b) => b - a).forEach(p => { const n = Math.floor(rem / p + 1e-9); if (n > 0) { out.push({ p, n }); rem = rnd(rem - n * p, 4); } });
  return { out, rem: rnd(rem * 2, 3) };
}
function plateSVG(out, plates) {
  const mx = Math.max(...plates, 1); let x = 74, s = '';
  out.forEach(({ p, n }) => { for (let i = 0; i < n; i++) { const h = 28 + (p / mx) * 62, w = p >= 10 ? 13 : 9; s += `<rect x="${x}" y="${60 - h / 2}" width="${w}" height="${h}" rx="2" fill="${PLATE_COL[p] || '#8a93a6'}" stroke="rgba(0,0,0,.35)"/>`; x += w + 2; } });
  return `<svg viewBox="0 0 330 120" class="plates"><rect x="0" y="56" width="${Math.max(330, x + 30)}" height="8" rx="3" fill="#7d8594"/><rect x="60" y="30" width="8" height="60" rx="2" fill="#9aa2b1"/>${s}</svg>`;
}
function plateResult(target) {
  const bar = S.settings.bar[unitLbl()], plates = S.settings.plates[unitLbl()];
  if (!(target > 0)) return '<p class="muted">Enter a target weight.</p>';
  const r = platesFor(target, bar, plates);
  if (r.err) return `<p class="muted">${r.err}.</p>`;
  const chips = r.out.length ? r.out.map(({ p, n }) => `<span class="pchip"><i style="background:${PLATE_COL[p] || '#8a93a6'}"></i>${p} × ${n}</span>`).join('') : '<span class="muted">Just the bar</span>';
  return `${plateSVG(r.out, plates)}<div class="pchips">${chips}</div><small class="muted">Per side · bar ${bar} ${unitLbl()}${r.rem > 0 ? ` · <b class="gold">${r.rem} ${unitLbl()} can’t be loaded</b>` : ''}</small>`;
}
function plateSheet(target) {
  const sh = openSheet({ title: 'Plate calculator', body: `<label>Target weight (${unitLbl()})</label><input class="field" inputmode="decimal" id="ps-t" value="${target ? fmtNum(target) : ''}"><div id="ps-r">${plateResult(target)}</div>` });
  $('#ps-t', sh.el).addEventListener('input', e => { $('#ps-r', sh.el).innerHTML = plateResult(parseNum(e.target.value)); });
}
function calcPlates() { const i = $('#pc-t'); if (i) $('#pc-r').innerHTML = plateResult(parseNum(i.value)); }
INP.pc = () => calcPlates();
function calc1RM() {
  const w = parseNum(($('#rm-w') || {}).value), r = parseNum(($('#rm-r') || {}).value), out = $('#rm-r-out'); if (!out) return;
  if (!(w > 0) || !(r >= 1)) { out.innerHTML = '<p class="muted">Enter the weight and reps of a hard set.</p>'; return; }
  const ep = w * (1 + r / 30), br = r < 37 ? w * 36 / (37 - r) : ep, est = r === 1 ? w : (ep + br) / 2;
  const step = Math.min(...S.settings.plates[unitLbl()]) * 2, rr = x => rnd(Math.round(x / step) * step, 2);
  const tbl = [[100, 1], [95, 2], [90, 4], [85, 6], [80, 8], [75, 10], [70, 12], [65, 15], [60, 20]];
  out.innerHTML = `<div class="big center">${fmtNum(est)} <span class="muted">${unitLbl()} est. 1RM</span></div>
    <div class="pct">${tbl.map(([p, reps]) => `<div><b>${p}%</b><span>${rr(est * p / 100)}</span><small>~${reps} rep${reps > 1 ? 's' : ''}</small></div>`).join('')}</div>`;
}
INP.rm = () => calc1RM();
function bwChart() {
  const pts = S.bodyweight.slice().sort((a, b) => a.t - b.t).slice(-90).map(b => ({ x: b.t, y: rnd(toDisp(b.kg), 1), tip: `${fmtDate(b.t)}: <b>${fmtNum(toDisp(b.kg))} ${unitLbl()}</b>` }));
  return Charts.line(pts, { fmtY: v => fmtNum(v), label: 'Body weight', empty: 'Log your weight to see a trend.' });
}
function toolsHTML() {
  const bw = S.bodyweight.slice().sort((a, b) => b.t - a.t);
  return `<h1>Tools</h1>
    <h2>Quick rest timer</h2><div class="card"><div class="presets">${[30, 60, 90, 120, 180, 300].map(s => `<button class="btn" data-act="quick-timer" data-s="${s}">${fmtClock(s)}</button>`).join('')}</div></div>
    <h2>Plate calculator</h2><div class="card"><label>Target weight (${unitLbl()})</label><input class="field" id="pc-t" inputmode="decimal" data-in="pc" placeholder="e.g. ${isKg() ? 100 : 225}"><div id="pc-r"></div></div>
    <h2>1RM calculator</h2><div class="card"><div class="two"><div><label>Weight (${unitLbl()})</label><input class="field" id="rm-w" inputmode="decimal" data-in="rm"></div><div><label>Reps</label><input class="field" id="rm-r" inputmode="numeric" data-in="rm"></div></div><div id="rm-r-out"></div></div>
    <h2>Body weight</h2><div class="card">${bwChart()}
    <div class="two"><div><label>Weight (${unitLbl()})</label><input class="field" id="bw-w" inputmode="decimal" placeholder="${bw[0] ? fmtW(bw[0].kg) : ''}"></div><div><label>Date</label><input class="field" id="bw-d" type="date" value="${dayKey(Date.now())}"></div></div>
    <button class="btn primary block" data-act="bw-add">Log weight</button>
    ${bw.slice(0, 6).map(b => `<div class="prrow"><span>${fmtDate(b.t)}</span><b>${fmtW(b.kg)} ${unitLbl()}</b><button class="icon sm" data-act="bw-del" data-id="${b.id}" aria-label="Delete entry">✕</button></div>`).join('')}</div>`;
}
ACT['quick-timer'] = el => { unlockAudio(); startRest(+el.dataset.s); };
ACT['bw-add'] = () => {
  const kg = parseW($('#bw-w').value), d = $('#bw-d').value;
  if (!(kg > 0)) { toast('Enter your weight'); return; }
  const t = d ? new Date(d + 'T12:00:00').getTime() : Date.now();
  S.bodyweight.push({ id: uid(), t, kg }); save(); renderView(); toast('Logged');
};
ACT['bw-del'] = el => { S.bodyweight = S.bodyweight.filter(b => b.id !== el.dataset.id); save(); renderView(); };

/* ============ SETTINGS ============ */
const ACCENTS = ['#ff7a3d', '#a3e635', '#38bdf8', '#a78bfa', '#f472b6'];
let installEvt = null;
function sw(k, label, sub) {
  return `<label class="srow"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><span class="switch"><input type="checkbox" data-in="set" data-k="${k}" ${S.settings[k] ? 'checked' : ''}><i></i></span></label>`;
}
function settingsHTML() {
  const s = S.settings, u = unitLbl();
  return `<h1>Settings</h1>
    <div class="card"><div class="srow"><span>Units</span><div class="seg inline">${['kg', 'lb'].map(k => `<button class="${u === k ? 'on' : ''}" data-act="set-units" data-k="${k}">${k}</button>`).join('')}</div></div>
    <div class="srow"><span>Theme</span><div class="seg inline">${['auto', 'dark', 'light'].map(k => `<button class="${s.theme === k ? 'on' : ''}" data-act="set-theme" data-k="${k}">${k}</button>`).join('')}</div></div>
    <div class="srow"><span>Accent</span><div class="swatches">${ACCENTS.map(c => `<button style="background:${c}" class="${s.accent === c ? 'on' : ''}" data-act="set-accent" data-k="${c}" aria-label="Accent ${c}"></button>`).join('')}</div></div></div>
    <h2>Training</h2><div class="card">
    <div class="srow"><span>Default rest (seconds)</span><input class="field sm" inputmode="numeric" data-in="set" data-k="rest" value="${s.rest}"></div>
    <div class="srow"><span>Time budget (minutes)<small>Live workouts show whether you’ll finish in time</small></span><input class="field sm" inputmode="numeric" data-in="set" data-k="budget" value="${s.budget}"></div>${sw('tips', 'Progression tips', 'Suggests when to add weight, after 2+ sessions of an exercise')}${sw('autoRest', 'Auto-start rest timer', 'When you tick a set')}${sw('sound', 'Timer sound')}${sw('vibrate', 'Vibrate when rest ends')}${sw('wake', 'Keep screen on', 'During a workout')}
    <div class="srow"><span>Weekly session goal</span><input class="field sm" inputmode="numeric" data-in="set" data-k="goal" value="${s.goal}"></div>
    <div class="srow"><span>Bar weight (${u})</span><input class="field sm" inputmode="decimal" data-in="set" data-k="bar" value="${s.bar[u]}"></div>
    <div class="srow col"><span>Plates (${u}, per side)</span><input class="field" data-in="set" data-k="plates" value="${s.plates[u].join(', ')}"></div></div>
    <h2>Data</h2><div class="card"><p class="muted">Your data is stored only in this browser. Export a backup now and then – especially before clearing browser data.</p>
    <div class="btnrow wrap"><button class="btn" data-act="export-json">Export JSON</button><button class="btn" data-act="export-csv">Export CSV</button><button class="btn" data-act="import-json">Import…</button></div>
    <input type="file" id="import-file" accept="application/json,.json" hidden>
    <small class="muted">${S.workouts.length} workouts · last backup ${s.lastBackup ? relDay(s.lastBackup).toLowerCase() : 'never'}</small>
    ${S.customEx.length ? `<h4>My exercises</h4>${S.customEx.map(e => `<div class="prrow"><span>${esc(exLabel(e))}</span><button class="icon sm" data-act="cex-del" data-id="${e.id}" aria-label="Delete">✕</button></div>`).join('')}` : ''}
    <button class="btn block text-danger" data-act="reset-all">Delete all data</button></div>
    <h2>App</h2><div class="card">${installEvt ? '<button class="btn primary block" data-act="install">Install app</button>' : '<p class="muted">To install: use your browser’s “Add to Home Screen” (iPhone: Share → Add to Home Screen). Installed apps keep their data safer.</p>'}
    <button class="btn block ghost" data-act="force-update">Check for update / reload</button><small class="muted center block">Gym Log v${APP_VERSION}</small></div>`;
}
INP.set = el => {
  const k = el.dataset.k, u = unitLbl();
  if (el.type === 'checkbox') { S.settings[k] = el.checked; if (k === 'wake') el.checked ? wakeOn() : wakeOff(); if (k === 'sound' && el.checked) { unlockAudio(); beep(); } }
  else if (k === 'rest') { const n = parseInt(el.value); if (n >= 5) S.settings.rest = Math.min(n, 1200); }
  else if (k === 'budget') { const n = parseInt(el.value); if (n >= 10 && n <= 240) S.settings.budget = n; }
  else if (k === 'goal') { const n = parseInt(el.value); if (n >= 1 && n <= 14) S.settings.goal = n; }
  else if (k === 'bar') { const n = parseNum(el.value); if (n >= 0) S.settings.bar[u] = n; }
  else if (k === 'plates') { const a = el.value.split(/[ ,;]+/).map(parseNum).filter(n => n > 0); if (a.length) S.settings.plates[u] = a; }
  save();
};
function applyTheme() {
  const t = S.settings.theme, dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.setProperty('--ac', S.settings.accent);
  $('meta[name=theme-color]').content = dark ? '#0d0f13' : '#f3f4f7';
}
ACT['set-units'] = el => { S.settings.units = el.dataset.k; save(); renderView(); };
ACT['set-theme'] = el => { S.settings.theme = el.dataset.k; save(); applyTheme(); renderView(); };
ACT['set-accent'] = el => { S.settings.accent = el.dataset.k; save(); applyTheme(); renderView(); };
ACT.install = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; renderView(); };
ACT['force-update'] = async () => {
  try { (await navigator.serviceWorker.getRegistrations()).forEach(r => r.unregister()); (await caches.keys()).forEach(k => caches.delete(k)); } catch (e) { /* ignore */ }
  location.reload();
};
ACT['cex-del'] = async el => {
  if (!await confirmDlg({ title: 'Delete exercise?', msg: 'Past workouts keep their sets but show it as an unknown exercise.', ok: 'Delete', danger: true })) return;
  S.customEx = S.customEx.filter(e => e.id !== el.dataset.id); save(); renderView();
};
ACT['reset-all'] = async () => {
  if (!await confirmDlg({ title: 'Delete ALL data?', msg: 'All workouts, templates and settings will be erased. Export a backup first!', ok: 'Delete everything', danger: true })) return;
  S = normalizeState(null); seedTemplates(S); stopRest(); wakeOff(); saveNow(); applyTheme(); setTab('train'); toast('All data deleted');
};

/* ---------- export / import ---------- */
function download(name, text, mime) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: mime }));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}
ACT['export-json'] = () => {
  S.settings.lastBackup = Date.now(); saveNow();
  download(`gym-log-backup-${dayKey(Date.now())}.json`, JSON.stringify({ app: 'gym-log', exported: new Date().toISOString(), ...S }, null, 1), 'application/json');
  toast('Backup exported'); if (TAB === 'train' || TAB === 'settings') renderView();
};
ACT['export-csv'] = () => {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"', rows = [['date', 'workout', 'exercise', 'muscle', 'set', 'type', 'weight_kg', 'reps_or_seconds', 'distance_m', 'split_500m_s', 'est_1rm_kg', 'notes'].join(',')];
  S.workouts.slice().reverse().forEach(w => w.exercises.forEach(e => { const d = getEx(e.exId); e.sets.forEach((s, i) => rows.push([q(new Date(w.start).toISOString()), q(w.name), q(exLabel(d)), q(d.muscle), i + 1, s.t, s.w ?? '', s.r, s.d ?? '', s.d > 0 ? rnd(splitOf(s), 1) : '', d.type === 'wr' ? rnd(e1rm(s.w || 0, s.r), 1) : '', q(e.note || '')].join(','))); }));
  download(`gym-log-${dayKey(Date.now())}.csv`, rows.join('\n'), 'text/csv'); toast('CSV exported');
};
ACT['import-json'] = () => $('#import-file').click();
document.addEventListener('change', async e => {
  if (e.target.id !== 'import-file' || !e.target.files[0]) return;
  const f = e.target.files[0]; e.target.value = '';
  let d; try { d = JSON.parse(await f.text()); } catch (err) { toast('That file is not valid JSON'); return; }
  if (!d || !Array.isArray(d.workouts)) { toast('Not a Gym Log backup'); return; }
  const k = await choiceDlg('Import backup', [
    { key: 'merge', label: 'Merge', sub: 'Add anything that is missing, keep what you have' },
    { key: 'replace', label: 'Replace everything', sub: 'Overwrite all current data', danger: true }], `${d.workouts.length} workouts in file`);
  if (!k) return;
  if (k === 'replace') { S = normalizeState(d); }
  else {
    const have = (arr, id) => arr.some(x => x.id === id);
    (d.workouts || []).forEach(w => { if (!have(S.workouts, w.id)) S.workouts.push(w); });
    (d.customEx || []).forEach(x => { if (!have(S.customEx, x.id)) S.customEx.push(x); });
    (d.templates || []).forEach(x => { if (!have(S.templates, x.id)) S.templates.push(x); });
    (d.bodyweight || []).forEach(x => { if (!S.bodyweight.some(y => y.id === x.id || (y.t === x.t && y.kg === x.kg))) S.bodyweight.push(x); });
    sortWorkouts();
  }
  saveNow(); applyTheme(); renderView(); toast('Import complete');
});
