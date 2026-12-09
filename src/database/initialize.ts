import { builtinExercises } from './workout-seed.ts';
import { inTransaction } from './sqlite-types.ts';
import type { NutritionDatabase } from './sqlite-types.ts';

export const DATABASE_VERSION = 6;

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
}

async function createWorkoutTables(db: NutritionDatabase) {
  await db.execAsync(`
    CREATE TABLE exercises (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuidV4}),
      name TEXT NOT NULL CHECK (length(trim(name)) > 0),
      category TEXT NOT NULL CHECK (category IN ('chest','back','shoulders','arms','legs','core','cardio')),
      source_type TEXT NOT NULL CHECK (source_type IN ('builtin','custom')),
      is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0,1)),
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX exercises_name_category_idx ON exercises(name, category);
    CREATE TABLE workout_sessions (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuidV4}),
      local_date TEXT NOT NULL,
      time_zone TEXT NOT NULL,
      start_at_ms INTEGER NOT NULL,
      end_at_ms INTEGER NOT NULL CHECK (end_at_ms > start_at_ms),
      duration_s INTEGER NOT NULL CHECK (duration_s > 0 AND duration_s <= 86400),
      activity TEXT NOT NULL CHECK (activity IN ('strength','walk','run','cycle')),
      intensity TEXT NOT NULL CHECK (intensity IN ('low','moderate','high')),
      speed_kmh REAL CHECK (speed_kmh IS NULL OR (speed_kmh > 0 AND speed_kmh <= 100)),
      met_snapshot REAL NOT NULL CHECK (met_snapshot > 0),
      met_source_snapshot TEXT NOT NULL,
      estimated_weight_kg REAL,
      estimated_gross_kcal REAL,
      estimated_net_kcal REAL,
      estimation_version INTEGER NOT NULL,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );
    CREATE INDEX workout_sessions_day_idx ON workout_sessions(local_date, start_at_ms);
    CREATE TABLE workout_exercises (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuidV4}),
      session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
      exercise_id TEXT REFERENCES exercises(id) ON DELETE SET NULL,
      name_snapshot TEXT NOT NULL CHECK (length(trim(name_snapshot)) > 0),
      category_snapshot TEXT NOT NULL CHECK (category_snapshot IN ('chest','back','shoulders','arms','legs','core','cardio')),
      position INTEGER NOT NULL CHECK (position > 0),
      duration_s INTEGER CHECK (duration_s IS NULL OR duration_s > 0),
      UNIQUE(session_id, position)
    );
    CREATE TABLE exercise_sets (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuidV4}),
      workout_exercise_id TEXT NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE,
      set_number INTEGER NOT NULL CHECK (set_number > 0),
      weight_kg REAL NOT NULL CHECK (weight_kg >= 0),
      reps INTEGER NOT NULL CHECK (reps > 0),
      UNIQUE(workout_exercise_id, set_number)
    );
    CREATE TABLE weight_records (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuidV4}),
      local_date TEXT NOT NULL UNIQUE,
      weight_kg REAL NOT NULL CHECK (weight_kg > 0 AND weight_kg <= 500),
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );
  `);
  const timestamp = Date.now();
  for (const exercise of builtinExercises) {
    await db.runAsync(`
      INSERT INTO exercises (id, name, category, source_type, created_at_ms, updated_at_ms)
      VALUES (?, ?, ?, 'builtin', ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, category = excluded.category, updated_at_ms = excluded.updated_at_ms
      WHERE exercises.source_type = 'builtin'
    `, [exercise.id, exercise.name, exercise.category, timestamp, timestamp]);
  }
}

async function addDietaryFiber(db: NutritionDatabase) {
  await db.execAsync(`
    ALTER TABLE foods ADD COLUMN fiber_g_per_100g REAL CHECK (fiber_g_per_100g BETWEEN 0 AND 100);
    ALTER TABLE meal_records ADD COLUMN fiber_g_per_100g_snapshot REAL CHECK (fiber_g_per_100g_snapshot BETWEEN 0 AND 100);
    ALTER TABLE meal_records ADD COLUMN fiber_g REAL CHECK (fiber_g >= 0);
  `);

  // USDA SR Legacy fiber values needed when migrating pre-v3 meal snapshots.
  const legacyFiber = [
    [173424, 0], [171477, 0], [172388, 0], [170641, 0], [168250, 0], [169757, 0.4], [168928, 1.8],
    [174924, 2.7], [172217, 0], [173944, 2.6], [171688, 2.4], [169967, 3.3], [170440, 1.8], [168483, 3.3],
  ];
  for (const [id, fiber] of legacyFiber) {
    await db.runAsync(`
      UPDATE foods SET fiber_g_per_100g = ? WHERE id = ? AND source_type = 'builtin'
    `, [fiber, `usda-sr-${id}`]);
  }

  await db.execAsync(`
    UPDATE meal_records
    SET (fiber_g_per_100g_snapshot, fiber_g) = (
      SELECT fiber_g_per_100g, fiber_g_per_100g * (meal_records.portion_g / 100.0)
      FROM foods WHERE id = meal_records.food_id AND source_type = 'builtin'
    )
    WHERE food_id IN (SELECT id FROM foods WHERE source_type = 'builtin' AND fiber_g_per_100g IS NOT NULL)
  `);
}

async function addBodyRecordsAndRemoveBuiltinFoods(db: NutritionDatabase) {
  await db.execAsync(`
    CREATE TABLE body_records (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuidV4}),
      local_date TEXT NOT NULL UNIQUE,
      weight_kg REAL CHECK (weight_kg > 0 AND weight_kg <= 500),
      chest_cm REAL CHECK (chest_cm > 0 AND chest_cm <= 500),
      arm_cm REAL CHECK (arm_cm > 0 AND arm_cm <= 200),
      waist_cm REAL CHECK (waist_cm > 0 AND waist_cm <= 500),
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      CHECK (coalesce(weight_kg, chest_cm, arm_cm, waist_cm) IS NOT NULL)
    );
    INSERT INTO body_records (id, local_date, weight_kg, created_at_ms, updated_at_ms)
    SELECT id, local_date, weight_kg, created_at_ms, updated_at_ms FROM weight_records;
    DROP TABLE weight_records;
    DELETE FROM foods WHERE source_type = 'builtin';
  `);
}

async function addWorkoutPlans(db: NutritionDatabase) {
  await db.execAsync(`
    CREATE TABLE workout_plans (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuidV4}),
      name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
      duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 1 AND 1440),
      exercises_json TEXT NOT NULL CHECK (json_valid(exercises_json) AND
        json_type(exercises_json) = 'array' AND json_array_length(exercises_json) > 0),
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );
    ALTER TABLE workout_sessions ADD COLUMN plan_name_snapshot TEXT
      CHECK (length(trim(plan_name_snapshot)) BETWEEN 1 AND 60);
    INSERT INTO exercises (id, name, category, source_type, created_at_ms, updated_at_ms)
      VALUES ('exercise-swim', '游泳', 'cardio', 'builtin', unixepoch() * 1000, unixepoch() * 1000),
             ('exercise-run-outdoor', '跑步', 'cardio', 'builtin', unixepoch() * 1000, unixepoch() * 1000)
      ON CONFLICT(name, category) DO NOTHING;
  `);
}

async function addFiberGoal(db: NutritionDatabase) {
  await db.execAsync(`
    ALTER TABLE user_profile ADD COLUMN fiber_g_goal REAL CHECK (fiber_g_goal BETWEEN 0.01 AND 10000);
    ALTER TABLE daily_energy_contexts ADD COLUMN fiber_g_goal REAL CHECK (fiber_g_goal BETWEEN 0.01 AND 10000);
  `);
}

export async function initializeDatabase(db: NutritionDatabase, target = DATABASE_VERSION): Promise<void> {
  if (!Number.isInteger(target) || target < 1 || target > DATABASE_VERSION) throw new Error('不支持的数据库目标版本。');
  await db.execAsync('PRAGMA foreign_keys = ON');

  const migrations = [createNutritionTables, createWorkoutTables, addDietaryFiber, addBodyRecordsAndRemoveBuiltinFoods, addWorkoutPlans, addFiberGoal];
  await inTransaction(db, async () => {
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
    const version = row?.user_version;
    if (version === undefined || version < 0 || version > DATABASE_VERSION) {
      throw new Error('无法读取此版本的本地数据库。');
    }

    for (let index = version; index < target; index += 1) {
      await migrations[index](db);
      await db.execAsync(`PRAGMA user_version = ${index + 1}`);
    }
  });
}
