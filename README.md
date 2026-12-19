# Gym Log

A single-page workout tracker that runs entirely in the browser. No backend, no build step, no dependencies.
Installable as a PWA and fully usable offline (handy for gym basements with no signal).

## Features

- **Fast logging** – prefilled sets from your last session, "previous" column, tap ✓ to complete. New barbell lifts default to 5 × 5.
- **Row erg / cardio** – distance + time with split per 500 m calculated live; pace and distance PRs. Also works for ski erg, running and cycling.
- **Progression** – per-exercise charts (est. 1RM, max weight, volume; split, distance and time for cardio) and rule-based "time to go up" guidance. Tips only appear once an exercise has 2+ sessions. Default barbell rule: every set at 5 reps → add weight (+2.5 kg upper body, +5 kg lower body / deadlift). Override rep targets and step per exercise (⋯ → Progression target). Suggested weights are always ones you can load: barbells snap to pairs of your smallest plate on top of the bar (add fractional plates in Settings for smaller jumps), dumbbells, cables and machines stay on the grid of the weight you last used, in steps of that exercise's increment.
- **Rest timer** – auto-starts on ✓, survives backgrounding, beeps/vibrates, −15/+15/skip.
- **PR detection** – weight, estimated 1RM, rep and pace PRs flagged live and in history.
- **Templates** – start from a template, update it when you finish. Starters: Push / Pull / Legs and an alternating **5×5 Workout A / B** (squat every session; A adds bench + rows, B adds overhead press + one set of deadlifts). The Train screen suggests whichever of A/B you did *not* do last.
- **Built for an hour** – templates show an estimated duration, and a live workout shows estimated time left against your time budget (Settings, default 60 min). Per-exercise rest times are set on the 5×5 templates (2 min squat/bench/press, 1.5 min rows, 3 min deadlift).
- **Tools** – plate calculator (with visual bar), warm-up set generator, 1RM calculator, body-weight log, quick timers.
- **History & stats** – calendar, weekly sessions/volume/time, sets per muscle, days since each muscle was trained, week streak toward your goal.
- **Keep screen awake** during a workout, kg/lb, dark/light, backup/restore (JSON) and CSV export.

## Host on GitHub Pages

1. Commit and push these files to the repository root (branch `main`).
2. Repo → **Settings → Pages → Build and deployment**: Source *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. After a minute it is live at `https://<your-username>.github.io/workout_tracker/`.
4. On your phone, open the URL and **Add to Home Screen** (iPhone: Share → Add to Home Screen).

All paths are relative, so it works under any repo name. To try it locally: `python3 -m http.server` and open <http://localhost:8000>.

## Your data

Everything is stored in the browser's `localStorage` on that device. Installing to the Home Screen makes browsers far less likely to evict it (Safari may clear data for sites unused for ~7 days). Two ways to keep a copy elsewhere:

- **Automatic backup to GitHub** (Settings → Automatic backup). After every workout, and at least daily, the app writes everything to a *secret* gist on your GitHub account; GitHub keeps every revision. Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) with no repository access and only *Account permissions → Gists: Read and write*. Connecting the same token on another device finds the backup and offers to merge it. The token is kept in its own `localStorage` entry, never in exports or the gist. Two caveats: a secret gist is unlisted, not private (anyone with its link can read it), and the token is readable by any page on the same origin – on GitHub Pages that is every project site under `<your-username>.github.io`, so keep it gists-only.
- **Backup file.** Tick *Save a backup copy* when finishing a workout (on by default once the last backup is a week old), or Settings → Export JSON. On a phone this opens the share sheet (iPhone: *Save to Files* → iCloud Drive); elsewhere it downloads. The app nags after 14 days without a backup. Import the file on another device to move your data.

## Files

| File | Purpose |
| --- | --- |
| `index.html`, `styles.css` | Shell and styling |
| `js/data.js` | Exercise library and starter templates |
| `js/core.js` | State, units, PR and progression logic, dialogs, rest timer |
| `js/editor.js` | Workout editor (live workout and editing past ones) |
| `js/views.js` | Train / History / Stats / Tools / Settings tabs |
| `js/backup.js` | Backup file (share sheet / download) and GitHub gist sync |
| `js/charts.js` | Small SVG chart helpers |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline support and install metadata |
| `tests/` | `node --test 'tests/*.test.js'` – progression maths and service-worker consistency; runs in GitHub Actions |

Updates are picked up in the background; the new version loads on the next launch (Settings → *Check for update / reload* forces it). **On every release bump `APP_VERSION` in `js/core.js` and `VERSION` in `sw.js` together** – the service worker only re-caches when its version changes, and a test fails if the two differ or a file the page loads is missing from the precache list.
