import { runWithDatabase } from './connection.ts';
import { createWorkoutRepository } from './workout-data.ts';
import { createWorkoutPlanRepository } from './workout-plan-data.ts';

export const workoutRepository = createWorkoutRepository(runWithDatabase);
export const workoutPlanRepository = createWorkoutPlanRepository(runWithDatabase);
