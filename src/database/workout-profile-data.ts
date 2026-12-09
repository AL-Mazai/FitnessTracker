import { hasBodyMeasurements, validateBodyMeasurements } from '../domain/body.ts';
import { calculateBaseline, validateWorkoutProfile } from '../domain/workout.ts';
import type { WorkoutProfile } from '../domain/workout.ts';
import { inTransaction } from './sqlite-types.ts';
import type { NutritionDatabase } from './sqlite-types.ts';
import { upsertBodyMeasurements } from './body-write.ts';

export async function readWorkoutProfile(db: NutritionDatabase, today: string): Promise<WorkoutProfile> {
  const profile = await db.getFirstAsync<WorkoutProfile>(`
    SELECT birth_date AS birthDate, height_cm AS heightCm, bmr_sex AS bmrSex,
      (SELECT weight_kg FROM body_records WHERE local_date <= as_of.day AND weight_kg IS NOT NULL ORDER BY local_date DESC LIMIT 1) AS weightKg,
      (SELECT chest_cm FROM body_records WHERE local_date <= as_of.day AND chest_cm IS NOT NULL ORDER BY local_date DESC LIMIT 1) AS chestCm,
      (SELECT arm_cm FROM body_records WHERE local_date <= as_of.day AND arm_cm IS NOT NULL ORDER BY local_date DESC LIMIT 1) AS armCm,
      (SELECT waist_cm FROM body_records WHERE local_date <= as_of.day AND waist_cm IS NOT NULL ORDER BY local_date DESC LIMIT 1) AS waistCm
    FROM (SELECT 1 AS id, ? AS day) AS as_of LEFT JOIN user_profile USING (id)
  `, [today]);
  if (!profile) throw new Error('无法读取身体资料。');
  return profile;
}

export async function refreshBaselineSnapshot(db: NutritionDatabase, day: string, timestamp: number) {
  const profile = await readWorkoutProfile(db, day);
  const baseline = calculateBaseline(profile, day);
  await db.runAsync(`
    INSERT INTO daily_energy_contexts (
      local_date, kcal_goal, protein_g_goal, carb_g_goal, fat_g_goal, fiber_g_goal, water_ml_goal,
      baseline_kcal, baseline_weight_kg, baseline_formula_version, updated_at_ms
    )
    SELECT ?, kcal_goal, protein_g_goal, carb_g_goal, fat_g_goal, fiber_g_goal, water_ml_goal, ?, ?, ?, ?
    FROM (SELECT 1 AS id) LEFT JOIN user_profile USING (id) WHERE true
    ON CONFLICT(local_date) DO UPDATE SET baseline_kcal = excluded.baseline_kcal,
      baseline_weight_kg = excluded.baseline_weight_kg, baseline_formula_version = excluded.baseline_formula_version,
      updated_at_ms = excluded.updated_at_ms
  `, [day, baseline, baseline === null ? null : profile.weightKg, baseline === null ? null : 1, timestamp]);
}

export async function writeWorkoutProfile(db: NutritionDatabase, today: string, timestamp: number, profile: WorkoutProfile) {
  validateWorkoutProfile(profile, today);
  validateBodyMeasurements(profile);
  await inTransaction(db, async () => {
    await db.runAsync(`
      INSERT INTO user_profile (id, birth_date, height_cm, bmr_sex, updated_at_ms) VALUES (1, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET birth_date = excluded.birth_date, height_cm = excluded.height_cm,
        bmr_sex = excluded.bmr_sex, updated_at_ms = excluded.updated_at_ms
    `, [profile.birthDate, profile.heightCm, profile.bmrSex, timestamp]);
    if (hasBodyMeasurements(profile)) {
      await upsertBodyMeasurements(db, today, profile, timestamp);
    }
    await refreshBaselineSnapshot(db, today, timestamp);
  });
}
