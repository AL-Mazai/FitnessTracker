import { useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BarChart, LineChart } from 'react-native-gifted-charts';
import type { lineDataItem } from 'react-native-gifted-charts';

import { formatAmount } from '../../domain/nutrition';
import { dayDistance } from '../../domain/statistics';
import type { TrendPoint } from '../../domain/statistics';
import { colors } from '../../theme/colors';
import { StatButton, StatCard, StatHeading } from './statistics-controls';

const chartHeight = 144;
const axisFontSize = 12;
const labelStyle = { color: colors.muted, fontSize: axisFontSize };
const valueFormatter = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
const missingLabels = { estimate: '待估算', fiber: '膳食纤维未标注' } as const;

export function shortDate(day: string) {
  return `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;
}

function chartScale(values: number[], measurements: boolean) {
  let minimum = 0;
  let maximum = 1;
  for (const value of values) maximum = Math.max(maximum, value);
  if (measurements) {
    minimum = Math.max(0, Math.floor(Math.min(...values) - 1));
    maximum = Math.ceil(maximum + 1);
  }
  const rawStep = (maximum - minimum) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.ceil(rawStep / magnitude) * magnitude;
  return { minimum, maxValue: step * 4, step };
}

function formatAxisValue(label: string) {
  const value = Number(label);
  if (value >= 1000000) return `${formatAmount(value / 1000000)}M`;
  if (value >= 100000) return `${formatAmount(value / 1000)}k`;
  return formatAmount(value);
}

export function TrendChart({ title, points, unit, color, empty, measurements = false, estimated = false, note, action }: {
  title: string; points: TrendPoint[]; unit: string; color: string; empty: string;
  measurements?: boolean; estimated?: boolean; note?: string; action?: ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const [showValues, setShowValues] = useState(false);
  const { fontScale } = useWindowDimensions();
  const known = points.filter((item): item is TrendPoint & { value: number } => item.value !== null);
  const supplied = measurements ? known : points;
  const seen = known.at(-1);
  const first = points[0];
  const last = points.at(-1);
  const scale = known.length ? chartScale(known.map(({ value }) => value), measurements) : null;
  const widestTick = scale ? Math.max(...Array.from({ length: 5 }, (_, index) =>
    formatAxisValue(String(scale.minimum + scale.step * index)).length)) : 0;
  const axisWidth = Math.ceil(Math.max(48, 16 + widestTick * axisFontSize * fontScale * 0.65));
  const drawable = Math.max(0, width - axisWidth - 14);
  const span = first && last ? dayDistance(first.day, last.day) : 0;
  const inset = 7;
  const spacing = (drawable - 2 * inset) / Math.max(1, span);
  const data: lineDataItem[] = supplied.map((point, index) => {
    const next = supplied[index + 1];
    return {
      value: point.value ?? undefined,
      hideDataPoint: point.value === null,
      spacing: measurements && next ? dayDistance(point.day, next.day) * spacing : undefined,
    };
  });
  return (
    <StatCard>
      <StatHeading>{title}</StatHeading>
      {seen && (
        <View className="gap-1 rounded-control bg-background px-3 py-2.5">
          <View className="flex-row flex-wrap items-baseline gap-x-2">
            {estimated && <Text className="text-sm font-semibold text-muted">约</Text>}
            <Text style={styles.latestValue} adjustsFontSizeToFit minimumFontScale={0.6} numberOfLines={1}>
              {valueFormatter.format(seen.value)}
            </Text>
            <Text className="text-base font-semibold text-muted">{unit}</Text>
          </View>
          <Text className="text-xs leading-5 text-muted">最近记录 · {seen.day}</Text>
        </View>
      )}
      {scale && first && last ? (
        <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
          <View className="overflow-hidden" aria-hidden style={{ minHeight: chartHeight + 12 }}>
            {drawable > 50 && (
              <LineChart
                data={data}
                width={drawable} height={chartHeight} spacing={spacing}
                initialSpacing={span ? inset + (measurements ? dayDistance(first.day, supplied[0].day) * spacing : 0) : drawable / 2}
                endSpacing={inset}
                color={color} thickness={2.5} dataPointsColor={color} dataPointsRadius={3}
                yAxisOffset={scale.minimum} maxValue={scale.maxValue} stepValue={scale.step} noOfSections={4}
                yAxisLabelWidth={axisWidth} yAxisTextStyle={styles.axisLabel} yAxisTextNumberOfLines={1}
                formatYLabel={formatAxisValue} showFractionalValues={scale.step < 1} roundToDigits={2}
                yAxisThickness={0} xAxisThickness={0}
                rulesColor={colors.border} rulesType="solid" disableScroll
                interpolateMissingValues={false} extrapolateMissingValues={false}
              />
            )}
          </View>
          <View className="flex-row justify-between pb-1 pr-2" style={{ paddingLeft: axisWidth + inset }}>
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
            <ValueRow key={day} label={day} value={value === null ? (missing ? missingLabels[missing] : '无记录') : `${valueFormatter.format(value)} ${unit}`} />
          ))}
        </>
      )}
      {action}
    </StatCard>
  );
}

export function ValueRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-h-[38px] flex-row flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-border py-2">
      <Text className="text-sm text-muted">{label}</Text>
      <Text className="min-w-0 shrink text-right text-sm font-semibold tabular-nums text-text">{value}</Text>
    </View>
  );
}

export function WeeklyChart({ weeks }: { weeks: { week: string; sessions: number }[] }) {
  const [width, setWidth] = useState(0);
  const [showValues, setShowValues] = useState(false);
  const axisWidth = 48;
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

const styles = StyleSheet.create({
  latestValue: { color: colors.text, fontSize: 34, fontWeight: '700', fontVariant: ['tabular-nums'], maxWidth: '100%', flexShrink: 1 },
  axisLabel: { ...labelStyle, fontWeight: '500', fontVariant: ['tabular-nums'], textAlign: 'right', paddingRight: 8 },
});
