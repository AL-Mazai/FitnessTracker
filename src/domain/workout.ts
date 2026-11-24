import { parseLocalDateKey } from './local-date.ts';

export const exerciseCategoryLabels = {
  chest: '胸部',
  back: '背部',
  shoulders: '肩部',
  arms: '手臂',
  legs: '腿部',
  core: '腹部',
  cardio: '有氧',
} as const;
export type ExerciseCategory = keyof typeof exerciseCategoryLabels;
export const exerciseCategories = Object.keys(exerciseCategoryLabels) as ExerciseCategory[];

export type Exercise = {
  id: string;
  name: string;
  category: ExerciseCategory;
  sourceType: 'builtin' | 'custom';
};

export const intensityLabels = { low: '低强度', moderate: '中强度', high: '高强度' } as const;
export type WorkoutIntensity = keyof typeof intensityLabels;
export const workoutIntensities = Object.keys(intensityLabels) as WorkoutIntensity[];
export type WorkoutActivity = 'strength' | 'walk' | 'run' | 'cycle';
export const activityLabels = { strength: '力量训练', walk: '步行', run: '跑步', cycle: '骑行' } as const;
export const workoutActivities = Object.keys(activityLabels) as WorkoutActivity[];

export type WorkoutSet = { weightKg: number; reps: number };
export type WorkoutExercise = {
  exerciseId: string | null;
  name: string;
  category: ExerciseCategory;
  durationS: number | null;
  sets: WorkoutSet[];
};
export type WorkoutTiming = {
  localDate: string;
  timeZone: string;
  startAtMs: number;
  endAtMs: number;
  durationS: number;
};
export type WorkoutEstimate = {
  met: number;
  source: string;
  weightKg: number | null;
  grossKcal: number | null;
  netKcal: number | null;
  version: number;
};
export type WorkoutSession = WorkoutTiming & {
  id: string;
  activity: WorkoutActivity;
  intensity: WorkoutIntensity;
  speedKmh: number | null;
  estimate: WorkoutEstimate;
  exercises: WorkoutExercise[];
};
export type WorkoutInput = Omit<WorkoutSession, 'id' | 'estimate'> & { id?: string };
export type WorkoutProfile = {
  birthDate: string | null;
  heightCm: number | null;
  bmrSex: 'female' | 'male' | null;
  weightKg: number | null;
};
export type DailyWorkouts = {
  sessions: WorkoutSession[];
  durationS: number;
  grossKcal: number | null;
  netKcal: number | null;
  baselineKcal: number | null;
};

export function estimateMet(activity: WorkoutActivity, intensity: WorkoutIntensity, speedKmh: number | null): { met: number; source: string } {
  if (activity === 'strength') {
    const met = { low: 3.5, moderate: 5, high: 6 }[intensity];
    return { met, source: `Compendium resistance training · ${intensityLabels[intensity]}` };
  }
  const base = {
    walk: { low: 2.8, moderate: 3.5, high: 4.3 },
    run: { low: 6, moderate: 8.3, high: 11.5 },
    cycle: { low: 4, moderate: 6.8, high: 10 },
  }[activity];
  const adjustment = speedKmh === null ? 0 : activity === 'walk'
    ? speedKmh >= 6 ? 0.8 : speedKmh >= 4.5 ? 0.3 : 0
    : activity === 'run'
      ? speedKmh >= 10 ? 1.5 : speedKmh >= 8 ? 0.7 : 0
      : speedKmh >= 20 ? 1.4 : speedKmh >= 15 ? 0.6 : 0;
  return { met: base[intensity] + adjustment, source: `Compendium ${activityLabels[activity]} · ${intensityLabels[intensity]}` };
}

export function estimateWorkout(args: {
  activity: WorkoutActivity;
  intensity: WorkoutIntensity;
  speedKmh: number | null;
  durationS: number;
  weightKg: number | null;
}): WorkoutEstimate {
  const { met, source } = estimateMet(args.activity, args.intensity, args.speedKmh);
  if (args.weightKg === null) return { met, source, weightKg: null, grossKcal: null, netKcal: null, version: 1 };
  const minutes = args.durationS / 60;
  const base = 3.5 * args.weightKg / 200 * minutes;
  return { met, source, weightKg: args.weightKg, grossKcal: met * base, netKcal: Math.max(met - 1, 0) * base, version: 1 };
}

function parseClock(value: string): [number, number] | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour <= 23 && minute <= 59 ? [hour, minute] : null;
}

export function makeWorkoutTiming(localDate: string, start: string, end: string, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone): WorkoutTiming {
  if (!parseLocalDateKey(localDate)) throw new Error('请选择有效的训练日期。');
  const startClock = parseClock(start);
  const endClock = parseClock(end);
  if (!startClock || !endClock) throw new Error('请输入有效的开始和结束时间。');
  if (start === end) throw new Error('训练时长必须大于 0 分钟。');
  const day = parseLocalDateKey(localDate)!;
  const startAt = new Date(day);
  startAt.setHours(startClock[0], startClock[1], 0, 0);
  const endAt = new Date(day);
  endAt.setHours(endClock[0], endClock[1], 0, 0);
  if (endAt <= startAt) endAt.setDate(endAt.getDate() + 1);
  const durationS = Math.round((endAt.getTime() - startAt.getTime()) / 1000);
  if (durationS < 60 || durationS > 24 * 60 * 60) throw new Error('训练时长须在 1 分钟至 24 小时内。');
  return { localDate, timeZone, startAtMs: startAt.getTime(), endAtMs: endAt.getTime(), durationS };
}

export function workoutTimeFields(timing: WorkoutTiming): { start: string; end: string } {
  const format = (timestamp: number) => {
    const value = new Date(timestamp);
    return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
  };
  return { start: format(timing.startAtMs), end: format(timing.endAtMs) };
}

export function validateWorkout(input: WorkoutInput): void {
  if (!input.exercises.length) throw new Error('请至少添加一个训练动作。');
  if (!input.exercises.every((exercise) => exercise.name.trim() && exercise.sets.every((set) => Number.isFinite(set.weightKg) && set.weightKg >= 0 && Number.isInteger(set.reps) && set.reps > 0))) {
    throw new Error('请检查动作名称、重量和次数。');
  }
  if (input.activity !== 'strength' && input.speedKmh !== null && (!Number.isFinite(input.speedKmh) || input.speedKmh <= 0 || input.speedKmh > 100)) throw new Error('请输入有效的运动速度。');
  if (input.activity === 'strength' && input.exercises.some((exercise) => exercise.sets.length === 0)) throw new Error('力量动作至少需要一组训练数据。');
}

export function calculateBaseline(profile: WorkoutProfile, localDate: string): number | null {
  if (!profile.birthDate || !profile.heightCm || !profile.weightKg || !profile.bmrSex) return null;
  const birth = parseLocalDateKey(profile.birthDate);
  const day = parseLocalDateKey(localDate);
  if (!birth || !day || profile.heightCm <= 0 || profile.weightKg <= 0) return null;
  let age = day.getFullYear() - birth.getFullYear();
  if (day < new Date(day.getFullYear(), birth.getMonth(), birth.getDate())) age -= 1;
  if (age < 18 || age > 120) return null;
  const adjustment = profile.bmrSex === 'male' ? 5 : -161;
  return (10 * profile.weightKg + 6.25 * profile.heightCm - 5 * age + adjustment) * 1.2;
}

export function validateWorkoutProfile(profile: WorkoutProfile, today: string): void {
  if (profile.birthDate && (!parseLocalDateKey(profile.birthDate) || profile.birthDate > today)) throw new Error('请输入有效的出生日期。');
  if (profile.heightCm !== null && (!Number.isFinite(profile.heightCm) || profile.heightCm <= 0 || profile.heightCm > 250)) throw new Error('身高须在 0 至 250 cm 之间。');
  if (profile.weightKg !== null && (!Number.isFinite(profile.weightKg) || profile.weightKg <= 0 || profile.weightKg > 500)) throw new Error('体重须在 0 至 500 kg 之间。');
}

export function calculateEnergyBalance(kcal: number | null, daily: DailyWorkouts) {
  const totalKcal = daily.baselineKcal === null || daily.netKcal === null ? null : daily.baselineKcal + daily.netKcal;
  return { totalKcal, balanceKcal: kcal === null || totalKcal === null ? null : kcal - totalKcal };
}
