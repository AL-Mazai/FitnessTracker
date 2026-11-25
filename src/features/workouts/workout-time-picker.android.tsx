import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useEffect } from 'react';
import { Alert } from 'react-native';

import { formatClock } from '../../domain/workout';
import type { WorkoutTimePickerProps } from './workout-time-picker';

export default function WorkoutTimePicker({ label, value: [hour, minute], onSelect, onClose }: WorkoutTimePickerProps) {
  useEffect(() => {
    let active = true;
    DateTimePickerAndroid.open({
      mode: 'time',
      display: 'spinner',
      is24Hour: true,
      minuteInterval: 1,
      title: label,
      // A UTC anchor lets the user pick a clock time independently of daylight-saving transitions.
      value: new Date(Date.UTC(2000, 0, 1, hour, minute)),
      timeZoneName: 'UTC',
      positiveButton: { label: '确定' },
      negativeButton: { label: '取消' },
      onValueChange: (_, date) => {
        if (active) onSelect(formatClock(date.getUTCHours(), date.getUTCMinutes()));
      },
      onDismiss: () => { if (active) onClose(); },
      onError: () => {
        if (!active) return;
        onClose();
        Alert.alert('暂时无法打开时间选择器', '请再次点击时间重试。');
      },
    });
    return () => {
      active = false;
      void DateTimePickerAndroid.dismiss('time').catch(() => {});
    };
  }, [hour, label, minute, onClose, onSelect]);
  return null;
}
