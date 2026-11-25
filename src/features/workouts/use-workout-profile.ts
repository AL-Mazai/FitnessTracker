import { useCallback, useEffect, useState } from 'react';

import { workoutRepository } from '../../database/workout-repository';
import type { WorkoutProfile } from '../../domain/workout';
import { useWorkoutRevisionNumber } from './use-daily-workouts';

export function useWorkoutProfile(today?: string) {
  const revision = useWorkoutRevisionNumber();
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ data: WorkoutProfile | null; error: string | null } | null>(null);
  const reload = useCallback(() => { setResult(null); setRetry((value) => value + 1); }, []);

  useEffect(() => {
    let active = true;
    void workoutRepository.getProfile().then(
      (data) => active && setResult({ data, error: null }),
      () => active && setResult({ data: null, error: '身体资料暂时无法读取。' }),
    );
    return () => { active = false; };
  }, [today, revision, retry]);

  return { data: result?.data ?? null, error: result?.error ?? null, reload };
}
