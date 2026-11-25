import { parseLocalDateKey, toLocalDateKey } from '../domain/local-date.ts';
import {
  calculateNutrition,
  emptyGoals,
  isMealType,
  validateCustomFood,
  validateGoals,
  validatePortion,
  validateWaterVolume,
} from '../domain/nutrition.ts';
import type {
  CustomFoodInput,
  DailyIntake,
  Food,
  MealRecord,
  MealType,
  Nutrition,
  NutritionGoals,
  WaterRecord,
} from '../domain/nutrition.ts';
import { inTransaction } from './sqlite-types.ts';
import type { DatabaseRunner, NutritionDatabase } from './sqlite-types.ts';

export type SaveMealInput = {
  id?: string;
  localDate: string;
  mealType: MealType;
  foodId?: string;
  portionG: number;
};

export type SaveWaterInput = {
  id?: string;
  localDate: string;
  volumeMl: number;
};

type FoodRow = Omit<Food, 'per100g' | 'isFavorite'> & Nutrition & { isFavorite: 0 | 1 };
type MealRow = Omit<MealRecord, 'per100g' | 'nutrition'> & Nutrition & {
  kcalBase: number;
  proteinBase: number;
  carbBase: number;
  fatBase: number;
  fiberBase: number | null;
};

const foodColumns = `
  id, name, source_type AS sourceType, source_ref AS sourceRef, is_favorite AS isFavorite,
  kcal_per_100g AS kcal, protein_g_per_100g AS proteinG,
  carb_g_per_100g AS carbG, fat_g_per_100g AS fatG, fiber_g_per_100g AS fiberG
`;

const mealColumns = `
  id, local_date AS localDate, meal_type AS mealType, food_id AS foodId,
  food_name_snapshot AS foodName, portion_g AS portionG, kcal,
  protein_g AS proteinG, carb_g AS carbG, fat_g AS fatG, fiber_g AS fiberG,
  kcal_per_100g_snapshot AS kcalBase, protein_g_per_100g_snapshot AS proteinBase,
  carb_g_per_100g_snapshot AS carbBase, fat_g_per_100g_snapshot AS fatBase,
  fiber_g_per_100g_snapshot AS fiberBase
`;

const goalsColumns = 'kcal_goal, protein_g_goal, carb_g_goal, fat_g_goal, water_ml_goal';
const goalsProjection = `
  kcal_goal AS kcal, protein_g_goal AS proteinG, carb_g_goal AS carbG,
  fat_g_goal AS fatG, water_ml_goal AS waterMl
`;
const replaceGoals = `
  kcal_goal = excluded.kcal_goal, protein_g_goal = excluded.protein_g_goal,
  carb_g_goal = excluded.carb_g_goal, fat_g_goal = excluded.fat_g_goal,
  water_ml_goal = excluded.water_ml_goal, updated_at_ms = excluded.updated_at_ms
`;

function nutritionValues({ kcal, proteinG, carbG, fatG, fiberG }: Nutrition) {
  return [kcal, proteinG, carbG, fatG, fiberG];
}

function toFood({ kcal, proteinG, carbG, fatG, fiberG, isFavorite, ...food }: FoodRow): Food {
  return { ...food, per100g: { kcal, proteinG, carbG, fatG, fiberG }, isFavorite: isFavorite === 1 };
}

function toMeal({
  kcal,
  proteinG,
  carbG,
  fatG,
  fiberG,
  kcalBase,
  proteinBase,
  carbBase,
  fatBase,
  fiberBase,
  ...meal
}: MealRow): MealRecord {
  return {
    ...meal,
    nutrition: { kcal, proteinG, carbG, fatG, fiberG },
    per100g: { kcal: kcalBase, proteinG: proteinBase, carbG: carbBase, fatG: fatBase, fiberG: fiberBase },
  };
}

function validateDate(date: string, today: string): void {
  if (!parseLocalDateKey(date) || date > today) {
    throw new Error('请选择今天或更早的有效日期。');
  }
}

async function loadActiveFood(db: NutritionDatabase, id: string): Promise<Food> {
  const food = await db.getFirstAsync<FoodRow>(
    `SELECT ${foodColumns} FROM foods WHERE id = ? AND is_archived = 0`, [id],
  );
  if (!food) throw new Error('此食物已不可用，请重新选择。');
  return toFood(food);
}

async function initializeDailyGoals(db: NutritionDatabase, date: string, now: number) {
  await db.runAsync(`
    INSERT INTO daily_energy_contexts (local_date, ${goalsColumns}, updated_at_ms)
    SELECT ?, ${goalsColumns}, ? FROM (SELECT 1 AS id)
    LEFT JOIN user_profile USING (id) WHERE true
    ON CONFLICT(local_date) DO NOTHING
  `, [date, now]);
}

export function createNutritionRepository(
  run: DatabaseRunner,
  now: () => Date = () => new Date(),
  onTodayChanged?: (db: NutritionDatabase, today: string, timestamp: number) => Promise<void>,
) {
  async function snapshotToday(db: NutritionDatabase, today: string, timestamp: number) {
    await initializeDailyGoals(db, today, timestamp);
    await onTodayChanged?.(db, today, timestamp);
  }

  return {
    getDailyIntake(localDate: string): Promise<DailyIntake> {
      return run(async (db) => {
        const today = toLocalDateKey(now());
        validateDate(localDate, today);
        const meals = (await db.getAllAsync<MealRow>(`
          SELECT ${mealColumns} FROM meal_records
          WHERE local_date = ? ORDER BY meal_type, created_at_ms, id
        `, [localDate])).map(toMeal);
        const water = await db.getAllAsync<WaterRecord>(`
          SELECT id, local_date AS localDate, volume_ml AS volumeMl FROM water_records
          WHERE local_date = ? ORDER BY created_at_ms, id
        `, [localDate]);
        const goals = localDate === today
          ? await db.getFirstAsync<NutritionGoals>(
            `SELECT ${goalsProjection} FROM user_profile WHERE id = 1`, [],
          )
          : await db.getFirstAsync<NutritionGoals>(
            `SELECT ${goalsProjection} FROM daily_energy_contexts WHERE local_date = ?`, [localDate],
          );

        const nutrition: Nutrition = { kcal: 0, proteinG: 0, carbG: 0, fatG: 0, fiberG: 0 };
        for (const meal of meals) {
          nutrition.kcal += meal.nutrition.kcal;
          nutrition.proteinG += meal.nutrition.proteinG;
          nutrition.carbG += meal.nutrition.carbG;
          nutrition.fatG += meal.nutrition.fatG;
          const fiberG = meal.nutrition.fiberG;
          nutrition.fiberG = nutrition.fiberG === null || fiberG === null ? null : nutrition.fiberG + fiberG;
        }

        return {
          meals,
          water,
          nutrition,
          waterMl: water.reduce((total, entry) => total + entry.volumeMl, 0),
          goals: goals ?? { ...emptyGoals },
        };
      });
    },

    searchFoods(query: string, favoritesOnly: boolean): Promise<Food[]> {
      return run(async (db) => {
        const search = query.trim().toLowerCase();
        const foods = await db.getAllAsync<FoodRow>(`
          SELECT ${foodColumns} FROM foods
          WHERE is_archived = 0 AND (? = 0 OR is_favorite = 1)
            AND (? = '' OR instr(lower(name), ?) > 0)
          ORDER BY is_favorite DESC, name COLLATE NOCASE, id
        `, [Number(favoritesOnly), search, search]);
        return foods.map(toFood);
      });
    },

    saveCustomFood(input: CustomFoodInput, id?: string): Promise<Food> {
      return run(async (db) => {
        validateCustomFood(input);
        const timestamp = now().getTime();
        const description = [input.name.trim(), ...nutritionValues(input.per100g)];
        if (id !== undefined) {
          const updated = await db.getFirstAsync<FoodRow>(`
            UPDATE foods SET name = ?, kcal_per_100g = ?, protein_g_per_100g = ?,
              carb_g_per_100g = ?, fat_g_per_100g = ?, fiber_g_per_100g = ?, updated_at_ms = ?
            WHERE id = ? AND source_type = 'custom' AND is_archived = 0
            RETURNING ${foodColumns}
          `, [...description, timestamp, id]);
          if (!updated) throw new Error('此自定义食物已不可用。');
          return toFood(updated);
        }

        const created = await db.getFirstAsync<FoodRow>(`
          INSERT INTO foods (
            name, kcal_per_100g, protein_g_per_100g, carb_g_per_100g, fat_g_per_100g, fiber_g_per_100g,
            source_type, created_at_ms, updated_at_ms
          ) VALUES (?, ?, ?, ?, ?, ?, 'custom', ?, ?)
          RETURNING ${foodColumns}
        `, [...description, timestamp, timestamp]);
        if (!created) throw new Error('无法保存自定义食物。');
        return toFood(created);
      });
    },

    setFoodFavorite(id: string, favorite: boolean): Promise<void> {
      return run(async (db) => {
        const result = await db.runAsync(
          'UPDATE foods SET is_favorite = ?, updated_at_ms = ? WHERE id = ? AND is_archived = 0',
          [Number(favorite), now().getTime(), id],
        );
        if (!result.changes) throw new Error('此食物已不可用。');
      });
    },

    saveMeal(input: SaveMealInput): Promise<void> {
      return run(async (db) => {
        const currentTime = now();
        const today = toLocalDateKey(currentTime);
        const timestamp = currentTime.getTime();
        validateDate(input.localDate, today);
        validatePortion(input.portionG);
        if (!isMealType(input.mealType)) throw new Error('请选择有效餐次。');

        await inTransaction(db, async () => {
          const record = input.id === undefined ? null : await db.getFirstAsync<MealRow>(
            `SELECT ${mealColumns} FROM meal_records WHERE id = ?`, [input.id],
          );
          if (input.id !== undefined && !record) throw new Error('此饮食记录已不存在。');

          const existing = record ? toMeal(record) : null;
          if (input.mealType === 'snack' && existing?.mealType !== 'snack') throw new Error('请选择早餐、午餐或晚餐。');
          let foodId: string | null;
          let foodName: string;
          let per100g: Nutrition;
          if (existing && (input.foodId === undefined || input.foodId === existing.foodId)) {
            ({ foodId, foodName, per100g } = existing);
          } else {
            if (!input.foodId) throw new Error('请选择要记录的食物。');
            ({ id: foodId, name: foodName, per100g } = await loadActiveFood(db, input.foodId));
          }

          const nutrition = calculateNutrition(per100g, input.portionG);
          const values = [
            input.localDate, input.mealType, foodId, foodName, ...nutritionValues(per100g),
            input.portionG, ...nutritionValues(nutrition), timestamp,
          ];
          if (existing) {
            await db.runAsync(`
              UPDATE meal_records SET
                local_date = ?, meal_type = ?, food_id = ?, food_name_snapshot = ?,
                kcal_per_100g_snapshot = ?, protein_g_per_100g_snapshot = ?,
                carb_g_per_100g_snapshot = ?, fat_g_per_100g_snapshot = ?, fiber_g_per_100g_snapshot = ?, portion_g = ?,
                kcal = ?, protein_g = ?, carb_g = ?, fat_g = ?, fiber_g = ?, updated_at_ms = ?
              WHERE id = ?
            `, [...values, existing.id]);
          } else {
            await db.runAsync(`
              INSERT INTO meal_records (
                local_date, meal_type, food_id, food_name_snapshot,
                kcal_per_100g_snapshot, protein_g_per_100g_snapshot,
                carb_g_per_100g_snapshot, fat_g_per_100g_snapshot, fiber_g_per_100g_snapshot, portion_g,
                kcal, protein_g, carb_g, fat_g, fiber_g, updated_at_ms, created_at_ms
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [...values, timestamp]);
          }
          if (input.localDate === today) await snapshotToday(db, today, timestamp);
        });
      });
    },

    deleteMeal(id: string): Promise<void> {
      return run(async (db) => {
        await db.runAsync('DELETE FROM meal_records WHERE id = ?', [id]);
      });
    },

    saveWater(input: SaveWaterInput): Promise<void> {
      return run(async (db) => {
        const currentTime = now();
        const today = toLocalDateKey(currentTime);
        const timestamp = currentTime.getTime();
        validateDate(input.localDate, today);
        validateWaterVolume(input.volumeMl);

        await inTransaction(db, async () => {
          if (input.id !== undefined) {
            const result = await db.runAsync(`
              UPDATE water_records SET local_date = ?, volume_ml = ?, updated_at_ms = ? WHERE id = ?
            `, [input.localDate, input.volumeMl, timestamp, input.id]);
            if (!result.changes) throw new Error('此饮水记录已不存在。');
          } else {
            await db.runAsync(`
              INSERT INTO water_records (local_date, volume_ml, created_at_ms, updated_at_ms)
              VALUES (?, ?, ?, ?)
            `, [input.localDate, input.volumeMl, timestamp, timestamp]);
          }
          if (input.localDate === today) await snapshotToday(db, today, timestamp);
        });
      });
    },

    deleteWater(id: string): Promise<void> {
      return run(async (db) => {
        await db.runAsync('DELETE FROM water_records WHERE id = ?', [id]);
      });
    },

    saveGoals(localDate: string, goals: NutritionGoals): Promise<void> {
      return run(async (db) => {
        const currentTime = now();
        if (localDate !== toLocalDateKey(currentTime)) throw new Error('请返回今天设置每日目标。');
        validateGoals(goals);
        const { kcal, proteinG, carbG, fatG, waterMl } = goals;
        const values = [kcal, proteinG, carbG, fatG, waterMl, currentTime.getTime()];
        await inTransaction(db, async () => {
          await db.runAsync(`
            INSERT INTO user_profile (id, ${goalsColumns}, updated_at_ms)
            VALUES (1, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET ${replaceGoals}
          `, values);
          await db.runAsync(`
            INSERT INTO daily_energy_contexts (local_date, ${goalsColumns}, updated_at_ms)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(local_date) DO UPDATE SET ${replaceGoals}
          `, [localDate, ...values]);
          await onTodayChanged?.(db, localDate, currentTime.getTime());
        });
      });
    },
  };
}
