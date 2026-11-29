import { isPlannedCardio, validateWorkoutExercises, validateWorkoutPlanName } from './workout.ts';
import type { WorkoutExercise } from './workout.ts';

export type WorkoutPlan = {
  id: string;
  name: string;
  durationMinutes: number;
  exercises: WorkoutExercise[];
};
export type WorkoutPlanInput = Omit<WorkoutPlan, 'id'>;

export function validateWorkoutPlan(plan: WorkoutPlanInput) {
  validateWorkoutPlanName(plan.name);
  if (!Number.isInteger(plan.durationMinutes) || plan.durationMinutes < 1 || plan.durationMinutes > 1440) {
    throw new Error('总时长须为 1 至 1440 分钟的整数。');
  }
  validateWorkoutExercises(plan.exercises, plan.durationMinutes * 60);
  if (plan.exercises.some((exercise) => exercise.category === 'cardio' && !isPlannedCardio(exercise))) {
    throw new Error('训练计划里的有氧动作请选择游泳或跑步。');
  }
}
