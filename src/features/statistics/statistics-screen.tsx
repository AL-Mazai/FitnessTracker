import { router } from 'expo-router';
import { Activity, Scale, Utensils } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { FeatureOption } from '../../components/feature-option';
import { FeatureScreen } from '../../components/feature-screen';
import { bodyMetrics } from '../../domain/body';
import type { BodyMetric } from '../../domain/body';
import { dayDistance, mondayOf, rangePage, recentRange, shiftDay, trendPoints } from '../../domain/statistics';
import type { DateRange, Statistics } from '../../domain/statistics';
import { exerciseCategories, exerciseCategoryLabels } from '../../domain/workout';
import { colors } from '../../theme/colors';
import { useHomeDay } from '../home/home-date-control';
import { EnergyDeficitCard } from './energy-deficit-card';
import { StatButton, StatCard, StatChoices, StatError, StatHeading } from './statistics-controls';
import { PageControl, RangeSelector } from './statistics-range';
import type { RangeMode } from './statistics-range';
import { TrendChart, WeeklyChart } from './trend-chart';
import { useStatistics } from './use-statistics';

const categories = [
  { key: 'meal', label: '饮食', hint: '热量和营养摄入趋势', icon: Utensils },
  { key: 'workout', label: '训练', hint: '消耗、次数和部位', icon: Activity },
  { key: 'body', label: '身体', hint: '体重与围度趋势', icon: Scale },
] as const;

const metricChoices = [
  { value: 'kcal', label: '热量', title: '每日热量摄入', unit: 'kcal', color: '#2D7651' },
  { value: 'proteinG', label: '蛋白质', title: '每日蛋白质摄入', unit: 'g', color: '#2B7775' },
  { value: 'carbG', label: '碳水', title: '每日碳水摄入', unit: 'g', color: '#9A6A28' },
  { value: 'fatG', label: '脂肪', title: '每日脂肪摄入', unit: 'g', color: '#9B5573' },
  { value: 'fiberG', label: '膳食纤维', title: '每日膳食纤维摄入', unit: 'g', color: '#59743D' },
] as const;
type Metric = (typeof metricChoices)[number]['value'];
type Category = (typeof categories)[number]['key'];
const pageSize = 30;

export default function StatisticsScreen() {
  const { today } = useHomeDay();
  const [mode, setMode] = useState<RangeMode>('7');
  const [custom, setCustom] = useState<DateRange | null>(null);
  const [category, setCategory] = useState<Category>('meal');
  const [metric, setMetric] = useState<Metric>('kcal');
  const [bodyMetric, setBodyMetric] = useState<BodyMetric>('weightKg');
  const range = mode === 'custom' && custom ? custom : recentRange(today, mode === '30' ? 30 : 7);
  const { data, error, retry } = useStatistics(range);

  function goRecord(entry: 'meal' | 'workout') {
    router.navigate({ pathname: '/record', params: { entry, date: today, openAdd: '0', recordId: '', request: '', meal: '' } });
  }

  return (
    <FeatureScreen title="统计" description="按日期查看摄入、训练与身体变化。">
      <RangeSelector range={range} mode={mode} today={today} onPreset={setMode} onRange={(next) => {
        setCustom(next);
        setMode('custom');
      }} />
      <View accessibilityRole="tablist" className="flex-row gap-1 rounded-card border border-border bg-surface p-2">
        {categories.map(({ key, label, hint, icon }) => (
          <FeatureOption key={key} title={label} description={hint} icon={icon} selected={key === category} onPress={() => setCategory(key)} />
        ))}
      </View>
      {data ? (
        <StatisticsPanels key={range.start + range.end} data={data} range={range} category={category}
          metricKey={metric} setMetric={setMetric} bodyMetric={bodyMetric} setBodyMetric={setBodyMetric} goRecord={goRecord} />
      ) : (
        <StatCard>
          {error ? <><StatError message="统计数据暂时无法读取。" /><StatButton label="重试" onPress={retry} /></>
            : <ActivityIndicator accessibilityLabel="正在读取统计数据" color={colors.primary} />}
        </StatCard>
      )}
    </FeatureScreen>
  );
}

function StatisticsPanels({ data, range, category, metricKey, setMetric, bodyMetric, setBodyMetric, goRecord }: {
  data: Statistics; range: DateRange; category: Category; metricKey: Metric;
  setMetric: (metric: Metric) => void; bodyMetric: BodyMetric; setBodyMetric: (metric: BodyMetric) => void;
  goRecord: (entry: 'meal' | 'workout') => void;
}) {
  const [page, setPage] = useState(0);
  const chart = rangePage(range, page, pageSize);
  const metric = metricChoices.find(({ value }) => value === metricKey) ?? metricChoices[0];
  const body = bodyMetrics.find(({ value }) => value === bodyMetric) ?? bodyMetrics[0];
  return (
    <View className="gap-4">
      <PageControl page={chart.index} total={chart.total} range={chart.range} onChange={setPage} />
      {category === 'meal' ? (
        <>
          <StatCard><StatChoices label="营养指标" options={metricChoices} selected={metricKey} onSelect={setMetric} /></StatCard>
          <TrendChart key={metric.value + chart.range.end} title={metric.title}
            points={trendPoints(chart.range, data.meals, (row) => row[metric.value], metric.value === 'fiberG' ? 'fiber' : undefined)} unit={metric.unit} color={metric.color}
            empty={metric.value === 'fiberG' ? '这段时间暂无完整的膳食纤维数据。' : '这段时间暂无饮食数据。'}
            note={metric.value === 'fiberG' ? '无记录或有食物未标注膳食纤维的日期留空。' : '图表在无饮食记录的日期留空。'}
            action={data.meals.length === 0 ? <StatButton label="去记录饮食" tone="light" onPress={() => goRecord('meal')} /> : undefined}
          />
          {metricKey === 'kcal' && <EnergyDeficitCard range={range} balances={data.energyBalances} />}
        </>
      ) : category === 'workout' ? (
        <WorkoutStatistics data={data} chartRange={chart.range} range={range} goRecord={() => goRecord('workout')} />
      ) : (
        <>
          <StatCard><StatChoices label="身体指标" options={bodyMetrics} selected={bodyMetric} onSelect={setBodyMetric} /></StatCard>
          <TrendChart key={body.value + chart.range.end} title={`${body.label}变化`} points={trendPoints(chart.range, data.body, (row) => row[body.value])}
            unit={body.unit} color={body.color} measurements note="圆点对应实际测量日期。" empty={`这段时间暂无${body.label}数据。`} />
        </>
      )}
    </View>
  );
}

function WorkoutStatistics({ data, chartRange, range, goRecord }: {
  data: Statistics; chartRange: DateRange; range: DateRange; goRecord: () => void;
}) {
  const [weekPage, setWeekPage] = useState(0);
  const weeks = rangePage({ start: mondayOf(range.start), end: mondayOf(range.end) }, weekPage, 8, 7);
  const counts = new Map(data.weeks.map(({ week, sessions }) => [week, sessions]));
  const items = Array.from({ length: dayDistance(weeks.range.start, weeks.range.end) / 7 + 1 }, (_, index) => {
    const week = shiftDay(weeks.range.start, index * 7);
    return { week, sessions: counts.get(week) ?? 0 };
  });
  const points = trendPoints(chartRange, data.workouts, ({ grossKcal }) => grossKcal, 'estimate');
  const missing = points.some((point) => point.missing === 'estimate');

  return (
    <>
      <TrendChart key={chartRange.end} title="每日运动消耗估算" points={points} unit="kcal" color="#317B70" estimated
        empty={missing ? '这段时间的训练消耗待估算。' : '这段时间暂无运动消耗记录。'}
        note="无训练日留空。有训练缺少估算时，当日标为待估算。"
        action={data.workouts.length === 0 ? <StatButton label="去记录训练" tone="light" onPress={goRecord} /> : undefined}
      />
      <WeeklyChart weeks={items} />
      <PageControl page={weeks.index} total={weeks.total} range={weeks.range} onChange={setWeekPage} />
      <BodyPartChart items={data.bodyParts} />
    </>
  );
}

function BodyPartChart({ items }: { items: Statistics['bodyParts'] }) {
  const counts = new Map(items.map(({ category, sessions }) => [category, sessions]));
  const maximum = Math.max(1, ...counts.values());
  return (
    <StatCard>
      <StatHeading>各部位训练频率</StatHeading>
      <Text className="text-xs leading-5 text-muted">按所选日期统计。同一场训练的同一部位计一次。</Text>
      {exerciseCategories.map((category) => {
        const count = counts.get(category) ?? 0;
        return (
          <View key={category} className="flex-row items-center gap-2" accessible accessibilityLabel={`${exerciseCategoryLabels[category]} ${count} 次`}>
            <Text className="w-14 text-sm font-semibold text-text">{exerciseCategoryLabels[category]}</Text>
            <View className="h-2 flex-1 overflow-hidden rounded-full bg-background">
              <View className="h-full rounded-full bg-primary" style={{ width: `${(count / maximum) * 100}%` }} />
            </View>
            <Text className="min-w-10 text-right text-sm tabular-nums text-muted">{count} 次</Text>
          </View>
        );
      })}
    </StatCard>
  );
}
