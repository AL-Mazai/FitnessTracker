import type { NutritionDatabase } from './sqlite-types.ts';

export async function upsertWeight(db: NutritionDatabase, day: string, weightKg: number, timestamp: number) {
  await db.runAsync(`
    INSERT INTO weight_records (local_date, weight_kg, created_at_ms, updated_at_ms) VALUES (?, ?, ?, ?)
    ON CONFLICT(local_date) DO UPDATE SET weight_kg = excluded.weight_kg, updated_at_ms = excluded.updated_at_ms
  `, [day, weightKg, timestamp, timestamp]);
}
