import { runWithDatabase } from './connection.ts';
import { createNutritionRepository } from './nutrition-data.ts';
import { refreshBaselineSnapshot } from './workout-profile-data.ts';

export const nutritionRepository = createNutritionRepository(runWithDatabase, undefined, refreshBaselineSnapshot);
