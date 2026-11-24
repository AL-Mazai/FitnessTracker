import { useRef, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { weightRepository } from '../../database/statistics-repository';
import { parseLocalDateKey } from '../../domain/local-date';
import { formatAmount, formatDecimalInput, parseDecimalInput } from '../../domain/nutrition';
import type { DateRange, WeightRecord } from '../../domain/statistics';
import { validateWeightKg } from '../../domain/workout';
import { colors } from '../../theme/colors';
import { notifyWorkoutsChanged } from '../workouts/use-daily-workouts';
import { StatButton, StatCard, StatError, StatField, StatHeading, StatModal } from './statistics-controls';

type Editor = { kind: 'add' } | { kind: 'edit' | 'delete'; record: WeightRecord };
const rowsPerPage = 14;

export function WeightHistory({ records, today, range }: { records: WeightRecord[]; today: string; range: DateRange }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [visible, setVisible] = useState(rowsPerPage);
  return (
    <>
      <StatCard>
        <StatHeading>体重记录</StatHeading>
        <StatButton label="记录体重" onPress={() => setEditor({ kind: 'add' })} />
        {records.length === 0 && <Text className="text-sm text-muted">所选范围内还没有体重记录。</Text>}
        {records.slice().reverse().slice(0, visible).map((record) => (
          <View key={record.id} className="flex-row items-center gap-1 border-t border-border pt-2">
            <View className="flex-1">
              <Text className="text-base font-bold tabular-nums text-text">{formatAmount(record.weightKg)} kg</Text>
              <Text className="text-xs tabular-nums text-muted">{record.day}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`编辑 ${record.day} 体重`}
              className="h-11 w-11 items-center justify-center" onPress={() => setEditor({ kind: 'edit', record })}>
              <Pencil size={17} color={colors.primary} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`删除 ${record.day} 体重`}
              className="h-11 w-11 items-center justify-center" onPress={() => setEditor({ kind: 'delete', record })}>
              <Trash2 size={17} color="#92372A" />
            </Pressable>
          </View>
        ))}
        {visible < records.length && <StatButton label="加载更多体重记录" tone="light" onPress={() => setVisible((value) => value + rowsPerPage)} />}
      </StatCard>
      {editor && <WeightEditor editor={editor} today={today} range={range} records={records} onClose={() => setEditor(null)} />}
    </>
  );
}

function WeightEditor({ editor, today, range, records, onClose }: {
  editor: Editor; today: string; range: DateRange; records: WeightRecord[]; onClose: () => void;
}) {
  const record = editor.kind === 'add' ? null : editor.record;
  const removing = editor.kind === 'delete';
  const [day, setDay] = useState(record?.day ?? range.end);
  const [amount, setAmount] = useState(record === null ? '' : formatDecimalInput(record.weightKg));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  async function persist() {
    if (lock.current) return;
    const date = day.trim();
    const weightKg = parseDecimalInput(amount);
    if (!removing) {
      try {
        if (!parseLocalDateKey(date) || date > today) throw new Error('请选择今天或更早的称重日期。');
        if (weightKg === null) throw new Error('请输入有效的体重。');
        validateWeightKg(weightKg);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : '请检查输入。');
        return;
      }
    }
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      if (removing && record) await weightRepository.remove(record.id);
      else if (weightKg !== null) await weightRepository.save(date, weightKg, record?.id);
      notifyWorkoutsChanged();
      onClose();
    } catch {
      setError('体重记录操作失败，请重试。');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const hasExistingDay = record === null && records.some((entry) => entry.day === day.trim());
  return (
    <StatModal title={removing ? '删除体重记录' : record ? '编辑体重' : '记录体重'} onClose={onClose} busy={busy}>
      <StatCard>
        {removing && record ? (
          <Text className="text-sm leading-6 text-text">删除 {record.day} 的 {formatAmount(record.weightKg)} kg 记录？</Text>
        ) : (
          <>
            <StatField label="称重日期（YYYY-MM-DD）" value={day} onChange={setDay} maxLength={10} disabled={busy || record !== null} />
            <StatField label="体重（kg）" value={amount} onChange={setAmount} maxLength={12} keyboardType="decimal-pad" disabled={busy} />
            <Text className="text-xs leading-5 text-muted">{hasExistingDay ? '保存将更新该日已有的体重。' : '每天保留一条体重记录。'}</Text>
            {(day < range.start || day > range.end) && <Text className="text-xs leading-5 text-muted">该日期在当前统计范围外，切换范围后可查看。</Text>}
          </>
        )}
        <StatError message={error} />
        <StatButton label={removing ? '确认删除体重' : '保存体重'} tone={removing ? 'danger' : 'primary'}
          disabled={busy} onPress={() => void persist()} />
        <StatButton label="取消" tone="light" disabled={busy} onPress={onClose} />
      </StatCard>
    </StatModal>
  );
}
