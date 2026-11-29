import { runWithDatabase } from './connection.ts';
import { createStatisticsRepository } from './statistics-data.ts';
import { createBodyRepository } from './body-data.ts';

export const statisticsRepository = createStatisticsRepository(runWithDatabase);
export const bodyRepository = createBodyRepository(runWithDatabase);
