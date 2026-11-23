import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../theme/colors';
import { parseLocalDateKey, toLocalDateKey } from '../../domain/local-date';

export type DatePickerProps = {
  value: Date;
  maximumDate: Date;
  onSelect: (date: Date) => void;
  onClose: () => void;
};

export default function DatePicker({ value, maximumDate, onSelect, onClose }: DatePickerProps) {
  const [draft, setDraft] = useState(() => toLocalDateKey(value));
  const [error, setError] = useState<string | null>(null);

  function confirm() {
    const key = draft.trim();
    const date = parseLocalDateKey(key);
    if (!date || key > toLocalDateKey(maximumDate)) {
      setError('请输入今天或更早的有效日期。');
      return;
    }

    onSelect(date);
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View className="gap-4" style={styles.dialog} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={styles.title}>选择日期</Text>
          <View className="gap-2">
            <Text style={styles.label}>日期（YYYY-MM-DD）</Text>
            <TextInput
              accessibilityLabel="日期（YYYY-MM-DD）"
              autoFocus
              autoCorrect={false}
              maxLength={10}
              onChangeText={(text) => {
                setDraft(text);
                setError(null);
              }}
              onSubmitEditing={confirm}
              style={styles.input}
              value={draft}
            />
            {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          </View>
          <View className="flex-row justify-end gap-2">
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.button}>
              <Text style={styles.buttonText}>取消</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={confirm}
              style={[styles.button, styles.primaryButton]}
            >
              <Text style={styles.primaryButtonText}>确定</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(24, 35, 29, 0.4)',
  },
  dialog: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    padding: 24,
    backgroundColor: colors.surface,
  },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
  label: { color: colors.muted, fontSize: 13 },
  input: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    color: colors.text,
    fontSize: 16,
  },
  error: { color: '#9C493C', fontSize: 13 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 10 },
  buttonText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  primaryButton: { backgroundColor: colors.primary },
  primaryButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});
