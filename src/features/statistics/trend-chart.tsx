import { useState } from 'react';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { BarChart, LineChart } from 'react-native-gifted-charts';
import type { lineDataItem } from 'react-native-gifted-charts';

import { formatAmount } from '../../domain/nutrition';
import { dayDistance } from '../../domain/statistics';
import type { TrendPoint } from '../../domain/statistics';
import { colors } from '../../theme/colors';
import { StatButton, StatCard, StatHeading } from './statistics-controls';

const axisWidth = 39;
const chartHeight = 144;
const labelStyle = { color: colors.muted, fontSize: 11 };
const missingLabels = { estimate: '待估算', fiber: '膳食纤维未标注' } as const;

export function shortDate(day: string) {
  return `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;
}

function chartScale(values: number[], weight: boolean) {
  let minimum = 0;
  let maximum = 1;
  for (const value of values) maximum = Math.max(maximum, value);
  if (weight) {
    minimum = Math.max(0, Math.floor(Math.min(...values) - 1));
    maximum = Math.ceil(maximum + 1);
  }
  const rawStep = (maximum - minimum) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.ceil(rawStep / magnitude) * magnitude;
  return { minimum, maxValue: step * 4, step };
}

export function TrendChart({ title, points, unit, color, empty, weight = false, note, action }: {
  title: string; points: TrendPoint[]; unit: string; color: string; empty: string;
  weight?: boolean; note?: string; action?: ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const [showValues, setShowValues] = useState(false);
  const known = points.filter((item): item is TrendPoint & { value: number } => item.value !== null);
  const supplied = weight ? known : points;
  const seen = known.at(-1);
  const first = points[0];
  const last = points.at(-1);
  const drawable = Math.max(0, width - axisWidth - 10);
  const span = first && last ? dayDistance(first.day, last.day) : 0;
  const inset = 7;
  const spacing = (drawable - 2 * inset) / Math.max(1, span);
  const data: lineDataItem[] = supplied.map((point, index) => {
    const next = supplied[index + 1];
    return {
      value: point.value ?? undefined,
      hideDataPoint: point.value === null,
      spacing: weight && next ? dayDistance(point.day, next.day) * spacing : undefined,
    };
  });
  const scale = known.length ? chartScale(known.map(({ value }) => value), weight) : null;

  return (
    <StatCard>
      <View className="gap-1">
        <StatHeading>{title}</StatHeading>
        {seen && <Text className="text-[26px] font-bold tabular-nums text-text">
          {unit === 'kcal' && title.includes('估算') ? '约 ' : ''}{formatAmount(seen.value)} <Text className="text-sm font-medium text-muted">{unit}</Text>
        </Text>}
        {seen && <Text className="text-xs text-muted">最近有数据的一天 · {seen.day}</Text>}
      </View>
      {scale && first && last ? (
        <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
          <View className="overflow-hidden" aria-hidden style={{ minHeight: chartHeight + 12 }}>
            {width > 100 && (
              <LineChart
                data={data}
                width={drawable} height={chartHeight} spacing={spacing}
                initialSpacing={span ? inset + (weight ? dayDistance(first.day, supplied[0].day) * spacing : 0) : drawable / 2}
                endSpacing={inset}
                color={color} thickness={2.5} dataPointsColor={color} dataPointsRadius={3}
                yAxisOffset={scale.minimum} maxValue={scale.maxValue} stepValue={scale.step} noOfSections={4}
                yAxisLabelWidth={axisWidth} yAxisTextStyle={labelStyle} yAxisThickness={0} xAxisThickness={0}
                rulesColor={colors.border} rulesType="solid" disableScroll
                interpolateMissingValues={false} extrapolateMissingValues={false}
              />
            )}
          </View>
          <View className="flex-row justify-between pb-1 pl-10 pr-2">
            <Text className="text-xs text-muted">{shortDate(first.day)}</Text>
            {first.day !== last.day && <Text className="text-xs text-muted">{shortDate(last.day)}</Text>}
          </View>
        </View>
      ) : <Text className="rounded-control bg-background p-3 text-sm leading-6 text-muted">{empty}</Text>}
      {note && <Text className="text-xs leading-5 text-muted">{note}</Text>}
      {points.length > 0 && (known.length > 0 || points.some(({ missing }) => missing)) && (
        <>
          <StatButton label={showValues ? '收起明细' : '查看明细'} tone="light" onPress={() => setShowValues((value) => !value)} />
          {showValues && supplied.slice().reverse().map(({ day, value, missing }) => (
            <ValueRow key={day} label={day} value={value === null ? (missing ? missingLabels[missing] : '无记录') : `${formatAmount(value)} ${unit}`} />
          ))}
        </>
      )}
      {action}
    </StatCard>
  );
}

export function ValueRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-h-[34px] flex-row items-center justify-between gap-3 border-t border-border py-1">
      <Text className="flex-1 text-sm text-muted">{label}</Text>
      <Text className="text-sm font-semibold tabular-nums text-text">{value}</Text>
    </View>
  );
}

export function WeeklyChart({ weeks }: { weeks: { week: string; sessions: number }[] }) {
  const [width, setWidth] = useState(0);
  const [showValues, setShowValues] = useState(false);
  const data = weeks.map(({ week, sessions }, index) => ({
    value: sessions,
    label: weeks.length <= 6 || index % 2 === 0 ? shortDate(week) : '',
  }));
  const drawable = Math.max(0, width - axisWidth - 5);
  const slot = drawable / Math.max(1, data.length);
  const barWidth = Math.min(28, slot * 0.58);
  const stepValue = Math.max(1, Math.ceil(Math.max(0, ...data.map(({ value }) => value)) / 4));
  return (
    <StatCard>
      <StatHeading>每周训练次数</StatHeading>
      <Text className="text-xs leading-5 text-muted">周一开始，每周只计入所选范围内的训练。</Text>
      <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} className="overflow-hidden" aria-hidden>
        {width > 100 && (
          <BarChart
            key={weeks[0]?.week}
            data={data} width={drawable} height={chartHeight} frontColor="#438271" barWidth={barWidth}
            spacing={slot - barWidth} initialSpacing={(slot - barWidth) / 2}
            yAxisLabelWidth={axisWidth} yAxisThickness={0} xAxisThickness={0}
            noOfSections={4} maxValue={stepValue * 4} stepValue={stepValue}
            yAxisTextStyle={labelStyle} xAxisLabelTextStyle={labelStyle} xAxisLabelsHeight={18}
            rulesColor={colors.border} rulesType="solid" barBorderTopLeftRadius={4} barBorderTopRightRadius={4}
            disableScroll disablePress
          />
        )}
      </View>
      <StatButton label={showValues ? '收起周明细' : '查看周明细'} tone="light" onPress={() => setShowValues((value) => !value)} />
      {showValues && weeks.slice().reverse().map(({ week, sessions }) => <ValueRow key={week} label={week + ' 起'} value={sessions + ' 次'} />)}
    </StatCard>
  );
}
