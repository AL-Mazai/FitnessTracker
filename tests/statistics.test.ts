import assert from 'node:assert/strict';
import { test } from 'node:test';

import { energyBalancePeriods, mondayOf, rangePage, recentRange, trendPoints, validateRange } from '../src/domain/statistics.ts';

test('date ranges include both ends and work across DST and year boundaries', () => {
  assert.deepEqual(recentRange('2025-03-10', 7), { start: '2025-03-04', end: '2025-03-10' });
  assert.deepEqual(recentRange('2025-01-02', 30), { start: '2024-12-04', end: '2025-01-02' });
  assert.equal(mondayOf('2025-01-05'), '2024-12-30');
  assert.equal(mondayOf('2025-01-06'), '2025-01-06');
  assert.doesNotThrow(() => validateRange({ start: '2024-02-29', end: '2024-02-29' }, '2025-03-10'));
  assert.throws(() => validateRange({ start: '2025-02-29', end: '2025-03-10' }, '2025-03-10'), /有效/);
  assert.throws(() => validateRange({ start: '2025-03-10', end: '2025-03-09' }, '2025-03-10'), /结束日期/);
  assert.throws(() => validateRange({ start: '2025-03-10', end: '2025-03-11' }, '2025-03-10'), /今天/);
});

test('chart pages partition a long custom range and weekly windows use Mondays', () => {
  const range = { start: '2024-12-31', end: '2025-02-03' };
  assert.deepEqual(rangePage(range, 0, 30), { range: { start: '2025-01-05', end: '2025-02-03' }, index: 0, total: 2 });
  assert.deepEqual(rangePage(range, 3, 30), { range: { start: '2024-12-31', end: '2025-01-04' }, index: 1, total: 2 });
  const mondayRange = { start: '2024-12-30', end: '2025-02-03' };
  assert.deepEqual(rangePage(mondayRange, 1, 4, 7), { range: { start: '2024-12-30', end: '2025-01-06' }, index: 1, total: 2 });
});

test('trend data distinguishes measured zero, no entry, and missing estimate', () => {
  const points = trendPoints({ start: '2025-03-08', end: '2025-03-11' }, [
    { day: '2025-03-09', value: 0 },
    { day: '2025-03-10', value: null },
    { day: '2025-03-11', value: 80.52 },
  ], ({ value }) => value, 'estimate');
  assert.deepEqual(points, [
    { day: '2025-03-08', value: null, missing: undefined },
    { day: '2025-03-09', value: 0, missing: undefined },
    { day: '2025-03-10', value: null, missing: 'estimate' },
    { day: '2025-03-11', value: 80.52, missing: undefined },
  ]);
});

test('energy deficits and surpluses offset within local weeks and months, tracking available days', () => {
  const range = { start: '2024-12-28', end: '2025-01-06' };
  const days = [
    { day: '2024-12-27', balanceKcal: -1000 },
    { day: '2024-12-29', balanceKcal: null },
    { day: '2024-12-31', balanceKcal: -375.5 },
    { day: '2025-01-01', balanceKcal: 100.25 },
    { day: '2025-01-05', balanceKcal: 0 },
    { day: '2025-01-06', balanceKcal: null },
  ];
  assert.equal(energyBalancePeriods(range, days, 'day').length, 5);
  assert.deepEqual(energyBalancePeriods(range, days, 'week'), [
    { start: '2025-01-06', end: '2025-01-06', balanceKcal: null, estimatedDays: 0, calendarDays: 1 },
    { start: '2024-12-30', end: '2025-01-05', balanceKcal: -275.25, estimatedDays: 3, calendarDays: 7 },
    { start: '2024-12-28', end: '2024-12-29', balanceKcal: null, estimatedDays: 0, calendarDays: 2 },
  ]);
  assert.deepEqual(energyBalancePeriods(range, days, 'month'), [
    { start: '2025-01-01', end: '2025-01-06', balanceKcal: 100.25, estimatedDays: 2, calendarDays: 6 },
    { start: '2024-12-28', end: '2024-12-31', balanceKcal: -375.5, estimatedDays: 1, calendarDays: 4 },
  ]);
  assert.deepEqual(energyBalancePeriods({ start: '2024-02-26', end: '2024-03-01' }, [
    { day: '2024-02-29', balanceKcal: 0 },
  ], 'month'), [
    { start: '2024-02-26', end: '2024-02-29', balanceKcal: 0, estimatedDays: 1, calendarDays: 4 },
  ]);
});
