import { runWithDatabase } from './connection.ts';
import { createWorkoutRepository } from './workout-data.ts';

export const workoutRepository = createWorkoutRepository(runWithDatabase);
