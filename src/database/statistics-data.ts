import type { BodyRecord } from '../domain/body.ts';
import { toLocalDateKey } from '../domain/local-date.ts';
import { validateRange } from '../domain/statistics.ts';
import type { BodyPartFrequency, DailyEnergyBalance, DailyExerciseTotals, DailyMealTotals, DateRange, Statistics, WeeklySessions } from '../domain/statistics.ts';
import { calculateBaseline, calculateEnergyBalance } from '../domain/workout.ts';
import type { DatabaseRunner } from './sqlite-types.ts';
import { readWorkoutProfile } from './workout-profile-data.ts';

export function createStatisticsRepository(run: DatabaseRunner, now: () => Date = () => new Date()) {
  return {
    getEnergyBalanceHistory(): Promise<DailyEnergyBalance[]> {
      const today = toLocalDateKey(now());
      return run(async (db) => {
        const rows = await db.getAllAsync<{ day: string; kcal: number; baselineKcal: number | null; netKcal: number | null }>(`
          SELECT m.local_date AS day, SUM(m.kcal) AS kcal, c.baseline_kcal AS baselineKcal,
            (SELECT CASE
              WHEN COUNT(*) = 0 THEN 0
              WHEN COUNT(estimated_net_kcal) = COUNT(*) THEN SUM(estimated_net_kcal)
            END FROM workout_sessions WHERE local_date = m.local_date) AS netKcal
          FROM meal_records m LEFT JOIN daily_energy_contexts c ON m.local_date = c.local_date
          WHERE m.local_date <= ?
          GROUP BY m.local_date ORDER BY m.local_date DESC
        `, [today]);
        const todayBaseline = rows[0]?.day === today
          ? calculateBaseline(await readWorkoutProfile(db, today), today) : null;
        return rows.map(({ day, kcal, baselineKcal, netKcal }) => ({
          day,
          balanceKcal: calculateEnergyBalance(kcal, { baselineKcal: day === today ? todayBaseline : baselineKcal, netKcal }).balanceKcal,
        }));
      });
    },

    async getRange(range: DateRange): Promise<Statistics> {
      const today = toLocalDateKey(now());
      validateRange(range, today);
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
