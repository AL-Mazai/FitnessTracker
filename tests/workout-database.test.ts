import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { DATABASE_VERSION, initializeDatabase } from '../src/database/initialize.ts';
import { createNutritionRepository } from '../src/database/nutrition-data.ts';
import { createDatabaseRunner } from '../src/database/sqlite-types.ts';
import { createWorkoutRepository } from '../src/database/workout-data.ts';
import { refreshBaselineSnapshot } from '../src/database/workout-profile-data.ts';
import { emptyBodyMeasurements } from '../src/domain/body.ts';
import { exerciseCategories, makeWorkoutDuration, makeWorkoutTiming, repeatWorkoutSets } from '../src/domain/workout.ts';
import type { WorkoutInput, WorkoutProfile } from '../src/domain/workout.ts';
import { adapter } from './sqlite-adapter.ts';

const today = '2025-07-04';
const tomorrow = '2025-07-05';
const now = () => new Date(2025, 6, 4, 12);
const profile: WorkoutProfile = { ...emptyBodyMeasurements, birthDate: '1990-01-01', heightCm: 175, bmrSex: 'male', weightKg: 70 };

function squatWorkout(exerciseId: string, day = today): WorkoutInput {
  return {
    ...makeWorkoutTiming(day, '23:30', '00:15'),
    activity: 'strength', intensity: 'moderate', speedKmh: null,
    exercises: [{ exerciseId, name: '杠铃深蹲', category: 'legs', durationS: null, sets: [{ weightKg: 40, reps: 8 }, { weightKg: 45.5, reps: 6 }] }],
  };
}

test('v1 upgrade preserves nutrition and reopen preserves workouts, sets and MET snapshot', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'fitness-workout-'));
  const filename = join(dir, 'data.db');
  let sqlite = new DatabaseSync(filename);
  t.after(() => { sqlite.close(); rmSync(dir, { recursive: true, force: true }); });
  let db = adapter(sqlite);
  await initializeDatabase(db, 1);
  const getVersion = () => db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  assert.equal((await getVersion())?.user_version, 1);
  assert.equal(await db.getFirstAsync('SELECT name FROM sqlite_schema WHERE name=?', ['exercises']), null);
  const run = createDatabaseRunner(async () => db);
  const nutrition = createNutritionRepository(run, now);
  sqlite.exec(`
    INSERT INTO foods (
      id, name, kcal_per_100g, protein_g_per_100g, carb_g_per_100g, fat_g_per_100g,
      source_type, is_favorite, created_at_ms, updated_at_ms
    ) VALUES ('legacy-tofu', '豆腐', 90, 8, 3, 5, 'custom', 1, 0, 0);
    INSERT INTO meal_records (
      id, local_date, meal_type, food_id, food_name_snapshot,
      kcal_per_100g_snapshot, protein_g_per_100g_snapshot, carb_g_per_100g_snapshot, fat_g_per_100g_snapshot,
      portion_g, kcal, protein_g, carb_g, fat_g, created_at_ms, updated_at_ms
    ) VALUES ('legacy-meal', '${today}', 'lunch', 'legacy-tofu', '豆腐', 90, 8, 3, 5, 150, 135, 12, 4.5, 7.5, 0, 0);
  `);
  await db.runAsync('INSERT INTO water_records (local_date, volume_ml, created_at_ms, updated_at_ms) VALUES (?, 300, 0, 0)', [today]);
  await db.runAsync('INSERT INTO user_profile (id, kcal_goal, updated_at_ms) VALUES (1, 2000, 0)', []);
  await db.runAsync('INSERT INTO daily_energy_contexts (local_date, kcal_goal, updated_at_ms) VALUES (?, 2000, 0)', [today]);

  await initializeDatabase(db);
  assert.equal((await getVersion())?.user_version, DATABASE_VERSION);
  const restored = await nutrition.getDailyIntake(today);
  assert.equal(restored.waterMl, 300);
  assert.equal(restored.goals.kcal, 2000);
  assert.deepEqual(restored.nutrition, { kcal: 135, proteinG: 12, carbG: 4.5, fatG: 7.5, fiberG: null });
  assert.equal(restored.meals[0].id, 'legacy-meal');
  assert.equal((await nutrition.searchFoods(''))[0].id, 'legacy-tofu');
  const repository = createWorkoutRepository(run, now);
  const catalog = await repository.listExercises();
  assert.equal(catalog.length, 17);
  assert.deepEqual(new Set(catalog.map(({ category }) => category)), new Set(exerciseCategories));
  const custom = await repository.createExercise('保加利亚分腿蹲', 'legs');
  await assert.rejects(repository.createExercise(custom.name, custom.category), /同名/);
  await repository.saveProfile(profile);
  const input = squatWorkout(catalog.find(({ name }) => name === '杠铃深蹲')!.id);
  const id = await repository.saveWorkout(input);
  const original = (await repository.getDailyWorkouts(today)).sessions[0];
  assert.equal(original.id, id);
  assert.equal(original.durationS, 2700);
  assert.ok(original.estimate.grossKcal !== null && Math.abs(original.estimate.grossKcal - 275.625) < 1e-9);
  assert.deepEqual(await repository.listWorkoutDates(), [today]);

  sqlite.close();
  sqlite = new DatabaseSync(filename);
  db = adapter(sqlite);
  await initializeDatabase(db);
  assert.deepEqual((await repository.getDailyWorkouts(today)).sessions, [original]);
  await repository.saveProfile({ ...profile, weightKg: 80 });
  const edited = await repository.saveWorkout({ ...input, id, exercises: [{ ...input.exercises[0], sets: [{ weightKg: 42.5, reps: 10 }] }] });
  assert.equal(edited, id);
  const saved = (await repository.getDailyWorkouts(today)).sessions[0];
  assert.deepEqual(saved.estimate, original.estimate);
  assert.deepEqual(saved.exercises[0].sets, [{ weightKg: 42.5, reps: 10 }]);
  await repository.deleteWorkout(id);
  assert.deepEqual(await repository.listWorkoutDates(), []);
  assert.deepEqual(await db.getAllAsync('SELECT id FROM exercise_sets', []), []);
  assert.deepEqual(await db.getAllAsync('PRAGMA foreign_key_check', []), []);
  assert.deepEqual(await nutrition.getDailyIntake(today), restored);
});

test('shared database queue isolates nutrition from a rolled-back workout edit', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = adapter(sqlite);
  await initializeDatabase(db);
  const run = createDatabaseRunner(async () => db);
  const workout = createWorkoutRepository(run, now);
  const nutrition = createNutritionRepository(run, now, refreshBaselineSnapshot);
  await workout.saveProfile(profile);
  const input = squatWorkout('exercise-squat');
  const id = await workout.saveWorkout(input);
  const before = await workout.getDailyWorkouts(today);
  await db.execAsync(`
    CREATE TRIGGER reject_reps BEFORE INSERT ON exercise_sets WHEN NEW.reps = 99
    BEGIN SELECT raise(ABORT, 'test rollback'); END;
  `);
  const results = await Promise.allSettled([
    workout.saveWorkout({ ...input, id, exercises: [{ ...input.exercises[0], sets: [{ weightKg: 30, reps: 99 }] }] }),
    nutrition.saveWater({ localDate: today, volumeMl: 250 }),
  ]);
  assert.deepEqual(results.map(({ status }) => status), ['rejected', 'fulfilled']);
  assert.deepEqual(await workout.getDailyWorkouts(today), before);
  assert.equal((await nutrition.getDailyIntake(today)).waterMl, 250);
});

test('historical baseline and saved estimates survive later profile changes', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = adapter(sqlite);
  await initializeDatabase(db);
  let current = now();
  const repo = createWorkoutRepository(createDatabaseRunner(async () => db), () => current);
  const input = squatWorkout('exercise-squat');
  const id = await repo.saveWorkout(input);
  assert.equal((await repo.getDailyWorkouts(today)).grossKcal, null);
  await repo.saveProfile(profile);
  assert.equal((await repo.getDailyWorkouts(today)).grossKcal, null);
  await repo.saveWorkout({ ...input, id });
  const saved = await repo.getDailyWorkouts(today);
  current = new Date(2025, 6, 5, 12);
  await repo.saveProfile({ ...profile, weightKg: 84 });
  assert.deepEqual(await repo.getDailyWorkouts(today), saved);
  assert.equal((await repo.getDailyWorkouts(tomorrow)).sessions.length, 0);
  assert.notEqual((await repo.getDailyWorkouts(tomorrow)).baselineKcal, saved.baselineKcal);
});

test('duration-only workouts persist individual sets and recalculate a changed activity using the saved weight', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = adapter(sqlite);
  await initializeDatabase(db);
  const repo = createWorkoutRepository(createDatabaseRunner(async () => db), now);
  await repo.saveProfile(profile);
  const sets = repeatWorkoutSets(4, { weightKg: 40, reps: 10 });
  const input: WorkoutInput = {
    ...makeWorkoutDuration(today, 60, now()), estimationMode: 'automatic',
    exercises: [{ exerciseId: 'exercise-bench-press', name: '杠铃卧推', category: 'chest', durationS: null, sets }],
  };
  const id = await repo.saveWorkout(input);
  const [first] = (await repo.getDailyWorkouts(today)).sessions;
  assert.deepEqual(first.exercises[0].sets, sets);
  assert.equal(first.estimate.grossKcal, 257.25);
  assert.equal(first.estimate.version, 2);

  await repo.saveProfile({ ...profile, weightKg: 80 });
  sets[3].reps = 8;
  await repo.saveWorkout({ ...input, id });
  const [edited] = (await repo.getDailyWorkouts(today)).sessions;
  assert.deepEqual(edited.estimate, first.estimate);
  assert.deepEqual(edited.exercises[0].sets, sets);
  await repo.saveWorkout({
    ...input, id, exercises: [...input.exercises,
      { exerciseId: 'exercise-run', name: '跑步机跑步', category: 'cardio', durationS: null, sets: [] }],
  });
  const updated = await repo.getDailyWorkouts(today);
  assert.equal(updated.sessions[0].estimate.weightKg, 70);
  assert.equal(updated.durationS, 3600);
  assert.equal(updated.grossKcal, 404.25);
  assert.equal(updated.netKcal, 330.75);
});
