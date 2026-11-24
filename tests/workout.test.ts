import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  calculateBaseline,
  calculateEnergyBalance,
  estimateMet,
  estimateWorkout,
  makeWorkoutTiming,
  validateWorkout,
  workoutTimeFields,
} from '../src/domain/workout.ts';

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

test('energy balance uses net activity and handles incomplete inputs', () => {
  const day = { sessions: [], durationS: 3600, grossKcal: 367.5, netKcal: 294, baselineKcal: 1920 };
  assert.deepEqual(calculateEnergyBalance(2000, day), { totalKcal: 2214, balanceKcal: -214 });
  assert.deepEqual(calculateEnergyBalance(null, day), { totalKcal: 2214, balanceKcal: null });
  assert.deepEqual(calculateEnergyBalance(2000, { ...day, netKcal: null }), { totalKcal: null, balanceKcal: null });
});

test('baseline uses Mifflin-St Jeor with the sedentary activity multiplier', () => {
  const baseline = calculateBaseline({ birthDate: '1990-01-01', heightCm: 175, bmrSex: 'male', weightKg: 70 }, '2026-11-24');
  assert.equal(baseline, (10 * 70 + 6.25 * 175 - 5 * 36 + 5) * 1.2);
});

test('workout validation requires independent set data', () => {
  const timing = makeWorkoutTiming('2026-11-24', '12:00', '12:01');
  const input = { ...timing, activity: 'strength', intensity: 'moderate', speedKmh: null, exercises: [] } as const;
  assert.throws(() => validateWorkout({ ...input, exercises: [] }), /至少添加/);
  assert.doesNotThrow(() => validateWorkout({ ...input, exercises: [{ exerciseId: null, name: '深蹲', category: 'legs', durationS: null, sets: [{ weightKg: 40, reps: 8 }, { weightKg: 45, reps: 6 }] }] }));
});
