import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import DatePicker from './date-picker';
import { useHomeDateStore } from './home-date-store';
import {
  formatLocalDateLabel,
  formatLocalWeekday,
  parseLocalDateKey,
  shiftLocalDay,
  toLocalDateKey,
} from '../../domain/local-date';

export function useHomeDay() {
  const selectedDay = useHomeDateStore((state) => state.selectedDay);
  const selectDay = useHomeDateStore((state) => state.selectDay);
  const [today, setToday] = useState(() => toLocalDateKey(new Date()));

  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout>;

    function refreshToday() {
      clearTimeout(midnightTimer);
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      setToday(toLocalDateKey(now));
      midnightTimer = setTimeout(refreshToday, nextMidnight.valueOf() - now.valueOf());
    }

    refreshToday();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshToday();
    });
    return () => {
      clearTimeout(midnightTimer);
      subscription.remove();
    };
  }, []);

  const day = selectedDay && selectedDay < today ? selectedDay : today;
  return { day, today, selectDay };
}

type HomeDateControlProps = ReturnType<typeof useHomeDay>;

export function HomeDateControl({ day, today, selectDay }: HomeDateControlProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const selectedDate = useMemo(() => parseLocalDateKey(day) ?? new Date(), [day]);
  const todayDate = useMemo(() => parseLocalDateKey(today) ?? new Date(), [today]);
  const isToday = day === today;
  const closePicker = useCallback(() => setPickerOpen(false), []);
  const chooseDate = useCallback((date: Date) => {
    const key = toLocalDateKey(date);
    if (key <= today) selectDay(key === today ? null : key);
    closePicker();
  }, [closePicker, selectDay, today]);
  const dateLabel = formatLocalDateLabel(selectedDate);
  const weekday = formatLocalWeekday(selectedDate);

  return (
    <View className="gap-2">
      <View style={styles.control}>
        <DayButton
          label="前一天"
          Icon={ChevronLeft}
          onPress={() => chooseDate(shiftLocalDay(selectedDate, -1))}
        />
        <Pressable
          accessibilityLabel={`选择日期，${dateLabel}，${weekday}`}
          accessibilityRole="button"
          onPress={() => setPickerOpen(true)}
          style={({ pressed }) => [styles.date, pressed && styles.pressed]}
        >
          <CalendarDays size={17} color={colors.primary} strokeWidth={1.8} />
          <View style={styles.dateText}>
            <Text style={styles.day}>{dateLabel}</Text>
            <Text style={styles.weekday}>{weekday}</Text>
          </View>
        </Pressable>
        <DayButton
          disabled={isToday}
          label="后一天"
          Icon={ChevronRight}
          onPress={() => chooseDate(shiftLocalDay(selectedDate, 1))}
        />
      </View>
      {!isToday && (
        <Pressable
          accessibilityRole="button"
          onPress={() => selectDay(null)}
          style={({ pressed }) => [styles.reset, pressed && styles.pressed]}
        >
          <Text style={styles.resetLabel}>回到今天</Text>
        </Pressable>
      )}
      {pickerOpen && (
        <DatePicker
          value={selectedDate}
          maximumDate={todayDate}
          onSelect={chooseDate}
          onClose={closePicker}
        />
      )}
    </View>
  );
}

type DayButtonProps = {
  disabled?: boolean;
  Icon: typeof ChevronLeft;
  label: string;
  onPress: () => void;
};

function DayButton({ disabled, Icon, label, onPress }: DayButtonProps) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.dayButton,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Icon size={21} color={colors.text} strokeWidth={1.7} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  control: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 4,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 17,
    padding: 4,
  },
  dayButton: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
  },
  date: {
    minHeight: 48,
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    borderRadius: 13,
    backgroundColor: colors.primarySoft,
  },
  dateText: { flexShrink: 1 },
  day: { color: colors.text, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  weekday: { color: colors.muted, fontSize: 11 },
  reset: {
    minHeight: 44,
    alignSelf: 'flex-end',
    justifyContent: 'center',
    borderRadius: 12,
    paddingHorizontal: 10,
  },
  resetLabel: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  disabled: { opacity: 0.28 },
  pressed: { opacity: 0.68 },
});
