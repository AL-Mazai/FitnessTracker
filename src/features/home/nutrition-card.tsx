import { Bean, Flame, Leaf, Wheat } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { formatAmount } from '../../domain/nutrition';
import type { DailyIntake } from '../../domain/nutrition';
import { colors } from '../../theme/colors';
import { HomePanel } from './home-panel';

const nutrients = [
  { key: 'proteinG', label: '蛋白质', tint: '#BEE9D4', ink: '#27654E', Icon: Bean },
  { key: 'carbG', label: '碳水', spokenLabel: '碳水化合物', tint: '#F8DCA5', ink: '#845A16', Icon: Wheat },
  { key: 'fatG', label: '脂肪', tint: '#F1CBDB', ink: '#8D3F5C', Icon: Flame },
  { key: 'fiberG', label: '膳食纤维', tint: '#D9D3F4', ink: '#5F4E92', Icon: Leaf },
] as const;

type Nutrient = (typeof nutrients)[number];

const circumference = 2 * Math.PI * 29;

function NutrientRing({ nutrient, amount, target }: {
  nutrient: Nutrient;
  amount: number | null;
  target?: number | null;
}) {
  const { label, tint, ink, Icon } = nutrient;
  const progress = target && amount !== null ? amount / target : null;
  const completion = progress === null ? null : Math.round(progress * 100);
  const targetLabel = target === undefined ? null : target ? `目标 ${formatAmount(target)} g` : '目标未设置';
  const spokenLabel = 'spokenLabel' in nutrient ? nutrient.spokenLabel : label;
  const amountLabel = amount === null ? '数据不全' : `${formatAmount(amount)} g`;
  const accessibilityLabel = [
    `${spokenLabel} ${amountLabel}`,
    targetLabel,
    completion === null ? null : `完成 ${completion}%`,
  ].filter(Boolean).join('，');

  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel}
      className="flex-1 items-center gap-2"
      style={styles.nutrient}
    >
      <View className="items-center justify-center" style={styles.ring}>
        <Svg width="100%" height="100%" viewBox="0 0 64 64" style={StyleSheet.absoluteFill}>
          <Circle cx={32} cy={32} r={29} stroke={tint} strokeWidth={4} fill="none" />
          {progress !== null && progress > 0 && (
            <Circle
              cx={32}
              cy={32}
              r={29}
              stroke={ink}
              strokeWidth={4}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - Math.min(progress, 1))}
              rotation={-90}
              originX={32}
              originY={32}
            />
          )}
        </Svg>
        <Icon size={17} color={ink} strokeWidth={1.8} />
        {targetLabel !== null && (
          <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.ringCompletion, { color: ink }]}>
            {completion === null ? '—' : `${completion}%`}
          </Text>
        )}
      </View>
      <View className="items-center">
        <Text style={styles.nutrientLabel}>{label}</Text>
        <Text style={styles.nutrientAmount}>{amountLabel}</Text>
        {targetLabel !== null && <Text style={styles.goal}>{targetLabel}</Text>}
      </View>
    </View>
  );
}

export function NutritionCard({ intake, onGoalsPress }: {
  intake: DailyIntake;
  onGoalsPress: () => void;
}) {
  const { nutrition: totals, goals } = intake;

  return (
    <HomePanel>
      <View className="gap-4">
        <View className="flex-row items-center gap-3" style={styles.calories}>
          <View className="items-center justify-center" style={styles.caloriesIcon}>
            <Flame size={21} color={colors.primary} strokeWidth={1.8} />
          </View>
          <View className="flex-1">
            <Text style={styles.caloriesLabel}>已记录热量</Text>
            <Text style={styles.caloriesAmount}>
              {formatAmount(totals.kcal)} <Text style={styles.caloriesUnit}>kcal</Text>
            </Text>
          </View>
          <Text style={styles.caloriesGoal}>
            {intake.goals.kcal === null ? '热量目标未设置' : `目标 ${formatAmount(intake.goals.kcal)} kcal`}
          </Text>
        </View>
        <View className="flex-row gap-1">
          {nutrients.map((nutrient) => (
            <NutrientRing
              key={nutrient.key}
              nutrient={nutrient}
              amount={totals[nutrient.key]}
              target={nutrient.key === 'fiberG' ? undefined : goals[nutrient.key]}
            />
          ))}
        </View>
        <View className="border-t border-border pt-3">
          <Pressable accessibilityRole="button" className="min-h-[44px] items-center justify-center rounded-control bg-primarySoft px-3" onPress={onGoalsPress}>
            <Text className="font-semibold text-primary">每日目标</Text>
          </Pressable>
        </View>
      </View>
    </HomePanel>
  );
}

const styles = StyleSheet.create({
  calories: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: colors.primarySoft,
    flexWrap: 'wrap',
  },
  caloriesIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  caloriesLabel: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  caloriesAmount: { color: colors.text, fontSize: 27, fontWeight: '700', fontVariant: ['tabular-nums'] },
  caloriesUnit: { fontSize: 13, fontWeight: '600', color: colors.muted },
  caloriesGoal: { color: colors.muted, fontSize: 12, flexShrink: 1 },
  nutrient: { minWidth: 0 },
  ring: { width: '100%', maxWidth: 64, aspectRatio: 1 },
  ringCompletion: { maxWidth: 47, fontSize: 10, fontWeight: '700', fontVariant: ['tabular-nums'] },
  nutrientLabel: { color: colors.text, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  nutrientAmount: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  goal: { color: colors.muted, fontSize: 10, textAlign: 'center', marginTop: 2 },
});
