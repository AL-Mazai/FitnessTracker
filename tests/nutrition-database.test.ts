import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { DATABASE_VERSION, initializeDatabase } from '../src/database/initialize.ts';
import { createNutritionRepository } from '../src/database/nutrition-data.ts';
import { createDatabaseRunner } from '../src/database/sqlite-types.ts';
import type { NutritionDatabase } from '../src/database/sqlite-types.ts';
import { refreshBaselineSnapshot } from '../src/database/workout-profile-data.ts';
import { calculateNutrition, emptyGoals, mealTypes } from '../src/domain/nutrition.ts';
import { adapter } from './sqlite-adapter.ts';

const today = '2025-03-10';
const yesterday = '2025-03-09';
const testTime = new Date(2025, 2, 10, 12);
const per100g = { kcal: 128.4, proteinG: 7.25, carbG: 14.2, fatG: 4.21, fiberG: 2.65 };

test('a new catalog is empty and reopening retains custom foods and all three meals', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fitness-tracker-sqlite-'));
  let database: DatabaseSync | null = null;
  try {
    database = new DatabaseSync(join(dir, 'fitness-tracker.db'));
    const db = adapter(database);
    await initializeDatabase(db);
    const repo = createNutritionRepository(createDatabaseRunner(async () => db), () => testTime);
    assert.deepEqual(await repo.searchFoods(''), []);

    const custom = await repo.saveCustomFood({ name: '  Meal 30%  ', per100g });
    assert.match(custom.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.equal(custom.name, 'Meal 30%');
    assert.deepEqual(await repo.searchFoods('MEAL 30%'), [custom]);
    assert.deepEqual(await repo.searchFoods('_'), []);
    await Promise.all(mealTypes.map((mealType) => repo.saveMeal({
      localDate: today,
      mealType,
      foodId: custom.id,
      portionG: 27.125,
    })));
    await assert.rejects(repo.saveMeal({ localDate: today, mealType: 'snack', foodId: custom.id, portionG: 20 }), /早餐、午餐或晚餐/);

    database.close();
    database = null;
    database = new DatabaseSync(join(dir, 'fitness-tracker.db'));
    const reopened = adapter(database);
    await initializeDatabase(reopened);
    assert.equal(
      (await reopened.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []))?.user_version,
      DATABASE_VERSION,
    );
    const restored = createNutritionRepository(createDatabaseRunner(async () => reopened), () => testTime);
    assert.deepEqual(await restored.searchFoods(''), [custom]);
    const daily = await restored.getDailyIntake(today);
    assert.deepEqual(new Set(daily.meals.map((meal) => meal.mealType)), new Set(mealTypes));
    for (const meal of daily.meals) {
      assert.deepEqual(meal.per100g, per100g);
      assert.deepEqual(meal.nutrition, calculateNutrition(per100g, 27.125));
    }
    assert.equal(daily.nutrition.kcal, daily.meals[0].nutrition.kcal * 3);
    assert.deepEqual((await restored.getDailyIntake(yesterday)).meals, []);
  } finally {
    database?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('historical meal snapshots survive food edits and removal, and change only when selecting another food', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = adapter(sqlite);
  await initializeDatabase(db);
  const repo = createNutritionRepository(createDatabaseRunner(async () => db), () => testTime);
  const food = await repo.saveCustomFood({ name: '原食物', per100g });
  await repo.saveMeal({
    localDate: yesterday, mealType: 'breakfast', foodId: food.id, portionG: 150.5,
  });
  const [original] = (await repo.getDailyIntake(yesterday)).meals;
  assert.equal(original.foodName, '原食物');
  assert.deepEqual(original.nutrition, calculateNutrition(per100g, 150.5));

  const changed = { ...per100g, kcal: 200, fiberG: 6 };
  await repo.saveCustomFood({ name: '新版食物', per100g: changed }, food.id);
  assert.deepEqual((await repo.getDailyIntake(yesterday)).meals, [original]);

  await assert.rejects(repo.saveMeal({
    id: original.id, localDate: yesterday, mealType: 'snack', portionG: 30.25, foodId: food.id,
  }), /早餐、午餐或晚餐/);
  await db.runAsync("UPDATE meal_records SET meal_type = 'snack' WHERE id = ?", [original.id]);
  await repo.saveMeal({
    id: original.id, localDate: yesterday, mealType: 'snack', portionG: 30.25, foodId: food.id,
  });
  const [reweighed] = (await repo.getDailyIntake(yesterday)).meals;
  assert.equal(reweighed.foodName, '原食物');
  assert.equal(reweighed.mealType, 'snack');
  assert.deepEqual(reweighed.nutrition, calculateNutrition(per100g, 30.25));

  await db.runAsync('DELETE FROM foods WHERE id = ?', [food.id]);
  assert.deepEqual((await repo.getDailyIntake(yesterday)).meals, [{ ...reweighed, foodId: null }]);
  const replacement = await repo.saveCustomFood({ name: '另一种食物', per100g: changed });
  await repo.saveMeal({
    id: original.id, localDate: today, mealType: 'lunch', foodId: replacement.id, portionG: 50,
  });
  assert.deepEqual((await repo.getDailyIntake(yesterday)).meals, []);
  const [moved] = (await repo.getDailyIntake(today)).meals;
  assert.equal(moved.foodName, replacement.name);
  assert.deepEqual(moved.nutrition, calculateNutrition(replacement.per100g, 50));
  await repo.deleteMeal(original.id);
  assert.deepEqual((await repo.getDailyIntake(today)).meals, []);
  assert.equal((await repo.getDailyIntake(today)).nutrition.kcal, 0);
});

test('today uses the profile goals, historical days retain snapshots, and water supports edits and deletion', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = adapter(sqlite);
  await initializeDatabase(db);
  let current = new Date(2025, 2, 9, 12);
  const repo = createNutritionRepository(createDatabaseRunner(async () => db), () => current);
  const originalGoals = { kcal: 1850, proteinG: 125, carbG: 210, fatG: null, fiberG: 25.5, waterMl: 2000 };
  const revisedGoals = { ...originalGoals, proteinG: 150, fiberG: 30, waterMl: 2200 };
  assert.deepEqual((await repo.getDailyIntake(yesterday)).goals, emptyGoals);
  await repo.saveGoals(yesterday, originalGoals);
  await repo.saveWater({ localDate: yesterday, volumeMl: 370 });
  await repo.saveWater({ localDate: yesterday, volumeMl: 410 });

  current = testTime;
  assert.deepEqual((await repo.getDailyIntake(today)).goals, originalGoals);
  await repo.saveGoals(today, revisedGoals);
  assert.deepEqual((await repo.getDailyIntake(today)).goals, revisedGoals);
  const before = await repo.getDailyIntake(yesterday);
  assert.deepEqual(before.goals, originalGoals);
  assert.equal(before.waterMl, 780);
  const edited = before.water.find((entry) => entry.volumeMl === 370)!;
  await repo.saveWater({ id: edited.id, localDate: yesterday, volumeMl: 250 });
  assert.equal((await repo.getDailyIntake(yesterday)).waterMl, 660);
  await repo.deleteWater(edited.id);
  assert.equal((await repo.getDailyIntake(yesterday)).waterMl, 410);
  await assert.rejects(repo.saveGoals(yesterday, revisedGoals), /返回今天/);
});

test('v5 upgrade keeps existing nutrition, targets and baselines while adding an optional fiber target', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = adapter(sqlite);
  await initializeDatabase(db, 5);
  await db.runAsync(`
    INSERT INTO user_profile (id, kcal_goal, protein_g_goal, water_ml_goal, updated_at_ms)
    VALUES (1, 2000, 70, 2100, 0)
  `, []);
  await db.runAsync(`
    INSERT INTO daily_energy_contexts (local_date, kcal_goal, protein_g_goal, baseline_kcal, updated_at_ms)
    VALUES (?, 1900, 60, 2100, 0)
  `, [yesterday]);
  await db.runAsync(`
    INSERT INTO meal_records (
      id, local_date, meal_type, food_name_snapshot, kcal_per_100g_snapshot, protein_g_per_100g_snapshot,
      carb_g_per_100g_snapshot, fat_g_per_100g_snapshot, fiber_g_per_100g_snapshot,
      portion_g, kcal, protein_g, carb_g, fat_g, fiber_g, created_at_ms, updated_at_ms
    ) VALUES ('legacy-breakfast', ?, 'breakfast', '燕麦', 400, 10, 65, 8, 8, 125, 500, 12.5, 81.25, 10, 10, 0, 0)
  `, [yesterday]);

  await initializeDatabase(db);
  assert.equal(sqlite.prepare('PRAGMA user_version').get()?.user_version, 6);
  let current = testTime;
  const repo = createNutritionRepository(createDatabaseRunner(async () => db), () => current, refreshBaselineSnapshot);
  const todayBefore = await repo.getDailyIntake(today);
  const history = await repo.getDailyIntake(yesterday);
  assert.deepEqual(todayBefore.goals, { ...emptyGoals, kcal: 2000, proteinG: 70, waterMl: 2100 });
  assert.deepEqual(history.goals, { ...emptyGoals, kcal: 1900, proteinG: 60 });
  assert.equal(history.meals[0].id, 'legacy-breakfast');
  assert.equal(history.nutrition.fiberG, 10);

  await repo.saveGoals(today, { ...todayBefore.goals, fiberG: 25.5 });
  assert.equal((await repo.getDailyIntake(today)).goals.fiberG, 25.5);
  const tomorrow = '2025-03-11';
  current = new Date(2025, 2, 11, 12);
  await refreshBaselineSnapshot(db, tomorrow, current.getTime());
  current = new Date(2025, 2, 12, 12);
  assert.equal((await repo.getDailyIntake(today)).goals.fiberG, 25.5);
  assert.equal((await repo.getDailyIntake(tomorrow)).goals.fiberG, 25.5);
  await repo.saveGoals('2025-03-12', { ...(await repo.getDailyIntake('2025-03-12')).goals, fiberG: null });
  assert.equal((await repo.getDailyIntake('2025-03-12')).goals.fiberG, null);
  assert.equal((await repo.getDailyIntake(tomorrow)).goals.fiberG, 25.5);
  assert.deepEqual(await repo.getDailyIntake(yesterday), history);
  assert.equal(sqlite.prepare('SELECT baseline_kcal FROM daily_energy_contexts WHERE local_date = ?').get(yesterday)?.baseline_kcal, 2100);
  assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(), []);
});

test('failed migration rolls back schema and version, then preserves existing rows on retry', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec('CREATE TABLE existing_local_data (name TEXT); INSERT INTO existing_local_data VALUES (\'保留\');');
  const db = adapter(sqlite);
  const failingDb: NutritionDatabase = {
    ...db,
    async runAsync(sql, params) {
      if (sql.includes('INSERT INTO exercises')) throw new Error('Seed interrupted');
      return db.runAsync(sql, params);
    },
  };
  await assert.rejects(initializeDatabase(failingDb), /Seed interrupted/);
  assert.equal((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []))?.user_version, 0);
  assert.equal(await db.getFirstAsync('SELECT name FROM sqlite_schema WHERE name = ?', ['foods']), null);
  await initializeDatabase(db);
  assert.equal((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []))?.user_version, DATABASE_VERSION);
  assert.equal((await db.getFirstAsync<{ name: string }>('SELECT name FROM existing_local_data', []))?.name, '保留');
});

test('v2 fiber migration backfills linked USDA meals and preserves unknown historical snapshots', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = adapter(sqlite);
  await initializeDatabase(db, 2);
  sqlite.exec(`
    INSERT INTO foods (
      id, name, kcal_per_100g, protein_g_per_100g, carb_g_per_100g, fat_g_per_100g,
      source_type, is_favorite, created_at_ms, updated_at_ms
    ) VALUES
      ('legacy-custom', '旧食物', 200, 10, 25, 6, 'custom', 1, 0, 0),
      ('usda-sr-169757', '白米饭', 130, 2.69, 28.17, 0.28, 'builtin', 0, 0, 0),
      ('usda-sr-172217', '牛奶', 61, 3.15, 4.78, 3.27, 'builtin', 0, 0, 0);
    INSERT INTO meal_records (
      id, local_date, meal_type, food_id, food_name_snapshot,
      kcal_per_100g_snapshot, protein_g_per_100g_snapshot, carb_g_per_100g_snapshot, fat_g_per_100g_snapshot,
      portion_g, kcal, protein_g, carb_g, fat_g, created_at_ms, updated_at_ms
    ) VALUES
      ('rice', '${today}', 'lunch', 'usda-sr-169757', '旧白米饭', 120, 2, 26, 0.2, 150, 180, 3, 39, 0.3, 5, 6),
      ('milk', '${today}', 'breakfast', 'usda-sr-172217', '牛奶', 61, 3.15, 4.78, 3.27, 100, 61, 3.15, 4.78, 3.27, 0, 0),
      ('custom', '${yesterday}', 'dinner', 'legacy-custom', '旧食物', 200, 10, 25, 6, 100, 200, 10, 25, 6, 0, 0),
      ('removed', '${yesterday}', 'snack', NULL, '找不到来源', 150, 4, 20, 6, 100, 150, 4, 20, 6, 0, 0);
  `);
  const legacyRows = sqlite.prepare('SELECT id, food_name_snapshot, kcal, protein_g, carb_g, fat_g, updated_at_ms FROM meal_records ORDER BY id');
  const before = legacyRows.all();
  const version = () => db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  const failingDb: NutritionDatabase = {
    ...db,
    async execAsync(sql) {
      if (sql.includes('SET (fiber_g_per_100g_snapshot, fiber_g)')) throw new Error('Backfill interrupted');
      return db.execAsync(sql);
    },
  };
  await assert.rejects(initializeDatabase(failingDb), /Backfill interrupted/);
  assert.equal((await version())?.user_version, 2);
  assert.deepEqual(legacyRows.all(), before);
  assert.equal(sqlite.prepare("SELECT 1 FROM pragma_table_info('meal_records') WHERE name = 'fiber_g'").get(), undefined);

  await initializeDatabase(db, 3);
  assert.equal((await version())?.user_version, 3);
  assert.deepEqual(legacyRows.all(), before);
  await initializeDatabase(db);
  const repo = createNutritionRepository(createDatabaseRunner(async () => db), () => testTime);
  assert.equal((await version())?.user_version, DATABASE_VERSION);
  assert.deepEqual(legacyRows.all(), before);
  assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(), []);
  const daily = await repo.getDailyIntake(today);
  const rice = daily.meals.find(({ id }) => id === 'rice')!;
  assert.equal(rice.per100g.fiberG, 0.4);
  assert.ok(rice.nutrition.fiberG !== null && Math.abs(rice.nutrition.fiberG - 0.6) < 1e-9);
  assert.equal(daily.meals.find(({ id }) => id === 'milk')?.nutrition.fiberG, 0);
  assert.equal(daily.nutrition.fiberG, rice.nutrition.fiberG);
  assert.equal((await repo.searchFoods(''))[0].per100g.fiberG, null);
  const older = await repo.getDailyIntake(yesterday);
  assert.equal(older.meals.length, 2);
  assert.ok(older.meals.every(({ nutrition }) => nutrition.fiberG === null));
  assert.equal(older.nutrition.fiberG, null);
  await repo.saveCustomFood({ name: '旧食物', per100g: { ...per100g, fiberG: 4 } }, 'legacy-custom');
  await repo.saveMeal({ id: 'custom', localDate: yesterday, mealType: 'dinner', portionG: 200 });
  assert.equal((await repo.getDailyIntake(yesterday)).meals[0].nutrition.fiberG, null);

  assert.deepEqual(await repo.searchFoods('白米饭'), []);
  assert.equal((await repo.searchFoods(''))[0].id, 'legacy-custom');
  assert.deepEqual(sqlite.prepare("SELECT id FROM foods WHERE source_type = 'builtin'").all(), []);
  assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(), []);
  assert.ok(daily.meals.every((meal) => meal.foodId === null));
  await repo.saveMeal({ id: rice.id, localDate: today, mealType: 'lunch', portionG: 75 });
  const updated = (await repo.getDailyIntake(today)).meals.find(({ id }) => id === rice.id);
  assert.deepEqual(updated?.nutrition, calculateNutrition(rice.per100g, 75));
});

test('invalid data and failed daily snapshot writes leave meal and profile records unchanged', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = adapter(sqlite);
  await initializeDatabase(db);
  const repo = createNutritionRepository(createDatabaseRunner(async () => db), () => testTime);
  const food = await repo.saveCustomFood({ name: '测试食物', per100g });
  const input = {
    localDate: today, mealType: 'breakfast' as const, foodId: food.id, portionG: 100,
  };
  await assert.rejects(repo.saveMeal({ ...input, portionG: 0 }), /食用重量/);
  await assert.rejects(repo.saveMeal({ ...input, localDate: '2025-03-11' }), /有效日期/);
  await assert.rejects(repo.saveMeal({ ...input, localDate: '2025-02-29' }), /有效日期/);
  await assert.rejects(repo.saveWater({ localDate: today, volumeMl: 0.5 }), /整数饮水量/);
  await assert.rejects(repo.saveCustomFood({ name: '异常', per100g: { ...per100g, fatG: Number.NaN } }), /脂肪/);
  await db.execAsync(`
    CREATE TRIGGER reject_daily_context BEFORE INSERT ON daily_energy_contexts
    BEGIN SELECT raise(ABORT, 'Cannot save daily context'); END;
  `);
  await assert.rejects(repo.saveMeal(input), /Cannot save daily context/);
  await assert.rejects(repo.saveGoals(today, { ...emptyGoals, kcal: 2000 }), /Cannot save daily context/);
  const daily = await repo.getDailyIntake(today);
  assert.deepEqual(daily.meals, []);
  assert.deepEqual(daily.goals, emptyGoals);
  await db.execAsync('DROP TRIGGER reject_daily_context');
  await repo.saveMeal(input);
  assert.equal((await repo.getDailyIntake(today)).meals.length, 1);
});
