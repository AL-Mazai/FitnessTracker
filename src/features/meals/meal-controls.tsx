import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { formatAmount, formatFiber, mealLabels, mealTypes } from '../../domain/nutrition';
import type { MealType, Nutrition, RegularMealType } from '../../domain/nutrition';
import { colors } from '../../theme/colors';

type MealActionProps = {
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
  tone?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
};

const actionStyles = {
  primary: { background: 'bg-primary', text: 'text-white', icon: '#FFFFFF' },
  secondary: { background: 'bg-primarySoft', text: 'text-primary', icon: colors.primary },
  danger: { background: 'bg-[#F9EBE7]', text: 'text-[#92372A]', icon: '#92372A' },
};

export function MealAction({ label, onPress, icon: Icon, tone = 'primary', disabled }: MealActionProps) {
  const style = actionStyles[tone];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      className={`min-h-[48px] flex-row items-center justify-center gap-2 rounded-control px-4 py-3 ${style.background}`}
      style={({ pressed }) => ({ opacity: disabled || pressed ? 0.65 : 1 })}
    >
      {Icon && <Icon size={18} color={style.icon} />}
      <Text className={`shrink text-center text-sm font-semibold ${style.text}`}>{label}</Text>
    </Pressable>
  );
}

export function MealPanel({ children }: { children: ReactNode }) {
  return <View className="gap-3 rounded-card border border-border bg-surface p-4">{children}</View>;
}

export function MealTypePicker({ value, onSelect, disabled }: {
  value: MealType;
  onSelect: (meal: RegularMealType) => void;
  disabled?: boolean;
}) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel="选择餐次" className="flex-row flex-wrap gap-1">
      {mealTypes.map((type) => {
        const selected = value === type;
        return (
          <Pressable
            key={type}
            accessibilityRole="tab"
            accessibilityLabel={mealLabels[type]}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onSelect(type)}
            className={`min-w-[50px] min-h-[48px] grow items-center justify-center rounded-control px-2 py-2 ${selected ? 'bg-primarySoft' : 'bg-background'}`}
          >
            <Text className={`text-center text-sm font-semibold ${selected ? 'text-primary' : 'text-muted'}`}>{mealLabels[type]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function MealError({ message }: { message: string }) {
  return (
    <Text accessibilityRole="alert" className="rounded-control bg-[#F9EBE7] px-3 py-2 text-sm leading-5 text-[#92372A]">
      {message}
    </Text>
  );
}

export function MealLoading({ label }: { label: string }) {
  return (
    <View className="min-h-[56px] flex-row items-center gap-2">
      <ActivityIndicator color={colors.primary} />
      <Text accessibilityLiveRegion="polite" className="text-sm text-muted">{label}</Text>
    </View>
  );
}

export function MealInput({ label, value, onChangeText, placeholder, numeric, maxLength, editable = true }: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  numeric?: boolean;
  maxLength: number;
  editable?: boolean;
}) {
  return (
    <View className="gap-1.5">
      <Text className="text-sm font-medium text-text">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        autoCorrect={false}
        maxLength={maxLength}
        editable={editable}
        className="min-h-[48px] rounded-control border border-border bg-background px-3 py-2 text-base text-text"
      />
    </View>
  );
}

export const nutritionFields = [
  { key: 'kcal', label: '热量', unit: 'kcal' },
  { key: 'proteinG', label: '蛋白质', unit: 'g' },
  { key: 'carbG', label: '碳水', unit: 'g' },
  { key: 'fatG', label: '脂肪', unit: 'g' },
  { key: 'fiberG', label: '膳食纤维', unit: 'g' },
] as const;

export function NutritionFacts({ nutrition }: { nutrition: Nutrition | null }) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {nutritionFields.map(({ key, label, unit }) => {
        const amount = !nutrition ? '—' : key === 'fiberG'
          ? formatFiber(nutrition.fiberG)
          : `${formatAmount(nutrition[key])} ${unit}`;
        return (
          <View className="min-w-[68px] grow gap-1 rounded-control bg-background px-2 py-2" key={key}>
            <Text className="text-xs text-muted">{label}</Text>
            <Text className="text-sm font-semibold text-text">{amount}</Text>
          </View>
        );
      })}
    </View>
  );
}
