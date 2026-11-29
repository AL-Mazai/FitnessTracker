import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { initializeDatabase } from '../src/database/initialize.ts';
import { createDatabaseRunner } from '../src/database/sqlite-types.ts';
import { createWorkoutRepository } from '../src/database/workout-data.ts';
import { createWorkoutPlanRepository } from '../src/database/workout-plan-data.ts';
import { emptyBodyMeasurements } from '../src/domain/body.ts';
import { makeWorkoutDuration, repeatWorkoutSets } from '../src/domain/workout.ts';
import type { WorkoutExercise } from '../src/domain/workout.ts';
import { adapter } from './sqlite-adapter.ts';

const day = '2025-07-04';
const now = () => new Date(2025, 6, 4, 18);
const strength: WorkoutExercise = {
  exerciseId: 'exercise-squat', name: '杠铃深蹲', category: 'legs', durationS: null,
  sets: repeatWorkoutSets(4, { weightKg: 70, reps: 12 }),
};
const profile = { ...emptyBodyMeasurements, birthDate: null, heightCm: null, bmrSex: null, weightKg: 70 };

test('v4 upgrade retains workout history and stores reusable plans separately from logged sessions', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'fitness-plan-'));
  const file = join(folder, 'fitness.db');
  let sqlite = new DatabaseSync(file);
  t.after(() => { sqlite.close(); rmSync(folder, { recursive: true, force: true }); });
  let db = adapter(sqlite);
  await initializeDatabase(db, 4);
  await db.runAsync(`
    INSERT INTO workout_sessions (
      id, local_date, time_zone, start_at_ms, end_at_ms, duration_s, activity, intensity, met_snapshot,
      met_source_snapshot, estimated_weight_kg, estimated_gross_kcal, estimated_net_kcal, estimation_version,
      created_at_ms, updated_at_ms
    ) VALUES ('old-session', ?, 'Asia/Shanghai', 0, 3600000, 3600, 'strength', 'moderate', 5,
      'legacy MET', 70, 367.5, 294, 1, 0, 0)
  `, [day]);
  await db.runAsync(`
    INSERT INTO workout_exercises (id, session_id, exercise_id, name_snapshot, category_snapshot, position)
    VALUES ('old-move', 'old-session', 'exercise-squat', '旧深蹲', 'legs', 1)
  `, []);
  await db.runAsync("INSERT INTO exercise_sets (workout_exercise_id, set_number, weight_kg, reps) VALUES ('old-move', 1, 65, 11)", []);
  await db.runAsync(`
    INSERT INTO exercises (id, name, category, source_type, created_at_ms, updated_at_ms)
    VALUES ('user-swim', '游泳', 'cardio', 'custom', 1, 1)
  `, []);

  await initializeDatabase(db);
  const run = createDatabaseRunner(async () => db);
  const plans = createWorkoutPlanRepository(run, () => now().getTime());
  const workouts = createWorkoutRepository(run, now);
  const [old] = (await workouts.getDailyWorkouts(day)).sessions;
  assert.equal(old.planName, null);
  assert.equal(old.estimate.grossKcal, 367.5);
  assert.deepEqual(old.exercises[0].sets, [{ weightKg: 65, reps: 11 }]);
  const catalog = await workouts.listExercises();
  assert.equal(catalog.find(({ name }) => name === '游泳')?.id, 'user-swim');
  assert.ok(catalog.some(({ name }) => name === '跑步'));
  const swimming: WorkoutExercise = { exerciseId: 'user-swim', name: '游泳', category: 'cardio', durationS: null, sets: [] };

  assert.deepEqual(await plans.listPlans(), []);
  await assert.rejects(plans.savePlan({ name: '', durationMinutes: 75, exercises: [strength] }), /名称/);
  await assert.rejects(plans.savePlan({ name: '腿部', durationMinutes: 75, exercises: [] }), /至少添加/);
  await assert.rejects(plans.savePlan({ name: '腿部', durationMinutes: 0, exercises: [strength] }), /总时长/);
  await assert.rejects(plans.savePlan({
    name: '步行', durationMinutes: 30, exercises: [{ ...swimming, name: '快走', exerciseId: 'exercise-walk' }],
  }), /游泳或跑步/);
  const plan = await plans.savePlan({ name: '  腿部加游泳  ', durationMinutes: 75, exercises: [strength, swimming] });
  assert.equal(plan.name, '腿部加游泳');

  sqlite.close();
  sqlite = new DatabaseSync(file);
  db = adapter(sqlite);
  await initializeDatabase(db);
  assert.deepEqual(await plans.listPlans(), [plan]);

  await workouts.saveProfile(profile);
  const sessionInput = {
    ...makeWorkoutDuration(day, 70, now()), planName: plan.name, exercises: plan.exercises, estimationMode: 'automatic' as const,
  };
  const id = await workouts.saveWorkout(sessionInput);
  const readLog = async () => (await workouts.getDailyWorkouts(day)).sessions.find((session) => session.id === id)!;
  const logged = await readLog();
  assert.equal(logged.planName, plan.name);
  assert.equal(logged.durationS, 4200);
  assert.deepEqual(logged.exercises, plan.exercises);
  assert.equal(logged.estimate.weightKg, 70);
  assert.equal(logged.estimate.met, 4.75);
  assert.equal(Math.round(logged.estimate.grossKcal!), 407);
  const range = { start: '2025-07-01', end: day };
  assert.deepEqual(await workouts.listWorkoutCalendarEntries(range), [{ localDate: day, names: [plan.name, '训练'] }]);
  assert.deepEqual(await workouts.listWorkoutCalendarEntries({ ...range, end: '2025-07-03' }), []);
  await assert.rejects(workouts.listWorkoutCalendarEntries({ ...range, end: '2025-07-05' }), /今天/);

  await workouts.saveProfile({ ...profile, weightKg: 80 });
  const nextPlan = await plans.savePlan({
    name: '腿部新版', durationMinutes: 80,
    exercises: [{ ...strength, sets: [{ weightKg: 80, reps: 8 }, { weightKg: 75, reps: 10 }] }],
  }, plan.id);
  assert.equal(nextPlan.id, plan.id);
  assert.deepEqual(await readLog(), logged);
  await plans.deletePlan(plan.id);
  assert.deepEqual(await plans.listPlans(), []);
  assert.deepEqual(await readLog(), logged);
  assert.deepEqual(await workouts.listWorkoutCalendarEntries(range), [{ localDate: day, names: [plan.name, '训练'] }]);
  await workouts.saveWorkout({ ...sessionInput, id, planName: undefined });
  assert.deepEqual(await readLog(), logged);
  assert.deepEqual(await db.getAllAsync('PRAGMA foreign_key_check', []), []);
});
