import { useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { formatClock } from '../../domain/workout';
import { WorkoutAction } from './workout-controls';

export type WorkoutTimePickerProps = {
  label: string;
  value: [hour: number, minute: number];
  onSelect: (clock: string) => void;
  onClose: () => void;
};

const rowHeight = 44;

function TimeColumn({ label, length, value, onChange }: {
  label: string; length: number; value: number; onChange: (value: number) => void;
}) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const initialValue = useRef(value);
  return (
    <View className="flex-1 gap-2">
      <Text className="text-center text-sm font-semibold text-muted">{label}</Text>
      <ScrollView ref={scroll} style={{ height: rowHeight * 4 }}
        onContentSizeChange={() => scroll.current?.scrollTo({ y: rowHeight * Math.max(0, initialValue.current - 1), animated: false })}
      >
        {Array.from({ length }, (_, item) => (
          <Pressable key={item} accessibilityRole="button" accessibilityLabel={`${item} ${label}`}
            accessibilityState={{ selected: item === value }} onPress={() => onChange(item)}
            className={`items-center justify-center rounded-control ${item === value ? 'bg-primarySoft' : ''}`}
            style={{ height: rowHeight }}
          >
            <Text className={`text-base tabular-nums ${item === value ? 'font-bold text-primary' : 'text-text'}`}>
              {String(item).padStart(2, '0')}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export default function WorkoutTimePicker({ label, value, onSelect, onClose }: WorkoutTimePickerProps) {
  const [hour, setHour] = useState(value[0]);
  const [minute, setMinute] = useState(value[1]);
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center bg-black/40 p-5">
        <View accessibilityViewIsModal className="w-full max-w-[360px] gap-4 rounded-card bg-surface p-5">
          <Text accessibilityRole="header" className="text-lg font-bold text-text">{label}</Text>
          <View className="flex-row gap-4">
            <TimeColumn label="小时" length={24} value={hour} onChange={setHour} />
            <TimeColumn label="分钟" length={60} value={minute} onChange={setMinute} />
          </View>
          <View className="flex-row justify-end gap-2">
            <WorkoutAction label="取消" tone="secondary" onPress={onClose} />
            <WorkoutAction label="确定" onPress={() => onSelect(formatClock(hour, minute))} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
