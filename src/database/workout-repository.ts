import { initializeDatabase } from './initialize.ts';
import { inTransaction } from './sqlite-types.ts';
import type { NutritionDatabase } from './sqlite-types.ts';
import { calculateBaseline, estimateWorkout, validateWorkout, validateWorkoutProfile } from '../domain/workout.ts';
import type { DailyWorkouts, Exercise, ExerciseCategory, WorkoutInput, WorkoutProfile, WorkoutSession } from '../domain/workout.ts';
import { parseLocalDateKey, toLocalDateKey } from '../domain/local-date.ts';

let connection: Promise<NutritionDatabase> | undefined;
async function getDatabase() {
  connection ??= import('expo-sqlite').then(({ openDatabaseAsync }) => openDatabaseAsync('fitness-tracker.db')).then(async (db) => { await initializeDatabase(db); return db; }).catch((error) => { connection = undefined; throw error; });
  return connection;
}

function validateDay(day: string) {
  if (!parseLocalDateKey(day) || day > toLocalDateKey(new Date())) throw new Error('请选择今天或更早的日期。');
}

type ExerciseRow = { id: string; name: string; category: ExerciseCategory; sourceType: 'builtin' | 'custom' };
const exerciseColumns = 'id, name, category, source_type AS sourceType';

export function createWorkoutRepository(openReadyDatabase: () => Promise<NutritionDatabase>, now: () => Date = () => new Date()) {
  let tail: Promise<unknown> = Promise.resolve();
  function run<Result>(operation: (db: NutritionDatabase) => Promise<Result>) {
    const pending = tail.then(async () => operation(await openReadyDatabase()));
    tail = pending.catch(() => undefined);
    return pending;
  }
  async function loadSession(db: NutritionDatabase, id: string): Promise<WorkoutSession | null> {
    const row = await db.getFirstAsync<any>('SELECT id,local_date AS localDate,time_zone AS timeZone,start_at_ms AS startAtMs,end_at_ms AS endAtMs,duration_s AS durationS,activity,intensity,speed_kmh AS speedKmh,met_snapshot AS met,met_source_snapshot AS source,estimated_weight_kg AS weightKg,estimated_gross_kcal AS grossKcal,estimated_net_kcal AS netKcal,estimation_version AS version FROM workout_sessions WHERE id = ?', [id]);
    if (!row) return null;
    const exerciseRows = await db.getAllAsync<any>('SELECT id,exercise_id AS exerciseId,name_snapshot AS name,category_snapshot AS category,duration_s AS durationS FROM workout_exercises WHERE session_id = ? ORDER BY position', [id]);
    const exercises = [];
    for (const exercise of exerciseRows) {
      const sets = await db.getAllAsync<any>('SELECT weight_kg AS weightKg,reps FROM exercise_sets WHERE workout_exercise_id = ? ORDER BY set_number', [exercise.id]);
      exercises.push({ exerciseId: exercise.exerciseId, name: exercise.name, category: exercise.category, durationS: exercise.durationS, sets });
    }
    return { id: row.id, localDate: row.localDate, timeZone: row.timeZone, startAtMs: row.startAtMs, endAtMs: row.endAtMs, durationS: row.durationS, activity: row.activity, intensity: row.intensity, speedKmh: row.speedKmh, estimate: { met: row.met, source: row.source, weightKg: row.weightKg, grossKcal: row.grossKcal, netKcal: row.netKcal, version: row.version }, exercises };
  }
  async function profileFromDb(db: NutritionDatabase): Promise<WorkoutProfile> {
    const profile = await db.getFirstAsync<any>('SELECT birth_date AS birthDate,height_cm AS heightCm,bmr_sex AS bmrSex FROM user_profile WHERE id=1', []);
    const weight = await db.getFirstAsync<{ weightKg: number }>('SELECT weight_kg AS weightKg FROM weight_records WHERE local_date <= ? ORDER BY local_date DESC LIMIT 1', [toLocalDateKey(now())]);
    return { birthDate: profile?.birthDate ?? null, heightCm: profile?.heightCm ?? null, bmrSex: profile?.bmrSex ?? null, weightKg: weight?.weightKg ?? null };
  }
  return {
    listExercises(query = '', category?: ExerciseCategory): Promise<Exercise[]> { return run(async (db) => { const q = query.trim().toLowerCase(); return db.getAllAsync<ExerciseRow>('SELECT ' + exerciseColumns + ' FROM exercises WHERE is_archived=0 AND (? = \'\' OR instr(lower(name),?)>0) AND (? IS NULL OR category=?) ORDER BY category,name COLLATE NOCASE', [q, q, category ?? null, category ?? null]); }); },
    createExercise(name: string, category: ExerciseCategory): Promise<Exercise> { return run(async (db) => { const clean = name.trim(); if (!clean || clean.length > 60) throw new Error('请输入 1 至 60 个字符的动作名称。'); const stamp = now().getTime(); const row = await db.getFirstAsync<ExerciseRow>('INSERT INTO exercises (name,category,source_type,created_at_ms,updated_at_ms) VALUES (?,? ,\'custom\',?,?) RETURNING ' + exerciseColumns, [clean, category, stamp, stamp]); if (!row) throw new Error('无法保存自定义动作。'); return row; }); },
    getDailyWorkouts(localDate: string): Promise<DailyWorkouts> { return run(async (db) => { validateDay(localDate); const ids = await db.getAllAsync<{ id: string }>('SELECT id FROM workout_sessions WHERE local_date=? ORDER BY start_at_ms', [localDate]); const sessions: WorkoutSession[] = []; for (const row of ids) { const session = await loadSession(db, row.id); if (session) sessions.push(session); } const gross = sessions.map((s) => s.estimate.grossKcal); const net = sessions.map((s) => s.estimate.netKcal); const profile = await profileFromDb(db); return { sessions, durationS: sessions.reduce((sum, s) => sum + s.durationS, 0), grossKcal: gross.some((v) => v === null) ? null : gross.reduce<number>((sum, v) => sum + (v ?? 0), 0), netKcal: net.some((v) => v === null) ? null : net.reduce<number>((sum, v) => sum + (v ?? 0), 0), baselineKcal: calculateBaseline(profile, localDate) }; }); },
    saveWorkout(input: WorkoutInput): Promise<string> { return run(async (db) => { validateDay(input.localDate); validateWorkout(input); const stamp = now(); const profile = await profileFromDb(db); let id = input.id; const previous = id ? await loadSession(db, id) : null; const estimate = estimateWorkout({ activity: input.activity, intensity: input.intensity, speedKmh: input.speedKmh, durationS: input.durationS, weightKg: previous?.estimate.weightKg ?? profile.weightKg }); await inTransaction(db, async () => { if (id) { const removed = await db.runAsync('DELETE FROM workout_sessions WHERE id=?', [id]); if (!removed.changes) throw new Error('此训练记录已不存在。'); } const row = await db.getFirstAsync<{ id: string }>('INSERT INTO workout_sessions (local_date,time_zone,start_at_ms,end_at_ms,duration_s,activity,intensity,speed_kmh,met_snapshot,met_source_snapshot,estimated_weight_kg,estimated_gross_kcal,estimated_net_kcal,estimation_version,created_at_ms,updated_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id', [input.localDate,input.timeZone,input.startAtMs,input.endAtMs,input.durationS,input.activity,input.intensity,input.speedKmh,estimate.met,estimate.source,estimate.weightKg,estimate.grossKcal,estimate.netKcal,estimate.version,previous?.startAtMs ?? stamp.getTime(),stamp.getTime()]); if (!row) throw new Error('无法保存训练。'); id = row.id; for (const [position, exercise] of input.exercises.entries()) { const saved = await db.getFirstAsync<{ id: string }>('INSERT INTO workout_exercises (session_id,exercise_id,name_snapshot,category_snapshot,position,duration_s) VALUES (?,?,?,?,?,?) RETURNING id', [id,exercise.exerciseId,exercise.name.trim(),exercise.category,position + 1,exercise.durationS]); if (!saved) throw new Error('无法保存训练动作。'); for (const [number, set] of exercise.sets.entries()) await db.runAsync('INSERT INTO exercise_sets (workout_exercise_id,set_number,weight_kg,reps) VALUES (?,?,?,?)', [saved.id,number + 1,set.weightKg,set.reps]); } }); if (!id) throw new Error('无法获取训练记录编号。'); return id; }); },
    deleteWorkout(id: string): Promise<void> { return run(async (db) => { const result = await db.runAsync('DELETE FROM workout_sessions WHERE id=?', [id]); if (!result.changes) throw new Error('此训练记录已不存在。'); }); },
    getProfile(): Promise<WorkoutProfile> { return run((db) => profileFromDb(db)); },
    saveProfile(profile: WorkoutProfile): Promise<void> { return run(async (db) => { validateWorkoutProfile(profile, toLocalDateKey(now())); const stamp = now().getTime(); await db.runAsync('INSERT INTO user_profile (id,birth_date,height_cm,bmr_sex,updated_at_ms) VALUES (1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET birth_date=excluded.birth_date,height_cm=excluded.height_cm,bmr_sex=excluded.bmr_sex,updated_at_ms=excluded.updated_at_ms', [profile.birthDate,profile.heightCm,profile.bmrSex,stamp]); if (profile.weightKg !== null) await db.runAsync('INSERT INTO weight_records (local_date,weight_kg,created_at_ms,updated_at_ms) VALUES (?,?,?,?) ON CONFLICT(local_date) DO UPDATE SET weight_kg=excluded.weight_kg,updated_at_ms=excluded.updated_at_ms', [toLocalDateKey(now()),profile.weightKg,stamp,stamp]); }); },
  };
}

const repository = createWorkoutRepository(getDatabase);
export const workoutRepository = repository;
