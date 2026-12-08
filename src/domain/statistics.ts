import { localMonthStart, parseLocalDateKey, shiftLocalDay, toLocalDateKey } from './local-date.ts';
import type { BodyRecord } from './body.ts';
import type { Nutrition } from './nutrition.ts';
import type { ExerciseCategory } from './workout.ts';

export type DateRange = { start: string; end: string };
export type DailyMealTotals = Nutrition & { day: string };
export type DailyExerciseTotals = { day: string; sessions: number; grossKcal: number | null };
export type DailyEnergyBalance = { day: string; balanceKcal: number | null };
export type EnergyPeriod = 'day' | 'week' | 'month';
export type EnergyBalancePeriod = DateRange & { balanceKcal: number | null; estimatedDays: number; calendarDays: number };
export type WeeklySessions = { week: string; sessions: number };
export type BodyPartFrequency = { category: ExerciseCategory; sessions: number };
export type Statistics = {
  meals: DailyMealTotals[];
  workouts: DailyExerciseTotals[];
  weeks: WeeklySessions[];
  bodyParts: BodyPartFrequency[];
  body: BodyRecord[];
  energyBalances: DailyEnergyBalance[];
};

export type TrendPoint = { day: string; value: number | null; missing?: 'estimate' | 'fiber' };
const msPerDay = 86400000;

export function dayDistance(start: string, end: string): number {
  return (Date.parse(end) - Date.parse(start)) / msPerDay;
}

export function validateRange({ start, end }: DateRange, today: string) {
  if (!parseLocalDateKey(start) || !parseLocalDateKey(end)) throw new Error('请输入有效的起止日期。');
  if (start > end) throw new Error('结束日期须在开始日期当天或之后。');
  if (end > today) throw new Error('请选择今天或更早的结束日期。');
}

export function recentRange(today: string, length: 7 | 30): DateRange {
  return { start: shiftDay(today, 1 - length), end: today };
}

export function shiftDay(day: string, offset: number): string {
  const value = parseLocalDateKey(day);
  if (!value) throw new Error('请选择有效的日期。');
  return toLocalDateKey(shiftLocalDay(value, offset));
}

export function mondayOf(day: string): string {
  const date = parseLocalDateKey(day);
  if (!date) throw new Error('请选择有效的日期。');
  return toLocalDateKey(shiftLocalDay(date, -((date.getDay() + 6) % 7)));
}

export function energyBalancePeriods(range: DateRange, rows: DailyEnergyBalance[], period: EnergyPeriod): EnergyBalancePeriod[] {
  const groups = new Map<string, EnergyBalancePeriod>();
  for (const { day, balanceKcal } of rows) {
    if (day < range.start || day > range.end) continue;
    const monthStart = `${day.slice(0, 7)}-01`;
    const start = period === 'week' ? mondayOf(day) : period === 'month' ? monthStart : day;
    let group = groups.get(start);
    if (!group) {
      const end = period === 'week' ? shiftDay(start, 6) : period === 'month'
        ? toLocalDateKey(shiftLocalDay(localMonthStart(parseLocalDateKey(monthStart)!, 1), -1))
        : start;
      const first = start < range.start ? range.start : start;
      const last = end > range.end ? range.end : end;
      group = { start: first, end: last, balanceKcal: null, estimatedDays: 0, calendarDays: dayDistance(first, last) + 1 };
      groups.set(start, group);
    }
    if (balanceKcal !== null) {
      group.balanceKcal = (group.balanceKcal ?? 0) + balanceKcal;
      group.estimatedDays += 1;
    }
  }
  return [...groups.values()].sort((first, second) => second.start.localeCompare(first.start));
}

// Pages start from the most recent end of the selected range.
export function rangePage(range: DateRange, page: number, size: number, step = 1) {
  const total = Math.ceil((dayDistance(range.start, range.end) / step + 1) / size);
  const index = Math.max(0, Math.min(page, total - 1));
  const end = shiftDay(range.end, -index * size * step);
  const start = shiftDay(end, -(size - 1) * step);
  return { range: { start: start < range.start ? range.start : start, end }, index, total };
}

export function trendPoints<T extends { day: string }>(
  range: DateRange,
  rows: T[],
  measure: (row: T) => number | null,
  missing?: TrendPoint['missing'],
): TrendPoint[] {
  const values = new Map(rows.map((row) => [row.day, row]));
  const start = parseLocalDateKey(range.start);
  if (!start) return [];
  return Array.from({ length: dayDistance(range.start, range.end) + 1 }, (_, index) => {
    const day = toLocalDateKey(shiftLocalDay(start, index));
    const row = values.get(day);
    const value = row === undefined ? null : measure(row);
    return { day, value, missing: row !== undefined && value === null ? missing : undefined };
  });
}
