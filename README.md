# Gym Log

A single-page workout tracker that runs entirely in the browser. No backend, no build step, no dependencies.
Installable as a PWA and fully usable offline (handy for gym basements with no signal).

## Features

- **Fast logging** – prefilled sets from your last session, "previous" column, tap ✓ to complete. New barbell lifts default to 5 × 5.
- **Row erg / cardio** – distance + time with split per 500 m calculated live; pace and distance PRs. Also works for ski erg, running and cycling.
- **Progression** – per-exercise charts (est. 1RM, max weight, volume; split, distance and time for cardio) and rule-based "time to go up" guidance. Tips only appear once an exercise has 2+ sessions. Default barbell rule: every set at 5 reps → add weight (+2.5 kg upper body, +5 kg lower body / deadlift). Override rep targets and step per exercise (⋯ → Progression target).
- **Rest timer** – auto-starts on ✓, survives backgrounding, beeps/vibrates, −15/+15/skip.
- **PR detection** – weight, estimated 1RM, rep and pace PRs flagged live and in history.
- **Templates** – start from a template, update it when you finish. Starters: Push / Pull / Legs and an alternating **5×5 Workout A / B** (squat every session; A adds bench + rows, B adds overhead press + one set of deadlifts). The Train screen suggests whichever of A/B you did *not* do last.
- **Built for an hour** – templates show an estimated duration, and a live workout shows estimated time left against your time budget (Settings, default 60 min). Per-exercise rest times are set on the 5×5 templates (2 min squat/bench/press, 1.5 min rows, 3 min deadlift).
- **Tools** – plate calculator (with visual bar), warm-up set generator, 1RM calculator, body-weight log, quick timers.
- **Lift progress** – Stats tab lists every weighted lift trained in the last 6 weeks: current top weight with a trend sparkline, change since your first session, last set scheme (e.g. 5×5 or 5/5/4/4/3) and the next-weight tip. Tap one for the full chart.
- **History & stats** – calendar, weekly sessions/volume/time, sets per muscle, days since each muscle was trained, week streak toward your goal. Compound lifts also credit secondary muscles (e.g. rows → biceps and shoulders, bench → triceps and shoulders) as half a set; see `SECONDARY` in `js/data.js`.
- **Keep screen awake** during a workout, kg/lb, dark/light, backup/restore (JSON) and CSV export.

## Host on GitHub Pages

1. Commit and push these files to the repository root (branch `main`).
2. Repo → **Settings → Pages → Build and deployment**: Source *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. After a minute it is live at `https://<your-username>.github.io/workout_tracker/`.
4. On your phone, open the URL and **Add to Home Screen** (iPhone: Share → Add to Home Screen).

All paths are relative, so it works under any repo name. To try it locally: `python3 -m http.server` and open <http://localhost:8000>.

## Your data

Everything is stored in the browser's `localStorage` on that device only.

- Installing to the Home Screen makes browsers far less likely to evict it (Safari may clear data for sites unused for ~7 days).
- **Export a backup now and then** (Settings → Export JSON). The app nags after 14 days. Import it on another device to move your data.

## Files

| File | Purpose |
| --- | --- |
| `index.html`, `styles.css` | Shell and styling |
| `js/data.js` | Exercise library and starter templates |
| `js/core.js` | State, units, PR and progression logic, dialogs, rest timer |
| `js/editor.js` | Workout editor (live workout and editing past ones) |
| `js/views.js` | Train / History / Stats / Tools / Settings tabs |
| `js/charts.js` | Small SVG chart helpers |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline support and install metadata |

Updates are picked up in the background; the new version loads on the next launch (Settings → *Check for update / reload* forces it).
