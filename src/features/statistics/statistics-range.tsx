import { useState } from 'react';
import { Text, View } from 'react-native';

import { validateRange } from '../../domain/statistics';
import type { DateRange } from '../../domain/statistics';
import { StatButton, StatCard, StatChoices, StatError, StatField, StatModal } from './statistics-controls';

export type RangeMode = '7' | '30' | 'custom';
const options = [
  { value: '7', label: '近 7 天' },
  { value: '30', label: '近 30 天' },
  { value: 'custom', label: '自定义' },
] as const;

export function RangeSelector({ range, mode, today, onPreset, onRange }: {
  range: DateRange; mode: RangeMode; today: string;
  onPreset: (mode: '7' | '30') => void; onRange: (range: DateRange) => void;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <>
      <StatCard>
        <StatChoices label="统计日期范围" options={options} selected={mode} onSelect={(value) => {
          if (value === 'custom') setEditing(true);
          else onPreset(value);
        }} />
        <Text className="text-center text-xs font-medium tabular-nums text-muted">{range.start} 至 {range.end}</Text>
      </StatCard>
      {editing && <RangeEditor range={range} today={today} onClose={() => setEditing(false)} onApply={(next) => {
        onRange(next);
        setEditing(false);
      }} />}
    </>
  );
}

function RangeEditor({ range, today, onClose, onApply }: {
  range: DateRange; today: string; onClose: () => void; onApply: (next: DateRange) => void;
}) {
  const [start, setStart] = useState(range.start);
  const [end, setEnd] = useState(range.end);
  const [error, setError] = useState<string | null>(null);
  function apply() {
    const next = { start: start.trim(), end: end.trim() };
    try {
      validateRange(next, today);
      onApply(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '日期范围无效。');
    }
  }
  return (
    <StatModal title="自定义日期范围" onClose={onClose}>
      <StatCard>
        <View className="gap-3">
          <StatField label="开始日期（YYYY-MM-DD）" value={start} onChange={setStart} maxLength={10} />
          <StatField label="结束日期（YYYY-MM-DD）" value={end} onChange={setEnd} maxLength={10} />
        </View>
        <Text className="text-xs text-muted">开始日和结束日均计入统计。</Text>
        <StatError message={error} />
        <StatButton label="应用日期范围" onPress={apply} />
      </StatCard>
    </StatModal>
  );
}

export function PageControl({ page, total, range, onChange }: {
  page: number; total: number; range: DateRange; onChange: (index: number) => void;
}) {
  if (total < 2) return null;
  return (
    <View className="gap-2">
      <Text className="text-center text-xs tabular-nums text-muted">图表窗口 · {range.start} 至 {range.end}</Text>
      <View className="flex-row flex-wrap justify-center gap-2">
        <StatButton label="更早" tone="light" disabled={page === total - 1} onPress={() => onChange(page + 1)} />
        <StatButton label="更新日期" tone="light" disabled={page === 0} onPress={() => onChange(page - 1)} />
      </View>
    </View>
  );
}
