import { parseLocalDateKey, toLocalDateKey } from '../domain/local-date.ts';
import { validateRange } from '../domain/statistics.ts';
import type { DateRange } from '../domain/statistics.ts';
import { calculateBaseline, estimateWorkoutForSave, exerciseCategoryLabels, validateWorkout, workoutParameters } from '../domain/workout.ts';
import type { DailyWorkouts, Exercise, ExerciseCategory, WorkoutCalendarEntry, WorkoutEstimate, WorkoutExercise, WorkoutInput, WorkoutProfile, WorkoutSession, WorkoutSet } from '../domain/workout.ts';
import { inTransaction } from './sqlite-types.ts';
import type { DatabaseRunner, NutritionDatabase } from './sqlite-types.ts';
import { readWorkoutProfile, refreshBaselineSnapshot, writeWorkoutProfile } from './workout-profile-data.ts';

type SessionRow = Omit<WorkoutSession, 'estimate' | 'exercises'> & WorkoutEstimate;
type MovementRow = Omit<WorkoutExercise, 'sets'> & { id: string; sessionId: string };
type SetRow = WorkoutSet & { movementId: string };

const exerciseColumns = 'id, name, category, source_type AS sourceType';
const sessionColumns = `
  id, local_date AS localDate, time_zone AS timeZone, start_at_ms AS startAtMs,
  end_at_ms AS endAtMs, duration_s AS durationS, activity, intensity, speed_kmh AS speedKmh,
  met_snapshot AS met, met_source_snapshot AS source, estimated_weight_kg AS weightKg,
  estimated_gross_kcal AS grossKcal, estimated_net_kcal AS netKcal, estimation_version AS version,
  plan_name_snapshot AS planName
`;

function validateDay(day: string, today: string) {
  if (!parseLocalDateKey(day) || day > today) throw new Error('请选择今天或更早的日期。');
}

function toSession(row: SessionRow, exercises: WorkoutExercise[] = []): WorkoutSession {
  const { met, source, weightKg, grossKcal, netKcal, version, ...session } = row;
  return { ...session, estimate: { met, source, weightKg, grossKcal, netKcal, version }, exercises };
}

async function readMovements(db: NutritionDatabase, day: string) {
  const movements = await db.getAllAsync<MovementRow>(`
    SELECT m.id, m.session_id AS sessionId, m.exercise_id AS exerciseId, m.name_snapshot AS name,
      m.category_snapshot AS category, m.duration_s AS durationS
    FROM workout_exercises m JOIN workout_sessions w ON w.id=m.session_id
    WHERE w.local_date=? ORDER BY m.position
  `, [day]);
  const sets = await db.getAllAsync<SetRow>(`
    SELECT m.id AS movementId, s.weight_kg AS weightKg, s.reps
    FROM exercise_sets s JOIN workout_exercises m ON m.id=s.workout_exercise_id
    JOIN workout_sessions w ON w.id=m.session_id
    WHERE w.local_date=? ORDER BY s.set_number
  `, [day]);
  const setGroups = new Map<string, WorkoutSet[]>();
  for (const { movementId, ...set } of sets) {
    const group = setGroups.get(movementId) ?? [];
    group.push(set);
    setGroups.set(movementId, group);
  }
  const movementGroups = new Map<string, WorkoutExercise[]>();
  for (const { id, sessionId, ...movement } of movements) {
    const group = movementGroups.get(sessionId) ?? [];
    group.push({ ...movement, sets: setGroups.get(id) ?? [] });
    movementGroups.set(sessionId, group);
  }
  return movementGroups;
}

function sumEstimates(sessions: WorkoutSession[], kind: 'grossKcal' | 'netKcal'): number | null {
  let total = 0;
  for (const { estimate } of sessions) {
    const kcal = estimate[kind];
    if (kcal === null) return null;
    total += kcal;
  }
  return total;
}

async function writeSession(db: NutritionDatabase, input: WorkoutInput, estimate: WorkoutEstimate, stamp: number) {
  const { activity, intensity, speedKmh } = workoutParameters(input);
  const values = [
    input.localDate, input.timeZone, input.startAtMs, input.endAtMs, input.durationS,
    activity, intensity, speedKmh, estimate.met, estimate.source, estimate.weightKg,
    estimate.grossKcal, estimate.netKcal, estimate.version, stamp,
  ];
  if (input.id) {
    const result = await db.runAsync(`
      UPDATE workout_sessions SET local_date=?, time_zone=?, start_at_ms=?, end_at_ms=?, duration_s=?,
        activity=?, intensity=?, speed_kmh=?, met_snapshot=?, met_source_snapshot=?, estimated_weight_kg=?,
        estimated_gross_kcal=?, estimated_net_kcal=?, estimation_version=?, updated_at_ms=? WHERE id=?
    `, [...values, input.id]);
    if (!result.changes) throw new Error('此训练记录已不存在。');
    await db.runAsync('DELETE FROM workout_exercises WHERE session_id=?', [input.id]);
    return input.id;
  }
  const row = await db.getFirstAsync<{ id: string }>(`
    INSERT INTO workout_sessions (
      local_date, time_zone, start_at_ms, end_at_ms, duration_s, activity, intensity, speed_kmh,
      met_snapshot, met_source_snapshot, estimated_weight_kg, estimated_gross_kcal,
      estimated_net_kcal, estimation_version, updated_at_ms, created_at_ms, plan_name_snapshot
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id
  `, [...values, stamp, input.planName?.trim() ?? null]);
  if (!row) throw new Error('无法保存训练。');
  return row.id;
}

async function writeMovements(db: NutritionDatabase, sessionId: string, movements: WorkoutExercise[]) {
  for (const [position, exercise] of movements.entries()) {
    const row = await db.getFirstAsync<{ id: string }>(`
      INSERT INTO workout_exercises (session_id, exercise_id, name_snapshot, category_snapshot, position, duration_s)
      VALUES (?,(SELECT id FROM exercises WHERE id=?),?,?,?,?) RETURNING id
    `, [sessionId, exercise.exerciseId, exercise.name.trim(), exercise.category, position + 1, exercise.durationS]);
    if (!row) throw new Error('无法保存训练动作。');
    for (const [index, set] of exercise.sets.entries()) {
      await db.runAsync(
        'INSERT INTO exercise_sets (workout_exercise_id, set_number, weight_kg, reps) VALUES (?,?,?,?)',
        [row.id, index + 1, set.weightKg, set.reps],
      );
    }
  }
}

export function createWorkoutRepository(run: DatabaseRunner, now: () => Date = () => new Date()) {
  return {
    listExercises() {
      return run((db) => db.getAllAsync<Exercise>(
        `SELECT ${exerciseColumns} FROM exercises WHERE is_archived=0 ORDER BY category, name COLLATE NOCASE, id`, [],
      ));
    },
    createExercise(name: string, category: ExerciseCategory) {
      return run(async (db) => {
        const clean = name.trim();
        if (!clean || clean.length > 60) throw new Error('请输入 1 至 60 个字符的动作名称。');
        if (!Object.hasOwn(exerciseCategoryLabels, category)) throw new Error('请选择有效的动作分类。');
        const stamp = now().getTime();
        const exercise = await db.getFirstAsync<Exercise>(`
          INSERT INTO exercises (name, category, source_type, created_at_ms, updated_at_ms)
          VALUES (?, ?, 'custom', ?, ?) ON CONFLICT(name, category) DO NOTHING
          RETURNING ${exerciseColumns}
        `, [clean, category, stamp, stamp]);
        if (!exercise) throw new Error('这个分类已有同名动作。');
        return exercise;
      });
    },
    listWorkoutDates() {
      return run(async (db) => {
        const rows = await db.getAllAsync<{ localDate: string }>(
          'SELECT DISTINCT local_date AS localDate FROM workout_sessions WHERE local_date <= ? ORDER BY local_date DESC',
          [toLocalDateKey(now())],
        );
        return rows.map(({ localDate }) => localDate);
      });
    },
    async listWorkoutCalendarEntries(range: DateRange): Promise<WorkoutCalendarEntry[]> {
      validateRange(range, toLocalDateKey(now()));
      return run(async (db) => {
        const rows = await db.getAllAsync<{ localDate: string; planName: string | null }>(`
          SELECT local_date AS localDate, plan_name_snapshot AS planName
          FROM workout_sessions WHERE local_date BETWEEN ? AND ?
          ORDER BY local_date, plan_name_snapshot IS NULL, start_at_ms, id
        `, [range.start, range.end]);
        const entries = new Map<string, string[]>();
        for (const { localDate, planName } of rows) {
          const names = entries.get(localDate) ?? [];
          names.push(planName ?? '训练');
          entries.set(localDate, names);
        }
        return Array.from(entries, ([localDate, names]) => ({ localDate, names }));
      });
    },
    getDailyWorkouts(day: string): Promise<DailyWorkouts> {
      return run(async (db) => {
        const today = toLocalDateKey(now());
        validateDay(day, today);
        const rows = await db.getAllAsync<SessionRow>(
          `SELECT ${sessionColumns} FROM workout_sessions WHERE local_date=? ORDER BY start_at_ms, id`, [day],
        );
        const movements = rows.length ? await readMovements(db, day) : new Map<string, WorkoutExercise[]>();
        const sessions = rows.map((row) => toSession(row, movements.get(row.id)));
        const baseline = day === today
          ? calculateBaseline(await readWorkoutProfile(db, today), day)
          : (await db.getFirstAsync<{ baseline: number | null }>(
            'SELECT baseline_kcal AS baseline FROM daily_energy_contexts WHERE local_date=?', [day],
          ))?.baseline ?? null;
        return {
          sessions,
          durationS: sessions.reduce((sum, session) => sum + session.durationS, 0),
          grossKcal: sumEstimates(sessions, 'grossKcal'),
          netKcal: sumEstimates(sessions, 'netKcal'),
          baselineKcal: baseline,
        };
      });
    },
    saveWorkout(input: WorkoutInput) {
      return run(async (db) => {
        const time = now();
        const today = toLocalDateKey(time);
        const stamp = time.getTime();
        validateDay(input.localDate, today);
        validateWorkout(input);
        return inTransaction(db, async () => {
          const previous = input.id
            ? await db.getFirstAsync<SessionRow>(`SELECT ${sessionColumns} FROM workout_sessions WHERE id=?`, [input.id])
            : null;
          if (input.id && !previous) throw new Error('此训练记录已不存在。');
          const currentWeight = previous?.weightKg == null ? (await readWorkoutProfile(db, today)).weightKg : null;
          const estimate = estimateWorkoutForSave(input, currentWeight, previous ? toSession(previous) : undefined);
          const id = await writeSession(db, input, estimate, stamp);
          await writeMovements(db, id, input.exercises);
          if (input.localDate === today) await refreshBaselineSnapshot(db, today, stamp);
          return id;
        });
      });
    },
    deleteWorkout(id: string) {
      return run(async (db) => {
        const deleted = await db.runAsync('DELETE FROM workout_sessions WHERE id=?', [id]);
        if (!deleted.changes) throw new Error('此训练记录已不存在。');
      });
    },
    getProfile() {
      return run((db) => readWorkoutProfile(db, toLocalDateKey(now())));
    },
    saveProfile(profile: WorkoutProfile) {
      return run((db) => {
        const time = now();
        return writeWorkoutProfile(db, toLocalDateKey(time), time.getTime(), profile);
      });
    },
  };
}
