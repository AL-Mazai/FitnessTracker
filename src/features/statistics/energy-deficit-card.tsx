import { useState } from 'react';
import { Text, View } from 'react-native';

import { dayDistance, energyBalancePeriods } from '../../domain/statistics';
import type { DailyEnergyBalance, DateRange, EnergyPeriod } from '../../domain/statistics';
import { StatButton, StatCard, StatChoices, StatHeading } from './statistics-controls';

const periods = [
  { value: 'day', label: '每日' },
  { value: 'week', label: '每周' },
  { value: 'month', label: '每月' },
] as const;
const rowsPerPage = 7;
const formatter = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });

export function EnergyDeficitCard({ range, balances }: { range: DateRange; balances: DailyEnergyBalance[] }) {
  const [period, setPeriod] = useState<EnergyPeriod>('day');
  const [limit, setLimit] = useState(rowsPerPage);
  const groups = energyBalancePeriods(range, balances, period);
  const visible = groups.slice(0, limit);
  const estimatedDays = groups.reduce((sum, group) => sum + group.estimatedDays, 0);
  const calendarDays = dayDistance(range.start, range.end) + 1;

  return (
    <StatCard>
      <StatHeading>热量缺口</StatHeading>
      <StatChoices label="热量缺口统计周期" options={periods} selected={period} onSelect={(value) => {
        setPeriod(value);
        setLimit(rowsPerPage);
      }} />
      <Text className="text-xs leading-5 text-muted">
        {period === 'week' ? '每周从周一开始。' : period === 'month' ? '按自然月汇总。' : ''}
        所选日期中 {estimatedDays}/{calendarDays} 天可估算。未记饮食或消耗待估算的日期不计入。
      </Text>
      {groups.length === 0 && <Text className="rounded-control bg-background p-3 text-sm text-muted">所选日期内暂无饮食记录。</Text>}
      {visible.map(({ start, end, balanceKcal, estimatedDays, calendarDays }) => {
        const amount = Math.round(Math.abs(balanceKcal ?? 0));
        const deficit = (balanceKcal ?? 0) < 0;
        const label = balanceKcal === null ? '待估算' : amount === 0 ? '约 0 kcal'
          : `${deficit ? '缺口' : '盈余'} 约 ${formatter.format(amount)} kcal`;
        return (
          <View key={start} className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-control bg-background px-3 py-2.5">
            <View className="gap-1">
              <Text className="text-sm font-semibold tabular-nums text-text">{start === end ? start : `${start} 至 ${end}`}</Text>
              {period !== 'day' && <Text className="text-xs text-muted">{estimatedDays}/{calendarDays} 天可估算</Text>}
            </View>
            <Text className={`text-base font-bold tabular-nums ${amount === 0 ? 'text-muted' : deficit ? 'text-primary' : 'text-[#99451F]'}`}>
              {label}
            </Text>
          </View>
        );
      })}
      {visible.length < groups.length && (
        <StatButton label="查看更多热量缺口" tone="light" onPress={() => setLimit((value) => value + rowsPerPage)} />
      )}
    </StatCard>
  );
}
