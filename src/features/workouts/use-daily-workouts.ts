import { useCallback, useEffect, useState } from 'react';
import { create } from 'zustand';

import { workoutRepository } from '../../database/workout-repository';
import type { DailyWorkouts } from '../../domain/workout';

const useRevision = create<{ value: number }>(() => ({ value: 0 }));
export function notifyWorkoutsChanged() { useRevision.setState(({ value }) => ({ value: value + 1 })); }
export function useWorkoutRevisionNumber() { return useRevision((state) => state.value); }

export function useDailyWorkouts(day: string) {
  const revision = useWorkoutRevisionNumber();
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ day: string; data: DailyWorkouts | null; error: string | null } | null>(null);
  const reload = useCallback(() => { setResult(null); setRetry((value) => value + 1); }, []);
  useEffect(() => {
    let active = true;
    void workoutRepository.getDailyWorkouts(day).then(
      (data) => active && setResult({ day, data, error: null }),
      () => active && setResult({ day, data: null, error: '暂时无法读取训练数据，请重试。' }),
    );
    return () => { active = false; };
  }, [day, retry, revision]);
  const visible = result?.day === day ? result : null;
  return { data: visible?.data ?? null, error: visible?.error ?? null, loading: visible === null, reload };
}
