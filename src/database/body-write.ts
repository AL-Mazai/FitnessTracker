import type { BodyMeasurements } from '../domain/body.ts';
import type { NutritionDatabase } from './sqlite-types.ts';

export async function upsertBodyMeasurements(db: NutritionDatabase, day: string, values: BodyMeasurements, timestamp: number) {
  await db.runAsync(`
    INSERT INTO body_records (local_date, weight_kg, chest_cm, arm_cm, waist_cm, created_at_ms, updated_at_ms)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(local_date) DO UPDATE SET
      weight_kg = coalesce(excluded.weight_kg, body_records.weight_kg),
      chest_cm = coalesce(excluded.chest_cm, body_records.chest_cm),
      arm_cm = coalesce(excluded.arm_cm, body_records.arm_cm),
      waist_cm = coalesce(excluded.waist_cm, body_records.waist_cm),
      updated_at_ms = excluded.updated_at_ms
  `, [day, values.weightKg, values.chestCm, values.armCm, values.waistCm, timestamp, timestamp]);
}
