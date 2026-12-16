import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import type { KeyboardTypeOptions } from 'react-native';

import { colors } from '../../theme/colors';

const actionStyles = {
  primary: { background: 'bg-primary', text: 'text-white', icon: '#FFFFFF' },
  secondary: { background: 'bg-primarySoft', text: 'text-primary', icon: colors.primary },
  danger: { background: 'bg-[#F9EBE7]', text: 'text-[#92372A]', icon: '#92372A' },
};

export function WorkoutPanel({ children }: { children: ReactNode }) {
  return <View className="gap-3 rounded-card border border-border bg-surface p-4">{children}</View>;
}

export function WorkoutAction({ label, onPress, disabled, expanded, tone = 'primary', icon: Icon }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  expanded?: boolean;
  tone?: keyof typeof actionStyles;
  icon?: LucideIcon;
}) {
  const style = actionStyles[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      aria-expanded={expanded}
      onPress={onPress}
      disabled={disabled}
      className={`min-h-[48px] flex-row items-center justify-center gap-2 rounded-control px-3 py-2 ${style.background}`}
      style={({ pressed }) => ({ opacity: pressed || disabled ? 0.65 : 1 })}
    >
      {Icon && <Icon size={17} color={style.icon} />}
      <Text className={`shrink text-center text-sm font-semibold ${style.text}`}>{label}</Text>
    </Pressable>
  );
}

export function WorkoutField({ label, accessibilityLabel = label, value, onChange, placeholder, keyboardType, maxLength, disabled }: {
  label: string;
  accessibilityLabel?: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  maxLength: number;
  disabled?: boolean;
}) {
  return (
    <View className="min-w-0 gap-2">
      <Text className="text-sm font-medium text-text">{label}</Text>
      <TextInput
        accessibilityLabel={accessibilityLabel}
        autoCorrect={false}
        className="min-h-[48px] rounded-control border border-border bg-background px-3 py-2 text-base text-text"
        editable={!disabled}
        keyboardType={keyboardType}
        maxLength={maxLength}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        value={value}
      />
    </View>
  );
}

export function WorkoutChoice<T extends string>({ label, values, selected, onSelect, disabled }: {
  label: string;
  values: readonly { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} className="flex-row flex-wrap gap-2">
      {values.map((option) => {
        const active = selected === option.value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: active, disabled }}
            className={`min-h-[44px] min-w-[54px] grow items-center justify-center rounded-control border px-2 py-2 ${active ? 'border-primarySoft bg-primarySoft' : 'border-border bg-background'}`}
            disabled={disabled}
            onPress={() => onSelect(option.value)}
          >
            <Text className={`text-center text-sm font-semibold ${active ? 'text-primary' : 'text-muted'}`}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function WorkoutError({ message }: { message: string | null }) {
  return message && (
    <Text accessibilityRole="alert" className="rounded-control bg-[#F9EBE7] px-3 py-2 text-sm leading-5 text-[#92372A]">
      {message}
    </Text>
  );
}

export function WorkoutLoading({ label }: { label: string }) {
  return (
    <View className="min-h-[48px] flex-row items-center gap-2">
      <ActivityIndicator color={colors.primary} />
      <Text accessibilityLiveRegion="polite" className="text-sm text-muted">{label}</Text>
    </View>
  );
}
