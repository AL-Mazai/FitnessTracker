import { useCallback, useEffect, useState } from 'react';

import { statisticsRepository } from '../../database/statistics-repository';
import type { DateRange, Statistics } from '../../domain/statistics';
import { useIntakeRevisionNumber } from '../nutrition/use-daily-intake';
import { useWorkoutRevisionNumber } from '../workouts/use-daily-workouts';

export function useStatistics({ start, end }: DateRange) {
  const meals = useIntakeRevisionNumber();
  const workouts = useWorkoutRevisionNumber();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ start: string; end: string; data: Statistics | null } | null>(null);
  const retry = useCallback(() => {
    setResult(null);
    setAttempt((value) => value + 1);
  }, []);
  useEffect(() => {
    let current = true;
    void statisticsRepository.getRange({ start, end }).then(
      (data) => { if (current) setResult({ start, end, data }); },
      () => { if (current) setResult({ start, end, data: null }); },
    );
    return () => { current = false; };
  }, [start, end, meals, workouts, attempt]);
  const visible = result?.start === start && result.end === end ? result : null;
  return { data: visible?.data ?? null, error: visible?.data === null, retry };
}
