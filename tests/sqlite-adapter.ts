import type { DatabaseSync } from 'node:sqlite';
import type { NutritionDatabase } from '../src/database/sqlite-types.ts';

export function adapter(database: DatabaseSync): NutritionDatabase {
  return {
    async execAsync(sql) {
      database.exec(sql);
    },
    async runAsync(sql, params) {
      return { changes: Number(database.prepare(sql).run(...params).changes) };
    },
    async getFirstAsync<Row>(sql: string, params: Parameters<NutritionDatabase['getFirstAsync']>[1]) {
      const row = database.prepare(sql).get(...params);
      return row ? { ...row } as Row : null;
    },
    async getAllAsync<Row>(sql: string, params: Parameters<NutritionDatabase['getAllAsync']>[1]) {
      return database.prepare(sql).all(...params).map((row) => ({ ...row }) as Row);
    },
  };
}
