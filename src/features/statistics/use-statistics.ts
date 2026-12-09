import { useCallback, useEffect, useState } from 'react';

import { statisticsRepository } from '../../database/statistics-repository';
import type { DateRange } from '../../domain/statistics';
import { useIntakeRevisionNumber } from '../nutrition/use-daily-intake';
import { useWorkoutRevisionNumber } from '../workouts/use-daily-workouts';

export function useStatistics({ start, end }: DateRange) {
  const load = useCallback(() => statisticsRepository.getRange({ start, end }), [start, end]);
  return useStatisticsData(`${start}/${end}`, load);
}

export function useEnergyBalanceHistory(today: string) {
  return useStatisticsData(today, statisticsRepository.getEnergyBalanceHistory);
}

function useStatisticsData<T>(key: string, load: () => Promise<T>) {
  const meals = useIntakeRevisionNumber();
  const workouts = useWorkoutRevisionNumber();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; data: T | null } | null>(null);
  const retry = useCallback(() => {
    setResult(null);
    setAttempt((value) => value + 1);
  }, []);
  useEffect(() => {
    let current = true;
    void load().then(
      (data) => { if (current) setResult({ key, data }); },
      () => { if (current) setResult({ key, data: null }); },
    );
    return () => { current = false; };
  }, [key, load, meals, workouts, attempt]);
  const visible = result?.key === key ? result : null;
  return { data: visible?.data ?? null, error: visible?.data === null, retry };
}
