'use strict';
/* ===== Built-in exercise library + starter templates ===== */
const MUSCLES = ['Chest','Back','Shoulders','Biceps','Triceps','Quads','Hamstrings','Glutes','Calves','Core','Cardio','Full Body'];
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const exId = (name, equip) => slug(name + ' ' + equip);

// type: 'wr' = weight x reps, 'bw' = bodyweight reps (+ optional added weight), 'time' = seconds,
// 'cardio' = distance (m) + time, with split per 500m calculated (row erg, ski erg, run, bike)
const LIB = [];
(function () {
  const add = (muscle, rows) => rows.forEach(([name, equip, type]) =>
    LIB.push({ id: exId(name, equip), name, equip, muscle, type: type || 'wr' }));

  add('Chest', [
    ['Bench Press','Barbell'], ['Incline Bench Press','Barbell'], ['Decline Bench Press','Barbell'],
    ['Bench Press','Dumbbell'], ['Incline Bench Press','Dumbbell'], ['Chest Press','Machine'],
    ['Chest Fly','Machine'], ['Cable Fly','Cable'], ['Push-Up','Bodyweight','bw'], ['Chest Dip','Bodyweight','bw'],
  ]);
  add('Back', [
    ['Deadlift','Barbell'], ['Rack Pull','Barbell'], ['Pull-Up','Bodyweight','bw'], ['Chin-Up','Bodyweight','bw'],
    ['Lat Pulldown','Cable'], ['Bent-Over Row','Barbell'], ['One-Arm Row','Dumbbell'], ['Seated Row','Cable'],
    ['T-Bar Row','Barbell'], ['Chest-Supported Row','Machine'], ['Straight-Arm Pulldown','Cable'],
    ['Back Extension','Bodyweight','bw'], ['Shrug','Barbell'], ['Shrug','Dumbbell'],
  ]);
  add('Shoulders', [
    ['Overhead Press','Barbell'], ['Shoulder Press','Dumbbell'], ['Shoulder Press','Machine'], ['Arnold Press','Dumbbell'],
    ['Lateral Raise','Dumbbell'], ['Lateral Raise','Cable'], ['Front Raise','Dumbbell'], ['Rear Delt Fly','Dumbbell'],
    ['Reverse Fly','Machine'], ['Face Pull','Cable'], ['Upright Row','Barbell'],
  ]);
  add('Biceps', [
    ['Bicep Curl','Barbell'], ['Bicep Curl','Dumbbell'], ['Hammer Curl','Dumbbell'], ['Incline Curl','Dumbbell'],
    ['Preacher Curl','Barbell'], ['Bicep Curl','Cable'], ['Concentration Curl','Dumbbell'],
  ]);
  add('Triceps', [
    ['Triceps Pushdown','Cable'], ['Overhead Triceps Extension','Cable'], ['Overhead Triceps Extension','Dumbbell'],
    ['Skull Crusher','Barbell'], ['Close-Grip Bench Press','Barbell'], ['Triceps Dip','Bodyweight','bw'],
    ['Bench Dip','Bodyweight','bw'], ['Triceps Kickback','Dumbbell'],
  ]);
  add('Quads', [
    ['Squat','Barbell'], ['Front Squat','Barbell'], ['Squat','Smith Machine'], ['Leg Press','Machine'],
    ['Leg Extension','Machine'], ['Hack Squat','Machine'], ['Bulgarian Split Squat','Dumbbell'],
    ['Walking Lunge','Dumbbell'], ['Goblet Squat','Dumbbell'],
  ]);
  add('Hamstrings', [
    ['Romanian Deadlift','Barbell'], ['Romanian Deadlift','Dumbbell'], ['Lying Leg Curl','Machine'],
    ['Seated Leg Curl','Machine'], ['Stiff-Leg Deadlift','Barbell'], ['Good Morning','Barbell'], ['Nordic Curl','Bodyweight','bw'],
  ]);
  add('Glutes', [
    ['Hip Thrust','Barbell'], ['Glute Bridge','Bodyweight','bw'], ['Cable Kickback','Cable'],
    ['Hip Abduction','Machine'], ['Step-Up','Dumbbell'],
  ]);
  add('Calves', [
    ['Standing Calf Raise','Machine'], ['Seated Calf Raise','Machine'], ['Calf Raise','Leg Press'],
  ]);
  add('Core', [
    ['Plank','Bodyweight','time'], ['Side Plank','Bodyweight','time'], ['Hanging Leg Raise','Bodyweight','bw'],
    ['Cable Crunch','Cable'], ['Crunch','Bodyweight','bw'], ['Ab Wheel Rollout','Bodyweight','bw'],
    ['Russian Twist','Plate'], ['Pallof Press','Cable'], ['Dead Bug','Bodyweight','bw'],
  ]);
  add('Cardio', [
    ['Row Erg','Machine','cardio'], ['Ski Erg','Machine','cardio'], ['Running','Treadmill','cardio'], ['Cycling','Bike','cardio'],
    ['Incline Walk','Treadmill','time'], ['Stair Climber','Machine','time'], ['Cross Trainer','Machine','time'],
    ['Skipping','Rope','time'],
  ]);
  add('Full Body', [
    ['Kettlebell Swing','Kettlebell'], ['Clean and Press','Barbell'], ['Thruster','Barbell'], ['Burpee','Bodyweight','bw'],
  ]);

  // Landmine: equip is blank where the name already says it (avoids "Landmine Press (Landmine)"), and is never
  // 'Barbell', which would default these to 5x5. The two-handed landmine row is T-Bar Row, above.
  add('Shoulders', [['Landmine Press',''], ['Single-Arm Landmine Press',''], ['Half-Kneeling Landmine Press','']]);
  add('Chest', [['Landmine Squeeze Press','']]);
  add('Back', [['Meadows Row','Landmine']]);
  add('Quads', [['Landmine Squat',''], ['Landmine Hack Squat',''], ['Landmine Reverse Lunge',''], ['Landmine Lateral Lunge','']]);
  add('Hamstrings', [['Landmine Romanian Deadlift',''], ['Single-Leg Landmine Romanian Deadlift','']]);
  add('Core', [['Landmine Rotation','']]);
  add('Full Body', [['Landmine Thruster',''], ['Landmine Clean and Press','']]);
})();

// Secondary muscles for compound lifts: [name, equip, ...muscles]. Each set counts as half a set for these
// in "Sets per muscle" and resets their "Days since trained". Primary muscle stays as above.
const SECONDARY = [
  ['Bench Press','Barbell','Triceps','Shoulders'], ['Incline Bench Press','Barbell','Shoulders','Triceps'],
  ['Decline Bench Press','Barbell','Triceps'], ['Bench Press','Dumbbell','Triceps','Shoulders'],
  ['Incline Bench Press','Dumbbell','Shoulders','Triceps'], ['Chest Press','Machine','Triceps','Shoulders'],
  ['Push-Up','Bodyweight','Triceps','Shoulders'], ['Chest Dip','Bodyweight','Triceps','Shoulders'],
  ['Deadlift','Barbell','Hamstrings','Glutes'], ['Rack Pull','Barbell','Glutes','Hamstrings'],
  ['Pull-Up','Bodyweight','Biceps'], ['Chin-Up','Bodyweight','Biceps'], ['Lat Pulldown','Cable','Biceps'],
  ['Bent-Over Row','Barbell','Biceps','Shoulders'], ['One-Arm Row','Dumbbell','Biceps','Shoulders'],
  ['Seated Row','Cable','Biceps','Shoulders'], ['T-Bar Row','Barbell','Biceps','Shoulders'],
  ['Chest-Supported Row','Machine','Biceps','Shoulders'], ['Back Extension','Bodyweight','Glutes','Hamstrings'],
  ['Overhead Press','Barbell','Triceps'], ['Shoulder Press','Dumbbell','Triceps'], ['Shoulder Press','Machine','Triceps'],
  ['Arnold Press','Dumbbell','Triceps'], ['Face Pull','Cable','Back'], ['Rear Delt Fly','Dumbbell','Back'],
  ['Reverse Fly','Machine','Back'], ['Upright Row','Barbell','Back'],
  ['Close-Grip Bench Press','Barbell','Chest'], ['Triceps Dip','Bodyweight','Chest','Shoulders'],
  ['Squat','Barbell','Glutes'], ['Front Squat','Barbell','Glutes','Core'], ['Squat','Smith Machine','Glutes'],
  ['Leg Press','Machine','Glutes'], ['Hack Squat','Machine','Glutes'], ['Bulgarian Split Squat','Dumbbell','Glutes'],
  ['Walking Lunge','Dumbbell','Glutes'], ['Goblet Squat','Dumbbell','Glutes'],
  ['Romanian Deadlift','Barbell','Glutes','Back'], ['Romanian Deadlift','Dumbbell','Glutes','Back'],
  ['Stiff-Leg Deadlift','Barbell','Glutes','Back'], ['Good Morning','Barbell','Glutes','Back'],
  ['Hip Thrust','Barbell','Hamstrings'], ['Step-Up','Dumbbell','Quads'],
  ['Kettlebell Swing','Kettlebell','Glutes','Hamstrings'], ['Clean and Press','Barbell','Shoulders','Back'],
  ['Thruster','Barbell','Quads','Shoulders'],
  ['Landmine Press','','Triceps','Chest'], ['Single-Arm Landmine Press','','Triceps','Chest'],
  ['Half-Kneeling Landmine Press','','Triceps','Chest'], ['Landmine Squeeze Press','','Triceps','Shoulders'],
  ['Meadows Row','Landmine','Biceps','Shoulders'],
  ['Landmine Squat','','Glutes'], ['Landmine Hack Squat','','Glutes'], ['Landmine Reverse Lunge','','Glutes'], ['Landmine Lateral Lunge','','Glutes'],
  ['Landmine Romanian Deadlift','','Glutes','Back'], ['Single-Leg Landmine Romanian Deadlift','','Glutes','Back'],
  ['Landmine Thruster','','Quads','Shoulders'], ['Landmine Clean and Press','','Shoulders','Back'],
];
(function () {
  const byId = new Map(LIB.map(e => [e.id, e]));
  SECONDARY.forEach(([name, equip, ...m]) => { const e = byId.get(exId(name, equip)); if (e) e.sec = m; else console.warn('SECONDARY: unknown exercise', name, equip); });
})();

// [name, equip, sets, reps, restSeconds?]   rot = alternating rotation group, order = position in it
// 'v' is the seed version: templates with a higher version than the user's saved data are added once.
const SEED_VERSION = 2;
const SEED_TEMPLATES = [
  { v: 1, name: 'Push', ex: [
    ['Bench Press','Barbell',5,5], ['Shoulder Press','Dumbbell',3,10], ['Incline Bench Press','Dumbbell',3,10],
    ['Lateral Raise','Dumbbell',3,15], ['Triceps Pushdown','Cable',3,12] ] },
  { v: 1, name: 'Pull', ex: [
    ['Deadlift','Barbell',1,5], ['Pull-Up','Bodyweight',3,8], ['Bent-Over Row','Barbell',5,5],
    ['Seated Row','Cable',3,12], ['Face Pull','Cable',3,15], ['Bicep Curl','Barbell',3,10] ] },
  { v: 1, name: 'Legs', ex: [
    ['Squat','Barbell',5,5], ['Romanian Deadlift','Barbell',3,8], ['Leg Press','Machine',3,12],
    ['Lying Leg Curl','Machine',3,12], ['Standing Calf Raise','Machine',4,12] ] },
  // A/B 5x5 (squat every session, alternate the rest), built for ~1 hour including a row erg opener
  { v: 2, name: '5×5 Workout A', rot: '5x5', order: 0, ex: [
    ['Row Erg','Machine',1,null], ['Squat','Barbell',5,5,120], ['Bench Press','Barbell',5,5,120], ['Bent-Over Row','Barbell',5,5,90] ] },
  { v: 2, name: '5×5 Workout B', rot: '5x5', order: 1, ex: [
    ['Row Erg','Machine',1,null], ['Squat','Barbell',5,5,120], ['Overhead Press','Barbell',5,5,120], ['Deadlift','Barbell',1,5,180] ] },
];
