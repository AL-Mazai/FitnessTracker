import { Pencil, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { bodyRepository } from '../../database/statistics-repository';
import { bodyMetrics, emptyBodyFields, hasBodyMeasurements, parseBodyFields } from '../../domain/body';
import type { BodyMeasurements, BodyRecord } from '../../domain/body';
import { parseLocalDateKey } from '../../domain/local-date';
import { formatAmount, formatDecimalInput } from '../../domain/nutrition';
import { colors } from '../../theme/colors';
import { StatButton, StatCard, StatError, StatField, StatHeading, StatModal } from '../statistics/statistics-controls';
import { notifyWorkoutsChanged, useWorkoutRevisionNumber } from './use-daily-workouts';
import { WorkoutLoading } from './workout-controls';

type Editor = { kind: 'add' } | { kind: 'edit' | 'delete'; record: BodyRecord };
const rowsPerPage = 14;

export function BodyHistory({ today }: { today: string }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [visible, setVisible] = useState(rowsPerPage);
  const [records, setRecords] = useState<BodyRecord[] | 'error' | null>(null);
  const [retry, setRetry] = useState(0);
  const revision = useWorkoutRevisionNumber();
  useEffect(() => {
    let active = true;
    void bodyRepository.listThrough(today).then(
      (data) => { if (active) setRecords(data); },
      () => { if (active) setRecords('error'); },
    );
    return () => { active = false; };
  }, [today, retry, revision]);

  return (
    <>
      <StatCard>
        <StatHeading>历史测量</StatHeading>
        <StatButton label="补录身体测量" onPress={() => setEditor({ kind: 'add' })} />
        {records === null && <WorkoutLoading label="正在读取历史测量…" />}
        {records === 'error' && (
          <>
            <StatError message="历史测量暂时无法读取。" />
            <StatButton label="重新读取历史测量" tone="light" onPress={() => { setRecords(null); setRetry((count) => count + 1); }} />
          </>
        )}
        {Array.isArray(records) && records.length === 0 && <Text className="text-sm text-muted">暂无身体测量记录。</Text>}
        {Array.isArray(records) && records.slice(0, visible).map((record) => (
          <View key={record.id} className="flex-row items-center gap-1 border-t border-border pt-2">
            <View className="min-w-0 flex-1 gap-1">
              <Text className="text-sm font-semibold tabular-nums text-text">{record.day}</Text>
              <View className="flex-row flex-wrap gap-x-3 gap-y-1">
                {bodyMetrics.map(({ value, label, unit }) => {
                  const amount = record[value];
                  return amount === null ? null : (
                    <Text key={value} className="text-xs tabular-nums text-muted">{label} {formatAmount(amount)} {unit}</Text>
                  );
                })}
              </View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`编辑 ${record.day} 身体记录`}
              className="h-11 w-11 items-center justify-center" onPress={() => setEditor({ kind: 'edit', record })}>
              <Pencil size={17} color={colors.primary} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`删除 ${record.day} 身体记录`}
              className="h-11 w-11 items-center justify-center" onPress={() => setEditor({ kind: 'delete', record })}>
              <Trash2 size={17} color="#92372A" />
            </Pressable>
          </View>
        ))}
        {Array.isArray(records) && visible < records.length && <StatButton label="加载更多身体记录" tone="light" onPress={() => setVisible((value) => value + rowsPerPage)} />}
      </StatCard>
      {editor && <BodyEditor editor={editor} today={today} onClose={() => setEditor(null)} />}
    </>
  );
}

function BodyEditor({ editor, today, onClose }: {
  editor: Editor; today: string; onClose: () => void;
}) {
  const record = editor.kind === 'add' ? null : editor.record;
  const removing = editor.kind === 'delete';
  const [day, setDay] = useState(record?.day ?? today);
  const [fields, setFields] = useState(() => {
    const values = { ...emptyBodyFields };
    if (record) {
      for (const { value } of bodyMetrics) {
        const amount = record[value];
        if (amount !== null) values[value] = formatDecimalInput(amount);
      }
    }
    return values;
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  async function persist() {
    if (lock.current) return;
    const date = day.trim();
    let measurements: BodyMeasurements | undefined;
    if (!removing) {
      try {
        if (!parseLocalDateKey(date) || date > today) throw new Error('请选择今天或更早的测量日期。');
        measurements = parseBodyFields(fields);
        if (!hasBodyMeasurements(measurements)) throw new Error('请至少填写一项测量值。');
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : '请检查输入。');
        return;
      }
    }
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      if (removing) await bodyRepository.remove(editor.record.id);
      else if (measurements) await bodyRepository.save(date, measurements, record?.id);
      notifyWorkoutsChanged();
      onClose();
    } catch {
      setError('身体记录操作失败，请重试。');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <StatModal title={removing ? '删除身体记录' : record ? '编辑身体记录' : '添加身体记录'} onClose={onClose} busy={busy}>
      <StatCard>
        {removing ? (
          <Text className="text-sm leading-6 text-text">删除 {editor.record.day} 的所有身体测量记录？</Text>
        ) : (
          <>
            <StatField label="测量日期（YYYY-MM-DD）" value={day} onChange={setDay} maxLength={10} disabled={busy || record !== null} />
            {bodyMetrics.map(({ value, label, unit }) => (
              <StatField key={value} label={`${label}（${unit}）`} value={fields[value]} maxLength={12}
                onChange={(text) => setFields((current) => ({ ...current, [value]: text }))}
                keyboardType="decimal-pad" disabled={busy} />
            ))}
            <Text className="text-xs leading-5 text-muted">{record ? '留空可移除这一天的对应测量值。' : '只更新已填写的项目，至少填写一项。'}</Text>
          </>
        )}
        <StatError message={error} />
        <StatButton label={removing ? '确认删除' : '保存身体记录'} tone={removing ? 'danger' : 'primary'}
          disabled={busy} onPress={() => void persist()} />
        <StatButton label="取消" tone="light" disabled={busy} onPress={onClose} />
      </StatCard>
    </StatModal>
  );
}
