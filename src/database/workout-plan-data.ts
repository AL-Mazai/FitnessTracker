import { validateWorkoutPlan } from '../domain/workout-plan.ts';
import type { WorkoutPlan, WorkoutPlanInput } from '../domain/workout-plan.ts';
import type { DatabaseRunner } from './sqlite-types.ts';

type PlanRow = Omit<WorkoutPlan, 'exercises'> & { exercisesJson: string };
const planColumns = 'id, name, duration_minutes AS durationMinutes, exercises_json AS exercisesJson';

function unpackPlan({ exercisesJson, ...row }: PlanRow): WorkoutPlan {
  const plan: WorkoutPlan = { ...row, exercises: JSON.parse(exercisesJson) };
  validateWorkoutPlan(plan);
  return plan;
}

export function createWorkoutPlanRepository(run: DatabaseRunner, now = Date.now) {
  return {
    listPlans() {
      return run(async (db) => (
        await db.getAllAsync<PlanRow>(`SELECT ${planColumns} FROM workout_plans ORDER BY updated_at_ms DESC, id`, [])
      ).map(unpackPlan));
    },
    savePlan(input: WorkoutPlanInput, id?: string) {
      return run(async (db) => {
        validateWorkoutPlan(input);
        const stamp = now();
        const values = [input.name.trim(), input.durationMinutes, JSON.stringify(input.exercises), stamp];
        const row = id
          ? await db.getFirstAsync<PlanRow>(`
              UPDATE workout_plans SET name=?, duration_minutes=?, exercises_json=?, updated_at_ms=?
              WHERE id=? RETURNING ${planColumns}
            `, [...values, id])
          : await db.getFirstAsync<PlanRow>(`
              INSERT INTO workout_plans (name, duration_minutes, exercises_json, updated_at_ms, created_at_ms)
              VALUES (?,?,?,?,?) RETURNING ${planColumns}
            `, [...values, stamp]);
        if (!row) throw new Error('无法保存训练计划。');
        return unpackPlan(row);
      });
    },
    deletePlan(id: string) {
      return run(async (db) => {
        const result = await db.runAsync('DELETE FROM workout_plans WHERE id=?', [id]);
        if (!result.changes) throw new Error('此训练计划已不存在。');
      });
    },
  };
}
