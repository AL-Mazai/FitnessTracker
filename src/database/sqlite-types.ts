export type SqlValue = string | number | null;

export interface NutritionDatabase {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: SqlValue[]): Promise<{ changes: number }>;
  getFirstAsync<Row>(sql: string, params: SqlValue[]): Promise<Row | null>;
  getAllAsync<Row>(sql: string, params: SqlValue[]): Promise<Row[]>;
}

export type DatabaseRunner = <Result>(operation: (db: NutritionDatabase) => Promise<Result>) => Promise<Result>;

export function createDatabaseRunner(open: () => Promise<NutritionDatabase>): DatabaseRunner {
  // Repositories share the queue so a call cannot join another feature's transaction.
  let tail: Promise<unknown> = Promise.resolve();
  return (operation) => {
    const pending = tail.then(async () => operation(await open()));
    tail = pending.catch(() => undefined);
    return pending;
  };
}

export async function inTransaction<Result>(
  db: NutritionDatabase,
  operation: () => Promise<Result>,
): Promise<Result> {
  await db.execAsync('BEGIN IMMEDIATE');
  try {
    const result = await operation();
    await db.execAsync('COMMIT');
    return result;
  } catch (error) {
    try {
      await db.execAsync('ROLLBACK');
    } catch (rollbackError) {
      throw new AggregateError([error, rollbackError], 'SQLite transaction rollback failed.');
    }
    throw error;
  }
}
