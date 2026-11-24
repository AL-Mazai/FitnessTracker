import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  calculateBaseline,
  estimateWorkout,
  makeWorkoutTiming,
  validateWorkout,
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
  const timing = makeWorkoutTiming('2026-11-24', '23:30', '00:15', 'Asia/Shanghai');
  assert.equal(timing.localDate, '2026-11-24');
  assert.equal(timing.durationS, 45 * 60);
  assert.throws(() => makeWorkoutTiming('2026-11-24', '12:00', '12:00'), /大于 0/);
});

test('baseline uses Mifflin-St Jeor with the sedentary activity multiplier', () => {
  const baseline = calculateBaseline({ birthDate: '1990-01-01', heightCm: 175, bmrSex: 'male', weightKg: 70 }, '2026-11-24');
  assert.equal(baseline, (10 * 70 + 6.25 * 175 - 5 * 36 + 5) * 1.2);
});

test('workout validation requires independent set data', () => {
  assert.throws(() => validateWorkout({ id: undefined, localDate: '2026-11-24', timeZone: 'Asia/Shanghai', startAtMs: 1, endAtMs: 61_000, durationS: 60, activity: 'strength', intensity: 'moderate', speedKmh: null, exercises: [] }), /至少添加/);
  assert.doesNotThrow(() => validateWorkout({ id: undefined, localDate: '2026-11-24', timeZone: 'Asia/Shanghai', startAtMs: 1, endAtMs: 61_000, durationS: 60, activity: 'strength', intensity: 'moderate', speedKmh: null, exercises: [{ exerciseId: null, name: '深蹲', category: 'legs', durationS: null, sets: [{ weightKg: 40, reps: 8 }, { weightKg: 45, reps: 6 }] }] }));
});
