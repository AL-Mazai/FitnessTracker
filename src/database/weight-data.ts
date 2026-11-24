import { parseLocalDateKey, toLocalDateKey } from '../domain/local-date.ts';
import { validateWeightKg } from '../domain/workout.ts';
import { inTransaction } from './sqlite-types.ts';
import type { DatabaseRunner } from './sqlite-types.ts';
import { refreshBaselineSnapshot } from './workout-profile-data.ts';
import { upsertWeight } from './weight-write.ts';

export function createWeightRepository(run: DatabaseRunner, now: () => Date = () => new Date()) {
  return {
    save(day: string, weightKg: number, id?: string) {
      return run(async (db) => {
        const time = now();
        const today = toLocalDateKey(time);
        if (!parseLocalDateKey(day) || day > today) throw new Error('请选择今天或更早的称重日期。');
        validateWeightKg(weightKg);
        const timestamp = time.getTime();
        await inTransaction(db, async () => {
          if (id === undefined) await upsertWeight(db, day, weightKg, timestamp);
          else {
            const updated = await db.runAsync(
              'UPDATE weight_records SET weight_kg=?, updated_at_ms=? WHERE id=? AND local_date=?',
              [weightKg, timestamp, id, day],
            );
            if (!updated.changes) throw new Error('这条体重记录已不存在。');
          }
          await refreshBaselineSnapshot(db, today, timestamp);
        });
      });
    },
    remove(id: string) {
      return run(async (db) => {
        const time = now();
        await inTransaction(db, async () => {
          const result = await db.runAsync('DELETE FROM weight_records WHERE id=?', [id]);
          if (!result.changes) throw new Error('这条体重记录已不存在。');
          await refreshBaselineSnapshot(db, toLocalDateKey(time), time.getTime());
        });
      });
    },
  };
}
