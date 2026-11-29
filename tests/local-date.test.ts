import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  formatLocalDateLabel,
  formatLocalWeekday,
  localMonthStart,
  parseLocalDateKey,
  shiftLocalDay,
  toLocalDateKey,
} from '../src/domain/local-date.ts';

test('local date keys use calendar fields near local midnight', () => {
  assert.equal(toLocalDateKey(new Date(2026, 10, 23, 0, 5)), '2026-11-23');
  assert.equal(toLocalDateKey(new Date(2026, 10, 23, 23, 55)), '2026-11-23');
});

test('date parsing validates calendar bounds and formats a Chinese label', () => {
  const leapDay = parseLocalDateKey('2024-02-29');
  assert.ok(leapDay);
  assert.equal(toLocalDateKey(leapDay), '2024-02-29');
  assert.equal(formatLocalDateLabel(leapDay), '2024年2月29日');
  assert.equal(formatLocalWeekday(leapDay), '周四');
  for (const invalid of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-01-00', '2026-1-1']) {
    assert.equal(parseLocalDateKey(invalid), null);
  }
});

test('day navigation handles month, year, and daylight-saving boundaries', () => {
  const newYear = new Date(2026, 0, 1, 2);
  assert.equal(toLocalDateKey(shiftLocalDay(newYear, -1)), '2025-12-31');
  assert.equal(toLocalDateKey(newYear), '2026-01-01');
  assert.equal(toLocalDateKey(shiftLocalDay(new Date(2024, 1, 29), 1)), '2024-03-01');
  assert.equal(toLocalDateKey(shiftLocalDay(new Date(2026, 2, 7), 2)), '2026-03-09');
});

test('calendar month navigation starts at local noon and handles leap days and year changes', () => {
  const leapDay = parseLocalDateKey('2024-02-29')!;
  assert.equal(toLocalDateKey(localMonthStart(leapDay)), '2024-02-01');
  assert.equal(localMonthStart(leapDay).getHours(), 12);
  assert.equal(toLocalDateKey(shiftLocalDay(localMonthStart(leapDay, 1), -1)), '2024-02-29');
  assert.equal(toLocalDateKey(localMonthStart(new Date(2026, 0, 31), -1)), '2025-12-01');
});
