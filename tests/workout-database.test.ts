import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { DATABASE_VERSION, initializeDatabase } from '../src/database/initialize.ts';
import { createWorkoutRepository } from '../src/database/workout-repository.ts';
import type { NutritionDatabase } from '../src/database/sqlite-types.ts';
import { makeWorkoutTiming } from '../src/domain/workout.ts';

function adapter(database: DatabaseSync): NutritionDatabase {
  return {
    async execAsync(sql: string) { database.exec(sql); },
    async runAsync(sql: string, params: Parameters<NutritionDatabase['runAsync']>[1]) { return { changes: Number(database.prepare(sql).run(...params).changes) }; },
    async getFirstAsync<Row>(sql: string, params: Parameters<NutritionDatabase['getFirstAsync']>[1]) { const row = database.prepare(sql).get(...params); return row ? { ...row } as Row : null; },
    async getAllAsync<Row>(sql: string, params: Parameters<NutritionDatabase['getAllAsync']>[1]) { return database.prepare(sql).all(...params).map((row) => ({ ...row }) as Row); },
  };
}

test('v2 migration seeds categorized exercises and persists independent sets after reopen', async (t) => {
  const database = new DatabaseSync(':memory:');
  t.after(() => database.close());
  const db = adapter(database);
  await initializeDatabase(db);
  assert.equal((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []))?.user_version, DATABASE_VERSION);
  assert.equal((await db.getAllAsync('SELECT id FROM exercises', [])).length, 15);
  const repo = createWorkoutRepository(async () => db, () => new Date(2026, 10, 24, 12));
  const squat = (await repo.listExercises('深蹲'))[0];
  const timing = makeWorkoutTiming('2026-11-24', '23:30', '00:15', 'Asia/Shanghai');
  const id = await repo.saveWorkout({
    ...timing,
    activity: 'strength', intensity: 'moderate', speedKmh: null,
    exercises: [{ exerciseId: squat.id, name: squat.name, category: squat.category, durationS: null, sets: [{ weightKg: 40, reps: 8 }, { weightKg: 45, reps: 6 }] }],
  });
  const daily = await repo.getDailyWorkouts('2026-11-24');
  assert.equal(daily.sessions[0].id, id);
  assert.deepEqual(daily.sessions[0].exercises[0].sets, [{ weightKg: 40, reps: 8 }, { weightKg: 45, reps: 6 }]);
  assert.equal(daily.sessions[0].estimate.grossKcal, null);
  await repo.deleteWorkout(id);
  assert.deepEqual((await repo.getDailyWorkouts('2026-11-24')).sessions, []);
});

test('custom exercises preserve category and workout deletion cascades actions and sets', async (t) => {
  const database = new DatabaseSync(':memory:');
  t.after(() => database.close());
  const db = adapter(database);
  await initializeDatabase(db);
  const repo = createWorkoutRepository(async () => db, () => new Date(2026, 10, 24, 12));
  const custom = await repo.createExercise('保加利亚分腿蹲', 'legs');
  const timing = makeWorkoutTiming('2026-11-24', '18:00', '19:00', 'Asia/Shanghai');
  const id = await repo.saveWorkout({ ...timing, activity: 'strength', intensity: 'high', speedKmh: null, exercises: [{ exerciseId: custom.id, name: custom.name, category: custom.category, durationS: null, sets: [{ weightKg: 12, reps: 10 }] }] });
  assert.equal((await db.getAllAsync('SELECT id FROM workout_exercises WHERE session_id=?', [id])).length, 1);
  await repo.deleteWorkout(id);
  assert.equal((await db.getAllAsync('SELECT id FROM exercise_sets', [])).length, 0);
  assert.equal((await repo.listExercises('保加利亚')).length, 1);
});
