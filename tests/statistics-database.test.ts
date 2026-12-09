import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { createBodyRepository } from '../src/database/body-data.ts';
import { initializeDatabase } from '../src/database/initialize.ts';
import { createNutritionRepository } from '../src/database/nutrition-data.ts';
import { createDatabaseRunner } from '../src/database/sqlite-types.ts';
import { createStatisticsRepository } from '../src/database/statistics-data.ts';
import { createWorkoutRepository } from '../src/database/workout-data.ts';
import { refreshBaselineSnapshot } from '../src/database/workout-profile-data.ts';
import { emptyBodyMeasurements } from '../src/domain/body.ts';
import { energyBalancePeriods, recentRange, shiftDay } from '../src/domain/statistics.ts';
import { calculateEnergyBalance, makeWorkoutTiming } from '../src/domain/workout.ts';
import type { WorkoutInput } from '../src/domain/workout.ts';
import { adapter } from './sqlite-adapter.ts';

const today = '2025-07-07';
const friday = '2025-07-04';
const saturday = '2025-07-05';
const sunday = '2025-07-06';
const range = { start: friday, end: today };
const now = () => new Date(2025, 6, 7, 12);
const profile = { ...emptyBodyMeasurements, birthDate: '1990-07-07', heightCm: 175, bmrSex: 'male', weightKg: 70 } as const;
const measurements = (weightKg: number) => ({ ...emptyBodyMeasurements, weightKg });

function workout(day: string, start = '08:00', end = '09:00'): WorkoutInput {
  return {
    ...makeWorkoutTiming(day, start, end), activity: 'strength', intensity: 'moderate', speedKmh: null,
    exercises: [
      { exerciseId: 'exercise-bench-press', name: '杠铃卧推', category: 'chest', durationS: null, sets: [{ reps: 9, weightKg: 35 }] },
      { exerciseId: 'exercise-push-up', name: '俯卧撑', category: 'chest', durationS: null, sets: [{ reps: 8, weightKg: 0 }] },
      { exerciseId: 'exercise-squat', name: '杠铃深蹲', category: 'legs', durationS: null, sets: [{ reps: 6, weightKg: 50 }] },
    ],
  };
}

test('stats use meal snapshots, session estimates, local Mondays and distinct body-part sessions', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = adapter(sqlite);
  await initializeDatabase(db);
  const run = createDatabaseRunner(async () => db);
  const nutrition = createNutritionRepository(run, now, refreshBaselineSnapshot);
  const training = createWorkoutRepository(run, now);
  const stats = createStatisticsRepository(run, now);
  assert.deepEqual(await stats.getRange(range), { meals: [], workouts: [], weeks: [], bodyParts: [], body: [] });
  assert.deepEqual(await stats.getEnergyBalanceHistory(), []);
  const base = { kcal: 100, proteinG: 10, carbG: 9, fatG: 3, fiberG: 2 };
  const food = await nutrition.saveCustomFood({ name: '测试餐', per100g: base });
  await nutrition.saveMeal({ mealType: 'breakfast', localDate: friday, foodId: food.id, portionG: 50 });
  await nutrition.saveMeal({ mealType: 'lunch', localDate: friday, foodId: food.id, portionG: 100 });
  await nutrition.saveCustomFood({ name: '改版测试餐', per100g: { ...base, kcal: 500, fiberG: null } }, food.id);
  await nutrition.saveMeal({ mealType: 'dinner', localDate: today, foodId: food.id, portionG: 25 });
  await db.runAsync("UPDATE meal_records SET meal_type = 'snack' WHERE local_date = ? AND meal_type = 'dinner'", [today]);
  await nutrition.saveMeal({ mealType: 'lunch', localDate: '2025-07-03', foodId: food.id, portionG: 100 });

  const missingId = await training.saveWorkout(workout(friday));
  await training.saveProfile(profile);
  const crossMidnight = await training.saveWorkout(workout(friday, '23:30', '00:15'));
  const sundayId = await training.saveWorkout(workout(sunday));
  const todayId = await training.saveWorkout(workout(today));
  await training.saveWorkout(workout('2025-07-03'));

  const data = await stats.getRange(range);
  assert.deepEqual(data.meals.map(({ day, kcal }) => [day, kcal]), [[friday, 150], [today, 125]]);
  assert.deepEqual(data.meals[0], { day: friday, kcal: 150, proteinG: 15, carbG: 13.5, fatG: 4.5, fiberG: 3 });
  assert.equal(data.meals[1].fiberG, null);
  const knownFiber = await nutrition.saveCustomFood({ name: '零纤维测试餐', per100g: { ...base, fiberG: 0 } });
  await nutrition.saveMeal({ mealType: 'lunch', localDate: today, foodId: knownFiber.id, portionG: 100 });
  await nutrition.saveMeal({ mealType: 'lunch', localDate: saturday, foodId: knownFiber.id, portionG: 100 });
  assert.equal((await stats.getRange(range)).meals.find(({ day }) => day === today)?.fiberG, null);
  assert.equal((await stats.getRange(range)).meals.find(({ day }) => day === saturday)?.fiberG, 0);
  assert.equal(data.workouts.some(({ day }) => day === saturday), false);
  assert.deepEqual(data.workouts[0], { day: friday, sessions: 2, grossKcal: null });
  assert.equal(data.workouts[1].grossKcal, (await training.getDailyWorkouts(sunday)).grossKcal);
  assert.deepEqual(data.weeks, [{ week: '2025-06-30', sessions: 3 }, { week: today, sessions: 1 }]);
  assert.deepEqual(data.bodyParts, [{ category: 'chest', sessions: 4 }, { category: 'legs', sessions: 4 }]);
  assert.equal((await stats.getRange({ start: sunday, end: sunday })).workouts[0].sessions, 1);
  await assert.rejects(stats.getRange({ start: today, end: '2025-07-08' }), /今天/);

  await training.deleteWorkout(missingId);
  const meal = (await nutrition.getDailyIntake(friday)).meals[0];
  await nutrition.deleteMeal(meal.id);
  const edited = await stats.getRange(range);
  assert.equal(edited.meals[0].kcal, (await nutrition.getDailyIntake(friday)).nutrition.kcal);
  assert.equal(edited.workouts[0].grossKcal, (await training.getDailyWorkouts(friday)).grossKcal);
  assert.deepEqual(edited.weeks, [{ week: '2025-06-30', sessions: 2 }, { week: today, sessions: 1 }]);
  assert.deepEqual((await training.listWorkoutDates()).slice(0, 3), [today, sunday, friday]);
  assert.ok(crossMidnight && sundayId && todayId);
});

test('energy statistics match home with saved historical baseline, current profile and net workouts', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = adapter(sqlite);
  await initializeDatabase(db);
  const run = createDatabaseRunner(async () => db);
  let current = new Date(2025, 6, 4, 12);
  const clock = () => current;
  const nutrition = createNutritionRepository(run, clock, refreshBaselineSnapshot);
  const training = createWorkoutRepository(run, clock);
  const stats = createStatisticsRepository(run, clock);
  const food = await nutrition.saveCustomFood({
    name: '测试餐', per100g: { kcal: 200, proteinG: 10, carbG: 25, fatG: 5, fiberG: null },
  });
  await training.saveWorkout(workout(friday));
  await training.saveProfile(profile);
  await nutrition.saveMeal({ mealType: 'breakfast', localDate: friday, foodId: food.id, portionG: 100 });
  await training.saveWorkout(workout(friday, '10:00', '11:00'));
  assert.deepEqual(await stats.getEnergyBalanceHistory(), [{ day: friday, balanceKcal: null }]);
  const unknownWorkout = (await training.getDailyWorkouts(friday)).sessions[0];
  await training.deleteWorkout(unknownWorkout.id);
  const fridaySummary = await training.getDailyWorkouts(friday);

  current = now();
  await training.saveProfile({ ...profile, weightKg: 75 });
  await nutrition.saveMeal({ mealType: 'breakfast', localDate: today, foodId: food.id, portionG: 1050 });
  await nutrition.saveMeal({ mealType: 'breakfast', localDate: saturday, foodId: food.id, portionG: 100 });
  await training.saveWorkout(workout(sunday));
  await db.runAsync('UPDATE daily_energy_contexts SET baseline_kcal = ? WHERE local_date = ?', [1000, today]);

  const todaySummary = await training.getDailyWorkouts(today);
  assert.deepEqual(await stats.getEnergyBalanceHistory(), [
    { day: today, balanceKcal: calculateEnergyBalance(2100, todaySummary).balanceKcal },
    { day: saturday, balanceKcal: null },
    { day: friday, balanceKcal: calculateEnergyBalance(200, fridaySummary).balanceKcal },
  ]);
  assert.equal(fridaySummary.baselineKcal, (await training.getDailyWorkouts(friday)).baselineKcal);
  assert.equal(todaySummary.netKcal, 0);
  assert.notEqual(fridaySummary.netKcal, fridaySummary.grossKcal);
  assert.notEqual(todaySummary.baselineKcal, 1000);
});

test('energy history includes dates outside the chart and groups full weeks with partial coverage', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = adapter(sqlite);
  await initializeDatabase(db);
  const run = createDatabaseRunner(async () => db);
  const anchor = '2026-12-09';
  let current = new Date(2026, 10, 29, 12);
  const clock = () => current;
  const nutrition = createNutritionRepository(run, clock, refreshBaselineSnapshot);
  const training = createWorkoutRepository(run, clock);
  const stats = createStatisticsRepository(run, clock);
  await training.saveProfile(profile);
  const food = await nutrition.saveCustomFood({
    name: '测试餐', per100g: { kcal: 200, proteinG: 10, carbG: 25, fatG: 5, fiberG: null },
  });
  // 11 dates, including the Monday through Wednesday omitted by the recent chart.
  for (let offset = -10; offset <= 0; offset += 1) {
    current = new Date(2026, 11, 9 + offset, 12);
    const day = shiftDay(anchor, offset);
    await nutrition.saveMeal({ mealType: 'breakfast', localDate: day, foodId: food.id, portionG: 100 });
    if (offset < 0) {
      await db.runAsync('UPDATE daily_energy_contexts SET baseline_kcal = ? WHERE local_date = ?', [300, day]);
    }
  }
  assert.equal((await stats.getRange(recentRange(anchor, 7))).meals.length, 7);
  const history = await stats.getEnergyBalanceHistory();
  assert.equal(history.length, 11);
  assert.equal(history.at(-1)?.day, '2026-11-29');
  const weeks = energyBalancePeriods(history, 'week');
  assert.deepEqual(weeks[1], { start: '2026-11-30', end: '2026-12-06', balanceKcal: -700, estimatedDays: 7, calendarDays: 7 });
  assert.deepEqual(weeks[0], {
    start: '2026-12-07', end: '2026-12-13', balanceKcal: history[0].balanceKcal! - 200, estimatedDays: 3, calendarDays: 7,
  });
});

test('weight CRUD persists by date and refreshes today’s baseline while retaining historical estimates', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'fitness-statistics-'));
  const filename = join(dir, 'data.db');
  let sqlite = new DatabaseSync(filename);
  t.after(() => { sqlite.close(); rmSync(dir, { recursive: true, force: true }); });
  let db = adapter(sqlite);
  await initializeDatabase(db);
  const run = createDatabaseRunner(async () => db);
  let current = new Date(2025, 6, 6, 12);
  const clock = () => current;
  const training = createWorkoutRepository(run, clock);
  const body = createBodyRepository(run, clock);
  const stats = createStatisticsRepository(run, clock);
  await training.saveProfile(profile);
  await training.saveWorkout(workout(sunday));
  const previousDay = await training.getDailyWorkouts(sunday);

  current = now();
  await body.save(today, measurements(72.25));
  await body.save(friday, measurements(71));
  const recorded = await stats.getRange(range);
  assert.deepEqual(recorded.body.map(({ day, weightKg }) => [day, weightKg]), [[friday, 71], [sunday, 70], [today, 72.25]]);
  const latest = recorded.body.at(-1)!;
  await body.save(today, measurements(72.5));
  assert.equal((await stats.getRange(range)).body.at(-1)?.id, latest.id);
  await body.save(today, measurements(73.25), latest.id);
  assert.equal((await training.getProfile()).weightKg, 73.25);
  assert.deepEqual(await training.getDailyWorkouts(sunday), previousDay);
  await assert.rejects(body.save(today, measurements(0)), /体重/);
  await assert.rejects(body.save('2025-07-08', measurements(60)), /日期/);
  await assert.rejects(body.save(sunday, measurements(60), latest.id), /不存在/);

  sqlite.close();
  sqlite = new DatabaseSync(filename);
  db = adapter(sqlite);
  await initializeDatabase(db);
  assert.equal((await stats.getRange(range)).body.at(-1)?.weightKg, 73.25);
  await training.saveWorkout(workout(today));
  const before = await training.getDailyWorkouts(today);
  await body.remove(latest.id);
  const after = await training.getDailyWorkouts(today);
  assert.equal((await training.getProfile()).weightKg, 70);
  assert.equal((await stats.getRange(range)).body.length, 2);
  assert.deepEqual(after.sessions, before.sessions);
  assert.ok((after.baselineKcal ?? 0) < (before.baselineKcal ?? 0));
  const totals = calculateEnergyBalance(1500, after);
  assert.equal(totals.totalKcal, after.baselineKcal! + after.netKcal!);
  assert.notEqual(totals.totalKcal, after.baselineKcal! + after.grossKcal!);
  assert.equal(totals.balanceKcal, 1500 - totals.totalKcal!);
  assert.deepEqual(await training.getDailyWorkouts(sunday), previousDay);
});

test('v3 weights keep their IDs and body measurements can be saved on different dates', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = adapter(sqlite);
  await initializeDatabase(db, 3);
  await db.runAsync(`
    INSERT INTO weight_records (id, local_date, weight_kg, created_at_ms, updated_at_ms)
    VALUES (?, ?, ?, ?, ?)
  `, ['old-weight', friday, 71.25, 12, 15]);
  await initializeDatabase(db);
  await initializeDatabase(db);
  const run = createDatabaseRunner(async () => db);
  const stats = createStatisticsRepository(run, now);
  const training = createWorkoutRepository(run, now);
  const body = createBodyRepository(run, now);

  assert.deepEqual((await stats.getRange(range)).body, [{ id: 'old-weight', day: friday, ...measurements(71.25) }]);
  const timestamps = await db.getFirstAsync<{ created: number; updated: number }>(
    'SELECT created_at_ms AS created, updated_at_ms AS updated FROM body_records WHERE id = ?', ['old-weight'],
  );
  assert.deepEqual(timestamps, { created: 12, updated: 15 });

  await body.save(sunday, { ...emptyBodyMeasurements, chestCm: 101, armCm: 36 });
  await training.saveProfile({ ...profile, ...emptyBodyMeasurements, waistCm: 82.5 });
  await training.saveProfile({ ...profile, ...emptyBodyMeasurements, heightCm: 176 });
  await body.save(today, { ...emptyBodyMeasurements, armCm: 36.5 });
  assert.deepEqual(await training.getProfile(), {
    ...profile, heightCm: 176, weightKg: 71.25, chestCm: 101, armCm: 36.5, waistCm: 82.5,
  });
  const [oldRow, earlier, last] = (await stats.getRange(range)).body;
  assert.deepEqual((await body.listThrough(sunday)).map(({ id }) => id), [earlier.id, oldRow.id]);
  assert.equal(oldRow.weightKg, 71.25);
  assert.equal(earlier.waistCm, null);
  assert.equal(last.weightKg, null);
  assert.equal(last.waistCm, 82.5);
  assert.equal(last.armCm, 36.5);
  await assert.rejects(body.save(today, emptyBodyMeasurements), /至少填写/);
  await assert.rejects(body.save(today, { ...emptyBodyMeasurements, armCm: 201 }), /臂围/);
  await body.save(today, { ...emptyBodyMeasurements, waistCm: 82 }, last.id);
  assert.equal((await training.getProfile()).armCm, 36);
  assert.equal((await training.getProfile()).waistCm, 82);
  await body.remove(last.id);
  assert.equal((await training.getProfile()).waistCm, null);
  assert.equal((await training.getProfile()).weightKg, 71.25);
  assert.deepEqual(await db.getAllAsync('PRAGMA foreign_key_check', []), []);
});
