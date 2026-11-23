import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useEffect } from 'react';
import { Alert } from 'react-native';

import type { DatePickerProps } from './date-picker';

export default function DatePicker({ value, maximumDate, onSelect, onClose }: DatePickerProps) {
  useEffect(() => {
    let active = true;
    DateTimePickerAndroid.open({
      value,
      maximumDate,
      mode: 'date',
      onValueChange: (_, date) => {
        if (active) onSelect(date);
      },
      onDismiss: () => {
        if (active) onClose();
      },
      onError: () => {
        if (!active) return;
        onClose();
        Alert.alert('暂时无法打开日历', '可以用前后日期按钮切换日期。');
      },
    });

    return () => {
      active = false;
      void DateTimePickerAndroid.dismiss('date').catch(() => {});
    };
  }, [maximumDate, onClose, onSelect, value]);

  return null;
}
