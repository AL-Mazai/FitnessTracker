import { builtinFoods } from './food-seed.ts';
import { inTransaction } from './sqlite-types.ts';
import type { NutritionDatabase } from './sqlite-types.ts';

export const DATABASE_VERSION = 1;

// SQLite generates the UUID on insert so every platform uses the same ID format.
const uuidV4 = `
  lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
    substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
    substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))
`;

async function createNutritionTables(db: NutritionDatabase) {
  await db.execAsync(`
    CREATE TABLE user_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      birth_date TEXT,
      height_cm REAL CHECK (height_cm > 0),
      bmr_sex TEXT CHECK (bmr_sex IN ('female', 'male')),
      kcal_goal REAL CHECK (kcal_goal > 0),
      protein_g_goal REAL CHECK (protein_g_goal > 0),
      carb_g_goal REAL CHECK (carb_g_goal > 0),
      fat_g_goal REAL CHECK (fat_g_goal > 0),
      water_ml_goal INTEGER CHECK (water_ml_goal > 0),
      updated_at_ms INTEGER NOT NULL
    );

    CREATE TABLE foods (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuidV4}),
      name TEXT NOT NULL CHECK (length(trim(name)) > 0),
      kcal_per_100g REAL NOT NULL CHECK (kcal_per_100g >= 0),
      protein_g_per_100g REAL NOT NULL CHECK (protein_g_per_100g >= 0),
      carb_g_per_100g REAL NOT NULL CHECK (carb_g_per_100g >= 0),
      fat_g_per_100g REAL NOT NULL CHECK (fat_g_per_100g >= 0),
      source_type TEXT NOT NULL CHECK (source_type IN ('builtin', 'custom')),
      source_ref TEXT,
      is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
      is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );

    CREATE TABLE meal_records (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuidV4}),
      local_date TEXT NOT NULL,
      meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack')),
      food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
      food_name_snapshot TEXT NOT NULL CHECK (length(trim(food_name_snapshot)) > 0),
      kcal_per_100g_snapshot REAL NOT NULL CHECK (kcal_per_100g_snapshot >= 0),
      protein_g_per_100g_snapshot REAL NOT NULL CHECK (protein_g_per_100g_snapshot >= 0),
      carb_g_per_100g_snapshot REAL NOT NULL CHECK (carb_g_per_100g_snapshot >= 0),
      fat_g_per_100g_snapshot REAL NOT NULL CHECK (fat_g_per_100g_snapshot >= 0),
      portion_g REAL NOT NULL CHECK (portion_g > 0),
      kcal REAL NOT NULL CHECK (kcal >= 0),
      protein_g REAL NOT NULL CHECK (protein_g >= 0),
      carb_g REAL NOT NULL CHECK (carb_g >= 0),
      fat_g REAL NOT NULL CHECK (fat_g >= 0),
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );

    CREATE INDEX meal_records_day_idx ON meal_records(local_date, meal_type, created_at_ms);
    CREATE INDEX meal_records_food_idx ON meal_records(food_id);

    CREATE TABLE water_records (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuidV4}),
      local_date TEXT NOT NULL,
      volume_ml INTEGER NOT NULL CHECK (volume_ml > 0),
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );

    CREATE INDEX water_records_day_idx ON water_records(local_date);

    CREATE TABLE daily_energy_contexts (
      local_date TEXT PRIMARY KEY NOT NULL,
      kcal_goal REAL CHECK (kcal_goal > 0),
      protein_g_goal REAL CHECK (protein_g_goal > 0),
      carb_g_goal REAL CHECK (carb_g_goal > 0),
      fat_g_goal REAL CHECK (fat_g_goal > 0),
      water_ml_goal INTEGER CHECK (water_ml_goal > 0),
      baseline_kcal REAL CHECK (baseline_kcal > 0),
      baseline_weight_kg REAL CHECK (baseline_weight_kg > 0),
      baseline_formula_version INTEGER,
      updated_at_ms INTEGER NOT NULL
    );
  `);

  const timestamp = Date.now();
  for (const { id, name, per100g, sourceRef } of builtinFoods) {
    await db.runAsync(`
      INSERT INTO foods (
        id, name, kcal_per_100g, protein_g_per_100g, carb_g_per_100g, fat_g_per_100g,
        source_type, source_ref, created_at_ms, updated_at_ms
      ) VALUES (?, ?, ?, ?, ?, ?, 'builtin', ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        kcal_per_100g = excluded.kcal_per_100g,
        protein_g_per_100g = excluded.protein_g_per_100g,
        carb_g_per_100g = excluded.carb_g_per_100g,
        fat_g_per_100g = excluded.fat_g_per_100g,
        source_ref = excluded.source_ref,
        updated_at_ms = excluded.updated_at_ms
      WHERE foods.source_type = 'builtin'
    `, [id, name, per100g.kcal, per100g.proteinG, per100g.carbG, per100g.fatG, sourceRef, timestamp, timestamp]);
  }
}

export async function initializeDatabase(db: NutritionDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON');

  const migrations = [createNutritionTables];
  await inTransaction(db, async () => {
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
    const version = row?.user_version;
    if (version === undefined || version < 0 || version > DATABASE_VERSION) {
      throw new Error('无法读取此版本的本地数据库。');
    }

    for (let index = version; index < migrations.length; index += 1) {
      await migrations[index](db);
      await db.execAsync(`PRAGMA user_version = ${index + 1}`);
    }
  });
}
