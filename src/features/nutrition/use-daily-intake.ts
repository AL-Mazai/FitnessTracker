import { useCallback, useEffect, useState } from 'react';
import { create } from 'zustand';

import { nutritionRepository } from '../../database/nutrition-repository';
import type { DailyIntake } from '../../domain/nutrition';

const useIntakeRevision = create<{ revision: number }>(() => ({ revision: 0 }));

export function useIntakeRevisionNumber() { return useIntakeRevision((state) => state.revision); }

export function notifyIntakeChanged(): void {
  useIntakeRevision.setState(({ revision }) => ({ revision: revision + 1 }));
}

type Result =
  | { date: string; data: DailyIntake; error: null }
  | { date: string; data: null; error: string };

export function useDailyIntake(date: string) {
  const revision = useIntakeRevisionNumber();
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const reload = useCallback(() => {
    setResult(null);
    setRetry((value) => value + 1);
  }, []);

  useEffect(() => {
    let current = true;
    void nutritionRepository.getDailyIntake(date).then(
      (data) => {
        if (current) setResult({ date, data, error: null });
      },
      () => {
        if (current) setResult({ date, data: null, error: '暂时无法读取饮食数据。请重试。' });
      },
    );
    return () => { current = false; };
  }, [date, retry, revision]);

  const visible = result?.date === date ? result : null;
  return {
    data: visible?.data ?? null,
    error: visible?.error ?? null,
    loading: visible === null,
    reload,
  };
}
