const dateKeyPattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function toLocalDateKey(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDateKey(key: string): Date | null {
  const match = dateKeyPattern.exec(key);
  if (!match) return null;

  const [, year, month, day] = match;
  // Local noon keeps day arithmetic away from most daylight-saving transitions.
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(Number(year), Number(month) - 1, Number(day));
  return toLocalDateKey(date) === key ? date : null;
}

export function shiftLocalDay(date: Date, days: number): Date {
  const shifted = new Date(date);
  shifted.setHours(12, 0, 0, 0);
  shifted.setDate(shifted.getDate() + days);
  return shifted;
}

export function localMonthStart(date: Date, offset = 0): Date {
  const month = new Date(date);
  month.setHours(12, 0, 0, 0);
  month.setFullYear(date.getFullYear(), date.getMonth() + offset, 1);
  return month;
}

export function formatLocalDateLabel(date: Date): string {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatLocalWeekday(date: Date): string {
  return weekdays[date.getDay()];
}
