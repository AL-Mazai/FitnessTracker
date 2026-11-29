import { hasBodyMeasurements, validateBodyMeasurements } from '../domain/body.ts';
import type { BodyMeasurements, BodyRecord } from '../domain/body.ts';
import { parseLocalDateKey, toLocalDateKey } from '../domain/local-date.ts';
import { upsertBodyMeasurements } from './body-write.ts';
import { inTransaction } from './sqlite-types.ts';
import type { DatabaseRunner } from './sqlite-types.ts';
import { refreshBaselineSnapshot } from './workout-profile-data.ts';

export function createBodyRepository(run: DatabaseRunner, now: () => Date = () => new Date()) {
  return {
    listThrough(day: string) {
      return run((db) => db.getAllAsync<BodyRecord>(`
        SELECT id, local_date AS day, weight_kg AS weightKg, chest_cm AS chestCm,
          arm_cm AS armCm, waist_cm AS waistCm FROM body_records
        WHERE local_date <= ? ORDER BY local_date DESC
      `, [day]));
    },
    save(day: string, values: BodyMeasurements, id?: string) {
      return run(async (db) => {
        const time = now();
        const today = toLocalDateKey(time);
        if (!parseLocalDateKey(day) || day > today) throw new Error('请选择今天或更早的测量日期。');
        validateBodyMeasurements(values);
        if (!hasBodyMeasurements(values)) throw new Error('请至少填写一项测量值。');
        const timestamp = time.getTime();
        await inTransaction(db, async () => {
          if (id === undefined) await upsertBodyMeasurements(db, day, values, timestamp);
          else {
            const updated = await db.runAsync(
              'UPDATE body_records SET weight_kg=?, chest_cm=?, arm_cm=?, waist_cm=?, updated_at_ms=? WHERE id=? AND local_date=?',
              [values.weightKg, values.chestCm, values.armCm, values.waistCm, timestamp, id, day],
            );
            if (!updated.changes) throw new Error('这条身体记录已不存在。');
          }
          await refreshBaselineSnapshot(db, today, timestamp);
        });
      });
    },
    remove(id: string) {
      return run(async (db) => {
        const time = now();
        await inTransaction(db, async () => {
          const result = await db.runAsync('DELETE FROM body_records WHERE id=?', [id]);
          if (!result.changes) throw new Error('这条身体记录已不存在。');
          await refreshBaselineSnapshot(db, toLocalDateKey(time), time.getTime());
        });
      });
    },
  };
}
