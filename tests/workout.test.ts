import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ageOnDate,
  calculateBaseline,
  calculateEnergyBalance,
  estimateMet,
  estimateWorkout,
  estimateWorkoutForSave,
  makeWorkoutDuration,
  makeWorkoutTiming,
  repeatWorkoutSets,
  validateWorkout,
  workoutTimeFields,
} from '../src/domain/workout.ts';
import type { WorkoutExercise, WorkoutInput } from '../src/domain/workout.ts';

test('MET estimates distinguish gross exercise energy and net daily increment', () => {
  const estimate = estimateWorkout({ activity: 'strength', intensity: 'moderate', speedKmh: null, durationS: 3600, weightKg: 70 });
  assert.equal(estimate.met, 5);
  assert.equal(estimate.grossKcal, 367.5);
  assert.equal(estimate.netKcal, 294);
  assert.equal(estimate.version, 1);
});

test('missing weight leaves the workout saved as an honest estimate', () => {
  const estimate = estimateWorkout({ activity: 'run', intensity: 'moderate', speedKmh: 9, durationS: 1800, weightKg: null });
  assert.equal(estimate.weightKg, null);
  assert.equal(estimate.grossKcal, null);
  assert.equal(estimate.netKcal, null);
});

test('timing records a cross-midnight workout under its start day', () => {
  const timing = makeWorkoutTiming('2026-11-24', '23:30', '00:15');
  assert.equal(timing.localDate, '2026-11-24');
  assert.equal(timing.durationS, 45 * 60);
  assert.deepEqual(workoutTimeFields(timing), { start: '23:30', end: '00:15' });
  assert.deepEqual(workoutTimeFields({ ...timing, timeZone: 'Asia/Shanghai', startAtMs: Date.UTC(2026, 10, 24, 10), endAtMs: Date.UTC(2026, 10, 24, 11) }), { start: '18:00', end: '19:00' });
  assert.throws(() => makeWorkoutTiming('2026-11-24', '12:00', '12:00'), /大于 0/);
});

test('cardio uses cited pace references when speed is specified', () => {
  assert.deepEqual(estimateMet('cycle', 'low', 20), { met: 8, source: '2024 Adult Compendium · 01030' });
  assert.equal(estimateMet('walk', 'low', 5).met, 3.8);
  assert.equal(estimateMet('run', 'moderate', null).met, 7.5);
  assert.equal(estimateMet('strength', 'high', null).met, 6);
});

test('automatic MET uses distinct activity types across one total duration', () => {
  const timing = makeWorkoutDuration('2026-11-24', 60, new Date(2026, 10, 24, 12));
  const strength: WorkoutExercise = { exerciseId: 'exercise-bench-press', name: '杠铃卧推', category: 'chest', durationS: null, sets: repeatWorkoutSets(4, { weightKg: 40, reps: 10 }) };
  const running: WorkoutExercise = { exerciseId: 'exercise-run', name: '跑步机跑步', category: 'cardio', durationS: null, sets: [] };
  const estimate = (exercises: WorkoutExercise[], weight: number | null = 70) =>
    estimateWorkoutForSave({ ...timing, estimationMode: 'automatic', exercises }, weight);
  assert.equal(estimate([strength]).met, 3.5);
  assert.equal(estimate([running]).met, 7.5);
  assert.equal(estimate([{ ...running, exerciseId: 'custom', name: '跳绳' }]).met, 3.8);
  const mixed = estimate([strength, running, { ...strength, sets: [{ weightKg: 80, reps: 3 }] }]);
  assert.equal(mixed.met, 5.5);
  assert.equal(mixed.grossKcal, 404.25);
  assert.equal(mixed.netKcal, 330.75);
  assert.equal(mixed.version, 2);
  assert.match(mixed.source, /混合类型等时估算/);
  assert.equal(estimate([running], null).grossKcal, null);
});

test('swimming and running use their own reference MET without double-counting mixed duration', () => {
  const timing = makeWorkoutDuration('2026-11-24', 60, new Date(2026, 10, 24, 12));
  const swim: WorkoutExercise = { exerciseId: 'exercise-swim', name: '游泳', category: 'cardio', durationS: null, sets: [] };
  const run: WorkoutExercise = { ...swim, exerciseId: 'exercise-run-outdoor', name: '跑步' };
  const estimate = (exercises: WorkoutExercise[]) =>
    estimateWorkoutForSave({ ...timing, estimationMode: 'automatic', exercises }, 70);
  assert.equal(estimate([swim]).met, 6);
  assert.match(estimate([swim]).source, /18310/);
  assert.equal(estimate([run]).met, 7.5);
  assert.equal(estimate([swim, run]).met, 6.75);
  assert.equal(estimate([swim, run]).grossKcal, (estimate([swim]).grossKcal! + estimate([run]).grossKcal!) / 2);
});

test('uniform group entry expands to independent sets and validates bounds', () => {
  const sets = repeatWorkoutSets(4, { weightKg: 40, reps: 10 });
  sets[3].reps = 8;
  assert.deepEqual(sets.map(({ reps }) => reps), [10, 10, 10, 8]);
  assert.throws(() => repeatWorkoutSets(0, { weightKg: 0, reps: 10 }), /组数/);
  assert.throws(() => repeatWorkoutSets(101, { weightKg: 40, reps: 10 }), /组数/);
  assert.throws(() => repeatWorkoutSets(4, { weightKg: 40, reps: 2.5 }), /次数/);
});

test('duration-only training keeps the local date and existing timestamp anchor', () => {
  const today = '2026-11-24';
  const now = new Date(2026, 10, 24, 0, 10, 45);
  const timing = makeWorkoutDuration(today, 60, now);
  assert.equal(timing.localDate, today);
  assert.equal(timing.startAtMs, new Date(2026, 10, 24).getTime());
  assert.equal(timing.endAtMs - timing.startAtMs, 3600000);
  assert.equal(makeWorkoutDuration(today, 60, new Date(2026, 10, 25), timing), timing);
  assert.equal(makeWorkoutDuration(today, 45, now, timing).startAtMs, timing.startAtMs);
  const historical = makeWorkoutDuration('2026-11-22', 45, now);
  assert.equal(historical.startAtMs, new Date(2026, 10, 22).getTime());
  assert.throws(() => makeWorkoutDuration(today, 1441, now), /总时长/);
  const input: WorkoutInput = { ...timing, estimationMode: 'automatic', exercises: [] };
  assert.throws(() => validateWorkout(input), /至少添加/);
});

test('energy balance uses net activity and handles incomplete inputs', () => {
  const day = { sessions: [], durationS: 3600, grossKcal: 367.5, netKcal: 294, baselineKcal: 1920 };
  assert.deepEqual(calculateEnergyBalance(2000, day), { totalKcal: 2214, balanceKcal: -214 });
  assert.deepEqual(calculateEnergyBalance(null, day), { totalKcal: 2214, balanceKcal: null });
  assert.deepEqual(calculateEnergyBalance(2000, { ...day, netKcal: null }), { totalKcal: null, balanceKcal: null });
});

test('baseline uses Mifflin-St Jeor with the sedentary activity multiplier', () => {
  const baseline = calculateBaseline({ birthDate: '1990-01-01', heightCm: 175, bmrSex: 'male', weightKg: 70 }, '2026-11-24');
  assert.equal(baseline, (10 * 70 + 6.25 * 175 - 5 * 36 + 5) * 1.2);
  assert.equal(ageOnDate('1990-11-25', '2026-11-24'), 35);
  assert.equal(ageOnDate('1990-11-25', '2026-11-25'), 36);
  assert.equal(ageOnDate('2026-11-26', '2026-11-25'), null);
});

test('workout validation requires independent set data', () => {
  const timing = makeWorkoutTiming('2026-11-24', '12:00', '12:01');
  const input = { ...timing, activity: 'strength', intensity: 'moderate', speedKmh: null, exercises: [] } as const;
  assert.throws(() => validateWorkout({ ...input, exercises: [] }), /至少添加/);
  assert.doesNotThrow(() => validateWorkout({ ...input, exercises: [{ exerciseId: null, name: '深蹲', category: 'legs', durationS: null, sets: [{ weightKg: 40, reps: 8 }, { weightKg: 45, reps: 6 }] }] }));
});
