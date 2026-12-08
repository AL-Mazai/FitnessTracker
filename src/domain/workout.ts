import { parseLocalDateKey, shiftLocalDay, toLocalDateKey } from './local-date.ts';
import type { BodyMeasurements } from './body.ts';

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
export type WorkoutActivity = 'strength' | 'walk' | 'run' | 'cycle';
export const activityLabels = { strength: '力量训练', walk: '步行', run: '跑步', cycle: '骑行' } as const;

export type WorkoutSet = { weightKg: number; reps: number };
export const maxWorkoutSetCount = 100;
export type WorkoutExercise = {
  exerciseId: string | null;
  name: string;
  category: ExerciseCategory;
  durationS: number | null;
  sets: WorkoutSet[];
};
export type WorkoutCalendarEntry = { localDate: string; names: string[] };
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
  planName: string | null;
  activity: WorkoutActivity;
  intensity: WorkoutIntensity;
  speedKmh: number | null;
  estimate: WorkoutEstimate;
  exercises: WorkoutExercise[];
};
type WorkoutParameters = Pick<WorkoutSession, 'activity' | 'intensity' | 'speedKmh'>;
export type WorkoutInput = WorkoutTiming & { id?: string; planName?: string; exercises: WorkoutExercise[] } &
  ({ estimationMode: 'automatic' } | (WorkoutParameters & { estimationMode?: undefined }));
type ProfileBasics = {
  birthDate: string | null;
  heightCm: number | null;
  bmrSex: 'female' | 'male' | null;
};
export type WorkoutProfile = ProfileBasics & BodyMeasurements;
export type DailyWorkouts = {
  sessions: WorkoutSession[];
  durationS: number;
  grossKcal: number | null;
  netKcal: number | null;
  baselineKcal: number | null;
};

// 2024 Adult Compendium of Physical Activities, https://pacompendium.com/
type MetEntry = readonly [code: string, met: number];
const metByIntensity: Record<WorkoutActivity, Record<WorkoutIntensity, MetEntry>> = {
  strength: { low: ['02054', 3.5], moderate: ['02052', 5], high: ['02050', 6] },
  walk: { low: ['17152', 2.8], moderate: ['17190', 3.8], high: ['17200', 4.8] },
  run: { low: ['12028', 6.5], moderate: ['12020', 7.5], high: ['12050', 9.3] },
  cycle: { low: ['01015', 4.3], moderate: ['01016', 7], high: ['01017', 9] },
};

// Speed-based entries are coarse pace bands. Cutoffs follow the lower end of
// the corresponding reference pace, in mph. Gaps use the preceding band.
const paceBands: Record<Exclude<WorkoutActivity, 'strength'>, readonly (readonly [number, ...MetEntry])[]> = {
  walk: [[4, '17220', 5.5], [3.5, '17200', 4.8], [2.8, '17190', 3.8],
    [2.5, '17170', 3], [2, '17152', 2.8], [0, '17151', 2.3]],
  run: [[8, '12090', 12], [7, '12070', 11], [6, '12050', 9.3], [5, '12030', 8.5],
    [4.3, '12029', 7.8], [4, '12028', 6.5], [0, '12026', 3.3]],
  cycle: [[20, '01060', 16.8], [16, '01050', 12], [14, '01040', 10], [12, '01030', 8],
    [10, '01020', 6.8], [0, '01010', 4]],
};

export function estimateMet(activity: WorkoutActivity, intensity: WorkoutIntensity, speedKmh: number | null) {
  const pace = activity !== 'strength' && speedKmh !== null
    ? paceBands[activity].find(([mph]) => speedKmh >= mph * 1.609344)
    : undefined;
  const [code, met] = pace ? [pace[1], pace[2]] : metByIntensity[activity][intensity];
  return { met, source: `2024 Adult Compendium · ${code}` };
}

export function estimateWorkout(args: {
  activity: WorkoutActivity;
  intensity: WorkoutIntensity;
  speedKmh: number | null;
  durationS: number;
  weightKg: number | null;
}): WorkoutEstimate {
  const { met, source } = estimateMet(args.activity, args.intensity, args.speedKmh);
  return calculateWorkoutCalories(met, source, args.durationS, args.weightKg, 1);
}

const cardioActivities = new Map<string, Exclude<WorkoutActivity, 'strength'> | 'swim'>([
  ['exercise-walk', 'walk'], ['exercise-run', 'run'], ['exercise-cycle', 'cycle'],
  ['exercise-run-outdoor', 'run'], ['exercise-swim', 'swim'],
]);

function workoutActivityForExercise(exercise: Pick<WorkoutExercise, 'category' | 'exerciseId' | 'name'>) {
  if (exercise.category !== 'cardio') return 'strength';
  const known = cardioActivities.get(exercise.exerciseId ?? '');
  if (known) return known;
  if (exercise.name === '游泳') return 'swim';
  if (exercise.name === '跑步') return 'run';
  return 'cardio';
}

export function isPlannedCardio(exercise: Pick<WorkoutExercise, 'category' | 'exerciseId' | 'name'>): boolean {
  const activity = workoutActivityForExercise(exercise);
  return activity === 'run' || activity === 'swim';
}

export function workoutParameters(input: WorkoutInput): WorkoutParameters {
  if (input.estimationMode === 'automatic') {
    const [first] = input.exercises;
    const activity = first ? workoutActivityForExercise(first) : 'strength';
    // Automatic sessions derive their activity from exercise snapshots. These columns serve the legacy estimator.
    return { activity: activity === 'cardio' || activity === 'swim' ? 'walk' : activity, intensity: 'moderate', speedKmh: null };
  }
  const { activity, intensity, speedKmh } = input;
  return { activity, intensity, speedKmh };
}

function automaticWorkoutMet(exercises: WorkoutExercise[]) {
  const activities = [...new Set(exercises.map(workoutActivityForExercise))].sort();
  const entries = activities.map((activity): MetEntry => {
    if (activity === 'strength') return metByIntensity.strength.low;
    if (activity === 'cardio') return metByIntensity.walk.moderate;
    if (activity === 'swim') return ['18310', 6];
    return metByIntensity[activity].moderate;
  });
  const met = entries.reduce((sum, [, value]) => sum + value, 0) / entries.length;
  const codes = [...new Set(entries.map(([code]) => code))].join(' / ');
  const method = activities.length > 1 ? ' · 混合类型等时估算' : '';
  const fallback = activities.includes('cardio') ? ' · 自定义有氧按步行参考' : '';
  return { met, source: `2024 Adult Compendium · ${codes}${method}${fallback}` };
}

function calculateWorkoutCalories(met: number, source: string, durationS: number, weightKg: number | null, version: number): WorkoutEstimate {
  if (weightKg === null) return { met, source, weightKg, grossKcal: null, netKcal: null, version };
  const base = 3.5 * weightKg / 200 * (durationS / 60);
  return { met, source, weightKg, grossKcal: met * base, netKcal: Math.max(met - 1, 0) * base, version };
}

export function estimateWorkoutForSave(input: WorkoutInput, currentWeight: number | null,
  previous?: Pick<WorkoutSession, 'activity' | 'intensity' | 'speedKmh' | 'durationS' | 'estimate'>,
): WorkoutEstimate {
  const weightKg = previous?.estimate.weightKg ?? currentWeight;
  if (input.estimationMode === 'automatic') {
    const { met, source } = automaticWorkoutMet(input.exercises);
    const snapshot = previous?.estimate;
    if (snapshot?.version === 2 && snapshot.met === met && snapshot.source === source &&
      snapshot.weightKg === weightKg && previous?.durationS === input.durationS) return snapshot;
    return calculateWorkoutCalories(met, source, input.durationS, weightKg, 2);
  }

  if (previous?.estimate.version === 1 && previous.estimate.weightKg === weightKg && previous.durationS === input.durationS &&
    previous.activity === input.activity && previous.intensity === input.intensity && previous.speedKmh === input.speedKmh) return previous.estimate;
  return estimateWorkout({ ...input, weightKg });
}

export function parseClock(value: string): [number, number] | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour <= 23 && minute <= 59 ? [hour, minute] : null;
}

export function makeWorkoutTiming(localDate: string, start: string, end: string): WorkoutTiming {
  const day = parseLocalDateKey(localDate);
  if (!day) throw new Error('请选择有效的训练日期。');
  const startClock = parseClock(start.trim());
  const endClock = parseClock(end.trim());
  if (!startClock || !endClock) throw new Error('请输入有效的开始和结束时间。');
  const startMinute = startClock[0] * 60 + startClock[1];
  const endMinute = endClock[0] * 60 + endClock[1];
  if (startMinute === endMinute) throw new Error('训练时长必须大于 0 分钟。');
  const startAtMs = applyClock(day, startClock);
  const endAtMs = applyClock(endMinute < startMinute ? shiftLocalDay(day, 1) : day, endClock);
  const durationS = (endAtMs - startAtMs) / 1000;
  if (durationS < 60 || durationS > 24 * 60 * 60) throw new Error('训练时长须在 1 分钟至 24 小时内。');
  return { localDate, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, startAtMs, endAtMs, durationS };
}

export function makeWorkoutDuration(localDate: string, minutes: number, now: Date, previous?: WorkoutTiming): WorkoutTiming {
  const day = parseLocalDateKey(localDate);
  if (!day) throw new Error('请选择有效的训练日期。');
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new Error('总时长须为 1 至 1440 分钟的整数。');
  const durationS = minutes * 60;
  if (previous?.localDate === localDate && previous.durationS === durationS) return previous;
  day.setHours(0, 0, 0, 0);
  const startOfDay = day.getTime();
  const nowMinute = Math.floor(now.getTime() / 60000) * 60000;
  const startAtMs = previous?.localDate === localDate ? previous.startAtMs : localDate === toLocalDateKey(now)
    ? Math.max(startOfDay, nowMinute - durationS * 1000)
    : startOfDay;
  return { localDate, timeZone: previous?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    startAtMs, endAtMs: startAtMs + durationS * 1000, durationS };
}

export function workoutSessionLabel(session: WorkoutSession) {
  if (session.planName) return session.planName;
  if (session.estimate.version === 1) return activityLabels[session.activity];
  const types = new Set(session.exercises.map(workoutActivityForExercise));
  if (types.size > 1) return '混合训练';
  const [type] = types;
  if (type === 'swim') return '游泳';
  return type === 'cardio' || !type ? '有氧训练' : activityLabels[type];
}

function applyClock(day: Date, [hour, minute]: [number, number]): number {
  const time = new Date(day);
  time.setHours(hour, minute, 0, 0);
  if (time.getHours() !== hour || time.getMinutes() !== minute) throw new Error('此时间因夏令时调整不存在。');
  return time.getTime();
}

export function workoutTimeFields(timing: WorkoutTiming): { start: string; end: string } {
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: timing.timeZone,
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  });
  return { start: clock.format(timing.startAtMs), end: clock.format(timing.endAtMs) };
}

export function validateWorkout(input: WorkoutInput): void {
  const { startAtMs, endAtMs, durationS } = input;
  if (!Number.isSafeInteger(startAtMs) || !Number.isSafeInteger(endAtMs) ||
    !Number.isInteger(durationS) || durationS < 60 || durationS > 86400 ||
    endAtMs - startAtMs !== durationS * 1000) throw new Error('请检查训练时长。');
  if (input.estimationMode !== 'automatic' && (!Object.hasOwn(activityLabels, input.activity) || !Object.hasOwn(intensityLabels, input.intensity))) {
    throw new Error('请选择运动类型和强度。');
  }
  if (input.planName !== undefined) validateWorkoutPlanName(input.planName);
  validateWorkoutExercises(input.exercises, durationS);
  if (input.estimationMode !== 'automatic' && input.speedKmh !== null &&
    (input.activity === 'strength' || !Number.isFinite(input.speedKmh) || input.speedKmh <= 0 || input.speedKmh > 100)) {
    throw new Error('有氧运动速度须大于 0 且不超过 100 km/h。');
  }
}

export function validateWorkoutExercises(exercises: WorkoutExercise[], durationS: number) {
  if (!exercises.length) throw new Error('请至少添加一个训练动作。');
  for (const exercise of exercises) {
    if (!exercise.name.trim() || !Object.hasOwn(exerciseCategoryLabels, exercise.category)) throw new Error('请检查训练动作。');
    if (exercise.durationS !== null && (!Number.isInteger(exercise.durationS) || exercise.durationS < 1 || exercise.durationS > durationS)) {
      throw new Error(`${exercise.name}的时长须大于 0 且不超过本次训练时长。`);
    }
    if (exercise.category !== 'cardio' && exercise.sets.length === 0) throw new Error(`请为${exercise.name}添加至少一组。`);
    if (!exercise.sets.every(isValidWorkoutSet)) {
      throw new Error(`${exercise.name}每组重量须为 0 至 1000 kg，次数须为 1 至 9999 的整数。`);
    }
  }
}

export function validateWorkoutPlanName(name: string) {
  const length = name.trim().length;
  if (length < 1 || length > 60) throw new Error('请输入 1 至 60 个字符的计划名称。');
}

export function isValidWorkoutSet({ weightKg, reps }: WorkoutSet): boolean {
  return Number.isFinite(weightKg) && weightKg >= 0 && weightKg <= 1000 && Number.isInteger(reps) && reps >= 1 && reps <= 9999;
}

export function repeatWorkoutSets(count: number, set: WorkoutSet): WorkoutSet[] {
  if (!Number.isInteger(count) || count < 1 || count > maxWorkoutSetCount) {
    throw new Error(`组数须为 1 至 ${maxWorkoutSetCount} 的整数。`);
  }
  if (!isValidWorkoutSet(set)) throw new Error('每组重量须为 0 至 1000 kg，次数须为 1 至 9999 的整数。');
  return Array.from({ length: count }, () => ({ ...set }));
}

export function ageOnDate(birthDate: string | null, localDate: string): number | null {
  const birth = birthDate ? parseLocalDateKey(birthDate) : null;
  const day = parseLocalDateKey(localDate);
  if (!birth || !day || birth > day) return null;
  let age = day.getFullYear() - birth.getFullYear();
  if (day < new Date(day.getFullYear(), birth.getMonth(), birth.getDate())) age -= 1;
  return age;
}

export function calculateBaseline(profile: ProfileBasics & Pick<BodyMeasurements, 'weightKg'>, localDate: string): number | null {
  if (!profile.heightCm || !profile.weightKg || !profile.bmrSex || profile.heightCm <= 0 || profile.weightKg <= 0) return null;
  const age = ageOnDate(profile.birthDate, localDate);
  if (age === null || age < 18 || age > 120) return null;
  const adjustment = profile.bmrSex === 'male' ? 5 : -161;
  const baseline = (10 * profile.weightKg + 6.25 * profile.heightCm - 5 * age + adjustment) * 1.2;
  return Number.isFinite(baseline) && baseline > 0 ? baseline : null;
}

export function validateWorkoutProfile(profile: ProfileBasics, today: string): void {
  if (profile.birthDate && (!parseLocalDateKey(profile.birthDate) || profile.birthDate > today)) throw new Error('请输入有效的出生日期。');
  if (profile.heightCm !== null && (!Number.isFinite(profile.heightCm) || profile.heightCm <= 0 || profile.heightCm > 250)) throw new Error('身高须在 0 至 250 cm 之间。');
}

export function calculateEnergyBalance(kcal: number | null, daily: Pick<DailyWorkouts, 'baselineKcal' | 'netKcal'>) {
  const totalKcal = daily.baselineKcal === null || daily.netKcal === null ? null : daily.baselineKcal + daily.netKcal;
  return { totalKcal, balanceKcal: kcal === null || totalKcal === null ? null : kcal - totalKcal };
}
