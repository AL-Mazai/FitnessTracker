import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { KeyboardTypeOptions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';

import { colors } from '../../theme/colors';

export function StatCard({ children }: { children: ReactNode }) {
  return <View className="gap-4 rounded-card border border-border bg-surface p-4">{children}</View>;
}

export function StatHeading({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" className="text-lg font-bold text-text">{children}</Text>;
}

export function StatButton({ label, onPress, tone = 'primary', disabled }: {
  label: string; onPress: () => void; tone?: 'primary' | 'light' | 'danger'; disabled?: boolean;
}) {
  const style = {
    primary: 'bg-primary', light: 'bg-primarySoft', danger: 'bg-[#F9EBE7]',
  }[tone];
  const textStyle = { primary: 'text-white', light: 'text-primary', danger: 'text-[#92372A]' }[tone];
  return (
    <Pressable
      className={`min-h-[44px] justify-center rounded-control px-3 py-2 ${style}`}
      accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={({ pressed }) => ({ opacity: pressed || disabled ? 0.65 : 1 })}
    >
      <Text className={`text-center text-sm font-semibold ${textStyle}`}>{label}</Text>
    </Pressable>
  );
}

export function StatField({ label, value, onChange, maxLength, keyboardType, disabled }: {
  label: string; value: string; onChange: (text: string) => void; maxLength: number;
  keyboardType?: KeyboardTypeOptions; disabled?: boolean;
}) {
  return (
    <View className="gap-2">
      <Text className="text-sm font-semibold text-text">{label}</Text>
      <TextInput
        accessibilityLabel={label} value={value} onChangeText={onChange} maxLength={maxLength}
        keyboardType={keyboardType} autoCorrect={false} editable={!disabled}
        className="min-h-[48px] rounded-control border border-border bg-background px-3 py-2 text-base text-text"
      />
    </View>
  );
}

export function StatModal({ title, children, onClose, busy }: {
  title: string; children: ReactNode; onClose: () => void; busy?: boolean;
}) {
  return (
    <Modal animationType="slide" onRequestClose={() => { if (!busy) onClose(); }}>
      <SafeAreaView className="flex-1 bg-background">
        <View className="mx-auto w-full max-w-[560px] flex-row items-center justify-between gap-3 px-5 pt-3">
          <Text accessibilityRole="header" className="flex-1 text-2xl font-bold text-text">{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="关闭弹窗" disabled={busy} onPress={onClose}
            className="h-12 w-12 items-center justify-center rounded-control bg-surface">
            <X size={22} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled">
          <View className="mx-auto w-full max-w-[560px] gap-4 px-5 py-5">{children}</View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export function StatError({ message }: { message: string | null }) {
  return message ? <Text accessibilityRole="alert" className="text-sm text-[#92372A]">{message}</Text> : null;
}

export function StatChoices<T extends string>({ label, options, selected, onSelect }: {
  label: string; options: readonly { value: T; label: string }[]; selected: T; onSelect: (value: T) => void;
}) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} className="flex-row flex-wrap gap-2">
      {options.map(({ value, label: name }) => {
        const active = selected === value;
        return (
          <Pressable key={value} accessibilityRole="tab" accessibilityLabel={name}
            accessibilityState={{ selected: active }} onPress={() => onSelect(value)}
            className={`min-h-[44px] grow items-center justify-center rounded-control px-2 ${active ? 'bg-primarySoft' : 'bg-background'}`}>
            <Text className={`text-center text-sm font-semibold ${active ? 'text-primary' : 'text-muted'}`}>{name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
