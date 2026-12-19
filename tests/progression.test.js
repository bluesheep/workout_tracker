'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, workout, five } = require('./harness');

const SQUAT = 'squat-barbell', OHP = 'overhead-press-barbell', LAT = 'lateral-raise-dumbbell', PULLDOWN = 'lat-pulldown-cable';
const NOW = '({ start: Date.now(), id: "" })';

/** app state with the given workouts (newest first is not required: the app sorts) */
function app(workouts, extra = {}) { return load({ workouts, ...extra }); }
const next = (a, id) => a.run(`suggestNext(${JSON.stringify(id)}, ${NOW})`);

test('5x5 at every set: barbell goes up by the default step', () => {
  const a = app([workout(SQUAT, 2, five(100)), workout(SQUAT, 4, five(97.5))]);
  const g = next(a, SQUAT);
  assert.equal(g.kind, 'up');
  assert.ok(Math.abs(g.w - 105) < 1e-9);                     // lower body: +5 kg
  const o = next(app([workout(OHP, 2, five(40)), workout(OHP, 4, five(40))]), OHP);
  assert.equal(o.w, 42.5);                      // upper body: +2.5 kg
});

test('a step smaller than the plates allow still goes up (was: suggested the same weight)', () => {
  const a = app([workout(OHP, 2, five(40)), workout(OHP, 4, five(40))], { goals: { [OHP]: { min: 5, max: 5, inc: 1 } } });
  const g = next(a, OHP);
  assert.equal(g.kind, 'up');
  assert.equal(g.w, 42.5);                      // a pair of 1.25 kg plates is the smallest jump
  assert.match(g.why, /go up 2\.5 kg/);         // and the message says what is really suggested
});

test('fractional plates allow smaller barbell jumps', () => {
  const a = app([workout(OHP, 2, five(40)), workout(OHP, 4, five(40))], {
    goals: { [OHP]: { min: 5, max: 5, inc: 1 } },
    settings: { plates: { kg: [25, 20, 15, 10, 5, 2.5, 1.25, 0.5] } },
  });
  assert.equal(next(a, OHP).w, 41);
});

test('dumbbells stay on the grid of the last weight (was: rounded to barbell plate pairs)', () => {
  const wk = kg => [[kg, 12], [kg, 12], [kg, 12]];
  const a = app([workout(LAT, 2, wk(6)), workout(LAT, 4, wk(6))], { goals: { [LAT]: { min: 8, max: 12, inc: 2 } } });
  const g = next(a, LAT);
  assert.equal(g.kind, 'up');
  assert.equal(g.w, 8);                         // old code: 7.5
});

test('cable stack: 90% return weight stays on the grid', () => {
  const wk = kg => [[kg, 10], [kg, 10], [kg, 10]];
  const a = app([workout(PULLDOWN, 40, wk(50)), workout(PULLDOWN, 44, wk(50))], { goals: { [PULLDOWN]: { min: 8, max: 12, inc: 5 } } });
  const g = next(a, PULLDOWN);
  assert.equal(g.kind, 'return');
  assert.equal(g.w, 45);
});

test('deload after two misses is always lighter, never below the bar', () => {
  const miss = kg => [[kg, 5], [kg, 5], [kg, 4], [kg, 3], [kg, 3]];
  const a = app([workout(OHP, 2, miss(40)), workout(OHP, 4, miss(40))]);
  const g = next(a, OHP);
  assert.equal(g.kind, 'deload');
  assert.equal(g.w, 35);                        // 36 rounds to 35 (bar + plate pairs)
  const light = app([workout(OHP, 2, miss(22.5)), workout(OHP, 4, miss(22.5))]);
  assert.equal(next(light, OHP).w, 20);         // 20.25 would round back to 22.5 → one step down, and not below the bar
  const bar = app([workout(OHP, 2, miss(20)), workout(OHP, 4, miss(20))]);
  assert.equal(next(bar, OHP).w, 20);
});

test('pounds: barbell jumps snap to pairs of the smallest lb plate', () => {
  const a = app([workout(SQUAT, 2, five(100)), workout(SQUAT, 4, five(100))], { settings: { units: 'lb' } });
  const g = next(a, SQUAT);
  const lb = a.run(`toDisp(${g.w})`);
  assert.ok(Math.abs(lb - Math.round(lb / 5) * 5) < 1e-6, `${lb} lb is not loadable`);
  assert.ok(g.w > 100);
});

test('no tips before two sessions', () => {
  assert.equal(next(app([workout(SQUAT, 2, five(100))]), SQUAT), null);
});
