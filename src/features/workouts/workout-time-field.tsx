import { Clock3 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Keyboard, Pressable, Text, View } from 'react-native';

import { parseClock } from '../../domain/workout';
import { colors } from '../../theme/colors';
import TimePicker from './workout-time-picker';

export function WorkoutTimeField({ label, value, onChange, disabled }: {
  label: string; value: string; onChange: (value: string) => void; disabled: boolean;
}) {
  const [draft, setDraft] = useState<[number, number] | null>(null);
  const close = useCallback(() => setDraft(null), []);
  const select = useCallback((clock: string) => {
    onChange(clock);
    close();
  }, [close, onChange]);

  function open() {
    Keyboard.dismiss();
    const now = new Date();
    setDraft(parseClock(value) ?? [now.getHours(), now.getMinutes()]);
  }

  return (
    <View className="min-w-0 flex-1 gap-2">
      <Text className="text-sm font-medium text-text">{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}，${value || '尚未选择'}`}
        accessibilityState={{ disabled }} disabled={disabled} onPress={open}
        className="min-h-[48px] flex-row items-center gap-2 rounded-control border border-border bg-background px-3 py-2"
      >
        <Clock3 size={17} color={colors.primary} />
        <Text className={`shrink text-base tabular-nums ${value ? 'text-text' : 'text-muted'}`}>{value || '选择时间'}</Text>
      </Pressable>
      {draft !== null && <TimePicker label={label} value={draft} onSelect={select} onClose={close} />}
    </View>
  );
}
