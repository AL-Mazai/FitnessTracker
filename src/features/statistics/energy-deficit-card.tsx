import { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { energyBalancePeriods } from '../../domain/statistics';
import type { EnergyPeriod } from '../../domain/statistics';
import { colors } from '../../theme/colors';
import { StatButton, StatCard, StatChoices, StatError, StatHeading } from './statistics-controls';
import { useEnergyBalanceHistory } from './use-statistics';

const periods = [
  { value: 'day', label: '每日' },
  { value: 'week', label: '每周' },
  { value: 'month', label: '每月' },
] as const;
const rowsPerPage = 10;
const formatter = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });

export function EnergyDeficitCard({ today }: { today: string }) {
  const { data, error, retry } = useEnergyBalanceHistory(today);
  const [period, setPeriod] = useState<EnergyPeriod>('day');
  const [page, setPage] = useState(0);
  const groups = useMemo(() => energyBalancePeriods(data ?? [], period), [data, period]);
  const totalPages = Math.ceil(groups.length / rowsPerPage);
  const currentPage = Math.min(page, Math.max(0, totalPages - 1));
  const visible = groups.slice(currentPage * rowsPerPage, (currentPage + 1) * rowsPerPage);

  return (
    <StatCard>
      <StatHeading>热量缺口</StatHeading>
      <Text className="text-xs leading-5 text-muted">全部饮食历史。估算全天消耗高于饮食摄入的部分是缺口，摄入更高则为盈余。</Text>
      <StatChoices label="热量缺口统计周期" options={periods} selected={period} onSelect={(value) => {
        setPeriod(value);
        setPage(0);
      }} />
      {period !== 'day' && (
        <Text className="text-xs leading-5 text-muted">
          {period === 'week' ? '每周从周一到周日。' : '每月按自然月。'}缺口和盈余按可估算天数合计。有饮食记录且全天消耗可估算的日期计入。
        </Text>
      )}
      {error ? (
        <><StatError message="热量缺口暂时无法读取。" /><StatButton label="重新读取热量缺口" onPress={retry} /></>
      ) : data === null ? (
        <ActivityIndicator accessibilityLabel="正在读取热量缺口" color={colors.primary} />
      ) : groups.length === 0 ? (
        <Text className="rounded-control bg-background p-3 text-sm text-muted">暂无饮食记录。</Text>
      ) : null}
      {visible.map(({ start, end, balanceKcal, estimatedDays, calendarDays }) => {
        const amount = Math.round(Math.abs(balanceKcal ?? 0));
        const deficit = (balanceKcal ?? 0) < 0;
        const label = balanceKcal === null ? '待估算' : amount === 0 ? '约 0 kcal'
          : `${deficit ? '缺口' : '盈余'} 约 ${formatter.format(amount)} kcal`;
        return (
          <View key={start} className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-control bg-background px-3 py-2.5">
            <View className="gap-1">
              <Text className="text-sm font-semibold tabular-nums text-text">{start === end ? start : `${start} 至 ${end}`}</Text>
              {period !== 'day' && (
                <Text className="text-xs text-muted">
                  {estimatedDays}/{calendarDays} 天可估算{end > today ? ` · ${period === 'week' ? '本周' : '本月'}进行中` : ''}
                </Text>
              )}
            </View>
            <Text className={`text-base font-bold tabular-nums ${amount === 0 ? 'text-muted' : deficit ? 'text-primary' : 'text-[#99451F]'}`}>
              {label}
            </Text>
          </View>
        );
      })}
      {totalPages > 1 && (
        <View className="gap-2">
          <Text className="text-center text-xs tabular-nums text-muted">第 {currentPage + 1}/{totalPages} 页 · 共 {groups.length} 条</Text>
          <View className="flex-row justify-between gap-2">
            <View className="flex-1"><StatButton label="较新记录" tone="light" disabled={currentPage === 0} onPress={() => setPage(currentPage - 1)} /></View>
            <View className="flex-1"><StatButton label="更早记录" tone="light" disabled={currentPage + 1 === totalPages} onPress={() => setPage(currentPage + 1)} /></View>
          </View>
        </View>
      )}
    </StatCard>
  );
}
