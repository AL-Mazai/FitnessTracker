import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { workoutRepository } from '../../database/workout-repository';
import { formatLocalDateLabel, localMonthStart, shiftLocalDay, toLocalDateKey } from '../../domain/local-date';
import { colors } from '../../theme/colors';
import { useWorkoutRevisionNumber } from '../workouts/use-daily-workouts';

type DatePickerProps = {
  value: Date;
  maximumDate: Date;
  onSelect: (date: Date) => void;
  onClose: () => void;
};

const weekdays = ['日', '一', '二', '三', '四', '五', '六'];

export default function DatePicker({ value, maximumDate, onSelect, onClose }: DatePickerProps) {
  const [month, setMonth] = useState(() => localMonthStart(value));
  const [selected, setSelected] = useState(value);
  const [result, setResult] = useState<{ month: string; names: Map<string, string[]> | null } | null>(null);
  const [retry, setRetry] = useState(0);
  const revision = useWorkoutRevisionNumber();
  const monthKey = toLocalDateKey(month);
  const monthEnd = shiftLocalDay(localMonthStart(month, 1), -1);
  const maximumKey = toLocalDateKey(maximumDate);
  const endKey = toLocalDateKey(monthEnd);
  const queryEnd = endKey < maximumKey ? endKey : maximumKey;
  const selectedKey = toLocalDateKey(selected);
  const current = result?.month === monthKey ? result : null;
  const selectedNames = current?.names?.get(selectedKey) ?? [];
  const nextDisabled = endKey >= maximumKey;
  const previousDisabled = monthKey === '0000-01-01';
  const firstWeekday = month.getDay();
  const weekCount = Math.ceil((firstWeekday + monthEnd.getDate()) / 7);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const entries = await workoutRepository.listWorkoutCalendarEntries({ start: monthKey, end: queryEnd });
        if (active) setResult({ month: monthKey, names: new Map(entries.map(({ localDate, names }) => [localDate, names])) });
      } catch {
        if (active) setResult({ month: monthKey, names: null });
      }
    })();
    return () => { active = false; };
  }, [monthKey, queryEnd, retry, revision]);

  function changeMonth(offset: number) {
    const next = localMonthStart(month, offset);
    setMonth(next);
    setSelected(toLocalDateKey(next) === toLocalDateKey(localMonthStart(value)) ? value : next);
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaView style={styles.backdrop}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>选择日期</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="关闭日期选择" onPress={onClose} style={styles.iconButton}>
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>
          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={styles.monthHeader}>
              <Pressable accessibilityRole="button" accessibilityLabel="上个月" onPress={() => changeMonth(-1)}
                disabled={previousDisabled} style={[styles.iconButton, previousDisabled && styles.disabled]}>
                <ChevronLeft size={20} color={colors.text} />
              </Pressable>
              <Text style={styles.monthTitle}>{month.getFullYear()}年{month.getMonth() + 1}月</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="下个月" onPress={() => changeMonth(1)}
                disabled={nextDisabled} style={[styles.iconButton, nextDisabled && styles.disabled]}>
                <ChevronRight size={20} color={colors.text} />
              </Pressable>
            </View>
            <View style={styles.week}>
              {weekdays.map((weekday) => <Text key={weekday} style={styles.weekday}>{weekday}</Text>)}
            </View>
            {Array.from({ length: weekCount }, (_, week) => (
              <View key={week} style={styles.week}>
                {weekdays.map((weekday, column) => {
                  const offset = week * 7 + column - firstWeekday;
                  if (offset < 0 || offset >= monthEnd.getDate()) return <View key={weekday} style={styles.cell} />;
                  const date = shiftLocalDay(month, offset);
                  const key = toLocalDateKey(date);
                  const names = current?.names?.get(key) ?? [];
                  const active = key === selectedKey;
                  const today = key === maximumKey;
                  const disabled = key > maximumKey;
                  return (
                    <Pressable key={weekday} accessibilityRole="button" accessibilityState={{ selected: active, disabled }}
                      accessibilityLabel={[key, today ? '今天' : '', ...names].filter(Boolean).join('，')}
                      disabled={disabled} onPress={() => setSelected(date)}
                      style={[styles.cell, today && styles.today, names.length > 0 && styles.trainingCell, active && styles.selected, disabled && styles.disabled]}>
                      <View style={styles.dayHeading}>
                        <Text maxFontSizeMultiplier={1.35} style={[styles.dayNumber, active && styles.selectedText]}>{offset + 1}</Text>
                        {names.length > 1 && <Text maxFontSizeMultiplier={1} style={[styles.count, active && styles.selectedText]}>+{names.length - 1}</Text>}
                      </View>
                      {names.length > 0 && (
                        <Text maxFontSizeMultiplier={1.4} numberOfLines={1} style={[styles.trainingMark, active && styles.selectedText]}>
                          {names[0]}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}
            <View style={styles.summary}>
              <Text style={styles.summaryDate}>{formatLocalDateLabel(selected)}</Text>
              {!current && <ActivityIndicator accessibilityLabel="正在读取训练记录" color={colors.primary} size="small" />}
              {current && !current.names && (
                <Pressable accessibilityRole="button" onPress={() => { setResult(null); setRetry((count) => count + 1); }}>
                  <Text style={styles.retry}>训练记录读取失败，点击重试</Text>
                </Pressable>
              )}
              {current?.names && (
                selectedNames.length
                  ? selectedNames.map((name, index) => <Text key={index} style={styles.summaryText}>{name}</Text>)
                  : <Text style={styles.summaryText}>当天暂无训练记录</Text>
              )}
            </View>
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={() => onSelect(selected)} style={styles.confirm}>
            <Text style={styles.confirmText}>查看当天</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 10, backgroundColor: 'rgba(24, 35, 29, 0.44)' },
  dialog: { width: '100%', maxWidth: 400, maxHeight: '96%', borderRadius: 22, padding: 12, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 4 },
  title: { color: colors.text, fontSize: 19, fontWeight: '700' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 3, borderRadius: 11, backgroundColor: colors.background },
  monthTitle: { color: colors.text, fontSize: 16, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  week: { flexDirection: 'row', gap: 2, marginTop: 2 },
  weekday: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 11, fontWeight: '600', paddingVertical: 5 },
  cell: { flex: 1, minWidth: 0, minHeight: 44, paddingTop: 6, paddingHorizontal: 1, paddingBottom: 3, alignItems: 'center', borderRadius: 8 },
  today: { borderColor: colors.primary, borderWidth: 1, paddingTop: 5 },
  trainingCell: { backgroundColor: colors.primarySoft },
  selected: { backgroundColor: colors.primary },
  selectedText: { color: '#FFFFFF' },
  dayHeading: { flexDirection: 'row', alignItems: 'baseline', gap: 1 },
  dayNumber: { color: colors.text, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  count: { color: colors.primary, fontSize: 9, fontWeight: '600' },
  trainingMark: { width: '100%', textAlign: 'center', color: colors.primary, fontSize: 11, fontWeight: '600' },
  summary: { gap: 3, alignItems: 'flex-start', marginTop: 8, padding: 9, borderRadius: 11, backgroundColor: colors.background },
  summaryDate: { color: colors.text, fontSize: 13, fontWeight: '700' },
  summaryText: { color: colors.muted, fontSize: 13 },
  retry: { color: colors.primary, fontSize: 13, paddingVertical: 4 },
  confirm: { minHeight: 44, marginTop: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: colors.primary },
  confirmText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  disabled: { opacity: 0.3 },
});
