'use strict';
/* ===== backups: a share-sheet copy after a workout, and automatic sync to a secret GitHub gist ===== */
// The token is kept outside S, so it never ends up in an export, a CSV or the gist itself.
const SYNC_KEY = 'gymlog.sync';
const GIST_FILE = 'gym-log-backup.json', GIST_DESC = 'Gym Log backup';
const GH_API = 'https://api.github.com';
let SYNC = (() => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch (e) { return {}; } })();
const saveSync = () => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(SYNC)); } catch (e) { /* ignore */ } };
const syncOn = () => !!(SYNC.token && SYNC.gistId);

const backupJSON = () => JSON.stringify({ app: 'gym-log', exported: new Date().toISOString(), ...S }, null, 1);
const backupName = () => `gym-log-backup-${dayKey(Date.now())}.json`;
function markBackedUp() { S.settings.lastBackup = Date.now(); saveNow(); }

/* ---------- file backup ---------- */
/** Phones get the share sheet (iPhone: Save to Files → iCloud Drive); everything else a download.
 *  Call it straight from a tap handler: share() needs the tap's user activation. */
async function saveBackupFile() {
  const name = backupName(), text = backupJSON();
  let file = null; try { file = new File([text], name, { type: 'application/json' }); } catch (e) { /* old browser */ }
  if (file && matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Gym Log backup' }); markBackedUp(); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }      // anything else: fall back to a download
  }
  download(name, text, 'application/json'); markBackedUp(); return true;
}

/* ---------- GitHub gist sync ---------- */
async function gh(path, opts = {}) {
  const headers = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + SYNC.token, 'X-GitHub-Api-Version': '2022-11-28' };
  if (opts.body) headers['Content-Type'] = 'application/json';
  const res = await fetch(GH_API + path, { ...opts, headers, cache: 'no-store' });
  if (!res.ok) {
    const err = new Error(res.status === 401 ? 'GitHub rejected the token (expired or revoked?)'
      : res.status === 403 || res.status === 404 ? 'the token can’t reach the gist – it needs Gists: Read and write'
        : 'GitHub error ' + res.status);
    err.status = res.status; throw err;
  }
  return res.status === 204 ? null : res.json();
}
const gistBody = () => ({ description: GIST_DESC, files: { [GIST_FILE]: { content: backupJSON() } } });
async function findGist() {
  const list = await gh('/gists?per_page=100');
  return list.find(g => g.description === GIST_DESC && g.files && g.files[GIST_FILE]) || null;
}
async function readGist() {
  const g = await gh('/gists/' + SYNC.gistId), f = g.files && g.files[GIST_FILE];
  if (!f) throw new Error('the gist has no ' + GIST_FILE);
  const text = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;   // the API truncates files over 1 MB
  return JSON.parse(text);
}

let syncing = null, syncAgain = false;
/** Push everything to the gist. Safe to call often: calls made while a push is running are folded into one more push. */
function syncBackup({ quiet = true } = {}) {
  if (!syncOn()) return Promise.resolve(false);
  if (syncing) { syncAgain = true; return syncing; }
  syncing = (async () => {
    try {
      // a wiped or fresh device must not overwrite a backup that has workouts in it (GitHub keeps revisions, but still)
      if (!S.workouts.length && SYNC.count) throw new Error('no workouts on this device, so the backup was left alone');
      try { await gh('/gists/' + SYNC.gistId, { method: 'PATCH', body: JSON.stringify(gistBody()) }); }
      catch (e) {
        if (e.status !== 404) throw e;                       // gist deleted on GitHub: make a new one
        const g = await gh('/gists', { method: 'POST', body: JSON.stringify({ ...gistBody(), public: false }) }); SYNC.gistId = g.id;
      }
      Object.assign(SYNC, { last: Date.now(), count: S.workouts.length, err: '' }); saveSync(); markBackedUp();
      return true;
    } catch (e) {
      SYNC.err = e.status || e.message.startsWith('no workouts') ? e.message : 'offline – will retry'; saveSync();
      if (!quiet) toast('⚠️ Backup failed: ' + SYNC.err, 5000);
      return false;
    } finally {
      syncing = null; paintSyncStatus();
      if (syncAgain) { syncAgain = false; syncBackup(); }
    }
  })();
  return syncing;
}
/** daily safety net, for changes made outside a finished workout (templates, body weight, settings) */
function syncIfStale() { if (syncOn() && !S.active && Date.now() - (SYNC.last || 0) > DAY) syncBackup(); }

function syncStatusText() {
  if (SYNC.err) return `⚠️ Last attempt failed: ${SYNC.err}.` + (SYNC.last ? ` Last good backup ${relDay(SYNC.last).toLowerCase()} at ${fmtTime(SYNC.last)}.` : '');
  return SYNC.last ? `Last backup ${relDay(SYNC.last).toLowerCase()} at ${fmtTime(SYNC.last)} · ${SYNC.count} workout${SYNC.count === 1 ? "" : "s"}` : 'Not backed up yet';
}
function paintSyncStatus() { const el = $('#sync-status'); if (el) el.textContent = syncStatusText(); }

function syncCardHTML() {
  if (syncOn()) return `<h2>Automatic backup</h2><div class="card">
    <p class="muted">Backing up to a secret gist on GitHub after every workout. GitHub keeps every revision, so an older copy can always be recovered.</p>
    <small class="block" id="sync-status">${esc(syncStatusText())}</small>
    <div class="btnrow wrap"><button class="btn" data-act="sync-now">Back up now</button><button class="btn" data-act="sync-restore">Restore…</button><button class="btn ghost" data-act="sync-off">Disconnect</button></div>
    <small class="muted block"><a href="https://gist.github.com/${esc(SYNC.gistId)}/revisions" target="_blank" rel="noopener">View backup history on GitHub</a></small></div>`;
  return `<h2>Automatic backup</h2><div class="card">
    <p class="muted">Copy your data to a secret gist on your GitHub account after every workout, so a cleared browser or a lost phone costs nothing.
    Create a <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">fine-grained token</a> with no repository access and only
    <b>Account permissions → Gists: Read and write</b>, then paste it below. Connect the same token on another device to pick up the same backup.</p>
    <input class="field" id="sync-token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" aria-label="GitHub token">
    <button class="btn primary block" data-act="sync-connect">Connect</button>
    <small class="muted block">The token is stored on this device only and is never included in exports. A secret gist is unlisted, not private: anyone who has its link can read it.</small></div>`;
}

ACT['sync-connect'] = async el => {
  const token = ($('#sync-token').value || '').trim();
  if (!token) { toast('Paste a token first'); return; }
  el.disabled = true; el.textContent = 'Connecting…';
  SYNC = { token };
  try {
    const found = await findGist();
    if (found) {
      // a backup already exists (another device, or a reinstall): bring it in before this device writes to it
      SYNC.gistId = found.id;
      const k = await importData(await readGist(), 'Backup found on GitHub');
      if (!k) { SYNC = {}; saveSync(); toast('Not connected'); renderView(); return; }
    } else {
      const g = await gh('/gists', { method: 'POST', body: JSON.stringify({ ...gistBody(), public: false }) });
      SYNC.gistId = g.id;
    }
    saveSync();
    if (await syncBackup({ quiet: false })) toast('Connected – backing up after every workout');
  } catch (e) {
    SYNC = {}; saveSync(); toast('⚠️ Could not connect: ' + (e.status ? e.message : 'no connection to GitHub'), 5000);
  }
  renderView();
};
ACT['sync-now'] = async () => { if (await syncBackup({ quiet: false })) toast('Backed up to GitHub'); };
ACT['sync-restore'] = async () => {
  try { await importData(await readGist(), 'Restore from GitHub'); }
  catch (e) { toast('⚠️ Could not read the backup: ' + (e.status ? e.message : 'no connection to GitHub'), 5000); }
};
ACT['sync-off'] = async () => {
  if (!await confirmDlg({ title: 'Stop automatic backup?', msg: 'The gist stays on GitHub. This device forgets the token.', ok: 'Disconnect' })) return;
  SYNC = {}; saveSync(); renderView();
};
ACT['backup-file'] = async () => { if (await saveBackupFile()) { toast('Backup saved'); if (TAB === 'train' || TAB === 'settings') renderView(); } };

document.addEventListener('visibilitychange', () => { if (!document.hidden) syncIfStale(); });
