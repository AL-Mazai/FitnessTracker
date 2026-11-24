import { runWithDatabase } from './connection.ts';
import { createStatisticsRepository } from './statistics-data.ts';
import { createWeightRepository } from './weight-data.ts';

export const statisticsRepository = createStatisticsRepository(runWithDatabase);
export const weightRepository = createWeightRepository(runWithDatabase);
