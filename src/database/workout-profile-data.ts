import { calculateBaseline, validateWorkoutProfile } from '../domain/workout.ts';
import type { WorkoutProfile } from '../domain/workout.ts';
import { inTransaction } from './sqlite-types.ts';
import type { NutritionDatabase } from './sqlite-types.ts';

export async function readWorkoutProfile(db: NutritionDatabase, today: string): Promise<WorkoutProfile> {
  const profile = await db.getFirstAsync<Omit<WorkoutProfile, 'weightKg'>>(
    'SELECT birth_date AS birthDate, height_cm AS heightCm, bmr_sex AS bmrSex FROM user_profile WHERE id = 1', [],
  );
  const weight = await db.getFirstAsync<{ weightKg: number }>(
    'SELECT weight_kg AS weightKg FROM weight_records WHERE local_date <= ? ORDER BY local_date DESC LIMIT 1', [today],
  );
  return {
    birthDate: profile?.birthDate ?? null,
    heightCm: profile?.heightCm ?? null,
    bmrSex: profile?.bmrSex ?? null,
    weightKg: weight?.weightKg ?? null,
  };
}

export async function refreshBaselineSnapshot(db: NutritionDatabase, day: string, timestamp: number) {
  const profile = await readWorkoutProfile(db, day);
  const baseline = calculateBaseline(profile, day);
  await db.runAsync(`
    INSERT INTO daily_energy_contexts (
      local_date, kcal_goal, protein_g_goal, carb_g_goal, fat_g_goal, water_ml_goal,
      baseline_kcal, baseline_weight_kg, baseline_formula_version, updated_at_ms
    )
    SELECT ?, kcal_goal, protein_g_goal, carb_g_goal, fat_g_goal, water_ml_goal, ?, ?, ?, ?
    FROM (SELECT 1 AS id) LEFT JOIN user_profile USING (id) WHERE true
    ON CONFLICT(local_date) DO UPDATE SET baseline_kcal = excluded.baseline_kcal,
      baseline_weight_kg = excluded.baseline_weight_kg, baseline_formula_version = excluded.baseline_formula_version,
      updated_at_ms = excluded.updated_at_ms
  `, [day, baseline, baseline === null ? null : profile.weightKg, baseline === null ? null : 1, timestamp]);
}

export async function writeWorkoutProfile(db: NutritionDatabase, today: string, timestamp: number, profile: WorkoutProfile) {
  validateWorkoutProfile(profile, today);
  await inTransaction(db, async () => {
    await db.runAsync(`
      INSERT INTO user_profile (id, birth_date, height_cm, bmr_sex, updated_at_ms) VALUES (1, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET birth_date = excluded.birth_date, height_cm = excluded.height_cm,
        bmr_sex = excluded.bmr_sex, updated_at_ms = excluded.updated_at_ms
    `, [profile.birthDate, profile.heightCm, profile.bmrSex, timestamp]);
    if (profile.weightKg !== null) {
      await db.runAsync(`
        INSERT INTO weight_records (local_date, weight_kg, created_at_ms, updated_at_ms) VALUES (?, ?, ?, ?)
        ON CONFLICT(local_date) DO UPDATE SET weight_kg = excluded.weight_kg, updated_at_ms = excluded.updated_at_ms
      `, [today, profile.weightKg, timestamp, timestamp]);
    }
    await refreshBaselineSnapshot(db, today, timestamp);
  });
}
