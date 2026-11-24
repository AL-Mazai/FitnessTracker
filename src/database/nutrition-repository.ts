import { openDatabaseAsync } from 'expo-sqlite';

import { initializeDatabase } from './initialize.ts';
import { createNutritionRepository } from './nutrition-data.ts';
import type { NutritionDatabase } from './sqlite-types.ts';

let connection: Promise<NutritionDatabase> | undefined;

async function openReadyDatabase(): Promise<NutritionDatabase> {
  const db = await openDatabaseAsync('fitness-tracker.db');
  try {
    await initializeDatabase(db);
    return db;
  } catch (error) {
    await db.closeAsync().catch(() => {});
    throw error;
  }
}

function getDatabase(): Promise<NutritionDatabase> {
  connection ??= openReadyDatabase().catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export const nutritionRepository = createNutritionRepository(getDatabase);
