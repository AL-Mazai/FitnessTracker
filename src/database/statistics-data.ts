import type { BodyRecord } from '../domain/body.ts';
import { toLocalDateKey } from '../domain/local-date.ts';
import { validateRange } from '../domain/statistics.ts';
import type { BodyPartFrequency, DailyExerciseTotals, DailyMealTotals, DateRange, Statistics, WeeklySessions } from '../domain/statistics.ts';
import type { DatabaseRunner } from './sqlite-types.ts';

export function createStatisticsRepository(run: DatabaseRunner, now: () => Date = () => new Date()) {
  return {
    async getRange(range: DateRange): Promise<Statistics> {
      validateRange(range, toLocalDateKey(now()));
      return run(async (db) => {
        const bounds = [range.start, range.end];
        const meals = await db.getAllAsync<DailyMealTotals>(`
          SELECT local_date AS day, SUM(kcal) AS kcal,
            SUM(protein_g) AS proteinG, SUM(carb_g) AS carbG, SUM(fat_g) AS fatG,
            CASE WHEN COUNT(fiber_g) = COUNT(*) THEN SUM(fiber_g) END AS fiberG
          FROM meal_records WHERE local_date BETWEEN ? AND ?
          GROUP BY local_date ORDER BY local_date
        `, bounds);
        const workouts = await db.getAllAsync<DailyExerciseTotals>(`
          SELECT local_date AS day, COUNT(*) AS sessions,
            CASE WHEN COUNT(estimated_gross_kcal) = COUNT(*) THEN SUM(estimated_gross_kcal) END AS grossKcal
          FROM workout_sessions WHERE local_date BETWEEN ? AND ?
          GROUP BY local_date ORDER BY local_date
        `, bounds);
        const weeks = await db.getAllAsync<WeeklySessions>(`
          SELECT DATE(local_date, '-6 days', 'weekday 1') AS week, COUNT(*) AS sessions
          FROM workout_sessions WHERE local_date BETWEEN ? AND ?
          GROUP BY week ORDER BY week
        `, bounds);
        const bodyParts = await db.getAllAsync<BodyPartFrequency>(`
          SELECT e.category_snapshot AS category, COUNT(DISTINCT w.id) AS sessions
          FROM workout_sessions w JOIN workout_exercises e ON e.session_id = w.id
          WHERE w.local_date BETWEEN ? AND ? GROUP BY e.category_snapshot
        `, bounds);
        const body = await db.getAllAsync<BodyRecord>(`
          SELECT id, local_date AS day, weight_kg AS weightKg, chest_cm AS chestCm,
            arm_cm AS armCm, waist_cm AS waistCm FROM body_records
          WHERE local_date BETWEEN ? AND ? ORDER BY local_date
        `, bounds);
        return { meals, workouts, weeks, bodyParts, body };
      });
    },
  };
}
